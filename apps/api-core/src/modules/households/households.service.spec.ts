import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { HouseholdsService } from "./households.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  extractSurname,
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
      groupBy: jest.Mock;
      count: jest.Mock;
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
    $executeRaw: jest.Mock;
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
        groupBy: jest.fn().mockResolvedValue([{ boothNumber: "101" }]),
        count: jest.fn().mockResolvedValue(2),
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
      $executeRaw: jest.fn().mockImplementation((sql: { values: unknown[] }) => (sql.values.length - 1) / 8),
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

  const voter = (id: string, data: Record<string, unknown> = {}) => ({
    id,
    name: "Mohan Jethva",
    lastName: "Jethva",
    boothNumber: "101",
    address: "Ganesh Colony, Pune",
    houseNo: "124/B",
    relativeName: null,
    age: 30,
    familyId: null,
    familyMembersCount: 1,
    familyHead: false,
    kutumbPramukhLocked: false,
    kutumbPramukhSource: null,
    isImportant: false,
    updatedAt: new Date(0),
    ...data,
  });

  describe("autoGroupHouseholds", () => {
    const preview = async (rows: ReturnType<typeof voter>[]) => {
      prisma.voter.findMany.mockResolvedValue(rows);
      return service.autoGroupHouseholds(orgId, { dryRun: true, boothNumber: "101" });
    };

    it("requires booth, address and surname even when house numbers coincide", async () => {
      const result = await preview([
        voter("a", { lastName: "Gupta" }),
        voter("b", { lastName: "Ansari" }),
        voter("c", { lastName: "Jethva" }),
        voter("d", { boothNumber: "102" }),
        voter("e", { address: "Ganesh Colony, Pune Extension" }),
        voter("f", { address: " " }),
        voter("g", { address: "N/A" }),
        voter("h", { lastName: "FAMILY" }),
        voter("i", { lastName: null, name: "" }),
        voter("j", { boothNumber: null }),
      ]);
      expect(result.familiesFormed).toBe(0);
      expect(result.votersUpdated).toBe(0);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("uses the entire address and normalized room number to form stable, separate households", async () => {
      const rows = ["1", "2", "3", "4", "5", "6"].map((id, i) => voter(id, {
        address: i < 4 ? "A shared long locality prefix, Road 10" : "A shared long locality prefix, Road 11",
        houseNo: i < 2 ? "124/B" : "125/B",
      }));
      const grouped = await preview(rows);
      expect(grouped.familiesFormed).toBe(3);
      const ids = grouped.preview.map((p) => p.familyId);
      expect(new Set(ids).size).toBe(3);
      expect(ids.every((id) => id.length <= 50)).toBe(true);
      expect((await preview(rows.reverse())).preview.map((p) => p.familyId).sort()).toEqual(ids.sort());
    });

    it("prefers lastName, understands surname-first ECI names and preserves Marathi tokens", async () => {
      expect(extractSurname({ lastName: " Gupta ", name: "Jethva Mohanlal Mumjibha", relativeName: "Mumjibha" })).toBe("GUPTA");
      expect(extractSurname({ lastName: " ", name: "Jethva Mohanlal Mumjibha", relativeName: " Mumjibha\r\n" })).toBe("JETHVA");
      expect(extractSurname({ fullName: "Mohanlal Jethva", relativeName: "Mumjibha" })).toBe("JETHVA");
      expect(extractSurname({ name: "जाधव मोहन रमेश", relativeName: "रमेश" })).toBe("जाधव");
      const result = await preview([
        voter("a", { lastName: "", name: "Jethva Mohanlal Mumjibha", relativeName: "Mumjibha",
          address: "  ", buildingChawl: "गणेश", street: "मार्ग" }),
        voter("b", { name: "Kiran Jethva", lastName: " jethva ", address: "गणेश मार्ग" }),
      ]);
      expect(result.familiesFormed).toBe(1);
    });

    it("assigns one AUTO head by relative reference within a verified family", async () => {
      prisma.voter.findMany.mockResolvedValue([
        voter("v1", { name: "Ramesh Jethva", age: 38, houseNo: "124 / b" }),
        voter("v2", { name: "Aditya Jethva", relativeName: "Ramesh", age: 60, address: " ganesh COLONY pune " }),
      ]);
      const result = await service.autoGroupHouseholds(orgId, { dryRun: false });
      expect(result.scannedVoters).toBe(2);
      expect(result.familiesFormed).toBe(1);
      expect(result.votersUpdated).toBe(2);
      expect(result.preview[0]).toMatchObject({ membersCount: 2, headVoterName: "Ramesh Jethva", kutumbPramukhSource: "AUTO" });
      const values = prisma.$executeRaw.mock.calls[0]?.[0].values;
      expect(values).toEqual([
        "v1", expect.any(Date), result.preview[0]?.familyId, 2, true, "AUTO", false, true,
        "v2", expect.any(Date), result.preview[0]?.familyId, 2, false, null, false, false,
        orgId,
      ]);
    });

    it("splits large N/A street clusters by section, relative and nearby roll serials", async () => {
      const rows = Array.from({ length: 16 }, (_, i) => voter(String(i), {
        houseNo: i % 2 ? " N/A " : null,
        serialNumber: i < 4 ? 50 + (i % 2) : i * 10,
        relativeName: i === 4 || i === 5 ? "Bharat" : null,
        rollEntries: [{ sectionNo: i < 2 ? 1 : 2 }],
      }));
      const result = await preview(rows);
      expect(result.familiesFormed).toBe(3);
      expect(result.preview.map((p) => p.membersCount)).toEqual([2, 2, 2]);
      expect(new Set(result.preview.map((p) => p.familyId)).size).toBe(3);
      const street = await preview(rows.map((row, index) => ({ ...row, serialNumber: index + 1, relativeName: null })));
      expect(street.preview.every((p) => p.membersCount <= 12)).toBe(true);
      const bySection = await preview(rows.map((row, i) => ({
        ...row, serialNumber: null, relativeName: null, rollEntries: [{ sectionNo: i % 2 + 1 }],
      })));
      expect(bySection.preview.map((p) => p.membersCount)).toEqual([8, 8]);
      const noEvidence = await preview(rows.map((row) => ({
        ...row, serialNumber: null, relativeName: null, rollEntries: [],
      })));
      expect(noEvidence.familiesFormed).toBe(0);
    });

    it("keeps the manual head with compatible members and clears stale AUTO and singleton links", async () => {
      const legacy = { familyId: "FAM-OLD", familyMembersCount: 3 };
      prisma.voter.findMany.mockResolvedValue([
        voter("a", { ...legacy, familyHead: true, kutumbPramukhSource: "MANUAL", kutumbPramukhLocked: true, isImportant: true }),
        voter("b", { ...legacy, familyHead: true, kutumbPramukhSource: "AUTO", isImportant: true }),
        voter("c", { ...legacy, lastName: "Gupta", familyHead: true, kutumbPramukhSource: "AUTO", isImportant: true }),
        voter("d", { ...legacy, address: null }),
        voter("e"),
      ]);
      const result = await service.autoGroupHouseholds(orgId, { dryRun: false });
      expect(result.lockedPreserved).toBe(1);
      const familyId = result.preview[0]?.familyId;
      expect(result.preview[0]?.membersCount).toBe(3);
      const values = prisma.$executeRaw.mock.calls[0]?.[0].values;
      expect(values.slice(0, 8)).toEqual(["a", expect.any(Date), familyId, 3, true, "MANUAL", true, true]);
      expect(values.slice(8, 16)).toEqual(["b", expect.any(Date), familyId, 3, false, null, false, false]);
      expect(values.slice(16, 24)).toEqual(["c", expect.any(Date), null, 1, false, null, false, false]);
      expect(values.slice(24, 32)).toEqual(["d", expect.any(Date), null, 1, false, null, false, false]);
    });

    it("rejects a stale write when a voter was edited after the booth scan", async () => {
      prisma.voter.findMany.mockResolvedValue([voter("v1"), voter("v2")]);
      prisma.$executeRaw.mockResolvedValueOnce(1);
      await expect(service.autoGroupHouseholds(orgId, { dryRun: false, boothNumber: "101" }))
        .rejects.toThrow("Voter records changed during grouping");
    });

    it("scans every booth beyond 10,000 voters and resumes on whole-booth boundaries", async () => {
      const booths = Array.from({ length: 7 }, (_, i) => ({ boothNumber: String(101 + i) }));
      prisma.voter.groupBy.mockResolvedValue(booths);
      prisma.voter.findMany.mockImplementation(({ where }) =>
        Array.from({ length: 1600 }, (_, i) => voter(String(i), {
          boothNumber: where.boothNumber, houseNo: String(Math.floor(i / 2)),
        })),
      );
      const result = await service.autoGroupHouseholds(orgId, { dryRun: true });
      expect(result.scannedVoters).toBe(11200);
      expect(result.familiesFormed).toBe(5600);
      expect(result.preview).toHaveLength(25);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      const page = await service.autoGroupHouseholds(orgId, { dryRun: true, boothCursor: "" });
      expect(page.nextBoothCursor).toBe("105");
      expect(page.scannedVoters).toBe(8000);
      prisma.voter.groupBy.mockResolvedValue(booths.slice(5));
      const last = await service.autoGroupHouseholds(orgId, { dryRun: true, boothCursor: "105" });
      expect(last.nextBoothCursor).toBeNull();
      expect(last.scannedVoters).toBe(3200);
      expect(prisma.voter.groupBy).toHaveBeenLastCalledWith(expect.objectContaining({
        where: { organizationId: orgId, boothNumber: { gt: "105" } },
      }));
    });
  });

  describe("setHouseholdHead & applyFamilySentiment", () => {
    it("should update manual head inside tenant boundary with lock", async () => {
      prisma.voter.findFirst.mockResolvedValue({
        id: "v2",
        name: "Aditya Patil",
        boothNumber: "101",
      });
      prisma.voter.findMany.mockResolvedValue([voter("v1"), voter("v2")]);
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
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101,102" });
      prisma.voter.findMany.mockResolvedValue([voter("v1"), voter("v2")]);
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

    it("rejects writes to a mixed legacy household before regrouping", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "v2", name: "Mohan Ansari" });
      prisma.voter.findMany.mockResolvedValue([voter("v1"), voter("v2", { lastName: "Ansari" })]);
      await expect(service.setHouseholdHead(orgId, { familyId: "OLD", voterId: "v2" }))
        .rejects.toThrow("Regroup");
      await expect(service.applyFamilySentiment(orgId, "OLD", { classification: VoterClassification.NEUTRAL }))
        .rejects.toThrow("Regroup");
      expect(prisma.voter.updateMany).not.toHaveBeenCalled();
    });

    it("requires the selected voter to still belong to the family for a bulk update", async () => {
      prisma.voter.findMany.mockResolvedValue([voter("v1"), voter("v2")]);
      await expect(service.applyFamilySentiment(orgId, "FAM-101", {
        voterId: "moved", classification: VoterClassification.NEUTRAL,
      })).rejects.toThrow("different household");
      expect(prisma.voter.updateMany).not.toHaveBeenCalled();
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
