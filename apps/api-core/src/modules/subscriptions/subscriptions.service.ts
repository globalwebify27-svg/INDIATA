import { reviewedCandidate } from "../../common/utils/candidate-review.util";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PlanType } from "@prisma/client";
import type { AuthenticatedUser } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";
import type {
  SubmitSubscriptionRequestDto,
  DecideSubscriptionRequestDto,
  UpdatePartnerStoreConfigDto,
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
} from "./subscriptions.dto";

const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    code: "TRIAL_5D",
    name: "Demo Trial (5 Days)",
    category: "TRIAL",
    planType: PlanType.TRIAL_5D,
    durationDays: 5,
    priceInr: 0,
    maxKaryakartas: 10,
    aiIncluded: false,
    aiCreditsPool: 0,
    aiSeatsLimit: 0,
    features: ["10 Karyakartas", "Sample Roll Preview", "Digital Slip Demo"],
    isPopular: false,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: "OFFICE_1M",
    name: "Office 1 Month Standard",
    category: "OFFICE",
    planType: PlanType.OFFICE_1M,
    durationDays: 30,
    priceInr: 15000,
    maxKaryakartas: 50,
    aiIncluded: false,
    aiCreditsPool: 0,
    aiSeatsLimit: 0,
    features: ["50 Karyakartas", "Constituency Office CRM", "Ticket Tracking"],
    isPopular: false,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: "OFFICE_6M",
    name: "Office 6 Months Growth",
    category: "OFFICE",
    planType: PlanType.OFFICE_6M,
    durationDays: 180,
    priceInr: 75000,
    maxKaryakartas: 150,
    aiIncluded: false,
    aiCreditsPool: 0,
    aiSeatsLimit: 0,
    features: ["150 Karyakartas", "WhatsApp & SMS Gateways", "Beneficiary Schemes"],
    isPopular: false,
    isActive: true,
    sortOrder: 3,
  },
  {
    code: "OFFICE_12M",
    name: "Office 12 Months Annual (AI)",
    category: "OFFICE",
    planType: PlanType.OFFICE_12M,
    durationDays: 365,
    priceInr: 140000,
    maxKaryakartas: 250,
    aiIncluded: true,
    aiCreditsPool: 150000,
    aiSeatsLimit: 10,
    features: ["250 Karyakartas", "AI Mode Included (10 Seats)", "Full CRM & Surveys"],
    isPopular: false,
    isActive: true,
    sortOrder: 4,
  },
  {
    code: "ELECTION_CORP",
    name: "Municipal Election Suite",
    category: "ELECTION",
    planType: PlanType.ELECTION_MODULE,
    durationDays: 90,
    priceInr: 95000,
    maxKaryakartas: 250,
    aiIncluded: false,
    aiCreditsPool: 0,
    aiSeatsLimit: 0,
    features: ["250 Karyakartas", "Thermal & Digital Voter Slips", "Turnout War Room"],
    isPopular: false,
    isActive: true,
    sortOrder: 5,
  },
  {
    code: "ELECTION_ASSM",
    name: "Assembly Election Pro (AI)",
    category: "ELECTION",
    planType: PlanType.ELECTION_MODULE,
    durationDays: 180,
    priceInr: 250000,
    maxKaryakartas: 500,
    aiIncluded: true,
    aiCreditsPool: 300000,
    aiSeatsLimit: 25,
    features: ["500 Karyakartas", "AI Mode Included (25 Seats)", "AI Voice Calling + Booth Ops"],
    isPopular: true,
    isActive: true,
    sortOrder: 6,
  },
  {
    code: "ELECTION_LOK",
    name: "Lok Sabha Supreme Enterprise",
    category: "ELECTION",
    planType: PlanType.ELECTION_MODULE,
    durationDays: 365,
    priceInr: 550000,
    maxKaryakartas: 2000,
    aiIncluded: true,
    aiCreditsPool: 1000000,
    aiSeatsLimit: 75,
    features: ["2,000 Karyakartas", "AI Mode Enterprise (75 Seats)", "Dedicated Multi-Booth Ops"],
    isPopular: false,
    isActive: true,
    sortOrder: 7,
  },
];

