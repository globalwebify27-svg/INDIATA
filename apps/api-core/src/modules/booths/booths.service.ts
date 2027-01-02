import { encodeCursor, decodeCursor, seek } from "../../common/utils/keyset";
import { stationScope, stationSeek, StationRow } from "../../common/utils/station-page";
import { Prisma } from "@prisma/client";
import { parseWorkforceScope, resolveKaryakartaVoterScope } from "../../common/utils/karyakarta-scope.util";
import { Optional } from "@nestjs/common";
import { RedisService } from "../../redis/redis.service";
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { extractPortalSettingsBundle } from "../../common/utils/feature-entitlements.util";
import { householdScope } from "../households/household-members";
import { AuthenticatedUser } from "@rajtantra/common-types";
import {
  BoothGrade,
  BoothSupportLevel,
  BloStatus,
  BoothQueryDto,
  CreateBoothDto,
  UpdateBoothDto,
  CreateKaryakartaDto,
  UpdateKaryakartaDto,
  RotateKaryakartaKeysDto,
  UpdateBloOfficerDto,
} from "@rajtantra/common-types";

export interface BoothScoreResult {
  score: number;
  grade: BoothGrade;
  supportLevel: BoothSupportLevel;
  isSwing: boolean;
  isVulnerable: boolean;
}

export function calculateBoothScore(params: {
  projectedTurnout: number;
  slipsPercent: number;
  karyakartasCount: number;
  lastTurnout?: number;
  supporterRatio?: number;
}): BoothScoreResult {
  const turnoutScore = (Math.min(Math.max(params.projectedTurnout, 0), 100) / 100) * 35;
  const slipsScore = (Math.min(Math.max(params.slipsPercent, 0), 100) / 100) * 30;
  const karyakartaScore = Math.min(params.karyakartasCount / 5, 1) * 20;
  const lastTurnoutScore = ((params.lastTurnout ?? params.projectedTurnout) / 100) * 15;

  const totalScore = Math.round(turnoutScore + slipsScore + karyakartaScore + lastTurnoutScore);

  let grade: BoothGrade;
  if (totalScore >= 75) {
    grade = BoothGrade.A;
  } else if (totalScore >= 60) {
    grade = BoothGrade.B;
  } else if (totalScore >= 45) {
    grade = BoothGrade.C;
  } else {
    grade = BoothGrade.D;
  }

  const supportLevel: BoothSupportLevel =
    params.supporterRatio && params.supporterRatio >= 60
      ? BoothSupportLevel.HIGH
      : params.supporterRatio && params.supporterRatio < 40
      ? BoothSupportLevel.LOW
      : totalScore >= 70
      ? BoothSupportLevel.HIGH
      : totalScore >= 50
      ? BoothSupportLevel.MEDIUM
      : BoothSupportLevel.LOW;

  const isSwing = totalScore >= 55 && totalScore <= 72;
  const isVulnerable = totalScore < 55 || params.karyakartasCount < 2;

  return {
    score: totalScore,
    grade,
    supportLevel,
    isSwing,
    isVulnerable,
  };
}

@Injectable()
export class BoothsService {
  private readonly logger = new Logger(BoothsService.name);

  constructor(private readonly prisma: PrismaService, @Optional() private readonly redis?: RedisService) {}


  /**
   * Helper to parse comma-separated or JSON assigned booths string
   */
  private parseAssignedBooths(assigned?: string | null): string[] {
    return parseWorkforceScope(assigned).booths;
  }

  /**
   * Helper to serialize booth numbers + optional serial/jurisdiction metadata into `assignedBooths` column
   */
  private serializeAssignedBooths(
    booths: string[],
    meta?: {
      prabhaag?: string;
      voterSerialRange?: string;
      serialFrom?: number;
      serialTo?: number;
      extraPermissions?: string[];
    }
  ): string {
    const cleanBooths = Array.from(new Set(booths.map((b) => b.trim()).filter(Boolean)));
    const hasMeta =
      meta &&
      (Boolean(meta.prabhaag) ||
        Boolean(meta.voterSerialRange) ||
        meta.serialFrom !== undefined ||
        meta.serialTo !== undefined ||
        (meta.extraPermissions && meta.extraPermissions.length > 0));
    if (!hasMeta) {
      return cleanBooths.join(",");
    }
    return JSON.stringify({
      booths: cleanBooths,
      prabhaag: meta?.prabhaag,
      voterSerialRange: meta?.voterSerialRange,
      serialFrom: meta?.serialFrom,
      serialTo: meta?.serialTo,
      extraPermissions: meta?.extraPermissions || [],
    });
  }

  // ===========================================================================
  // 1. BOOTH LIST & PAGINATION
  // ===========================================================================
  async parts(organizationId: string, user: AuthenticatedUser) {
    const scope = await householdScope(this.prisma, user);
    const rows = await this.prisma.pollingBooth.groupBy({
      by: ["partNumber"], where: { organizationId, boothNumber: scope.boothNumber, partNumber: { not: "" },
        ...(scope.serialNumber && { voters: { some: { organizationId, ...scope } } }) },
      orderBy: { partNumber: "asc" },
    });
    return rows.flatMap(row => row.partNumber ? [row.partNumber] : []);
  }

