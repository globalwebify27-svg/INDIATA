import { Prisma } from "@prisma/client";
import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { VotersService } from "./voters.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";

describe("VotersService", () => {
  let service: VotersService;
  let prisma: {
    $queryRaw: jest.Mock;
    pollingBooth: { findFirst: jest.Mock };
    voter: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    organization: {
      findFirst: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const mockCandidateUser: AuthenticatedUser = {
    id: "user-candidate-01",
    email: "candidate@indiata.in",
    phone: "+919876543212",
    name: "Anand Shinde",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: "org-kasba-01",
    hasAiSeat: true,
    permissions: ["voters.view", "voters.edit"],
  };

  const mockKaryakartaUser: AuthenticatedUser = {
    id: "user-karyakarta-01",
    email: null,
    phone: "+919876543213",
    name: "Suresh Patil",
    role: UserRole.KARYAKARTA,
    organizationId: "org-kasba-01",
    hasAiSeat: false,
    permissions: ["voters.view"],
  };

  const base = { page: 1, limit: 1, sortBy: "serialNumber", sortOrder: "asc" } as const;

  it("uses limit + 1, ties on id and omits the total query on the next batch", async () => {
    const a = { id: "a", age: 36 }, b = { id: "b", age: 36 };
    prisma.voter.findMany.mockResolvedValueOnce([a, b]).mockResolvedValueOnce([a])
      .mockResolvedValueOnce([b]).mockResolvedValueOnce([b]);
    prisma.voter.count.mockResolvedValue(2);
    const query = { ...base, sortBy: "age", sortOrder: "desc" } as const;
    const first = await service.findAll(mockCandidateUser, query);
    expect(first.meta).toMatchObject({ totalRecords: 2, hasMore: true });
    const second = await service.findAll(mockCandidateUser, {
      ...query, cursor: first.meta.nextCursor!, skipCount: true,
    });
    expect(prisma.voter.count).toHaveBeenCalledTimes(1);
    expect(prisma.voter.findMany.mock.calls[2][0].where.AND[1].OR).toEqual([
      { age: 36, id: { lt: "a" } }, { age: { lt: 36 } }, { age: null },
    ]);
    expect(second.meta).not.toHaveProperty("totalRecords");
    expect(second.meta.nextCursor).toBeNull();
    await expect(service.findAll(mockCandidateUser, { ...base, cursor: first.meta.nextCursor! })).rejects.toMatchObject({ status: 400 });
  });

  it("uses the same household definition for the card and the list", async () => {
    prisma.voter.findMany.mockResolvedValue([]);
    prisma.voter.count.mockResolvedValue(7);
    prisma.$queryRaw.mockResolvedValue([{ household_influenceCount: 7 }]);
    const list = await service.findAll(mockCandidateUser, { ...base, householdOnly: true });
    const stats = await service.getStats(mockCandidateUser);
    expect(list.meta.totalRecords).toBe(stats.cardCounts.household_influence);
    expect(prisma.voter.count.mock.calls[0][0].where.AND).toContainEqual({
      OR: [{ familyHead: true }, { isKeyInfluencer: true }, { familyId: { not: "" } }],
    });
    expect(prisma.$queryRaw.mock.calls[0][0].join(" ")).toContain("familyId IS NOT NULL AND familyId <> ''");
  });

  it("binds the tenant, booth and both serial bounds for every field worker facet", async () => {
    prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: JSON.stringify({
      booths: ["19"], serialFrom: 23, serialTo: 29,
    }) });
    prisma.$queryRaw.mockResolvedValue([]);
    const options = await service.getFilterOptions(mockKaryakartaUser, "foreign");
    expect(options).not.toHaveProperty("castes");
    expect(prisma.$queryRaw.mock.calls.length).toBeGreaterThan(10);
    for (const [template, ...args] of prisma.$queryRaw.mock.calls) {
      const sql = Prisma.sql(template, ...args);
      expect(sql.values).toEqual([mockKaryakartaUser.organizationId, "19", 23, 29]);
      expect(sql.sql).not.toContain("caste");
    }
  });

  it("keys the facet cache by tenant, role and current serial assignment", async () => {
    const redis = { statsKey: jest.fn(async (org, variant) => org + ":" + variant),
      getJson: jest.fn(), setJson: jest.fn() };
    Object.assign(service, { redis });
    prisma.$queryRaw.mockResolvedValue([{ label: "Sample", n: 2n }]);
    Object.assign(prisma.user, { findMany: jest.fn().mockResolvedValue([]) });
    const admin = await service.getFilterOptions(mockCandidateUser);
    expect(admin.castes).toEqual([{ name: "Sample", count: 2 }]);
    prisma.$queryRaw.mockResolvedValue([]);
    for (const serialFrom of [10, 20]) {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: JSON.stringify({
        booths: ["1"], serialFrom, serialTo: 30,
      }) });
      await service.getFilterOptions(mockKaryakartaUser);
    }
    expect(redis.statsKey.mock.calls.every(([org]) => org === mockCandidateUser.organizationId)).toBe(true);
    expect(new Set(redis.statsKey.mock.calls.map(([, variant]) => variant)).size).toBe(3);
    expect(redis.setJson).toHaveBeenCalledTimes(3);
  });

  it("saves master options inside the tenant transaction and denies field writes", async () => {
    const tenantFilterOption = { deleteMany: jest.fn(), createMany: jest.fn() };
    const redis = { invalidatePrefix: jest.fn() };
    Object.assign(service, { redis });
    Object.assign(prisma, { tenantFilterOption });
    const option = { id: "1", category: "Test", name: "Test", code: "A", usageCount: 0, description: "", sortOrder: 1, isActive: true };
    await service.saveMasterOptions(mockCandidateUser, [option], "foreign");
    const organizationId = mockCandidateUser.organizationId;
    expect(redis.invalidatePrefix).toHaveBeenCalledWith(`stats:${organizationId}:`);
    expect(tenantFilterOption.deleteMany).toHaveBeenCalledWith({ where: { organizationId } });
    expect(tenantFilterOption.createMany).toHaveBeenCalledWith({ data: [{ ...option, organizationId }] });
    await expect(service.saveMasterOptions(mockKaryakartaUser, [])).rejects.toMatchObject({ status: 403 });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  beforeEach(async () => {
    prisma = {
      $queryRaw: jest.fn(),
      pollingBooth: { findFirst: jest.fn().mockResolvedValue(null) },
      voter: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      organization: {
        findFirst: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation(async (arg: unknown) => {
        if (typeof arg === "function") return arg(prisma);
        if (Array.isArray(arg)) return Promise.all(arg);
        return arg;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VotersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<VotersService>(VotersService);
  });

  describe("findAll", () => {
    it("seeks within duplicate serial numbers and counts the entire tenant selection", async () => {
      prisma.voter.findMany.mockResolvedValueOnce([{ id: "voter-002" }])
        .mockResolvedValueOnce([{ id: "voter-002", serialNumber: 10 }]);
      prisma.voter.count.mockResolvedValue(354000);

      const result = await service.findAll(mockCandidateUser, {
        page: 2, limit: 500, sortBy: "serialNumber", sortOrder: "asc",
        cursorId: "voter-001", cursorSerialNumber: 10,
      });

      expect(prisma.voter.findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
        skip: 0, take: 501, select: { id: true },
        orderBy: [{ serialNumber: "asc" }, { id: "asc" }],
        where: { AND: [
          { organizationId: mockCandidateUser.organizationId },
          { OR: [{ serialNumber: 10, id: { gt: "voter-001" } }, { serialNumber: { gt: 10 } }] },
        ] },
      }));
      expect(prisma.voter.count).toHaveBeenCalledWith({ where: { organizationId: mockCandidateUser.organizationId } });
      expect(result.meta).toMatchObject({ totalRecords: 354000, totalPages: 708 });
    });

    it("should query voters with multi-tenant scoping and pagination", async () => {
      const mockVoters = [
        { id: "voter-001", name: "Suresh Patil", epicId: "MH/12/001" },
      ];
      prisma.voter.findMany.mockResolvedValue(mockVoters);
      prisma.voter.count.mockResolvedValue(1);

      const result = await service.findAll(mockCandidateUser, {
        page: 1,
        limit: 20,
        sortBy: "serialNumber",
        sortOrder: "asc",
      });

      expect(prisma.voter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: "org-kasba-01" }),
          skip: 0,
          take: 21,
          select: { id: true },
        }),
      );
      expect(result.voters).toEqual([expect.objectContaining(mockVoters[0])]);
      expect(result.meta.totalRecords).toBe(1);
    });

    it("rejects a request mixing an assigned and a foreign booth", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "5" });
      await expect(service.findAll(mockKaryakartaUser, {
        page: 1, limit: 20, sortBy: "serialNumber", sortOrder: "asc", boothNumbers: ["5", "6"],
      })).rejects.toMatchObject({ status: 403 });
      expect(prisma.voter.findMany).not.toHaveBeenCalled();
    });

    it("should strictly enforce booth restrictions for Karyakarta cadre", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101,102" });
      prisma.voter.findMany.mockResolvedValue([]);
      prisma.voter.count.mockResolvedValue(0);

      await service.findAll(mockKaryakartaUser, {
        page: 1,
        limit: 20,
        sortBy: "serialNumber",
        sortOrder: "asc",
      });

      expect(prisma.voter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: "org-kasba-01",
            boothNumber: { in: ["101", "102"] },
          }),
        }),
      );
    });

    it("should enforce booth & serialNumber range when Karyakarta has JSON serial scope", async () => {
      prisma.user.findUnique.mockResolvedValue({
        status: "ACTIVE", assignedBooths: JSON.stringify({
          booths: ["101"],
          serialFrom: 1,
          serialTo: 250,
        }),
      });
      prisma.voter.findMany.mockResolvedValue([]);
      prisma.voter.count.mockResolvedValue(0);

      await service.findAll(mockKaryakartaUser, {
        page: 1,
        limit: 20,
        sortBy: "serialNumber",
        sortOrder: "asc",
      });

      expect(prisma.voter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: "org-kasba-01",
            boothNumber: { in: ["101"] },
            serialNumber: { gte: 1, lte: 250 },
          }),
        }),
      );
    });
  });

  describe("getStats", () => {
    it.each([
      { booths: ["6", "7"], total: 500 },
      { booths: ["8"], total: 125 },
    ])("aggregates the complete assignment for $booths with serial limits", async ({ booths, total }) => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: JSON.stringify({
        booths, serialFrom: 11, serialTo: 260,
      }) });
      prisma.$queryRaw.mockResolvedValue([{ totalElectors: total, boothCount: booths.length }]);
      const user = { ...mockKaryakartaUser, id: "worker-" + booths.join("-") };
      const summary = await service.getStats(user);
      const [template, ...params] = prisma.$queryRaw.mock.calls[0]!;
      const query = Prisma.sql(template, ...params);
      expect(query.values).toEqual([user.organizationId, ...booths, 11, 260]);
      expect(summary.totalElectors).toBe(total);
      expect(summary.cardCounts.booth).toBe(booths.length);
    });

    it("should aggregate 5-point political classification and turnout vitals", async () => {
      prisma.$queryRaw.mockResolvedValue([{ totalElectors: 100, strongSupportersCount: 35,
        leaningSupportersCount: 15, neutralCount: 15, leaningOppositionCount: 10,
        strongOppositionCount: 25, visitedCount: 60, votedCount: 45, maleCount: 55,
        femaleCount: 45, keyInfluencersCount: 8, kutumbPramukhCount: 22, mobileAvailable: 78 }]);

      const stats = await service.getStats(mockCandidateUser);

      expect(stats.totalElectors).toBe(100);
      expect(stats.strongSupportersCount).toBe(35);
      expect(stats.leaningSupportersCount).toBe(15);
      expect(stats.supportersCount).toBe(50);
      expect(stats.opponentsCount).toBe(35);
      expect(stats.surveysCompleted).toBe(60);
      expect(stats.surveysRemaining).toBe(40);
      expect(stats.kutumbPramukhCount).toBe(22);
      expect(stats.mobileAvailable).toBe(78);
      expect(stats.mobileMissing).toBe(22);
      expect(stats.reachPercentage).toBe(60);
      expect(stats.turnoutPercentage).toBe(45);
    });
  });

  describe("findById", () => {
    it("should return full elector dossier with household members", async () => {
      const mockElector = {
        id: "voter-001",
        name: "Suresh Patil",
        familyId: "FAM-101",
        boothNumber: "101",
        address: "Market Road",
        organizationId: "org-kasba-01",
        tickets: [],
      };
      const mockHousehold = [
        mockElector,
        { id: "voter-002", name: "Sunita Patil", relation: "Wife", boothNumber: "101", address: "Market Road" },
      ];

      prisma.voter.findFirst.mockResolvedValue(mockElector);
      prisma.voter.findMany.mockResolvedValue(mockHousehold);

      const dossier = await service.findById("voter-001", mockCandidateUser);

      expect(dossier.id).toBe("voter-001");
      expect(dossier.householdMembers).toEqual(mockHousehold);
    });

    it("hides mixed legacy households and restricts both profile queries to assigned serials", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: JSON.stringify({
        booths: ["101"], serialFrom: 5, serialTo: 20,
      }) });
      const voter = { id: "self", name: "Ravi Gupta", boothNumber: "101", address: "Market Road", familyId: "OLD" };
      prisma.voter.findFirst.mockResolvedValue(voter);
      prisma.voter.findMany.mockResolvedValue([voter, { ...voter, id: "other", name: "Shyam Ansari" }]);
      const dossier = await service.findById("self", mockKaryakartaUser);
      expect(dossier.householdMembers).toEqual([]);
      expect(dossier.familyId).toBeNull();
      expect(dossier.householdNeedsRegrouping).toBe(true);
      for (const lookup of [prisma.voter.findFirst, prisma.voter.findMany]) {
        expect(lookup).toHaveBeenCalledWith(expect.objectContaining({
          where: expect.objectContaining({
            organizationId: mockKaryakartaUser.organizationId,
            boothNumber: { in: ["101"] }, serialNumber: { gte: 5, lte: 20 },
          }),
        }));
      }
    });

    it("should throw NotFoundException if voter not in organization", async () => {
      prisma.voter.findFirst.mockResolvedValue(null);

      await expect(
        service.findById("unknown-id", mockCandidateUser),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("updateClassification", () => {
    it("should fast-update voter political classification", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "voter-001" });
      prisma.voter.update.mockResolvedValue({
        id: "voter-001",
        classification: VoterClassification.STRONG_SUPPORTER,
      });

      const updated = await service.updateClassification(
        "voter-001",
        { classification: VoterClassification.STRONG_SUPPORTER, remarks: "Pledged vote" },
        mockCandidateUser,
      );

      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "voter-001", organizationId: mockCandidateUser.organizationId },
          data: expect.objectContaining({
            classification: VoterClassification.STRONG_SUPPORTER,
            remarks: "Pledged vote",
          }),
        }),
      );
      expect(updated.classification).toBe(VoterClassification.STRONG_SUPPORTER);
    });
  });

  describe("findAll 7-group filters & RBAC isolation", () => {
    it("should strip sensitive caste filters for KARYAKARTA within assigned booths", async () => {
      prisma.user.findUnique.mockResolvedValue({
        status: "ACTIVE", assignedBooths: "101,102",
        assignedSerialFrom: null,
        assignedSerialTo: null,
      });
      prisma.voter.findMany.mockResolvedValue([]);
      prisma.voter.count.mockResolvedValue(0);

      await service.findAll(
        { ...mockCandidateUser, id: "k-1", role: UserRole.KARYAKARTA },
        {
          page: 1,
          limit: 20,
          sortBy: "serialNumber",
          sortOrder: "asc",
          boothNumbers: ["101"],
          caste: "Maratha",
          castes: ["Maratha"],
          ticketStatus: "OPEN",
          kutumbPramukhFilter: "ONLY",
          minFamilyVotes: 3,
          slipDeliveryStatus: "WHATSAPP_DELIVERED",
        },
      );

      const findManyArg = prisma.voter.findMany.mock.calls[0]?.[0];
      expect(findManyArg?.where?.boothNumber).toEqual({ in: ["101"] });
      const andJson = JSON.stringify(findManyArg?.where?.AND ?? []);
      expect(andJson).not.toContain("Maratha");
      expect(andJson).toContain('"familyHead":true');
      expect(andJson).toContain('"gte":3');
      expect(andJson).toContain("WHATSAPP_DIGITAL");
    });

    it("can manually mark one ungrouped voter without touching anyone else", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "voter-001", familyId: null });
      prisma.voter.update.mockResolvedValue({ id: "voter-001", familyHead: true });
      await service.setKutumbPramukh("voter-001", {
        isKutumbPramukh: true, lockOverride: true, expectedFamilyId: null,
      }, mockCandidateUser);
      expect(prisma.voter.updateMany).not.toHaveBeenCalled();
      expect(prisma.voter.update).toHaveBeenCalledWith(expect.objectContaining({
        where: { organizationId: mockCandidateUser.organizationId, familyId: null, id: "voter-001" },
        data: expect.objectContaining({ familyHead: true, kutumbPramukhSource: "MANUAL", kutumbPramukhLocked: true }),
      }));
    });

    it("should toggle manual Kutumb Pramukh lock via setKutumbPramukh", async () => {
      prisma.voter.findFirst.mockResolvedValue({
        id: "voter-001",
        name: "Ramesh Patil",
        familyId: "FAM-101",
      });
      prisma.voter.findMany.mockResolvedValue([
        { id: "voter-001", name: "Ramesh Patil", boothNumber: "101", address: "Market Road" },
        { id: "voter-002", name: "Aditya Patil", boothNumber: "101", address: "Market Road" },
      ]);
      prisma.voter.updateMany.mockResolvedValue({ count: 2 });
      prisma.voter.update.mockResolvedValue({
        id: "voter-001",
        familyHead: true,
        kutumbPramukhSource: "MANUAL",
        kutumbPramukhLocked: true,
      });

      const res = await service.setKutumbPramukh(
        "voter-001",
        { isKutumbPramukh: true, lockOverride: true },
        mockCandidateUser,
      );

      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "voter-001", familyId: "FAM-101", organizationId: mockCandidateUser.organizationId },
          data: {
            familyHead: true,
            isImportant: true,
            kutumbPramukhSource: "MANUAL",
            kutumbPramukhLocked: true,
          },
        }),
      );
      expect(prisma.voter.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { organizationId: mockCandidateUser.organizationId, familyId: "FAM-101", id: { in: ["voter-001", "voter-002"] } },
        data: expect.objectContaining({ familyHead: false, kutumbPramukhLocked: false, kutumbPramukhSource: null }),
      }));
      expect((res as any).kutumbPramukhLocked).toBe(true);
    });
  });

  describe("updateTurnout", () => {
    it("should mark voter turnout with timestamp and logger", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "voter-001", isVoted: false });
      prisma.voter.update.mockResolvedValue({
        id: "voter-001",
        isVoted: true,
      });

      await service.updateTurnout(
        "voter-001",
        { isVoted: true, votedAt: "09:30 AM", votedBy: "Booth Agent 1" },
        mockCandidateUser,
      );

      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "voter-001", organizationId: mockCandidateUser.organizationId },
          data: expect.objectContaining({
            isVoted: true,
            votedAt: "09:30 AM",
            votedBy: mockCandidateUser.name,
            turnoutAudits: { create: expect.objectContaining({
              actingUserId: mockCandidateUser.id, status: "VOTED",
            }) },
          }),
        }),
      );
    });
  });
});
