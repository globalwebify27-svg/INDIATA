import { AuthenticatedUser } from "@rajtantra/common-types";
import { resolveKaryakartaVoterScope } from "../../common/utils/karyakarta-scope.util";
import { lockOrganization, normalizeEpic } from "../../common/utils/sync-transaction";
import { resolveGeography } from "../geography/geography.service";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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

const officialFields = {
  epicId: true,
  serialNumber: true,
  name: true,
  marathiName: true,
  firstName: true,
  firstNameLocal: true,
  lastName: true,
  lastNameLocal: true,
  relation: true,
  relativeName: true,
  relativeNameLocal: true,
  relativeLastName: true,
  relativeLastNameLocal: true,
  age: true,
  houseNo: true,
  address: true,
  marathiAddress: true,
  ward: true,
  prabhaag: true,
  boothId: true,
  boothNumber: true,
  boothName: true,
  electoralPart: true,
  constituencyId: true,
} as const;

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

    if (batch.rolledBackAt || batch.status === VoterImportBatchStatus.FAILED) {
      throw new BadRequestException("Cannot ingest chunks into a failed import batch.");
    }
    if (
      receipt &&
      (batch.status === VoterImportBatchStatus.COMPLETED ||
        batch.status === VoterImportBatchStatus.COMPLETED_WITH_WARNINGS)
    ) {
      throw new BadRequestException("Cannot ingest chunks into a completed import batch.");
    }

    const rollId = batch.electoralRollId;
    const constituencyId = batch.electoralRoll.constituencyId;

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

    const result = await this.prisma.$transaction(
      async (tx) => {
        await lockOrganization(tx, organizationId);
        const activeRoll = await tx.electoralRoll.findFirstOrThrow({
          where: { id: rollId, organizationId },
          select: { isCurrent: true },
        });
        const isCurrentRoll = activeRoll.isCurrent;
        // 2. Pre-load existing ElectoralRollEntry positions in this chunk
        const uniquePartNumbers = Array.from(new Set(dto.rows.map((r) => r.partNo)));
        const existingEntries = await tx.electoralRollEntry.findMany({
          where: {
            organizationId,
            electoralRollId: rollId,
            partNo: { in: uniquePartNumbers },
          },
          select: {
            id: true,
            voterId: true,
            importBatchId: true,
            sectionNo: true,
            sourceRowNumber: true,
            isCurrent: true,
            voter: { select: { epicId: true } },
            acNo: true,
            partNo: true,
            slnoInPart: true,
          },
        });
        const entryByPosition = new Map(
          existingEntries.map((e) => [`${e.acNo}:${e.partNo}:${e.slnoInPart}`, e]),
        );

        const epicValues = [
          ...new Set(dto.rows.map((row) => normalizeEpic(row.epicId)).filter(Boolean)),
        ];
        // Earlier imports stored whitespace inside EPICs. Restrict the legacy lookup to this tenant.
        const identities = epicValues.length
          ? await tx.$queryRaw<{ id: string; epicId: string }[]>`
      SELECT id, epicId FROM voters WHERE organizationId = ${organizationId}
      AND UPPER(REGEXP_REPLACE(epicId, '[[:space:]]+', '')) IN (${Prisma.join(epicValues)})`
          : [];
        const voters =
          identities.length || existingEntries.length
            ? await tx.voter.findMany({
                where: {
                  organizationId,
                  id: {
                    in: [...identities.map((v) => v.id), ...existingEntries.map((e) => e.voterId)],
                  },
                },
                select: {
                  ...officialFields,
                  id: true,
                  gender: true,
                  rollEntries: {
                    where: { organizationId },
                    select: { id: true, electoralRollId: true, isCurrent: true },
                  },
                },
              })
            : [];
        const byId = new Map(voters.map((v) => [v.id, v]));
        const byEpic = new Map<string, typeof voters>();
        for (const voter of voters) {
          const key = normalizeEpic(voter.epicId);
          byEpic.set(key, [...(byEpic.get(key) ?? []), voter]);
        }
        const snapshots: Prisma.VoterRollSnapshotCreateManyInput[] = [];
        const moves: string[] = [];
        const usedPositions = new Set<string>();
        // 4. Validate rows and prepare batched DB writes
        const seenEpicsInChunk = new Set<string>();
        const votersToCreate: Prisma.VoterCreateManyInput[] = [];
        const entriesToCreate: Prisma.ElectoralRollEntryCreateManyInput[] = [];
        const errorsToCreate: Prisma.VoterImportErrorCreateManyInput[] = [];
        const entryUpdates: Array<{
          voterId: string;
          data: { boothId: string | null } & Prisma.VoterUncheckedUpdateInput;
          previousBooth: string | null;
          gender: string | null;
          entryId?: string;
          sectionNo?: number;
          sourceRowNumber: number;
        }> = [];

        let insertedCount = 0;
        let updatedCount = 0;
        let warningCount = 0;
        let errorCount = 0;

        for (const row of dto.rows) {
          const cleanEpic = normalizeEpic(row.epicId) || null;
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
          const positionKey = `${row.acNo}:${row.partNo}:${row.slnoInPart}`;
          const existingEntry = entryByPosition.get(positionKey);
          const matches = cleanEpic ? (byEpic.get(cleanEpic) ?? []) : [];
          const sameRoll = matches.some((v) =>
            v.rollEntries.some((e) => e.electoralRollId === rollId),
          );
          const duplicate =
            !!cleanEpic && (seenEpicsInChunk.has(cleanEpic) || sameRoll || matches.length > 1);
          const positionMismatch =
            existingEntry &&
            cleanEpic &&
            matches.length &&
            !matches.some((v) => v.id === existingEntry.voterId);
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
            if (duplicate) {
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
          // Never transfer the CRM attached to an occupied position to a different EPIC.
          if (
            positionMismatch ||
            usedPositions.has(positionKey) ||
            (existingEntry &&
              cleanEpic &&
              normalizeEpic(existingEntry.voter.epicId) &&
              normalizeEpic(existingEntry.voter.epicId) !== cleanEpic)
          ) {
            errorCount++;
            errorsToCreate.push({
              organizationId,
              importBatchId: batchId,
              sourceRowNumber: row.sourceRowNumber,
              partNo: row.partNo,
              slnoInPart: row.slnoInPart,
              epicId: cleanEpic,
              severity: ImportErrorSeverity.ERROR,
              errorCode: "POSITION_OCCUPIED",
              message: usedPositions.has(positionKey)
                ? "Another row in this upload uses this position. Check the part and serial."
                : "A different voter holds this position in the selected roll. Row skipped. Check the part and serial or import a revised list as a new roll edition.",
            });
            continue;
          }
          usedPositions.add(positionKey);

          const computedMarathiName =
            row.marathiName?.trim() ||
            [row.firstNameLocal?.trim(), row.lastNameLocal?.trim()].filter(Boolean).join(" ") ||
            null;

          const prior = existingEntry
            ? byId.get(existingEntry.voterId)
            : duplicate
              ? undefined
              : matches[0];
          if (existingEntry && !prior) throw new ConflictException("Missing voter for roll entry.");
          const voterId = prior?.id ?? randomUUID();
          const entryId = existingEntry?.id ?? randomUUID();
          const official = {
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

            houseNo: row.houseNo?.trim() || null,
            address: row.address?.trim() || null,
            marathiAddress: row.marathiAddress?.trim() || null,
            ward: row.ward?.trim() || prior?.ward || null,
            prabhaag: row.prabhaag?.trim() || prior?.prabhaag || null,
            boothId: booth?.id ?? null,
            boothNumber: partKey,
            boothName: booth?.boothName ?? row.boothName?.trim() ?? null,
            electoralPart: `Part ${partKey}`,
            constituencyId,
          };
          const currentIds =
            prior?.rollEntries
              .filter((e) => e.isCurrent && e.electoralRollId !== rollId)
              .map((e) => e.id) ?? [];
          const previous = prior
            ? Object.fromEntries(
                Object.keys(officialFields).map((key) => [
                  key,
                  prior[key as keyof typeof officialFields],
                ]),
              )
            : null;
          const apply = !prior || isCurrentRoll || !prior.rollEntries.some((e) => e.isCurrent);
          if (existingEntry && !apply) continue;
          snapshots.push({
            organizationId,
            voterId,
            importBatchId: batchId,
            electoralRollId: rollId,
            entryId,
            previousState: previous ?? Prisma.DbNull,
            appliedState: apply ? official : (previous ?? official),
            previousEntry: existingEntry
              ? {
                  importBatchId: existingEntry.importBatchId,
                  sectionNo: existingEntry.sectionNo,
                  sourceRowNumber: existingEntry.sourceRowNumber,
                  isCurrent: existingEntry.isCurrent,
                }
              : Prisma.DbNull,
            previousCurrentIds: isCurrentRoll ? currentIds : [],
          });
          if (prior) {
            updatedCount++;
            if (isCurrentRoll && currentIds.length) moves.push(...currentIds);
            if (apply)
              entryUpdates.push({
                voterId,
                entryId: existingEntry?.id,
                sectionNo: row.sectionNo,
                sourceRowNumber: row.sourceRowNumber,
                data: official,
                previousBooth: prior.boothId,
                gender: prior.gender,
              });
          } else {
            insertedCount++;
            votersToCreate.push({
              id: voterId,
              organizationId,
              ...official,
              gender: row.gender?.trim() || null,
              phone: row.phone?.trim() || null,
              source: "ECI_IMPORT",
              status: "VERIFIED",
              createdById: userId,
            });
          }
          if (!existingEntry) {
            entriesToCreate.push({
              id: entryId,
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
        const boothDeltas = new Map<string, BoothDelta>();
        for (const v of votersToCreate) adjustBooth(boothDeltas, v.boothId, v.gender, 1);
        for (const change of entryUpdates) {
          if (change.previousBooth !== change.data.boothId) {
            adjustBooth(boothDeltas, change.previousBooth, change.gender, -1);
            adjustBooth(boothDeltas, change.data.boothId, change.gender, 1);
          }
        }
        // Acquire the batch row lock before inserting any rows that reference it.
        const updatedBatch = await tx.voterImportBatch.update({
          where: { id: batchId, organizationId, status: batch.status, rolledBackAt: null },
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
        if (snapshots.length) await tx.voterRollSnapshot.createMany({ data: snapshots });
        if (moves.length)
          await tx.electoralRollEntry.updateMany({
            where: { organizationId, id: { in: moves } },
            data: { isCurrent: false },
          });
        for (const upd of entryUpdates) {
          await tx.voter.update({
            where: { id: upd.voterId, organizationId },
            data: upd.data,
          });
          if (upd.entryId)
            await tx.electoralRollEntry.update({
              where: { id: upd.entryId, organizationId },
              data: {
                importBatchId: batchId,
                isCurrent: isCurrentRoll,
                sectionNo: upd.sectionNo ?? null,
                sourceRowNumber: upd.sourceRowNumber,
              },
            });
        }
        if (errorsToCreate.length > 0) {
          await tx.voterImportError.createMany({ data: errorsToCreate });
        }
        await applyBoothDeltas(tx, organizationId, boothDeltas);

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
      },
      { timeout: 120000 },
    );
    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    void this.redis?.invalidatePrefix(`booths:${organizationId}:`);

    return result;
  }

  async voterHistory(organizationId: string, user: AuthenticatedUser, voterId: string) {
    if (
      !organizationId ||
      !user?.id ||
      (user.role !== "SUPER_ADMIN" && user.organizationId !== organizationId)
    )
      throw new ForbiddenException();
    const scope = await resolveKaryakartaVoterScope(this.prisma, user);
    const voter = await this.prisma.voter.findFirst({
      where: { organizationId, id: voterId, ...scope },
      select: { id: true },
    });
    if (!voter) throw new NotFoundException("Voter not found.");
    const entries = await this.prisma.electoralRollEntry.findMany({
      where: {
        organizationId,
        voterId,
        electoralRoll: { organizationId },
        ...(scope.boothNumber
          ? {
              booth: { organizationId, boothNumber: scope.boothNumber },
              slnoInPart: scope.serialNumber,
            }
          : {}),
      },
      include: {
        electoralRoll: { select: { revisionYear: true, rollName: true, editionCode: true } },
      },
      orderBy: { electoralRoll: { revisionYear: "desc" } },
    });
    const inScope = (state: Prisma.JsonValue) => {
      if (!scope.boothNumber || !state) return true;
      const { boothNumber, serialNumber } = state as { boothNumber: string; serialNumber: number };
      if (scope.serialNumber && !Number.isInteger(serialNumber)) return false;
      return (
        scope.boothNumber.in.includes(boothNumber) &&
        serialNumber >= (scope.serialNumber?.gte ?? 0) &&
        serialNumber <= (scope.serialNumber?.lte ?? Infinity)
      );
    };
    const snapshots = await this.prisma.voterRollSnapshot.findMany({
      where: {
        organizationId,
        voterId,
        ...(scope.boothNumber ? { entryId: { in: entries.map((e) => e.id) } } : {}),
      },
      orderBy: { id: "desc" },
    });
    return {
      entries,
      snapshots: snapshots
        .filter((s) => inScope(s.previousState) && inScope(s.appliedState))
        .map(({ previousCurrentIds, ...snapshot }) => snapshot),
    };
  }

  async rollbackImportBatch(organizationId: string, userId: string, batchId: string) {
    const result = await this.prisma.$transaction(
      async (tx) => {
        await lockOrganization(tx, organizationId);
        const batch = await tx.voterImportBatch.findFirst({
          where: { id: batchId, organizationId },
        });
        if (!batch) throw new NotFoundException("Import batch not found.");
        if (batch.rolledBackAt || !["COMPLETED", "COMPLETED_WITH_WARNINGS"].includes(batch.status))
          throw new ConflictException("Select a completed, active import.");
        const snapshots = await tx.voterRollSnapshot.findMany({
          where: { organizationId, importBatchId: batchId, revertedAt: null },
          orderBy: { id: "desc" },
        });
        if (!snapshots.length)
          throw new ConflictException("This batch has no reversible snapshots.");
        const deltas = new Map<string, BoothDelta>();
        const now = new Date();
        for (const snapshot of snapshots) {
          const { voterId, entryId, previousState, previousEntry, previousCurrentIds } = snapshot;
          const later = await tx.voterRollSnapshot.findFirst({
            where: {
              organizationId,
              voterId,
              id: { gt: snapshot.id },
              importBatchId: { not: batchId },
              revertedAt: null,
            },
          });
          const current = await tx.voter.findFirst({
            where: { id: voterId, organizationId },
            select: { ...officialFields, gender: true },
          });
          if (!current || later) throw new ConflictException("Undo newer imports first.");
          const { gender, ...official } = current;
          const applied = snapshot.appliedState as typeof official;
          if (
            Object.keys(official).some(
              (key) =>
                official[key as keyof typeof official] !== applied[key as keyof typeof official],
            )
          )
            throw new ConflictException("Official data has changed since this batch.");
          const where = {
            id: entryId,
            organizationId,
            voterId,
            importBatchId: batchId,
            electoralRollId: batch.electoralRollId,
          };
          if (previousEntry) {
            await tx.electoralRollEntry.update({
              where,
              data: previousEntry as Prisma.ElectoralRollEntryUncheckedUpdateInput,
            });
          } else {
            await tx.electoralRollEntry.delete({ where });
          }
          // Retain new voters and their CRM relations, detaching the withdrawn assignment.
          const restore = previousState as typeof official | null;
          const data = restore ?? {
            boothId: null,
            boothName: null,
            boothNumber: null,
            serialNumber: null,
            electoralPart: null,
          };
          await tx.voter.update({ where: { id: voterId, organizationId }, data });
          if (data.boothId !== current.boothId) {
            adjustBooth(deltas, current.boothId, gender, -1);
            adjustBooth(deltas, data.boothId, gender, 1);
          }
          if (Array.isArray(previousCurrentIds) && previousCurrentIds.length)
            await tx.electoralRollEntry.updateMany({
              where: { organizationId, voterId, id: { in: previousCurrentIds as string[] } },
              data: { isCurrent: true },
            });
        }
        await applyBoothDeltas(tx, organizationId, deltas);
        await tx.voterRollSnapshot.updateMany({
          where: { organizationId, importBatchId: batchId, revertedAt: null },
          data: { revertedAt: now },
        });
        await tx.voterImportBatch.update({
          where: { id: batchId, organizationId },
          data: { rolledBackAt: now },
        });
        const totalEntries = await tx.electoralRollEntry.count({
          where: { organizationId, electoralRollId: batch.electoralRollId },
        });
        await tx.electoralRoll.update({
          where: { id: batch.electoralRollId, organizationId },
          data: { totalEntries },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            userId,
            resource: "VoterImportBatch",
            resourceId: batchId,
            action: "ROLL_IMPORT_ROLLBACK",
          },
        });
        return { batchId, revertedCount: snapshots.length };
      },
      { timeout: 120000 },
    );
    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    await this.redis?.invalidatePrefix(`booths:${organizationId}:`);
    return result;
  }

  async completeImportBatch(organizationId: string, batchId: string) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: batchId, organizationId },
    });

    if (!batch) {
      throw new NotFoundException(`Import batch '${batchId}' not found.`);
    }

    if (batch.rolledBackAt || batch.status === VoterImportBatchStatus.FAILED) {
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
        where: { id: batch.id, organizationId, rolledBackAt:null },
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


type BoothDelta = {total:number;male:number;female:number};
function adjustBooth(deltas:Map<string,BoothDelta>,id:string|null|undefined,gender:string|null|undefined,amount:number) {
  if(!id) return;
  const delta=deltas.get(id) ?? {total:0,male:0,female:0};
  delta.total+=amount;
  if (/^(M|MALE)$/i.test(gender ?? "")) delta.male+=amount;
  if (/^(F|FEMALE)$/i.test(gender ?? "")) delta.female+=amount;
  deltas.set(id,delta);
}

async function applyBoothDeltas(tx:Prisma.TransactionClient,organizationId:string,deltas:Map<string,BoothDelta>) {
  for (const [id,delta] of deltas) {
    await tx.pollingBooth.update({where:{id,organizationId},data:{
      totalVoters:{increment:delta.total},maleVoters:{increment:delta.male},femaleVoters:{increment:delta.female}
    }});
  }
}