  async findAll(tenantId: string, query: BoothQueryDto, user?: AuthenticatedUser) {
    const {
      page = 1,
      limit = 20,
      search,
      grade,
      locality,
      minTurnout,
      maxTurnout,
      sortBy = "boothNumber",
      sortOrder = "asc",
    } = query;

    const scope = await householdScope(this.prisma, user);
    const part = query.partNumber ?? query.prabhaag;
    const where: Prisma.PollingBoothWhereInput = {
      ...(part && { partNumber: part }),
      ...(scope.boothNumber ? { boothNumber: scope.boothNumber } : {}),
      organizationId: tenantId,
      ...(scope.serialNumber ? { voters: { some: { organizationId: tenantId, ...scope } } } : {}),
    };

    if (search) {
      where.OR = [
        { boothNumber: { contains: search } },
        { boothName: { contains: search } },
        { locality: { contains: search } },
        { pollingCentre: { contains: search } },
        { bloName: { contains: search } },
      ];
    }

    if (locality) {
      where.locality = { contains: locality };
    }

    if (minTurnout !== undefined || maxTurnout !== undefined) {
      const range: Prisma.DecimalNullableFilter = {};
      where.projectedTurnout = range;
      if (minTurnout !== undefined) range.gte = minTurnout;
      if (maxTurnout !== undefined) range.lte = maxTurnout;
    }

    const field = query.lightweight === "true" ? "boothNumber" : sortBy;
    const direction = query.lightweight === "true" ? "asc" : sortOrder;
    const skip = query.cursor ? 0 : (page - 1) * limit;
    type Row = import("@prisma/client").PollingBooth & { _count: { voters: number } };
    let batch: Row[];
    let totalRecords: number | undefined;

    if (grade || (scope.boothNumber && field === "totalVoters")) {
      // Derived values must participate in the filter and sort before LIMIT.
      const { predicates, match: scoped } = stationScope(tenantId, scope, search);
      if (part) predicates.push(Prisma.sql`b.partNumber = ${part}`);
      if (locality) predicates.push(Prisma.sql`INSTR(b.locality, ${locality}) > 0`);
      if (minTurnout !== undefined) predicates.push(Prisma.sql`b.projectedTurnout >= ${minTurnout}`);
      if (maxTurnout !== undefined) predicates.push(Prisma.sql`b.projectedTurnout <= ${maxTurnout}`);
      const score = Prisma.sql`ROUND(LEAST(GREATEST(COALESCE(b.projectedTurnout,65),0),100)*0.35 +
        LEAST(GREATEST(b.slipsPercent,0),100)*0.30 + LEAST(b.karyakartasCount/5,1)*20 + COALESCE(b.lastTurnout,60)*0.15)`;
      if (grade) predicates.push(Prisma.sql`CASE WHEN ${score} >= 75 THEN 'A' WHEN ${score} >= 60 THEN 'B'
        WHEN ${score} >= 45 THEN 'C' ELSE 'D' END = ${grade}`);
      const condition = Prisma.join(predicates, " AND ");
      const rank = scope.boothNumber && field === "totalVoters" ? "registered" : field;
      const seekClause = stationSeek(query.cursor, field, direction, rank);
      const order = direction === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
      const rows = await this.prisma.$queryRaw<StationRow[]>`
        SELECT * FROM (SELECT b.*, (SELECT COALESCE(SUM(1),0) FROM voters v WHERE ${scoped} AND v.boothId = b.id) AS registered
          FROM polling_booths b WHERE ${condition}) s
        WHERE TRUE ${seekClause}
        ORDER BY ${Prisma.raw("s." + rank)} ${order}, s.id ${order} LIMIT ${limit + 1} OFFSET ${skip}`;
      batch = rows.map(b => ({ ...b, _count: { voters: Number(b.registered) } }));
      if (!query.skipCount) {
        const [result] = await this.prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM polling_booths b WHERE ${condition}`;
        totalRecords = Number(result?.n ?? 0);
      }
    } else {
      const boundary = query.cursor && seek(field, direction, decodeCursor(query.cursor, field, direction),
        field === "projectedTurnout" || field === "partNumber");
      [batch, totalRecords] = await Promise.all([
        this.prisma.pollingBooth.findMany({
          where: boundary ? { AND: [where, boundary] } : where,
          orderBy: [{ [field]: direction }, { id: direction }],
          skip, take: limit + 1,
          // Prisma relation counts can aggregate the full tenant. Hydrate just this page below.
        }).then(async rows => {
          if (!rows.length) return [];
          const { match } = stationScope(tenantId, scope);
          const groups = await this.prisma.$queryRaw<{ boothId: string; n: bigint }[]>`
            SELECT v.boothId, SUM(1) AS n FROM voters v JOIN polling_booths b ON b.id = v.boothId
            WHERE b.organizationId = ${tenantId} AND b.id IN (${Prisma.join(rows.map(row => row.id))})
              AND ${match} GROUP BY v.boothId`;
          const counts = new Map(groups.map(g => [g.boothId, Number(g.n)]));
          return rows.map(row => ({ ...row, _count: { voters: counts.get(row.id) ?? 0 } }));
        }),
        query.skipCount ? undefined : this.prisma.pollingBooth.count({ where }),
      ]);
    }
    const hasMore = batch.length > limit;
    const allMatching = batch.slice(0, limit);
    const lastRow = allMatching.at(-1);
    const meta = {
      page, limit, hasMore,
      nextCursor: hasMore && lastRow ? encodeCursor({ ...lastRow, ...(scope.boothNumber && { totalVoters: lastRow._count.voters }) }, field, direction) : null,
      ...(totalRecords === undefined ? {} : { totalRecords, totalPages: Math.ceil(totalRecords / limit) || 1 }),
    };
    if (query.lightweight === "true") {
      return {
        booths: allMatching.map(({ boothNumber, boothName, pollingCentre, _count }) => ({
          boothNumber, boothName, pollingCentre, ...(scope.boothNumber && { totalVoters: _count.voters }), actualRegisteredVoters: _count.voters,
        })),
        meta,
      };
    }

    // Enrich booths with dynamic score and grade calculation
    const enriched = allMatching.map((b) => {
      const projected = Number(b.projectedTurnout ?? 65);
      const last = Number(b.lastTurnout ?? 60);
      const scoring = calculateBoothScore({
        projectedTurnout: projected,
        slipsPercent: b.slipsPercent,
        karyakartasCount: b.karyakartasCount,
        lastTurnout: last,
      });

      return {
        id: b.id,
        boothNumber: b.boothNumber,
        boothName: b.boothName,
        locality: b.locality,
        partNumber: b.partNumber,
        pollingCentre: b.pollingCentre,
        pollingAddress: b.pollingAddress,
        latitude: b.latitude ? Number(b.latitude) : null,
        longitude: b.longitude ? Number(b.longitude) : null,
        googleMapsUrl: b.googleMapsUrl,
        totalVoters: scope.boothNumber ? b._count.voters : b.totalVoters,
        maleVoters: scope.boothNumber ? 0 : b.maleVoters,
        femaleVoters: scope.boothNumber ? 0 : b.femaleVoters,
        actualRegisteredVoters: b._count.voters,
        bloName: b.bloName,
        bloPhone: b.bloPhone,
        karyakartasCount: b.karyakartasCount,
        slipsPercent: b.slipsPercent,
        projectedTurnout: projected,
        lastTurnout: last,
        score: scoring.score,
        grade: scoring.grade,
        supportLevel: scoring.supportLevel,
        isSwing: scoring.isSwing,
        isVulnerable: scoring.isVulnerable,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
      };
    });

    return { booths: enriched, meta };
  }

  // ===========================================================================
  // 2. BOOTH AGGREGATE VITALS & SUMMARY
  // ===========================================================================
  async getStats(tenantId: string, user?: AuthenticatedUser) {
    if (!tenantId) throw new BadRequestException("An organization is required.");
    const scope = await householdScope(this.prisma, user);
    if (scope.boothNumber) return this.computeStats(tenantId, scope, user?.id);
    const key = await this.redis?.statsKey(tenantId, "booths") ?? "";
    const cached = await this.redis?.getJson<Awaited<ReturnType<BoothsService["computeStats"]>>>(key);
    if (cached) return cached;
    const summary = await this.computeStats(tenantId);
    await this.redis?.setJson(key, summary, 45);
    return summary;
  }

  private async computeStats(tenantId: string, scope: Awaited<ReturnType<typeof householdScope>> = {}, actorId?: string) {
    if (!tenantId) throw new BadRequestException("An organization is required.");
    const condition = scope.boothNumber ? Prisma.sql`AND boothNumber IN (${Prisma.join(scope.boothNumber.in)})` : Prisma.empty;
    const [row] = await this.prisma.$queryRaw<Array<Record<string, bigint | number>>>`
      SELECT COUNT(*) AS totalBooths, SUM(totalVoters) AS totalVoters,
        SUM(maleVoters) AS totalMaleVoters, SUM(femaleVoters) AS totalFemaleVoters,
        SUM(turnout) AS sumTurnout, SUM(slipsPercent) AS sumSlips,
        COUNT(CASE WHEN bloName <> '' AND bloPhone <> '' THEN 1 END) AS blosCount,
        COUNT(CASE WHEN score >= 75 THEN 1 END) AS gradeA,
        COUNT(CASE WHEN score BETWEEN 60 AND 74 THEN 1 END) AS gradeB,
        COUNT(CASE WHEN score BETWEEN 45 AND 59 THEN 1 END) AS gradeC,
        COUNT(CASE WHEN score < 45 THEN 1 END) AS gradeD
      FROM (
        SELECT totalVoters, maleVoters, femaleVoters, slipsPercent, bloName, bloPhone,
          COALESCE(projectedTurnout, 0) AS turnout,
          ROUND(LEAST(GREATEST(COALESCE(projectedTurnout,0),0),100)*0.35 +
            LEAST(GREATEST(slipsPercent,0),100)*0.30 +
            LEAST(karyakartasCount/5,1)*20 + COALESCE(lastTurnout,projectedTurnout,0)*0.15) AS score
        FROM polling_booths WHERE organizationId = ${tenantId} ${condition}
      ) scored`;
    const n = (column: string) => Number(row?.[column] ?? 0);
    const totalBooths = n("totalBooths");
    const [totalVoters, totalMaleVoters, totalFemaleVoters] = scope.boothNumber
      ? await Promise.all([
          this.prisma.voter.count({ where: { organizationId: tenantId, ...scope } }),
          this.prisma.voter.count({ where: { organizationId: tenantId, ...scope, gender: { startsWith: "M" } } }),
          this.prisma.voter.count({ where: { organizationId: tenantId, ...scope, gender: { startsWith: "F" } } }),
        ])
      : [n("totalVoters"), n("totalMaleVoters"), n("totalFemaleVoters")];
    const sumTurnout = n("sumTurnout");
    const sumSlips = n("sumSlips");
    const blosCount = n("blosCount");
    const gradeBreakdown = { gradeA: n("gradeA"), gradeB: n("gradeB"), gradeC: n("gradeC"), gradeD: n("gradeD") };

    // Count unique assigned karyakartas
    const karyakartas = await this.prisma.user.findMany({
      where: {
        organizationId: tenantId,
        role: "KARYAKARTA",
        ...(scope.boothNumber && { id: actorId }),
      },
      select: { assignedBooths: true },
    });

    const activeAssignedCount = karyakartas.filter((k) => {
      const assigned = this.parseAssignedBooths(k.assignedBooths);
      return assigned.length > 0;
    }).length;

    return {
      totalBooths,
      totalVoters,
      totalMaleVoters,
      totalFemaleVoters,
      gradeBreakdown,
      averageTurnout: totalBooths > 0 ? Number((sumTurnout / totalBooths).toFixed(1)) : 0,
      averageSlipsDeliveredPct: totalBooths > 0 ? Math.round(sumSlips / totalBooths) : 0,
      totalKaryakartasCount: karyakartas.length,
      assignedKaryakartasCount: activeAssignedCount,
      bloCoveragePct: totalBooths > 0 ? Math.round((blosCount / totalBooths) * 100) : 0,
    };
  }

  // ===========================================================================
  // 3. SINGLE BOOTH DETAIL
  // ===========================================================================
  async findById(tenantId: string, idOrNumber: string, user?: AuthenticatedUser) {
    const scope = await householdScope(this.prisma, user);
    const booth = await this.prisma.pollingBooth.findFirst({
      where: {
        organizationId: tenantId,
        boothNumber: scope.boothNumber,
        OR: [{ id: idOrNumber }, { boothNumber: idOrNumber }],
      },
      include: {
        hourlyLogs: {
          orderBy: { recordedAt: "desc" },
          take: 10,
        },
      },
    });

    if (!booth) {
      throw new NotFoundException(`Polling booth '${idOrNumber}' not found in this organization`);
    }

    // Find assigned karyakartas for this booth
    const allCadre = await this.prisma.user.findMany({
      where: {
        organizationId: tenantId,
        role: "KARYAKARTA",
        ...(scope.boothNumber && { id: user?.id }),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        activationKey: true,
        assignedBooths: true,
      },
    });

    const assignedKaryakartas = allCadre
      .filter((k) => {
        const booths = this.parseAssignedBooths(k.assignedBooths);
        return booths.includes(booth.boothNumber);
      })
      .map((k) => ({
        id: k.id,
        name: k.name,
        phone: k.phone,
        status: k.status,
        activationKey: k.activationKey,
      }));

    // Calculate voter stance distribution in this booth
    const stanceCounts = await this.prisma.voter.groupBy({
      by: ["classification"],
      where: {
        organizationId: tenantId,
        boothNumber: booth.boothNumber,
        serialNumber: scope.serialNumber,
      },
      _count: {
        id: true,
      },
    });

    const classificationBreakdown: Record<string, number> = {
      STRONG_SUPPORTER: 0,
      LEANING_SUPPORTER: 0,
      NEUTRAL: 0,
      LEANING_OPPOSITION: 0,
      STRONG_OPPOSITION: 0,
    };

    let totalRecordedVoters = 0;
    for (const item of stanceCounts) {
      classificationBreakdown[item.classification] = item._count.id;
      totalRecordedVoters += item._count.id;
    }

    const supportersTotal =
      (classificationBreakdown.STRONG_SUPPORTER ?? 0) +
      (classificationBreakdown.LEANING_SUPPORTER ?? 0);

    const supporterRatio =
      totalRecordedVoters > 0
        ? Math.round((supportersTotal / totalRecordedVoters) * 100)
        : undefined;

    const scoring = calculateBoothScore({
      projectedTurnout: Number(booth.projectedTurnout ?? 65),
      slipsPercent: booth.slipsPercent,
      karyakartasCount: assignedKaryakartas.length || booth.karyakartasCount,
      lastTurnout: Number(booth.lastTurnout ?? 60),
      supporterRatio,
    });

    return {
      ...booth,
      ...(scope.boothNumber && { totalVoters: totalRecordedVoters }),
      latitude: booth.latitude ? Number(booth.latitude) : null,
      longitude: booth.longitude ? Number(booth.longitude) : null,
      projectedTurnout: booth.projectedTurnout ? Number(booth.projectedTurnout) : null,
      lastTurnout: booth.lastTurnout ? Number(booth.lastTurnout) : null,
      score: scoring.score,
      grade: scoring.grade,
      supportLevel: scoring.supportLevel,
      isSwing: scoring.isSwing,
      isVulnerable: scoring.isVulnerable,
      assignedKaryakartas,
      classificationBreakdown,
      totalVotersInRoll: totalRecordedVoters,
    };
  }

  // ===========================================================================
  // 4. CREATE BOOTH
  // ===========================================================================
  async create(tenantId: string, dto: CreateBoothDto) {
    const existing = await this.prisma.pollingBooth.findUnique({
      where: {
        organizationId_boothNumber: {
          organizationId: tenantId,
          boothNumber: dto.boothNumber,
        },
      },
    });

    if (existing) {
      throw new ConflictException(
        `Booth #${dto.boothNumber} already exists in this constituency war room`
      );
    }

    const created = await this.prisma.pollingBooth.create({
      data: {
        ...dto,
        organizationId: tenantId,
      },
    });

    this.logger.log(`Created polling booth #${created.boothNumber} for tenant ${tenantId}`);

    const scoring = calculateBoothScore({
      projectedTurnout: Number(created.projectedTurnout ?? 65),
      slipsPercent: created.slipsPercent,
      karyakartasCount: created.karyakartasCount,
      lastTurnout: Number(created.lastTurnout ?? 60),
    });

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      ...created,
      latitude: created.latitude ? Number(created.latitude) : null,
      longitude: created.longitude ? Number(created.longitude) : null,
      projectedTurnout: created.projectedTurnout ? Number(created.projectedTurnout) : null,
      lastTurnout: created.lastTurnout ? Number(created.lastTurnout) : null,
      score: scoring.score,
      grade: scoring.grade,
      supportLevel: scoring.supportLevel,
      isSwing: scoring.isSwing,
      isVulnerable: scoring.isVulnerable,
    };
  }

  // ===========================================================================
  // 5. UPDATE BOOTH
  // ===========================================================================
  async update(tenantId: string, id: string, dto: UpdateBoothDto) {
    const existing = await this.prisma.pollingBooth.findFirst({
      where: { id, organizationId: tenantId },
    });

    if (!existing) {
      throw new NotFoundException(`Polling booth '${id}' not found in this organization`);
    }

    if (dto.boothNumber && dto.boothNumber !== existing.boothNumber) {
      const collision = await this.prisma.pollingBooth.findUnique({
        where: {
          organizationId_boothNumber: {
            organizationId: tenantId,
            boothNumber: dto.boothNumber,
          },
        },
      });
      if (collision) {
        throw new ConflictException(
          `Cannot rename booth: Booth #${dto.boothNumber} already exists`
        );
      }
    }

    const updated = await this.prisma.pollingBooth.update({
      where: { id: existing.id },
      data: dto,
    });

    this.logger.log(`Updated polling booth #${updated.boothNumber}`);

    const scoring = calculateBoothScore({
      projectedTurnout: Number(updated.projectedTurnout ?? 65),
      slipsPercent: updated.slipsPercent,
      karyakartasCount: updated.karyakartasCount,
      lastTurnout: Number(updated.lastTurnout ?? 60),
    });

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      ...updated,
      latitude: updated.latitude ? Number(updated.latitude) : null,
      longitude: updated.longitude ? Number(updated.longitude) : null,
      projectedTurnout: updated.projectedTurnout ? Number(updated.projectedTurnout) : null,
      lastTurnout: updated.lastTurnout ? Number(updated.lastTurnout) : null,
      score: scoring.score,
      grade: scoring.grade,
      supportLevel: scoring.supportLevel,
      isSwing: scoring.isSwing,
      isVulnerable: scoring.isVulnerable,
    };
  }

  // ===========================================================================
  // 6. DELETE BOOTH
  // ===========================================================================
  async delete(tenantId: string, id: string) {
    const existing = await this.prisma.pollingBooth.findFirst({
      where: { id, organizationId: tenantId },
    });

    if (!existing) {
      throw new NotFoundException(`Polling booth '${id}' not found in this organization`);
    }

    const registeredVoters = await this.prisma.voter.count({
      where: { organizationId: tenantId, boothId: existing.id },
    });

    if (registeredVoters > 0) {
      throw new BadRequestException(
        `Cannot delete Booth #${existing.boothNumber}: It has ${registeredVoters} registered voters assigned. Please reassign voters first.`
      );
    }

    await this.prisma.pollingBooth.delete({
      where: { id: existing.id },
    });

    this.logger.log(`Deleted polling booth #${existing.boothNumber}`);
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      success: true,
      message: `Polling Booth #${existing.boothNumber} deleted successfully`,
    };
  }

  // ===========================================================================
  // 7. KARYAKARTA WORKFORCE OPERATIONS
  // ===========================================================================
  private generateCandidateUniqueKey(seedText?: string | null): string {
    const clean = (seedText || "USR").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const prefix = (clean.slice(0, 3) || "USR").padEnd(3, "X");
    return `${prefix}${Math.floor(100 + Math.random() * 900)}`;
  }

  private generateCandidateReactivationKey(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async ensureOrganizationKaryakartaKeys(tenantId: string): Promise<{
    uniqueKey: string;
    reactivationKey: string;
    constituencyName?: string | null;
  }> {
    const org =
      typeof (this.prisma as any).organization?.findUnique === "function"
        ? await (this.prisma as any).organization.findUnique({
            where: { id: tenantId },
            select: {
              id: true,
              slug: true,
              name: true,
              constituencyName: true,
              karyakartaUniqueKey: true,
              karyakartaReactivationKey: true,
            },
          })
        : null;

    if (!org) {
      return {
        uniqueKey: this.generateCandidateUniqueKey("KAS"),
        reactivationKey: this.generateCandidateReactivationKey(),
      };
    }

    let uniqueKey = org.karyakartaUniqueKey as string | null;
    let reactivationKey = org.karyakartaReactivationKey as string | null;

    if (!uniqueKey || !reactivationKey) {
      uniqueKey =
        uniqueKey ||
        this.generateCandidateUniqueKey(org.slug || org.constituencyName || org.name);
      reactivationKey = reactivationKey || this.generateCandidateReactivationKey();

      await (this.prisma as any).organization.update({
        where: { id: tenantId },
        data: {
          karyakartaUniqueKey: uniqueKey,
          karyakartaReactivationKey: reactivationKey,
        },
      });
    }

    return {
      uniqueKey,
      reactivationKey,
      constituencyName: org.constituencyName,
    };
  }

  async getWorkforceKeys(tenantId: string) {
    return this.ensureOrganizationKaryakartaKeys(tenantId);
  }

  async rotateWorkforceKeys(tenantId: string, dto: RotateKaryakartaKeysDto) {
    const current = await this.ensureOrganizationKaryakartaKeys(tenantId);
    const nextUnique = dto.regenerateUniqueKey
      ? this.generateCandidateUniqueKey(current.uniqueKey.slice(0, 3))
      : current.uniqueKey;
    const nextReactivation = dto.regenerateReactivationKey
      ? this.generateCandidateReactivationKey()
      : current.reactivationKey;

    if (typeof (this.prisma as any).organization?.update === "function") {
      await (this.prisma as any).organization.update({
        where: { id: tenantId },
        data: {
          karyakartaUniqueKey: nextUnique,
          karyakartaReactivationKey: nextReactivation,
        },
      });
    }

    await this.prisma.user.updateMany({
      where: { organizationId: tenantId, role: "KARYAKARTA" },
      data: {
        activationKey: nextUnique,
        reactivationKey: nextReactivation,
      },
    });

    this.logger.log(`Rotated candidate Karyakarta keys for tenant ${tenantId}`);
    return {
      uniqueKey: nextUnique,
      reactivationKey: nextReactivation,
      constituencyName: current.constituencyName,
    };
  }

  async getWorkforce(tenantId: string, query?: { search?: string; boothNumber?: string }, user?: AuthenticatedUser) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, query?.boothNumber);
    const orgKeys = await this.ensureOrganizationKaryakartaKeys(tenantId);

    const where: any = {
      organizationId: tenantId,
      role: "KARYAKARTA",
      ...(scope.boothNumber && { id: user?.id }),
    };

    if (query?.search) {
      where.OR = [
        { name: { contains: query.search } },
        { phone: { contains: query.search } },
        { activationKey: { contains: query.search } },
      ];
    }

    const cadre = await this.prisma.user.findMany({
      where,
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: {
            assignedVoters: { where: { organizationId: tenantId, ...scope } },
            surveysConducted: { where: { organizationId: tenantId, voter: { organizationId: tenantId, ...scope } } },
            slipsDispatched: { where: { organizationId: tenantId, voter: { organizationId: tenantId, ...scope } } },
          },
        },
      },
    });

    const mapped = cadre.map((k) => {
      const scope = parseWorkforceScope(k.assignedBooths);
      return {
        id: k.id,
        name: k.name,
        phone: k.phone,
        email: k.email,
        status: k.status,
        activationKey: orgKeys.uniqueKey || k.activationKey,
        reactivationKey: orgKeys.reactivationKey || k.reactivationKey,
        assignedBooths: scope.booths,
        prabhaag: scope.prabhaag,
        voterSerialRange: scope.voterSerialRange,
        serialFrom: scope.serialFrom,
        serialTo: scope.serialTo,
        extraPermissions: scope.extraPermissions,
        votersAssignedCount: k._count.assignedVoters,
        surveysCompletedCount: k._count.surveysConducted,
        slipsDispatchedCount: k._count.slipsDispatched,
        joinedDate: k.createdAt,
      };
    });

    if (query?.boothNumber) {
      return mapped.filter((k) => k.assignedBooths.includes(query.boothNumber!));
    }

    return mapped;
  }

  private async checkBoothAssignment(
    organizationId: string, booths: string[], range: { serialFrom?: number; serialTo?: number },
  ) {
    if (range.serialFrom != null && range.serialTo != null && range.serialFrom > range.serialTo) {
      throw new BadRequestException("The first serial number must precede the last.");
    }
    if (!booths.length) return;
    const count = await this.prisma.pollingBooth.count({
      where: { organizationId, boothNumber: { in: booths } },
    });
    if (count !== new Set(booths).size) {
      throw new BadRequestException("Select booths registered in this constituency.");
    }
  }

  async createKaryakarta(tenantId: string, dto: CreateKaryakartaDto) {
    const existing = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });

    if (existing) {
      throw new ConflictException(
        `User with phone number ${dto.phone} already exists in the system`
      );
    }

    // All Karyakartas under the same Candidate share the Candidate's Unique Key & Reactivation Key
    const orgKeys = await this.ensureOrganizationKaryakartaKeys(tenantId);
    const activationKey = dto.activationKey?.trim().toUpperCase() || orgKeys.uniqueKey;
    const reactivationKey = orgKeys.reactivationKey;

    let resolvedExtraPermissions = dto.extraPermissions;
    if (resolvedExtraPermissions === undefined) {
      const settingsRow = await (this.prisma as any).portalProfileSettings?.findUnique?.({
        where: { organizationId: tenantId },
        select: { settingsJson: true },
      });
      const bundle = extractPortalSettingsBundle(settingsRow?.settingsJson);
      resolvedExtraPermissions = bundle.defaultKaryakartaPermissions;
    }

    await this.checkBoothAssignment(tenantId, dto.assignedBooths, dto);
    const assignedBoothsString = this.serializeAssignedBooths(dto.assignedBooths, {
      prabhaag: dto.prabhaag,
      voterSerialRange: dto.voterSerialRange,
      serialFrom: dto.serialFrom,
      serialTo: dto.serialTo,
      extraPermissions: resolvedExtraPermissions,
    });

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        phone: dto.phone,
        email: dto.email || undefined,
        role: "KARYAKARTA",
        status: dto.status || "ACTIVE",
        organizationId: tenantId,
        activationKey,
        reactivationKey,
        assignedBooths: assignedBoothsString,
      },
    });

    // Assign Role & Portal
    const karyakartaRole = await this.prisma.roleDefinition.findUnique({
      where: { code: "KARYAKARTA" },
    });
    if (karyakartaRole) {
      await this.prisma.userRole.create({
        data: { userId: user.id, roleId: karyakartaRole.id },
      });
    }

    const karyakartaPortal = await this.prisma.portal.findUnique({
      where: { key: "KARYAKARTA_FIELD" },
    });
    if (karyakartaPortal) {
      await this.prisma.portalAssignment.create({
        data: { userId: user.id, portalId: karyakartaPortal.id, isDefault: true },
      });
    }

    // Update booth karyakarta counts
    for (const bNum of dto.assignedBooths) {
      await this.prisma.pollingBooth.updateMany({
        where: { organizationId: tenantId, boothNumber: bNum },
        data: { karyakartasCount: { increment: 1 } },
      });
    }

    this.logger.log(`Created Karyakarta ${user.name} (${user.phone}) with key ${activationKey}`);

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      activationKey: user.activationKey,
      assignedBooths: dto.assignedBooths,
      prabhaag: dto.prabhaag,
      voterSerialRange: dto.voterSerialRange,
      extraPermissions: resolvedExtraPermissions || [],
      status: user.status,
      createdAt: user.createdAt,
    };
  }

  async updateKaryakarta(
    tenantId: string,
    karyakartaId: string,
    dto: UpdateKaryakartaDto
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id: karyakartaId, organizationId: tenantId, role: "KARYAKARTA" },
    });
    if (!existing) {
      throw new NotFoundException(`Karyakarta '${karyakartaId}' not found`);
    }

    const prevScope = parseWorkforceScope(existing.assignedBooths);
    const nextBooths = dto.assignedBooths ?? prevScope.booths;
    if (dto.assignedBooths || dto.serialFrom != null || dto.serialTo != null) {
      await this.checkBoothAssignment(tenantId, nextBooths, {
        serialFrom: dto.serialFrom ?? (dto.voterSerialRange === undefined ? prevScope.serialFrom : undefined),
        serialTo: dto.serialTo ?? (dto.voterSerialRange === undefined ? prevScope.serialTo : undefined),
      });
    }
    const nextSerialized = this.serializeAssignedBooths(nextBooths, {
      prabhaag: dto.prabhaag ?? prevScope.prabhaag,
      voterSerialRange:
        dto.voterSerialRange !== undefined ? dto.voterSerialRange : prevScope.voterSerialRange,
      serialFrom: dto.serialFrom ?? (dto.voterSerialRange !== undefined ? undefined : prevScope.serialFrom),
      serialTo: dto.serialTo ?? (dto.voterSerialRange !== undefined ? undefined : prevScope.serialTo),
      extraPermissions: dto.extraPermissions ?? prevScope.extraPermissions,
    });

    const updated = await this.prisma.user.update({
      where: { id: existing.id, organizationId: tenantId, role: "KARYAKARTA" },
      data: {
        status: dto.status ?? existing.status,
        assignedBooths: nextSerialized,
      },
    });

    // Immediate session revocation when toggled to INACTIVE
    if (dto.status === "INACTIVE") {
      try {
        await (this.prisma as any).refreshToken?.deleteMany?.({
          where: { userId: existing.id },
        });
        await (this.prisma as any).userSession?.deleteMany?.({
          where: { userId: existing.id },
        });
      } catch {
        // Ignore if mocked in tests
      }
    }

    const updatedScope = parseWorkforceScope(updated.assignedBooths);
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      status: updated.status,
      assignedBooths: updatedScope.booths,
      prabhaag: updatedScope.prabhaag,
      voterSerialRange: updatedScope.voterSerialRange,
      extraPermissions: updatedScope.extraPermissions,
    };
  }

  async assignKaryakartasToBooth(
    tenantId: string,
    boothNumber: string,
    karyakartaIds: string[]
  ) {
    const booth = await this.prisma.pollingBooth.findUnique({
      where: {
        organizationId_boothNumber: {
          organizationId: tenantId,
          boothNumber,
        },
      },
    });

    if (!booth) {
      throw new NotFoundException(`Booth #${boothNumber} not found in this organization`);
    }

    let newlyAssignedCount = 0;

    for (const kId of karyakartaIds) {
      const user = await this.prisma.user.findFirst({
        where: { id: kId, organizationId: tenantId, role: "KARYAKARTA" },
      });

      if (!user) continue;

      const currentBooths = this.parseAssignedBooths(user.assignedBooths);
      if (!currentBooths.includes(boothNumber)) {
        currentBooths.push(boothNumber);
        await this.prisma.user.update({
          where: { id: user.id },
          data: { assignedBooths: this.serializeAssignedBooths(currentBooths) },
        });
        newlyAssignedCount++;
      }
    }

    // Refresh actual karyakarta count on the booth
    const allCadre = await this.prisma.user.findMany({
      where: { organizationId: tenantId, role: "KARYAKARTA" },
      select: { assignedBooths: true },
    });

    const activeCount = allCadre.filter((k) =>
      this.parseAssignedBooths(k.assignedBooths).includes(boothNumber)
    ).length;

    await this.prisma.pollingBooth.update({
      where: { id: booth.id },
      data: { karyakartasCount: activeCount },
    });

    this.logger.log(`Assigned ${newlyAssignedCount} karyakarta(s) to Booth #${boothNumber}`);

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      success: true,
      boothNumber,
      totalKaryakartasNow: activeCount,
      newlyAssignedCount,
    };
  }

  async unassignKaryakartaFromBooth(
    tenantId: string,
    boothNumber: string,
    karyakartaId: string
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: karyakartaId, organizationId: tenantId, role: "KARYAKARTA" },
    });

    if (!user) {
      throw new NotFoundException(`Karyakarta '${karyakartaId}' not found in this organization`);
    }

    const currentBooths = this.parseAssignedBooths(user.assignedBooths);
    const updatedBooths = currentBooths.filter((b) => b !== boothNumber);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { assignedBooths: this.serializeAssignedBooths(updatedBooths) },
    });

    // Update booth count
    const allCadre = await this.prisma.user.findMany({
      where: { organizationId: tenantId, role: "KARYAKARTA" },
      select: { assignedBooths: true },
    });

    const activeCount = allCadre.filter((k) =>
      this.parseAssignedBooths(k.assignedBooths).includes(boothNumber)
    ).length;

    await this.prisma.pollingBooth.updateMany({
      where: { organizationId: tenantId, boothNumber },
      data: { karyakartasCount: activeCount },
    });

    this.logger.log(`Unassigned Karyakarta ${user.name} from Booth #${boothNumber}`);

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      success: true,
      boothNumber,
      karyakartaId,
      totalKaryakartasNow: activeCount,
    };
  }

  // ===========================================================================
  // 8. BLO (BOOTH LEVEL OFFICER) DIRECTORY OPERATIONS
  // ===========================================================================
  async getBloDirectory(tenantId: string, query?: { search?: string }, user?: AuthenticatedUser) {
    const org = await this.prisma.organization.findUnique({
      where: { id: tenantId },
      select: { constituencyName: true },
    });

    const where: any = {
      organizationId: tenantId,
      boothNumber: (await householdScope(this.prisma, user)).boothNumber,
      bloName: { not: null },
    };

    if (query?.search) {
      where.OR = [
        { bloName: { contains: query.search } },
        { bloPhone: { contains: query.search } },
        { boothNumber: { contains: query.search } },
        { pollingCentre: { contains: query.search } },
      ];
    }

    const booths = await this.prisma.pollingBooth.findMany({
      where,
      orderBy: { boothNumber: "asc" },
    });

    return booths.map((b) => ({
      id: `blo-${b.boothNumber}`,
      boothId: b.id,
      boothNumber: b.boothNumber,
      name: b.bloName ?? "Not Assigned",
      phone: b.bloPhone ?? "N/A",
      pollingStation: b.boothName,
      pollingCentre: b.pollingCentre,
      pollingAddress: b.pollingAddress,
      constituency: org?.constituencyName ?? "Constituency",
      status: BloStatus.ACTIVE,
      lastVerifiedDate: b.updatedAt.toISOString().split("T")[0],
    }));
  }

  async updateBloOfficer(tenantId: string, boothNumber: string, dto: UpdateBloOfficerDto) {
    const booth = await this.prisma.pollingBooth.findUnique({
      where: {
        organizationId_boothNumber: {
          organizationId: tenantId,
          boothNumber,
        },
      },
    });

    if (!booth) {
      throw new NotFoundException(`Booth #${boothNumber} not found in this organization`);
    }

    const updated = await this.prisma.pollingBooth.update({
      where: { id: booth.id },
      data: {
        bloName: dto.bloName ?? booth.bloName,
        bloPhone: dto.bloPhone ?? booth.bloPhone,
      },
    });

    this.logger.log(`Updated BLO officer for Booth #${boothNumber}`);

    return {
      boothNumber: updated.boothNumber,
      bloName: updated.bloName,
      bloPhone: updated.bloPhone,
      status: dto.status ?? BloStatus.ACTIVE,
      updatedAt: updated.updatedAt,
    };
  }
}
