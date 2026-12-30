import { BadRequestException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";
import { GeographyService, resolveGeography, validatePath } from "./geography.service";

const electionType = "VIDHAN_SABHA";
const levels = ["STATE", "DISTRICT", "ASSEMBLY_CONSTITUENCY", "BOOTH"];
const ids = ["Maharashtra", "Pune", "Kasba Peth", "Booth 1"];
const rows = ids.map((name, i) => ({
  id: name, name, code: "A" + i, parentId: ids[i-1] ?? null, levelType: levels[i],
  electionTypeCodesJson: [electionType], isActive: true,
}));
const config = { isActive: true, code: electionType, levelSchemaJson: levels };
const db = {
  electionTypeConfig: { findUnique: jest.fn(async () => config) },
  geoLocationNode: { findUnique: jest.fn(async ({ where }) => rows.find(n => n.id === where.id)) },
} as unknown as PrismaService;

describe("Geography validation", () => {
  it("validates each configured level, including booths", async () => {
    await expect(validatePath(db, { electionType, nodeIds: ids })).resolves.toEqual(rows);
    await expect(validatePath(db, { electionType, geoNodeId: ids[2], nodeIds: ids })).rejects.toThrow(BadRequestException);
    await expect(validatePath(db, { electionType, nodeIds: ["Maharashtra", "Lucknow", "Kasba Peth"] })).rejects.toThrow(BadRequestException);
    await expect(resolveGeography(db, { electionType, geoNodeId: ids[2], district: "Lucknow" })).rejects.toThrow(BadRequestException);
  });

  it("rejects disabled or misconfigured paths and ancestor cycles", async () => {
    const service = new GeographyService(db, {} as RedisService);
    jest.mocked(db.electionTypeConfig.findUnique).mockResolvedValueOnce({ ...config, isActive: false } as never);
    await expect(validatePath(db, { electionType, nodeIds: ids })).rejects.toThrow(BadRequestException);
    const tx = jest.fn(cb => cb(db));
    Object.assign(db, { $transaction: tx });
    await expect(service.saveNode({ parentId: ids[2] }, ids[0]!)).rejects.toThrow("cycle");
    await expect(service.saveNode({ parentId: ids[0] }, ids[2]!)).rejects.toThrow("hierarchy");
  });

  it("derives the state and district and rejects conflicting legacy fields", async () => {
    await expect(resolveGeography(db, { electionType, geoNodeId: ids[2] })).resolves.toMatchObject({
      state: ids[0], district: ids[1], constituencyName: ids[2],
    });
    await expect(resolveGeography(db, { electionType, state: "Uttar Pradesh", geoNodeId: ids[2] })).rejects.toThrow(BadRequestException);
    await expect(resolveGeography(db, { electionType, constituencyName: "Lucknow", geoNodeId: ids[2] })).rejects.toThrow(BadRequestException);
  });

  it("skips geography reads for legacy onboarding", async () => {
    await expect(resolveGeography({} as PrismaService, { electionType: "Vidhan Sabha", district: "Pune" })).resolves.toBeUndefined();
  });
});
