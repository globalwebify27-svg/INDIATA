import { resolveGeography } from "../geography/geography.service";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";
import {
  CreateConstituencyDto,
  CreateElectoralRollDto,
  ElectoralRollStatus,
  ImportErrorResolution,
  ImportErrorSeverity,
  IngestImportChunkDto,
  QueryImportBatchesDto,
  QueryImportErrorsDto,
  ResolveImportErrorDto,
  StartVoterImportBatchDto,
  VoterImportBatchStatus,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

@Injectable()
export class ElectoralRollsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  // ==========================================================================
  // 1. CONSTITUENCY HIERARCHY
  // ==========================================================================

  async listConstituencies(organizationId: string) {
    return this.prisma.constituency.findMany({
      where: { organizationId },
      orderBy: [{ acNo: "asc" }, { name: "asc" }],
    });
  }

  async createConstituency(organizationId: string, dto: CreateConstituencyDto) {
    await resolveGeography(this.prisma, { ...dto, constituencyName: dto.name });
    const existing = await this.prisma.constituency.findFirst({
      where: {
        organizationId,
        acNo: dto.acNo,
        electionType: dto.electionType,
      },
    });

    if (existing) {
      throw new ConflictException(
        `Constituency AC #${dto.acNo} (${dto.electionType}) already exists for this workspace.`,
      );
    }

    return this.prisma.constituency.create({
      data: {
        organizationId,
        geoNodeId: dto.geoNodeId,
        acNo: dto.acNo,
        pcNo: dto.pcNo ?? null,
        name: dto.name,
        nameLocal: dto.nameLocal ?? null,
        state: dto.state,
        district: dto.district,
        electionType: dto.electionType,
      },
    });
  }

  // ==========================================================================
  // 2. ELECTORAL ROLL EDITION VERSIONING
  // ==========================================================================

  async listElectoralRolls(organizationId: string, constituencyId?: string) {
    return this.prisma.electoralRoll.findMany({
      where: {
        organizationId,
        ...(constituencyId ? { constituencyId } : {}),
      },
      include: {
        constituency: {
          select: { id: true, acNo: true, name: true, nameLocal: true, electionType: true },
        },
      },
      orderBy: [{ isCurrent: "desc" }, { revisionYear: "desc" }, { createdAt: "desc" }],
    });
  }

  async createElectoralRoll(organizationId: string, dto: CreateElectoralRollDto) {
    const constituency = await this.prisma.constituency.findFirst({
      where: { id: dto.constituencyId, organizationId },
      select: { id: true },
    });

    if (!constituency) {
      throw new NotFoundException(`Constituency '${dto.constituencyId}' not found in workspace.`);
    }

    const duplicate = await this.prisma.electoralRoll.findFirst({
      where: {
        organizationId,
        constituencyId: dto.constituencyId,
        editionCode: dto.editionCode,
      },
    });

    if (duplicate) {
      throw new ConflictException(
        `Electoral roll edition '${dto.editionCode}' already exists for this constituency.`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.isCurrent) {
        await tx.electoralRoll.updateMany({
          where: {
            organizationId,
            constituencyId: dto.constituencyId,
            isCurrent: true,
          },
          data: { isCurrent: false },
        });
      }

      return tx.electoralRoll.create({
        data: {
          organizationId,
          constituencyId: dto.constituencyId,
          rollName: dto.rollName,
          editionCode: dto.editionCode,
          revisionYear: dto.revisionYear,
          isCurrent: dto.isCurrent,
          status: dto.status,
        },
      });
    });
  }

  async activateElectoralRoll(organizationId: string, rollId: string) {
    const roll = await this.prisma.electoralRoll.findFirst({
      where: { id: rollId, organizationId },
    });

    if (!roll) {
      throw new NotFoundException(`Electoral roll '${rollId}' not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.electoralRoll.updateMany({
        where: {
          organizationId,
          constituencyId: roll.constituencyId,
          id: { not: roll.id },
          status: ElectoralRollStatus.ACTIVE,
        },
        data: {
          isCurrent: false,
          status: ElectoralRollStatus.ARCHIVED,
        },
      });

      await tx.electoralRollEntry.updateMany({
        where: {
          organizationId,
          electoralRollId: { not: roll.id },
          isCurrent: true,
        },
        data: { isCurrent: false },
      });

      await tx.electoralRollEntry.updateMany({
        where: {
          organizationId,
          electoralRollId: roll.id,
        },
        data: { isCurrent: true },
      });

      return tx.electoralRoll.update({
        where: { id: roll.id },
        data: {
          isCurrent: true,
          status: ElectoralRollStatus.ACTIVE,
        },
      });
    });
  }

  // ==========================================================================
  // 3. CHUNKED BULK EXCEL IMPORT ENGINE (22L-30L SCALE SAFE)
  // ==========================================================================

  async startImportBatch(
    organizationId: string,
    userId: string,
    dto: StartVoterImportBatchDto,
  ) {
    const roll = await this.prisma.electoralRoll.findFirst({
      where: { id: dto.electoralRollId, organizationId },
      select: { id: true, constituencyId: true },
    });

    if (!roll) {
      throw new NotFoundException(`Electoral roll '${dto.electoralRollId}' not found.`);
    }

    return this.prisma.voterImportBatch.create({
      data: {
        organizationId,
        electoralRollId: dto.electoralRollId,
        uploadedById: userId,
        fileName: dto.fileName,
        sheetName: dto.sheetName ?? null,
        totalRows: dto.totalRows,
        status: VoterImportBatchStatus.PROCESSING,
        startedAt: new Date(),
      },
    });
  }

  async ingestQueuedImportChunk(
    organizationId: string,
    userId: string,
    batchId: string,
    dto: IngestImportChunkDto,
  ) {
    const firstSourceRow = dto.rows[0]?.sourceRowNumber;
    const lastSourceRow = dto.rows[dto.rows.length - 1]?.sourceRowNumber;
    if (firstSourceRow === undefined || lastSourceRow === undefined) {
      throw new BadRequestException("The import chunk is empty.");
    }
    const receipt = { batchId, firstSourceRow, lastSourceRow };
    const findReceipt = () => this.prisma.voterImportChunkReceipt.findUnique({
      where: { batchId_firstSourceRow_lastSourceRow: receipt },
      select: { batchId: true },
    });

    if (!(await findReceipt())) {
      try {
        return await this.ingestImportChunk(organizationId, userId, batchId, dto, receipt);
      } catch (error) {
        // Another attempt may have committed between the receipt lookup and this transaction.
        const possibleReplay = error instanceof BadRequestException ||
          (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025"].includes(error.code));
        if (!possibleReplay || !(await findReceipt())) throw error;
      }
    }
    return { batchProgress: await this.getImportBatchProgress(organizationId, batchId) };
  }

  async ingestImportChunk(
    organizationId: string,
    userId: string,
    batchId: string,
    dto: IngestImportChunkDto,
    receipt?: Prisma.VoterImportChunkReceiptUncheckedCreateInput,
  ) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: batchId, organizationId },
      include: {
        electoralRoll: {
          select: { id: true, constituencyId: true, isCurrent: true },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch '${batchId}' not found.`);
    }

    if (batch.status === VoterImportBatchStatus.FAILED) {
      throw new BadRequestException("Cannot ingest chunks into a failed import batch.");
    }
    if (receipt && (
      batch.status === VoterImportBatchStatus.COMPLETED ||
      batch.status === VoterImportBatchStatus.COMPLETED_WITH_WARNINGS
    )) {
      throw new BadRequestException("Cannot ingest chunks into a completed import batch.");
    }

    const rollId = batch.electoralRollId;
    const constituencyId = batch.electoralRoll.constituencyId;
    const isCurrentRoll = batch.electoralRoll.isCurrent;

    // 1. Pre-load & auto-create polling booths referenced in this chunk (zero N+1 queries)
    const uniqueParts = Array.from(new Set(dto.rows.map((r) => String(r.partNo))));
    const existingBooths = await this.prisma.pollingBooth.findMany({
      where: {
        organizationId,
        boothNumber: { in: uniqueParts },
      },
      select: { id: true, boothNumber: true, boothName: true },
    });
    const boothMap = new Map(existingBooths.map((b) => [b.boothNumber, b]));

    const missingBoothRows = new Map<string, (typeof dto.rows)[number]>();
    for (const row of dto.rows) {
      const partKey = String(row.partNo);
      if (!boothMap.has(partKey) && !missingBoothRows.has(partKey)) {
        missingBoothRows.set(partKey, row);
      }
    }

    if (missingBoothRows.size > 0) {
      const boothsToCreate: Prisma.PollingBoothCreateManyInput[] = [];
      for (const [partKey, row] of missingBoothRows.entries()) {
        boothsToCreate.push({
          id: randomUUID(),
          organizationId,
          constituencyId,
          acNo: row.acNo,
          boothNumber: partKey,
          partNumber: `Part ${partKey}`,
          boothName: row.boothName?.trim() || `Polling Booth ${partKey}`,
          boothNameMarathi: row.boothNameMarathi?.trim() || null,
          pollingAddress: row.pollingAddress?.trim() || null,
        });
      }
      await this.prisma.pollingBooth.createMany({
        data: boothsToCreate,
        skipDuplicates: true,
      });
      const createdBooths = await this.prisma.pollingBooth.findMany({
        where: {
          organizationId,
          boothNumber: { in: Array.from(missingBoothRows.keys()) },
        },
        select: { id: true, boothNumber: true, boothName: true },
      });
      for (const b of createdBooths) {
        boothMap.set(b.boothNumber, b);
      }
    }

    // 2. Pre-load existing ElectoralRollEntry positions in this chunk
    const uniquePartNumbers = Array.from(new Set(dto.rows.map((r) => r.partNo)));
    const existingEntries = await this.prisma.electoralRollEntry.findMany({
      where: {
        electoralRollId: rollId,
        partNo: { in: uniquePartNumbers },
      },
      select: {
        id: true,
        voterId: true,
        acNo: true,
        partNo: true,
        slnoInPart: true,
      },
    });
    const entryByPosition = new Map(
      existingEntries.map((e) => [`${e.acNo}:${e.partNo}:${e.slnoInPart}`, e]),
    );

    // 3. Pre-load existing Voters by non-empty EPICs in this chunk (for duplicate/update detection)
    const epicValues = Array.from(
      new Set(
        dto.rows
          .map((r) => r.epicId?.trim())
          .filter((e): e is string => Boolean(e && e.length > 0)),
      ),
    );
    const existingVotersByEpic = new Map<string, string>();
    if (epicValues.length > 0) {
      const existingEpicVoters = await this.prisma.voter.findMany({
        where: {
          organizationId,
          epicId: { in: epicValues },
        },
        select: { id: true, epicId: true },
      });
      for (const v of existingEpicVoters) {
        if (v.epicId && !existingVotersByEpic.has(v.epicId)) {
          existingVotersByEpic.set(v.epicId, v.id);
        }
      }
    }

    // 4. Validate rows and prepare batched DB writes
    const seenEpicsInChunk = new Set<string>();
    const votersToCreate: Prisma.VoterCreateManyInput[] = [];
    const entriesToCreate: Prisma.ElectoralRollEntryCreateManyInput[] = [];
    const errorsToCreate: Prisma.VoterImportErrorCreateManyInput[] = [];
    const entryUpdates: Array<{ voterId: string; data: Prisma.VoterUncheckedUpdateInput; entryId: string; sectionNo?: number; sourceRowNumber: number }> = [];

    let insertedCount = 0;
    let updatedCount = 0;
    let warningCount = 0;
    let errorCount = 0;

    for (const row of dto.rows) {
      const cleanEpic = row.epicId?.trim() || null;
      const computedFullName =
        row.name?.trim() ||
        [row.firstName?.trim(), row.lastName?.trim()].filter(Boolean).join(" ") ||
        row.marathiName?.trim() ||
        "";

      // Hard error check: missing name
      if (!computedFullName) {
        errorCount += 1;
        errorsToCreate.push({
          id: randomUUID(),
          organizationId,
          importBatchId: batchId,
          sourceRowNumber: row.sourceRowNumber,
          epicId: cleanEpic,
          partNo: row.partNo,
          slnoInPart: row.slnoInPart,
          severity: ImportErrorSeverity.ERROR,
          errorCode: "MISSING_VOTER_NAME",
          fieldName: "name",
          rawValue: null,
          message: `Row ${row.sourceRowNumber}: Voter name is missing; row skipped.`,
          resolution: ImportErrorResolution.OPEN,
        });
        continue;
      }

      // Soft warning checks (row is STILL imported for election/Harkat audit!)
      if (!cleanEpic) {
        warningCount += 1;
        errorsToCreate.push({
          id: randomUUID(),
          organizationId,
          importBatchId: batchId,
          sourceRowNumber: row.sourceRowNumber,
          epicId: null,
          partNo: row.partNo,
          slnoInPart: row.slnoInPart,
          severity: ImportErrorSeverity.WARNING,
          errorCode: "MISSING_EPIC",
          fieldName: "epicId",
          rawValue: null,
          message: `Row ${row.sourceRowNumber}: EPIC number missing for ${computedFullName} (Part ${row.partNo}, Sl ${row.slnoInPart}).`,
          resolution: ImportErrorResolution.OPEN,
        });
      } else {
        const positionKey = `${row.acNo}:${row.partNo}:${row.slnoInPart}`;
        const existingPos = entryByPosition.get(positionKey);
        const alreadyInChunk = seenEpicsInChunk.has(cleanEpic);
        const existingEpicVoterId = existingVotersByEpic.get(cleanEpic);

        if (alreadyInChunk || (existingEpicVoterId && (!existingPos || existingPos.voterId !== existingEpicVoterId))) {
          warningCount += 1;
          errorsToCreate.push({
            id: randomUUID(),
            organizationId,
            importBatchId: batchId,
            sourceRowNumber: row.sourceRowNumber,
            epicId: cleanEpic,
            partNo: row.partNo,
            slnoInPart: row.slnoInPart,
            severity: ImportErrorSeverity.WARNING,
            errorCode: "DUPLICATE_EPIC_IN_ROLL",
            fieldName: "epicId",
            rawValue: cleanEpic,
            message: `Row ${row.sourceRowNumber}: Duplicate EPIC '${cleanEpic}' detected in roll (Dubar candidate).`,
            resolution: ImportErrorResolution.OPEN,
          });
        }
        seenEpicsInChunk.add(cleanEpic);
      }

      if (row.age !== undefined && row.age !== null && (row.age < 18 || row.age > 120)) {
        warningCount += 1;
        errorsToCreate.push({
          id: randomUUID(),
          organizationId,
          importBatchId: batchId,
          sourceRowNumber: row.sourceRowNumber,
          epicId: cleanEpic,
          partNo: row.partNo,
          slnoInPart: row.slnoInPart,
          severity: ImportErrorSeverity.WARNING,
          errorCode: "AGE_OUT_OF_RANGE",
          fieldName: "age",
          rawValue: String(row.age),
          message: `Row ${row.sourceRowNumber}: Age '${row.age}' is outside valid 18–120 electoral range.`,
          resolution: ImportErrorResolution.OPEN,
        });
      }

      const partKey = String(row.partNo);
      const booth = boothMap.get(partKey);
      const positionKey = `${row.acNo}:${row.partNo}:${row.slnoInPart}`;
      const existingEntry = entryByPosition.get(positionKey);

      const computedMarathiName =
        row.marathiName?.trim() ||
        [row.firstNameLocal?.trim(), row.lastNameLocal?.trim()].filter(Boolean).join(" ") ||
        null;

      if (existingEntry) {
        updatedCount += 1;
        entryUpdates.push({
          voterId: existingEntry.voterId,
          entryId: existingEntry.id,
          sectionNo: row.sectionNo,
          sourceRowNumber: row.sourceRowNumber,
          data: {
            epicId: cleanEpic,
            serialNumber: row.slnoInPart,
            name: computedFullName,
            marathiName: computedMarathiName,
            firstName: row.firstName?.trim() || null,
            firstNameLocal: row.firstNameLocal?.trim() || null,
            lastName: row.lastName?.trim() || null,
            lastNameLocal: row.lastNameLocal?.trim() || null,
            relation: row.relation?.trim() || null,
            relativeName: row.relativeName?.trim() || null,
            relativeNameLocal: row.relativeNameLocal?.trim() || null,
            relativeLastName: row.relativeLastName?.trim() || null,
            relativeLastNameLocal: row.relativeLastNameLocal?.trim() || null,
            age: row.age ?? null,
            gender: row.gender?.trim() || null,
            houseNo: row.houseNo?.trim() || null,
            address: row.address?.trim() || null,
            marathiAddress: row.marathiAddress?.trim() || null,
            ward: row.ward?.trim() || undefined,
            prabhaag: row.prabhaag?.trim() || undefined,
            boothId: booth?.id ?? null,
            boothNumber: partKey,
            boothName: booth?.boothName ?? row.boothName?.trim() ?? null,
            electoralPart: `Part ${partKey}`,
            constituencyId,
          },
        });
      } else {
        insertedCount += 1;
        const voterId = randomUUID();
        votersToCreate.push({
          id: voterId,
          organizationId,
          constituencyId,
          epicId: cleanEpic,
          serialNumber: row.slnoInPart,
          name: computedFullName,
          marathiName: computedMarathiName,
          firstName: row.firstName?.trim() || null,
          firstNameLocal: row.firstNameLocal?.trim() || null,
          lastName: row.lastName?.trim() || null,
          lastNameLocal: row.lastNameLocal?.trim() || null,
          relation: row.relation?.trim() || null,
          relativeName: row.relativeName?.trim() || null,
          relativeNameLocal: row.relativeNameLocal?.trim() || null,
          relativeLastName: row.relativeLastName?.trim() || null,
          relativeLastNameLocal: row.relativeLastNameLocal?.trim() || null,
          age: row.age ?? null,
          gender: row.gender?.trim() || null,
          houseNo: row.houseNo?.trim() || null,
          address: row.address?.trim() || null,
          marathiAddress: row.marathiAddress?.trim() || null,
          ward: row.ward?.trim() || null,
          prabhaag: row.prabhaag?.trim() || null,
          phone: row.phone?.trim() || null,
          boothId: booth?.id ?? null,
          boothNumber: partKey,
          boothName: booth?.boothName ?? row.boothName?.trim() ?? null,
          electoralPart: `Part ${partKey}`,
          source: "ECI_IMPORT",
          status: "VERIFIED",
          createdById: userId,
        });

        entriesToCreate.push({
          id: randomUUID(),
          organizationId,
          electoralRollId: rollId,
          voterId,
          boothId: booth?.id ?? null,
          importBatchId: batchId,
          acNo: row.acNo,
          partNo: row.partNo,
          slnoInPart: row.slnoInPart,
          sectionNo: row.sectionNo ?? null,
          sourceRowNumber: row.sourceRowNumber,
          isCurrent: isCurrentRoll,
        });
      }
    }

    // 5. Execute chunk writes in one short transaction & update pre-aggregated booth counters
    const boothDeltas = new Map<
      string,
      { total: number; male: number; female: number }
    >();
    for (const v of votersToCreate) {
      if (!v.boothId) continue;
      const cur = boothDeltas.get(v.boothId) ?? { total: 0, male: 0, female: 0 };
      cur.total += 1;
      const g = (v.gender || "").toUpperCase();
      if (g === "M" || g === "MALE") cur.male += 1;
      else if (g === "F" || g === "FEMALE") cur.female += 1;
      boothDeltas.set(v.boothId, cur);
    }

    const updatedBatch = await this.prisma.$transaction(async (tx) => {
      // Acquire the batch row lock before inserting any rows that reference it.
      const batchProgress = await tx.voterImportBatch.update({
        where: { id: batchId, status: batch.status },
        data: {
          processedRows: { increment: dto.rows.length },
          insertedCount: { increment: insertedCount },
          updatedCount: { increment: updatedCount },
          warningCount: { increment: warningCount },
          errorCount: { increment: errorCount },
        },
      });
      if (receipt) await tx.voterImportChunkReceipt.create({ data: receipt });

      if (votersToCreate.length > 0) {
        await tx.voter.createMany({ data: votersToCreate });
      }
      if (entriesToCreate.length > 0) {
        await tx.electoralRollEntry.createMany({ data: entriesToCreate });
      }
      for (const upd of entryUpdates) {
        await tx.voter.update({
          where: { id: upd.voterId },
          data: upd.data,
        });
        await tx.electoralRollEntry.update({
          where: { id: upd.entryId },
          data: {
            importBatchId: batchId,
            sectionNo: upd.sectionNo ?? null,
            sourceRowNumber: upd.sourceRowNumber,
          },
        });
      }
      if (errorsToCreate.length > 0) {
        await tx.voterImportError.createMany({ data: errorsToCreate });
      }
      if (typeof tx.pollingBooth?.update === "function") {
        for (const [bId, delta] of boothDeltas.entries()) {
          await tx.pollingBooth.update({
            where: { id: bId },
            data: {
              totalVoters: { increment: delta.total },
              maleVoters: { increment: delta.male },
              femaleVoters: { increment: delta.female },
            },
          });
        }
      }

      return batchProgress;
    });

    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    void this.redis?.invalidatePrefix(`booths:${organizationId}:`);

    return {
      batchId: updatedBatch.id,
      chunkSize: dto.rows.length,
      insertedCount,
      updatedCount,
      warningCount,
      errorCount,
      batchProgress: {
        totalRows: updatedBatch.totalRows,
        processedRows: updatedBatch.processedRows,
        totalInserted: updatedBatch.insertedCount,
        totalUpdated: updatedBatch.updatedCount,
        totalWarnings: updatedBatch.warningCount,
        totalErrors: updatedBatch.errorCount,
      },
    };
  }

  async completeImportBatch(organizationId: string, batchId: string) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: batchId, organizationId },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch '${batchId}' not found.`);
    }

    if (batch.status === VoterImportBatchStatus.FAILED) {
      throw new BadRequestException("Cannot complete a failed import batch.");
    }
    if (batch.totalRows > 0 && batch.processedRows !== batch.totalRows) {
      throw new BadRequestException("Import batch has not processed its expected row count.");
    }

    const totalEntries = await this.prisma.electoralRollEntry.count({
      where: { organizationId, electoralRollId: batch.electoralRollId },
    });

    const finalStatus =
      batch.warningCount > 0 || batch.errorCount > 0
        ? VoterImportBatchStatus.COMPLETED_WITH_WARNINGS
        : VoterImportBatchStatus.COMPLETED;

    const [updatedBatch] = await this.prisma.$transaction([
      this.prisma.voterImportBatch.update({
        where: { id: batch.id },
        data: {
          status: finalStatus,
          completedAt: new Date(),
        },
      }),
      this.prisma.electoralRoll.update({
        where: { id: batch.electoralRollId },
        data: { totalEntries },
      }),
    ]);

    const result = {
      ...updatedBatch,
      rollTotalEntries: totalEntries,
    };

    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    void this.redis?.invalidatePrefix(`booths:${organizationId}:`);

    return result;
  }

  async getImportBatchProgress(organizationId: string, batchId: string) {
    const batch = await this.getImportBatch(organizationId, batchId);
    const total = Math.max(1, batch.totalRows || 1);
    const percent =
      batch.status === VoterImportBatchStatus.COMPLETED ||
      batch.status === VoterImportBatchStatus.COMPLETED_WITH_WARNINGS
        ? 100
        : Math.min(99, Math.floor((batch.processedRows / total) * 100));

    return {
      batchId: batch.id,
      status: batch.status,
      percent,
      totalRows: batch.totalRows,
      processedRows: batch.processedRows,
      totalInserted: batch.insertedCount,
      totalUpdated: batch.updatedCount,
      totalWarnings: batch.warningCount,
      totalErrors: batch.errorCount,
      updatedAt: batch.updatedAt.toISOString(),
    };
  }

  async listImportBatches(organizationId: string, query: QueryImportBatchesDto) {
    const where: Prisma.VoterImportBatchWhereInput = {
      organizationId,
      ...(query.electoralRollId ? { electoralRollId: query.electoralRollId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [batches, totalRecords] = await Promise.all([
      this.prisma.voterImportBatch.findMany({
        where,
        include: {
          electoralRoll: { select: { id: true, rollName: true, editionCode: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
      }),
      this.prisma.voterImportBatch.count({ where }),
    ]);

    return {
      batches,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async getImportBatch(organizationId: string, batchId: string) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: batchId, organizationId },
      include: {
        electoralRoll: { select: { id: true, rollName: true, editionCode: true } },
      },
    });
    if (!batch) {
      throw new NotFoundException(`Import batch '${batchId}' not found.`);
    }
    return batch;
  }

  async listImportErrors(
    organizationId: string,
    batchId: string,
    query: QueryImportErrorsDto,
  ) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true },
    });
    if (!batch) {
      throw new NotFoundException(`Import batch '${batchId}' not found.`);
    }

    const where: Prisma.VoterImportErrorWhereInput = {
      organizationId,
      importBatchId: batchId,
      ...(query.severity ? { severity: query.severity } : {}),
      ...(query.resolution ? { resolution: query.resolution } : {}),
      ...(query.errorCode ? { errorCode: query.errorCode } : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [errors, totalRecords] = await Promise.all([
      this.prisma.voterImportError.findMany({
        where,
        orderBy: [{ sourceRowNumber: "asc" }],
        skip,
        take: query.limit,
      }),
      this.prisma.voterImportError.count({ where }),
    ]);

    return {
      errors,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async resolveImportError(
    organizationId: string,
    errorId: string,
    dto: ResolveImportErrorDto,
  ) {
    const existing = await this.prisma.voterImportError.findFirst({
      where: { id: errorId, organizationId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Import error '${errorId}' not found.`);
    }

    return this.prisma.voterImportError.update({
      where: { id: errorId },
      data: { resolution: dto.resolution },
    });
  }
}
