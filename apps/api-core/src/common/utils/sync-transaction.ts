import { ForbiddenException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

export const normalizeEpic = (value?: string | null) =>
  value?.trim().toUpperCase().replace(/\s+/g, "") || "";

// Serialize version allocation, roll identity lookups and undo operations per tenant.
export async function lockOrganization(tx: Prisma.TransactionClient, organizationId: string) {
  if (!organizationId) throw new ForbiddenException("Select an organization.");
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM organizations WHERE id = ${organizationId} FOR UPDATE`;
  if (!rows.length) throw new ForbiddenException("Unknown organization.");
}
