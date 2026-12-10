import { Test, TestingModule } from "@nestjs/testing";
import { BriefingsService } from "./briefings.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthenticatedUser, UserRole } from "@rajtantra/common-types";

describe("BriefingsService", () => {
  let service: BriefingsService;
  let prisma: any;

  const tenantId = "org-kasba-001";
  const mockCandidate: AuthenticatedUser = {
    id: "user-candidate-01",
    organizationId: tenantId,
    role: UserRole.CANDIDATE_ADMIN,
    permissions: [],
    name: "Anand Shinde",
    phone: "9822000001",
    email: null,
    hasAiSeat: true,
  };

  beforeEach(async () => {
    prisma = {
      candidateBriefingCard: {
        findMany: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
      },
      briefingNotificationLog: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      voter: {
        findMany: jest.fn(),
      },
      pollingBooth: {
        findMany: jest.fn(),
      },
      issueTicket: {
        findMany: jest.fn(),
      },
      voterSurveyRecord: {
        findMany: jest.fn(),
      },
      $transaction: jest.fn(async (ops: any[]) => Promise.all(ops)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BriefingsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<BriefingsService>(BriefingsService);
  });

  describe("listBriefings", () => {
    it("should return parsed issue breakdown and numeric geo coordinates", async () => {
      prisma.candidateBriefingCard.findMany.mockResolvedValue([
        {
          id: "card-1",
          wardCode: "Ward 12",
          areaName: "Kasba Peth",
          topIssueSharePct: "58.00",
          latitude: "18.5196000",
          longitude: "73.8553000",
          issueBreakdownJson: JSON.stringify([{ issue: "WATER_SUPPLY", count: 14, sharePct: 58 }]),
        },
      ]);
      prisma.briefingNotificationLog.findMany.mockResolvedValue([]);

      const res = await service.listBriefings(tenantId);

      expect(res.cards).toHaveLength(1);
      expect(res.cards[0]!.topIssueSharePct).toBe(58);
      expect(res.cards[0]!.latitude).toBeCloseTo(18.5196, 4);
      expect(res.cards[0]!.issueBreakdown).toEqual([
        { issue: "WATER_SUPPLY", count: 14, sharePct: 58 },
      ]);
    });
  });

  describe("generateBriefings", () => {
    it("should aggregate ward demographics, demands, issue tickets and upsert briefing cards", async () => {
      prisma.voter.findMany.mockResolvedValue([
        {
          id: "v1",
          ward: "Ward 12",
          area: "Kasba Peth North",
          boothNumber: "101",
          familyId: "FAM-1",
          age: 21,
          demand: "Water Supply",
          latitude: 18.5196,
          longitude: 73.8553,
        },
        {
          id: "v2",
          ward: "Ward 12",
          area: "Kasba Peth North",
          boothNumber: "101",
          familyId: "FAM-2",
          age: 65,
          demand: "Water Supply",
          latitude: 18.5198,
          longitude: 73.8555,
        },
      ]);
      prisma.pollingBooth.findMany.mockResolvedValue([]);
      prisma.issueTicket.findMany.mockResolvedValue([
        { category: "PARKING", voterBooth: "101", location: "Kasba" },
      ]);
      prisma.voterSurveyRecord.findMany.mockResolvedValue([
        {
          citizenDemands: "Water Supply",
          voter: { ward: "Ward 12", boothNumber: "101" },
        },
      ]);
      prisma.candidateBriefingCard.upsert.mockImplementation(async ({ create }: any) => create);

      const res = await service.generateBriefings(tenantId, {
        wardCode: "Ward 12",
        radiusMeters: 500,
      });

      expect(res.generatedCount).toBe(1);
      expect(prisma.candidateBriefingCard.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            wardCode: "Ward 12",
            totalVoters: 2,
            firstTimeYouthCount: 1,
            seniorCitizensCount: 1,
            topIssueCategory: "Water Supply",
          }),
        }),
      );
    });
  });

  describe("checkGeoTrigger", () => {
    it("should trigger geofence alert when candidate is inside radius and outside cooldown", async () => {
      prisma.candidateBriefingCard.findMany.mockResolvedValue([
        {
          id: "card-w12",
          wardCode: "Ward 12",
          areaName: "Kasba Peth North",
          latitude: 18.5196,
          longitude: 73.8553,
          radiusMeters: 500,
          briefingSummary: "58% flagged water supply",
          topIssueCategory: "Water Supply",
          topIssueSharePct: 58,
          firstTimeYouthCount: 185,
          lastTriggeredAt: null,
        },
      ]);
      prisma.briefingNotificationLog.create.mockResolvedValue({});
      prisma.candidateBriefingCard.update.mockResolvedValue({});

      const res = await service.checkGeoTrigger(tenantId, mockCandidate, {
        latitude: 18.5197,
        longitude: 73.8554,
        cooldownMinutes: 120,
        forceTrigger: false,
      });

      expect(res.triggeredCount).toBe(1);
      expect(res.triggeredBriefings[0]!.wardCode).toBe("Ward 12");
      expect(res.triggeredBriefings[0]!.distanceMeters).toBeLessThan(50);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it("should respect cooldown unless forceTrigger is true, and ignore distant coordinates", async () => {
      const recentTrigger = new Date(Date.now() - 10 * 60 * 1000); // 10 mins ago
      prisma.candidateBriefingCard.findMany.mockResolvedValue([
        {
          id: "card-w12",
          wardCode: "Ward 12",
          areaName: "Kasba Peth North",
          latitude: 18.5196,
          longitude: 73.8553,
          radiusMeters: 500,
          briefingSummary: "58% flagged water supply",
          topIssueCategory: "Water Supply",
          topIssueSharePct: 58,
          firstTimeYouthCount: 185,
          lastTriggeredAt: recentTrigger,
        },
      ]);

      // Inside radius but within 120-minute cooldown -> skipped
      const cooldownRes = await service.checkGeoTrigger(tenantId, mockCandidate, {
        latitude: 18.5197,
        longitude: 73.8554,
        cooldownMinutes: 120,
        forceTrigger: false,
      });
      expect(cooldownRes.triggeredCount).toBe(0);

      // Far away coordinates (~120km away in Mumbai) with forceTrigger -> skipped
      const farRes = await service.checkGeoTrigger(tenantId, mockCandidate, {
        latitude: 19.076,
        longitude: 72.8777,
        cooldownMinutes: 120,
        forceTrigger: true,
      });
      expect(farRes.triggeredCount).toBe(0);

      // Inside radius with forceTrigger -> triggered!
      prisma.briefingNotificationLog.create.mockResolvedValue({});
      prisma.candidateBriefingCard.update.mockResolvedValue({});
      const forcedRes = await service.checkGeoTrigger(tenantId, mockCandidate, {
        latitude: 18.5197,
        longitude: 73.8554,
        cooldownMinutes: 120,
        forceTrigger: true,
      });
      expect(forcedRes.triggeredCount).toBe(1);
    });
  });
});
