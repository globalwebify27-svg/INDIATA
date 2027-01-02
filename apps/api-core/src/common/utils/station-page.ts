import { Prisma, PollingBooth } from "@prisma/client";
import { resolveKaryakartaVoterScope } from "./karyakarta-scope.util";
import { decodeCursor } from "./keyset";

type Assignment = Awaited<ReturnType<typeof resolveKaryakartaVoterScope>>;
export type StationRow = PollingBooth & { registered: number; voted: number };

export function stationScope(org: string, scope: Assignment, search?: string) {
  const predicates = [Prisma.sql`b.organizationId = ${org}`];
  if (scope.boothNumber) predicates.push(scope.boothNumber.in.length ? Prisma.sql`b.boothNumber IN (${Prisma.join(scope.boothNumber.in)})` : Prisma.sql`FALSE`);
  if (search) {
    const pattern = "%" + search.replace(/^#/, "").replace(/[!%_]/g, "!$&") + "%";
    predicates.push(Prisma.sql`(b.boothNumber LIKE ${pattern} ESCAPE '!' OR b.boothName LIKE ${pattern} ESCAPE '!'
      OR b.locality LIKE ${pattern} ESCAPE '!' OR b.pollingCentre LIKE ${pattern} ESCAPE '!'
      OR b.bloName LIKE ${pattern} ESCAPE '!')`);
  }
  const voters = [Prisma.sql`v.organizationId = b.organizationId AND v.boothNumber = b.boothNumber`];
  if (scope.serialNumber?.gte !== undefined) voters.push(Prisma.sql`v.serialNumber >= ${scope.serialNumber.gte}`);
  if (scope.serialNumber?.lte !== undefined) voters.push(Prisma.sql`v.serialNumber <= ${scope.serialNumber.lte}`);
  const match = Prisma.join(voters, " AND ");
  if (scope.serialNumber) predicates.push(Prisma.sql`EXISTS (SELECT 1 FROM voters v WHERE ${match})`);
  return { predicates, match };
}

// field comes from a validated sort enum. The values and id are always bound.
export function stationSeek(token: string | undefined, field: string, order: "asc" | "desc", rank = field) {
  if (!token) return Prisma.empty;
  const { value, id } = decodeCursor(token, field, order);
  const column = Prisma.raw("s." + rank);
  const op = order === "asc" ? Prisma.sql`>` : Prisma.sql`<`;
  const tie = Prisma.sql`(${column} <=> ${value} AND s.id ${op} ${id})`;
  if (value === null) return order === "asc" ? Prisma.sql`AND (${tie} OR ${column} IS NOT NULL)` : Prisma.sql`AND ${tie}`;
  const nullTail = order === "desc" ? Prisma.sql`OR ${column} IS NULL` : Prisma.empty;
  return Prisma.sql`AND (${column} ${op} ${value} OR ${tie} ${nullTail})`;
}
