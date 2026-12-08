import {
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
} from "./subscriptions.dto";

const DEFAULT_PARTNER_STORE_CONFIG = {
  id: "default",
  storeBaseUrl: "https://store.indata.app",
  evmDemoUrl: "https://store.indata.app/products/evm-demo-machine",
  voterKioskUrl: "https://store.indata.app/products/voter-search-kiosk",
  merchandiseUrl: "https://store.indata.app/products/campaign-merchandise-kits",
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
    const whereClause = user.organizationId
      ? { organizationId: user.organizationId }
      : undefined;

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
    if (!distributorId && user.organizationId) {
      const org = await this.prisma.organization.findUnique({
        where: { id: user.organizationId },
        include: { distributor: true },
      });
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
          where: { id: existing.organizationId },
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
    let distributorId = user.distributorId ?? null;
    if (!distributorId) {
      const dist = await this.prisma.distributor.findFirst({
        where: {
          OR: [
            { userId: user.id },
            ...(user.email ? [{ email: user.email }] : []),
            ...(user.phone ? [{ phone: user.phone }] : []),
          ],
        },
      });
      distributorId = dist?.id ?? null;
    }

    if (!distributorId) {
      return [];
    }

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
}
