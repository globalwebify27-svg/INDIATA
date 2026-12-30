import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException, BadRequestException } from "@nestjs/common";
import { DistributorService } from "./distributor.service";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  UserRole,
  CommissionPlanType,
} from "@rajtantra/common-types";

describe("DistributorService", () => {
  let service: DistributorService;
  let prisma: any;

  const mockUser: AuthenticatedUser = {
    id: "usr-dist-01",
    email: "distributor@indiata.in",
    phone: "+919876543211",
    name: "Vikas Deshmukh",
    role: UserRole.DISTRIBUTOR,
    organizationId: null,
    hasAiSeat: true,
  };

  const mockDistributor = {
    id: "dist-001",
    companyName: "Sahyadri Franchise & Media Solutions",
    contactName: "Vikas Deshmukh",
    email: "distributor@indiata.in",
    phone: "+919876543211",
    userId: mockUser.id,
    canAccessPortal: true,
    status: "ACTIVE",
    commissionRatePct: 20.0,
    bankAccountName: "Sahyadri Franchise Pvt Ltd",
    bankAccountNumber: "50200012345678",
    bankIfsc: "HDFC0000123",
    bankName: "HDFC Bank, FC Road Branch",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((operation) => Array.isArray(operation) ? Promise.all(operation) : operation(prisma)),
      distributor: {
        findFirst: jest.fn().mockResolvedValue(mockDistributor),
        findUnique: jest.fn().mockResolvedValue(mockDistributor),
        create: jest.fn().mockResolvedValue(mockDistributor),
        update: jest.fn().mockResolvedValue(mockDistributor),
      },
      distributorTransaction: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "txn-1",
            transactionRef: "TXN-2026-001",
            distributorId: mockDistributor.id,
            organizationId: "org-1",
            planType: "ELECTION_MODULE",
            grossAmount: 500000,
            commissionRatePct: 20.0,
            commissionAmount: 100000,
            status: "COMPLETED",
            paymentMethod: "NEFT",
            utrNumber: "UTR123",
            settledAt: new Date(),
            createdAt: new Date(),
            organization: { name: "Kasba Campaign", constituencyName: "Kasba Peth" },
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: "txn-2",
            ...data,
            createdAt: new Date(),
          }),
        ),
      },
      distributorPayout: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "pay-1",
            payoutNumber: "PAY-2026-001",
            distributorId: mockDistributor.id,
            amount: 25000,
            status: "SETTLED",
            requestedAt: new Date(),
            settledAt: new Date(),
            utrNumber: "UTR456",
            remarks: "Jan settlement",
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: "pay-2",
            ...data,
            requestedAt: new Date(),
          }),
        ),
      },
      organization: {
        count: jest.fn().mockResolvedValue(5),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "org-1",
            name: "Anand Shinde Campaign",
            slug: "can-001",
            constituencyName: "Kasba Peth",
            district: "Pune",
            state: "Maharashtra",
            electionType: "Vidhan Sabha",
            planType: "ELECTION_MODULE",
            status: "ACTIVE",
            subscriptionExpiresAt: new Date(),
            createdAt: new Date(),
            users: [{ name: "Anand Shinde", phone: "+919876543212", email: "candidate@indiata.in" }],
            _count: { users: 12, voters: 9237 },
          },
        ]),
        findFirst: jest.fn().mockResolvedValue({
          id: "org-1",
          name: "Anand Shinde Campaign",
          slug: "can-001",
          constituencyName: "Kasba Peth",
          district: "Pune",
          state: "Maharashtra",
          electionType: "Vidhan Sabha",
          planType: "ELECTION_MODULE",
          status: "ACTIVE",
          subscriptionExpiresAt: new Date(),
          createdAt: new Date(),
          users: [],
          _count: { users: 12, voters: 9237 },
        }),
        create: jest.fn().mockResolvedValue({
          id: "org-new",
          name: "New Candidate Campaign",
          slug: "can-999",
          constituencyName: "Kothrud",
          district: "Pune",
          state: "Maharashtra",
          electionType: "Vidhan Sabha",
          planType: "ELECTION_MODULE",
          status: "ACTIVE",
        }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "usr-new" }),
        update: jest.fn().mockResolvedValue({ id: "kar-1" }),
      },
      roleDefinition: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      portal: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      portalProfileSettings: {
        create: jest.fn().mockResolvedValue({ id: "pps-new" }),
      },
      registrationEnquiry: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "enq-1",
            enquiryNumber: "ENQ-2026-001",
            fullName: "Ramesh Pawar",
            candidateName: "Ramesh Pawar",
            mobile: "+919822100000",
            email: "ramesh@gmail.com",
            partyName: "Aspirant",
            electionType: "Vidhan Sabha",
            constituencyName: "Kothrud",
            district: "Pune",
            status: "PENDING",
            requestedServices: "Election Suite",
            createdAt: new Date(),
          },
        ]),
        create: jest.fn().mockResolvedValue({
          id: "enq-new",
          enquiryNumber: "ENQ-2026-999",
          candidateName: "Sunil Joshi",
          constituencyName: "Shivajinagar",
          status: "PENDING",
          createdAt: new Date(),
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DistributorService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<DistributorService>(DistributorService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("resolveDistributor", () => {
    it("refuses unmapped distributors without provisioning any account", async () => {
      prisma.distributor.findFirst.mockResolvedValue(null);
      await expect(service.resolveDistributor(mockUser)).rejects.toMatchObject({ status: 403 });
      expect(prisma.distributor.findFirst).toHaveBeenCalledWith({ where: { userId: mockUser.id } });
      expect(prisma.distributor.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.distributor.create).not.toHaveBeenCalled();
    });

    it.each(["PENDING", "SUSPENDED", "REJECTED", "INACTIVE"])("blocks %s accounts", async (status) => {
      prisma.distributor.findFirst.mockResolvedValue({ ...mockDistributor, status });
      await expect(service.resolveDistributor(mockUser)).rejects.toMatchObject({ status: 403 });
    });

    it("requires super admins to select a distributor", async () => {
      const admin = { ...mockUser, role: UserRole.SUPER_ADMIN };
      await expect(service.resolveDistributor(admin)).rejects.toMatchObject({ status: 403 });
      await service.resolveDistributor(admin, mockDistributor.id);
      expect(prisma.distributor.findFirst).toHaveBeenCalledWith({ where: { id: mockDistributor.id } });
    });

    it("blocks foreign candidate reads, changes and ledger entries", async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      await expect(service.getCandidateById("a", "b")).rejects.toMatchObject({ status: 404 });
      await expect(service.updateCandidatePermissions("a", "b", {} as any)).rejects.toMatchObject({ status: 404 });
      await expect(service.recordTransaction("a", { organizationId: "b" } as any)).rejects.toMatchObject({ status: 403 });
      expect(prisma.organization.findFirst).toHaveBeenCalledTimes(3);
      for (const [args] of prisma.organization.findFirst.mock.calls) {
        expect(args.where).toEqual({ id: "b", distributorId: "a" });
      }
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.distributorTransaction.create).not.toHaveBeenCalled();
    });

    it("resolves distributor for user", async () => {
      const res = await service.resolveDistributor(mockUser);
      expect(res.id).toBe(mockDistributor.id);
      expect(prisma.distributor.findFirst).toHaveBeenCalled();
    });
  });

  describe("getLedgerSummary", () => {
    it("calculates turnover, commission, and available balance correctly", async () => {
      const summary = await service.getLedgerSummary(mockDistributor.id);

      expect(summary.grossTurnover).toBe(500000);
      expect(summary.totalCommission).toBe(100000);
      expect(summary.settledPayouts).toBe(25000);
      expect(summary.availableBalance).toBe(75000); // 100000 - 25000
      expect(summary.totalCandidates).toBe(5);
    });

    it("throws NotFoundException if distributor not found", async () => {
      prisma.distributor.findUnique.mockResolvedValue(null);
      await expect(service.getLedgerSummary("invalid-id")).rejects.toThrow(NotFoundException);
    });
  });

  describe("getTransactions", () => {
    it("returns paginated transactions list", async () => {
      const res = await service.getTransactions(mockDistributor.id, { page: 1, limit: 10 });
      expect(res.transactions).toHaveLength(1);
      expect(res.transactions[0]?.grossAmount).toBe(500000);
      expect(res.meta.total).toBe(1);
    });
  });

  describe("recordTransaction", () => {
    it("records a commission transaction", async () => {
      const res = await service.recordTransaction(mockDistributor.id, {
        planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 200000,
        commissionRatePct: 20,
        paymentMethod: "Bank Transfer (NEFT)",
      });

      expect(res.grossAmount).toBe(200000);
      expect(res.commissionAmount).toBe(40000); // 20% of 200,000
      expect(prisma.distributorTransaction.create).toHaveBeenCalled();
    });
  });

  describe("requestPayout", () => {
    it("creates payout request when requested amount <= available balance", async () => {
      const res = await service.requestPayout(mockDistributor.id, {
        amount: 50000,
        remarks: "February settlement",
      });

      expect(res.success).toBe(true);
      expect(res.payout.amount).toBe(50000);
      expect(prisma.distributorPayout.create).toHaveBeenCalled();
    });

    it("throws BadRequestException if requested amount exceeds available balance", async () => {
      await expect(
        service.requestPayout(mockDistributor.id, {
          amount: 200000, // Available is 75000
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("getCandidates", () => {
    it("returns paginated candidate organizations", async () => {
      const res = await service.getCandidates(mockDistributor.id, { page: 1, limit: 10 });
      expect(res.candidates).toHaveLength(1);
      expect(res.candidates[0]?.candidateName).toBe("Anand Shinde");
      expect(res.meta.total).toBe(5);
    });
  });

  describe("onboardCandidate", () => {
    it("creates candidate organization and initial commission transaction", async () => {
      const res = await service.onboardCandidate(mockDistributor.id, {
        candidateName: "Pooja Gaikwad",
        mobile: "+919822055665",
        partyName: "Independent",
        electionType: "Vidhan Sabha",
        constituencyName: "Kasba Peth",
        district: "Pune",
        planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 150000,
      });

      expect(res.success).toBe(true);
      expect(res.candidate.candidateName).toBe("Pooja Gaikwad");
      expect(res.message).toBe("Pending Super Admin Approval");
      expect(res.candidate.status).toBe("PENDING");
      expect(res.candidate.commissionEarned).toBe(0);
      expect(res.candidate.commissionPending).toBe(30000);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: "PENDING_APPROVAL", role: "CANDIDATE_ADMIN" }),
      });
      expect(prisma.organization.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: "PENDING", distributorId: mockDistributor.id, state: "Maharashtra", district: "Pune", constituencyName: "Kasba Peth" }),
      }));
      expect(prisma.distributorTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: "PENDING", settledAt: null, commissionAmount: 30000 }),
      });
    });

    it("prevents manual commission booking while a candidate is pending", async () => {
      prisma.organization.findFirst.mockResolvedValueOnce({ id: "pending", status: "PENDING" });
      await expect(service.recordTransaction(mockDistributor.id, {
        organizationId: "pending", planType: CommissionPlanType.ELECTION_MODULE, grossAmount: 150000,
      } as any)).rejects.toThrow("Super Admin approval");
      expect(prisma.distributorTransaction.create).not.toHaveBeenCalled();
    });

    it("uses the submitted state for candidates outside Maharashtra", async () => {
      await service.onboardCandidate(mockDistributor.id, {
        candidateName: "Test Candidate", mobile: "+919822055665", partyName: "Independent",
        electionType: "Vidhan Sabha", constituencyName: "Lucknow Central",
        state: "Uttar Pradesh", district: "Lucknow", planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 150000,
      });
      expect(prisma.organization.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ state: "Uttar Pradesh", district: "Lucknow" }),
      }));
    });

    it("persists whiteLabel branding, social links, support number, and image assets into portalProfileSettings", async () => {
      prisma.roleDefinition.findUnique.mockResolvedValueOnce({ id: "candidate-role" });
      prisma.portal.findUnique.mockResolvedValueOnce({ id: "candidate-portal" });
      await service.onboardCandidate(mockDistributor.id, {
        candidateName: "Pooja Gaikwad",
        mobile: "+919822055665",
        partyName: "Independent",
        electionType: "Vidhan Sabha",
        constituencyName: "Kasba Peth",
        district: "Pune",
        planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 150000,
        whiteLabel: {
          appTitle: "r Connect",
          facebookUrl: "https://facebook.com/pooja",
          instagramUrl: "https://instagram.com/pooja",
          supportNumber: "+91 98765 43210",
          splashScreenUrl: "/uploads/branding/dist-001/splash.png",
          appIconUrl: "/uploads/branding/dist-001/icon.png",
          whatsappSplashUrl: "/uploads/branding/dist-001/wa.png",
          printerSplashBwUrl: "/uploads/branding/dist-001/bw.png",
          pdfExcelImport: true,
          allowImage: true,
          buildApk: false,
        },
      });

      expect(prisma.portalProfileSettings.create).toHaveBeenCalledTimes(1);
      const callArg = prisma.portalProfileSettings.create.mock.calls[0][0];
      const organizationId = prisma.organization.create.mock.calls[0][0].data.id;
      expect(organizationId).toEqual(expect.any(String));
      expect(callArg.data.organizationId).toBe(organizationId);
      expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({
        organizationId,
        userRoles: { create: { roleId: "candidate-role" } },
        portalAssignments: { create: { portalId: "candidate-portal", isDefault: true } },
      });
      expect(prisma.distributorTransaction.create.mock.calls[0][0].data).toMatchObject({
        distributorId: mockDistributor.id, organizationId, commissionAmount: 30000,
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction.mock.calls[0][0]).toEqual([
        prisma.organization.create.mock.results[0].value,
        prisma.user.create.mock.results[0].value,
        prisma.distributorTransaction.create.mock.results[0].value,
        prisma.portalProfileSettings.create.mock.results[0].value,
      ]);
      const savedSettings = JSON.parse(callArg.data.settingsJson);
      expect(savedSettings.facebookUrl).toBe("https://facebook.com/pooja");
      expect(savedSettings.instagramUrl).toBe("https://instagram.com/pooja");
      expect(savedSettings.supportHelplinePhone).toBe("+91 98765 43210");
      expect(savedSettings.mobileApkConfig.applicationName).toBe("r Connect");
      expect(savedSettings.mobileApkConfig.pdfExcelImport).toBe(true);
      expect(savedSettings.mobileApkConfig.allowImage).toBe(true);
      expect(savedSettings.mobileApkConfig.buildApkChecked).toBe(false);
      expect(savedSettings.mobileImageAssets).toEqual({
        splashScreenUrl: "/uploads/branding/dist-001/splash.png",
        appIconUrl: "/uploads/branding/dist-001/icon.png",
        whatsappSplashUrl: "/uploads/branding/dist-001/wa.png",
        printerSplashBwUrl: "/uploads/branding/dist-001/bw.png",
      });
    });

    it.each([
      ["P2028", 503, "timed out"],
      ["P2024", 503, "timed out"],
      ["P2002", 409, "already exists"],
    ] as const)("handles %s without retrying candidate or ledger writes", async (code, status, message) => {
      prisma.$transaction.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Internal Prisma path and transaction ID", {
          code, clientVersion: "5.22.0",
        }),
      );
      await expect(service.onboardCandidate(mockDistributor.id, {
        candidateName: "Test Candidate",
        mobile: "+919822055665",
        partyName: "Independent",
        electionType: "Vidhan Sabha",
        constituencyName: "Kasba Peth",
        district: "Pune",
        planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 150000,
        whiteLabel: { appTitle: "Campaign", pdfExcelImport: false, allowImage: false, buildApk: false },
      })).rejects.toMatchObject({ status, message: expect.stringContaining(message) });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("rejects an already registered phone before provisioning a candidate", async () => {
      prisma.user.findUnique.mockResolvedValueOnce({ id: "existing-user" });
      await expect(service.onboardCandidate(mockDistributor.id, {
        candidateName: "Pooja Gaikwad",
        mobile: "+919822055665",
        partyName: "Independent",
        electionType: "Vidhan Sabha",
        constituencyName: "Kasba Peth",
        district: "Pune",
        planType: CommissionPlanType.ELECTION_MODULE,
        grossAmount: 150000,
      })).rejects.toThrow("A user with this mobile number already exists.");
      expect(prisma.organization.create).not.toHaveBeenCalled();
    });
  });

  it("scopes enquiry listing to the current distributor", async () => {
    await service.getEnquiries(mockDistributor.id, { page: 1, limit: 10 });
    expect(prisma.registrationEnquiry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { distributorId: mockDistributor.id } }),
    );
  });

  describe("updateBankDetails", () => {
    it("updates bank account details", async () => {
      prisma.distributor.update.mockResolvedValue({
        bankAccountName: "Sahyadri Political Media Pvt Ltd",
        bankAccountNumber: "999900001234",
        bankIfsc: "SBIN0001234",
        bankName: "State Bank of India, Pune",
      });

      const res = await service.updateBankDetails(mockDistributor.id, {
        bankAccountName: "Sahyadri Political Media Pvt Ltd",
        bankAccountNumber: "999900001234",
        bankIfsc: "SBIN0001234",
        bankName: "State Bank of India, Pune",
      });

      expect(res.success).toBe(true);
      expect(res.bankDetails.bankIfsc).toBe("SBIN0001234");
    });
  });

  describe("updateCandidatePermissions", () => {
    const validEntitlements = {
      aiMode: {
        enabled: true,
        strategicAi: true,
        headerAiMode: false,
        voiceAutofill: true,
        familyMapping: true,
      },
      previousElectionStrategy: true,
      liveFieldMap: false,
      officeIssues: true,
      reportsExport: {
        pdfExport: true,
        excelExport: false,
      },
    };

    it("throws NotFoundException when candidate does not belong to distributor", async () => {
      prisma.organization.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.updateCandidatePermissions(mockDistributor.id, "org-foreign", {
          featureEntitlements: validEntitlements,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("rejects Karyakarta IDs that do not belong to the candidate organization", async () => {
      prisma.organization.findFirst.mockResolvedValueOnce({
        id: "org-1",
        hasAiMode: true,
        users: [
          {
            id: "kar-1",
            name: "Pooja",
            phone: "+919800000001",
            email: null,
            status: "ACTIVE",
            hasAiSeat: false,
            assignedBooths: "101",
          },
        ],
      });

      await expect(
        service.updateCandidatePermissions(mockDistributor.id, "org-1", {
          featureEntitlements: validEntitlements,
          karyakartaModuleAccess: {
            AI_MODE: ["kar-from-other-candidate"],
          },
        }),
      ).rejects.toThrow("One or more selected Karyakartas do not belong to this candidate.");
    });

    it("updates feature entitlements and candidate-scoped Karyakarta module permissions", async () => {
      prisma.organization.findFirst.mockResolvedValueOnce({
        id: "org-1",
        hasAiMode: false,
        users: [
          {
            id: "kar-1",
            name: "Pooja",
            phone: "+919800000001",
            email: null,
            status: "ACTIVE",
            hasAiSeat: false,
            assignedBooths: JSON.stringify({ booths: ["101"], extraPermissions: [] }),
          },
        ],
      });
      prisma.organization.update = jest.fn().mockResolvedValue({ id: "org-1" });
      prisma.portalProfileSettings.findUnique = jest.fn().mockResolvedValue(null);

      const res = await service.updateCandidatePermissions(mockDistributor.id, "org-1", {
        featureEntitlements: validEntitlements,
        karyakartaModuleAccess: {
          AI_MODE: ["kar-1"],
          HARKAT_OBJECTIONS: ["kar-1"],
          LIVE_POLLING: [],
        },
        defaultKaryakartaPermissions: ["HARKAT_OBJECTIONS"],
      });

      expect(res.success).toBe(true);
      expect(res.featureEntitlements.aiMode.headerAiMode).toBe(false);
      expect(res.featureEntitlements.liveFieldMap).toBe(false);
      expect(res.karyakartas[0]?.extraPermissions).toEqual(["AI_MODE", "HARKAT_OBJECTIONS"]);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "kar-1", organizationId: "org-1", role: "KARYAKARTA" },
        }),
      );
    });
  });
});
