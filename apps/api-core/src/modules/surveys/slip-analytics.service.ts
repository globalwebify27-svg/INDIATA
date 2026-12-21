import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  FilteredBulkSlipDispatchDto,
  SlipAnalyticsQueryDto,
  SlipChannel,
  SlipStatus,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";
import { assertKaryakartaExtraPermission } from "../../common/utils/karyakarta-scope.util";

@Injectable()
export class SlipAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private buildVoterFilterWhere(
    tenantId: string,
    filters: {
      boothNumber?: string;
      classification?: VoterClassification;
      demographicSegment?: string;
      caste?: string;
    },
  ): Prisma.VoterWhereInput {
    const where: Prisma.VoterWhereInput = {
      organizationId: tenantId,
      ...(filters.boothNumber ? { boothNumber: filters.boothNumber } : {}),
      ...(filters.classification ? { classification: filters.classification } : {}),
      ...(filters.caste ? { caste: filters.caste } : {}),
    };

    if (filters.demographicSegment === "SENIOR_CITIZENS") {
      where.age = { gte: 60 };
    } else if (filters.demographicSegment === "FIRST_TIME_YOUTH") {
      where.age = { gte: 18, lte: 25 };
    } else if (filters.demographicSegment === "SUPPORTERS") {
      where.classification = {
        in: [VoterClassification.STRONG_SUPPORTER, VoterClassification.LEANING_SUPPORTER],
      };
    }

    return where;
  }

  async getAnalyticsDashboard(
    tenantId: string,
    user: AuthenticatedUser,
    query: SlipAnalyticsQueryDto,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "SLIP_ANALYTICS",
      "Slip Distribution Analytics access has not been granted to your Karyakarta account.",
    );
    let scopedBooths: string[] | null = null;
    if (user.role === UserRole.KARYAKARTA) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { assignedBooths: true },
      });
      scopedBooths = (dbUser?.assignedBooths || "")
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean);
    }

    const voterWhere = this.buildVoterFilterWhere(tenantId, query);
    if (scopedBooths && scopedBooths.length > 0 && !query.boothNumber) {
      voterWhere.boothNumber = { in: scopedBooths };
    }

    const slipWhere: Prisma.VoterSlipDispatchWhereInput = {
      organizationId: tenantId,
      ...(query.boothNumber
        ? { OR: [{ boothNumber: query.boothNumber }, { voter: { boothNumber: query.boothNumber } }] }
        : {}),
      ...(scopedBooths && scopedBooths.length > 0 && !query.boothNumber
        ? { voter: { boothNumber: { in: scopedBooths } } }
        : {}),
      ...(query.classification || query.demographicSegment !== "ALL" || query.caste
        ? { voter: voterWhere }
        : {}),
    };

    const [
      totalTargetVoters,
      totalSlipsDispatched,
      byChannel,
      byStatus,
      byBoothDispatches,
      byKaryakartaDispatches,
      booths,
      karyakartas,
      voterBoothCounts,
      supportersTotal,
      supportersDispatched,
      seniorsTotal,
      seniorsDispatched,
      youthTotal,
      youthDispatched,
    ] = await Promise.all([
      this.prisma.voter.count({ where: voterWhere }),
      this.prisma.voterSlipDispatch.count({ where: slipWhere }),
      this.prisma.voterSlipDispatch.groupBy({
        by: ["channel"],
        where: slipWhere,
        _count: { _all: true },
      }),
      this.prisma.voterSlipDispatch.groupBy({
        by: ["status"],
        where: slipWhere,
        _count: { _all: true },
      }),
      this.prisma.voterSlipDispatch.groupBy({
        by: ["boothNumber", "status"],
        where: slipWhere,
        _count: { _all: true },
      }),
      this.prisma.voterSlipDispatch.groupBy({
        by: ["dispatchedById", "status"],
        where: slipWhere,
        _count: { _all: true },
      }),
      this.prisma.pollingBooth.findMany({
        where: {
          organizationId: tenantId,
          ...(query.boothNumber ? { boothNumber: query.boothNumber } : {}),
        },
        select: { boothNumber: true, boothName: true, totalVoters: true },
        orderBy: { boothNumber: "asc" },
      }),
      this.prisma.user.findMany({
        where: { organizationId: tenantId, role: UserRole.KARYAKARTA },
        select: { id: true, name: true, phone: true, assignedBooths: true },
      }),
      this.prisma.voter.groupBy({
        by: ["boothNumber"],
        where: voterWhere,
        _count: { _all: true },
      }),
      this.prisma.voter.count({
        where: {
          ...voterWhere,
          classification: {
            in: [VoterClassification.STRONG_SUPPORTER, VoterClassification.LEANING_SUPPORTER],
          },
        },
      }),
      this.prisma.voterSlipDispatch.count({
        where: {
          organizationId: tenantId,
          voter: {
            ...voterWhere,
            classification: {
              in: [VoterClassification.STRONG_SUPPORTER, VoterClassification.LEANING_SUPPORTER],
            },
          },
        },
      }),
      this.prisma.voter.count({
        where: { ...voterWhere, age: { gte: 60 } },
      }),
      this.prisma.voterSlipDispatch.count({
        where: {
          organizationId: tenantId,
          voter: { ...voterWhere, age: { gte: 60 } },
        },
      }),
      this.prisma.voter.count({
        where: { ...voterWhere, age: { gte: 18, lte: 25 } },
      }),
      this.prisma.voterSlipDispatch.count({
        where: {
          organizationId: tenantId,
          voter: { ...voterWhere, age: { gte: 18, lte: 25 } },
        },
      }),
    ]);

    const channelBreakdown: Record<string, number> = {
      [SlipChannel.WHATSAPP_DIGITAL]: 0,
      [SlipChannel.SMS_DIGITAL]: 0,
      [SlipChannel.THERMAL_58MM]: 0,
      [SlipChannel.PHYSICAL_DELIVERY]: 0,
    };
    for (const row of byChannel) {
      channelBreakdown[row.channel] = row._count._all;
    }

    const statusBreakdown: Record<string, number> = {
      [SlipStatus.GENERATED]: 0,
      [SlipStatus.PRINTED]: 0,
      [SlipStatus.DELIVERED]: 0,
      [SlipStatus.FAILED]: 0,
    };
    for (const row of byStatus) {
      statusBreakdown[row.status] = row._count._all;
    }

    const deliveredCount = statusBreakdown[SlipStatus.DELIVERED] ?? 0;
    const printedCount = statusBreakdown[SlipStatus.PRINTED] ?? 0;
    const generatedCount = statusBreakdown[SlipStatus.GENERATED] ?? 0;
    const pendingVoters = Math.max(0, totalTargetVoters - totalSlipsDispatched);
    const completionPct =
      totalTargetVoters > 0
        ? Number(Math.min(100, (totalSlipsDispatched / totalTargetVoters) * 100).toFixed(1))
        : 0;

    // Booth-wise analytics
    const voterCountByBooth = new Map(
      voterBoothCounts.map((b) => [b.boothNumber || "Unassigned", b._count._all]),
    );
    const boothDispatchAgg = new Map<
      string,
      { dispatched: number; delivered: number; printed: number }
    >();
    for (const row of byBoothDispatches) {
      const key = row.boothNumber || "Unassigned";
      const cur = boothDispatchAgg.get(key) || { dispatched: 0, delivered: 0, printed: 0 };
      cur.dispatched += row._count._all;
      if (row.status === SlipStatus.DELIVERED) cur.delivered += row._count._all;
      if (row.status === SlipStatus.PRINTED) cur.printed += row._count._all;
      boothDispatchAgg.set(key, cur);
    }

    const allBoothKeys = Array.from(
      new Set([
        ...booths.map((b) => b.boothNumber),
        ...Array.from(voterCountByBooth.keys()),
        ...Array.from(boothDispatchAgg.keys()),
      ]),
    );

    const boothInfoMap = new Map(booths.map((b) => [b.boothNumber, b]));
    const boothProgress = allBoothKeys
      .filter((k) => k !== "Unassigned" || (boothDispatchAgg.get(k)?.dispatched ?? 0) > 0)
      .map((boothNo) => {
        const info = boothInfoMap.get(boothNo);
        const votersInBooth = voterCountByBooth.get(boothNo) || info?.totalVoters || 0;
        const agg = boothDispatchAgg.get(boothNo) || {
          dispatched: 0,
          delivered: 0,
          printed: 0,
        };
        const pct =
          votersInBooth > 0
            ? Number(Math.min(100, (agg.dispatched / votersInBooth) * 100).toFixed(1))
            : 0;
        return {
          boothNumber: boothNo,
          boothName: info?.boothName || `Booth #${boothNo}`,
          totalVoters: votersInBooth,
          dispatchedCount: agg.dispatched,
          deliveredCount: agg.delivered,
          printedCount: agg.printed,
          pendingCount: Math.max(0, votersInBooth - agg.dispatched),
          completionPct: pct,
        };
      });

    // Karyakarta accountability leaderboard
    const karyakartaDispatchAgg = new Map<
      string,
      { dispatched: number; delivered: number; generatedUndelivered: number }
    >();
    for (const row of byKaryakartaDispatches) {
      const kId = row.dispatchedById || "unassigned";
      const cur = karyakartaDispatchAgg.get(kId) || {
        dispatched: 0,
        delivered: 0,
        generatedUndelivered: 0,
      };
      cur.dispatched += row._count._all;
      if (row.status === SlipStatus.DELIVERED) cur.delivered += row._count._all;
      if (row.status === SlipStatus.GENERATED || row.status === SlipStatus.PRINTED) {
        cur.generatedUndelivered += row._count._all;
      }
      karyakartaDispatchAgg.set(kId, cur);
    }

    const karyakartaAccountability = karyakartas
      .map((k) => {
        const assignedBooths = parseAssignedBooths(k.assignedBooths);
        const targetVoters = assignedBooths.reduce(
          (sum, bNo) => sum + (voterCountByBooth.get(bNo) || boothInfoMap.get(bNo)?.totalVoters || 0),
          0,
        );
        const agg = karyakartaDispatchAgg.get(k.id) || {
          dispatched: 0,
          delivered: 0,
          generatedUndelivered: 0,
        };
        const denom = targetVoters > 0 ? targetVoters : agg.dispatched || 1;
        return {
          karyakartaId: k.id,
          name: k.name,
          phone: k.phone,
          assignedBooths,
          targetVoters,
          dispatchedCount: agg.dispatched,
          deliveredCount: agg.delivered,
          undistributedCount: agg.generatedUndelivered,
          completionPct: Number(Math.min(100, (agg.dispatched / denom) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.dispatchedCount - a.dispatchedCount);

    return {
      overview: {
        totalTargetVoters,
        totalSlipsDispatched,
        deliveredCount,
        printedCount,
        generatedCount,
        pendingVoters,
        completionPct,
      },
      channelBreakdown,
      statusBreakdown,
      segments: {
        supporters: {
          total: supportersTotal,
          dispatched: supportersDispatched,
          pct:
            supportersTotal > 0
              ? Number(Math.min(100, (supportersDispatched / supportersTotal) * 100).toFixed(1))
              : 0,
        },
        seniorCitizens: {
          total: seniorsTotal,
          dispatched: seniorsDispatched,
          pct:
            seniorsTotal > 0
              ? Number(Math.min(100, (seniorsDispatched / seniorsTotal) * 100).toFixed(1))
              : 0,
        },
        firstTimeYouth: {
          total: youthTotal,
          dispatched: youthDispatched,
          pct:
            youthTotal > 0
              ? Number(Math.min(100, (youthDispatched / youthTotal) * 100).toFixed(1))
              : 0,
        },
      },
      boothProgress,
      karyakartaAccountability,
    };
  }

  async dispatchFilteredSlips(
    tenantId: string,
    actorId: string,
    dto: FilteredBulkSlipDispatchDto,
  ) {
    const voterWhere = this.buildVoterFilterWhere(tenantId, dto);

    // Exclude voters who already have a slip dispatched via this channel
    const targetVoters = await this.prisma.voter.findMany({
      where: {
        ...voterWhere,
        slipDispatches: {
          none: {
            organizationId: tenantId,
            channel: dto.channel,
          },
        },
      },
      select: {
        id: true,
        boothNumber: true,
        name: true,
        phone: true,
      },
      take: dto.limit,
    });

    if (targetVoters.length === 0) {
      return {
        batchTag: null,
        channel: dto.channel,
        status: null,
        dispatchedCount: 0,
        alreadyDispatched: true,
        sampleRecipients: [],
        message:
          "All matching voters already have a slip dispatched on this channel, or no voters match the selected filters.",
      };
    }

    const batchTag =
      dto.batchTag?.trim() ||
      `SLP-${dto.channel.slice(0, 3)}-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;

    const initialStatus =
      dto.channel === SlipChannel.THERMAL_58MM
        ? SlipStatus.PRINTED
        : dto.channel === SlipChannel.WHATSAPP_DIGITAL || dto.channel === SlipChannel.SMS_DIGITAL
        ? SlipStatus.DELIVERED
        : SlipStatus.GENERATED;

    await this.prisma.voterSlipDispatch.createMany({
      data: targetVoters.map((v) => ({
        id: randomUUID(),
        organizationId: tenantId,
        voterId: v.id,
        boothNumber: v.boothNumber,
        batchTag,
        channel: dto.channel,
        status: initialStatus,
        dispatchedById: actorId,
      })),
    });

    return {
      batchTag,
      channel: dto.channel,
      status: initialStatus,
      dispatchedCount: targetVoters.length,
      alreadyDispatched: false,
      sampleRecipients: targetVoters.slice(0, 5),
      message: `${targetVoters.length} voter slips queued via ${dto.channel}.`,
    };
  }
}

function parseAssignedBooths(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.booths)) {
      return parsed.booths.map(String).filter(Boolean);
    }
  } catch {}
  return trimmed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
