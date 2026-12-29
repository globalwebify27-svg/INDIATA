import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { UserRole } from "@rajtantra/common-types";
import { env } from "../src/config/env.config";

describe("TenantIsolation (e2e)", () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const mockPrismaService = {
    isHealthy: jest.fn().mockResolvedValue(true),
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    user: { findUnique: jest.fn() },
    voter: {
      findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn(),
    },
    pollingBooth: { findMany: jest.fn(), count: jest.fn() },
    phoneBookContact: { findMany: jest.fn(), count: jest.fn(), groupBy: jest.fn(), upsert: jest.fn() },
    phoneBookSyncLog: { findFirst: jest.fn() },
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
    voterSurveyRecord: { count: jest.fn(), findMany: jest.fn() },
    voterCorrectionRequest: { count: jest.fn(), findMany: jest.fn() },
    issueTicket: { count: jest.fn(), findMany: jest.fn() },
    voterSlipDispatch: { count: jest.fn(), findMany: jest.fn() },
    voterObjection: { count: jest.fn(), findMany: jest.fn() },
    distributor: { findFirst: jest.fn(), create: jest.fn() },
    organization: {
      findUnique: jest.fn(),
    },
  };

  const candidate = {
    role: UserRole.CANDIDATE_ADMIN, status: "ACTIVE", organizationId: "org-kasba-01",
    organization: { status: "ACTIVE" },
  };

  beforeAll(async () => {
    mockPrismaService.user.findUnique.mockResolvedValue(candidate);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/organizations/current - 401 Unauthorized without Bearer token", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/organizations/current")
      .expect(401);
  });

  it("GET /api/v1/organizations/current - 200 OK for authenticated Candidate Admin with own org", async () => {
    const token = await jwtService.signAsync(
      {
        sub: "user-001",
        email: "candidate@rajtantra.in",
        phone: "+919876543212",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-kasba-01",
        hasAiSeat: true,
      },
      { secret: env.JWT_ACCESS_SECRET },
    );

    mockPrismaService.organization.findUnique.mockResolvedValue({
      id: "org-kasba-01",
      name: "Kasba Peth War Room",
      slug: "kasba-peth-war-room",
      status: "ACTIVE",
      planType: "ELECTION_MODULE",
      hasAiMode: true,
      aiSeatsLimit: 5,
      state: "Maharashtra",
      district: "Pune",
      constituencyName: "Kasba Peth",
      electionType: "VIDHAN_SABHA",
      pollingDate: new Date("2026-11-20"),
      createdAt: new Date(),
    });

    const response = await request(app.getHttpServer())
      .get("/api/v1/organizations/current")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.id).toBe("org-kasba-01");
  });

  it("GET /api/v1/organizations/:organizationId - 403 Forbidden when attempting cross-tenant access", async () => {
    // User belongs to org-kasba-01
    const token = await jwtService.signAsync(
      {
        sub: "user-001",
        email: "candidate@rajtantra.in",
        phone: "+919876543212",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-kasba-01",
        hasAiSeat: true,
      },
      { secret: env.JWT_ACCESS_SECRET },
    );

    // Tries to access org-kothrud-999
    const response = await request(app.getHttpServer())
      .get("/api/v1/organizations/org-kothrud-999")
      .set("Authorization", `Bearer ${token}`)
      .expect(403);

    expect(response.body.success).toBe(false);
    expect(response.body.message).toContain(
      "Cross-tenant data access is strictly prohibited",
    );
  });

  describe("B6 request boundaries", () => {
    const account = { ...candidate, organizationId: "org-a" };
    async function tokenFor(role = UserRole.CANDIDATE_ADMIN) {
      const organizationId = role === UserRole.DISTRIBUTOR ? null : account.organizationId;
      mockPrismaService.user.findUnique.mockResolvedValue({ ...account, role, organizationId });
      const token = await jwtService.signAsync(
        { sub: "user-a", role, organizationId }, { secret: env.JWT_ACCESS_SECRET },
      );
      return { Authorization: "Bearer " + token };
    }

    it("checks the header, query and body independently of matching tenant selectors", async () => {
      const auth = await tokenFor();
      const http = request(app.getHttpServer());
      await http.get("/api/v1/organizations/current").set(auth).set("x-organization-id", "org-b").expect(403);
      await http.get("/api/v1/organizations/org-a?organizationId=org-b").set(auth).expect(403);
      await http.post("/api/v1/surveys?organizationId=org-a").set(auth).send({ organizationId: "org-b" }).expect(403);
    });

    it("rejects replay after user or tenant suspension", async () => {
      const auth = await tokenFor();
      const route = "/api/v1/organizations/current";
      mockPrismaService.user.findUnique.mockResolvedValueOnce({ ...account, status: "SUSPENDED" });
      await request(app.getHttpServer()).get(route).set(auth).expect(401);
      mockPrismaService.user.findUnique.mockResolvedValueOnce({ ...account, organization: { status: "SUSPENDED" } });
      await request(app.getHttpServer()).get(route).set(auth).expect(401);
    });

    it("denies unmapped distributors before provisioning or listing accounts", async () => {
      const auth = await tokenFor(UserRole.DISTRIBUTOR);
      await request(app.getHttpServer()).get("/api/v1/distributor/candidates").set(auth).expect(403);
      expect(mockPrismaService.distributor.create).not.toHaveBeenCalled();
    });

    const fieldUser = {
      ...account, role: UserRole.KARYAKARTA,
      assignedBooths: JSON.stringify({
        booths: ["5"], serialFrom: 1, serialTo: 200, extraPermissions: ["HARKAT_OBJECTIONS"],
      }),
    };

    it.each([
      ["tickets", mockPrismaService.issueTicket],
      ["surveys", mockPrismaService.voterSurveyRecord],
      ["surveys/corrections/list", mockPrismaService.voterCorrectionRequest],
      ["harkat/objections", mockPrismaService.voterObjection],
      ["slips", mockPrismaService.voterSlipDispatch],
    ] as const)("limits %s to the live voter relation for lists and totals", async (route, model) => {
      const auth = await tokenFor(UserRole.KARYAKARTA);
      mockPrismaService.user.findUnique.mockResolvedValue(fieldUser);
      const http = request(app.getHttpServer());
      const url = "/api/v1/" + route;
      await http.get(url + "?boothNumber=6").set(auth).expect(403);
      model.findMany.mockResolvedValue([]);
      model.count.mockResolvedValue(0);
      await http.get(url).set(auth).expect(200);
      const where = {
        organizationId: "org-a",
        voter: { organizationId: "org-a", boothNumber: { in: ["5"] }, serialNumber: { gte: 1, lte: 200 } },
      };
      expect(model.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
      expect(model.count).toHaveBeenCalledWith({ where });
    });

    it("prevents a worker from submitting a survey for serial 201", async () => {
      const auth = await tokenFor(UserRole.KARYAKARTA);
      mockPrismaService.user.findUnique.mockResolvedValue(fieldUser);
      mockPrismaService.voter.findFirst.mockImplementation(async ({ where }) =>
        where.serialNumber?.lte >= 201 ? { id: "v-201" } : null);
      await request(app.getHttpServer()).post("/api/v1/surveys").set(auth)
        .send({ voterId: "v-201" }).expect(403);
      expect(mockPrismaService.voter.findFirst).toHaveBeenCalledWith({
        where: { organizationId: "org-a", id: "v-201", boothNumber: { in: ["5"] }, serialNumber: { gte: 1, lte: 200 } },
      });
    });
  });

  describe("Live voter profile routes", () => {
    const organizationId = "org-a";
    const scope = {
      organizationId, boothNumber: { in: ["009A"] }, serialNumber: { gte: 20, lte: 39 },
    };
    const voterId = "v-21";
    async function authorized(role: UserRole, tenant = organizationId) {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...candidate, role, organizationId: tenant,
        assignedBooths: JSON.stringify({ booths: ["009A"], serialFrom: 20, serialTo: 39 }),
      });
      const token = await jwtService.signAsync(
        { sub: "user-" + tenant, role, organizationId: tenant, name: "Profile tester", hasAiSeat: true },
        { secret: env.JWT_ACCESS_SECRET },
      );
      return { Authorization: "Bearer " + token };
    }

    beforeEach(() => {
      jest.clearAllMocks();
      mockPrismaService.user.findUnique.mockResolvedValue({
        status: "ACTIVE", assignedBooths: JSON.stringify({ booths: ["009A"], serialFrom: 20, serialTo: 39 }),
      });
      mockPrismaService.voter.findFirst.mockResolvedValue(null);
    });

    it("fails closed on an empty booth assignment, including turnout corrections", async () => {
      const auth = await authorized(UserRole.KARYAKARTA);
      mockPrismaService.user.findUnique.mockResolvedValue({ ...candidate, role: UserRole.KARYAKARTA, organizationId, assignedBooths: null });
      await request(app.getHttpServer()).patch("/api/v1/voters/" + voterId + "/turnout")
        .set(auth).send({ isVoted: false, reason: "Correction" }).expect(403);
      expect(mockPrismaService.voter.findFirst).not.toHaveBeenCalled();
      expect(mockPrismaService.voter.update).not.toHaveBeenCalled();
    });

    it("restricts correction proposals, reviews and booth selection at the HTTP boundary", async () => {
      const credentials = await authorized(UserRole.KARYAKARTA);
      const http = request(app.getHttpServer());
      await http.post("/api/v1/surveys/corrections/propose").set(credentials)
        .send({ voterId, proposedDataJson: JSON.stringify({ age: 40 }), reason: "Verified correction" }).expect(403);
      expect(mockPrismaService.voter.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, id: voterId },
      }));
      await http.patch("/api/v1/surveys/corrections/request/review").set(credentials)
        .send({ status: "APPROVED" }).expect(403);
      await http.post("/api/v1/tickets").set(credentials)
        .send({ voterId, voterBooth: "another-booth", category: "Other", description: "Issue report" }).expect(403);
      expect(mockPrismaService.voter.update).not.toHaveBeenCalled();
    });

    it("rejects foreign or unassigned profile reads and writes before a mutation", async () => {
      const auth = await authorized(UserRole.KARYAKARTA);
      const http = request(app.getHttpServer());
      const path = "/api/v1/voters/" + voterId;
      await http.get(path).set(auth).expect(403);
      await http.patch(path + "/turnout").set(auth).send({ isVoted: true }).expect(403);
      await http.patch(path + "/classification").set(auth).send({ classification: "NEUTRAL" }).expect(403);
      await http.post("/api/v1/surveys").set(auth).send({ voterId }).expect(403);
      await http.post("/api/v1/tickets").set(auth).send({ voterId, category: "Other", description: "Test" }).expect(403);
      await http.post("/api/v1/slips/dispatch").set(auth).send({ voterId }).expect(403);
      for (const [query] of mockPrismaService.voter.findFirst.mock.calls) {
        expect(query.where).toEqual({ ...scope, id: voterId });
      }
      expect(mockPrismaService.voter.findFirst).toHaveBeenCalledTimes(6);
      expect(mockPrismaService.voter.update).not.toHaveBeenCalled();
    });

    it("rejects a wrong mobile contract and logs the authenticated actor for a scoped turnout update", async () => {
      const auth = await authorized(UserRole.KARYAKARTA);
      const path = "/api/v1/voters/" + voterId + "/turnout";
      const http = request(app.getHttpServer());
      await http.patch(path).set(auth).send({ hasVoted: true }).expect(422);
      mockPrismaService.user.findUnique.mockResolvedValueOnce({ ...candidate, role: UserRole.KARYAKARTA, organizationId });
      mockPrismaService.voter.findFirst.mockResolvedValueOnce({ id: voterId, boothNumber: "009A" });
      mockPrismaService.voter.update.mockResolvedValueOnce({
        id: voterId, isVoted: true, turnoutAudits: [{ status: "VOTED" }],
      });
      const result = await http.patch(path).set(auth).send({ isVoted: true }).expect(200);
      expect(result.body.data.isVoted).toBe(true);
      expect(result.body.data.turnoutAudits[0].status).toBe("VOTED");
      expect(mockPrismaService.voter.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, id: voterId },
        data: expect.objectContaining({
          turnoutAudits: { create: expect.objectContaining({
            organizationId, actingUserId: "user-org-a", status: "VOTED", boothNumber: "009A",
          }) },
        }),
      }));
    });

    it("enforces portal write roles and validation before saving a profile", async () => {
      const worker = await authorized(UserRole.KARYAKARTA);
      const path = "/api/v1/voters/" + voterId;
      const http = request(app.getHttpServer());
      await http.patch(path).set(worker).send({ name: "Edit attempted" }).expect(403);
      await http.post(path + "/notes").set(worker).send({ text: "   " }).expect(422);
      mockPrismaService.voter.update.mockResolvedValueOnce({ notes: [{ text: "Visit" }] });
      await http.post(path + "/notes").set(worker).send({ text: " Visit " }).expect(201);
      expect(mockPrismaService.voter.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, id: voterId },
        data: { notes: { create: expect.objectContaining({ organizationId, text: "Visit", authorId: "user-org-a" }) } },
      }));
      mockPrismaService.voter.findFirst.mockResolvedValueOnce({ id: voterId });
      const admin = await authorized(UserRole.CANDIDATE_ADMIN);
      mockPrismaService.voter.update.mockResolvedValueOnce({ id: voterId, tagsJson: ["Volunteer"] });
      await http.patch(path).set(admin).send({ tagsJson: ["Volunteer"], quickFlagsJson: { verified: true, heart: false } }).expect(200);
      expect(mockPrismaService.voter.update).toHaveBeenLastCalledWith(expect.objectContaining({
        where: { id: voterId, organizationId },
        data: expect.objectContaining({ tagsJson: ["Volunteer"], quickFlagsJson: { verified: true, heart: false } }),
      }));
    });

    it("uses the candidate tenant on all booth pages, and filters worker counts by serial range", async () => {
      const http = request(app.getHttpServer());
      mockPrismaService.pollingBooth.findMany.mockResolvedValue([
        { boothNumber: "009A", boothName: "School", _count: { voters: 9 } },
      ]);
      mockPrismaService.pollingBooth.count.mockResolvedValue(201);
      const path = "/api/v1/booths?lightweight=true&limit=100&page=2";
      for (const tenant of ["org-a", "org-b"]) {
        const response = await http.get(path).set(await authorized(UserRole.CANDIDATE_ADMIN, tenant)).expect(200);
        expect(response.body.data.meta.totalPages).toBe(3);
        expect(mockPrismaService.pollingBooth.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
          where: { organizationId: tenant }, skip: 100, take: 100,
        }));
      }
      await http.get(path).set(await authorized(UserRole.KARYAKARTA)).expect(200);
      const [query] = mockPrismaService.pollingBooth.findMany.mock.calls[2]!;
      expect(query.where).toMatchObject({ organizationId, boothNumber: scope.boothNumber });
      expect(query.select._count.select.voters.where).toMatchObject(scope);
    });

    it("keeps dossier history and household lookups inside the authenticated tenant", async () => {
      const auth = await authorized(UserRole.CANDIDATE_ADMIN);
      mockPrismaService.voter.findFirst.mockResolvedValueOnce({
        id: voterId, organizationId, familyId: null, boothNumber: null, isVoted: true,
        surveys: [], surveyor: null, tickets: [], slipDispatches: [], notes: [],
        turnoutAudits: [{ id: "audit-1", status: "VOTED" }],
      });
      const path = "/api/v1/voters/" + voterId;
      const { body } = await request(app.getHttpServer()).get(path).set(auth).expect(200);
      expect(body.data.turnoutAudits[0].status).toBe("VOTED");
      const [args] = mockPrismaService.voter.findFirst.mock.calls[0]!;
      expect(args.where).toEqual({ id: voterId, organizationId });
      for (const key of ["notes", "turnoutAudits", "slipDispatches", "surveys", "tickets"]) {
        expect(args.include[key].where).toEqual({ organizationId });
        expect(Array.isArray(body.data[key])).toBe(true);
      }
      const authB = await authorized(UserRole.CANDIDATE_ADMIN, "org-b");
      await request(app.getHttpServer()).get(path).set(authB).expect(404);
      expect(mockPrismaService.voter.findFirst.mock.calls[1]![0].where).toEqual({ id: voterId, organizationId: "org-b" });
    });

    it("accepts family and notes and saves an unknown EPIC without a voter link", async () => {
      const auth = await authorized(UserRole.KARYAKARTA);
      const http = request(app.getHttpServer());
      mockPrismaService.phoneBookContact.upsert.mockResolvedValueOnce({ id: "contact-1" });
      await http.post("/api/v1/phone-book").set(auth).send({
        name: "Scoped contact", phone: "9000000001", familyName: "Patil", notes: "Follow up",
        linkedEpicId: " test123 ", boothNumber: "901",
      }).expect(201);
      expect(mockPrismaService.voter.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, epicId: "TEST123" },
      }));
      expect(mockPrismaService.phoneBookContact.upsert).toHaveBeenCalledWith(expect.objectContaining({
        create: expect.objectContaining({
          organizationId, ownerUserId: "user-org-a", familyName: "Patil", notes: "Follow up",
          linkedVoterId: null, boothNumber: null, linkedEpicId: "TEST123", matchStatus: "UNMAPPED",
        }),
      }));
      await http.get("/api/v1/phone-book?limit=500").set(auth).expect(422);
    });
  });
});
