import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { UserRole } from "@rajtantra/common-types";
import request from "supertest";
import { GeographyModule } from "../src/modules/geography/geography.module";
import { AuthModule } from "../src/modules/auth/auth.module";
import { JwtAuthGuard } from "../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../src/common/guards/roles.guard";
import { PrismaModule } from "../src/prisma/prisma.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { RedisModule } from "../src/redis/redis.module";
import { RedisService } from "../src/redis/redis.service";

describe("Geography HTTP contracts", () => {
  let app: INestApplication;
  const code = "TEST_ASSEMBLY";
  const levels = ["STATE", "DISTRICT", "AC", "BOOTH"];
  const ids = ["Maharashtra", "Pune", "Kasba Peth", "Booth 1"];
  const nodes = ids.map((id, i) => ({
    id, code: "T" + i, name: id, levelType: levels[i], isActive: true,
    electionTypeCodesJson: [code], parentId: ids[i-1] ?? null,
  }));
  nodes.push({ ...nodes[0]!, id: "UP", name: "Uttar Pradesh" }, { ...nodes[1]!, id: "Lucknow", name: "Lucknow", parentId: "UP" });
  const configs: Array<{code: string; isActive: boolean}> = [];
  const cache = new Map<string, unknown>();
  const redis = {
    getJson: (key: string) => cache.get(key),
    setJson: (key: string, value: unknown) => cache.set(key, value),
    invalidatePrefix: jest.fn((prefix: string) => {
      for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
    }),
  };
  const byId = ({ where }: { where: { id: string } }) => nodes.find(n => n.id === where.id);
  const db = {
    electionTypeConfig: {
      create: ({ data }: any) => { configs.push({ ...data, isActive: true }); return data; },
      findMany: () => configs,
      findUnique: ({ where }: any) => configs.find(c => c.code === where.code),
    },
    geoLocationNode: {
      findUnique: byId,
      findMany: ({ where }: any) => nodes.filter(n => (where.parentId === undefined || n.parentId === where.parentId) && n.levelType === where.levelType),
      count: () => nodes.length,
      create: ({ data }: any) => ({ id: "new", ...data }),
    },
    $transaction: (callback: (tx: unknown) => unknown) => callback(db),
    user: {
      findFirst: () => null,
      findUnique: ({where}: any) => ({ role: where.id, organizationId: null, status: "ACTIVE",
        distributorProfile: { status: "ACTIVE", canAccessPortal: true } }),
    },
    registrationEnquiry: { findFirst: () => null, create: jest.fn(({ data }) => data) },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PrismaModule, RedisModule, GeographyModule, AuthModule],
    }).overrideProvider(PrismaService).useValue(db)
      .overrideProvider(RedisService).useValue(redis)
      .overrideProvider(JwtService).useValue({ verifyAsync: (role: string) => ({ sub: role, role }) })
      .compile();
    app = module.createNestApplication();
    app.useGlobalGuards(new JwtAuthGuard(module.get(Reflector), module.get(JwtService), module.get(PrismaService)), new RolesGuard(module.get(Reflector)));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });

  it("configures a hierarchy, cascades to booth, rejects cross-state paths and protects writes", async () => {
    const http = request(app.getHttpServer());
    const admin = "Bearer " + UserRole.SUPER_ADMIN;
    const config = { code, name: "Test Assembly", levelSchemaJson: levels };
    await http.post("/geography/admin/election-types").send(config).expect(401);
    await http.post("/geography/admin/election-types").set("Authorization", "Bearer " + UserRole.DISTRIBUTOR).send(config).expect(403);
    await http.post("/geography/admin/election-types").set("Authorization", admin).send(config).expect(201);
    await http.get("/geography/election-types").expect(200, [config].map(c => ({ ...c, isActive: true })));
    for (const [i, levelType] of levels.entries()) {
      const result = await http.get("/geography/nodes").query({ electionType: code, levelType, ...(i && { parentId: ids[i-1] }) }).expect(200);
      expect(result.body.items.map((node: any) => node.id)).toContain(ids[i]);
    }
    const result = await http.get("/geography/nodes/Booth%201/path").expect(200);
    expect(result.body.map((node: any) => node.id)).toEqual(ids);
    await http.post("/geography/validate-path").send({ electionType: code, nodeIds: ids }).expect(200);
    await http.post("/geography/validate-path").send({ electionType: code, nodeIds: ["Maharashtra", "Lucknow"] }).expect(400);
    expect(cache.size).toBeGreaterThan(0);
    await http.post("/geography/admin/nodes").set("Authorization", admin)
      .send({ name: "Booth 2", code: "T4", levelType: "BOOTH", parentId: ids[2], electionTypeCodesJson: [code] }).expect(201);
    expect(redis.invalidatePrefix).toHaveBeenCalledWith("geography:");
    expect(cache.size).toBe(0);
  });

  it("accepts legacy free-text registration enquiries", async () => {
    await request(app.getHttpServer()).post("/auth/register-enquiry").send({
      fullName: "Test User", mobile: "9123456789", password: "demo-password",
      candidateName: "Test Candidate", candidateType: "Independent", candidateContact: "9123456788",
      partyName: "Independent", electionType: "Vidhan Sabha", state: "Maharashtra",
      district: "Pune", constituencyName: "Kasba Peth",
    }).expect(201);
    expect(db.registrationEnquiry.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ district: "Pune", constituencyName: "Kasba Peth" }),
    }));
  });
});
