import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  CompileHarkatDossierDto,
  CreateHarkatObjectionDto,
  EciFormType,
  HarkatObjectionStatus,
  HarkatObjectionType,
  ImportErrorsToHarkatDto,
  QueryHarkatObjectionsDto,
  UpdateHarkatObjectionDto,
} from "@rajtantra/common-types";
import {
  assertKaryakartaExtraPermission,
  resolveKaryakartaVoterScope,
  scopedVoterRelation,
} from "../../common/utils/karyakarta-scope.util";
import { Prisma } from "@prisma/client";

@Injectable()
export class HarkatService {
  constructor(private readonly prisma: PrismaService) {}

  private inferDefaultEciForm(type: HarkatObjectionType): EciFormType {
    if (
      type === HarkatObjectionType.DUPLICATE_DUBAR ||
      type === HarkatObjectionType.SHIFTED_DECEASED
    ) {
      return EciFormType.FORM_7;
    }
    return EciFormType.FORM_8;
  }

  private generateObjectionNumber(): string {
    const year = new Date().getFullYear();
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `HRK-${year}-${rand}`;
  }

  async getStats(organizationId: string, user?: AuthenticatedUser) {
    if (user) {
      await assertKaryakartaExtraPermission(
        this.prisma,
        user,
        "HARKAT_OBJECTIONS",
        "Harkat Objections access is not enabled for your Karyakarta account.",
      );
    }
    const where = { organizationId, ...await scopedVoterRelation(this.prisma, organizationId, user) };
    const [totalObjections, byType, byForm, byStatus] = await Promise.all([
      this.prisma.voterObjection.count({ where }),
      this.prisma.voterObjection.groupBy({
        by: ["objectionType"],
        where,
        _count: { _all: true },
      }),
      this.prisma.voterObjection.groupBy({
        by: ["eciFormType"],
        where,
        _count: { _all: true },
      }),
      this.prisma.voterObjection.groupBy({
        by: ["status"],
        where,
        _count: { _all: true },
      }),
    ]);

    return {
      totalObjections,
      byType: byType.map((r) => ({ type: r.objectionType, count: r._count._all })),
      byForm: byForm.map((r) => ({ form: r.eciFormType, count: r._count._all })),
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
    };
  }

  async listObjections(
    user: AuthenticatedUser,
    organizationId: string,
    query: QueryHarkatObjectionsDto,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "HARKAT_OBJECTIONS",
      "Harkat Objections access is not enabled for your Karyakarta account.",
    );

    const where: Prisma.VoterObjectionWhereInput = {
      organizationId,
      ...(query.objectionType ? { objectionType: query.objectionType } : {}),
      ...(query.eciFormType ? { eciFormType: query.eciFormType } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.boothNumber ? { boothNumber: query.boothNumber } : {}),
      ...(query.dossierBatchCode ? { dossierBatchCode: query.dossierBatchCode } : {}),
      ...(query.q
        ? {
            OR: [
              { voterName: { contains: query.q } },
              { epicId: { contains: query.q } },
              { objectionNumber: { contains: query.q } },
              { reason: { contains: query.q } },
            ],
          }
        : {}),
    };

    Object.assign(where, await scopedVoterRelation(this.prisma, organizationId, user, query.boothNumber));

