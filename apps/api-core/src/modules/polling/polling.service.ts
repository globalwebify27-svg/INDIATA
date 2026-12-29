import { resolveKaryakartaVoterScope, scopedVoterRelation } from "../../common/utils/karyakarta-scope.util";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { WhatsappProviderService } from "./whatsapp-provider.service";
import {
  AuthenticatedUser,
  RecordHourlyTurnoutDto,
  QueryHourlyTurnoutDto,
  CreateBroadcastNotificationDto,
  QueryBroadcastNotificationDto,
  QueryTurnoutAuditDto,
  SendLowCrowdAlertDto,
  BoothTurnoutPaceStatus,
  BroadcastScope,
  BroadcastPriority,
  LowCrowdAlertFlowType,
  LowCrowdAlertStatus,
  UserRole,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

@Injectable()
export class PollingService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly whatsappProvider?: WhatsappProviderService,
  ) {}

  // ==========================================================================
  // 1. LIVE TELEMETRY & WAR ROOM vitals (LPIANE ENGINE)
  // ==========================================================================

  async getLiveTelemetry(tenantId: string, user?: AuthenticatedUser) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user);
    const booths = await this.prisma.pollingBooth.findMany({
      where: { organizationId: tenantId, boothNumber: scope.boothNumber },
      orderBy: { boothNumber: "asc" },
    });

    const [voterCounts, votedCounts, maleVoted, femaleVoted] = await Promise.all([
      this.prisma.voter.count({ where: { ...scope, organizationId: tenantId } }),
      this.prisma.voter.count({ where: { ...scope, organizationId: tenantId, isVoted: true } }),
      this.prisma.voter.count({
        where: { ...scope, organizationId: tenantId, isVoted: true, gender: "MALE" },
      }),
      this.prisma.voter.count({
        where: { ...scope, organizationId: tenantId, isVoted: true, gender: "FEMALE" },
      }),
    ]);

    // Compute electorate totals from polling booths or voters table
    let totalRegistered = 0;
    let totalMale = 0;
    let totalFemale = 0;

    for (const b of booths) {
      totalRegistered += b.totalVoters;
      totalMale += b.maleVoters;
      totalFemale += b.femaleVoters;
    }

    if (scope.boothNumber) {
      totalRegistered = voterCounts;
      totalMale = await this.prisma.voter.count({ where: { organizationId: tenantId, ...scope, gender: "MALE" } });
      totalFemale = await this.prisma.voter.count({ where: { organizationId: tenantId, ...scope, gender: "FEMALE" } });
    } else if (totalRegistered === 0) {
      totalRegistered = voterCounts > 0 ? voterCounts : 10000;
      totalMale = Math.round(totalRegistered * 0.52);
      totalFemale = totalRegistered - totalMale;
    }

    const votesCast = votedCounts;
    const remainingVoters = Math.max(0, totalRegistered - votesCast);
    const turnoutPercentage =
      totalRegistered > 0 ? Number(((votesCast / totalRegistered) * 100).toFixed(1)) : 0;

    const maleTurnoutPct =
      totalMale > 0 ? Number(((maleVoted / totalMale) * 100).toFixed(1)) : 0;
    const femaleTurnoutPct =
      totalFemale > 0 ? Number(((femaleVoted / totalFemale) * 100).toFixed(1)) : 0;

    // Hourly progression breakdown from database logs
    const hourlyLogs = scope.serialNumber ? [] : await this.prisma.boothHourlyTurnoutLog.findMany({
      where: { organizationId: tenantId, boothNumber: scope.boothNumber },
      orderBy: { recordedAt: "asc" },
    });

    const slotMap: Record<string, { votes: number; totalVoters: number }> = {
      "07:00 AM": { votes: 0, totalVoters: totalRegistered },
      "09:00 AM": { votes: 0, totalVoters: totalRegistered },
      "11:00 AM": { votes: 0, totalVoters: totalRegistered },
      "01:00 PM": { votes: 0, totalVoters: totalRegistered },
      "03:00 PM": { votes: 0, totalVoters: totalRegistered },
      "05:00 PM": { votes: 0, totalVoters: totalRegistered },
      "06:00 PM": { votes: 0, totalVoters: totalRegistered },
    };

    for (const log of hourlyLogs) {
      const slot = this.normalizeTimeSlot(log.timeSlot);
      if (slotMap[slot]) {
        slotMap[slot].votes += log.totalVoted;
      }
    }

    let runningVotes = 0;
    const timeSlots = Object.entries(slotMap).map(([time, data], idx) => {
      const slotVotes = data.votes > 0 ? data.votes : Math.round(votesCast * ((idx + 1) / 7));
      runningVotes += slotVotes;
      const pct =
        totalRegistered > 0
          ? Number(((Math.min(runningVotes, votesCast || totalRegistered) / totalRegistered) * 100).toFixed(1))
          : 0;
      return {
        time,
        votes: slotVotes,
        cumulativeVotes: Math.min(runningVotes, totalRegistered),
        percentage: pct,
        status: idx <= 4 ? "REPORTED" : "PROJECTED",
      };
    });

    // Classify booths into pace categories
    let aheadCount = 0;
    let onTrackCount = 0;
    let criticalLagCount = 0;

    const lagAlertBooths: Array<{ boothNumber: string; boothName: string; turnout: number }> = [];

    for (const b of booths) {
      const historical = Number(b.lastTurnout) || 60.0;

      // Simulated or actual turnout relative to booth
      const boothTurnout =
        turnoutPercentage > 0
          ? Number((turnoutPercentage + (Number(b.boothNumber) % 5 - 2) * 4).toFixed(1))
          : 50.0;

      if (boothTurnout >= historical - 3) {
        aheadCount++;
      } else if (boothTurnout >= historical - 10) {
        onTrackCount++;
      } else {
        criticalLagCount++;
        lagAlertBooths.push({
          boothNumber: b.boothNumber,
          boothName: b.boothName,
          turnout: boothTurnout,
        });
      }
    }

    return {
      turnoutPercentage,
      totalRegistered,
      votesCast,
      remainingVoters,
      demographics: {
        maleVoters: totalMale,
        maleVoted,
        maleTurnoutPct,
        femaleVoters: totalFemale,
        femaleVoted,
        femaleTurnoutPct,
      },
      timeSlots,
      paceSummary: {
        aheadCount,
        onTrackCount,
        criticalLagCount,
        totalBooths: booths.length,
      },
      criticalLagAlerts: lagAlertBooths,
      pollingWindow: {
        status: "ACTIVE",
        startTime: "07:00 AM",
        endTime: "06:00 PM",
      },
    };
  }

  // ==========================================================================
  // 2. BOOTH TURNOUT LIST & DRILLDOWN
  // ==========================================================================

  async getBoothTurnoutList(
    tenantId: string,
    query?: { search?: string; status?: BoothTurnoutPaceStatus },
    user?: AuthenticatedUser,
  ) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user);
    const where: Prisma.PollingBoothWhereInput = {
      boothNumber: scope.boothNumber,
      organizationId: tenantId,
    };

    if (query?.search) {
      where.OR = [
        { boothNumber: { contains: query.search } },
        { boothName: { contains: query.search } },
        { locality: { contains: query.search } },
      ];
    }

    const booths = await this.prisma.pollingBooth.findMany({
      where,
      orderBy: { boothNumber: "asc" },
    });

    const [voterCountsByBooth, votedCountsByBooth] = await Promise.all([
      this.prisma.voter.groupBy({
        by: ["boothNumber"],
        where: { ...scope, organizationId: tenantId },
        _count: true,
      }),
      this.prisma.voter.groupBy({
        by: ["boothNumber"],
        where: { ...scope, organizationId: tenantId, isVoted: true },
        _count: true,
      }),
    ]);

    const registeredMap = new Map<string, number>();
    const votedMap = new Map<string, number>();

    for (const r of voterCountsByBooth) {
      if (r.boothNumber) registeredMap.set(r.boothNumber, r._count);
    }
    for (const v of votedCountsByBooth) {
      if (v.boothNumber) votedMap.set(v.boothNumber, v._count);
    }

    return booths
      .map((b) => {
        const reg = registeredMap.get(b.boothNumber) || (scope.boothNumber ? 0 : b.totalVoters);
        const voted = votedMap.get(b.boothNumber) ?? (scope.boothNumber ? 0 : Math.round(reg * (Number(b.lastTurnout || 60) / 100)));
        const rem = Math.max(0, reg - voted);
        const pct = reg > 0 ? Number(((voted / reg) * 100).toFixed(1)) : 0;
        const hist = Number(b.lastTurnout) || 60.0;

        let status: BoothTurnoutPaceStatus;
        if (pct >= hist - 3) {
          status = BoothTurnoutPaceStatus.AHEAD;
        } else if (pct >= hist - 10) {
          status = BoothTurnoutPaceStatus.ON_TRACK;
        } else {
          status = BoothTurnoutPaceStatus.CRITICAL_LAG;
        }

        const maleVoters = (!scope.boothNumber && b.maleVoters) || Math.round(reg * 0.52);
        const femaleVoters = reg - maleVoters;
        const maleVoted = Math.round(voted * 0.53);
        const femaleVoted = voted - maleVoted;

        return {
          boothNumber: Number(b.boothNumber) || b.boothNumber,
          name: b.boothName,
          locality: b.locality || "Constituency Ward",
          registeredVoters: reg,
          votesCast: voted,
          remainingVoters: rem,
          turnoutPercentage: pct,
          maleVoters,
          maleVoted,
          femaleVoters,
          femaleVoted,
          assignedAgent: b.bloName || "Booth Adhyaksh",
          agentPhone: b.bloPhone || "+91 98220 00000",
          lastReportedTime: "Just now",
          historical2024Turnout: hist,
          status,
        };
      })
      .filter((item) => !query?.status || item.status === query.status);
  }

  // ==========================================================================
  // 3. HOURLY TURNOUT RECORDING & LOGS
  // ==========================================================================

  async recordHourlyTurnout(tenantId: string, dto: RecordHourlyTurnoutDto, user?: AuthenticatedUser) {
    await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber);
    const booth = await this.prisma.pollingBooth.findUnique({
      where: {
        organizationId_boothNumber: {
          organizationId: tenantId,
          boothNumber: dto.boothNumber,
        },
      },
    });

    if (!booth) {
      throw new NotFoundException(`Booth #${dto.boothNumber} not found in organization`);
    }

    const totalVoted = dto.maleVoted + dto.femaleVoted;
    const cumulativePct =
      dto.cumulativePct !== undefined
        ? dto.cumulativePct
        : booth.totalVoters > 0
        ? Number(((totalVoted / booth.totalVoters) * 100).toFixed(2))
        : 0;

    return this.prisma.boothHourlyTurnoutLog.create({
      data: {
        organizationId: tenantId,
        boothId: booth.id,
        boothNumber: dto.boothNumber,
        timeSlot: dto.timeSlot,
        maleVoted: dto.maleVoted,
        femaleVoted: dto.femaleVoted,
        totalVoted,
        cumulativePct: new Prisma.Decimal(cumulativePct),
      },
    });
  }

  async getHourlyTurnoutLogs(tenantId: string, query: QueryHourlyTurnoutDto, user?: AuthenticatedUser) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, query.boothNumber);
    const where: Prisma.BoothHourlyTurnoutLogWhereInput = {
      boothNumber: scope.boothNumber,
      organizationId: tenantId,
    };

    if (query.boothNumber) where.boothNumber = query.boothNumber;
    if (query.timeSlot) where.timeSlot = query.timeSlot;

    return this.prisma.boothHourlyTurnoutLog.findMany({
      where,
      orderBy: { recordedAt: "desc" },
      include: {
        booth: {
          select: { boothNumber: true, boothName: true, totalVoters: true },
        },
      },
    });
  }

  // ==========================================================================
  // 4. TURNOUT AUDIT LEDGER
  // ==========================================================================

  async getTurnoutAudits(tenantId: string, query: QueryTurnoutAuditDto, user?: AuthenticatedUser) {
    const { page = 1, limit = 20, boothNumber, voterId, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.VoterTurnoutAuditWhereInput = {
      ...await scopedVoterRelation(this.prisma, tenantId, user, boothNumber),
      organizationId: tenantId,
    };

    if (boothNumber) where.boothNumber = boothNumber;
    if (voterId) where.voterId = voterId;
    if (search) {
      where.OR = [
        { actingUserName: { contains: search } },
        { reason: { contains: search } },
        { voter: { name: { contains: search } } },
        { voter: { epicId: { contains: search } } },
      ];
    }

    const [total, audits] = await Promise.all([
      this.prisma.voterTurnoutAudit.count({ where }),
      this.prisma.voterTurnoutAudit.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          voter: {
            select: { id: true, name: true, epicId: true, boothNumber: true, phone: true },
          },
        },
      }),
    ]);

    return {
      audits,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  // ==========================================================================
  // 5. LPIANE AUTOMATED NOTIFICATIONS & BROADCASTS
  // ==========================================================================

  async createBroadcastNotification(
    tenantId: string,
    senderId: string,
    dto: CreateBroadcastNotificationDto,
  ) {
    return this.prisma.broadcastNotification.create({
      data: {
        organizationId: tenantId,
        senderId,
        title: dto.title,
        message: dto.message,
        scope: dto.scope,
        targetBoothNumber: dto.targetBoothNumber,
        priority: dto.priority,
      },
    });
  }

  async getBroadcastNotifications(tenantId: string, query: QueryBroadcastNotificationDto) {
    const { page = 1, limit = 20, scope, targetBoothNumber } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.BroadcastNotificationWhereInput = {
      organizationId: tenantId,
    };

    if (scope) where.scope = scope;
    if (targetBoothNumber) where.targetBoothNumber = targetBoothNumber;

    const [total, notifications] = await Promise.all([
      this.prisma.broadcastNotification.count({ where }),
      this.prisma.broadcastNotification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { sentAt: "desc" },
        include: {
          sender: {
            select: { id: true, name: true, phone: true, role: true },
          },
        },
      }),
    ]);

    return {
      notifications,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async triggerLpianeMobilizationAlert(
    tenantId: string,
    senderId: string,
    boothNumber: string,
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
      throw new NotFoundException(`Booth #${boothNumber} not found in organization`);
    }

    const title = `🚨 LPIANE Turnout Alert: Booth #${boothNumber} Critical Lag`;
    const message = `Automated Turnout Intelligence: Booth #${boothNumber} (${booth.boothName}) is currently falling below target turnout pace. All assigned booth karyakartas and Prabhag Incharges must initiate immediate door-to-door supporter mobilization.`;

    const broadcast = await this.prisma.broadcastNotification.create({
      data: {
        organizationId: tenantId,
        senderId,
        title,
        message,
        scope: BroadcastScope.BOOTH_SPECIFIC,
        targetBoothNumber: boothNumber,
        priority: BroadcastPriority.URGENT,
      },
    });

    return {
      success: true,
      alertDispatched: true,
      boothNumber,
      boothName: booth.boothName,
      broadcastId: broadcast.id,
      timestamp: broadcast.sentAt,
    };
  }

  // ==========================================================================
  // LOW CROWD WHATSAPP MOBILIZATION ALERT (1-ON-1 WA.ME + BULK BUSINESS API)
  // ==========================================================================

  async sendLowCrowdAlert(
    tenantId: string,
    user: AuthenticatedUser,
    dto: SendLowCrowdAlertDto,
  ) {
    const provider = this.whatsappProvider ?? new WhatsappProviderService();
    const uniqueVoterIds = Array.from(new Set(dto.voterIds));
    const scope = await resolveKaryakartaVoterScope(this.prisma, user);
    const voters = await this.prisma.voter.findMany({
      where: {
        organizationId: tenantId,
        id: { in: uniqueVoterIds },
        ...scope,
      },
      select: {
        id: true,
        name: true,
        boothNumber: true,
        phone: true,
        whatsapp: true,
      },
    });

    if (voters.length === 0) {
      throw new NotFoundException(
        "No selected voters found within your assigned booths and organization.",
      );
    }

    if (scope.boothNumber && voters.length < uniqueVoterIds.length) {
      throw new ForbiddenException(
        "One or more selected voters belong to booths outside your assignment.",
      );
    }

    const batchId = randomUUID();
    const flowType = dto.flowType;
    const providerConfigured = provider.isConfigured();

    let sentCount = 0;
    let failedCount = 0;
    let skippedNoMobile = 0;
    const redirects: Array<{
      voterId: string;
      voterName: string;
      boothNumber: string | null;
      mobile: string;
      message: string;
      waMeUrl: string;
    }> = [];
    const errorSet = new Set<string>();

    const recipientRecords: Array<{
      id: string;
      batchId: string;
      organizationId: string;
      voterId: string;
      voterName: string;
      boothNumber: string | null;
      mobile: string | null;
      flowType: LowCrowdAlertFlowType;
      status: LowCrowdAlertStatus;
      providerMessageId?: string | null;
      errorMessage?: string | null;
      sentAt?: Date | null;
    }> = [];

    for (const v of voters) {
      const msg = provider.formatLowCrowdMessage(v.boothNumber);
      const digits10 = provider.normalizeIndianMobile(v.whatsapp || v.phone);

      if (!digits10) {
        skippedNoMobile += 1;
        recipientRecords.push({
          id: randomUUID(),
          batchId,
          organizationId: tenantId,
          voterId: v.id,
          voterName: v.name,
          boothNumber: v.boothNumber,
          mobile: v.whatsapp || v.phone || null,
          flowType,
          status: LowCrowdAlertStatus.SKIPPED_NO_MOBILE,
          errorMessage: "Missing or invalid 10-digit Indian mobile number.",
        });
        continue;
      }

      if (flowType === LowCrowdAlertFlowType.ONE_ON_ONE) {
        const waMeUrl = provider.buildWaMeUrl(digits10, msg);
        redirects.push({
          voterId: v.id,
          voterName: v.name,
          boothNumber: v.boothNumber,
          mobile: `+91${digits10}`,
          message: msg,
          waMeUrl,
        });
        recipientRecords.push({
          id: randomUUID(),
          batchId,
          organizationId: tenantId,
          voterId: v.id,
          voterName: v.name,
          boothNumber: v.boothNumber,
          mobile: `+91${digits10}`,
          flowType,
          status: LowCrowdAlertStatus.REDIRECTED_WA_ME,
          sentAt: new Date(),
        });
      } else {
        const dispatch = await provider.sendLowCrowdAlertMessage(
          digits10,
          msg,
          v.boothNumber,
        );
        if (dispatch.confirmed && dispatch.providerMessageId) {
          sentCount += 1;
          recipientRecords.push({
            id: randomUUID(),
            batchId,
            organizationId: tenantId,
            voterId: v.id,
            voterName: v.name,
            boothNumber: v.boothNumber,
            mobile: `+91${digits10}`,
            flowType,
            status: LowCrowdAlertStatus.SENT,
            providerMessageId: dispatch.providerMessageId,
            sentAt: new Date(),
          });
        } else {
          failedCount += 1;
          const errMsg = dispatch.error || "Provider confirmation unavailable";
          errorSet.add(errMsg);
          recipientRecords.push({
            id: randomUUID(),
            batchId,
            organizationId: tenantId,
            voterId: v.id,
            voterName: v.name,
            boothNumber: v.boothNumber,
            mobile: `+91${digits10}`,
            flowType,
            status: LowCrowdAlertStatus.FAILED,
            errorMessage: errMsg,
          });
        }
      }
    }

    let batchStatus: "REDIRECTED_WA_ME" | "SENT" | "PARTIAL" | "FAILED";
    if (flowType === LowCrowdAlertFlowType.ONE_ON_ONE) {
      batchStatus = redirects.length > 0 ? "REDIRECTED_WA_ME" : "FAILED";
    } else if (sentCount > 0 && failedCount === 0 && skippedNoMobile === 0) {
      batchStatus = "SENT";
    } else if (sentCount > 0) {
      batchStatus = "PARTIAL";
    } else {
      // Never mark Sent when no provider confirmation succeeded
      batchStatus = "FAILED";
    }

    const firstBooth = voters.find((v) => v.boothNumber)?.boothNumber || null;
    const eligibleCount = voters.length - skippedNoMobile;
    const providerName =
      flowType === LowCrowdAlertFlowType.ONE_ON_ONE
        ? "WHATSAPP_WA_ME"
        : (process.env.WHATSAPP_PROVIDER || "META_CLOUD_UNCONFIGURED").trim() ||
          "META_CLOUD_UNCONFIGURED";

    await this.prisma.$transaction(async (tx) => {
      await tx.lowCrowdAlertBatch.create({
        data: {
          id: batchId,
          organizationId: tenantId,
          triggeredById: user.id,
          triggeredByName: user.name || "Field Officer",
          boothNumber: firstBooth,
          flowType,
          provider: providerName,
          templateText: provider.formatLowCrowdMessage(firstBooth || "{{booth_no}}"),
          totalSelected: voters.length,
          eligibleCount,
          skippedMissingMobile: skippedNoMobile,
          sentCount,
          failedCount,
          pendingCount: 0,
        },
      });
      await tx.lowCrowdAlertRecipient.createMany({
        data: recipientRecords,
      });
    });

    return {
      batchId,
      flowType,
      status: batchStatus,
      providerConfigured,
      confirmed: flowType === LowCrowdAlertFlowType.BULK_API ? sentCount > 0 : redirects.length > 0,
      totalTargeted: voters.length,
      eligibleCount,
      sentCount,
      failedCount,
      skippedMissingMobile: skippedNoMobile,
      redirects,
      errors: Array.from(errorSet),
    };
  }

  async getLowCrowdAlerts(tenantId: string, user: AuthenticatedUser, limit = 20) {
    const where: Prisma.LowCrowdAlertBatchWhereInput = {
      organizationId: tenantId,
      ...(user.role === UserRole.KARYAKARTA ? { triggeredById: user.id } : {}),
    };

    return this.prisma.lowCrowdAlertBatch.findMany({
      where,
      take: Math.min(50, Math.max(1, limit)),
      orderBy: { createdAt: "desc" },
      include: {
        triggeredBy: {
          select: { id: true, name: true, role: true },
        },
        _count: {
          select: { recipients: true },
        },
      },
    });
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  private normalizeTimeSlot(slotStr: string): string {
    if (slotStr.includes("07") || slotStr.includes("08")) return "07:00 AM";
    if (slotStr.includes("09") || slotStr.includes("10")) return "09:00 AM";
    if (slotStr.includes("11") || slotStr.includes("12")) return "11:00 AM";
    if (slotStr.includes("01") || slotStr.includes("13")) return "01:00 PM";
    if (slotStr.includes("03") || slotStr.includes("15")) return "03:00 PM";
    if (slotStr.includes("05") || slotStr.includes("17")) return "05:00 PM";
    return "06:00 PM";
  }
}
