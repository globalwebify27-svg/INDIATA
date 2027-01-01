import { Test, TestingModule } from "@nestjs/testing";
import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ElectoralRollsService } from "./electoral-rolls.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser, UserRole,
  ElectoralRollStatus,
  ImportErrorResolution,
  VoterImportBatchStatus,
} from "@rajtantra/common-types";

describe("ElectoralRollsService", () => {
  let service: ElectoralRollsService;
  let prisma: {
    $queryRaw: jest.Mock;
    voterRollSnapshot: { createMany: jest.Mock };
    constituency: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
    };
    electoralRoll: {
      findFirstOrThrow: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    electoralRollEntry: {
      findMany: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      count: jest.Mock;
    };
    pollingBooth: {
      update: jest.Mock;
      findMany: jest.Mock;
      createMany: jest.Mock;
    };
    voter: {
      findMany: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
    };
    voterImportBatch: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    voterImportError: {
      createMany: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    voterImportChunkReceipt: { create: jest.Mock; findUnique: jest.Mock };
    $transaction: jest.Mock;
  };

  const orgId = "org-kasba-01";
  const userId = "user-cand-01";

  beforeEach(async () => {
    prisma = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ id: orgId }])
        .mockResolvedValue([]),
      voterRollSnapshot: { createMany: jest.fn() },
      constituency: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      electoralRoll: {
        findFirstOrThrow: jest.fn().mockResolvedValue({ isCurrent: true }),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      electoralRollEntry: {
        findMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        count: jest.fn(),
      },
      pollingBooth: {
        update: jest.fn(),
        findMany: jest.fn(),
        createMany: jest.fn(),
      },
      voter: {
        findMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      voterImportBatch: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      voterImportError: {
        createMany: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      voterImportChunkReceipt: { create: jest.fn(), findUnique: jest.fn() },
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
      providers: [ElectoralRollsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<ElectoralRollsService>(ElectoralRollsService);
  });

  describe("createConstituency", () => {
    it("should create a new constituency scoped by organizationId", async () => {
      prisma.constituency.findFirst.mockResolvedValue(null);
      prisma.constituency.create.mockResolvedValue({
        id: "const-162",
        organizationId: orgId,
        acNo: 162,
        name: "Kasba Peth",
        electionType: "VIDHAN_SABHA",
      });

      const created = await service.createConstituency(orgId, {
        acNo: 162,
        name: "Kasba Peth",
        state: "Maharashtra",
        district: "Pune",
        electionType: "VIDHAN_SABHA",
      });

      expect(created.acNo).toBe(162);
      expect(prisma.constituency.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ organizationId: orgId, acNo: 162 }),
        }),
      );
    });

    it("should reject duplicate AC number for same organization and electionType", async () => {
      prisma.constituency.findFirst.mockResolvedValue({ id: "const-162" });

      await expect(
        service.createConstituency(orgId, {
          acNo: 162,
          name: "Kasba Peth",
          state: "Maharashtra",
          district: "Pune",
          electionType: "VIDHAN_SABHA",
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe("activateElectoralRoll", () => {
    it("should archive prior rolls and mark target roll & entries current", async () => {
      prisma.electoralRoll.findFirst.mockResolvedValue({
        id: "roll-2026",
        organizationId: orgId,
        constituencyId: "const-162",
      });
      prisma.electoralRoll.updateMany.mockResolvedValue({ count: 1 });
      prisma.electoralRollEntry.updateMany.mockResolvedValue({ count: 100 });
      prisma.electoralRoll.update.mockResolvedValue({
        id: "roll-2026",
        isCurrent: true,
        status: ElectoralRollStatus.ACTIVE,
      });

      const res = await service.activateElectoralRoll(orgId, "roll-2026");

      expect(res.status).toBe(ElectoralRollStatus.ACTIVE);
      expect(prisma.electoralRoll.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: orgId,
            constituencyId: "const-162",
          }),
        }),
      );
      expect(prisma.electoralRollEntry.updateMany).toHaveBeenCalledTimes(2);
    });

    it("should throw NotFoundException if roll does not belong to tenant", async () => {
      prisma.electoralRoll.findFirst.mockResolvedValue(null);
      await expect(service.activateElectoralRoll(orgId, "missing-roll")).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe("ingestImportChunk", () => {
    it("should batch insert voters, auto-create booths, flag duplicate/missing EPIC warnings, and skip missing-name errors", async () => {
      prisma.voterImportBatch.findFirst.mockResolvedValue({
        id: "batch-01",
        organizationId: orgId,
        electoralRollId: "roll-2026",
        status: VoterImportBatchStatus.PROCESSING,
        electoralRoll: {
          id: "roll-2026",
          constituencyId: "const-162",
          isCurrent: true,
        },
      });

      prisma.pollingBooth.findMany
        .mockResolvedValueOnce([{ id: "booth-101", boothNumber: "101", boothName: "Navbharat School" }])
        .mockResolvedValueOnce([{ id: "booth-102", boothNumber: "102", boothName: "Polling Booth 102" }]);
      prisma.pollingBooth.createMany.mockResolvedValue({ count: 1 });
      prisma.electoralRollEntry.findMany.mockResolvedValue([]);
      prisma.voter.findMany.mockResolvedValue([]);
      prisma.voter.createMany.mockResolvedValue({ count: 3 });
      prisma.electoralRollEntry.createMany.mockResolvedValue({ count: 3 });
      prisma.voterImportError.createMany.mockResolvedValue({ count: 4 });
      prisma.voterImportBatch.update.mockResolvedValue({
        id: "batch-01",
        totalRows: 4,
        processedRows: 4,
        insertedCount: 3,
        updatedCount: 0,
        warningCount: 3,
        errorCount: 1,
      });

      const result = await service.ingestImportChunk(orgId, userId, "batch-01", {
        rows: [
          {
            sourceRowNumber: 2,
            acNo: 162,
            partNo: 101,
            slnoInPart: 1,
            epicId: "MH/12/001",
            firstName: "Suresh",
            lastName: "Patil",
            age: 45,
            gender: "M",
          },
          {
            sourceRowNumber: 3,
            acNo: 162,
            partNo: 102,
            slnoInPart: 1,
            epicId: "MH/12/001", // Duplicate EPIC in same chunk -> WARNING, still imported!
            firstName: "Suresh",
            lastName: "Patil",
            age: 45,
            gender: "M",
          },
          {
            sourceRowNumber: 4,
            acNo: 162,
            partNo: 102,
            slnoInPart: 2,
            epicId: "", // Missing EPIC + Age < 18 -> 2 WARNINGs, still imported!
            firstName: "Amit",
            lastName: "Kulkarni",
            age: 16,
            gender: "M",
          },
          {
            sourceRowNumber: 5,
            acNo: 162,
            partNo: 102,
            slnoInPart: 3,
            epicId: "MH/12/999",
            // Missing name -> ERROR, skipped!
          },
        ],
      });

      expect(result.insertedCount).toBe(3);
      expect(result.warningCount).toBe(3);
      expect(result.errorCount).toBe(1);
      expect(prisma.pollingBooth.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.voter.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.electoralRollEntry.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.voterImportError.createMany).toHaveBeenCalledTimes(1);
    });

    it("uses the committed receipt to replay an async chunk containing a skipped row", async () => {
      const batch = {
        id: "batch-01",
        organizationId: orgId,
        electoralRollId: "roll-2026",
        status: VoterImportBatchStatus.PROCESSING,
        totalRows: 1,
        processedRows: 0,
        electoralRoll: { id: "roll-2026", constituencyId: "const-162", isCurrent: true },
      };
      const updatedBatch = { ...batch, processedRows: 1, errorCount: 1, updatedAt: new Date() };
      prisma.voterImportBatch.findFirst.mockResolvedValueOnce(batch).mockResolvedValue(updatedBatch);
      prisma.voterImportBatch.update.mockResolvedValue(updatedBatch);
      prisma.pollingBooth.findMany.mockResolvedValue([{ id: "booth-101", boothNumber: "101" }]);
      prisma.electoralRollEntry.findMany.mockResolvedValue([]);
      prisma.voterImportChunkReceipt.findUnique.mockResolvedValueOnce(null).mockResolvedValue({ batchId: batch.id });
      const dto = { rows: [{ sourceRowNumber: 2, acNo: 162, partNo: 101, slnoInPart: 1 }] };

      await service.ingestQueuedImportChunk(orgId, userId, batch.id, dto);
      const replay = await service.ingestQueuedImportChunk(orgId, userId, batch.id, dto);

      expect(prisma.voterImportChunkReceipt.create).toHaveBeenCalledWith({
        data: { batchId: batch.id, firstSourceRow: 2, lastSourceRow: 2 },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.voterImportError.createMany).toHaveBeenCalledTimes(1);
      expect(replay.batchProgress).toMatchObject({ processedRows: 1, totalErrors: 1 });
    });
  });

  describe("completeImportBatch & resolveImportError", () => {
    it("rejects finalization while a declared import batch is incomplete", async () => {
      prisma.voterImportBatch.findFirst.mockResolvedValue({
        id: "batch-01",
        organizationId: orgId,
        electoralRollId: "roll-2026",
        status: VoterImportBatchStatus.PROCESSING,
        totalRows: 2000,
        processedRows: 1500,
      });

      await expect(service.completeImportBatch(orgId, "batch-01"))
        .rejects.toThrow("Import batch has not processed its expected row count.");
      expect(prisma.voterImportBatch.update).not.toHaveBeenCalled();
    });

    it("should mark batch COMPLETED_WITH_WARNINGS and sync roll totalEntries", async () => {
      prisma.voterImportBatch.findFirst.mockResolvedValue({
        id: "batch-01",
        organizationId: orgId,
        electoralRollId: "roll-2026",
        warningCount: 2,
        errorCount: 0,
      });
      prisma.electoralRollEntry.count.mockResolvedValue(1500);
      prisma.voterImportBatch.update.mockResolvedValue({
        id: "batch-01",
        status: VoterImportBatchStatus.COMPLETED_WITH_WARNINGS,
      });
      prisma.electoralRoll.update.mockResolvedValue({
        id: "roll-2026",
        totalEntries: 1500,
      });

      const res = await service.completeImportBatch(orgId, "batch-01");
      expect(res.status).toBe(VoterImportBatchStatus.COMPLETED_WITH_WARNINGS);
      expect(res.rollTotalEntries).toBe(1500);
    });

    it("should resolve an import error scoped by tenant", async () => {
      prisma.voterImportError.findFirst.mockResolvedValue({ id: "err-01" });
      prisma.voterImportError.update.mockResolvedValue({
        id: "err-01",
        resolution: ImportErrorResolution.RESOLVED,
      });

      const res = await service.resolveImportError(orgId, "err-01", {
        resolution: ImportErrorResolution.RESOLVED,
      });

      expect(res.resolution).toBe(ImportErrorResolution.RESOLVED);
    });
  });

  it("skips a moved EPIC when a different voter owns the target position in this edition", async () => {
    const rollId = "roll-current";
    const batch = {
      id: "occupied",
      organizationId: orgId,
      status: VoterImportBatchStatus.PROCESSING,
      electoralRollId: rollId,
      electoralRoll: { id: rollId, constituencyId: "ac", isCurrent: true },
    };
    prisma.voterImportBatch.findFirst.mockResolvedValue(batch);
    prisma.voterImportBatch.update.mockResolvedValue(batch);
    prisma.pollingBooth.findMany.mockResolvedValue([{ id: "b15", boothNumber: "15" }]);
    prisma.electoralRollEntry.findMany.mockResolvedValue([{
      id: "occupied-entry", acNo: 162, partNo: 15, slnoInPart: 5, voterId: "other",
      voter: { epicId: "OTHER001" },
    }]);
    prisma.$queryRaw.mockResolvedValue([{ id: "prior" }]);
    prisma.voter.findMany.mockResolvedValue([
      { id: "prior", epicId: "ABC123", boothNumber: "14", serialNumber: 1, age: 28,
        rollEntries: [{ id: "old", electoralRollId: rollId, isCurrent: true }] },
      { id: "other", epicId: "OTHER001", rollEntries: [{ id: "occupied-entry", electoralRollId: rollId, isCurrent: true }] },
    ]);
    const result = await service.ingestImportChunk(orgId, userId, batch.id, {
      rows: [{ sourceRowNumber: 2, epicId: " ab c123 ", acNo: 162, partNo: 15,
        slnoInPart: 5, name: "Meera Joshi", age: 30 }],
    });
    expect(result).toMatchObject({ insertedCount: 0, updatedCount: 0, errorCount: 1, warningCount: 1 });
    expect(prisma.voterImportError.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ errorCode: "DUPLICATE_EPIC_IN_ROLL" }),
        expect.objectContaining({ errorCode: "POSITION_OCCUPIED", message: expect.stringContaining("new roll edition") }),
      ]),
    });
    expect(prisma.voter.createMany).not.toHaveBeenCalled();
    expect(prisma.voter.update).not.toHaveBeenCalled();
    expect(prisma.electoralRollEntry.createMany).not.toHaveBeenCalled();
    expect(prisma.voterRollSnapshot.createMany).not.toHaveBeenCalled();
  });

  it("moves the same EPIC from 2024 to 2026 and rolls back only official fields", async () => {
    const priorEntry = { id: "entry-24", electoralRollId: "roll-24", isCurrent: true };
    const voter = {
      id: "voter-1",
      epicId: "ab c123",
      boothId: "b5",
      boothNumber: "5",
      serialNumber: 42,
      gender: "F",
      name: "Meera",
      age: 35,
      address: "Old address",
      rollEntries: [priorEntry],
    };
    const crm = {
      phone: "9876543210",
      classification: "SUPPORTER",
      familyHead: true,
      strategyNotes: "Visit Friday",
    };
    const stored = { ...voter, ...crm };
    const batch = {
      id: "batch26",
      organizationId: orgId,
      status: VoterImportBatchStatus.PROCESSING,
      electoralRollId: "roll-26",
      electoralRoll: { id: "roll-26", constituencyId: "ac", isCurrent: true },
    };
    prisma.voterImportBatch.findFirst.mockResolvedValue(batch);
    prisma.voterImportBatch.update.mockResolvedValue(batch);
    prisma.pollingBooth.findMany.mockResolvedValue([
      { id: "b8", boothNumber: "8", boothName: "Eight" },
    ]);
    prisma.electoralRollEntry.findMany.mockResolvedValue([]);
    prisma.$queryRaw.mockResolvedValue([{ id: voter.id }]);
    prisma.voter.findMany.mockResolvedValue([voter]);
    prisma.voter.update.mockImplementation(({ data }) => Object.assign(stored, data));
    const entries = [priorEntry];
    prisma.electoralRollEntry.updateMany.mockImplementation(({ where, data }) => {
      for (const e of entries) if (where.id.in.includes(e.id)) Object.assign(e, data);
    });
    prisma.electoralRollEntry.createMany.mockImplementation(({ data }) => entries.push(...data));
    await service.ingestImportChunk(orgId, userId, batch.id, {
      rows: [
        {
          sourceRowNumber: 2,
          epicId: " A BC 123 ",
          acNo: 162,
          partNo: 8,
          slnoInPart: 117,
          name: "Meera Joshi",
          age: 37,
          phone: "9000000000",
        },
      ],
    });
    expect(prisma.voter.createMany).not.toHaveBeenCalled();
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ isCurrent: false });
    expect(entries[1]).toMatchObject({ isCurrent: true, voterId: voter.id });
    expect(stored).toMatchObject({
      ...crm, age: 37, boothNumber: "8", electoralPart: "Part 8", serialNumber: 117,
    });
    expect(entries[1]).toMatchObject({ partNo: 8, slnoInPart: 117 });
    expect(prisma.pollingBooth.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "b5", organizationId: orgId },
        data: expect.objectContaining({
          totalVoters: { increment: -1 },
          femaleVoters: { increment: -1 },
        }),
      }),
    );
    const snapshot = prisma.voterRollSnapshot.createMany.mock.calls[0][0].data[0];
    expect(snapshot.previousState).toMatchObject({ boothNumber: "5", serialNumber: 42 });
    expect(snapshot.previousState).not.toHaveProperty("phone");
    Object.assign(prisma.voterRollSnapshot, {
      findMany: jest.fn().mockResolvedValue([{ ...snapshot, id: 1, previousEntry: null }]),
      findFirst: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn(),
    });
    Object.assign(prisma.voter, {
      findFirst: jest.fn().mockResolvedValue({ ...snapshot.appliedState, gender: "F" }),
    });
    Object.assign(prisma.electoralRollEntry, {
      delete: jest.fn().mockImplementation(() => entries.pop()),
    });
    Object.assign(prisma, { auditLog: { create: jest.fn() } });
    prisma.voterImportBatch.findFirst.mockResolvedValue({
      ...batch,
      status: VoterImportBatchStatus.COMPLETED,
    });
    await service.rollbackImportBatch(orgId, userId, batch.id);
    expect(entries).toEqual([{ id: "entry-24", electoralRollId: "roll-24", isCurrent: true }]);
    expect(stored).toMatchObject({ ...crm, boothNumber: "5", serialNumber: 42 });
  });

  it("keeps two different positions for the same EPIC in one roll and warns", async () => {
    prisma.voterImportBatch.findFirst.mockResolvedValue({
      electoralRollId: "roll-26",
      status: VoterImportBatchStatus.PROCESSING,
      electoralRoll: { id: "roll-26", constituencyId: "ac", isCurrent: true },
    });
    prisma.voterImportBatch.update.mockResolvedValue({});
    prisma.pollingBooth.findMany.mockResolvedValue([{ id: "b8", boothNumber: "8" }]);
    prisma.electoralRollEntry.findMany.mockResolvedValue([]);
    const row = {
      sourceRowNumber: 2,
      epicId: "abc 123",
      acNo: 162,
      partNo: 8,
      slnoInPart: 117,
      name: "Asha",
      age: 30,
    };
    await service.ingestImportChunk(orgId, userId, "batch", {
      rows: [row, { ...row, sourceRowNumber: 3, slnoInPart: 118, epicId: "ABC123" }],
    });
    const data = prisma.electoralRollEntry.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(2);
    expect(data[0].voterId).not.toBe(data[1].voterId);
    expect(prisma.voterImportError.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ errorCode: "DUPLICATE_EPIC_IN_ROLL" }),
      ]),
    });
  });

  it("checks the active assignment and current booth and serial before disclosing history", async () => {
    const worker = {
      id: userId,
      role: UserRole.KARYAKARTA,
      organizationId: orgId,
    } as AuthenticatedUser;
    const account = jest
      .fn()
      .mockResolvedValueOnce({ status: "PENDING" })
      .mockResolvedValue({
        status: "ACTIVE",
        assignedBooths: JSON.stringify({ booths: ["5"], serialFrom: 40, serialTo: 45 }),
      });
    const findFirst = jest.fn().mockResolvedValue(null);
    Object.assign(prisma, { user: { findUnique: account } });
    Object.assign(prisma.voter, { findFirst });
    await expect(service.voterHistory(orgId, worker, "other")).rejects.toThrow(ForbiddenException);
    await expect(service.voterHistory(orgId, worker, "other")).rejects.toThrow(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: orgId,
        id: "other",
        boothNumber: { in: ["5"] },
        serialNumber: { gte: 40, lte: 45 },
      },
      select: { id: true },
    });
    expect(prisma.electoralRollEntry.findMany).not.toHaveBeenCalled();
  });
});
