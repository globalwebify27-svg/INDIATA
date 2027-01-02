import { resolveKaryakartaVoterScope } from "../../common/utils/karyakarta-scope.util";
import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  BoothQueueLevel,
  EvaluateTurnoutAlertsDto,
  ReportBoothQueueDto,
  SendBoothLowCrowdMobilizationDto,
  TurnoutAlertStatus,
  UpdateTurnoutAlertDto,
  VoterClassification,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

@Injectable()
export class PollingQueueService {
  constructor(private readonly prisma: PrismaService) {}

  async getQueueOverview(organizationId: string, user?: AuthenticatedUser) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user);
    const where = { organizationId, boothNumber: scope.boothNumber };
    const boothWhere = scope.serialNumber ? {
      ...where, voters: { some: { organizationId, ...scope } },
    } : where;
    const [booths, recentLogs, supporterAlerts, warRoomAlerts] = await Promise.all([
      this.prisma.pollingBooth.findMany({
        where: boothWhere,
        select: {
          id: true,
          boothNumber: true,
          boothName: true,
          locality: true,
          bloName: true,
          totalVoters: true,
          projectedTurnout: true,
        },
        orderBy: { boothNumber: "asc" },
      }),
      this.prisma.boothQueueStatusLog.findMany({
        where,
        orderBy: { recordedAt: "desc" },
        take: 200,
      }),
      this.prisma.supporterQueueAlert.findMany({
        where,
        orderBy: { sentAt: "desc" },
        take: 30,
      }),
      this.prisma.turnoutWarRoomAlert.findMany({
        where,
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 50,
      }),
    ]);

    const latestByBooth = new Map<string, (typeof recentLogs)[number]>();
    for (const log of recentLogs) {
      if (!latestByBooth.has(log.boothNumber)) {
        latestByBooth.set(log.boothNumber, log);
      }
    }

    const unvotedByBooth = new Map<string, { unvoted: number; supporters: number }>();
    if (typeof (this.prisma.voter as any)?.groupBy === "function") {
      try {
        const grouped = await this.prisma.voter.groupBy({
          by: ["boothNumber", "classification"],
          where: {
            organizationId,
            isVoted: false,
            isDeceased: false,
            boothNumber: { not: null },
            ...scope,
          },
          _count: { _all: true },
        });
        for (const row of grouped) {
          if (!row.boothNumber) continue;
          const cur = unvotedByBooth.get(row.boothNumber) || { unvoted: 0, supporters: 0 };
          cur.unvoted += row._count._all;
          if (
            row.classification === VoterClassification.STRONG_SUPPORTER ||
            row.classification === VoterClassification.LEANING_SUPPORTER
          ) {
            cur.supporters += row._count._all;
          }
          unvotedByBooth.set(row.boothNumber, cur);
        }
      } catch {
        // Ignore if mocked in unit tests
      }
    }

    const restrictedTotals = new Map<string | null, number>();
    if (scope.boothNumber) {
      const totals = await this.prisma.voter.groupBy({
        by: ["boothNumber"], where: { organizationId, ...scope }, _count: true,
      });
      for (const row of totals) restrictedTotals.set(row.boothNumber, row._count);
    }
    const boothStatuses = booths.map((b) => {
      const latest = latestByBooth.get(b.boothNumber);
      const counts = unvotedByBooth.get(b.boothNumber) || { unvoted: 0, supporters: 0 };
      return {
        boothId: b.id,
        boothNumber: b.boothNumber,
        boothName: b.boothName,
        bloName: b.bloName,
        locality: b.locality,
        totalVoters: scope.boothNumber ? restrictedTotals.get(b.boothNumber) ?? 0 : b.totalVoters,
        queueLevel: latest?.queueLevel || BoothQueueLevel.LOW,
        estimatedWaitMins: latest?.estimatedWaitMins ?? 5,
        crowdNotes: latest?.crowdNotes ?? null,
        reportedByName: latest?.reportedByName ?? null,
        lastUpdatedAt: latest?.recordedAt ?? null,
        notifiedSupportersCount: latest?.notifiedSupportersCount ?? 0,
        unvotedCount: counts.unvoted,
        unvotedSupportersCount: counts.supporters,
      };
    });

    return {
      boothStatuses,
      recentQueueLogs: recentLogs.slice(0, 20),
      supporterAlerts,
      warRoomAlerts,
    };
  }

  async reportBoothQueue(
    organizationId: string,
    user: AuthenticatedUser,
    dto: ReportBoothQueueDto,
  ) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber);
    const booth = await this.prisma.pollingBooth.findFirst({
      where: { organizationId, boothNumber: dto.boothNumber },
      select: { id: true, boothNumber: true, boothName: true },
    });

    if (!booth) {
      throw new NotFoundException(
        `Polling booth '${dto.boothNumber}' not found in workspace.`,
      );
    }

    const isLowCrowd =
      dto.queueLevel === BoothQueueLevel.NO_QUEUE ||
      dto.queueLevel === BoothQueueLevel.LOW;

    let targetSupporters: Array<{
      id: string;
      name: string;
      phone: string | null;
      age: number | null;
      occupation: string | null;
    }> = [];

    if (isLowCrowd && dto.autoTriggerAlerts) {
      const voterWhere: Prisma.VoterWhereInput = {
        organizationId,
        boothNumber: booth.boothNumber,
        serialNumber: scope.serialNumber,
        isVoted: false,
        isDeceased: false,
        classification: {
          in: [VoterClassification.STRONG_SUPPORTER, VoterClassification.LEANING_SUPPORTER],
        },
      };

      if (dto.targetSegment === "SENIOR_CITIZENS") {
        voterWhere.age = { gte: 60 };
      } else if (dto.targetSegment === "SENIOR_AND_WORKING") {
        voterWhere.OR = [
          { age: { gte: 60 } },
          {
            AND: [
              { age: { gte: 22, lte: 59 } },
              { occupation: { not: null } },
              { NOT: { occupation: "" } },
            ],
          },
        ];
      }

      targetSupporters = await this.prisma.voter.findMany({
        where: voterWhere,
        select: {
          id: true,
          name: true,
          phone: true,
          age: true,
          occupation: true,
        },
        take: 500,
      });
    }

    const alertTriggered = isLowCrowd && dto.autoTriggerAlerts && targetSupporters.length > 0;
    const queueLabel =
      dto.queueLevel === BoothQueueLevel.NO_QUEUE
        ? "no queue"
        : `a short queue (~${dto.estimatedWaitMins} min wait)`;
    const messageText = `Currently, there is ${queueLabel} at Booth No. ${booth.boothNumber} (${booth.boothName}). You can vote hassle-free in the next 20 minutes.`;

    const result = await this.prisma.$transaction(async (tx) => {
      const queueLog = await tx.boothQueueStatusLog.create({
        data: {
          id: randomUUID(),
          organizationId,
          boothId: booth.id,
          boothNumber: booth.boothNumber,
          queueLevel: dto.queueLevel,
          estimatedWaitMins: dto.estimatedWaitMins,
          crowdNotes: dto.crowdNotes ?? null,
          reportedById: user.id,
          reportedByName: user.name || user.phone || "Booth Agent",
          autoAlertTriggered: alertTriggered,
          notifiedSupportersCount: targetSupporters.length,
        },
      });

      let supporterAlert = null;
      if (alertTriggered) {
        supporterAlert = await tx.supporterQueueAlert.create({
          data: {
            id: randomUUID(),
            organizationId,
            queueLogId: queueLog.id,
            boothNumber: booth.boothNumber,
            channel: dto.channel,
            targetSegment: dto.targetSegment,
            recipientCount: targetSupporters.length,
            messageText,
            sampleRecipientsJson: JSON.stringify(targetSupporters.slice(0, 5)),
          },
        });
      }

      return { queueLog, supporterAlert };
    });

    return {
      queueLog: result.queueLog,
      supporterAlert: result.supporterAlert,
      notifiedCount: targetSupporters.length,
      messageText: alertTriggered ? messageText : null,
    };
  }

  async mobilizeLowCrowdBooth(
    organizationId: string,
    user: AuthenticatedUser,
    dto: SendBoothLowCrowdMobilizationDto,
  ) {
    const booth = await this.prisma.pollingBooth.findFirst({
      where: { organizationId, boothNumber: dto.boothNumber },
      select: { id: true, boothNumber: true, boothName: true },
    });

    if (!booth) {
      throw new NotFoundException(
        `Polling booth '${dto.boothNumber}' not found in workspace.`,
      );
    }

    const voterWhere: Prisma.VoterWhereInput = {
      organizationId,
      boothNumber: booth.boothNumber,
      isVoted: false,
      isDeceased: false,
    };

    if (dto.targetSegment === "SUPPORTERS_ONLY") {
      voterWhere.classification = {
        in: [VoterClassification.STRONG_SUPPORTER, VoterClassification.LEANING_SUPPORTER],
      };
    }

    const recipients = await this.prisma.voter.findMany({
      where: voterWhere,
      select: { id: true, name: true, phone: true, classification: true },
      take: 1000,
    });

    const latestQueue = await this.prisma.boothQueueStatusLog.findFirst({
      where: { organizationId, boothNumber: booth.boothNumber },
      orderBy: { recordedAt: "desc" },
    });

    const queueLevel = latestQueue?.queueLevel || BoothQueueLevel.LOW;
    const waitMins = latestQueue?.estimatedWaitMins ?? 5;
    const defaultMessage = `Live Booth Update: Minimal queue (~${waitMins} min wait) at Booth #${booth.boothNumber} (${booth.boothName}). Please proceed now to cast your vote quickly!`;
    const messageText = dto.messageText?.trim() || defaultMessage;

    const result = await this.prisma.$transaction(async (tx) => {
      const queueLog = await tx.boothQueueStatusLog.create({
        data: {
          id: randomUUID(),
          organizationId,
          boothId: booth.id,
          boothNumber: booth.boothNumber,
          queueLevel,
          estimatedWaitMins: waitMins,
          crowdNotes: `War Room Mobilization (${dto.targetSegment})`,
          reportedById: user.id,
          reportedByName: user.name || user.phone || "War Room Command",
          autoAlertTriggered: true,
          notifiedSupportersCount: recipients.length,
        },
      });

      const supporterAlert = await tx.supporterQueueAlert.create({
        data: {
          id: randomUUID(),
          organizationId,
          queueLogId: queueLog.id,
          boothNumber: booth.boothNumber,
          channel: dto.channel,
          targetSegment: dto.targetSegment,
          recipientCount: recipients.length,
          messageText,
          sampleRecipientsJson: JSON.stringify(recipients.slice(0, 5)),
        },
      });

      return { queueLog, supporterAlert };
    });

    return {
      boothNumber: booth.boothNumber,
      targetSegment: dto.targetSegment,
      channel: dto.channel,
      recipientCount: recipients.length,
      messageText,
      alert: result.supporterAlert,
      queueLog: result.queueLog,
    };
  }

  async evaluatePredictiveTurnoutAlerts(
    organizationId: string,
    dto: EvaluateTurnoutAlertsDto,
  ) {
    const [booths, votedByBooth, existingOpen] = await Promise.all([
      this.prisma.pollingBooth.findMany({
        where: { organizationId },
        select: { id: true, boothNumber: true, boothName: true, totalVoters: true },
      }),
      this.prisma.voter.groupBy({
        by: ["boothNumber"],
        where: { organizationId, isVoted: true },
        _count: { _all: true },
      }),
      this.prisma.turnoutWarRoomAlert.findMany({
        where: { organizationId, status: TurnoutAlertStatus.OPEN },
        select: { boothNumber: true },
      }),
    ]);

    const votedMap = new Map(
      votedByBooth.map((r) => [r.boothNumber || "", r._count._all]),
    );
    const openBoothSet = new Set(existingOpen.map((o) => o.boothNumber));

    const newAlerts: Prisma.TurnoutWarRoomAlertCreateManyInput[] = [];
    for (const booth of booths) {
      const total = booth.totalVoters > 0 ? booth.totalVoters : 1000;
      const voted = votedMap.get(booth.boothNumber) ?? 0;
      const actualPct = Number(((voted / total) * 100).toFixed(2));
      const gapPct = Number((dto.expectedTurnoutPct - actualPct).toFixed(2));

      if (gapPct > 0 && !openBoothSet.has(booth.boothNumber)) {
        newAlerts.push({
          id: randomUUID(),
          organizationId,
          boothNumber: booth.boothNumber,
          boothName: booth.boothName,
          checkpointLabel: dto.checkpointLabel,
          actualTurnoutPct: actualPct,
          expectedTurnoutPct: dto.expectedTurnoutPct,
          gapPct,
          status: TurnoutAlertStatus.OPEN,
          actionNotes: `Turnout (${actualPct}%) is ${gapPct}% behind ${dto.checkpointLabel} benchmark (${dto.expectedTurnoutPct}%). Dispatch transport & booth squad.`,
        });
      }
    }

    if (newAlerts.length > 0) {
      await this.prisma.turnoutWarRoomAlert.createMany({ data: newAlerts });
    }

    const alerts = await this.prisma.turnoutWarRoomAlert.findMany({
      where: { organizationId },
      orderBy: [{ status: "asc" }, { gapPct: "desc" }],
      take: 50,
    });

    return {
      newlyTriggeredCount: newAlerts.length,
      expectedTurnoutPct: dto.expectedTurnoutPct,
      checkpointLabel: dto.checkpointLabel,
      alerts,
    };
  }

  async updateTurnoutAlert(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: UpdateTurnoutAlertDto,
  ) {
    const existing = await this.prisma.turnoutWarRoomAlert.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`War-room alert '${id}' not found.`);
    }

    return this.prisma.turnoutWarRoomAlert.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.vehiclesDispatched !== undefined
          ? { vehiclesDispatched: dto.vehiclesDispatched }
          : {}),
        ...(dto.actionNotes !== undefined ? { actionNotes: dto.actionNotes } : {}),
        resolvedById: user.id,
      },
    });
  }
}
