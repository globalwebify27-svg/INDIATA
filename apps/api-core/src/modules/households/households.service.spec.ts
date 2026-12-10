import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { HouseholdsService } from "./households.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  InfluencerCategory,
  OutreachChannel,
  OutreachSentiment,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";

describe("HouseholdsService", () => {
  let service: HouseholdsService;
  let prisma: {
    voter: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
    };
    localInfluencer: {
      count: jest.Mock;
      aggregate: jest.Mock;
      groupBy: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    influencerOutreachLog: {
      count: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const orgId = "org-kasba-01";
  const mockCandidate: AuthenticatedUser = {
    id: "cand-01",
    email: "candidate@indiata.in",
    phone: "+919876543212",
    name: "Anand Shinde",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: orgId,
    hasAiSeat: true,
  };

  beforeEach(async () => {
    prisma = {
      voter: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      localInfluencer: {
        count: jest.fn(),
        aggregate: jest.fn(),
        groupBy: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      influencerOutreachLog: {
        count: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") {
        return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
      }
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      return arg;
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HouseholdsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<HouseholdsService>(HouseholdsService);
  });

  describe("autoGroupHouseholds", () => {
    it("should group voters by booth + houseNo + surname and mark highest-scoring head", async () => {
      prisma.voter.findMany.mockResolvedValue([
        {
          id: "v1",
          name: "Ramesh Patil",
          lastName: "Patil",
          houseNo: "124/B",
          boothNumber: "101",
          age: 55,
          gender: "M",
          relation: "Father",
          phone: "+919800011111",
          isKeyInfluencer: false,
          familyId: null,
          familyHead: false,
        },
        {
          id: "v2",
          name: "Aditya Patil",
          lastName: "Patil",
          houseNo: "124/B",
          boothNumber: "101",
          age: 22,
          gender: "M",
          relation: "Son",
          phone: null,
          isKeyInfluencer: false,
          familyId: null,
          familyHead: false,
        },
      ]);
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });
      prisma.voter.update.mockResolvedValue({ id: "v1", familyHead: true });

      const result = await service.autoGroupHouseholds(orgId, { dryRun: false });

      expect(result.familiesFormed).toBe(1);
      expect(result.votersUpdated).toBe(2);
      expect(result.preview[0]?.headVoterName).toBe("Ramesh Patil");
      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "v1" }, data: { familyHead: true } }),
      );
    });
  });

  describe("setHouseholdHead", () => {
    it("should update manual head inside tenant boundary", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "v2", name: "Aditya Patil" });
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });
      prisma.voter.update.mockResolvedValue({ id: "v2", familyHead: true });

      const res = await service.setHouseholdHead(orgId, {
        familyId: "FAM-101-124B-PATIL",
        voterId: "v2",
      });

      expect(res.headVoterId).toBe("v2");
    });

    it("should throw NotFoundException if voter is not in family", async () => {
      prisma.voter.findFirst.mockResolvedValue(null);
      await expect(
        service.setHouseholdHead(orgId, { familyId: "FAM-X", voterId: "v999" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("createInfluencer & logOutreach", () => {
    it("should create a local influencer and atomically increment outreachCount on outreach log", async () => {
      prisma.localInfluencer.create.mockResolvedValue({
        id: "inf-01",
        name: "Sunita Kale",
        category: InfluencerCategory.SHG_HEAD,
        outreachCount: 0,
      });

      const created = await service.createInfluencer(orgId, mockCandidate.id, {
        name: "Sunita Kale",
        category: InfluencerCategory.SHG_HEAD,
        organizationName: "Savitribai Mahila Bachat Gat",
        boothNumber: "101",
        estimatedReach: 180,
        supportLeaning: VoterClassification.SUPPORTER,
      });

      expect(created.id).toBe("inf-01");

      prisma.localInfluencer.findFirst.mockResolvedValue({ id: "inf-01" });
      prisma.influencerOutreachLog.create.mockResolvedValue({
        id: "log-01",
        channel: OutreachChannel.IN_PERSON_VISIT,
      });
      prisma.localInfluencer.update.mockResolvedValue({
        id: "inf-01",
        outreachCount: 1,
      });

      const outreachRes = await service.logOutreach(
        orgId,
        mockCandidate,
        "inf-01",
        {
          channel: OutreachChannel.IN_PERSON_VISIT,
          sentiment: OutreachSentiment.POSITIVE,
          summary: "Confirmed support for booth 101 women voters",
        },
      );

      expect(outreachRes.influencer.outreachCount).toBe(1);
    });
  });
});