const DEFAULT_PARTNER_STORE_CONFIG = {
  id: "default",
  storeBaseUrl: "https://store.indiata.app",
  evmDemoUrl: "https://store.indiata.app/products/evm-demo-machine",
  voterKioskUrl: "https://store.indiata.app/products/voter-search-kiosk",
  merchandiseUrl: "https://store.indiata.app/products/campaign-merchandise-kits",
  printerOrderPhone: "+91 98220 99000",
};

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolvePlanType(dto: SubmitSubscriptionRequestDto): PlanType {
    if (dto.planType) return dto.planType;
    if (dto.module === "ELECTION") return PlanType.ELECTION_MODULE;
    if (dto.durationMonths === 1) return PlanType.OFFICE_1M;
    return PlanType.OFFICE_12M;
  }

  async getCurrentRequest(user: AuthenticatedUser) {
    if (user.role === "DISTRIBUTOR" && !user.distributorId) return { currentRequest: null };
    const whereClause = user.role === "DISTRIBUTOR"
      ? { distributorId: user.distributorId }
      : user.organizationId ? { organizationId: user.organizationId } : undefined;

    const latest = await this.prisma.subscriptionRequest.findFirst({
      where: whereClause,
      orderBy: { createdAt: "desc" },
    });

    return { currentRequest: latest };
  }

  async submitRequest(
    user: AuthenticatedUser,
    dto: SubmitSubscriptionRequestDto,
  ) {
    const year = new Date().getFullYear();
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const referenceId = `REQ-IND-${year}-${randomSuffix}`;
    const planType = this.resolvePlanType(dto);

    let distributorId = dto.distributorId ?? null;
    let distributorName = dto.distributorName ?? null;
    if (user.organizationId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: user.organizationId },
        include: { distributor: true },
      });
      if (user.role !== "SUPER_ADMIN" && distributorId && distributorId !== org?.distributor?.id) {
        throw new ForbiddenException("Distributor outside this organization.");
      }
      if (org?.distributor) {
        distributorId = org.distributor.id;
        distributorName = org.distributor.companyName;
      }
    }

    const created = await this.prisma.subscriptionRequest.create({
      data: {
        referenceId,
        organizationId: user.organizationId,
        candidateName: dto.candidateName.trim(),
        partyName: dto.partyName.trim(),
        state: dto.state.trim(),
        electionType: dto.electionType.trim(),
        constituency: dto.constituency.trim(),
        module: dto.module,
        planName: dto.planName.trim(),
        planType,
        durationLabel: dto.durationLabel.trim(),
        durationMonths: dto.durationMonths ?? null,
        hasAiMode: dto.hasAiMode,
        distributorId,
        distributorName,
        referralCode: dto.referralCode?.trim() || null,
        status: "PENDING",
      },
    });

    return created;
  }

  async listAdminRequests() {
    return this.prisma.subscriptionRequest.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  async decideRequest(
    requestId: string,
    adminUser: AuthenticatedUser,
    dto: DecideSubscriptionRequestDto,
  ) {
    const existing = await this.prisma.subscriptionRequest.findUnique({
      where: { id: requestId },
    });

    if (!existing) {
      throw new NotFoundException(`Subscription request ${requestId} not found`);
    }
    if (existing.status !== "PENDING") {
      throw new BadRequestException(
        `Request ${existing.referenceId} is already ${existing.status}`,
      );
    }

    const nextStatus = dto.decision === "APPROVE" ? "ACTIVE" : "DECLINED";

    return this.prisma.$transaction(async (tx) => {
      const updatedReq = await tx.subscriptionRequest.update({
        where: { id: requestId },
        data: {
          status: nextStatus,
          decisionReason: dto.reason?.trim() || null,
          reviewedBy: adminUser.name || "Super Admin",
          reviewedAt: new Date(),
        },
      });

      if (dto.decision === "APPROVE" && existing.organizationId) {
        await tx.organization.update({
          where: { id: existing.organizationId, ...reviewedCandidate },
          data: {
            status: "ACTIVE",
            planType: existing.planType,
            hasAiMode: existing.hasAiMode,
            state: existing.state,
            electionType: existing.electionType,
            constituencyName: existing.constituency,
          },
        });
      }

      return updatedReq;
    });
  }

  async listDistributorReferredRequests(user: AuthenticatedUser) {
    const distributorId = user.distributorId;
    if (!distributorId) return [];

    // Strict read-only projection scoped exclusively to referred requests
    return this.prisma.subscriptionRequest.findMany({
      where: { distributorId },
      select: {
        id: true,
        referenceId: true,
        candidateName: true,
        partyName: true,
        state: true,
        electionType: true,
        constituency: true,
        module: true,
        planName: true,
        durationLabel: true,
        hasAiMode: true,
        referralCode: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getStoreConfig() {
    const config = await this.prisma.partnerStoreConfig.findUnique({
      where: { id: "default" },
    });
    return config ?? DEFAULT_PARTNER_STORE_CONFIG;
  }

  async updateStoreConfig(
    adminUser: AuthenticatedUser,
    dto: UpdatePartnerStoreConfigDto,
  ) {
    return this.prisma.partnerStoreConfig.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        storeBaseUrl: dto.storeBaseUrl.trim(),
        evmDemoUrl: dto.evmDemoUrl.trim(),
        voterKioskUrl: dto.voterKioskUrl.trim(),
        merchandiseUrl: dto.merchandiseUrl.trim(),
        printerOrderPhone: dto.printerOrderPhone.trim(),
        updatedBy: adminUser.name || "Super Admin",
      },
      update: {
        storeBaseUrl: dto.storeBaseUrl.trim(),
        evmDemoUrl: dto.evmDemoUrl.trim(),
        voterKioskUrl: dto.voterKioskUrl.trim(),
        merchandiseUrl: dto.merchandiseUrl.trim(),
        printerOrderPhone: dto.printerOrderPhone.trim(),
        updatedBy: adminUser.name || "Super Admin",
      },
    });
  }

  private mapPlanRow(p: any) {
    let features: string[] = [];
    try {
      const parsed = JSON.parse(p.featuresJson || "[]");
      if (Array.isArray(parsed)) features = parsed.map(String);
    } catch {
      features = [];
    }
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      category: p.category,
      planType: p.planType,
      durationDays: p.durationDays,
      priceInr: Number(p.priceInr || 0),
      maxKaryakartas: p.maxKaryakartas,
      aiIncluded: Boolean(p.aiIncluded),
      aiCreditsPool: p.aiCreditsPool,
      aiSeatsLimit: p.aiSeatsLimit,
      features,
      isPopular: Boolean(p.isPopular),
      isActive: Boolean(p.isActive),
      sortOrder: p.sortOrder,
    };
  }

  async listPlans() {
    const count = await this.prisma.subscriptionPlan.count().catch(() => -1);
    if (count === 0) {
      for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
        await this.prisma.subscriptionPlan.upsert({
          where: { code: p.code },
          create: {
            code: p.code,
            name: p.name,
            category: p.category,
            planType: p.planType,
            durationDays: p.durationDays,
            priceInr: p.priceInr,
            maxKaryakartas: p.maxKaryakartas,
            aiIncluded: p.aiIncluded,
            aiCreditsPool: p.aiCreditsPool,
            aiSeatsLimit: p.aiSeatsLimit,
            featuresJson: JSON.stringify(p.features),
            isPopular: p.isPopular,
            isActive: p.isActive,
            sortOrder: p.sortOrder,
          },
          update: {},
        });
      }
    }
    if (count === -1) {
      return DEFAULT_SUBSCRIPTION_PLANS.map((p, idx) => ({
        id: `default-${idx + 1}`,
        ...p,
      }));
    }
    const rows = await this.prisma.subscriptionPlan.findMany({
      orderBy: [{ sortOrder: "asc" }, { priceInr: "asc" }],
    });
    return rows.map((r) => this.mapPlanRow(r));
  }

  async createPlan(dto: CreateSubscriptionPlanDto) {
    const rawCode =
      dto.code ||
      `${dto.category}_${dto.name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .slice(0, 16)}_${Date.now().toString().slice(-3)}`;

    const created = await this.prisma.subscriptionPlan.create({
      data: {
        code: rawCode,
        name: dto.name,
        category: dto.category,
        planType: dto.planType,
        durationDays: dto.durationDays,
        priceInr: dto.priceInr,
        maxKaryakartas: dto.maxKaryakartas,
        aiIncluded: dto.aiIncluded,
        aiCreditsPool: dto.aiIncluded ? dto.aiCreditsPool : 0,
        aiSeatsLimit: dto.aiIncluded ? dto.aiSeatsLimit : 0,
        featuresJson: JSON.stringify(dto.features || []),
        isPopular: dto.isPopular,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
    return this.mapPlanRow(created);
  }

  async updatePlan(id: string, dto: UpdateSubscriptionPlanDto) {
    const existing = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Subscription plan '${id}' not found.`);

    const nextAi =
      dto.aiIncluded !== undefined ? dto.aiIncluded : existing.aiIncluded;
    const updated = await this.prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.planType !== undefined ? { planType: dto.planType } : {}),
        ...(dto.durationDays !== undefined ? { durationDays: dto.durationDays } : {}),
        ...(dto.priceInr !== undefined ? { priceInr: dto.priceInr } : {}),
        ...(dto.maxKaryakartas !== undefined ? { maxKaryakartas: dto.maxKaryakartas } : {}),
        ...(dto.aiIncluded !== undefined ? { aiIncluded: dto.aiIncluded } : {}),
        ...(dto.aiCreditsPool !== undefined
          ? { aiCreditsPool: nextAi ? dto.aiCreditsPool : 0 }
          : {}),
        ...(dto.aiSeatsLimit !== undefined
          ? { aiSeatsLimit: nextAi ? dto.aiSeatsLimit : 0 }
          : {}),
        ...(dto.features !== undefined
          ? { featuresJson: JSON.stringify(dto.features) }
          : {}),
        ...(dto.isPopular !== undefined ? { isPopular: dto.isPopular } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
    return this.mapPlanRow(updated);
  }

  async deletePlan(id: string) {
    const existing = await this.prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Subscription plan '${id}' not found.`);
    await this.prisma.subscriptionPlan.delete({ where: { id } });
    return { deleted: true, id };
  }
}
