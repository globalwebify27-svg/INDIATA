import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { EnquiryStatus, OrganizationStatus, PlanType, Prisma, Role, UserStatus } from "@prisma/client";
import { RedisService } from "../../redis/redis.service";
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

  describe("distributor candidate approval", () => {
    const pending = {
      id: "pending-org", name: "Candidate Campaign", status: OrganizationStatus.PENDING,
      planType: PlanType.OFFICE_6M, electionType: "VIDHAN_SABHA", district: "Dhanbad",
      state: "Jharkhand", constituencyName: "Dhanbad Central", distributorId: "dist-1",
      createdAt: new Date("2026-01-02T10:00:00Z"),
      distributor: { companyName: "Ranchi Media", contactName: "A Test", phone: "90000" },
      users: [{ role: Role.CANDIDATE_ADMIN, name: "Test Candidate", phone: "91111", email: "candidate@example.in" }],
    };
    const redis = { del: jest.fn() };
    beforeEach(() => {
      redis.del.mockClear();
      service = new SuperAdminService(mockPrisma, redis as unknown as RedisService);
      mockPrisma.registrationEnquiry = {
        findMany: jest.fn().mockResolvedValue([{
          id: "public-1", fullName: "Public Applicant", mobile: "91234", status: EnquiryStatus.PENDING,
          electionType: "Vidhan Sabha", createdAt: new Date(),
        }]),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({ id: "public-1", status: EnquiryStatus.APPROVED }),
      };
      mockPrisma.organization.findUnique.mockResolvedValue(pending);
      mockPrisma.organization.findMany.mockImplementation(({ where }: any) => {
        if (where.status === OrganizationStatus.PENDING) return [pending];
        return where.status?.not === OrganizationStatus.PENDING ? [] : [pending];
      });
      mockPrisma.organization.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      mockPrisma.distributorTransaction = { updateMany: jest.fn().mockResolvedValue({ count: 1 }) };
    });

    it("merges public leads with pending workspaces on both review screens and excludes them from the directory", async () => {
      const requests = await service.getCandidateRequests();
      expect(requests).toHaveLength(2);
      expect(requests).toContainEqual(expect.objectContaining({
        id: pending.id, name: "Test Candidate", phone: "91111", email: "candidate@example.in",
        source: "Distributor Onboarding", distributorName: "Ranchi Media",
        planType: PlanType.OFFICE_6M, constituency: "Dhanbad Central, Dhanbad, Jharkhand", status: "Pending",
      }));
      expect(await service.getPendingApprovals()).toContainEqual(expect.objectContaining({
        id: pending.id, submittedBy: "Ranchi Media", status: "Actionable",
      }));
      expect(await service.getCandidates({})).toEqual([]);
      expect(mockPrisma.organization.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
        where: expect.objectContaining({ status: { not: OrganizationStatus.PENDING } }),
      }));
    });

    it("approves the workspace, admin and pending commission together and refreshes the directory", async () => {
      await service.handleCandidateRequest("admin", pending.id, "approve");
      expect(mockPrisma.organization.updateMany).toHaveBeenCalledWith({
        where: { id: pending.id, status: "PENDING", distributorId: "dist-1" }, data: { status: "ACTIVE" },
      });
      expect(mockPrisma.user.updateMany).toHaveBeenCalledWith({
        where: { organizationId: pending.id, role: Role.CANDIDATE_ADMIN, status: "PENDING_APPROVAL" },
        data: { status: "ACTIVE" },
      });
      expect(mockPrisma.distributorTransaction.updateMany).toHaveBeenCalledWith({
        where: { organizationId: pending.id, distributorId: "dist-1", status: "PENDING" },
        data: { status: "COMPLETED", settledAt: expect.any(Date) },
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: "admin", action: "DISTRIBUTOR_CANDIDATE_APPROVED", organizationId: pending.id }),
      });
      expect(redis.del).toHaveBeenCalledWith("superadmin:dashboard:overview");
      mockPrisma.organization.findMany.mockResolvedValueOnce([{ ...pending, status: OrganizationStatus.ACTIVE }]);
      expect(await service.getCandidates({})).toContainEqual(expect.objectContaining({ id: pending.id, status: "Active" }));
    });

    it("rejects without activating credentials or crediting commission", async () => {
      await service.handlePendingApproval("admin", pending.id, "reject");
      expect(mockPrisma.organization.updateMany.mock.calls[0][0].data.status).toBe("SUSPENDED");
      expect(mockPrisma.user.updateMany.mock.calls[0][0].data.status).toBe("INACTIVE");
      expect(mockPrisma.distributorTransaction.updateMany.mock.calls[0][0].data).toEqual({ status: "FAILED", settledAt: null });
      expect(mockPrisma.auditLog.create.mock.calls[0][0].data.action).toBe("DISTRIBUTOR_CANDIDATE_DECLINED");
      expect(redis.del).toHaveBeenCalledWith("superadmin:dashboard:overview");
    });

    it("rejects a lost review race before any user, commission or audit change", async () => {
      mockPrisma.organization.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.handlePendingApproval("admin", pending.id, "approve")).rejects.toThrow(ConflictException);
      expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.distributorTransaction.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.auditLog.create).not.toHaveBeenCalled();
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("requires an explicit decision and a pending admin, and rejects already-reviewed workspaces", async () => {
      await expect(service.handlePendingApproval("admin", pending.id, "verify")).rejects.toThrow(BadRequestException);
      mockPrisma.user.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.handleCandidateRequest("admin", pending.id, "approve")).rejects.toThrow(ConflictException);
      expect(mockPrisma.distributorTransaction.updateMany).not.toHaveBeenCalled();
      mockPrisma.organization.findUnique.mockResolvedValueOnce({ ...pending, status: OrganizationStatus.ACTIVE });
      await expect(service.handleCandidateRequest("admin", pending.id, "decline")).rejects.toThrow(ConflictException);
      expect(redis.del).not.toHaveBeenCalled();
    });

    it("retains registration lead approval and never activates an organization for a lead", async () => {
      mockPrisma.registrationEnquiry.findUnique.mockResolvedValueOnce({ id: "public-1" });
      await service.handleCandidateRequest("admin", "public-1", "approve");
      expect(mockPrisma.registrationEnquiry.update).toHaveBeenCalledWith({
        where: { id: "public-1" }, data: { status: EnquiryStatus.APPROVED },
      });
      expect(mockPrisma.organization.updateMany).not.toHaveBeenCalled();
    });

    it("prevents direct status toggles on unreviewed workspaces", async () => {
      mockPrisma.organization.findUnique.mockResolvedValueOnce(null);
      await expect(service.toggleCandidateStatus("admin", pending.id)).rejects.toThrow(NotFoundException);
      expect(mockPrisma.organization.findUnique).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: pending.id, status: { not: "PENDING" } }),
      });
    });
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

  it("returns Page 1 Platform Command Dashboard commandSummary in getCommandOverview", async () => {
    const now = new Date();
    const tenDaysAgo = new Date(now.getTime() - 10 * 86400000);

    mockPrisma.organization.findMany.mockResolvedValueOnce([
      {
        id: "org-review", name: "Review", status: OrganizationStatus.PENDING, planType: PlanType.OFFICE_6M,
        createdAt: now, slug: "cand-review", users: [], distributor: { companyName: "Local Distributor" },
      },
      {
        id: "org-1",
        name: "Candidate One",
        constituencyName: "Kasba",
        district: "Pune",
        electionType: "VIDHAN_SABHA",
        status: OrganizationStatus.ACTIVE,
        planType: PlanType.TRIAL_5D,
        hasAiMode: true,
        aiSeatsLimit: 5,
        distributor: null,
        createdAt: tenDaysAgo,
        users: [{ id: "u1", name: "C1", email: "c1@test.in", phone: "900", role: Role.CANDIDATE_ADMIN, status: UserStatus.ACTIVE, hasAiSeat: true, assignedBooths: [] }],
        _count: { broadcasts: 2 },
      },
      {
        id: "org-2",
        name: "Candidate Two",
        constituencyName: "Kothrud",
        district: "Pune",
        electionType: "VIDHAN_SABHA",
        status: OrganizationStatus.SUSPENDED,
        planType: PlanType.OFFICE_12M,
        hasAiMode: false,
        aiSeatsLimit: 0,
        distributor: null,
        createdAt: now,
        users: [{ id: "u2", name: "C2", email: "c2@test.in", phone: "901", role: Role.CANDIDATE_ADMIN, status: UserStatus.INACTIVE, hasAiSeat: false, assignedBooths: [] }],
        _count: { broadcasts: 0 },
      },
    ]);
    mockPrisma.registrationEnquiry = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "enq-1",
          enquiryNumber: "ENQ-001",
          fullName: "Applicant 1",
          candidateName: "Applicant 1",
          constituencyName: "Shirur",
          district: "Pune",
          electionType: "LOK_SABHA",
          partyName: "Independent",
          requestedServices: "Onboarding",
          status: EnquiryStatus.PENDING,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "enq-2",
          enquiryNumber: "ENQ-002",
          fullName: "Applicant 2",
          candidateName: "Applicant 2",
          constituencyName: "Baramati",
          district: "Pune",
          electionType: "VIDHAN_SABHA",
          partyName: "Independent",
          requestedServices: "Onboarding",
          status: EnquiryStatus.APPROVED,
          createdAt: now,
          updatedAt: now,
        },
      ]),
    };
    mockPrisma.subscriptionRequest = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "sub-1",
          referenceId: "SUB-001",
          candidateName: "Candidate One",
          constituency: "Kasba",
          planName: "Election Module",
          durationLabel: "12 Months",
          status: "PENDING",
          createdAt: now,
          updatedAt: now,
          reviewedAt: null,
        },
      ]),
    };
    mockPrisma.distributor.findMany.mockResolvedValueOnce([
      {
        id: "d1",
        applicationId: "DIST-1",
        onboardingType: "ADMIN_CREATED",
        isVisibleInDirectory: true,
        companyName: "Partner A",
        contactName: "A",
        cityTaluka: "Pune",
        district: "Pune",
        state: "Maharashtra",
        commissionRatePct: 18,
        status: "ACTIVE",
        createdAt: now,
        _count: { organizations: 1 },
      },
      {
        id: "d2",
        applicationId: "DIST-2",
        onboardingType: "SELF_REGISTERED",
        isVisibleInDirectory: false,
        companyName: "Partner B",
        contactName: "B",
        cityTaluka: "Nashik",
        district: "Nashik",
        state: "Maharashtra",
        commissionRatePct: 15,
        status: "PENDING_VERIFICATION",
        createdAt: now,
        _count: { organizations: 0 },
      },
      {
        id: "d3",
        applicationId: "DIST-3",
        onboardingType: "ADMIN_CREATED",
        isVisibleInDirectory: true,
        companyName: "Partner C",
        contactName: "C",
        cityTaluka: "Thane",
        district: "Thane",
        state: "Maharashtra",
        commissionRatePct: 12,
        status: "SUSPENDED",
        createdAt: now,
        _count: { organizations: 0 },
      },
    ]);
    mockPrisma.broadcastNotification = { findMany: jest.fn().mockResolvedValue([]) };
    mockPrisma.auditLog.findMany = jest.fn().mockResolvedValue([]);

    const overview = await service.getCommandOverview();
    expect(overview.commandSummary.pendingReviewRequestsCount).toBe(2);
    expect(overview.candidateOverview.enquiries).toContainEqual(expect.objectContaining({
      source: "DISTRIBUTOR", id: "org-review", status: "Pending",
    }));
    expect(overview.commandSummary.candidateFootprint).toEqual({
      total: 2,
      active: 1,
      inactive: 1,
      demo: 1,
      sale: 1,
    });
    expect(overview.commandSummary.distributors).toEqual({
      total: 2,
      active: 1,
      pendingApprovals: 1,
      suspended: 1,
    });
    expect(overview.commandSummary.subscriptions).toEqual({
      active: 1,
      expiringIn7Days: 1,
      upgradeRequests: 1,
      expired: 0,
    });
    expect(overview.commandSummary.enquiriesPipeline).toEqual({
      pendingReview: 3,
      underProcessing: 0,
      approvedThisWeek: 1,
      totalLogged: 4,
    });
  });

  it("maps Prisma P2002 unique violations in addCandidate to ConflictException instead of 500", async () => {
    mockPrisma.organization.findFirst = jest.fn().mockResolvedValue(null);
    mockPrisma.organization.create = jest.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "5.22.0",
      }),
    );

    await expect(
      service.addCandidate("admin-1", {
        name: "Rohan Deshmukh QA",
        email: "rohan.qa@example.com",
        phone: "+919155091163",
        username: "rohan_qa",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("catches case-insensitive username conflicts in addCandidate before transaction", async () => {
    mockPrisma.user.findFirst = jest.fn().mockResolvedValue({
      email: "other@example.com",
      phone: "+919999999999",
      username: "Rohan_QA",
    });

    await expect(
      service.addCandidate("admin-1", {
        name: "Rohan Deshmukh QA",
        email: "rohan.qa@example.com",
        phone: "+919155091163",
        username: "rohan_qa",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("rejects phone numbers exceeding 20 characters with BadRequestException", async () => {
    await expect(
      service.addCandidate("admin-1", {
        name: "Rohan Deshmukh QA",
        email: "rohan.qa@example.com",
        phone: "+91 9155091163 123456789",
        username: "rohan_qa",
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
