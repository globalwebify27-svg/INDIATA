import { Test, TestingModule } from "@nestjs/testing";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { ElectoralRollsService } from "./electoral-rolls.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ElectoralRollStatus,
  ImportErrorResolution,
  VoterImportBatchStatus,
} from "@rajtantra/common-types";

describe("ElectoralRollsService", () => {
  let service: ElectoralRollsService;
  let prisma: {
    constituency: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
    };
    electoralRoll: {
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
      constituency: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      electoralRoll: {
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
      providers: [
        ElectoralRollsService,
        { provide: PrismaService, useValue: prisma },
      ],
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
});
