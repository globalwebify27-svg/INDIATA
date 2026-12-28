import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { KutumbPramukhSource, Prisma } from "@prisma/client";
import { AuthenticatedUser, groupHouseholds, HouseholdVoter, UserRole } from "@rajtantra/common-types";
import { parseWorkforceScope } from "../../common/utils/karyakarta-scope.util";

export const householdFields = {
  id: true, name: true, lastName: true, relativeName: true, boothNumber: true,
  address: true, buildingChawl: true, street: true, houseNo: true, serialNumber: true,
  familyId: true, familyHead: true, familyMembersCount: true, kutumbPramukhLocked: true,
  kutumbPramukhSource: true, isImportant: true, updatedAt: true,
} satisfies Prisma.VoterSelect;

type HouseholdDb = Pick<Prisma.TransactionClient, "user" | "voter">;

export async function householdScope(db: HouseholdDb, user?: AuthenticatedUser): Promise<Prisma.VoterWhereInput> {
  if (user?.role !== UserRole.KARYAKARTA) return {};
  const assigned = await db.user.findUnique({ where: { id: user.id, organizationId: user.organizationId }, select: { assignedBooths: true } });
  const { booths, serialFrom, serialTo } = parseWorkforceScope(assigned?.assignedBooths);
  return {
    boothNumber: { in: booths },
    ...(serialFrom !== undefined || serialTo !== undefined
      ? { serialNumber: { gte: serialFrom, lte: serialTo } }
      : {}),
  };
}

// Old IDs could collide through truncated address prefixes. Fail closed until regrouped.
export function isValidHousehold(members: HouseholdVoter[]) {
  return members.length >= 2 && groupHouseholds(members).some((group) => group.members.length === members.length);
}

export async function requireHousehold(
  db: HouseholdDb,
  organizationId: string,
  familyId: string,
  scope: Prisma.VoterWhereInput,
) {
  if (!familyId.trim()) throw new BadRequestException("A saved family ID is required.");
  const where = { organizationId, familyId };
  const members = await db.voter.findMany({ where: { ...where, ...scope }, select: householdFields });
  if (!members.length) throw new NotFoundException("Household not found within your assigned scope.");
  if (Object.keys(scope).length && await db.voter.count({ where }) !== members.length) {
    throw new ForbiddenException("This household includes members outside your assignment.");
  }
  if (!isValidHousehold(members)) {
    throw new BadRequestException("Regroup this booth before updating household members.");
  }
  return members;
}

/** Both manual head endpoints use the same atomic demotion, lock cleanup and promotion. */
export async function assignManualHead(
  tx: Prisma.TransactionClient,
  organizationId: string,
  target: { id: string; familyId: string | null },
  scope: Prisma.VoterWhereInput,
  enabled: boolean,
  lock: boolean,
) {
  const { id, familyId } = target;
  if (enabled && familyId) {
    const members = await requireHousehold(tx, organizationId, familyId, scope);
    if (!members.some((m) => m.id === id)) throw new ConflictException("Household membership changed.");
    const previousHeads = members.filter((m) => m.familyHead && m.id !== id);
    if (previousHeads.length) {
      await tx.voter.updateMany({
        where: { organizationId, familyId, ...scope, familyHead: true, id: { in: previousHeads.map((m) => m.id) } },
        data: { isImportant: false },
      });
    }
    const reset = await tx.voter.updateMany({
      where: { organizationId, familyId, ...scope, id: { in: members.map((m) => m.id) } },
      data: {
        familyHead: false,
        kutumbPramukhSource: null,
        kutumbPramukhLocked: false,
      },
    });
    if (reset.count !== members.length) throw new ConflictException("Household membership changed.");
  }
  return tx.voter.update({
    where: { ...scope, id, organizationId, familyId },
    data: {
      familyHead: enabled,
      isImportant: enabled,
      kutumbPramukhSource: enabled ? KutumbPramukhSource.MANUAL : null,
      kutumbPramukhLocked: enabled && lock,
    },
  });
}
