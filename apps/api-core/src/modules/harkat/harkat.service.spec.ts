import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { HarkatService } from "./harkat.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  EciFormType,
  HarkatObjectionStatus,
  HarkatObjectionType,
  UserRole,
} from "@rajtantra/common-types";

describe("HarkatService", () => {
  let service: HarkatService;
  let prisma: {
    voterObjection: {
      count: jest.Mock;
      groupBy: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    voterImportBatch: {
      findFirst: jest.Mock;
    };
    voterImportError: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    voter: {
      findFirst: jest.Mock;
    };
    electoralRoll: {
      findFirst: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
    };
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
      voterObjection: {
        count: jest.fn(),
        groupBy: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      voterImportBatch: {
        findFirst: jest.fn(),
      },
      voterImportError: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      voter: {
        findFirst: jest.fn(),
      },
      electoralRoll: {
        findFirst: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HarkatService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<HarkatService>(HarkatService);
  });

  describe("createObjection", () => {
    it("should auto-map DUPLICATE_DUBAR to ECI FORM_7 and WRONG_BOOTH to FORM_8", async () => {
      prisma.voterObjection.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data);

      const dupRes = await service.createObjection(orgId, mockCandidate, {
        voterName: "Suresh Kulkarni",
        epicId: "MH/12/001",
        boothNumber: "101",
        partNo: 101,
        slnoInPart: 42,
        objectionType: HarkatObjectionType.DUPLICATE_DUBAR,
        reason: "Appears in Booth 101 and Booth 104",
        proofUrls: ["https://cdn.example.com/proof1.jpg"],
      });

      expect(dupRes.eciFormType).toBe(EciFormType.FORM_7);
      expect(dupRes.proofUrls).toEqual(["https://cdn.example.com/proof1.jpg"]);

      const boothRes = await service.createObjection(orgId, mockCandidate, {
        voterName: "Meena Joshi",
        objectionType: HarkatObjectionType.WRONG_BOOTH,
        reason: "Resides in Ward 12, assigned to Booth 108",
        proofUrls: [],
      });

      expect(boothRes.eciFormType).toBe(EciFormType.FORM_8);
    });
  });

  describe("importErrorsToHarkat", () => {
    it("should convert unresolved Excel import errors into Harkat drafts", async () => {
      prisma.voterImportBatch.findFirst.mockResolvedValue({
        id: "batch-01",
        electoralRollId: "roll-01",
      });
      prisma.voterImportError.findMany.mockResolvedValue([
        {
          id: "err-01",
          sourceRowNumber: 12,
          epicId: "MH/12/001",
          partNo: 101,
          slnoInPart: 12,
          errorCode: "DUPLICATE_EPIC_IN_ROLL",
          message: "Duplicate EPIC detected",
        },
      ]);
      prisma.voterObjection.createMany.mockResolvedValue({ count: 1 });

      const res = await service.importErrorsToHarkat(orgId, mockCandidate, {
        importBatchId: "batch-01",
        limit: 100,
      });

      expect(res.importedCount).toBe(1);
      expect(prisma.voterObjection.createMany).toHaveBeenCalledTimes(1);
    });
  });

  describe("compileDossier", () => {
    it("should assign dossierBatchCode and summarize Form 7 vs Form 8 entries", async () => {
      prisma.voterObjection.findMany.mockResolvedValue([
        {
          id: "obj-1",
          objectionNumber: "HRK-2026-100001",
          eciFormType: EciFormType.FORM_7,
          objectionType: HarkatObjectionType.DUPLICATE_DUBAR,
          voterName: "Suresh Kulkarni",
          epicId: "MH/12/001",
          boothNumber: "101",
          partNo: 101,
          slnoInPart: 42,
          reason: "Duplicate entry",
          proofUrlsJson: null,
          flaggedByName: "BLA 101",
        },
        {
          id: "obj-2",
          objectionNumber: "HRK-2026-100002",
          eciFormType: EciFormType.FORM_8,
          objectionType: HarkatObjectionType.ADDRESS_MISMATCH,
          voterName: "Anita Deshmukh",
          epicId: "MH/12/002",
          boothNumber: "102",
          partNo: 102,
          slnoInPart: 18,
          reason: "Wrong house no",
          proofUrlsJson: '["https://proof"]',
          flaggedByName: "BLA 102",
        },
      ]);
      prisma.voterObjection.updateMany.mockResolvedValue({ count: 2 });

      const dossier = await service.compileDossier(orgId, mockCandidate, {});

      expect(dossier.totalRecords).toBe(2);
      expect(dossier.summary.form7DeletionObjections).toBe(1);
      expect(dossier.summary.form8CorrectionObjections).toBe(1);
      expect(prisma.voterObjection.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: HarkatObjectionStatus.VERIFIED_BY_LEGAL }),
        }),
      );
    });

    it("should throw NotFoundException when no objections match", async () => {
      prisma.voterObjection.findMany.mockResolvedValue([]);
      await expect(service.compileDossier(orgId, mockCandidate, {})).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
