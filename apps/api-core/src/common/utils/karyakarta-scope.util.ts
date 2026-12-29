import type { Prisma } from "@prisma/client";
import { ForbiddenException } from "@nestjs/common";
import { AuthenticatedUser, UserRole } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";

export interface KaryakartaWorkforceScope {
  booths: string[];
  prabhaag?: string;
  voterSerialRange?: string;
  serialFrom?: number;
  serialTo?: number;
  extraPermissions: string[];
}

export function parseWorkforceScope(assigned?: string | null): KaryakartaWorkforceScope {
  if (!assigned) return { booths: [], extraPermissions: [] };
  try {
    const parsed = JSON.parse(assigned);
    if (Array.isArray(parsed)) {
      return { booths: parsed.map(String).filter(Boolean), extraPermissions: [] };
    }
    if (parsed && typeof parsed === "object") {
      const bounds = typeof parsed.voterSerialRange === "string"
        ? parsed.voterSerialRange.match(/(\d+)\s*(?:to|-|–)\s*(\d+)/i) : null;
      return {
        booths: Array.isArray(parsed.booths)
          ? parsed.booths.map(String).filter(Boolean)
          : [],
        prabhaag: typeof parsed.prabhaag === "string" ? parsed.prabhaag : undefined,
        voterSerialRange:
          typeof parsed.voterSerialRange === "string"
            ? parsed.voterSerialRange
            : undefined,
        serialFrom:
          parsed.serialFrom != null ? Number(parsed.serialFrom) : bounds ? Number(bounds[1]) : undefined,
        serialTo: parsed.serialTo != null ? Number(parsed.serialTo) : bounds ? Number(bounds[2]) : undefined,
        extraPermissions: Array.isArray(parsed.extraPermissions)
          ? parsed.extraPermissions.map(String).filter(Boolean)
          : [],
      };
    }
  } catch {
    // Legacy comma-separated booths string
  }

  return {
    booths: assigned
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean),
    extraPermissions: [],
  };
}

type ScopeDb = Pick<Prisma.TransactionClient, "user">;

export async function loadKaryakartaAssignment(db: ScopeDb, user?: AuthenticatedUser) {
  if (user?.role !== UserRole.KARYAKARTA) return null;
  if (!user.id || !user.organizationId) throw new ForbiddenException("Missing field assignment.");
  const account = await db.user.findUnique({
    where: { id: user.id, organizationId: user.organizationId },
    select: { status: true, assignedBooths: true },
  });
  if (account?.status !== "ACTIVE") throw new ForbiddenException("Inactive field account.");
  const assignment = parseWorkforceScope(account.assignedBooths);
  if (assignment.voterSerialRange?.trim() && assignment.serialFrom == null && assignment.serialTo == null) {
    throw new ForbiddenException("Invalid serial range.");
  }
  for (const bound of [assignment.serialFrom, assignment.serialTo]) {
    if (bound !== undefined && !Number.isSafeInteger(bound)) {
      throw new ForbiddenException("Invalid serial assignment.");
    }
  }
  if (!assignment.booths.length) throw new ForbiddenException("No booths assigned.");
  return assignment;
}

export function voterScopeFilter(
  assignment: KaryakartaWorkforceScope | null,
  requested?: string | string[] | null,
): { boothNumber?: { in: string[] }; serialNumber?: { gte?: number; lte?: number } } {
  if (!assignment) return {};
  const filters = typeof requested === "string" ? [requested] : requested;
  if (filters && !Array.isArray(filters)) throw new ForbiddenException("Invalid booth filter.");
  if (filters?.some((booth) => !assignment.booths.includes(booth))) {
    throw new ForbiddenException("Booth outside your assignment.");
  }
  const { booths, serialFrom, serialTo } = assignment;
  return {
    boothNumber: { in: filters?.length ? filters : booths },
    ...(serialFrom !== undefined || serialTo !== undefined
      ? { serialNumber: { gte: serialFrom, lte: serialTo } }
      : {}),
  };
}

export async function resolveKaryakartaVoterScope(
  db: ScopeDb,
  user?: AuthenticatedUser,
  requested?: string | string[] | null,
) {
  return voterScopeFilter(await loadKaryakartaAssignment(db, user), requested);
}

export async function scopedVoterRelation(
  db: ScopeDb,
  organizationId: string,
  user?: AuthenticatedUser,
  requested?: string,
) {
  const scope = await resolveKaryakartaVoterScope(db, user, requested);
  return scope.boothNumber ? { voter: { organizationId, ...scope } } : {};
}

export function serializeWorkforceScope(
  booths: string[],
  meta?: {
    prabhaag?: string;
    voterSerialRange?: string;
    serialFrom?: number;
    serialTo?: number;
    extraPermissions?: string[];
  },
): string {
  const cleanBooths = Array.from(
    new Set(booths.map((b) => b.trim()).filter(Boolean)),
  );
  const hasMeta =
    meta &&
    (Boolean(meta.prabhaag) ||
      Boolean(meta.voterSerialRange) ||
      meta.serialFrom !== undefined ||
      meta.serialTo !== undefined ||
      (meta.extraPermissions && meta.extraPermissions.length > 0));
  if (!hasMeta) {
    return cleanBooths.join(",");
  }
  return JSON.stringify({
    booths: cleanBooths,
    prabhaag: meta?.prabhaag,
    voterSerialRange: meta?.voterSerialRange,
    serialFrom: meta?.serialFrom,
    serialTo: meta?.serialTo,
    extraPermissions: meta?.extraPermissions || [],
  });
}

export async function getKaryakartaExtraPermissions(
  prisma: PrismaService,
  user: AuthenticatedUser,
): Promise<string[]> {
  if (user.role !== UserRole.KARYAKARTA) {
    return [];
  }
  try {
    const dbUser = await (prisma as any).user?.findUnique?.({
      where: { id: user.id },
      select: { assignedBooths: true },
    });
    if (dbUser?.assignedBooths !== undefined) {
      return parseWorkforceScope(dbUser.assignedBooths).extraPermissions;
    }
  } catch {
    // Fallback to token claims if mocked
  }
  return Array.isArray(user.extraPermissions) ? user.extraPermissions : [];
}

export async function assertKaryakartaExtraPermission(
  prisma: PrismaService,
  user: AuthenticatedUser | undefined,
  requiredPermission: string,
  errorMessage: string,
): Promise<void> {
  if (!user || user.role !== UserRole.KARYAKARTA) {
    return;
  }
  const perms = await getKaryakartaExtraPermissions(prisma, user);
  if (!perms.includes(requiredPermission)) {
    throw new ForbiddenException(errorMessage);
  }
}
