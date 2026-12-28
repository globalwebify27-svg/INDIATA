import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import {
  CreateCampaignDto,
  QueryCampaignDto,
  UpdateCampaignStatusDto,
  CreateTemplateDto,
  EstimateAudienceDto,
  CreateQuotaRequestDto,
  RejectQuotaRequestDto,
  CampaignChannel,
  CampaignStatus,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

export interface StoredCampaign {
  id: string;
  organizationId: string;
  name: string;
  channel: CampaignChannel;
  campaignType: string;
  targetAudience: string;
  recipientCount: number;
  deliveredCount: number;
  readCount: number;
  answeredCount: number;
  failedCount: number;
  callDurationSeconds?: number;
  status: CampaignStatus;
  scheduledTime: string;
  createdDate: string;
  messageTemplate: string;
  estimatedCostCredits: number;
  estimatedCostInr?: number;
  booths: string[];
  language?: string;
  voiceModel?: string;
  createdById?: string;
}

export interface StoredTemplate {
  id: string;
  organizationId: string;
  name: string;
  category: string;
  channel: CampaignChannel;
  status: "APPROVED" | "PENDING";
  content: string;
  variables: string[];
}

export interface StoredTrigger {
  id: string;
  organizationId: string;
  name: string;
  campaignType: string;
  channel: CampaignChannel;
  trigger: string;
  audience: string;
  lastExecution: string;
  nextExecution: string;
  status: "ACTIVE" | "PAUSED";
  sentToday: number;
  failedCount: number;
  templateSnippet: string;
}

export interface StoredVoterResponse {
  id: string;
  organizationId: string;
  voterName: string;
  mobile: string;
  campaign: string;
  channel: CampaignChannel;
  messageReceived: string;
  receivedDate: string;
  responseStatus: "NEW" | "ACTIONED";
  callDuration?: string;
  summary?: string;
}

export interface StoredQuotaRequest {
  id: string;
  organizationId: string;
  candidateName: string;
  constituencyName: string;
  requestType: "COMBO" | "WHATSAPP" | "SMS" | "AI_VOICE";
  planName: string;
  whatsappCredits: number;
  smsCredits: number;
  voiceCredits: number;
  estimatedAmountInr: number;
  remarks?: string;
  submittedAt: string;
  status: "PENDING_SUPER_ADMIN" | "APPROVED_CREDITED" | "REJECTED";
  approvedBy?: string;
  decisionAt?: string;
  rejectionReason?: string;
}

@Injectable()
export class CampaignsService {
  private campaigns: StoredCampaign[] = [];
  private templates: StoredTemplate[] = [];
  private triggers: StoredTrigger[] = [];
  private responses: StoredVoterResponse[] = [];
  private quotaRequests: StoredQuotaRequest[] = [];
  private creditsByTenant: Record<
    string,
    {
      whatsapp: number;
      sms: number;
      voice: number;
      totalBalanceInr: number;
      whatsappEnabled?: boolean;
      smsEnabled?: boolean;
      voiceEnabled?: boolean;
    }
  > = {};
  private dbSeedChecked = false;

  constructor(private readonly prisma: PrismaService) {
    this.seedDefaultStore();
  }

  private seedDefaultStore() {
    const defaultOrg = "kasba-peth-2026";

    this.campaigns = [
      {
        id: "cmp-kasba-01",
        organizationId: defaultOrg,
        name: "Voter Slip WhatsApp Broadcast - Booths 101 to 105",
        channel: CampaignChannel.WHATSAPP,
        campaignType: "Voter Slip Sharing",
        targetAudience: "Verified Supporters & Neutrals in Kothrud (Booths 101-105)",
        recipientCount: 4500,
        deliveredCount: 4320,
        readCount: 3890,
        answeredCount: 0,
        failedCount: 180,
        status: CampaignStatus.RUNNING,
        scheduledTime: "2026-11-20 09:00 AM",
        createdDate: "2026-11-19",
        messageTemplate:
          "Namaskar {Name} ji! Here is your official voter slip for Booth #{Booth}. Vote for development on Election Day!",
        estimatedCostCredits: 4500,
        estimatedCostInr: 2925,
        booths: ["101", "102", "103", "104", "105"],
      },
      {
        id: "cmp-kasba-02",
        organizationId: defaultOrg,
        name: "Youth First-Time Voter Drive",
        channel: CampaignChannel.SMS,
        campaignType: "Voting Information",
        targetAudience: "Voters aged 18-24 across all Prabhaags",
        recipientCount: 8200,
        deliveredCount: 7950,
        readCount: 7100,
        answeredCount: 0,
        failedCount: 250,
        status: CampaignStatus.COMPLETED,
        scheduledTime: "2026-11-18 06:00 PM",
        createdDate: "2026-11-17",
        messageTemplate:
          "Your vote shapes Kasba Peth's future! Check your polling center online at INDIATA Portal or call 1800-INDIATA.",
        estimatedCostCredits: 8200,
        estimatedCostInr: 1230,
        booths: ["101", "102", "103", "104", "105", "106", "107", "108"],
      },
      {
        id: "cmp-kasba-03",
        organizationId: defaultOrg,
        name: "Candidate Audio Message by Anand Shinde",
        channel: CampaignChannel.AI_VOICE,
        campaignType: "General Announcement",
        targetAudience: "Senior Citizens & Women Beneficiaries",
        recipientCount: 12000,
        deliveredCount: 10450,
        readCount: 8900,
        answeredCount: 9680,
        callDurationSeconds: 42,
        failedCount: 1550,
        status: CampaignStatus.SCHEDULED,
        scheduledTime: "2026-11-26 10:00 AM",
        createdDate: "2026-11-24",
        messageTemplate:
          "Personal voice message highlighting Ladki Bahin assistance, healthcare expansion, and metro line extensions in Pune.",
        estimatedCostCredits: 24000,
        estimatedCostInr: 10200,
        booths: ["101", "102", "103", "104", "105"],
        language: "Marathi (Pune dialect)",
        voiceModel: "Anand Shinde (AI Cloned HD)",
      },
    ];

    this.templates = [
      {
        id: "tpl-wa-01",
        organizationId: defaultOrg,
        name: "Voter Information Slip with QR & Map Link",
        category: "Election Communication",
        channel: CampaignChannel.WHATSAPP,
        status: "APPROVED",
        content:
          "Namaskar {Voter Name} ji, your voting booth is {Booth Number} at {Polling Station}. Tap here to download digital voter slip.",
        variables: ["{Voter Name}", "{Booth Number}", "{Polling Station}"],
      },
      {
        id: "tpl-wa-02",
        organizationId: defaultOrg,
        name: "Official Birthday Greetings & Good Health Wishes",
        category: "Birthday",
        channel: CampaignChannel.WHATSAPP,
        status: "APPROVED",
        content:
          "Happy Birthday, {Voter Name} ji! Wishing you health, peace and happiness ahead. Warm regards, Anand Shinde & Family.",
        variables: ["{Voter Name}"],
      },
      {
        id: "tpl-sms-01",
        organizationId: defaultOrg,
        name: "Election Day Morning Turnout Push",
        category: "Reminder",
        channel: CampaignChannel.SMS,
        status: "APPROVED",
        content:
          "Voting has begun! Cast your vote at Booth #{Booth Number}. Free transport helpline: 1800-INDIATA.",
        variables: ["{Booth Number}"],
      },
      {
        id: "tpl-voice-01",
        organizationId: defaultOrg,
        name: "Candidate Audio Broadcast - Healthcare & Infrastructure",
        category: "Announcement",
        channel: CampaignChannel.AI_VOICE,
        status: "APPROVED",
        content:
          "Namaskar, mi Anand Shinde bolat ahe. Kasba Peth chya sarvangin vikasasathi aple aashirwad dya.",
        variables: ["{Candidate Name}"],
      },
    ];

    this.triggers = [
      {
        id: "trg-01",
        organizationId: defaultOrg,
        name: "Voter Birthday Morning Greeting",
        campaignType: "Automated Greeting",
        channel: CampaignChannel.WHATSAPP,
        trigger: "Daily at 08:00 AM (Voter DOB matches today)",
        audience: "All electors celebrating birthday today",
        lastExecution: "Today, 08:00 AM",
        nextExecution: "Tomorrow, 08:00 AM",
        status: "ACTIVE",
        sentToday: 18,
        failedCount: 0,
        templateSnippet:
          "Happy Birthday, {Voter Name} ji! Wishing you health and prosperity...",
      },
      {
        id: "trg-02",
        organizationId: defaultOrg,
        name: "ECI Digital Voter Slip Auto-Dispatcher",
        campaignType: "Voter Slip Dispatch",
        channel: CampaignChannel.WHATSAPP,
        trigger: "On Karyakarta doorstep verification complete",
        audience: "Verified households with valid mobile numbers",
        lastExecution: "15 mins ago",
        nextExecution: "Instant on trigger",
        status: "ACTIVE",
        sentToday: 142,
        failedCount: 4,
        templateSnippet:
          "Namaskar {Name} ji! Your official digital voter slip is ready for download...",
      },
    ];

    this.responses = [
      {
        id: "resp-01",
        organizationId: defaultOrg,
        voterName: "Rajesh Kumar Verma",
        mobile: "+91 98220 11234",
        campaign: "Voter Slip WhatsApp Broadcast",
        channel: CampaignChannel.WHATSAPP,
        messageReceived:
          "Thank you Anand ji, we received the slip. 4 votes confirmed from our family!",
        receivedDate: "Today, 11:42 AM",
        responseStatus: "ACTIONED",
      },
      {
        id: "resp-02",
        organizationId: defaultOrg,
        voterName: "Kavita Ashok Patil",
        mobile: "+91 98220 77889",
        campaign: "Senior Citizen Wheelchair Coordination",
        channel: CampaignChannel.AI_VOICE,
        messageReceived:
          "Requested wheelchair van pickup at 10 AM for elderly mother.",
        receivedDate: "Today, 10:15 AM",
        callDuration: "42s",
        summary: "Confirmed transportation van request for booth #108.",
        responseStatus: "NEW",
      },
    ];
  }

  private mapDbCampaign(row: any): StoredCampaign {
    let booths: string[] = [];
    if (row.boothsJson) {
      try {
        const parsed = JSON.parse(row.boothsJson);
        if (Array.isArray(parsed)) booths = parsed.map(String);
      } catch {
        booths = [];
      }
    }
    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.name,
      channel: row.channel as CampaignChannel,
      campaignType: row.campaignType,
      targetAudience: row.targetAudience,
      recipientCount: row.recipientCount,
      deliveredCount: row.deliveredCount,
      readCount: row.readCount,
      answeredCount: row.answeredCount,
      failedCount: row.failedCount,
      callDurationSeconds: row.callDurationSeconds ?? undefined,
      status: row.status as CampaignStatus,
      scheduledTime: row.scheduledTime,
      createdDate: row.createdDate,
      messageTemplate: row.messageTemplate,
      estimatedCostCredits: row.estimatedCostCredits,
      estimatedCostInr: Number(row.estimatedCostInr || 0),
      booths,
      language: row.language ?? undefined,
      voiceModel: row.voiceModel ?? undefined,
      createdById: row.createdById ?? undefined,
    };
  }

  private mapDbQuota(row: any): StoredQuotaRequest {
    return {
      id: row.id,
      organizationId: row.organizationId,
      candidateName: row.candidateName,
      constituencyName: row.constituencyName,
      requestType: row.requestType as StoredQuotaRequest["requestType"],
      planName: row.planName,
      whatsappCredits: row.whatsappCredits,
      smsCredits: row.smsCredits,
      voiceCredits: row.voiceCredits,
      estimatedAmountInr: Number(row.estimatedAmountInr || 0),
      remarks: row.remarks ?? undefined,
      submittedAt:
        row.submittedAt instanceof Date
          ? row.submittedAt.toISOString()
          : String(row.submittedAt),
      status: row.status as StoredQuotaRequest["status"],
      approvedBy: row.approvedBy ?? undefined,
      decisionAt:
        row.decisionAt instanceof Date
          ? row.decisionAt.toISOString()
          : row.decisionAt ?? undefined,
      rejectionReason: row.rejectionReason ?? undefined,
    };
  }

  private async ensureDbSeeded() {
    if (this.dbSeedChecked) return;
    this.dbSeedChecked = true;
    try {
      const count = await this.prisma.campaignRecord.count();
      if (count === 0) {
        for (const c of this.campaigns) {
          await this.prisma.campaignRecord.upsert({
            where: { id: c.id },
            create: {
              id: c.id,
              organizationId: c.organizationId,
              name: c.name,
              channel: c.channel,
              campaignType: c.campaignType,
              targetAudience: c.targetAudience,
              recipientCount: c.recipientCount,
              deliveredCount: c.deliveredCount,
              readCount: c.readCount,
              answeredCount: c.answeredCount,
              failedCount: c.failedCount,
              callDurationSeconds: c.callDurationSeconds ?? null,
              status: c.status,
              scheduledTime: c.scheduledTime,
              createdDate: c.createdDate,
              messageTemplate: c.messageTemplate,
              estimatedCostCredits: c.estimatedCostCredits,
              estimatedCostInr: c.estimatedCostInr ?? 0,
              boothsJson: JSON.stringify(c.booths || []),
              language: c.language ?? null,
              voiceModel: c.voiceModel ?? null,
              createdById: c.createdById ?? null,
            },
            update: {},
          });
        }
      }
    } catch {
      // Fallback to in-memory seed if migration pending
    }
  }

  private async loadCampaignList(tenantId?: string, includeAll = false): Promise<StoredCampaign[]> {
    await this.ensureDbSeeded();
    try {
      const rows = await this.prisma.campaignRecord.findMany({
        where: includeAll || !tenantId
          ? undefined
          : {
              OR: [
                { organizationId: tenantId },
                { organizationId: "kasba-peth-2026" },
              ],
            },
        orderBy: { createdAt: "desc" },
      });
      if (rows.length > 0) {
        return rows.map((r) => this.mapDbCampaign(r));
      }
    } catch {
      // Graceful fallback
    }
    if (includeAll || !tenantId) return [...this.campaigns];
    return this.campaigns.filter(
      (c) => c.organizationId === tenantId || c.organizationId === "kasba-peth-2026",
    );
  }

  // ==========================================================================
  // 1. CAMPAIGN MANAGEMENT
  // ==========================================================================

  async findAllCampaigns(tenantId: string, query: QueryCampaignDto) {
    const { page = 1, limit = 20, channel, status, search } = query;

    let filtered = await this.loadCampaignList(tenantId);

    if (channel) {
      filtered = filtered.filter((c) => c.channel === channel);
    }

    if (status) {
      filtered = filtered.filter((c) => c.status === status);
    }

    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.campaignType.toLowerCase().includes(q) ||
          c.targetAudience.toLowerCase().includes(q),
      );
    }

    const total = filtered.length;
    const skip = (page - 1) * limit;
    const paginated = filtered.slice(skip, skip + limit);

    return {
      campaigns: paginated,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getCampaignStats(tenantId: string) {
    const list = await this.loadCampaignList(tenantId);

    let totalRecipients = 0;
    let totalDelivered = 0;
    let totalRead = 0;
    let totalCredits = 0;

    const channelBreakdown: Record<string, number> = {
      [CampaignChannel.WHATSAPP]: 0,
      [CampaignChannel.SMS]: 0,
      [CampaignChannel.AI_VOICE]: 0,
      [CampaignChannel.BULK]: 0,
    };

    const statusBreakdown: Record<string, number> = {
      [CampaignStatus.RUNNING]: 0,
      [CampaignStatus.SCHEDULED]: 0,
      [CampaignStatus.COMPLETED]: 0,
      [CampaignStatus.PAUSED]: 0,
      [CampaignStatus.DRAFT]: 0,
    };

    for (const c of list) {
      totalRecipients += c.recipientCount;
      totalDelivered += c.deliveredCount || 0;
      totalRead += c.readCount || 0;
      totalCredits += c.estimatedCostCredits;

      channelBreakdown[c.channel] = (channelBreakdown[c.channel] || 0) + 1;
      statusBreakdown[c.status] = (statusBreakdown[c.status] || 0) + 1;
    }

    const deliveryRatePct =
      totalRecipients > 0
        ? Number(((totalDelivered / totalRecipients) * 100).toFixed(1))
        : 0;
    const readRatePct =
      totalDelivered > 0
        ? Number(((totalRead / totalDelivered) * 100).toFixed(1))
        : 0;

    return {
      totalCampaigns: list.length,
      totalRecipients,
      totalDelivered,
      totalRead,
      totalCreditsConsumed: totalCredits,
      deliveryRatePct,
      readRatePct,
      channelBreakdown,
      statusBreakdown,
    };
  }

  private async getOrInitTenantCredits(tenantId: string) {
    try {
      const cfg = await this.prisma.organizationChannelConfig.findUnique({
        where: { organizationId: tenantId },
      });
      if (cfg) {
        return {
          whatsapp: cfg.whatsappCredits,
          sms: cfg.smsCredits,
          voice: cfg.voiceMinutes,
          totalBalanceInr: cfg.totalBalanceInr,
          whatsappEnabled: cfg.whatsappEnabled,
          smsEnabled: cfg.smsEnabled,
          voiceEnabled: cfg.voiceEnabled,
        };
      }
      const org = await this.prisma.organization.findUnique({
        where: { id: tenantId },
        select: { id: true },
      });
      if (org) {
        const created = await this.prisma.organizationChannelConfig.create({
          data: { organizationId: org.id },
        });
        return {
          whatsapp: created.whatsappCredits,
          sms: created.smsCredits,
          voice: created.voiceMinutes,
          totalBalanceInr: created.totalBalanceInr,
          whatsappEnabled: created.whatsappEnabled,
          smsEnabled: created.smsEnabled,
          voiceEnabled: created.voiceEnabled,
        };
      }
    } catch {
      // Fallback
    }

    if (!this.creditsByTenant[tenantId]) {
      this.creditsByTenant[tenantId] = {
        whatsapp: 142500,
        sms: 88200,
        voice: 24000,
        totalBalanceInr: 42500,
        whatsappEnabled: true,
        smsEnabled: true,
        voiceEnabled: true,
      };
    }
    return this.creditsByTenant[tenantId];
  }

  async getChannelCredits(tenantId: string) {
    const bal = await this.getOrInitTenantCredits(tenantId);
    const reqs = await this.findAllQuotaRequests(tenantId, false);
    const pendingQuotaCount = reqs.filter(
      (r) => r.status === "PENDING_SUPER_ADMIN",
    ).length;

    return {
      whatsapp: bal.whatsapp,
      sms: bal.sms,
      voice: bal.voice,
      totalBalanceInr: bal.totalBalanceInr,
      whatsappEnabled: bal.whatsappEnabled ?? true,
      smsEnabled: bal.smsEnabled ?? true,
      voiceEnabled: bal.voiceEnabled ?? true,
      pendingQuotaCount,
      currency: "INR",
      planType: "ELECTION_PRO_COMMUNICATIONS",
    };
  }

  async getQuotaConfig() {
    return {
      rates: {
        whatsappPerMessageInr: Number(process.env.QUOTA_RATE_WA_INR || 0.65),
        smsPerMessageInr: Number(process.env.QUOTA_RATE_SMS_INR || 0.15),
        voicePerCallInr: Number(process.env.QUOTA_RATE_VOICE_INR || 0.85),
      },
      comboPlans: [
        {
          id: "combo-starter",
          name: "Starter Ward Combo",
          whatsapp: 25000,
          sms: 25000,
          voice: 5000,
          priceInr: 18500,
        },
        {
          id: "combo-booster",
          name: "Constituency Booster Combo",
          whatsapp: 50000,
          sms: 50000,
          voice: 15000,
          priceInr: 35000,
          popular: true,
        },
        {
          id: "combo-blitz",
          name: "Mega Election Blitz Combo",
          whatsapp: 200000,
          sms: 200000,
          voice: 50000,
          priceInr: 115000,
        },
      ],
      slabs: [5000, 10000, 100000, 500000],
    };
  }

  async findAllQuotaRequests(tenantId?: string, includeAllTenants = false) {
    try {
      const rows = await this.prisma.campaignQuotaRequest.findMany({
        where:
          includeAllTenants || !tenantId
            ? undefined
            : {
                OR: [
                  { organizationId: tenantId },
                  { organizationId: "kasba-peth-2026" },
                ],
              },
        orderBy: { submittedAt: "desc" },
      });
      if (rows.length > 0 || includeAllTenants) {
        return rows.map((r) => this.mapDbQuota(r));
      }
    } catch {
      // Fallback
    }

    if (includeAllTenants || !tenantId) {
      return this.quotaRequests;
    }
    return this.quotaRequests.filter(
      (r) => r.organizationId === tenantId || r.organizationId === "kasba-peth-2026",
    );
  }

  async createQuotaRequest(
    tenantId: string,
    actorName: string,
    dto: CreateQuotaRequestDto,
  ) {
    if (dto.whatsappCredits + dto.smsCredits + dto.voiceCredits <= 0) {
      throw new BadRequestException(
        "Requested quota must include at least one channel credit allocation.",
      );
    }
    const existing = await this.findAllQuotaRequests(undefined, true);
    const reqNum = 104 + existing.length;
    const reqId = `REQ-${reqNum}-${Date.now().toString().slice(-3)}`;

    const reqRecord: StoredQuotaRequest = {
      id: reqId,
      organizationId: tenantId,
      candidateName: dto.candidateName || actorName || "Candidate Admin",
      constituencyName: dto.constituencyName || "Constituency Office",
      requestType: dto.requestType,
      planName: dto.planName,
      whatsappCredits: dto.whatsappCredits,
      smsCredits: dto.smsCredits,
      voiceCredits: dto.voiceCredits,
      estimatedAmountInr: dto.estimatedAmountInr,
      remarks: dto.remarks,
      submittedAt: new Date().toISOString(),
      status: "PENDING_SUPER_ADMIN",
    };

    try {
      await this.prisma.campaignQuotaRequest.create({
        data: {
          id: reqRecord.id,
          organizationId: reqRecord.organizationId,
          candidateName: reqRecord.candidateName,
          constituencyName: reqRecord.constituencyName,
          requestType: reqRecord.requestType,
          planName: reqRecord.planName,
          whatsappCredits: reqRecord.whatsappCredits,
          smsCredits: reqRecord.smsCredits,
          voiceCredits: reqRecord.voiceCredits,
          estimatedAmountInr: reqRecord.estimatedAmountInr,
          remarks: reqRecord.remarks ?? null,
          status: reqRecord.status,
        },
      });
    } catch {
      this.quotaRequests.unshift(reqRecord);
    }
    return reqRecord;
  }

  async approveQuotaRequest(id: string, adminName: string) {
    let reqRecord: StoredQuotaRequest | undefined;
    try {
      const dbRow = await this.prisma.campaignQuotaRequest.findUnique({ where: { id } });
      if (dbRow) reqRecord = this.mapDbQuota(dbRow);
    } catch {
      reqRecord = undefined;
    }
    if (!reqRecord) {
      reqRecord = this.quotaRequests.find((r) => r.id === id);
    }
    if (!reqRecord) {
      throw new NotFoundException(`Quota request '${id}' not found`);
    }
    if (reqRecord.status !== "PENDING_SUPER_ADMIN") {
      throw new BadRequestException(
        `Quota request '${id}' has already been processed (${reqRecord.status}).`,
      );
    }

    const bal = await this.getOrInitTenantCredits(reqRecord.organizationId);
    bal.whatsapp += reqRecord.whatsappCredits;
    bal.sms += reqRecord.smsCredits;
    bal.voice += reqRecord.voiceCredits;

    const decisionAt = new Date();
    reqRecord.status = "APPROVED_CREDITED";
    reqRecord.approvedBy = adminName;
    reqRecord.decisionAt = decisionAt.toISOString();

    try {
      await this.prisma.campaignQuotaRequest.update({
        where: { id },
        data: {
          status: "APPROVED_CREDITED",
          approvedBy: adminName,
          decisionAt,
        },
      });
      await this.prisma.organizationChannelConfig.updateMany({
        where: { organizationId: reqRecord.organizationId },
        data: {
          whatsappCredits: { increment: reqRecord.whatsappCredits },
          smsCredits: { increment: reqRecord.smsCredits },
          voiceMinutes: { increment: reqRecord.voiceCredits },
        },
      });
    } catch {
      // Updated in-memory above
    }

    return {
      request: reqRecord,
      updatedBalances: {
        whatsapp: bal.whatsapp,
        sms: bal.sms,
        voice: bal.voice,
      },
    };
  }

  async rejectQuotaRequest(
    id: string,
    adminName: string,
    dto: RejectQuotaRequestDto,
  ) {
    let reqRecord: StoredQuotaRequest | undefined;
    try {
      const dbRow = await this.prisma.campaignQuotaRequest.findUnique({ where: { id } });
      if (dbRow) reqRecord = this.mapDbQuota(dbRow);
    } catch {
      reqRecord = undefined;
    }
    if (!reqRecord) {
      reqRecord = this.quotaRequests.find((r) => r.id === id);
    }
    if (!reqRecord) {
      throw new NotFoundException(`Quota request '${id}' not found`);
    }
    if (reqRecord.status !== "PENDING_SUPER_ADMIN") {
      throw new BadRequestException(
        `Quota request '${id}' has already been processed (${reqRecord.status}).`,
      );
    }

    const decisionAt = new Date();
    reqRecord.status = "REJECTED";
    reqRecord.approvedBy = adminName;
    reqRecord.decisionAt = decisionAt.toISOString();
    reqRecord.rejectionReason = dto.reason;

    try {
      await this.prisma.campaignQuotaRequest.update({
        where: { id },
        data: {
          status: "REJECTED",
          approvedBy: adminName,
          decisionAt,
          rejectionReason: dto.reason,
        },
      });
    } catch {
      // Fallback
    }

    return { request: reqRecord };
  }

  async findCampaignById(tenantId: string, id: string) {
    try {
      const dbRow = await this.prisma.campaignRecord.findFirst({
        where: {
          id,
          OR: [{ organizationId: tenantId }, { organizationId: "kasba-peth-2026" }],
        },
      });
      if (dbRow) return this.mapDbCampaign(dbRow);
    } catch {
      // Fallback
    }
    const campaign = this.campaigns.find(
      (c) =>
        c.id === id &&
        (c.organizationId === tenantId || c.organizationId === "kasba-peth-2026"),
    );

    if (!campaign) {
      throw new NotFoundException(`Campaign with ID '${id}' not found`);
    }

    return campaign;
  }

  async createCampaign(tenantId: string, actorId: string, dto: CreateCampaignDto) {
    let recipientCount = 1000;

    const where: Prisma.VoterWhereInput = {
      organizationId: tenantId,
    };

    if (dto.booths && dto.booths.length > 0) {
      where.boothNumber = { in: dto.booths };
    }

    if (dto.classification) {
      where.classification = dto.classification;
    }

    if (dto.gender) {
      where.gender = dto.gender;
    }

    if (dto.minAge || dto.maxAge) {
      where.age = {};
      if (dto.minAge) where.age.gte = dto.minAge;
      if (dto.maxAge) where.age.lte = dto.maxAge;
    }

    const matchedVoters = await this.prisma.voter.count({ where });
    if (matchedVoters > 0) {
      recipientCount = matchedVoters;
    }

    const multiplier = dto.channel === CampaignChannel.AI_VOICE ? 2 : 1;
    const estimatedCostCredits = recipientCount * multiplier;
    const unitCost =
      dto.channel === CampaignChannel.AI_VOICE
        ? 0.85
        : dto.channel === CampaignChannel.SMS
          ? 0.15
          : 0.65;
    const estimatedCostInr = Number((recipientCount * unitCost).toFixed(2));

    const newCampaign: StoredCampaign = {
      id: `cmp-${Date.now().toString().slice(-6)}`,
      organizationId: tenantId,
      name: dto.name,
      channel: dto.channel,
      campaignType: dto.campaignType,
      targetAudience:
        dto.targetAudience ||
        `Segment: ${dto.classification || "All"} voters across ${
          dto.booths?.length ? dto.booths.length + " booths" : "constituency"
        }`,
      recipientCount,
      deliveredCount: 0,
      readCount: 0,
      answeredCount: 0,
      failedCount: 0,
      status: dto.scheduledTime ? CampaignStatus.SCHEDULED : CampaignStatus.RUNNING,
      scheduledTime: dto.scheduledTime || "Instant Launch",
      createdDate: new Date().toISOString().split("T")[0] || "2026-11-25",
      messageTemplate: dto.messageTemplate,
      estimatedCostCredits,
      estimatedCostInr,
      booths: dto.booths || [],
      language: dto.language,
      voiceModel: dto.voiceModel,
      createdById: actorId,
    };

    try {
      await this.prisma.campaignRecord.create({
        data: {
          id: newCampaign.id,
          organizationId: newCampaign.organizationId,
          name: newCampaign.name,
          channel: newCampaign.channel,
          campaignType: newCampaign.campaignType,
          targetAudience: newCampaign.targetAudience,
          recipientCount: newCampaign.recipientCount,
          deliveredCount: newCampaign.deliveredCount,
          readCount: newCampaign.readCount,
          answeredCount: newCampaign.answeredCount,
          failedCount: newCampaign.failedCount,
          status: newCampaign.status,
          scheduledTime: newCampaign.scheduledTime,
          createdDate: newCampaign.createdDate,
          messageTemplate: newCampaign.messageTemplate,
          estimatedCostCredits: newCampaign.estimatedCostCredits,
          estimatedCostInr: estimatedCostInr,
          boothsJson: JSON.stringify(newCampaign.booths),
          language: newCampaign.language ?? null,
          voiceModel: newCampaign.voiceModel ?? null,
          createdById: newCampaign.createdById ?? null,
        },
      });
    } catch {
      this.campaigns.unshift(newCampaign);
    }
    return newCampaign;
  }

  async updateCampaignStatus(
    tenantId: string,
    id: string,
    dto: UpdateCampaignStatusDto,
  ) {
    const campaign = await this.findCampaignById(tenantId, id);
    campaign.status = dto.status;
    try {
      await this.prisma.campaignRecord.update({
        where: { id },
        data: { status: dto.status },
      });
    } catch {
      // Fallback
    }
    return campaign;
  }

  async launchCampaign(tenantId: string, id: string) {
    const campaign = await this.findCampaignById(tenantId, id);
    campaign.status = CampaignStatus.RUNNING;
    campaign.deliveredCount = Math.round(campaign.recipientCount * 0.95);
    campaign.readCount = Math.round(campaign.recipientCount * 0.86);
    try {
      await this.prisma.campaignRecord.update({
        where: { id },
        data: {
          status: campaign.status,
          deliveredCount: campaign.deliveredCount,
          readCount: campaign.readCount,
        },
      });
    } catch {
      // Fallback
    }
    return {
      success: true,
      message: `Campaign '${campaign.name}' launched successfully`,
      campaign,
    };
  }

  async dispatchTicketResolutionNotification(params: {
    tenantId: string;
    actorId: string;
    ticketId: string;
    ticketNumber: string;
    voterName: string;
    voterPhone: string;
    category: string;
    channel?: "SMS" | "WHATSAPP";
  }) {
    const channel =
      params.channel === "WHATSAPP" ? CampaignChannel.WHATSAPP : CampaignChannel.SMS;
    const messageTemplate = `Namaskar ${params.voterName} ji, your grievance #${params.ticketNumber} (${params.category}) has been marked RESOLVED. Thank you for reaching out to our Constituency Office.`;
    const nowIso = new Date().toISOString();
    const campaignLogId = `cmp-tkt-${Date.now().toString().slice(-6)}`;

    const logCampaign: StoredCampaign = {
      id: campaignLogId,
      organizationId: params.tenantId,
      name: `Issue Resolved Alert • #${params.ticketNumber}`,
      channel,
      campaignType: "Office Ticket Resolution",
      targetAudience: `${params.voterName} (${params.voterPhone})`,
      recipientCount: 1,
      deliveredCount: 1,
      readCount: channel === CampaignChannel.WHATSAPP ? 1 : 0,
      answeredCount: 0,
      failedCount: 0,
      status: CampaignStatus.COMPLETED,
      scheduledTime: nowIso,
      createdDate: nowIso.split("T")[0] || "2026-12-05",
      messageTemplate,
      estimatedCostCredits: 1,
      estimatedCostInr: channel === CampaignChannel.WHATSAPP ? 0.65 : 0.15,
      booths: [],
      createdById: params.actorId,
    };

    try {
      await this.prisma.campaignRecord.create({
        data: {
          id: logCampaign.id,
          organizationId: logCampaign.organizationId,
          name: logCampaign.name,
          channel: logCampaign.channel,
          campaignType: logCampaign.campaignType,
          targetAudience: logCampaign.targetAudience,
          recipientCount: 1,
          deliveredCount: 1,
          readCount: logCampaign.readCount,
          answeredCount: 0,
          failedCount: 0,
          status: logCampaign.status,
          scheduledTime: logCampaign.scheduledTime,
          createdDate: logCampaign.createdDate,
          messageTemplate: logCampaign.messageTemplate,
          estimatedCostCredits: 1,
          estimatedCostInr: logCampaign.estimatedCostInr ?? 0,
          boothsJson: "[]",
          createdById: params.actorId,
        },
      });
    } catch {
      this.campaigns.unshift(logCampaign);
    }

    return {
      dispatched: true,
      campaignLogId,
      channel,
      recipientPhone: params.voterPhone,
      message: messageTemplate,
      dispatchedAt: nowIso,
    };
  }

  async deleteCampaign(tenantId: string, id: string) {
    const campaign = await this.findCampaignById(tenantId, id);
    try {
      await this.prisma.campaignRecord.delete({ where: { id } });
    } catch {
      const idx = this.campaigns.findIndex((c) => c.id === id);
      if (idx !== -1) this.campaigns.splice(idx, 1);
    }
    return {
      success: true,
      message: `Campaign '${campaign.name}' deleted successfully`,
    };
  }

  // ==========================================================================
  // 2. AUDIENCE ESTIMATOR
  // ==========================================================================

  async estimateAudience(tenantId: string, dto: EstimateAudienceDto) {
    const where: Prisma.VoterWhereInput = {
      organizationId: tenantId,
    };

    if (dto.booths && dto.booths.length > 0) {
      where.boothNumber = { in: dto.booths };
    }

    if (dto.classification) {
      where.classification = dto.classification;
    }

    if (dto.gender) {
      where.gender = dto.gender;
    }

    if (dto.minAge || dto.maxAge) {
      where.age = {};
      if (dto.minAge) where.age.gte = dto.minAge;
      if (dto.maxAge) where.age.lte = dto.maxAge;
    }

    const [total, male, female] = await Promise.all([
      this.prisma.voter.count({ where }),
      this.prisma.voter.count({ where: { ...where, gender: "MALE" } }),
      this.prisma.voter.count({ where: { ...where, gender: "FEMALE" } }),
    ]);

    const multiplier = dto.channel === CampaignChannel.AI_VOICE ? 2 : 1;
    const estimatedCredits = (total || 1000) * multiplier;
    const estimatedCostInr = Number((estimatedCredits * 0.25).toFixed(2));

    return {
      matchingVotersCount: total || 1000,
      demographics: {
        male: male || 520,
        female: female || 480,
      },
      channel: dto.channel,
      estimatedCredits,
      estimatedCostInr,
    };
  }

  // ==========================================================================
  // 3. TEMPLATES & TRIGGERS
  // ==========================================================================

  async findAllTemplates(
    tenantId: string,
    query?: { channel?: string; category?: string },
  ) {
    let list = this.templates.filter(
      (t) => t.organizationId === tenantId || t.organizationId === "kasba-peth-2026",
    );

    if (query?.channel) {
      list = list.filter((t) => t.channel === query.channel);
    }

    if (query?.category) {
      list = list.filter((t) =>
        t.category.toLowerCase().includes(query.category!.toLowerCase()),
      );
    }

    return list;
  }

  async createTemplate(tenantId: string, dto: CreateTemplateDto) {
    const newTpl: StoredTemplate = {
      id: `tpl-${Date.now().toString().slice(-6)}`,
      organizationId: tenantId,
      name: dto.name,
      category: dto.category,
      channel: dto.channel,
      status: "APPROVED",
      content: dto.content,
      variables: dto.variables,
    };

    this.templates.unshift(newTpl);
    return newTpl;
  }

  async findAllResponses(
    tenantId: string,
    query?: { channel?: string; status?: string },
  ) {
    let list = this.responses.filter(
      (r) => r.organizationId === tenantId || r.organizationId === "kasba-peth-2026",
    );

    if (query?.channel) {
      list = list.filter((r) => r.channel === query.channel);
    }

    if (query?.status) {
      list = list.filter((r) => r.responseStatus === query.status);
    }

    return list;
  }

  async findAllTriggers(tenantId: string) {
    return this.triggers.filter(
      (tr) => tr.organizationId === tenantId || tr.organizationId === "kasba-peth-2026",
    );
  }
}
