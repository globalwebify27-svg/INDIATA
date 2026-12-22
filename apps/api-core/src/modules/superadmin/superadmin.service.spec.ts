import { BadRequestException } from "@nestjs/common";
import { PlanType, Role, UserStatus } from "@prisma/client";
import { SuperAdminService } from "./superadmin.service";

describe("SuperAdminService (Distributors, Campaigns & AI Governance)", () => {
  let service: SuperAdminService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "usr-dist-1",
          ...data,
        })),
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      roleDefinition: {
        findUnique: jest.fn().mockResolvedValue({ id: "role-dist" }),
      },
      userRole: {
        create: jest.fn().mockResolvedValue({}),
      },
      portal: {
        findUnique: jest.fn().mockResolvedValue({ id: "portal-dist" }),
      },
      portalAssignment: {
        create: jest.fn().mockResolvedValue({}),
      },
      distributor: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "dist-1",
          ...data,
          createdAt: new Date(),
        })),
        findMany: jest.fn().mockResolvedValue([]),
      },
      organization: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "org-ai",
            name: "AI Candidate",
            constituencyName: "Kasba Peth",
            electionType: "VIDHAN_SABHA",
            planType: PlanType.ELECTION_MODULE,
            hasAiMode: true,
            aiSeatsLimit: 10,
            aiCreditsPool: 100000,
            aiCreditsUsed: 25000,
            createdAt: new Date(),
            users: [
              { id: "u-adm-1", name: "Anand Shinde", role: Role.CANDIDATE_ADMIN, hasAiSeat: true, aiTokensUsed: 0 },
              { id: "u-kar-1", name: "Karyakarta A", role: Role.KARYAKARTA, hasAiSeat: true, aiTokensUsed: 4000 },
            ],
          },
          {
            id: "org-trial",
            name: "Trial Candidate",
            constituencyName: "Kothrud",
            electionType: "MUNICIPAL_CORPORATION",
            planType: PlanType.TRIAL_5D,
            hasAiMode: false,
            aiSeatsLimit: 0,
            aiCreditsPool: 0,
            aiCreditsUsed: 0,
            createdAt: new Date(),
            users: [
              { id: "u-adm-2", name: "Trial User", role: Role.CANDIDATE_ADMIN, hasAiSeat: false, aiTokensUsed: 0 },
            ],
          },
        ]),
        findUnique: jest.fn().mockResolvedValue({
          id: "org-ai",
          planType: PlanType.ELECTION_MODULE,
          aiSeatsLimit: 1,
          users: [
            { id: "u-kar-1", hasAiSeat: true },
            { id: "u-kar-2", hasAiSeat: false },
          ],
        }),
      },
      portalProfileSettings: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    mockPrisma.$transaction = jest.fn().mockImplementation(async (fn) => fn(mockPrisma));
    service = new SuperAdminService(mockPrisma);
  });

  it("onboards direct admin distributors without eKYC and marks Admin Bypassed", async () => {
    const res = await service.addDistributor("admin-1", {
      fullName: "Vikram Deshmukh",
      username: "vikram_pune",
      phone: "+919822011223",
      email: "vikram@partner.in",
      state: "Maharashtra",
      district: "Pune",
      cityTaluka: "Baramati",
    });

    expect(res.onboardingType).toBe("ADMIN_CREATED");
    expect(res.ekycStatus).toBe("Admin Bypassed");
    expect(res.loginUrl).toBe("/distributor/login");
    expect(res.username).toBe("vikram_pune");
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          role: Role.DISTRIBUTOR,
          status: UserStatus.ACTIVE,
        }),
      }),
    );
  });

  it("returns only plan-enabled AI candidates in getAiDashboard (plan-driven)", async () => {
    const dashboard = await service.getAiDashboard();
    expect(dashboard.activePlans).toHaveLength(1);
    expect(dashboard.activePlans[0]!.id).toBe("org-ai");
    expect(dashboard.kpis.totalActiveAiPlans).toBe(1);
    expect(dashboard.kpis.totalCreditsAllocated).toBe(100000);
  });

  it("enforces Karyakarta AI slot ceiling when granting AI seats", async () => {
    await expect(
      service.updateKaryakartaAiAccess("admin-1", "org-ai", {
        mode: "batch",
        updates: [{ userId: "u-kar-2", hasAiSeat: true }],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
