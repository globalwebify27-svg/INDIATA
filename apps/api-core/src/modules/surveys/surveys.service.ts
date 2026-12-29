import { WhatsappProviderService } from "../polling/whatsapp-provider.service";
import { z } from "zod";
import { resolveKaryakartaVoterScope, scopedVoterRelation } from "../../common/utils/karyakarta-scope.util";
import { AuthenticatedUser } from "@rajtantra/common-types";
import { RedisService } from "../../redis/redis.service";
import {
  Injectable,
  ForbiddenException,
  BadGatewayException,
  ServiceUnavailableException,
  NotFoundException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CampaignsService } from "../campaigns/campaigns.service";
import {
  SurveyQueryDto,
  CreateSurveyDto,
  UpdateSurveyDto,
  SlipQueryDto,
  CreateSlipDispatchDto,
  BulkSlipDispatchDto,
  UpdateSlipStatusDto,
  TicketQueryDto,
  CreateTicketDto,
  UpdateTicketDto,
  CreateCorrectionDto,
  ReviewCorrectionDto,
  SlipChannel,
  SlipStatus,
  TicketPriority,
  TicketStatus,
  CorrectionStatus,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

export interface TicketStats {
  todayVisitors: number;
  todayLinkedToVoterRoll: number;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
  satisfactionPercent: number | null;
  totalTickets: number;
  resolutionRate: number;
  statusBreakdown: Record<string, number>;
  priorityBreakdown: Record<string, number>;
  categoryBreakdown: Record<string, number>;
}

const correctionFields = z.object({
  name: z.string().trim().min(1).max(150),
  phone: z.string().trim().min(1).max(20),
  email: z.string().email().max(120),
  address: z.string().trim().min(1),
  houseNo: z.string().trim().min(1).max(100),
  age: z.number().int().positive(),
  isDeceased: z.boolean(),
  marathiName: z.string().trim().min(1).max(150),
  gender: z.string().trim().toUpperCase().pipe(z.enum(["MALE", "FEMALE", "OTHER", "M", "F"])),
  relativeName: z.string().trim().min(1).max(150),
  relation: z.string().trim().min(1).max(20),
}).partial().strict();

function parseCorrection(json: string) {
  try {
    const changes = correctionFields.parse(JSON.parse(json));
    if (Object.keys(changes).length) return changes;
  } catch {
    throw new BadRequestException("Invalid or unsupported correction. Check the field and proposed value.");
  }
  throw new BadRequestException("A correction must contain at least one field.");
}

@Injectable()
export class SurveysService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly campaignsService?: CampaignsService,
    @Optional() private readonly redis?: RedisService,
    @Optional() private readonly whatsapp?: WhatsappProviderService,
  ) {}

  // ==========================================================================
  // 1. DOORSTEP FIELD SURVEYS & VISITS
  // ==========================================================================

  async findAllSurveys(tenantId: string, query: SurveyQueryDto, actor?: AuthenticatedUser, boothNumber?: string) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor, boothNumber);
    const {
      page = 1,
      limit = 20,
      search,
      voterId,
      karyakartaId,
      isGeotagged,
      welfareScheme,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = query;

    const skip = (page - 1) * limit;
    const where: Prisma.VoterSurveyRecordWhereInput = {
      organizationId: tenantId,
      ...access,
    };

    if (voterId) {
      where.voterId = voterId;
    }

    if (karyakartaId) {
      where.karyakartaId = karyakartaId;
    }

    if (typeof isGeotagged === "boolean") {
      where.isGeotagged = isGeotagged;
    }

    if (welfareScheme) {
      where.welfareScheme = { contains: welfareScheme };
    }

    if (search) {
      where.OR = [
        { feedbackNotes: { contains: search } },
        { citizenDemands: { contains: search } },
        { welfareScheme: { contains: search } },
        { voter: { name: { contains: search } } },
        { voter: { epicId: { contains: search } } },
      ];
    }

    const [total, surveys] = await Promise.all([
      this.prisma.voterSurveyRecord.count({ where }),
      this.prisma.voterSurveyRecord.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          voter: {
            select: {
              id: true,
              name: true,
              marathiName: true,
              epicId: true,
              boothNumber: true,
              phone: true,
              address: true,
            },
          },
          karyakarta: {
            select: {
              id: true,
              name: true,
              phone: true,
              role: true,
            },
          },
        },
      }),
    ]);

    return {
      surveys,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getSurveyStats(tenantId: string, actor?: AuthenticatedUser) {
    const where = { organizationId: tenantId, ...await scopedVoterRelation(this.prisma, tenantId, actor) };
    const [totalSurveys, geotaggedSurveys, surveysWithSchemes] = await Promise.all([
      this.prisma.voterSurveyRecord.count({
        where,
      }),
      this.prisma.voterSurveyRecord.count({
        where: { ...where, isGeotagged: true },
      }),
      this.prisma.voterSurveyRecord.findMany({
        where: {
          ...where,
          welfareScheme: { not: null },
        },
        select: { welfareScheme: true, karyakartaId: true },
      }),
    ]);

    // Scheme Breakdown
    const schemeCounts: Record<string, number> = {};
    for (const s of surveysWithSchemes) {
      if (s.welfareScheme) {
        schemeCounts[s.welfareScheme] = (schemeCounts[s.welfareScheme] || 0) + 1;
      }
    }

    const schemeBreakdown = Object.entries(schemeCounts)
      .map(([scheme, count]) => ({ scheme, count }))
      .sort((a, b) => b.count - a.count);

    const geotaggedPercent =
      totalSurveys > 0 ? Number(((geotaggedSurveys / totalSurveys) * 100).toFixed(1)) : 0;

    return {
      totalSurveys,
      geotaggedSurveys,
      geotaggedPercent,
      schemeBreakdown,
    };
  }

  async findSurveyById(tenantId: string, id: string, actor?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor);
    const survey = await this.prisma.voterSurveyRecord.findFirst({
      where: { id, organizationId: tenantId, ...access },
      include: {
        voter: true,
        karyakarta: {
          select: { id: true, name: true, phone: true, role: true },
        },
      },
    });

    if (!survey && actor?.role === "KARYAKARTA") throw new ForbiddenException("Survey outside assignment.");
    if (!survey) {
      throw new NotFoundException(`Survey record with ID '${id}' not found`);
    }

    return survey;
  }

  async createSurvey(tenantId: string, actorId: string, dto: CreateSurveyDto, actor?: AuthenticatedUser) {
    const voterWhere = { ...await resolveKaryakartaVoterScope(this.prisma, actor), id: dto.voterId, organizationId: tenantId };
    const voter = await this.prisma.voter.findFirst({
      where: voterWhere,
    });

    if (!voter && actor?.role === "KARYAKARTA") throw new ForbiddenException("Voter outside assignment.");
    if (!voter) {
      throw new NotFoundException(`Voter with ID '${dto.voterId}' not found in organization`);
    }

    const isGeotagged =
      dto.isGeotagged ?? (dto.gpsLat !== undefined && dto.gpsLng !== undefined);

    const [survey] = await this.prisma.$transaction([
      this.prisma.voterSurveyRecord.create({
        data: {
          organizationId: tenantId,
          voterId: dto.voterId,
          karyakartaId: actorId,
          welfareScheme: dto.welfareScheme,
          feedbackNotes: dto.feedbackNotes,
          citizenDemands: dto.citizenDemands,
          gpsLat: dto.gpsLat,
          gpsLng: dto.gpsLng,
          isGeotagged,
        },
        include: {
          voter: {
            select: { id: true, name: true, epicId: true, boothNumber: true },
          },
          karyakarta: {
            select: { id: true, name: true, phone: true },
          },
        },
      }),
      this.prisma.voter.update({
        where: voterWhere,
        data: {
          isVisited: true,
          lastVisitDate: new Date().toISOString(),
          classification: dto.classification,
          occupation: dto.occupation || undefined,
          employmentStatus: dto.employmentStatus || undefined,
          incomeTier: dto.incomeTier || undefined,
          scheme: dto.welfareScheme,
          demand: dto.citizenDemands,
        },
      }),
    ]);

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return survey;
  }

  async updateSurvey(tenantId: string, id: string, dto: UpdateSurveyDto, actor?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor);
    await this.findSurveyById(tenantId, id, actor);

    const isGeotagged =
      dto.isGeotagged !== undefined
        ? dto.isGeotagged
        : dto.gpsLat !== undefined && dto.gpsLng !== undefined
        ? true
        : undefined;

    const saved = await this.prisma.voterSurveyRecord.update({
      where: { id, organizationId: tenantId, ...access },
      data: {
        ...(dto.welfareScheme !== undefined && { welfareScheme: dto.welfareScheme }),
        ...(dto.feedbackNotes !== undefined && { feedbackNotes: dto.feedbackNotes }),
        ...(dto.citizenDemands !== undefined && { citizenDemands: dto.citizenDemands }),
        ...(dto.gpsLat !== undefined && { gpsLat: dto.gpsLat }),
        ...(dto.gpsLng !== undefined && { gpsLng: dto.gpsLng }),
        ...(isGeotagged !== undefined && { isGeotagged }),
      },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true },
        },
        karyakarta: {
          select: { id: true, name: true, phone: true },
        },
      },
    });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return saved;
  }

  async deleteSurvey(tenantId: string, id: string) {
    await this.findSurveyById(tenantId, id);
    await this.prisma.voterSurveyRecord.delete({ where: { id } });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return { success: true, message: `Survey record '${id}' deleted successfully` };
  }

  // ==========================================================================
  // 2. ECI VOTER SLIP DISPATCHES
  // ==========================================================================

  async findAllSlips(tenantId: string, query: SlipQueryDto, actor?: AuthenticatedUser, boothNumber?: string) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor, boothNumber);
    const {
      page = 1,
      limit = 20,
      voterId,
      channel,
      status,
      dispatchedById,
      sortBy = "dispatchedAt",
      sortOrder = "desc",
    } = query;

    const skip = (page - 1) * limit;
    const where: Prisma.VoterSlipDispatchWhereInput = {
      organizationId: tenantId,
      ...access,
    };

    if (voterId) where.voterId = voterId;
    if (channel) where.channel = channel;
    if (status) where.status = status;
    if (dispatchedById) where.dispatchedById = dispatchedById;

    const [total, slips] = await Promise.all([
      this.prisma.voterSlipDispatch.count({ where }),
      this.prisma.voterSlipDispatch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          voter: {
            select: {
              id: true,
              name: true,
              epicId: true,
              boothNumber: true,
              phone: true,
              serialNumber: true,
            },
          },
          dispatchedBy: {
            select: { id: true, name: true, phone: true },
          },
        },
      }),
    ]);

    return {
      slips,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getSlipStats(tenantId: string, actor?: AuthenticatedUser) {
    const where = { organizationId: tenantId, ...await scopedVoterRelation(this.prisma, tenantId, actor) };
    const [totalSlips, slips] = await Promise.all([
      this.prisma.voterSlipDispatch.count({
        where,
      }),
      this.prisma.voterSlipDispatch.findMany({
        where,
        select: { channel: true, status: true },
      }),
    ]);

    const channelCounts: Record<string, number> = {
      [SlipChannel.WHATSAPP_DIGITAL]: 0,
      [SlipChannel.PHYSICAL_DELIVERY]: 0,
      [SlipChannel.THERMAL_58MM]: 0,
    };

    const statusCounts: Record<string, number> = {
      [SlipStatus.GENERATED]: 0,
      [SlipStatus.PRINTED]: 0,
      [SlipStatus.DELIVERED]: 0,
      [SlipStatus.FAILED]: 0,
    };

    for (const s of slips) {
      channelCounts[s.channel] = (channelCounts[s.channel] ?? 0) + 1;
      statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    }

    const deliveredCount = statusCounts[SlipStatus.DELIVERED] ?? 0;
    const deliveredPercent =
      totalSlips > 0 ? Number(((deliveredCount / totalSlips) * 100).toFixed(1)) : 0;

    return {
      totalSlips,
      deliveredPercent,
      channelBreakdown: channelCounts,
      statusBreakdown: statusCounts,
    };
  }

  async dispatchSlip(tenantId: string, actorId: string, dto: CreateSlipDispatchDto, actor?: AuthenticatedUser) {
    const voter = await this.prisma.voter.findFirst({
      where: { ...await resolveKaryakartaVoterScope(this.prisma, actor), id: dto.voterId, organizationId: tenantId },
    });

    if (!voter && actor?.role === "KARYAKARTA") throw new ForbiddenException("Voter outside assignment.");
    if (!voter) {
      throw new NotFoundException(`Voter with ID '${dto.voterId}' not found`);
    }

    const saved = await this.prisma.voterSlipDispatch.create({
      data: {
        organizationId: tenantId,
        voterId: dto.voterId,
        boothNumber: voter.boothNumber ?? null,
        channel: dto.channel,
        status: dto.status,
        dispatchedById: actorId,
      },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true, phone: true },
        },
        dispatchedBy: {
          select: { id: true, name: true, phone: true },
        },
      },
    });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return saved;
  }

  async sendWhatsAppSlip(
    tenantId: string, actor: AuthenticatedUser,
    dto: { voterId: string; voterIds: string[]; recipient: string; message: string; imageDataUrl?: string },
  ) {
    const provider = this.whatsapp;
    if (!provider?.isConfigured()) throw new ServiceUnavailableException("WhatsApp API is not configured.");
    const ids = [...new Set(dto.voterIds)];
    if (!ids.includes(dto.voterId)) throw new BadRequestException("Missing primary voter.");
    const voters = await this.prisma.voter.findMany({
      where: {
        organizationId: tenantId, id: { in: ids },
        ...await resolveKaryakartaVoterScope(this.prisma, actor),
      },
      select: { id: true, boothNumber: true, phone: true, whatsapp: true, familyId: true },
    });
    const primary = voters.find(v => v.id === dto.voterId);
    if (!primary || voters.length !== ids.length ||
        (ids.length > 1 && (!primary.familyId || voters.some(v => v.familyId !== primary.familyId)))) {
      throw new ForbiddenException("Slip recipients are outside the permitted household or assignment.");
    }
    const digits = provider.normalizeIndianMobile(primary.whatsapp?.trim() || primary.phone);
    if (!digits || digits !== provider.normalizeIndianMobile(dto.recipient)) {
      throw new BadRequestException("Check the voter's saved WhatsApp number and reopen the profile.");
    }
    const result = await provider.sendSlip(digits, dto.message, primary.boothNumber, dto.imageDataUrl);
    if (!result.confirmed) {
      throw new BadGatewayException("WhatsApp did not confirm the slip. Check the provider and recipient before retrying.");
    }
    try {
      await this.prisma.voterSlipDispatch.createMany({
        data: voters.map(v => ({
          organizationId: tenantId, voterId: v.id, boothNumber: v.boothNumber,
          channel: SlipChannel.WHATSAPP_DIGITAL, status: SlipStatus.GENERATED, dispatchedById: actor.id,
        })),
      });
    } catch {
      // An external send cannot be rolled back. Never encourage a duplicate send.
      return { accepted: true, recorded: false };
    }
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`).catch(() => undefined);
    return { accepted: true, recorded: true };
  }

  async dispatchBulkSlips(tenantId: string, actorId: string, dto: BulkSlipDispatchDto, actor?: AuthenticatedUser) {
    const voters = await this.prisma.voter.findMany({
      where: {
        id: { in: dto.voterIds },
        organizationId: tenantId,
        ...await resolveKaryakartaVoterScope(this.prisma, actor),
      },
      select: { id: true, boothNumber: true },
    });

    if (voters.length !== new Set(dto.voterIds).size) {
      if (actor?.role === "KARYAKARTA") throw new ForbiddenException("Voter outside assignment.");
      throw new BadRequestException("Some voters are unavailable within the assigned scope");
    }

    await this.prisma.voterSlipDispatch.createMany({
      data: voters.map((v) => ({
        organizationId: tenantId,
        voterId: v.id,
        boothNumber: v.boothNumber ?? null,
        channel: dto.channel,
        status: dto.status,
        dispatchedById: actorId,
      })),
    });

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      success: true,
      totalDispatched: voters.length,
      channel: dto.channel,
      status: dto.status,
    };
  }

  async updateSlipStatus(tenantId: string, id: string, dto: UpdateSlipStatusDto, actor?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor);
    const existing = await this.prisma.voterSlipDispatch.findFirst({
      where: { id, organizationId: tenantId, ...access },
    });

    if (!existing && actor?.role === "KARYAKARTA") throw new ForbiddenException("Slip outside assignment.");
    if (!existing) {
      throw new NotFoundException(`Slip dispatch with ID '${id}' not found`);
    }

    const saved = await this.prisma.voterSlipDispatch.update({
      where: { id, organizationId: tenantId, ...access },
      data: { status: dto.status },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true },
        },
      },
    });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return saved;
  }

  // ==========================================================================
  // 3. CIVIC GRIEVANCES & OFFICE HELPDESK TICKETS
  // ==========================================================================

  async findAllTickets(tenantId: string, query: TicketQueryDto, actor?: AuthenticatedUser, boothNumber?: string) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor, query.voterBooth ?? boothNumber);
    if (access.voter && boothNumber && query.voterBooth && boothNumber !== query.voterBooth) {
      throw new ForbiddenException("Conflicting booth filters.");
    }
    const {
      page = 1,
      limit = 20,
      search,
      status,
      priority,
      category,
      voterBooth,
      assignedTo,
      karyakartaId,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = query;

    const skip = (page - 1) * limit;
    const where: Prisma.IssueTicketWhereInput = {
      organizationId: tenantId,
      ...access,
    };

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (voterBooth) where.voterBooth = voterBooth;
    if (assignedTo) where.assignedTo = { contains: assignedTo };
    if (karyakartaId) where.karyakartaId = karyakartaId;

    if (search) {
      where.OR = [
        { ticketNumber: { contains: search } },
        { title: { contains: search } },
        { description: { contains: search } },
        { voterName: { contains: search } },
        { voterPhone: { contains: search } },
      ];
    }

    const [total, tickets] = await Promise.all([
      this.prisma.issueTicket.count({ where }),
      this.prisma.issueTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          voter: {
            select: {
              id: true,
              name: true,
              epicId: true,
              boothNumber: true,
              phone: true,
            },
          },
          karyakarta: {
            select: { id: true, name: true, phone: true },
          },
        },
      }),
    ]);

    return {
      tickets,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getTicketStats(tenantId: string, actor?: AuthenticatedUser) {
    // Asia/Kolkata is UTC+05:30 year-round. Prisma stores UTC timestamps.
    const offset = 330 * 60_000;
    const local = new Date(Date.now() + offset);
    const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offset);
    const end = new Date(start.getTime() + 86_400_000);
    if (!tenantId) throw new BadRequestException("An organization is required.");
    const scope = await resolveKaryakartaVoterScope(this.prisma, actor);
    const restriction = scope.boothNumber ? Prisma.sql`AND voterId IN (
      SELECT id FROM voters WHERE organizationId = ${tenantId}
      AND boothNumber IN (${Prisma.join(scope.boothNumber.in)})
      ${scope.serialNumber?.gte !== undefined ? Prisma.sql`AND serialNumber >= ${scope.serialNumber.gte}` : Prisma.empty}
      ${scope.serialNumber?.lte !== undefined ? Prisma.sql`AND serialNumber <= ${scope.serialNumber.lte}` : Prisma.empty}
    )` : Prisma.empty;
    const key = await this.redis?.statsKey(tenantId, `tickets:${start.toISOString()}:${JSON.stringify(scope)}`) ?? "";
    const cached = await this.redis?.getJson<TicketStats>(key);
    if (cached) return cached;
    const tickets = await this.prisma.$queryRaw<Array<{
      status: string; priority: string; category: string; count: bigint; today: bigint; linked: bigint;
    }>>`SELECT status, priority, category, COUNT(*) AS count,
      COUNT(CASE WHEN createdAt >= ${start} AND createdAt < ${end} THEN 1 END) AS today,
      COUNT(CASE WHEN createdAt >= ${start} AND createdAt < ${end} THEN voterId END) AS linked
      FROM issue_tickets WHERE organizationId = ${tenantId} ${restriction} GROUP BY status, priority, category`;
    let totalTickets = 0;
    let todayVisitors = 0;
    let todayLinkedToVoterRoll = 0;

    const statusCounts: Record<string, number> = {
      [TicketStatus.NEW]: 0,
      [TicketStatus.ASSIGNED]: 0,
      [TicketStatus.IN_PROGRESS]: 0,
      [TicketStatus.FOLLOW_UP]: 0,
      [TicketStatus.RESOLVED]: 0,
      [TicketStatus.CLOSED]: 0,
    };

    const priorityCounts: Record<string, number> = {
      [TicketPriority.LOW]: 0,
      [TicketPriority.MEDIUM]: 0,
      [TicketPriority.HIGH]: 0,
      [TicketPriority.URGENT]: 0,
    };

    const categoryCounts: Record<string, number> = Object.create(null);

    for (const t of tickets) {
      const count = Number(t.count);
      totalTickets += count;
      todayVisitors += Number(t.today);
      todayLinkedToVoterRoll += Number(t.linked);
      statusCounts[t.status] = (statusCounts[t.status] ?? 0) + count;
      priorityCounts[t.priority] = (priorityCounts[t.priority] ?? 0) + count;
      categoryCounts[t.category] = (categoryCounts[t.category] || 0) + count;
    }

    const resolvedCount = (statusCounts[TicketStatus.RESOLVED] ?? 0) + (statusCounts[TicketStatus.CLOSED] ?? 0);
    const resolutionRate =
      totalTickets > 0 ? Number(((resolvedCount / totalTickets) * 100).toFixed(1)) : 0;

    const summary = {
      todayVisitors, todayLinkedToVoterRoll,
      openCount: (statusCounts.NEW ?? 0) + (statusCounts.ASSIGNED ?? 0),
      inProgressCount: (statusCounts.IN_PROGRESS ?? 0) + (statusCounts.FOLLOW_UP ?? 0),
      satisfactionPercent: null, // IssueTicket does not currently collect visitor ratings.
      totalTickets,
      resolvedCount,
      resolutionRate,
      statusBreakdown: statusCounts,
      priorityBreakdown: priorityCounts,
      categoryBreakdown: categoryCounts,
    };
    await this.redis?.setJson(key, summary, 45);
    return summary;
  }

  async findTicketById(tenantId: string, id: string, actor?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor);
    const ticket = await this.prisma.issueTicket.findFirst({
      where: {
        OR: [{ id }, { ticketNumber: id }],
        organizationId: tenantId,
        ...access,
      },
      include: {
        voter: true,
        karyakarta: {
          select: { id: true, name: true, phone: true },
        },
      },
    });

    if (!ticket && actor?.role === "KARYAKARTA") throw new ForbiddenException("Ticket outside assignment.");
    if (!ticket) {
      throw new NotFoundException(`Ticket '${id}' not found in organization`);
    }

    return ticket;
  }

  async createTicket(
    tenantId: string,
    actorId: string,
    actorName: string,
    dto: CreateTicketDto,
    actor?: AuthenticatedUser,
  ) {
    let voterDetails: { name?: string; phone?: string; boothNumber?: string } = {};

    const requestedBooth = dto.voterBooth?.trim() || undefined;
    const scope = await resolveKaryakartaVoterScope(this.prisma, actor, requestedBooth);
    if (scope.boothNumber && !dto.voterId) {
      throw new ForbiddenException("Select a voter in your assignment.");
    }
    if (dto.voterId) {
      const v = await this.prisma.voter.findFirst({
        where: { ...scope, id: dto.voterId, organizationId: tenantId },
        select: { name: true, phone: true, boothNumber: true },
      });
      if (!v && scope.boothNumber) throw new ForbiddenException("Voter outside assignment.");
      if (!v) throw new NotFoundException("Voter not found in this organization.");
      if (v) {
        voterDetails = {
          name: v.name,
          phone: v.phone ?? undefined,
          boothNumber: v.boothNumber ?? undefined,
        };
      }
    }

    const ticketNumber = `TCK-${new Date().getFullYear()}-${Math.floor(
      1000 + Math.random() * 9000,
    )}`;

    const ticket = await this.prisma.issueTicket.create({
      data: {
        organizationId: tenantId,
        ticketNumber,
        voterId: dto.voterId,
        voterName: dto.voterName || voterDetails.name,
        voterPhone: dto.voterPhone || voterDetails.phone,
        voterBooth: voterDetails.boothNumber || dto.voterBooth,
        category: dto.category,
        title: dto.title || `${dto.category} Grievance`,
        description: dto.description,
        priority: dto.priority,
        status: dto.status,
        location: dto.location,
        assignedTo: dto.assignedTo,
        attachments: dto.attachments,
        karyakartaId: actorId,
        karyakartaName: actorName,
      },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true },
        },
        karyakarta: {
          select: { id: true, name: true, phone: true },
        },
      },
    });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return ticket;
  }

  async updateTicket(
    tenantId: string,
    id: string,
    dto: UpdateTicketDto,
    actorId?: string,
    actor?: AuthenticatedUser,
  ) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor);
    const existing = await this.findTicketById(tenantId, id, actor);

    const wasAlreadyResolved =
      existing.status === TicketStatus.RESOLVED ||
      existing.status === TicketStatus.CLOSED;
    const isTransitioningToResolved =
      dto.status === TicketStatus.RESOLVED && !wasAlreadyResolved;
    const recipientPhone =
      existing.voterPhone?.trim() || existing.voter?.phone?.trim() || "";
    const hasValidPhone =
      recipientPhone.length > 0 && recipientPhone.toUpperCase() !== "N/A";

    const updated = await this.prisma.issueTicket.update({
      where: { id: existing.id, organizationId: tenantId, ...access },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.category !== undefined && { category: dto.category }),
        ...(dto.priority !== undefined && { priority: dto.priority }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.location !== undefined && { location: dto.location }),
        ...(dto.assignedTo !== undefined && { assignedTo: dto.assignedTo }),
        ...(dto.resolutionNotes !== undefined && { resolutionNotes: dto.resolutionNotes }),
        ...(dto.attachments !== undefined && { attachments: dto.attachments }),
      },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true, phone: true },
        },
        karyakarta: {
          select: { id: true, name: true, phone: true },
        },
      },
    });

    // Strict Single-Send Trigger: Only dispatch once when status transitions -> RESOLVED
    // with notifyVoter checked and a valid mobile number on file.
    let notificationDispatch: Record<string, unknown> | null = null;
    if (isTransitioningToResolved && dto.notifyVoter === true && hasValidPhone) {
      const priorNotification = await this.prisma.auditLog.findFirst({
        where: {
          organizationId: tenantId,
          resource: "OfficeTickets",
          resourceId: existing.id,
          action: "TICKET_RESOLVED_NOTIFY",
        },
        select: { id: true },
      });

      if (!priorNotification && this.campaignsService) {
        const dispatchResult =
          await this.campaignsService.dispatchTicketResolutionNotification({
            tenantId,
            actorId: actorId || existing.karyakartaId || "SYSTEM",
            ticketId: existing.id,
            ticketNumber: existing.ticketNumber,
            voterName: existing.voterName || existing.voter?.name || "Citizen",
            voterPhone: recipientPhone,
            category: existing.category,
            channel: dto.notificationChannel,
          });

        notificationDispatch = dispatchResult;

        await this.prisma.auditLog.create({
          data: {
            organizationId: tenantId,
            userId: actorId || null,
            action: "TICKET_RESOLVED_NOTIFY",
            resource: "OfficeTickets",
            resourceId: existing.id,
            diff: JSON.stringify({
              ticketNumber: existing.ticketNumber,
              previousStatus: existing.status,
              newStatus: TicketStatus.RESOLVED,
              recipientPhone,
              channel: dispatchResult.channel,
              campaignLogId: dispatchResult.campaignLogId,
              dispatchedAt: dispatchResult.dispatchedAt,
            }),
          },
        });
      }
    }

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return {
      ...updated,
      notificationDispatch,
    };
  }

  async deleteTicket(tenantId: string, id: string) {
    const existing = await this.findTicketById(tenantId, id);
    await this.prisma.issueTicket.delete({ where: { id: existing.id } });
    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return { success: true, message: `Ticket '${existing.ticketNumber}' deleted successfully` };
  }

  // ==========================================================================
  // 4. QUARANTINE CORRECTIONS & PROPOSALS
  // ==========================================================================

  async findAllCorrections(
    tenantId: string,
    query: { page?: number; limit?: number; status?: CorrectionStatus },
    actor?: AuthenticatedUser,
    boothNumber?: string,
  ) {
    const access = await scopedVoterRelation(this.prisma, tenantId, actor, boothNumber);
    const { page = 1, limit = 20, status } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.VoterCorrectionRequestWhereInput = {
      organizationId: tenantId,
      ...access,
    };
    if (status) where.status = status;

    const [total, corrections] = await Promise.all([
      this.prisma.voterCorrectionRequest.count({ where }),
      this.prisma.voterCorrectionRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          voter: {
            select: {
              id: true,
              name: true,
              marathiName: true,
              relativeName: true,
              relation: true,
              epicId: true,
              boothNumber: true,
              phone: true,
              email: true,
              address: true,
              houseNo: true,
              age: true,
              gender: true,
              dob: true,
              classification: true,
              scheme: true,
              isDeceased: true,
              isOutside: true,
              isKeyInfluencer: true,
            },
          },
          karyakarta: {
            select: { id: true, name: true, phone: true },
          },
        },
      }),
    ]);

    return {
      corrections,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async createCorrection(tenantId: string, actorId: string, dto: CreateCorrectionDto, actor?: AuthenticatedUser) {
    const voter = await this.prisma.voter.findFirst({
      where: { ...await resolveKaryakartaVoterScope(this.prisma, actor), id: dto.voterId, organizationId: tenantId },
    });

    if (!voter && actor?.role === "KARYAKARTA") throw new ForbiddenException("Voter outside assignment.");
    if (!voter) {
      throw new NotFoundException(`Voter with ID '${dto.voterId}' not found`);
    }

    const changes = parseCorrection(dto.proposedDataJson);
    return this.prisma.voterCorrectionRequest.create({
      data: {
        organizationId: tenantId,
        voterId: dto.voterId,
        karyakartaId: actorId,
        proposedDataJson: JSON.stringify(changes),
        reason: dto.reason,
        status: CorrectionStatus.PENDING_WAR_ROOM,
      },
      include: {
        voter: {
          select: { id: true, name: true, epicId: true, boothNumber: true },
        },
        karyakarta: {
          select: { id: true, name: true, phone: true },
        },
      },
    });
  }

  async reviewCorrection(
    tenantId: string,
    reviewerId: string,
    id: string,
    dto: ReviewCorrectionDto,
  ) {
    const existing = await this.prisma.voterCorrectionRequest.findFirst({
      where: { id, organizationId: tenantId, voter: { organizationId: tenantId } },
    });

    if (!existing) {
      throw new NotFoundException(`Correction request with ID '${id}' not found`);
    }

    if (existing.status !== CorrectionStatus.PENDING_WAR_ROOM) {
      throw new BadRequestException("This correction has already been reviewed.");
    }

    const newStatus =
      dto.status === "APPROVED" ? CorrectionStatus.APPROVED : CorrectionStatus.REJECTED;

    const changes = newStatus === CorrectionStatus.APPROVED
      ? parseCorrection(existing.proposedDataJson)
      : null;
    // Only one reviewer can finalize a pending request. Roll back both writes on failure.
    const updated = await this.prisma.$transaction(async (tx) => {
      const reviewed = await tx.voterCorrectionRequest.update({
        where: { id, organizationId: tenantId, status: CorrectionStatus.PENDING_WAR_ROOM, voter: { organizationId: tenantId } },
        data: { status: newStatus, reviewedById: reviewerId, reviewedAt: new Date() },
      });
      if (!changes) return reviewed;
      const voter = await tx.voter.update({
        where: { id: existing.voterId, organizationId: tenantId },
        data: changes,
      });
      return { ...reviewed, voter };
    });

    await this.redis?.invalidatePrefix(`stats:${tenantId}:`);
    return updated;
  }
}
