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
          relativeName: "Dattatray Patil",
          houseNo: "124/B",
          boothNumber: "101",
          age: 55,
          gender: "M",
          relation: "Father",
          phone: "+919800011111",
          isKeyInfluencer: false,
          isImportant: false,
          familyId: null,
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
        {
          id: "v2",
          name: "Aditya Patil",
          lastName: "Patil",
          relativeName: "Ramesh Patil",
          houseNo: "124/B",
          boothNumber: "101",
          age: 22,
          gender: "M",
          relation: "Son",
          phone: null,
          isKeyInfluencer: false,
          isImportant: false,
          familyId: null,
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
      ]);
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });
      prisma.voter.update.mockResolvedValue({
        id: "v1",
        familyHead: true,
        isImportant: true,
        kutumbPramukhSource: "AUTO",
      });

      const result = await service.autoGroupHouseholds(orgId, { dryRun: false });

      expect(result.familiesFormed).toBe(1);
      expect(result.votersUpdated).toBe(2);
      expect(result.preview[0]?.headVoterName).toBe("Ramesh Patil");
      expect(result.preview[0]?.kutumbPramukhSource).toBe("AUTO");
      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "v1" },
          data: {
            familyHead: true,
            isImportant: true,
            kutumbPramukhSource: "AUTO",
          },
        }),
      );
    });

    it("should cluster 2+ voters via most frequent relativeName and preserve manual overrides", async () => {
      prisma.voter.findMany.mockResolvedValue([
        {
          id: "f1",
          name: "Dada Deshmukh",
          lastName: "Deshmukh",
          relativeName: "Shankar Deshmukh",
          houseNo: "42",
          boothNumber: "101",
          age: 74,
          gender: "M",
          relation: "Father",
          phone: "+919822000001",
          isKeyInfluencer: true,
          isImportant: false,
          familyId: null,
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
        {
          id: "f2",
          name: "Vijay Deshmukh",
          lastName: "Deshmukh",
          relativeName: "Dada Deshmukh",
          houseNo: "42",
          boothNumber: "101",
          age: 42,
          gender: "M",
          relation: "Father",
          phone: "+919822000002",
          isKeyInfluencer: false,
          isImportant: false,
          familyId: null,
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
        {
          id: "f3",
          name: "Suresh Deshmukh",
          lastName: "Deshmukh",
          relativeName: "Vijay Deshmukh",
          houseNo: "42",
          boothNumber: "101",
          age: 19,
          gender: "M",
          relation: "Father",
          phone: null,
          isKeyInfluencer: false,
          isImportant: false,
          familyId: null,
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
        {
          id: "l1",
          name: "Sunita Joshi",
          lastName: "Joshi",
          relativeName: "Prakash Joshi",
          houseNo: "88",
          boothNumber: "101",
          age: 38,
          gender: "F",
          relation: "Husband",
          phone: "+919822000003",
          isKeyInfluencer: false,
          isImportant: true,
          familyId: "FAM-101-88-JOSHI",
          familyHead: true,
          kutumbPramukhSource: "MANUAL",
          kutumbPramukhLocked: true,
        },
        {
          id: "l2",
          name: "Prakash Joshi",
          lastName: "Joshi",
          relativeName: "Madhav Joshi",
          houseNo: "88",
          boothNumber: "101",
          age: 50,
          gender: "M",
          relation: "Father",
          phone: "+919822000004",
          isKeyInfluencer: true,
          isImportant: false,
          familyId: "FAM-101-88-JOSHI",
          familyHead: false,
          kutumbPramukhSource: null,
          kutumbPramukhLocked: false,
        },
      ]);
      prisma.voter.updateMany.mockResolvedValue({ count: 3 });
      prisma.voter.update.mockResolvedValue({ id: "f1" });

      const result = await service.autoGroupHouseholds(orgId, { dryRun: false });

      expect(result.familiesFormed).toBe(2);
      expect(result.lockedPreserved).toBe(1);
      const lockedPreview = result.preview.find((p) => p.houseNo === "88");
      expect(lockedPreview?.headVoterName).toBe("Sunita Joshi");
      expect(lockedPreview?.kutumbPramukhSource).toBe("MANUAL");
      expect(prisma.voter.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "l2" } }),
      );
    });
  });

  describe("setHouseholdHead & applyFamilySentiment", () => {
    it("should update manual head inside tenant boundary with lock", async () => {
      prisma.voter.findFirst.mockResolvedValue({
        id: "v2",
        name: "Aditya Patil",
        boothNumber: "101",
      });
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });
      prisma.voter.update.mockResolvedValue({
        id: "v2",
        familyHead: true,
        kutumbPramukhSource: "MANUAL",
        kutumbPramukhLocked: true,
      });

      const res = await service.setHouseholdHead(orgId, {
        familyId: "FAM-101-124B-PATIL",
        voterId: "v2",
      });

      expect(res.headVoterId).toBe("v2");
      expect(res.kutumbPramukhSource).toBe("MANUAL");
      expect(res.kutumbPramukhLocked).toBe(true);
    });

    it("should bulk update household sentiment for assigned booths", async () => {
      prisma.user.findUnique.mockResolvedValue({ assignedBooths: "101,102" });
      prisma.voter.findMany.mockResolvedValue([{ id: "v1" }, { id: "v2" }]);
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });

      const res = await service.applyFamilySentiment(
        orgId,
        "FAM-101-124B-PATIL",
        { classification: VoterClassification.LEANING_SUPPORTER },
        { ...mockCandidate, role: UserRole.KARYAKARTA },
      );

      expect(res.updatedCount).toBe(2);
      expect(res.classification).toBe(VoterClassification.LEANING_SUPPORTER);
      expect(prisma.voter.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { classification: VoterClassification.LEANING_SUPPORTER },
        }),
      );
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
        supportLeaning: VoterClassification.STRONG_SUPPORTER,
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
