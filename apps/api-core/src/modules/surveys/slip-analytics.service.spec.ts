import { Test, TestingModule } from "@nestjs/testing";
import { SlipAnalyticsService } from "./slip-analytics.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  SlipChannel,
  SlipStatus,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";

describe("SlipAnalyticsService", () => {
  let service: SlipAnalyticsService;
  let prisma: {
    voter: {
      count: jest.Mock;
      groupBy: jest.Mock;
      findMany: jest.Mock;
    };
    voterSlipDispatch: {
      count: jest.Mock;
      groupBy: jest.Mock;
      createMany: jest.Mock;
    };
    pollingBooth: {
      findMany: jest.Mock;
    };
    user: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
    };
  };

  const tenantId = "org-kasba-01";
  const candidateUser: AuthenticatedUser = {
    id: "cand-01",
    email: "candidate@indiata.in",
    phone: "+919876543212",
    name: "Anand Shinde",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: tenantId,
    hasAiSeat: true,
  };

  beforeEach(async () => {
    prisma = {
      voter: {
        count: jest.fn(),
        groupBy: jest.fn(),
        findMany: jest.fn(),
      },
      voterSlipDispatch: {
        count: jest.fn(),
        groupBy: jest.fn(),
        createMany: jest.fn(),
      },
      pollingBooth: {
        findMany: jest.fn(),
      },
      user: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SlipAnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SlipAnalyticsService>(SlipAnalyticsService);
  });

  describe("getAnalyticsDashboard", () => {
    it("should compute karyakarta accountability, booth progress, and demographic segment percentages", async () => {
      prisma.voter.count
        .mockResolvedValueOnce(100) // totalTargetVoters
        .mockResolvedValueOnce(60) // supportersTotal
        .mockResolvedValueOnce(20) // seniorsTotal
        .mockResolvedValueOnce(15); // youthTotal

      prisma.voterSlipDispatch.count
        .mockResolvedValueOnce(50) // totalSlipsDispatched
        .mockResolvedValueOnce(45) // supportersDispatched
        .mockResolvedValueOnce(18) // seniorsDispatched
        .mockResolvedValueOnce(9); // youthDispatched

      prisma.voterSlipDispatch.groupBy
        .mockResolvedValueOnce([
          { channel: SlipChannel.WHATSAPP_DIGITAL, _count: { _all: 30 } },
          { channel: SlipChannel.THERMAL_58MM, _count: { _all: 20 } },
        ])
        .mockResolvedValueOnce([
          { status: SlipStatus.DELIVERED, _count: { _all: 30 } },
          { status: SlipStatus.PRINTED, _count: { _all: 20 } },
        ])
        .mockResolvedValueOnce([
          { boothNumber: "101", status: SlipStatus.DELIVERED, _count: { _all: 30 } },
          { boothNumber: "101", status: SlipStatus.PRINTED, _count: { _all: 20 } },
        ])
        .mockResolvedValueOnce([
          { dispatchedById: "kar-01", status: SlipStatus.DELIVERED, _count: { _all: 30 } },
          { dispatchedById: "kar-01", status: SlipStatus.PRINTED, _count: { _all: 20 } },
        ]);

      prisma.pollingBooth.findMany.mockResolvedValue([
        { boothNumber: "101", boothName: "Navbharat School", totalVoters: 100 },
      ]);
      prisma.user.findMany.mockResolvedValue([
        { id: "kar-01", name: "Rahul Shinde", phone: "+919800011111", assignedBooths: "101" },
      ]);
      prisma.voter.groupBy.mockResolvedValue([
        { boothNumber: "101", _count: { _all: 100 } },
      ]);

      const dashboard = await service.getAnalyticsDashboard(tenantId, candidateUser, {
        demographicSegment: "ALL",
      });

      expect(dashboard.overview.totalTargetVoters).toBe(100);
      expect(dashboard.overview.totalSlipsDispatched).toBe(50);
      expect(dashboard.overview.completionPct).toBe(50);
      expect(dashboard.segments.supporters.pct).toBe(75);
      expect(dashboard.segments.seniorCitizens.pct).toBe(90);
      expect(dashboard.segments.firstTimeYouth.pct).toBe(60);
      expect(dashboard.karyakartaAccountability[0]?.name).toBe("Rahul Shinde");
      expect(dashboard.karyakartaAccountability[0]?.undistributedCount).toBe(20);
    });
  });

  describe("dispatchFilteredSlips", () => {
    it("should bulk dispatch SMS_DIGITAL slips to matching unreached voters", async () => {
      prisma.voter.findMany.mockResolvedValue([
        { id: "v1", boothNumber: "101", name: "Patil", phone: "+919822011223" },
        { id: "v2", boothNumber: "101", name: "Joshi", phone: "+919822011224" },
      ]);
      prisma.voterSlipDispatch.createMany.mockResolvedValue({ count: 2 });

      const res = await service.dispatchFilteredSlips(tenantId, "cand-01", {
        channel: SlipChannel.SMS_DIGITAL,
        demographicSegment: "SENIOR_CITIZENS",
        classification: VoterClassification.STRONG_SUPPORTER,
        limit: 200,
      });

      expect(res.dispatchedCount).toBe(2);
      expect(res.status).toBe(SlipStatus.DELIVERED);
      expect(prisma.voterSlipDispatch.createMany).toHaveBeenCalledTimes(1);
    });

    it("should return dispatchedCount 0 cleanly if no unreached voters match", async () => {
      prisma.voter.findMany.mockResolvedValue([]);
      const res = await service.dispatchFilteredSlips(tenantId, "cand-01", {
        channel: SlipChannel.WHATSAPP_DIGITAL,
        demographicSegment: "ALL",
        limit: 100,
      });

      expect(res.dispatchedCount).toBe(0);
      expect(res.alreadyDispatched).toBe(true);
    });
  });
});
