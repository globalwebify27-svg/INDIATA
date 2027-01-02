import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

type Order = "asc" | "desc";
type Position = { id: string; value: string | number | Date | null };

export function encodeCursor(row: object, field: string, direction: Order) {
  const record = row as Record<string, unknown>;
  const raw = record[field];
  const value = Prisma.Decimal.isDecimal(raw) ? raw.toNumber() : raw;
  return Buffer.from(JSON.stringify([field, direction, value, record.id])).toString("base64url");
}

export function decodeCursor(token: string, field: string, direction: Order): Position {
  try {
    if (!/^[\w-]{1,2048}$/.test(token)) throw Error();
    const tuple = JSON.parse(Buffer.from(token, "base64url").toString());
    if (!Array.isArray(tuple) || tuple.length !== 4) throw Error();
    if (Buffer.from(JSON.stringify(tuple)).toString("base64url") !== token) throw Error();
    const [key, order, value, id] = tuple;
    if (key !== field || order !== direction || typeof id !== "string" || !id || id.length > 64) throw Error();
    if (value === null && ["serialNumber","age","lastName","epicId","boothNumber","partNumber","projectedTurnout"].includes(field)) {
      return { id, value };
    }
    if (field === "createdAt" || field === "updatedAt") {
      if (typeof value !== "string" || new Date(value).toISOString() !== value) throw Error();
      return { id, value: new Date(value) };
    }
    if (["serialNumber","age","totalVoters","slipsPercent","karyakartasCount"].includes(field)) {
      if (!Number.isInteger(value) || Math.abs(value) > 2147483648) throw Error();
    } else if (field === "projectedTurnout") {
      if (!Number.isFinite(value)) throw Error();
    } else if (typeof value !== "string" || value.length > 255) throw Error();
    return { id, value };
  } catch {
    throw new BadRequestException("Invalid cursor for this sort.");
  }
}

// MySQL sorts null first in ascending order and last in descending order.
export function seek(field: string, direction: Order, { id, value }: Position, nullable: boolean) {
  const op = direction === "asc" ? "gt" : "lt";
  const OR: Record<string, unknown>[] = [{ [field]: value, id: { [op]: id } }];
  if (value !== null) OR.push({ [field]: { [op]: value } });
  if (nullable && direction === "desc" && value !== null) OR.push({ [field]: null });
  if (direction === "asc" && value === null) OR.push({ [field]: { not: null } });
  return { OR };
}