    const skip = (query.page - 1) * query.limit;
    const [objections, totalRecords] = await Promise.all([
      this.prisma.voterObjection.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
      }),
      this.prisma.voterObjection.count({ where }),
    ]);

    return {
      objections: objections.map((obj) => ({
        ...obj,
        proofUrls: obj.proofUrlsJson ? safeParseJsonArray(obj.proofUrlsJson) : [],
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async createObjection(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CreateHarkatObjectionDto,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "HARKAT_OBJECTIONS",
      "Harkat Objections access is not enabled for your Karyakarta account.",
    );

    const scope = await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber);
    if (scope.boothNumber && !dto.voterId) throw new ForbiddenException("An assigned voter is required.");
    let boothNumber = dto.boothNumber;
    if (dto.voterId) {
      const voter = await this.prisma.voter.findFirst({
        where: { id: dto.voterId, organizationId, ...scope },
        select: { id: true, boothNumber: true },
      });
      if (scope.boothNumber && !voter) throw new ForbiddenException("Voter outside assignment.");
      if (voter?.boothNumber) boothNumber = voter.boothNumber;
      if (!voter) {
        throw new BadRequestException("Voter does not belong to this workspace.");
      }
    }

    if (dto.electoralRollId) {
      const roll = await this.prisma.electoralRoll.findFirst({
        where: { id: dto.electoralRollId, organizationId },
        select: { id: true },
      });
      if (!roll) {
        throw new BadRequestException("Electoral roll does not belong to this workspace.");
      }
    }

    if (dto.importErrorId) {
      const err = await this.prisma.voterImportError.findFirst({
        where: { id: dto.importErrorId, organizationId },
        select: { id: true },
      });
      if (!err) {
        throw new BadRequestException("Import error does not belong to this workspace.");
      }
    }

    const eciFormType = dto.eciFormType ?? this.inferDefaultEciForm(dto.objectionType);

    const created = await this.prisma.voterObjection.create({
      data: {
        id: randomUUID(),
        objectionNumber: this.generateObjectionNumber(),
        organizationId,
        voterId: dto.voterId ?? null,
        electoralRollId: dto.electoralRollId ?? null,
        importErrorId: dto.importErrorId ?? null,
        flaggedById: user.id,
        flaggedByName: user.name || user.phone || "BLA / Karyakarta",
        voterName: dto.voterName,
        epicId: dto.epicId ?? null,
        boothNumber: boothNumber ?? null,
        partNo: dto.partNo ?? null,
        slnoInPart: dto.slnoInPart ?? null,
        objectionType: dto.objectionType,
        eciFormType,
        status: HarkatObjectionStatus.SUBMITTED_BY_BLA,
        reason: dto.reason,
        proofUrlsJson: dto.proofUrls.length > 0 ? JSON.stringify(dto.proofUrls) : null,
      },
    });

    return {
      ...created,
      proofUrls: dto.proofUrls,
    };
  }

  async importErrorsToHarkat(
    organizationId: string,
    user: AuthenticatedUser,
    dto: ImportErrorsToHarkatDto,
  ) {
    const batch = await this.prisma.voterImportBatch.findFirst({
      where: { id: dto.importBatchId, organizationId },
      select: { id: true, electoralRollId: true },
    });
    if (!batch) {
      throw new NotFoundException(`Import batch '${dto.importBatchId}' not found.`);
    }

    const errors = await this.prisma.voterImportError.findMany({
      where: {
        organizationId,
        importBatchId: dto.importBatchId,
        errorCode: { in: ["DUPLICATE_EPIC_IN_ROLL", "MISSING_EPIC", "AGE_OUT_OF_RANGE"] },
        objections: { none: {} },
      },
      orderBy: { sourceRowNumber: "asc" },
      take: dto.limit,
    });

    if (errors.length === 0) {
      return {
        importedCount: 0,
        message: "No new eligible import anomalies found to convert into Harkat objections.",
      };
    }

    const records: Prisma.VoterObjectionCreateManyInput[] = errors.map((err) => {
      const objectionType =
        err.errorCode === "DUPLICATE_EPIC_IN_ROLL"
          ? HarkatObjectionType.DUPLICATE_DUBAR
          : HarkatObjectionType.WRONG_EPIC;
      const eciFormType = this.inferDefaultEciForm(objectionType);

      return {
        id: randomUUID(),
        objectionNumber: this.generateObjectionNumber(),
        organizationId,
        electoralRollId: batch.electoralRollId,
        importErrorId: err.id,
        flaggedById: user.id,
        flaggedByName: user.name || "Import Audit",
        voterName: err.epicId ? `EPIC ${err.epicId}` : `Excel Row #${err.sourceRowNumber}`,
        epicId: err.epicId,
        boothNumber: err.partNo ? String(err.partNo) : null,
        partNo: err.partNo,
        slnoInPart: err.slnoInPart,
        objectionType,
        eciFormType,
        status: HarkatObjectionStatus.DRAFT,
        reason: err.message,
      };
    });

    await this.prisma.voterObjection.createMany({ data: records });

    return {
      importedCount: records.length,
      importBatchId: dto.importBatchId,
      message: `Converted ${records.length} import anomalies into Harkat objection drafts.`,
    };
  }

  async updateObjection(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: UpdateHarkatObjectionDto,
  ) {
    const where = { id, organizationId, ...await scopedVoterRelation(this.prisma, organizationId, user) };
    const existing = await this.prisma.voterObjection.findFirst({
      where,
    });
    if (!existing) {
      throw new NotFoundException(`Harkat objection '${id}' not found.`);
    }

    const now = new Date();
    const updated = await this.prisma.voterObjection.update({
      where,
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.eciFormType !== undefined ? { eciFormType: dto.eciFormType } : {}),
        ...(dto.legalRemarks !== undefined ? { legalRemarks: dto.legalRemarks } : {}),
        ...(dto.dossierBatchCode !== undefined ? { dossierBatchCode: dto.dossierBatchCode } : {}),
        ...(dto.proofUrls !== undefined ? { proofUrlsJson: JSON.stringify(dto.proofUrls) } : {}),
        reviewedById: user.id,
        ...(dto.status === HarkatObjectionStatus.FILED_WITH_RO && !existing.filedAt
          ? { filedAt: now }
          : {}),
        ...(dto.status === HarkatObjectionStatus.RESOLVED && !existing.resolvedAt
          ? { resolvedAt: now }
          : {}),
      },
    });

    return {
      ...updated,
      proofUrls: updated.proofUrlsJson ? safeParseJsonArray(updated.proofUrlsJson) : [],
    };
  }

  async compileDossier(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CompileHarkatDossierDto,
  ) {
    const where: Prisma.VoterObjectionWhereInput = {
      organizationId,
      ...await scopedVoterRelation(this.prisma, organizationId, user, dto.boothNumber),
      ...(dto.objectionIds && dto.objectionIds.length > 0
        ? { id: { in: dto.objectionIds } }
        : {
            status: {
              in: [
                HarkatObjectionStatus.DRAFT,
                HarkatObjectionStatus.SUBMITTED_BY_BLA,
                HarkatObjectionStatus.VERIFIED_BY_LEGAL,
              ],
            },
          }),
      ...(dto.eciFormType ? { eciFormType: dto.eciFormType } : {}),
      ...(dto.boothNumber ? { boothNumber: dto.boothNumber } : {}),
    };

    const items = await this.prisma.voterObjection.findMany({
      where,
      orderBy: [{ eciFormType: "asc" }, { partNo: "asc" }, { slnoInPart: "asc" }],
      take: 500,
    });

    if (items.length === 0) {
      throw new NotFoundException("No matching Harkat objections available to compile into dossier.");
    }

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const batchCode =
      dto.dossierBatchCode?.trim() ||
      `HRK-DOS-${dateTag}-${Math.floor(1000 + Math.random() * 9000)}`;

    await this.prisma.voterObjection.updateMany({
      where: {
        organizationId,
        ...where,
        id: { in: items.map((i) => i.id) },
      },
      data: {
        dossierBatchCode: batchCode,
        status: HarkatObjectionStatus.VERIFIED_BY_LEGAL,
        reviewedById: user.id,
      },
    });

    const form7Count = items.filter((i) => i.eciFormType === EciFormType.FORM_7).length;
    const form8Count = items.filter((i) => i.eciFormType === EciFormType.FORM_8).length;

    return {
      dossierBatchCode: batchCode,
      compiledAt: new Date().toISOString(),
      compiledBy: user.name || user.phone || "Legal Team",
      totalRecords: items.length,
      summary: {
        form7DeletionObjections: form7Count,
        form8CorrectionObjections: form8Count,
      },
      entries: items.map((item, idx) => ({
        srNo: idx + 1,
        objectionNumber: item.objectionNumber,
        eciFormType: item.eciFormType,
        objectionType: item.objectionType,
        voterName: item.voterName,
        epicId: item.epicId || "N/A",
        boothNumber: item.boothNumber || "-",
        partNo: item.partNo ?? "-",
        slnoInPart: item.slnoInPart ?? "-",
        reason: item.reason,
        proofCount: item.proofUrlsJson ? safeParseJsonArray(item.proofUrlsJson).length : 0,
        flaggedByName: item.flaggedByName,
      })),
    };
  }
}

function safeParseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
