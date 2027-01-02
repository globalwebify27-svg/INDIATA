import { decodeCursor, encodeCursor, seek } from "./keyset";
import { Prisma } from "@prisma/client";

describe("MySQL keyset boundaries", () => {
  it.each([
    ["serialNumber", 100], ["age", 40], ["name", "S. Patel"], ["lastName", "Patel"],
    ["epicId", "AB123"], ["boothNumber", "007"], ["createdAt", new Date(0)],
    ["updatedAt", new Date(1000)], ["totalVoters", 420],
  ] as const)("round trips %s and rejects incompatible requests", (field, value) => {
    for (const direction of ["asc", "desc"] as const) {
      const token = encodeCursor({ id: "p", [field]: value }, field, direction);
      expect(decodeCursor(token, field, direction)).toEqual({ id: "p", value });
      expect(() => decodeCursor(token, field, direction === "asc" ? "desc" : "asc")).toThrow();
      expect(() => decodeCursor(token, "wrongField", direction)).toThrow();
    }
  });

  it("handles decimal and null booth values without losing the final tie", () => {
    const field = "projectedTurnout";
    const cursor = encodeCursor({ id: "x", [field]: new Prisma.Decimal("52.75") }, field, "desc");
    expect(decodeCursor(cursor, field, "desc").value).toEqual(52.75);
    const position = { id: "z", value: null };
    expect(seek(field, "asc", position, true).OR).toEqual([
      { [field]: null, id: { gt: "z" } }, { [field]: { not: null } },
    ]);
    expect(seek(field, "desc", position, true).OR).toEqual([{ [field]: null, id: { lt: "z" } }]);
  });

  it("rejects malformed tokens and nested filter objects", () => {
    expect(() => decodeCursor("!", "name", "asc")).toThrow();
    const bad = encodeCursor({ id: "x", age: { gte: 5 } }, "age", "asc");
    expect(() => decodeCursor(bad, "age", "asc")).toThrow();
  });
});
