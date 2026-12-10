import { Test, TestingModule } from "@nestjs/testing";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { ComplianceService } from "./compliance.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  DpdpRequestStatus,
  DpdpRequestType,
  ExpenseApprovalStatus,
  ExpenseCategory,
  ExpensePaymentMode,
  UserRole,
} from "@rajtantra/common-types";

describe("ComplianceService", () => {
  let service: ComplianceService;
  let prisma: any;

  const tenantId = "org-kasba-001";
  const mockCandidate: AuthenticatedUser = {
    id: "user-candidate-01",
    organizationId: tenantId,
    role: UserRole.CANDIDATE_ADMIN,
    permissions: [],
    name: "Anand Shinde",
    phone: "9822000001",
    email: "anand@kasba.in",
    hasAiSeat: true,
  };

  beforeEach(async () => {
    prisma = {
      organization: {
        findUnique: jest.fn(),
      },
      campaignExpenseConfig: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      campaignExpenseEntry: {
        findMany: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      dpdpComplianceSetting: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      dpdpConsentAndRequestLog: {
        findMany: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      auditLog: {
        count: jest.fn(),
        create: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComplianceService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ComplianceService>(ComplianceService);
  });

  describe("getComplianceOverview", () => {
    it("should compute 80% warning alert when spend hits >= 80% of statutory limit", async () => {
      prisma.organization.findUnique.mockResolvedValue({
        id: tenantId,
        name: "Kasba Peth",
        constituencyName: "Kasba Peth",
        electionType: "ASSEMBLY",
        district: "Pune",
        state: "Maharashtra",
      });
      prisma.campaignExpenseConfig.findUnique.mockResolvedValue({
        electionTier: "ASSEMBLY",
        statutoryLimitInr: 4000000,
        alertThresholdPct: 80,
        bankAccountLast4: "4821",
        roSubmissionDesk: "Pune RO",
        alertTriggeredAt: null,
      });
      prisma.campaignExpenseEntry.findMany.mockResolvedValue([
        {
          id: "exp-1",
          category: ExpenseCategory.RALLY_STAGE,
          title: "Mega Rally",
          vendorName: "Decorators",
          amountInr: 3400000,
          expenseDate: new Date("2026-12-01"),
          paymentMode: ExpensePaymentMode.ELECTION_BANK_ACCOUNT,
          mccApproved: true,
          approvalStatus: ExpenseApprovalStatus.VERIFIED_FOR_ECI,
          loggedByName: "Anand Shinde",
          createdAt: new Date(),
        },
      ]);
      prisma.dpdpComplianceSetting.findUnique.mockResolvedValue(null);
      prisma.dpdpConsentAndRequestLog.findMany.mockResolvedValue([]);
      prisma.auditLog.count.mockResolvedValue(3);

      const res = await service.getComplianceOverview(tenantId);

      expect(res.expenseSummary.totalSpentInr).toBe(3400000);
      expect(res.expenseSummary.utilizationPct).toBe(85);
      expect(res.expenseSummary.thresholdLevel).toBe("WARNING_80_PCT");
      expect(res.expenseSummary.isWarning80Pct).toBe(true);
      expect(res.dpdpPosture.encryptionStandard).toContain("AES-256-GCM");
    });
  });

  describe("createExpenseEntry", () => {
    it("should throw BadRequestException on invalid expenseDate", async () => {
      await expect(
        service.createExpenseEntry(tenantId, mockCandidate, {
          category: ExpenseCategory.RALLY_STAGE,
          title: "Test Rally",
          vendorName: "Vendor",
          amountInr: 10000,
          expenseDate: "not-a-date",
          paymentMode: ExpensePaymentMode.UPI,
          mccApproved: true,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should trigger 80% ECI alert audit event when cumulative spend crosses threshold", async () => {
      prisma.organization.findUnique.mockResolvedValue({ electionType: "ASSEMBLY" });
      prisma.campaignExpenseConfig.findUnique.mockResolvedValue({
        statutoryLimitInr: 1000000,
        alertThresholdPct: 80,
        alertTriggeredAt: null,
      });
      prisma.campaignExpenseEntry.create.mockResolvedValue({
        id: "exp-new",
        amountInr: 850000,
      });
      prisma.campaignExpenseEntry.findMany.mockResolvedValue([
        { amountInr: 850000 },
      ]);
      prisma.campaignExpenseConfig.upsert.mockResolvedValue({});
      prisma.auditLog.create.mockResolvedValue({});

      const res = await service.createExpenseEntry(tenantId, mockCandidate, {
        category: ExpenseCategory.VEHICLES_FUEL,
        title: "Fleet Hire",
        vendorName: "Travels",
        amountInr: 850000,
        expenseDate: "2026-12-09",
        paymentMode: ExpensePaymentMode.CHEQUE,
        mccApproved: true,
      });

      expect(res.utilizationPct).toBe(85);
      expect(res.thresholdLevel).toBe("WARNING_80_PCT");
      expect(prisma.campaignExpenseConfig.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "EXPENSE_THRESHOLD_80_PCT_ALERT",
          }),
        }),
      );
    });
  });

  describe("updateExpenseStatus & deleteExpenseEntry", () => {
    it("should throw NotFoundException when expense does not exist", async () => {
      prisma.campaignExpenseEntry.findFirst.mockResolvedValue(null);

      await expect(
        service.updateExpenseStatus(tenantId, mockCandidate, "missing-id", {
          approvalStatus: ExpenseApprovalStatus.VERIFIED_FOR_ECI,
        }),
      ).rejects.toThrow(NotFoundException);

      await expect(
        service.deleteExpenseEntry(tenantId, mockCandidate, "missing-id"),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("DPDP Compliance Guardrails", () => {
    it("should save DPDP settings and stamp security audit in AuditLog", async () => {
      prisma.dpdpComplianceSetting.upsert.mockResolvedValue({
        id: "dpdp-1",
        maskPhoneInExports: true,
        requireConsentForSurveys: true,
        retentionDaysPostPoll: 180,
      });
      prisma.auditLog.create.mockResolvedValue({});

      const res = await service.updateDpdpSettings(tenantId, mockCandidate, {
        maskPhoneInExports: true,
        requireConsentForSurveys: true,
        retentionDaysPostPoll: 180,
        dpoName: "Adv. Deshmukh",
        dpoEmail: "dpo@kasba.in",
        privacyNoticeText: "Strict DPDP Act 2023 voter privacy notice.",
        markAuditVerified: true,
      });

      expect(res.id).toBe("dpdp-1");
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "UPDATE_DPDP_PRIVACY_POLICY",
          }),
        }),
      );
    });

    it("should mask raw phone numbers when recording citizen DPDP consent or erasure requests", async () => {
      prisma.dpdpConsentAndRequestLog.create.mockImplementation(
        async ({ data }: any) => data,
      );
      prisma.auditLog.create.mockResolvedValue({});

      const consent = await service.createDpdpRequest(tenantId, mockCandidate, {
        requestType: DpdpRequestType.CONSENT_CAPTURE,
        citizenName: "Suresh Patil",
        phoneRaw: "9822011223",
        purposeLabel: "Door-to-door voter outreach",
      });

      expect(consent.phoneMasked).toBe("******1223");
      expect(consent.status).toBe(DpdpRequestStatus.GRANTED);

      const erasure = await service.createDpdpRequest(tenantId, mockCandidate, {
        requestType: DpdpRequestType.DATA_ERASURE,
        citizenName: "Anita Joshi",
        phoneRaw: "9822099887",
        purposeLabel: "Remove phone number post-survey",
      });

      expect(erasure.phoneMasked).toBe("******9887");
      expect(erasure.status).toBe(DpdpRequestStatus.PENDING_REVIEW);
    });
  });
});
