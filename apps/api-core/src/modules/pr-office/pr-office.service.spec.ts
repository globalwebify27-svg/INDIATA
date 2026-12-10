import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { PrOfficeService } from "./pr-office.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  GrievanceNotifyChannel,
  GrievanceStatus,
  SchemeEligibilityStatus,
  UserRole,
} from "@rajtantra/common-types";

describe("PrOfficeService", () => {
  let service: PrOfficeService;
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
      organization: { findUnique: jest.fn() },
      governmentScheme: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      schemeBeneficiaryMatch: {
        findMany: jest.fn(),
        createMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      constituencyGrievance: {
        findMany: jest.fn(),
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      voter: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      auditLog: { create: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrOfficeService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PrOfficeService>(PrOfficeService);
  });

  describe("getPrOfficeOverview", () => {
    it("should parse requiredDocsJson and compute PR CRM KPI counts", async () => {
      prisma.organization.findUnique.mockResolvedValue({
        id: tenantId,
        name: "Kasba Peth",
        constituencyName: "Kasba Peth",
        electionType: "ASSEMBLY",
      });
      prisma.governmentScheme.findMany.mockResolvedValue([
        {
          id: "sch-ladki",
          schemeCode: "LADKI-BAHIN",
          name: "Ladki Bahin Yojana",
          requiredDocsJson: JSON.stringify(["Aadhaar", "Bank Passbook"]),
        },
      ]);
      prisma.schemeBeneficiaryMatch.findMany.mockResolvedValue([
        { id: "m1", status: SchemeEligibilityStatus.BENEFIT_SANCTIONED },
        { id: "m2", status: SchemeEligibilityStatus.APPLIED },
      ]);
      prisma.constituencyGrievance.findMany.mockResolvedValue([
        { id: "g1", status: GrievanceStatus.OPEN, autoSmsSent: false },
        {
          id: "g2",
          status: GrievanceStatus.FORWARDED_TO_OFFICIAL,
          autoSmsSent: false,
        },
        { id: "g3", status: GrievanceStatus.RESOLVED, autoSmsSent: true },
      ]);

      const res = await service.getPrOfficeOverview(tenantId);

      expect(res.schemes[0]!.requiredDocs).toEqual(["Aadhaar", "Bank Passbook"]);
      expect(res.stats).toMatchObject({
        totalSchemes: 1,
        totalMatched: 2,
        sanctionedCount: 1,
        appliedCount: 1,
        openGrievances: 1,
        forwardedGrievances: 1,
        resolvedGrievances: 1,
        autoSmsSentCount: 1,
      });
    });
  });

  describe("runSchemeEligibilityMatcher", () => {
    it("should throw NotFoundException if scheme is missing", async () => {
      prisma.governmentScheme.findFirst.mockResolvedValue(null);

      await expect(
        service.runSchemeEligibilityMatcher(tenantId, mockCandidate, {
          schemeId: "missing-scheme",
          limit: 50,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("should match voters matching demographic criteria & keywords while filtering mismatches", async () => {
      prisma.governmentScheme.findFirst.mockResolvedValue({
        id: "sch-kisan",
        schemeCode: "PM-KISAN",
        name: "PM-Kisan / Shetkari Sanman Nidhi",
        minAge: 18,
        maxAge: null,
        targetGender: null,
        maxAnnualIncomeInr: 200000,
        occupationKeywords: "farmer,agri,shetkari",
      });
      prisma.voter.findMany.mockResolvedValue([
        {
          id: "v-farm",
          name: "Tukaram Shinde",
          phone: "9822011111",
          boothNumber: "101",
          ward: "Ward 12",
          age: 48,
          gender: "M",
          occupation: "Farmer",
          scheme: null,
          demand: null,
        },
        {
          id: "v-tech",
          name: "Rohan Kulkarni",
          phone: "9822022222",
          boothNumber: "101",
          ward: "Ward 12",
          age: 29,
          gender: "M",
          occupation: "Software Engineer",
          scheme: null,
          demand: null,
        },
      ]);
      prisma.schemeBeneficiaryMatch.createMany.mockResolvedValue({ count: 1 });
      prisma.auditLog.create.mockResolvedValue({});

      const res = await service.runSchemeEligibilityMatcher(
        tenantId,
        mockCandidate,
        {
          schemeId: "sch-kisan",
          boothNumber: "101",
          limit: 100,
        },
      );

      expect(res.candidatesScanned).toBe(2);
      expect(res.qualifiedCount).toBe(1);
      expect(res.newlyMatchedCount).toBe(1);
      expect(prisma.schemeBeneficiaryMatch.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skipDuplicates: true,
          data: [
            expect.objectContaining({
              voterId: "v-farm",
              matchScore: 95,
            }),
          ],
        }),
      );
    });
  });

  describe("Grievance workflow: create -> forward -> resolve with Auto-SMS", () => {
    it("should forward grievance to department official", async () => {
      prisma.constituencyGrievance.findFirst.mockResolvedValue({
        id: "grv-1",
        grievanceNumber: "GRV-2026-4410",
        organizationId: tenantId,
      });
      prisma.constituencyGrievance.update.mockImplementation(
        async ({ data }: any) => ({ id: "grv-1", ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});

      const forwarded = await service.forwardGrievanceToOfficial(
        tenantId,
        mockCandidate,
        "grv-1",
        {
          departmentName: "PMC Water Supply Dept",
          officialName: "Shri V. K. Sawant",
          officialDesignation: "Executive Engineer",
          officialRefNo: "PMC-WSD-901",
        },
      );

      expect(forwarded.status).toBe(GrievanceStatus.FORWARDED_TO_OFFICIAL);
      expect(forwarded.officialName).toBe("Shri V. K. Sawant");
    });

    it("should resolve grievance and auto-generate citizen SMS notification", async () => {
      prisma.constituencyGrievance.findFirst.mockResolvedValue({
        id: "grv-1",
        grievanceNumber: "GRV-2026-4410",
        citizenName: "Sunita Verma",
        subject: "Low Water Pressure",
      });
      prisma.organization.findUnique.mockResolvedValue({
        name: "Kasba Peth",
        constituencyName: "Kasba Peth",
      });
      prisma.constituencyGrievance.update.mockImplementation(
        async ({ data }: any) => ({ id: "grv-1", ...data }),
      );
      prisma.auditLog.create.mockResolvedValue({});

      const resolved = await service.resolveGrievance(
        tenantId,
        mockCandidate,
        "grv-1",
        {
          resolutionSummary: "Main valve pressure balanced and pipeline flushed.",
          notifyChannel: GrievanceNotifyChannel.SMS,
          sendAutoNotification: true,
        },
      );

      expect(resolved.status).toBe(GrievanceStatus.RESOLVED);
      expect(resolved.autoSmsSent).toBe(true);
      expect(resolved.smsNotificationText).toContain("Sunita Verma");
      expect(resolved.smsNotificationText).toContain("GRV-2026-4410");
      expect(resolved.smsNotificationText).toContain("RESOLVED");
    });
  });
});
