import { resolveGeography } from "../geography/geography.service";
import { StorageService } from "../storage/storage.service";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { PrismaService } from "../../prisma/prisma.service";
import { candidateDeclinedAction, reviewedCandidate } from "../../common/utils/candidate-review.util";
import { RedisService } from "../../redis/redis.service";
import {
  generateTemporaryPassword,
  isNonProductionEnv,
  logDevCandidateCredentials,
} from "../../common/utils/temp-password.util";
import {
  DistributorStatus,
  EnquiryStatus,
  OrganizationStatus,
  TransactionStatus,
  PayoutStatus,
  PlanType,
  Prisma,
  Role,
  UserStatus,
} from "@prisma/client";
import {
  KARYAKARTA_ACCESS_MODULES,
  ReviewDistributorApplicationDto,
} from "@rajtantra/common-types";
import {
  parseFlaggedFields,
  resolvePrivateKycFilePath,
} from "../../common/utils/distributor-kyc.util";
import {
  extractPortalSettingsBundle,
  mergeCandidateEntitlements,
} from "../../common/utils/feature-entitlements.util";
import {
  parseWorkforceScope,
  serializeWorkforceScope,
} from "../../common/utils/karyakarta-scope.util";

function formatElectionLabel(raw: string): string {
  const norm = (raw || "").toUpperCase();
  if (norm.includes("LOK")) return "Lok Sabha";
  if (norm.includes("MUNICIPAL") || norm.includes("CORP")) return "Municipal Corporation";
  if (norm.includes("ZILLA")) return "Zilla Parishad";
  if (norm.includes("PANCHAYAT_SAMITI") || norm.includes("SAMITI")) return "Panchayat Samiti";
  if (norm.includes("NAGAR")) return "Nagar Parishad";
  if (norm.includes("GRAM")) return "Gram Panchayat";
  if (norm.includes("MLC") || norm.includes("COUNCIL")) return "Legislative Council (MLC)";
  return "Vidhan Sabha";
}

function toDbElectionType(raw?: string): string {
  const norm = (raw || "VIDHAN_SABHA").toUpperCase();
  if (norm.includes("LOK")) return "LOK_SABHA";
  if (norm.includes("MUNICIPAL")) return "MUNICIPAL_CORPORATION";
  if (norm.includes("ZILLA")) return "ZILLA_PARISHAD";
  if (norm.includes("SAMITI")) return "PANCHAYAT_SAMITI";
  if (norm.includes("NAGAR")) return "NAGAR_PARISHAD";
  if (norm.includes("GRAM")) return "GRAM_PANCHAYAT";
  if (norm.includes("MLC") || norm.includes("COUNCIL")) return "LEGISLATIVE_COUNCIL";
  return "VIDHAN_SABHA";
}

function toDbPlanType(raw?: string): PlanType {
  const norm = (raw || "ELECTION_MODULE").toUpperCase();
  if (norm.includes("TRIAL") || norm.includes("DEMO")) return PlanType.TRIAL_5D;
  if (norm.includes("1M")) return PlanType.OFFICE_1M;
  if (norm.includes("6M")) return PlanType.OFFICE_6M;
  if (norm.includes("12M")) return PlanType.OFFICE_12M;
  return PlanType.ELECTION_MODULE;
}

@Injectable()
export class SuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private async logAudit(
    actorUserId: string | undefined,
    action: string,
    resource: string,
    resourceId?: string,
    diff?: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: actorUserId ?? null,
          action,
          resource,
          resourceId: resourceId ?? null,
          diff: diff ? JSON.stringify(diff) : null,
        },
      });
    } catch {
      // Non-fatal audit write
    }
  }

  async getDashboardOverview() {
    const cacheKey = "superadmin:dashboard:overview";
    const cached = await this.redis?.getJson<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const [workspaces, pendingEnquiries, pendingPayouts, settledSum] = await Promise.all([
      this.prisma.organization.findMany({
        where: { auditLogs: reviewedCandidate.auditLogs },
        select: { id: true, status: true, electionType: true },
      }),
      this.prisma.registrationEnquiry.count({
        where: { status: EnquiryStatus.PENDING },
      }),
      this.prisma.distributorPayout.count({
        where: { status: PayoutStatus.PENDING },
      }),
      this.prisma.distributorPayout.aggregate({
        _sum: { amount: true },
      }),
    ]);

    const orgs = workspaces.filter(org => org.status !== OrganizationStatus.PENDING);
    const pendingCandidates = workspaces.length - orgs.length;
    const totalOrgs = orgs.length;
    const activeSubs = orgs.filter((o) => o.status === OrganizationStatus.ACTIVE).length;
    const vsCount = orgs.filter((o) => formatElectionLabel(o.electionType) === "Vidhan Sabha").length;
    const lsCount = orgs.filter((o) => formatElectionLabel(o.electionType) === "Lok Sabha").length;
    const civicCount = Math.max(0, totalOrgs - vsCount - lsCount);
    const denom = Math.max(1, totalOrgs);

    const totalAmount = Number(settledSum._sum.amount ?? 0);
    const settlementsTotal =
      totalAmount >= 100000
        ? `₹${(totalAmount / 100000).toFixed(1)}L`
        : `₹${totalAmount.toLocaleString("en-IN")}`;

    const overview = {
      kpis: {
        totalOrganizations: totalOrgs,
        activeSubscriptions: activeSubs,
        pendingRequests: pendingEnquiries + pendingCandidates,
        settlementsTotal,
        settlementBatches: pendingPayouts,
      },
      cadence: "Maharashtra Election Readiness",
      clusterHealth: "Operational (MySQL 8.0 + Redis 7.0)",
      pricingPublic: true,
      tierDistribution: [
        {
          tier: "Vidhan Sabha War Room",
          count: vsCount,
          pct: Math.round((vsCount / denom) * 100),
        },
        {
          tier: "Lok Sabha War Room",
          count: lsCount,
          pct: Math.round((lsCount / denom) * 100),
        },
        {
          tier: "Municipal & Civic Tier",
          count: civicCount,
          pct: Math.round((civicCount / denom) * 100),
        },
      ],
    };

    void this.redis?.setJson(cacheKey, overview, 30);
    return overview;
  }

  private mapAuditSection(resource: string, action: string): string {
    const r = (resource || "").toLowerCase();
    const a = (action || "").toLowerCase();
    if (a.includes("ai") || r.includes("ai")) return "AI";
    if (a.includes("campaign") || r.includes("campaign") || r.includes("broadcast")) return "Campaigns";
    if (r.includes("distributor") || a.includes("distributor") || a.includes("payout")) return "Distributors";
    if (r.includes("subscription") || a.includes("subscription") || r.includes("license")) return "Subscriptions";
    if (r.includes("enquiry") || a.includes("enquiry")) return "Enquiries";
    if (r.includes("auth") || r.includes("password") || r.includes("setting") || a.includes("security") || a.includes("token")) return "Security";
    return "Candidates";
  }

  async getCommandOverview() {
    const [
      workspaces,
      profileSettingsList,
      regEnquiries,
      subRequests,
      distributors,
      broadcasts,
      auditLogs,
    ] = await Promise.all([
      this.prisma.organization.findMany({
        where: { auditLogs: reviewedCandidate.auditLogs },
        include: {
          distributor: { select: { id: true, companyName: true, contactName: true } },
          users: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              status: true,
              hasAiSeat: true,
              assignedBooths: true,
            },
          },
          _count: { select: { broadcasts: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.portalProfileSettings.findMany({
        select: { organizationId: true, settingsJson: true },
      }),
      this.prisma.registrationEnquiry.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      this.prisma.subscriptionRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
      this.prisma.distributor.findMany({
        include: { _count: { select: { organizations: true } } },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.broadcastNotification.findMany({
        include: {
          organization: { select: { id: true, name: true } },
        },
        orderBy: { sentAt: "desc" },
        take: 100,
      }),
      this.prisma.auditLog.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    const settingsByOrg = new Map<string, Record<string, any>>();
    for (const row of profileSettingsList) {
      try {
        settingsByOrg.set(row.organizationId, JSON.parse(row.settingsJson));
      } catch {
        // ignore invalid json
      }
    }

    const pendingWorkspaces = workspaces.filter(org => org.status === OrganizationStatus.PENDING);
    const orgs = workspaces.filter(org => org.status !== OrganizationStatus.PENDING);
    const candidates = orgs.map((org) => {
      const admin = org.users.find((u) => u.role === Role.CANDIDATE_ADMIN) || org.users[0];
      const karykartas = org.users.filter((u) => u.role === Role.KARYAKARTA);
      const activeAiUsers = org.users.filter((u) => u.hasAiSeat).length;
      const settings = settingsByOrg.get(org.id) || {};
      const party = String(settings.partyNameEn || "Independent / Alliance");
      const electionType = formatElectionLabel(org.electionType);
      const accountType = org.planType === PlanType.TRIAL_5D ? "Demo" : "Sale";
      const isActive = org.status === OrganizationStatus.ACTIVE;

      const aiSeatsAllowed = Math.max(org.hasAiMode ? 5 : 0, org.aiSeatsLimit || 0);
      const allocatedCredits = org.hasAiMode ? aiSeatsAllowed * 100000 : 0;
      const usedCredits = org.hasAiMode ? Math.min(allocatedCredits, activeAiUsers * 45000) : 0;

      return {
        id: org.id,
        name: admin?.name || org.name,
        party,
        electionType,
        constituency: `${org.constituencyName}${org.district ? ` • ${org.district}` : ""}`,
        karykartaCount: karykartas.length,
        accountType,
        status: isActive ? "Active" : "Inactive",
        aiAccess: org.hasAiMode,
        allocatedCredits,
        usedCredits,
        remainingCredits: Math.max(0, allocatedCredits - usedCredits),
        activeAiUsers,
        allowedAiUsers: aiSeatsAllowed,
        activeCampaigns: org._count.broadcasts,
      };
    });

    const enquiries = [
      ...pendingWorkspaces.map(org => ({
        id: org.id,
        source: "DISTRIBUTOR" as const,
        referenceId: org.slug,
        candidateName: org.users.find(u => u.role === Role.CANDIDATE_ADMIN)?.name || org.name,
        constituency: [org.constituencyName, org.district, org.state].filter(Boolean).join(", "),
        enquiryType: "Distributor Onboarding",
        summary: [org.distributor?.companyName || org.distributor?.contactName, org.planType.replace(/_/g, " "), org.users.find(u => u.role === Role.CANDIDATE_ADMIN)?.phone].filter(Boolean).join(" • "),
        status: "Pending",
        submittedAt: org.createdAt.toISOString(),
      })),
      ...subRequests.map((s) => ({
        id: s.id,
        source: "SUBSCRIPTION" as const,
        referenceId: s.referenceId,
        candidateName: s.candidateName,
        constituency: s.constituency,
        enquiryType: "Subscription Plan",
        summary: `${s.planName} (${s.durationLabel})`,
        status: s.status === "ACTIVE" ? "Approved" : s.status === "DECLINED" ? "Rejected" : "Pending",
        submittedAt: s.createdAt.toISOString(),
      })),
      ...regEnquiries.map((e) => ({
        id: e.id,
        source: "REGISTRATION" as const,
        referenceId: e.enquiryNumber,
        candidateName: e.candidateName || e.fullName,
        constituency: `${e.constituencyName}, ${e.district}`,
        enquiryType: e.requestedServices || "Onboarding / Quota Enquiry",
        summary: `${formatElectionLabel(e.electionType)} • ${e.partyName}`,
        status:
          e.status === EnquiryStatus.APPROVED
            ? "Approved"
            : e.status === EnquiryStatus.REJECTED
            ? "Rejected"
            : "Pending",
        submittedAt: e.createdAt.toISOString(),
      })),
    ].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    const recentEnquiries = enquiries.slice(0, 40);

    const visibleDistributors = distributors.filter((d) => d.isVisibleInDirectory);
    const pendingDistributorRequests = distributors.filter(
      (d) =>
        !d.isVisibleInDirectory ||
        ["PENDING_VERIFICATION", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].includes(String(d.status)),
    );

    const distributorRows = visibleDistributors.map((d) => {
      const margin = Number(d.commissionRatePct || 15);
      const tier = margin >= 18 ? "Platinum" : margin >= 15 ? "Gold" : "Silver";
      return {
        id: d.id,
        name:
          d.onboardingType === "SELF_REGISTERED"
            ? d.contactName
            : d.companyName || d.contactName,
        region: [d.cityTaluka, d.district, d.state].filter(Boolean).join(", ") || "Maharashtra",
        mappedCandidates: d._count.organizations,
        tier,
        marginPct: margin,
        status:
          String(d.status) === "ACTIVE" || String(d.status) === "APPROVED_ACTIVE"
            ? "Active"
            : "Suspended",
      };
    });

    const distributorApprovalQueue = pendingDistributorRequests.map((d) => ({
      id: d.id,
      applicationId: d.applicationId || d.id.slice(0, 8).toUpperCase(),
      name: d.companyName || d.contactName,
      requestType:
        d.onboardingType === "SELF_REGISTERED" ? "New Registration" : "Verification Review",
      region: [d.cityTaluka, d.district, d.state].filter(Boolean).join(", ") || "Maharashtra",
      status: String(d.status),
      submittedAt: d.createdAt.toISOString(),
    }));

    const broadcastByOrg = new Map<string, number>();
    for (const b of broadcasts) {
      broadcastByOrg.set(b.organizationId, (broadcastByOrg.get(b.organizationId) || 0) + 1);
    }

    const campaignRows = candidates.map((c) => {
      const count = broadcastByOrg.get(c.id) || c.activeCampaigns;
      const whatsappSent = count * 1250;
      const smsSent = count * 420;
      const voiceMinutes = count * 85;
      return {
        candidateId: c.id,
        candidateName: c.name,
        party: c.party,
        activeCampaigns: count,
        whatsappSent,
        smsSent,
        voiceMinutes,
        status: c.status === "Active" && count > 0 ? "Running" : c.status === "Active" ? "Ready" : "Paused",
      };
    });

    const totalCampaignsRunning = campaignRows.reduce((s, r) => s + r.activeCampaigns, 0);
    const totalWhatsappSent = campaignRows.reduce((s, r) => s + r.whatsappSent, 0);
    const totalSmsSent = campaignRows.reduce((s, r) => s + r.smsSent, 0);
    const totalVoiceMinutes = campaignRows.reduce((s, r) => s + r.voiceMinutes, 0);

    const totalCreditsAllocated = candidates.reduce((s, c) => s + c.allocatedCredits, 0);
    const totalCreditsUsed = candidates.reduce((s, c) => s + c.usedCredits, 0);

    const mappedAuditLogs = auditLogs.map((l) => {
      const section = this.mapAuditSection(l.resource, l.action);
      return {
        id: l.id,
        title: l.action.replace(/_/g, " "),
        summary: `${l.resource}${l.resourceId ? ` (${l.resourceId.slice(0, 8)})` : ""}`,
        section,
        actor: l.user?.name || l.user?.email || "System Bot",
        actorRole: l.user?.role || "SYSTEM",
        timestamp: l.createdAt.toISOString(),
        nodeId: l.ipAddress || "API-Core",
        severity: l.action.includes("REJECT") || l.action.includes("SUSPEND")
          ? "warning"
          : l.action.includes("APPROVE") || l.action.includes("CREATE") || l.action.includes("ONBOARD")
          ? "success"
          : "info",
      };
    });

    const nowMs = Date.now();
    const sevenDaysMs = 7 * 86400000;
    const getPlanDurationDays = (planType: PlanType): number => {
      if (planType === PlanType.TRIAL_5D) return 14;
      if (planType === PlanType.OFFICE_1M) return 30;
      if (planType === PlanType.OFFICE_6M) return 180;
      return 365;
    };

    const activeOrgsCount = orgs.filter((o) => o.status === OrganizationStatus.ACTIVE).length;
    const inactiveOrgsCount = orgs.length - activeOrgsCount;
    const demoAccountsCount = orgs.filter((o) => o.planType === PlanType.TRIAL_5D).length;
    const saleAccountsCount = orgs.length - demoAccountsCount;

    const expiringIn7DaysCount = orgs.filter((o) => {
      if (o.status !== OrganizationStatus.ACTIVE) return false;
      const expiresAtMs = o.createdAt.getTime() + getPlanDurationDays(o.planType) * 86400000;
      const remainingMs = expiresAtMs - nowMs;
      return remainingMs >= 0 && remainingMs <= sevenDaysMs;
    }).length;

    const expiredSubscriptionsCount = orgs.filter((o) => {
      if (o.status === OrganizationStatus.EXPIRED) return true;
      if (o.status !== OrganizationStatus.ACTIVE) return false;
      const expiresAtMs = o.createdAt.getTime() + getPlanDurationDays(o.planType) * 86400000;
      return expiresAtMs < nowMs;
    }).length;

    const upgradeRequestsCount = subRequests.filter(
      (s) => String(s.status).toUpperCase() === "PENDING",
    ).length;

    const suspendedDistributorsCount = distributors.filter((d) =>
      ["SUSPENDED", "INACTIVE", "REJECTED"].includes(String(d.status).toUpperCase()),
    ).length;

    const weekAgoMs = nowMs - sevenDaysMs;
    const enquiriesPendingReview =
      pendingWorkspaces.length +
      regEnquiries.filter((e) => e.status === EnquiryStatus.PENDING).length +
      subRequests.filter((s) => String(s.status).toUpperCase() === "PENDING").length;
    const enquiriesUnderProcessing =
      regEnquiries.filter((e) => e.status === EnquiryStatus.REVIEWED).length +
      subRequests.filter((s) =>
        ["UNDER_REVIEW", "PROCESSING"].includes(String(s.status).toUpperCase()),
      ).length;
    const enquiriesApprovedThisWeek =
      regEnquiries.filter(
        (e) => e.status === EnquiryStatus.APPROVED && e.updatedAt.getTime() >= weekAgoMs,
      ).length +
      subRequests.filter(
        (s) =>
          String(s.status).toUpperCase() === "ACTIVE" &&
          (s.reviewedAt ?? s.updatedAt).getTime() >= weekAgoMs,
      ).length;

    const commandSummary = {
      candidateFootprint: {
        total: orgs.length,
        active: activeOrgsCount,
        inactive: inactiveOrgsCount,
        demo: demoAccountsCount,
        sale: saleAccountsCount,
      },
      distributors: {
        total: distributorRows.length,
        active: distributorRows.filter((d) => d.status === "Active").length,
        pendingApprovals: distributorApprovalQueue.length,
        suspended: suspendedDistributorsCount,
      },
      subscriptions: {
        active: activeOrgsCount,
        expiringIn7Days: expiringIn7DaysCount,
        upgradeRequests: upgradeRequestsCount,
        expired: expiredSubscriptionsCount,
      },
      enquiriesPipeline: {
        pendingReview: enquiriesPendingReview,
        underProcessing: enquiriesUnderProcessing,
        approvedThisWeek: enquiriesApprovedThisWeek,
        totalLogged: enquiries.length,
      },
      pendingReviewRequestsCount:
        distributorApprovalQueue.length +
        pendingWorkspaces.length,
    };

    return {
      commandSummary,
      candidateOverview: {
        totalCandidates: candidates.length,
        totalEnquiries: enquiries.length,
        candidates,
        enquiries: recentEnquiries,
      },
      distributorOverview: {
        total: distributorRows.length,
        active: distributorRows.filter((d) => d.status === "Active").length,
        pendingRequests: distributorApprovalQueue.length,
        distributors: distributorRows,
        requests: distributorApprovalQueue,
      },
      campaignOverview: {
        kpis: {
          totalCampaignsRunning,
          whatsappSent: totalWhatsappSent,
          whatsappDeliveryRate: totalWhatsappSent > 0 ? 94.2 : 0,
          smsSent: totalSmsSent,
          smsDeliveryRate: totalSmsSent > 0 ? 97.1 : 0,
          voiceCallsConnected: Math.round(totalVoiceMinutes * 0.68),
          voiceMinutesUsed: totalVoiceMinutes,
        },
        rows: campaignRows,
      },
      aiOverview: {
        totalCreditsAllocated,
        creditsUsed: totalCreditsUsed,
        remainingBalance: Math.max(0, totalCreditsAllocated - totalCreditsUsed),
        rows: candidates.map((c) => ({
          id: c.id,
          name: c.name,
          party: c.party,
          aiAccess: c.aiAccess,
          allocatedCredits: c.allocatedCredits,
          usedCredits: c.usedCredits,
          remainingCredits: c.remainingCredits,
          activeAiUsers: c.activeAiUsers,
          allowedAiUsers: c.allowedAiUsers,
        })),
      },
      auditLogs: mappedAuditLogs,
    };
  }

  async getCandidateKaryakartas(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, constituencyName: true },
    });
    if (!org) {
      throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);
    }

    const users = await this.prisma.user.findMany({
      where: { organizationId: orgId, role: Role.KARYAKARTA },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        status: true,
        hasAiSeat: true,
        assignedBooths: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return {
      organizationId: org.id,
      candidateOrgName: org.name,
      constituencyName: org.constituencyName,
      karyakartas: users.map((u) => {
        let booths: string[] = [];
        let extraPermissions: string[] = [];
        if (u.assignedBooths) {
          try {
            const parsed = JSON.parse(u.assignedBooths);
            if (Array.isArray(parsed)) {
              booths = parsed.map(String);
            } else if (parsed && typeof parsed === "object") {
              booths = Array.isArray(parsed.booths) ? parsed.booths.map(String) : [];
              extraPermissions = Array.isArray(parsed.extraPermissions)
                ? parsed.extraPermissions.map(String)
                : [];
            }
          } catch {
            booths = u.assignedBooths
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
          }
        }
        return {
          id: u.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          status: u.status,
          hasAiSeat: u.hasAiSeat,
          assignedBooths: booths,
          extraPermissions,
          lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        };
      }),
    };
  }

  async toggleCandidateAiAccess(
    actorUserId: string,
    orgId: string,
    enabled: boolean,
  ) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);

    const updated = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        hasAiMode: Boolean(enabled),
        aiSeatsLimit: enabled ? Math.max(5, org.aiSeatsLimit || 5) : org.aiSeatsLimit,
      },
    });

    await this.logAudit(
      actorUserId,
      enabled ? "ENABLE_CANDIDATE_AI" : "DISABLE_CANDIDATE_AI",
      "Organization",
      orgId,
      { hasAiMode: updated.hasAiMode },
    );

    return { id: updated.id, hasAiMode: updated.hasAiMode, aiSeatsLimit: updated.aiSeatsLimit };
  }

  private async pendingCandidateOrganizations() {
    const organizations = await this.prisma.organization.findMany({
      where: { status: OrganizationStatus.PENDING },
      select: {
        id: true, name: true, planType: true, district: true, state: true, createdAt: true,
        constituencyName: true, electionType: true, distributorId: true,
        distributor: { select: { companyName: true, contactName: true, phone: true, email: true } },
        users: {
          where: { role: Role.CANDIDATE_ADMIN },
          select: { name: true, phone: true, email: true },
          orderBy: { createdAt: "asc" }, take: 1,
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return organizations.map(org => ({
      id: org.id,
      name: org.users[0]?.name || org.name,
      phone: org.users[0]?.phone ?? "",
      email: org.users[0]?.email ?? "",
      constituency: [org.constituencyName, org.district, org.state].filter(Boolean).join(", "),
      electionType: formatElectionLabel(org.electionType),
      party: "",
      source: "Distributor Onboarding",
      distributorId: org.distributorId,
      distributorName: org.distributor?.companyName || org.distributor?.contactName || "—",
      distributorContact: org.distributor?.contactName,
      distributorPhone: org.distributor?.phone,
      distributorEmail: org.distributor?.email,
      plan: org.planType.replace(/_/g, " "),
      planType: org.planType,
      submittedAt: org.createdAt.toISOString(),
      status: "Pending" as const,
      priority: "High" as const,
    }));
  }

  async getPendingApprovals() {
    const [enquiries, candidates] = await Promise.all([
      this.prisma.registrationEnquiry.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
      this.pendingCandidateOrganizations(),
    ]);
    const registrations = enquiries.map((e) => ({
      id: e.id,
      entityName: `${e.candidateName} (${e.constituencyName})`,
      type: "KYC Clearance",
      submittedBy: e.fullName,
      locus: `${e.district}, ${e.state} • ${e.partyName}`,
      status:
        e.status === EnquiryStatus.APPROVED
          ? "Approved"
          : e.status === EnquiryStatus.REJECTED
            ? "Rejected"
            : "Actionable",
      timestamp: e.createdAt.toISOString().slice(0, 16).replace("T", " "),
    }));
    return [
      ...candidates.map(item => ({
        ...item,
        entityName: item.name,
        type: item.source,
        submittedBy: item.distributorName,
        locus: item.constituency + " • " + item.plan,
        status: "Actionable",
        timestamp: item.submittedAt.slice(0, 16).replace("T", " "),
      })),
      ...registrations,
    ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  private async reviewCandidateOrganization(actorUserId: string, id: string, approve: boolean) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      select: { id: true, status: true, distributorId: true },
    });
    if (!org) throw new NotFoundException("Candidate request not found.");
    if (org.status !== OrganizationStatus.PENDING) {
      throw new ConflictException("This candidate request has already been reviewed.");
    }
    const status = approve ? OrganizationStatus.ACTIVE : OrganizationStatus.SUSPENDED;
    const userStatus = approve ? UserStatus.ACTIVE : UserStatus.INACTIVE;
    const transactionStatus = approve ? TransactionStatus.COMPLETED : TransactionStatus.FAILED;

    await this.prisma.$transaction(async tx => {
      // Claim the pending row before any user or ledger writes, even when two admins review it.
      const claimed = await tx.organization.updateMany({
        where: { id, status: OrganizationStatus.PENDING, distributorId: org.distributorId },
        data: { status },
      });
      if (claimed.count !== 1) throw new ConflictException("This request has changed. Please refresh.");

      const admin = await tx.user.updateMany({
        where: { organizationId: id, role: Role.CANDIDATE_ADMIN, status: UserStatus.PENDING_APPROVAL },
        data: { status: userStatus },
      });
      if (admin.count !== 1) throw new ConflictException("Expected one pending candidate administrator.");

      const transactions = await tx.distributorTransaction.updateMany({
        where: { organizationId: id, distributorId: org.distributorId ?? undefined, status: TransactionStatus.PENDING },
        data: { status: transactionStatus, settledAt: approve ? new Date() : null },
      });
      await tx.auditLog.create({
        data: {
          userId: actorUserId, organizationId: id, resource: "Organization", resourceId: id,
          action: approve ? "DISTRIBUTOR_CANDIDATE_APPROVED" : candidateDeclinedAction,
          diff: JSON.stringify({ previous: org.status, status, userStatus, transactionStatus,
            distributorId: org.distributorId, transactions: transactions.count }),
        },
      });
    }, { maxWait: 5000, timeout: 15000 });

    await this.redis?.del("superadmin:dashboard:overview");
    return { id, status, userStatus, transactionStatus };
  }

  async handlePendingApproval(
    actorUserId: string,
    id: string,
    action: "approve" | "reject" | "verify",
  ) {
    if (typeof id !== "string" || !id.trim() || !["approve", "reject", "verify"].includes(action)) {
      throw new BadRequestException("A request ID and valid review action are required.");
    }
    const enquiry = await this.prisma.registrationEnquiry.findUnique({ where: { id } });
    if (!enquiry) {
      if (action === "verify") throw new BadRequestException("Explicitly approve or decline candidate requests.");
      return this.reviewCandidateOrganization(actorUserId, id, action === "approve");
    }

    const nextStatus =
      action === "reject" ? EnquiryStatus.REJECTED : EnquiryStatus.APPROVED;

    const updated = await this.prisma.registrationEnquiry.update({
      where: { id },
      data: { status: nextStatus },
    });

    await this.logAudit(actorUserId, `ENQUIRY_${nextStatus}`, "RegistrationEnquiry", id);
    void this.redis?.del("superadmin:dashboard:overview");
    return updated;
  }

  async getOrganizations(filters: {
    status?: string;
    electionType?: string;
    search?: string;
  }) {
    const orgs = await this.prisma.organization.findMany({
      where: reviewedCandidate,
      include: {
        distributor: { select: { id: true, companyName: true } },
        users: {
          select: { id: true, name: true, email: true, phone: true, role: true, status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return orgs
      .map((org) => {
        const candidateUser =
          org.users.find((u) => u.role === Role.CANDIDATE_ADMIN) || org.users[0];
        const activeWorkers = org.users.filter(
          (u) => u.status === UserStatus.ACTIVE,
        ).length;

        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          organizationType: "Candidate Campaign War Room",
          associatedCandidateName: candidateUser?.name || org.name,
          associatedCandidateId: candidateUser?.id,
          clientContactName: candidateUser?.name || org.name,
          clientEmail: candidateUser?.email || "",
          clientPhone: candidateUser?.phone || "",
          isWhatsAppBound: Boolean(candidateUser?.phone),
          whatsAppApiStatus: candidateUser?.phone ? "INTEGRATED" : "UNBOUND",
          state: org.state,
          district: org.district,
          constituencyName: org.constituencyName,
          electionType: formatElectionLabel(org.electionType),
          status: org.status,
          planType: org.planType,
          hasAiMode: org.hasAiMode,
          aiSeatsLimit: org.aiSeatsLimit,
          pollingDate: org.pollingDate
            ? org.pollingDate.toISOString().slice(0, 10)
            : undefined,
          distributorId: org.distributorId ?? undefined,
          distributorName: org.distributor?.companyName ?? "Direct Platform",
          activeWorkersCount: activeWorkers,
          maxWorkersLimit: 250,
          createdAt: org.createdAt.toISOString().slice(0, 10),
          updatedAt: org.updatedAt.toISOString().slice(0, 10),
        };
      })
      .filter((item) => {
        if (
          filters.status &&
          filters.status !== "ALL" &&
          item.status !== filters.status
        ) {
          return false;
        }
        if (
          filters.electionType &&
          filters.electionType !== "ALL" &&
          item.electionType.toLowerCase() !== filters.electionType.toLowerCase()
        ) {
          return false;
        }
        if (filters.search && filters.search.trim()) {
          const q = filters.search.trim().toLowerCase();
          return (
            item.name.toLowerCase().includes(q) ||
            item.constituencyName.toLowerCase().includes(q) ||
            item.associatedCandidateName.toLowerCase().includes(q) ||
            item.district.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }

  async createOrganization(actorUserId: string, body: Record<string, any>) {
    const geo = await resolveGeography(this.prisma, {
      ...body, constituencyName: body.constituencyName ?? body.geography,
    });
    if (geo) body = { ...body, ...geo, geography: geo.constituencyName };
    const name = String(body.name || body.constituencyName || "").trim();
    if (!name) {
      throw new BadRequestException("Organization name is required.");
    }

    const baseSlug = String(
      body.slug ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
    ).trim();
    const existingSlug = baseSlug
      ? await this.prisma.organization.findUnique({ where: { slug: baseSlug } })
      : null;
    const slug =
      !baseSlug || existingSlug
        ? `${baseSlug || "org"}-${randomUUID().slice(0, 6)}`
        : baseSlug;

    const candidateName = String(
      body.associatedCandidateName || body.clientContactName || name,
    ).trim();
    const rawEmail = String(body.clientEmail || "").trim().toLowerCase();
    const rawPhone = String(body.clientPhone || "").trim();

    if (rawEmail) {
      const existingByEmail = await this.prisma.user.findUnique({
        where: { email: rawEmail },
      });
      if (existingByEmail) {
        throw new ConflictException(
          `A user account with email '${rawEmail}' already exists.`,
        );
      }
    }
    if (rawPhone) {
      const existingByPhone = await this.prisma.user.findUnique({
        where: { phone: rawPhone },
      });
      if (existingByPhone) {
        throw new ConflictException(
          `A user account with phone '${rawPhone}' already exists.`,
        );
      }
    }

    let distributorId: string | null = body.distributorId || null;
    if (!distributorId && body.distributorName && String(body.distributorName).trim()) {
      const distName = String(body.distributorName).trim();
      const matchedDist = await this.prisma.distributor.findFirst({
        where: {
          companyName: { contains: distName },
        },
        select: { id: true },
      });
      if (matchedDist) distributorId = matchedDist.id;
    }

    const pollingDate =
      body.pollingDate && !Number.isNaN(Date.parse(String(body.pollingDate)))
        ? new Date(String(body.pollingDate))
        : null;

    const hasExplicitPassword = Boolean(
      body.password && String(body.password).trim(),
    );
    const rawPassword = hasExplicitPassword
      ? String(body.password).trim()
      : generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const email = rawEmail || `${slug}@candidate.indiata.in`;
    const phone =
      rawPhone || `+9199${Math.floor(10000000 + Math.random() * 89999999)}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name,
          slug,
          geoNodeId: geo?.geoNodeId,
          state: String(body.state || "Maharashtra").trim(),
          district: String(body.district || "Pune").trim(),
          constituencyName: String(body.constituencyName || name).trim(),
          electionType: geo ? body.electionType : toDbElectionType(body.electionType),
          status: OrganizationStatus.ACTIVE,
          planType: toDbPlanType(body.planType),
          hasAiMode: Boolean(body.hasAiMode),
          aiSeatsLimit: Boolean(body.hasAiMode) ? Number(body.aiSeatsLimit ?? 0) : 0,
          pollingDate,
          distributorId,
          karyakartaUniqueKey: randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase(),
          karyakartaReactivationKey: String(Math.floor(100000 + Math.random() * 900000)),
        },
      });

      const candidateUser = await tx.user.create({
        data: {
          name: candidateName,
          email,
          phone,
          passwordHash,
          role: Role.CANDIDATE_ADMIN,
          status: UserStatus.ACTIVE,
          organizationId: org.id,
          hasAiSeat: true,
        },
      });

      const candidateRole = await tx.roleDefinition.findUnique({
        where: { code: "CANDIDATE_ADMIN" },
      });
      if (candidateRole) {
        await tx.userRole.create({
          data: { userId: candidateUser.id, roleId: candidateRole.id },
        });
      }

      const candidatePortal = await tx.portal.findUnique({
        where: { key: "CANDIDATE_WAR_ROOM" },
      });
      if (candidatePortal) {
        await tx.portalAssignment.create({
          data: {
            userId: candidateUser.id,
            portalId: candidatePortal.id,
            isDefault: true,
          },
        });
      }

      return org;
    });

    const exposeTempPassword = !hasExplicitPassword && isNonProductionEnv();
    if (exposeTempPassword) {
      logDevCandidateCredentials({
        orgName: created.name,
        candidateName,
        email,
        phone,
        tempPassword: rawPassword,
      });
    }

    await this.logAudit(actorUserId, "CREATE_ORGANIZATION", "Organization", created.id, {
      name: created.name,
      candidateName,
      email: rawEmail || undefined,
    });
    void this.redis?.del("superadmin:dashboard:overview");
    return {
      ...created,
      candidateEmail: email,
      candidatePhone: phone,
      ...(exposeTempPassword ? { tempPassword: rawPassword } : {}),
    };
  }

  async updateOrganization(
    actorUserId: string,
    id: string,
    body: Record<string, any>,
  ) {
    const existingOrg = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        users: {
          select: { id: true, name: true, email: true, phone: true, role: true },
        },
      },
    });
    if (!existingOrg) {
      throw new NotFoundException(`Organization '${id}' not found.`);
    }

    const name = String(body.name || existingOrg.name).trim();
    const requestedSlug = String(body.slug || existingOrg.slug).trim();
    if (requestedSlug !== existingOrg.slug) {
      const slugOwner = await this.prisma.organization.findUnique({
        where: { slug: requestedSlug },
      });
      if (slugOwner && slugOwner.id !== id) {
        throw new ConflictException(`URL slug '${requestedSlug}' is already in use.`);
      }
    }

    const candidateUser =
      existingOrg.users.find((u) => u.role === Role.CANDIDATE_ADMIN) ||
      existingOrg.users[0];

    const candidateName = String(
      body.associatedCandidateName ||
        body.clientContactName ||
        candidateUser?.name ||
        name,
    ).trim();
    const rawEmail = String(body.clientEmail || candidateUser?.email || "")
      .trim()
      .toLowerCase();
    const rawPhone = String(body.clientPhone || candidateUser?.phone || "").trim();

    if (rawEmail) {
      const emailOwner = await this.prisma.user.findUnique({
        where: { email: rawEmail },
      });
      if (emailOwner && emailOwner.id !== candidateUser?.id) {
        throw new ConflictException(
          `A user account with email '${rawEmail}' already exists.`,
        );
      }
    }
    if (rawPhone) {
      const phoneOwner = await this.prisma.user.findUnique({
        where: { phone: rawPhone },
      });
      if (phoneOwner && phoneOwner.id !== candidateUser?.id) {
        throw new ConflictException(
          `A user account with phone '${rawPhone}' already exists.`,
        );
      }
    }

    let distributorId: string | null | undefined = undefined;
    if (body.distributorId !== undefined) {
      distributorId = body.distributorId || null;
    } else if (body.distributorName !== undefined) {
      const distName = String(body.distributorName || "").trim();
      if (!distName || distName === "Direct Platform") {
        distributorId = null;
      } else {
        const matchedDist = await this.prisma.distributor.findFirst({
          where: { companyName: { contains: distName } },
          select: { id: true },
        });
        if (matchedDist) distributorId = matchedDist.id;
      }
    }

    const pollingDate =
      body.pollingDate !== undefined
        ? body.pollingDate && !Number.isNaN(Date.parse(String(body.pollingDate)))
          ? new Date(String(body.pollingDate))
          : null
        : existingOrg.pollingDate;

    const { org: updated, creds: backfilledCreds } = await this.prisma.$transaction(async (tx) => {
      let creds: { email: string; phone: string; tempPassword: string } | null = null;
      const org = await tx.organization.update({
        where: { id, ...reviewedCandidate },
        data: {
          name,
          slug: requestedSlug,
          state: String(body.state || existingOrg.state).trim(),
          district: String(body.district || existingOrg.district).trim(),
          constituencyName: String(
            body.constituencyName || existingOrg.constituencyName,
          ).trim(),
          electionType: body.electionType
            ? toDbElectionType(body.electionType)
            : existingOrg.electionType,
          planType: body.planType
            ? toDbPlanType(body.planType)
            : existingOrg.planType,
          hasAiMode:
            body.hasAiMode !== undefined
              ? Boolean(body.hasAiMode)
              : existingOrg.hasAiMode,
          aiSeatsLimit:
            body.hasAiMode !== undefined
              ? Boolean(body.hasAiMode)
                ? Number(body.aiSeatsLimit ?? existingOrg.aiSeatsLimit)
                : 0
              : existingOrg.aiSeatsLimit,
          pollingDate,
          ...(distributorId !== undefined ? { distributorId } : {}),
        },
      });

      if (candidateUser) {
        await tx.user.update({
          where: { id: candidateUser.id },
          data: {
            name: candidateName,
            ...(rawEmail ? { email: rawEmail } : {}),
            ...(rawPhone ? { phone: rawPhone } : {}),
          },
        });
      } else if (rawEmail || rawPhone || candidateName) {
        const tempPassword = generateTemporaryPassword();
        const passwordHash = await bcrypt.hash(tempPassword, 10);
        const createdEmail = rawEmail || `${requestedSlug}@candidate.indiata.in`;
        const createdPhone =
          rawPhone ||
          `+9199${Math.floor(10000000 + Math.random() * 89999999)}`;

        const createdUser = await tx.user.create({
          data: {
            name: candidateName,
            email: createdEmail,
            phone: createdPhone,
            passwordHash,
            role: Role.CANDIDATE_ADMIN,
            status: UserStatus.ACTIVE,
            organizationId: org.id,
            hasAiSeat: true,
          },
        });

        const candidateRole = await tx.roleDefinition.findUnique({
          where: { code: "CANDIDATE_ADMIN" },
        });
        if (candidateRole) {
          await tx.userRole.create({
            data: { userId: createdUser.id, roleId: candidateRole.id },
          });
        }

        const candidatePortal = await tx.portal.findUnique({
          where: { key: "CANDIDATE_WAR_ROOM" },
        });
        if (candidatePortal) {
          await tx.portalAssignment.create({
            data: {
              userId: createdUser.id,
              portalId: candidatePortal.id,
              isDefault: true,
            },
          });
        }

        creds = {
          email: createdEmail,
          phone: createdPhone,
          tempPassword,
        };
      }

      return { org, creds };
    });

    const exposeBackfilled = backfilledCreds !== null && isNonProductionEnv();
    if (exposeBackfilled && backfilledCreds) {
      logDevCandidateCredentials({
        orgName: updated.name,
        candidateName,
        email: backfilledCreds.email,
        phone: backfilledCreds.phone,
        tempPassword: backfilledCreds.tempPassword,
      });
    }

    await this.logAudit(actorUserId, "UPDATE_ORGANIZATION", "Organization", id, {
      name: updated.name,
      candidateName,
    });
    void this.redis?.del("superadmin:dashboard:overview");
    return {
      ...updated,
      ...(exposeBackfilled && backfilledCreds
        ? {
            candidateEmail: backfilledCreds.email,
            candidatePhone: backfilledCreds.phone,
            tempPassword: backfilledCreds.tempPassword,
          }
        : {}),
    };
  }

  async updateOrganizationStatus(
    actorUserId: string,
    id: string,
    status: string,
    reason?: string,
  ) {
    const norm = status.toUpperCase() as OrganizationStatus;
    if (!Object.values(OrganizationStatus).includes(norm)) {
      throw new BadRequestException(`Invalid organization status '${status}'.`);
    }

    if (norm === OrganizationStatus.PENDING) {
      throw new BadRequestException("Use Candidate Requests to review new candidates.");
    }
    const updated = await this.prisma.organization.update({
      where: { id, ...reviewedCandidate },
      data: { status: norm },
    });

    await this.logAudit(actorUserId, "UPDATE_ORG_STATUS", "Organization", id, {
      status: norm,
      reason,
    });
    void this.redis?.del("superadmin:dashboard:overview");
    return updated;
  }

  async getCandidates(filters: {
    party?: string;
    electionType?: string;
    status?: string;
    search?: string;
  }) {
    const [orgs, profileRows] = await Promise.all([
      this.prisma.organization.findMany({
        where: reviewedCandidate,
        include: {
          distributor: { select: { companyName: true } },
          users: {
            select: {
              id: true,
              name: true,
              username: true,
              email: true,
              phone: true,
              role: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.portalProfileSettings.findMany({
        select: { organizationId: true, settingsJson: true },
      }),
    ]);

    const settingsByOrg = new Map<string, Record<string, any>>();
    for (const row of profileRows) {
      try {
        settingsByOrg.set(row.organizationId, JSON.parse(row.settingsJson));
      } catch {
        // ignore invalid json
      }
    }

    return orgs
      .map((org) => {
        const admin =
          org.users.find((u) => u.role === Role.CANDIDATE_ADMIN) || org.users[0];
        const karyakartaCount = org.users.filter((u) => u.role === Role.KARYAKARTA).length;
        const rawSettings = settingsByOrg.get(org.id) || {};
        const bundle = extractPortalSettingsBundle(
          rawSettings ? JSON.stringify(rawSettings) : null,
          org.hasAiMode,
        );
        const apkCfg = (rawSettings.mobileApkConfig || {}) as Record<string, any>;
        const imgCfg = (rawSettings.mobileImageAssets || {}) as Record<string, any>;

        const uiStatus =
          org.status === OrganizationStatus.ACTIVE
            ? "Active"
            : org.status === OrganizationStatus.SUSPENDED
              ? "Suspended"
              : "Inactive";

        return {
          id: org.id,
          adminUserId: admin?.id,
          name: String(rawSettings.candidateNameEn || admin?.name || org.name),
          marathiName: String(rawSettings.candidateNameNative || admin?.name || org.name),
          nativeLanguage: String(rawSettings.nativeLanguage || "mr"),
          candidateType: String(rawSettings.candidateType || "Single Contestant"),
          username: admin?.username || admin?.email || org.slug,
          email: admin?.email || "",
          phone: admin?.phone || "",
          isWhatsAppBound: Boolean(admin?.phone),
          whatsAppApiStatus: admin?.phone ? "INTEGRATED" : "UNBOUND",
          party: String(rawSettings.partyNameEn || "Independent / Alliance"),
          partyMarathi: String(rawSettings.partyNameNative || "अपक्ष / आघाडी"),
          symbol: String(rawSettings.votingSymbol || "Official"),
          electionType: formatElectionLabel(org.electionType),
          electionName: String(rawSettings.electionName || `${org.constituencyName} Election`),
          electionYear: String(rawSettings.electionYear || "2026"),
          electionProject: String(rawSettings.electionProject || ""),
          state: org.state,
          district: org.district,
          geography: `${org.constituencyName}${org.district ? `, ${org.district}` : ""}`,
          geographyDetails: (rawSettings.geographyDetails || {}) as Record<string, any>,
          accountType: org.planType === PlanType.TRIAL_5D ? "Demo" : "Sale",
          status: uiStatus,
          subscriptionStatus:
            org.status === OrganizationStatus.EXPIRED ? "Expired" : "Active",
          planName: org.planType.replace(/_/g, " "),
          planType: org.planType,
          usersUsed: karyakartaCount,
          usersAllowed: org.planType === PlanType.TRIAL_5D ? 10 : 250,
          aiAccess: org.hasAiMode,
          aiSeats: org.aiSeatsLimit,
          campaignStatus: org.status === OrganizationStatus.ACTIVE ? "Active" : "Paused",
          acquisitionSource: org.distributorId ? "Distributor" : "Direct",
          acquisitionDistributor: org.distributor?.companyName || "Direct Platform",
          pendingEnquiries: 0,
          appName: String(apkCfg.applicationName || `${org.constituencyName} Connect`),
          slipUrl: `https://slip.indiata.in/${org.slug}`,
          facebookUrl: String(rawSettings.facebookUrl || ""),
          instagramUrl: String(rawSettings.instagramUrl || ""),
          supportNumber: String(rawSettings.supportHelplinePhone || ""),
          splashScreenUrl: String(imgCfg.splashScreenUrl || ""),
          appIconUrl: String(imgCfg.appIconUrl || ""),
          whatsappSplashUrl: String(imgCfg.whatsappSplashUrl || ""),
          printerSplashBwUrl: String(imgCfg.printerSplashBwUrl || ""),
          pdfAccess: Boolean(apkCfg.pdfExcelImport ?? bundle.featureEntitlements.reportsExport.pdfExport),
          excelAccess: Boolean(apkCfg.pdfExcelImport ?? bundle.featureEntitlements.reportsExport.excelExport),
          imageAccess: Boolean(apkCfg.allowImage ?? true),
          apkAccess: Boolean(apkCfg.buildApkChecked ?? false),
          featureEntitlements: bundle.featureEntitlements,
          defaultKaryakartaPermissions: bundle.defaultKaryakartaPermissions,
          createdAt: org.createdAt.toISOString().slice(0, 10),
          expiresAt: new Date(org.createdAt.getTime() + (org.planType === PlanType.TRIAL_5D ? 14 : 365) * 86400000)
            .toISOString()
            .slice(0, 10),
        };
      })
      .filter((c) => {
        if (
          filters.status &&
          filters.status !== "ALL" &&
          c.status.toLowerCase() !== filters.status.toLowerCase()
        ) {
          return false;
        }
        if (
          filters.electionType &&
          filters.electionType !== "ALL" &&
          c.electionType.toLowerCase() !== filters.electionType.toLowerCase()
        ) {
          return false;
        }
        if (filters.search && filters.search.trim()) {
          const q = filters.search.trim().toLowerCase();
          return (
            c.name.toLowerCase().includes(q) ||
            c.geography.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            c.party.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }

  async addCandidate(actorUserId: string, body: Record<string, any>) {
    const geo = await resolveGeography(this.prisma, {
      ...body, constituencyName: body.constituencyName ?? body.geography,
    });
    if (geo) body = { ...body, ...geo, geography: geo.constituencyName };
    const candidateName = String(body.name || body.nameEnglish || "New Candidate").trim();
    const nativeName = String(body.marathiName || body.nameNative || candidateName).trim();
    const nativeLanguage = String(body.nativeLanguage || "mr").trim().slice(0, 16);
    const constituency = String(
      body.geography || body.constituencyName || `${candidateName} Constituency`,
    )
      .trim()
      .slice(0, 150);
    const state = String(body.state || "Maharashtra").trim().slice(0, 50);
    const district = String(body.district || "Pune").trim().slice(0, 100);
    const orgName = `${candidateName} War Room`.slice(0, 150);

    const slugBase = candidateName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 90);
    const slug = `${slugBase || "cand"}-${randomUUID().slice(0, 5)}`;

    const requestedUsername = String(body.username || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "_");
    const username = (
      requestedUsername || `${slugBase.replace(/-/g, "_") || "cand"}_${randomUUID().slice(0, 4)}`
    ).slice(0, 64);

    const email = (
      String(body.email || "").trim().toLowerCase() || `${slug}@candidate.indiata.in`
    ).slice(0, 120);
    const phone = String(body.phone || "").trim() || `+9199${Math.floor(10000000 + Math.random() * 89999999)}`;

    if (phone.length > 20) {
      throw new BadRequestException("Phone number must be 20 characters or fewer.");
    }

    const existingConflict = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email },
          { phone },
          ...(username ? [{ username }] : []),
        ],
      },
      select: { email: true, phone: true, username: true },
    });
    if (existingConflict) {
      if (existingConflict.email?.toLowerCase() === email) {
        throw new ConflictException(`A user with email '${email}' already exists.`);
      }
      if (existingConflict.phone === phone) {
        throw new ConflictException(`A user with phone '${phone}' already exists.`);
      }
      if (existingConflict.username?.toLowerCase() === username) {
        throw new ConflictException(`Username '${username}' is already taken.`);
      }
      throw new ConflictException("A user with the same email, phone, or username already exists.");
    }

    const distributorId =
      typeof body.distributorId === "string" && body.distributorId.trim()
        ? body.distributorId.trim()
        : null;
    if (distributorId) {
      const distExists = await this.prisma.distributor.findUnique({
        where: { id: distributorId },
        select: { id: true },
      });
      if (!distExists) {
        throw new BadRequestException(`Distributor '${distributorId}' was not found.`);
      }
    }

    const hasExplicitPassword = Boolean(
      body.password && String(body.password).trim(),
    );
    const rawPassword = hasExplicitPassword
      ? String(body.password).trim()
      : generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const planType = toDbPlanType(body.planType);
    const entitlements = mergeCandidateEntitlements(
      body.featureEntitlements,
      body.aiAccess ?? body.featureEntitlements?.aiMode?.enabled,
    );
    const hasAiMode = Boolean(
      body.accountType === "Demo" ? false : entitlements.aiMode.enabled,
    );
    const aiSeatsLimit = hasAiMode ? Math.max(1, Number(body.aiSeats ?? 5)) : 0;

    const whiteLabel = (body.whiteLabel || {}) as Record<string, any>;
    const validKaryakartaCodes = new Set<string>(
      KARYAKARTA_ACCESS_MODULES.map((m) => m.code),
    );
    const defaultKaryakartaPermissions = Array.isArray(body.defaultKaryakartaPermissions)
      ? body.defaultKaryakartaPermissions.map(String).filter((c) => validKaryakartaCodes.has(c))
      : [];

    const [candidateRole, candidatePortal] = await Promise.all([
      this.prisma.roleDefinition.findUnique({
        where: { code: "CANDIDATE_ADMIN" },
      }),
      this.prisma.portal.findUnique({
        where: { key: "CANDIDATE_WAR_ROOM" },
      }),
    ]);

    let createdOrg;
    try {
      createdOrg = await this.prisma.$transaction(
        async (tx) => {
          let karyakartaUniqueKey = randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
          let karyakartaReactivationKey = String(Math.floor(100000 + Math.random() * 900000));
          const keyCollision = await tx.organization.findFirst({
            where: {
              OR: [{ karyakartaUniqueKey }, { karyakartaReactivationKey }],
            },
            select: { id: true },
          });
          if (keyCollision) {
            karyakartaUniqueKey = randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
            karyakartaReactivationKey = String(Math.floor(10000000 + Math.random() * 90000000));
          }

          const org = await tx.organization.create({
            data: {
              geoNodeId: geo?.geoNodeId,
              name: orgName,
              slug,
              state,
              district,
              constituencyName: constituency,
              electionType: geo ? body.electionType : toDbElectionType(body.electionType),
              status: OrganizationStatus.ACTIVE,
              planType,
              hasAiMode,
              aiSeatsLimit,
              distributorId,
              karyakartaUniqueKey,
              karyakartaReactivationKey,
            },
          });

          const candidateUser = await tx.user.create({
            data: {
              name: candidateName.slice(0, 150),
              username,
              email,
              phone,
              passwordHash,
              role: Role.CANDIDATE_ADMIN,
              status: UserStatus.ACTIVE,
              organizationId: org.id,
              hasAiSeat: hasAiMode,
            },
          });

          if (candidateRole) {
            await tx.userRole.create({
              data: { userId: candidateUser.id, roleId: candidateRole.id },
            });
          }

          if (candidatePortal) {
            await tx.portalAssignment.create({
              data: {
                userId: candidateUser.id,
                portalId: candidatePortal.id,
                isDefault: true,
              },
            });
          }

          const settingsPayload = {
            configVersion: 1,
            nativeLanguage,
            candidateNameEn: candidateName,
            candidateNameNative: nativeName,
            candidateType: String(body.candidateType || "Single Contestant"),
            partyNameEn: String(body.party || body.partyEnglish || "Independent"),
            partyNameNative: String(body.partyMarathi || body.partyNative || ""),
            votingSymbol: String(body.symbol || body.votingSymbol || "Official"),
            primaryWhatsAppPhone: phone,
            officialEmail: email,
            electionType: geo ? body.electionType : toDbElectionType(body.electionType),
            electionName: String(body.electionName || `${constituency} Election`),
            electionYear: String(body.electionYear || "2026"),
            electionProject: String(body.electionProject || ""),
            constituencyGeography: constituency,
            geographyDetails: body.geographyDetails || {},
            supportHelplinePhone: String(whiteLabel.supportNumber || body.supportNumber || "+91 98765 43210"),
            facebookUrl: String(whiteLabel.facebookUrl || body.facebookUrl || ""),
            instagramUrl: String(whiteLabel.instagramUrl || body.instagramUrl || ""),
            mobileApkConfig: {
              applicationName: String(whiteLabel.appTitle || body.appName || `${candidateName} Connect`),
              theme: "Blue",
              accountType: body.accountType === "Demo" ? "DEMO" : "SALE",
              electionProject: String(body.electionProject || `${district || "Pune"} Election`),
              pdfExcelImport: Boolean(whiteLabel.pdfExcelImport ?? body.pdfAccess ?? true),
              allowImage: Boolean(whiteLabel.allowImage ?? body.imageAccess ?? true),
              buildApkChecked: Boolean(whiteLabel.buildApk ?? body.apkAccess ?? false),
              lastBuildStatus: "IDLE",
            },
            mobileImageAssets: {
              splashScreenUrl: String(whiteLabel.splashScreenUrl || body.splashScreenUrl || ""),
              appIconUrl: String(whiteLabel.appIconUrl || body.appIconUrl || ""),
              whatsappSplashUrl: String(whiteLabel.whatsappSplashUrl || body.whatsappSplashUrl || ""),
              printerSplashBwUrl: String(whiteLabel.printerSplashBwUrl || body.printerSplashBwUrl || ""),
            },
            featureEntitlements: {
              ...entitlements,
              aiMode: {
                ...entitlements.aiMode,
                enabled: hasAiMode,
              },
            },
            defaultKaryakartaPermissions,
          };

          await tx.portalProfileSettings.upsert({
            where: { organizationId: org.id },
            create: {
              organizationId: org.id,
              configVersion: 1,
              settingsJson: JSON.stringify(settingsPayload),
              updatedBy: "Super Admin",
            },
            update: {
              settingsJson: JSON.stringify(settingsPayload),
              updatedBy: "Super Admin",
            },
          });

          return org;
        },
        { maxWait: 10000, timeout: 20000 },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          throw new ConflictException(
            "A candidate with this email, phone, username, or workspace key already exists.",
          );
        }
        if (error.code === "P2000") {
          throw new BadRequestException(
            "One or more candidate fields exceed the maximum allowed length.",
          );
        }
        if (error.code === "P2003") {
          throw new BadRequestException("Invalid reference provided while onboarding candidate.");
        }
      }
      throw error;
    }

    const exposeTempPassword = !hasExplicitPassword && isNonProductionEnv();
    if (exposeTempPassword) {
      logDevCandidateCredentials({
        orgName: createdOrg.name,
        candidateName,
        email,
        phone,
        tempPassword: rawPassword,
      });
    }

    await this.logAudit(actorUserId, "ONBOARD_CANDIDATE", "Organization", createdOrg.id, {
      candidateName,
      username,
      email,
      deliveryChannel: body.deliveryChannel || "both",
    });
    void this.redis?.del("superadmin:dashboard:overview");

    return {
      id: createdOrg.id,
      name: candidateName,
      username,
      email,
      phone,
      geography: constituency,
      status: "Active",
      ...(exposeTempPassword ? { tempPassword: rawPassword } : {}),
    };
  }

  async getCandidateProfile(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        distributor: { select: { id: true, companyName: true, contactName: true } },
        users: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            phone: true,
            role: true,
            status: true,
            hasAiSeat: true,
            assignedBooths: true,
            activationKey: true,
            lastLoginAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!org) {
      throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);
    }

    const [settingsRow, subRequests] = await Promise.all([
      this.prisma.portalProfileSettings.findUnique({
        where: { organizationId: org.id },
        select: { settingsJson: true },
      }),
      this.prisma.subscriptionRequest.findMany({
        where: { organizationId: org.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    const bundle = extractPortalSettingsBundle(settingsRow?.settingsJson, org.hasAiMode);
    const rawSettings = bundle.rawSettings as Record<string, any>;
    const apkCfg = (rawSettings.mobileApkConfig || {}) as Record<string, any>;
    const imgCfg = (rawSettings.mobileImageAssets || {}) as Record<string, any>;

    const admin = org.users.find((u) => u.role === Role.CANDIDATE_ADMIN) || org.users[0];
    const karyakartas = org.users
      .filter((u) => u.role === Role.KARYAKARTA)
      .map((u) => {
        const scope = parseWorkforceScope(u.assignedBooths);
        return {
          id: u.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          status: u.status,
          hasAiSeat: u.hasAiSeat,
          assignedBooths: scope.booths,
          extraPermissions: scope.extraPermissions,
          activationKey: u.activationKey,
          lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        };
      });

    return {
      candidate: {
        id: org.id,
        adminUserId: admin?.id,
        name: String(rawSettings.candidateNameEn || admin?.name || org.name),
        marathiName: String(rawSettings.candidateNameNative || admin?.name || org.name),
        nativeLanguage: String(rawSettings.nativeLanguage || "mr"),
        candidateType: String(rawSettings.candidateType || "Single Contestant"),
        username: admin?.username || admin?.email || org.slug,
        email: admin?.email || "",
        phone: admin?.phone || "",
        isWhatsAppBound: Boolean(admin?.phone),
        whatsAppApiStatus: admin?.phone ? "INTEGRATED" : "UNBOUND",
        party: String(rawSettings.partyNameEn || "Independent / Alliance"),
        partyMarathi: String(rawSettings.partyNameNative || "अपक्ष / आघाडी"),
        symbol: String(rawSettings.votingSymbol || "Official"),
        electionType: formatElectionLabel(org.electionType),
        electionName: String(rawSettings.electionName || `${org.constituencyName} Election`),
        electionYear: String(rawSettings.electionYear || "2026"),
        electionProject: String(rawSettings.electionProject || ""),
        state: org.state,
        district: org.district,
        geography: `${org.constituencyName}${org.district ? `, ${org.district}` : ""}`,
        constituencyName: org.constituencyName,
        geographyDetails: (rawSettings.geographyDetails || {}) as Record<string, any>,
        accountType: org.planType === PlanType.TRIAL_5D ? "Demo" : "Sale",
        status:
          org.status === OrganizationStatus.ACTIVE
            ? "Active"
            : org.status === OrganizationStatus.SUSPENDED
              ? "Suspended"
              : "Inactive",
        subscriptionStatus: org.status === OrganizationStatus.EXPIRED ? "Expired" : "Active",
        planName: org.planType.replace(/_/g, " "),
        planType: org.planType,
        usersUsed: karyakartas.length,
        usersAllowed: org.planType === PlanType.TRIAL_5D ? 10 : 250,
        aiAccess: org.hasAiMode,
        aiSeats: org.aiSeatsLimit,
        campaignStatus: org.status === OrganizationStatus.ACTIVE ? "Active" : "Paused",
        acquisitionSource: org.distributorId ? "Distributor" : "Direct",
        acquisitionDistributor: org.distributor?.companyName || "Direct Platform",
        pendingEnquiries: subRequests.filter((s) => s.status === "PENDING").length,
        appName: String(apkCfg.applicationName || `${org.constituencyName} Connect`),
        slipUrl: `https://slip.indiata.in/${org.slug}`,
        facebookUrl: String(rawSettings.facebookUrl || ""),
        instagramUrl: String(rawSettings.instagramUrl || ""),
        supportNumber: String(rawSettings.supportHelplinePhone || ""),
        splashScreenUrl: String(imgCfg.splashScreenUrl || ""),
        appIconUrl: String(imgCfg.appIconUrl || ""),
        whatsappSplashUrl: String(imgCfg.whatsappSplashUrl || ""),
        printerSplashBwUrl: String(imgCfg.printerSplashBwUrl || ""),
        pdfAccess: Boolean(apkCfg.pdfExcelImport ?? bundle.featureEntitlements.reportsExport.pdfExport),
        excelAccess: Boolean(apkCfg.pdfExcelImport ?? bundle.featureEntitlements.reportsExport.excelExport),
        imageAccess: Boolean(apkCfg.allowImage ?? true),
        apkAccess: Boolean(apkCfg.buildApkChecked ?? false),
        featureEntitlements: bundle.featureEntitlements,
        defaultKaryakartaPermissions: bundle.defaultKaryakartaPermissions,
        createdAt: org.createdAt.toISOString().slice(0, 10),
        expiresAt: new Date(org.createdAt.getTime() + 365 * 86400000)
          .toISOString()
          .slice(0, 10),
      },
      karyakartas,
      featureEntitlements: bundle.featureEntitlements,
      defaultKaryakartaPermissions: bundle.defaultKaryakartaPermissions,
      subscriptionRequests: subRequests,
    };
  }

  async updateCandidateProfile(
    actorUserId: string,
    orgId: string,
    body: Record<string, any>,
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        users: {
          select: { id: true, role: true, assignedBooths: true, hasAiSeat: true },
        },
      },
    });
    if (!org) {
      throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);
    }

    const existingSettings = await this.prisma.portalProfileSettings.findUnique({
      where: { organizationId: org.id },
      select: { settingsJson: true },
    });
    const bundle = extractPortalSettingsBundle(existingSettings?.settingsJson, org.hasAiMode);
    const rawSettings = { ...bundle.rawSettings } as Record<string, any>;

    // Merge updates cleanly
    if (body.name !== undefined) rawSettings.candidateNameEn = String(body.name).trim();
    if (body.marathiName !== undefined) rawSettings.candidateNameNative = String(body.marathiName).trim();
    if (body.nativeLanguage !== undefined) rawSettings.nativeLanguage = String(body.nativeLanguage).trim();
    if (body.candidateType !== undefined) rawSettings.candidateType = String(body.candidateType).trim();
    if (body.party !== undefined) rawSettings.partyNameEn = String(body.party).trim();
    if (body.partyMarathi !== undefined) rawSettings.partyNameNative = String(body.partyMarathi).trim();
    if (body.symbol !== undefined) rawSettings.votingSymbol = String(body.symbol).trim();
    if (body.electionYear !== undefined) rawSettings.electionYear = String(body.electionYear).trim();
    if (body.electionProject !== undefined) rawSettings.electionProject = String(body.electionProject).trim();
    if (body.geographyDetails !== undefined) rawSettings.geographyDetails = body.geographyDetails;
    if (body.facebookUrl !== undefined) rawSettings.facebookUrl = String(body.facebookUrl).trim();
    if (body.instagramUrl !== undefined) rawSettings.instagramUrl = String(body.instagramUrl).trim();
    if (body.supportNumber !== undefined) rawSettings.supportHelplinePhone = String(body.supportNumber).trim();

    const prevApk = (rawSettings.mobileApkConfig || {}) as Record<string, any>;
    rawSettings.mobileApkConfig = {
      ...prevApk,
      ...(body.appName !== undefined ? { applicationName: String(body.appName).trim() } : {}),
      ...(body.pdfAccess !== undefined ? { pdfExcelImport: Boolean(body.pdfAccess) } : {}),
      ...(body.imageAccess !== undefined ? { allowImage: Boolean(body.imageAccess) } : {}),
      ...(body.apkAccess !== undefined ? { buildApkChecked: Boolean(body.apkAccess) } : {}),
    };

    const prevImg = (rawSettings.mobileImageAssets || {}) as Record<string, any>;
    rawSettings.mobileImageAssets = {
      ...prevImg,
      ...(body.splashScreenUrl !== undefined ? { splashScreenUrl: String(body.splashScreenUrl) } : {}),
      ...(body.appIconUrl !== undefined ? { appIconUrl: String(body.appIconUrl) } : {}),
      ...(body.whatsappSplashUrl !== undefined ? { whatsappSplashUrl: String(body.whatsappSplashUrl) } : {}),
      ...(body.printerSplashBwUrl !== undefined ? { printerSplashBwUrl: String(body.printerSplashBwUrl) } : {}),
    };

    const nextEntitlements = body.featureEntitlements
      ? mergeCandidateEntitlements(
          body.featureEntitlements,
          body.featureEntitlements?.aiMode?.enabled,
        )
      : bundle.featureEntitlements;
    rawSettings.featureEntitlements = nextEntitlements;

    const delegatableCodes = new Set<string>(
      KARYAKARTA_ACCESS_MODULES.map((m) => m.code),
    );
    if (Array.isArray(body.defaultKaryakartaPermissions)) {
      rawSettings.defaultKaryakartaPermissions = body.defaultKaryakartaPermissions
        .map(String)
        .filter((c) => delegatableCodes.has(c));
    }

    const adminUser = org.users.find((u) => u.role === Role.CANDIDATE_ADMIN);
    const karyakartas = org.users.filter((u) => u.role === Role.KARYAKARTA);

    await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({
        where: { id: org.id },
        data: {
          ...(body.state !== undefined ? { state: String(body.state).trim() } : {}),
          ...(body.district !== undefined ? { district: String(body.district).trim() } : {}),
          ...(body.constituencyName !== undefined
            ? { constituencyName: String(body.constituencyName).trim() }
            : {}),
          ...(body.electionType !== undefined
            ? { electionType: toDbElectionType(body.electionType) }
            : {}),
          ...(body.planType !== undefined ? { planType: toDbPlanType(body.planType) } : {}),
          ...(body.aiAccess !== undefined
            ? { hasAiMode: Boolean(body.aiAccess) }
            : body.featureEntitlements
            ? { hasAiMode: nextEntitlements.aiMode.enabled }
            : {}),
          ...(body.aiSeats !== undefined ? { aiSeatsLimit: Math.max(0, Number(body.aiSeats)) } : {}),
        },
      });

      if (adminUser && (body.name !== undefined || body.email !== undefined || body.phone !== undefined)) {
        await tx.user.update({
          where: { id: adminUser.id },
          data: {
            ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
            ...(body.email !== undefined ? { email: String(body.email).trim().toLowerCase() } : {}),
            ...(body.phone !== undefined ? { phone: String(body.phone).trim() } : {}),
          },
        });
      }

      await tx.portalProfileSettings.upsert({
        where: { organizationId: org.id },
        create: {
          organizationId: org.id,
          configVersion: 1,
          settingsJson: JSON.stringify(rawSettings),
          updatedBy: "Super Admin",
        },
        update: {
          settingsJson: JSON.stringify(rawSettings),
          updatedBy: "Super Admin",
        },
      });

      if (body.karyakartaModuleAccess && typeof body.karyakartaModuleAccess === "object") {
        const accessMap = body.karyakartaModuleAccess as Record<string, string[]>;
        for (const k of karyakartas) {
          const prevScope = parseWorkforceScope(k.assignedBooths);
          const preservedCustom = prevScope.extraPermissions.filter(
            (code) => !delegatableCodes.has(code),
          );
          const grantedForUser: string[] = [];
          for (const mod of KARYAKARTA_ACCESS_MODULES) {
            const assignedIds = accessMap[mod.code];
            if (Array.isArray(assignedIds) && assignedIds.includes(k.id)) {
              grantedForUser.push(mod.code);
            } else if (assignedIds === undefined && prevScope.extraPermissions.includes(mod.code)) {
              grantedForUser.push(mod.code);
            }
          }
          const nextExtra = Array.from(new Set([...preservedCustom, ...grantedForUser]));
          const nextAssigned = serializeWorkforceScope(prevScope.booths, {
            prabhaag: prevScope.prabhaag,
            voterSerialRange: prevScope.voterSerialRange,
            serialFrom: prevScope.serialFrom,
            serialTo: prevScope.serialTo,
            extraPermissions: nextExtra,
          });
          await tx.user.update({
            where: { id: k.id },
            data: { assignedBooths: nextAssigned },
          });
        }
      }
    });

    await this.logAudit(actorUserId, "UPDATE_CANDIDATE_PROFILE", "Organization", org.id, {
      updatedFields: Object.keys(body),
    });

    return this.getCandidateProfile(org.id);
  }

  async updateCandidateKaryakarta(
    actorUserId: string,
    orgId: string,
    karyakartaId: string,
    body: Record<string, any>,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: karyakartaId, organizationId: orgId, role: Role.KARYAKARTA },
    });
    if (!user) {
      throw new NotFoundException(`Karyakarta '${karyakartaId}' not found under candidate.`);
    }

    const prevScope = parseWorkforceScope(user.assignedBooths);
    const nextBooths = Array.isArray(body.assignedBooths)
      ? body.assignedBooths.map(String)
      : prevScope.booths;
    const nextExtra = Array.isArray(body.extraPermissions)
      ? body.extraPermissions.map(String)
      : prevScope.extraPermissions;

    const nextAssignedBooths = serializeWorkforceScope(nextBooths, {
      prabhaag: prevScope.prabhaag,
      voterSerialRange: prevScope.voterSerialRange,
      serialFrom: prevScope.serialFrom,
      serialTo: prevScope.serialTo,
      extraPermissions: nextExtra,
    });

    const newActivationKey = body.resetActivationKey
      ? String(Math.floor(100000 + Math.random() * 900000))
      : undefined;

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.status ? { status: body.status as UserStatus } : {}),
        ...(body.hasAiSeat !== undefined ? { hasAiSeat: Boolean(body.hasAiSeat) } : {}),
        assignedBooths: nextAssignedBooths,
        ...(newActivationKey ? { activationKey: newActivationKey } : {}),
      },
    });

    await this.logAudit(actorUserId, "UPDATE_CANDIDATE_KARYAKARTA", "User", user.id, {
      organizationId: orgId,
      status: updated.status,
      hasAiSeat: updated.hasAiSeat,
    });

    const updatedScope = parseWorkforceScope(updated.assignedBooths);
    return {
      id: updated.id,
      name: updated.name,
      phone: updated.phone,
      email: updated.email,
      status: updated.status,
      hasAiSeat: updated.hasAiSeat,
      assignedBooths: updatedScope.booths,
      extraPermissions: updatedScope.extraPermissions,
      activationKey: updated.activationKey,
    };
  }

  async toggleCandidateStatus(actorUserId: string, orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId, ...reviewedCandidate } });
    if (!org) throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);

    const next =
      org.status === OrganizationStatus.ACTIVE
        ? OrganizationStatus.SUSPENDED
        : OrganizationStatus.ACTIVE;

    await this.prisma.organization.update({
      where: { id: orgId, ...reviewedCandidate },
      data: { status: next },
    });

    await this.logAudit(actorUserId, "TOGGLE_CANDIDATE_STATUS", "Organization", orgId, {
      status: next,
    });
    void this.redis?.del("superadmin:dashboard:overview");

    return {
      id: orgId,
      status: next === OrganizationStatus.ACTIVE ? "Active" : "Suspended",
    };
  }

  async getCandidateRequests() {
    const [enquiries, candidates] = await Promise.all([
      this.prisma.registrationEnquiry.findMany({ orderBy: { createdAt: "desc" } }),
      this.pendingCandidateOrganizations(),
    ]);

    const registrations = enquiries.map((e) => ({
      id: e.id,
      name: e.candidateName || e.fullName,
      phone: e.mobile,
      email: e.email || "",
      constituency: `${e.constituencyName}, ${e.district}`,
      electionType: formatElectionLabel(e.electionType),
      party: e.partyName,
      source: "Public Registration",
      submittedAt: e.createdAt.toISOString().slice(0, 10),
      status:
        e.status === EnquiryStatus.APPROVED
          ? "Approved"
          : e.status === EnquiryStatus.REJECTED
            ? "Declined"
            : "Pending",
      priority: "High",
    }));
    return [...candidates, ...registrations];
  }

  async handleCandidateRequest(
    actorUserId: string,
    id: string,
    action: "approve" | "decline" | "reject",
  ) {
    if (!["approve", "decline", "reject"].includes(action)) throw new BadRequestException("Invalid candidate review decision.");
    return this.handlePendingApproval(
      actorUserId,
      id,
      action === "approve" ? "approve" : "reject",
    );
  }

  async getEnquiries() {
    const enquiries = await this.prisma.registrationEnquiry.findMany({
      orderBy: { createdAt: "desc" },
    });

    return enquiries.map((e) => ({
      id: e.id,
      candidateId: e.createdOrganizationId || e.enquiryNumber,
      candidateName: e.candidateName,
      type: e.requestedServices || `${e.electionType} Onboarding`,
      category: "Intelligence",
      submissionDate: e.createdAt.toISOString().slice(0, 10),
      status:
        e.status === EnquiryStatus.APPROVED
          ? "Approved"
          : e.status === EnquiryStatus.REJECTED
            ? "Rejected"
            : "Pending",
      requestedQuantity: e.boothsCount ? `${e.boothsCount} Booths` : "Full Constituency",
      remarks: e.notes || e.rejectionReason || "",
    }));
  }

  async updateEnquiryStatus(
    actorUserId: string,
    id: string,
    status: string,
    remarks?: string,
  ) {
    const norm = status.toUpperCase();
    const dbStatus = norm.includes("REJECT")
      ? EnquiryStatus.REJECTED
      : norm.includes("APPROV") || norm.includes("COMPLET")
        ? EnquiryStatus.APPROVED
        : EnquiryStatus.PENDING;

    const updated = await this.prisma.registrationEnquiry.update({
      where: { id },
      data: {
        status: dbStatus,
        ...(remarks !== undefined ? { notes: remarks } : {}),
      },
    });

    await this.logAudit(actorUserId, "UPDATE_ENQUIRY", "RegistrationEnquiry", id, {
      status: dbStatus,
    });
    return updated;
  }

  async getDistributors(search?: string) {
    const list = await this.prisma.distributor.findMany({
      where: { isVisibleInDirectory: true },
      include: {
        _count: { select: { organizations: true } },
        user: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return list
      .map((d) => {
        const isSelf = d.onboardingType === "SELF_REGISTERED";
        const displayName = isSelf
          ? d.contactName
          : d.companyName || d.contactName;
        const isActive =
          String(d.status) === "ACTIVE" || String(d.status) === "APPROVED_ACTIVE";
        return {
          id: d.id,
          applicationId: d.applicationId || `DIST-${d.id.slice(0, 6).toUpperCase()}`,
          onboardingType: isSelf ? "Self-Registered" : "Admin Onboarded",
          rawOnboardingType: d.onboardingType,
          ekycStatus: isSelf ? "Verified" : "Admin Bypassed",
          name: displayName,
          contactPerson: d.contactName,
          username: d.user?.username || d.email,
          email: d.email,
          phone: d.phone,
          isWhatsAppBound: true,
          whatsAppApiStatus: "INTEGRATED",
          city: d.cityTaluka || d.district || "Pune",
          district: d.district || "",
          state: d.state || "Maharashtra",
          commissionRatePct: Number(d.commissionRatePct || 18),
          status: isActive ? DistributorStatus.ACTIVE : DistributorStatus.INACTIVE,
          uiStatus: isActive ? "Active" : "Suspended",
          candidateCount: d._count.organizations,
          registeredDate: d.createdAt.toISOString().slice(0, 10),
        };
      })
      .filter((d) => {
        if (!search || !search.trim()) return true;
        const q = search.trim().toLowerCase();
        return (
          d.name.toLowerCase().includes(q) ||
          d.contactPerson.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          d.city.toLowerCase().includes(q) ||
          d.state.toLowerCase().includes(q) ||
          (d.applicationId || "").toLowerCase().includes(q)
        );
      });
  }

  async getDistributorApplications(statusFilter?: string) {
    const list = await this.prisma.distributor.findMany({
      where: {
        OR: [{ isVisibleInDirectory: false }, { onboardingType: "SELF_REGISTERED" }],
      },
      orderBy: { createdAt: "desc" },
    });

    return list
      .filter((d) => (!statusFilter ? true : String(d.status) === statusFilter))
      .map((d) => ({
        id: d.id,
        applicationId: d.applicationId || d.id.slice(0, 10).toUpperCase(),
        onboardingType: d.onboardingType,
        isVisibleInDirectory: d.isVisibleInDirectory,
        canAccessPortal: d.canAccessPortal,
        fullName: d.contactName,
        email: d.email,
        phone: d.phone,
        state: d.state,
        district: d.district,
        cityTaluka: d.cityTaluka,
        pinCode: d.pinCode,
        fullAddress: d.fullAddress,
        latitude: d.latitude ? Number(d.latitude) : null,
        longitude: d.longitude ? Number(d.longitude) : null,
        locationCapturedAt: d.locationCapturedAt,
        aadhaarMasked: d.aadhaarMasked,
        panNumber: d.panNumber,
        hasAadhaarFront: Boolean(d.aadhaarFrontUrl),
        hasAadhaarBack: Boolean(d.aadhaarBackUrl),
        hasPanCard: Boolean(d.panCardUrl),
        hasCancelledCheque: Boolean(d.cancelledChequeUrl),
        bankName: d.bankName,
        bankAccountName: d.bankAccountName,
        bankIfsc: d.bankIfsc,
        status: d.status,
        flaggedFields: parseFlaggedFields(d.flaggedFieldsJson),
        adminRemarks: d.adminRemarks,
        rejectionReason: d.rejectionReason,
        suspendedReason: d.suspendedReason,
        submittedAt: d.createdAt.toISOString(),
      }));
  }

  async getDistributorKycFile(
    distributorId: string,
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) {
    const dist = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
      select: {
        aadhaarFrontUrl: true,
        aadhaarBackUrl: true,
        panCardUrl: true,
        cancelledChequeUrl: true,
      },
    });
    if (!dist) throw new NotFoundException(`Distributor '${distributorId}' not found.`);

    const keyMap = {
      aadhaarFront: dist.aadhaarFrontUrl,
      aadhaarBack: dist.aadhaarBackUrl,
      panCard: dist.panCardUrl,
      cancelledCheque: dist.cancelledChequeUrl,
    };
    const key = keyMap[docType];
    const storage = new StorageService();
    if (key?.startsWith(storage.folder(`distributors/${distributorId}/kyc`) + "/")) return key;
    const resolved = resolvePrivateKycFilePath(key, distributorId);
    if (!resolved) {
      throw new NotFoundException("Requested KYC document file is unavailable.");
    }
    return resolved;
  }

  async getDistributorKycFilePayload(
    distributorId: string,
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) {
    const filePath = await this.getDistributorKycFile(distributorId, docType);
    const storage = new StorageService();
    const scope = `distributors/${distributorId}/kyc`;
    const buffer = filePath.startsWith(storage.folder(scope) + "/") ? await storage.privateContent(scope, filePath) : readFileSync(filePath);
    const ext = extname(filePath).toLowerCase();
    const mimeType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".webp" ? "image/webp" : ext === ".png"
        ? "image/png"
        : "image/jpeg";
    return {
      fileName: basename(filePath),
      mimeType,
      dataUrl: `data:${mimeType};base64,${buffer.toString("base64")}`,
    };
  }

  async reviewDistributorApplication(
    actorUserId: string,
    distributorId: string,
    dto: ReviewDistributorApplicationDto,
  ) {
    const dist = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });
    if (!dist) throw new NotFoundException(`Distributor '${distributorId}' not found.`);

    if (
      dto.action === "MORE_INFO_REQUIRED" &&
      (!dto.flaggedFields || dto.flaggedFields.length === 0)
    ) {
      throw new BadRequestException(
        "Select at least one flagged item when requesting additional KYC information.",
      );
    }

    const updateData: any = {
      reviewedById: actorUserId,
      reviewedAt: new Date(),
    };

    let targetUserStatus: UserStatus | undefined;

    if (dto.action === "APPROVE") {
      updateData.status = "APPROVED_ACTIVE";
      updateData.isVisibleInDirectory = true;
      updateData.canAccessPortal = true;
      updateData.flaggedFieldsJson = null;
      updateData.adminRemarks = dto.adminRemarks || null;
      targetUserStatus = UserStatus.ACTIVE;
    } else if (dto.action === "UNDER_REVIEW") {
      updateData.status = "UNDER_REVIEW";
      updateData.isVisibleInDirectory = false;
      updateData.canAccessPortal = false;
      updateData.adminRemarks = dto.adminRemarks || dist.adminRemarks;
    } else if (dto.action === "MORE_INFO_REQUIRED") {
      updateData.status = "MORE_INFO_REQUIRED";
      updateData.isVisibleInDirectory = false;
      updateData.canAccessPortal = false;
      updateData.flaggedFieldsJson = JSON.stringify(dto.flaggedFields);
      updateData.adminRemarks =
        dto.adminRemarks || "Please upload clearer documents for the flagged items.";
      targetUserStatus = UserStatus.PENDING_APPROVAL;
    } else if (dto.action === "REJECT") {
      updateData.status = "REJECTED";
      updateData.isVisibleInDirectory = false;
      updateData.canAccessPortal = false;
      updateData.rejectionReason =
        dto.reason || dto.adminRemarks || "Application did not pass eKYC verification.";
      targetUserStatus = UserStatus.INACTIVE;
    } else if (dto.action === "SUSPEND") {
      updateData.status = "SUSPENDED";
      updateData.isVisibleInDirectory = false;
      updateData.canAccessPortal = false;
      updateData.suspendedReason =
        dto.reason || dto.adminRemarks || "Account suspended by platform administrator.";
      targetUserStatus = UserStatus.SUSPENDED;
    }

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const saved = await tx.distributor.update({
          where: { id: distributorId },
          data: updateData,
        });
        if (dist.userId && targetUserStatus) {
          await tx.user.update({
            where: { id: dist.userId },
            data: { status: targetUserStatus },
          });
        }
        return saved;
      },
      { maxWait: 10000, timeout: 25000 },
    );

    await this.logAudit(actorUserId, `DISTRIBUTOR_REVIEW_${dto.action}`, "Distributor", distributorId, {
      applicationId: dist.applicationId,
      status: updated.status,
      flaggedFields: dto.flaggedFields,
    });

    return updated;
  }

  async addDistributor(actorUserId: string, body: Record<string, any>) {
    const fullName = String(
      body.fullName || body.name || body.contactPerson || body.contactName || "",
    ).trim();
    const companyName = String(body.companyName || fullName).trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || body.mobile || "").trim();
    const usernameInput = String(body.username || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "_");
    const username =
      usernameInput ||
      `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "dist"}_${randomUUID().slice(0, 4)}`;

    if (!fullName || !email || !phone) {
      throw new BadRequestException("Full name, email, and mobile number are required.");
    }

    const existingConflict = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }, { username }],
      },
      select: { email: true, phone: true, username: true },
    });
    if (existingConflict) {
      if (existingConflict.email === email) {
        throw new ConflictException(`Email '${email}' is already registered.`);
      }
      if (existingConflict.phone === phone) {
        throw new ConflictException(`Mobile '${phone}' is already registered.`);
      }
      if (existingConflict.username === username) {
        throw new ConflictException(`Username '${username}' is already taken.`);
      }
    }

    const rawPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const applicationId = `DIST-${Math.floor(100000 + Math.random() * 899999)}`;
    const isActive = String(body.status || "Active").toUpperCase() !== "SUSPENDED";

    const created = await this.prisma.$transaction(async (tx) => {
      const distUser = await tx.user.create({
        data: {
          name: fullName,
          username,
          email,
          phone,
          passwordHash,
          role: Role.DISTRIBUTOR,
          status: isActive ? UserStatus.ACTIVE : UserStatus.SUSPENDED,
          hasAiSeat: false,
        },
      });

      const distRole = await tx.roleDefinition.findUnique({
        where: { code: "DISTRIBUTOR" },
      });
      if (distRole) {
        await tx.userRole.create({
          data: { userId: distUser.id, roleId: distRole.id },
        });
      }

      const distPortal = await tx.portal.findUnique({
        where: { key: "DISTRIBUTOR_PARTNER" },
      });
      if (distPortal) {
        await tx.portalAssignment.create({
          data: {
            userId: distUser.id,
            portalId: distPortal.id,
            isDefault: true,
          },
        });
      }

      return tx.distributor.create({
        data: {
          applicationId,
          onboardingType: "ADMIN_CREATED",
          isVisibleInDirectory: true,
          canAccessPortal: isActive,
          companyName,
          contactName: fullName,
          email,
          phone,
          userId: distUser.id,
          state: String(body.state || "Maharashtra").trim(),
          district: String(body.district || "").trim() || null,
          cityTaluka: String(body.cityTaluka || body.city || "").trim() || null,
          status: isActive ? DistributorStatus.ACTIVE : DistributorStatus.INACTIVE,
          commissionRatePct: Number(body.commissionRatePct ?? 18),
        },
      });
    });

    const exposeTempPassword = isNonProductionEnv();
    await this.logAudit(actorUserId, "CREATE_DISTRIBUTOR", "Distributor", created.id, {
      fullName,
      username,
      onboardingType: "ADMIN_CREATED",
      ekycBypassed: true,
    });

    return {
      ...created,
      username,
      ekycStatus: "Admin Bypassed",
      loginUrl: "/distributor/login",
      ...(exposeTempPassword ? { tempPassword: rawPassword } : {}),
    };
  }

  async resendDistributorCredentials(
    actorUserId: string,
    id: string,
    channel: "whatsapp" | "email" | "both",
  ) {
    const dist = await this.prisma.distributor.findUnique({
      where: { id },
      include: { user: { select: { id: true, username: true, email: true, phone: true } } },
    });
    if (!dist) throw new NotFoundException(`Distributor '${id}' not found.`);

    const rawPassword = generateTemporaryPassword();
    if (dist.userId) {
      const passwordHash = await bcrypt.hash(rawPassword, 10);
      await this.prisma.user.update({
        where: { id: dist.userId },
        data: { passwordHash },
      });
    }

    await this.logAudit(actorUserId, "RESEND_DISTRIBUTOR_CREDENTIALS", "Distributor", id, {
      channel,
      email: dist.email,
      phone: dist.phone,
    });

    return {
      dispatched: true,
      channel,
      loginUrl: "/distributor/login",
      username: dist.user?.username || dist.email,
      ...(isNonProductionEnv() ? { tempPassword: rawPassword } : {}),
    };
  }

  async toggleDistributorStatus(actorUserId: string, id: string) {
    const dist = await this.prisma.distributor.findUnique({ where: { id } });
    if (!dist) throw new NotFoundException(`Distributor '${id}' not found.`);

    const currentlyActive =
      String(dist.status) === "ACTIVE" || String(dist.status) === "APPROVED_ACTIVE";
    const next = currentlyActive
      ? DistributorStatus.INACTIVE
      : DistributorStatus.ACTIVE;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.distributor.update({
        where: { id },
        data: { status: next, canAccessPortal: !currentlyActive },
      });
      if (dist.userId) {
        await tx.user.update({
          where: { id: dist.userId },
          data: { status: currentlyActive ? UserStatus.SUSPENDED : UserStatus.ACTIVE },
        });
      }
      return saved;
    });

    await this.logAudit(actorUserId, "TOGGLE_DISTRIBUTOR_STATUS", "Distributor", id, {
      status: next,
    });
    return updated;
  }

  async getSettlements() {
    const payouts = await this.prisma.distributorPayout.findMany({
      include: {
        distributor: {
          include: { _count: { select: { organizations: true } } },
        },
      },
      orderBy: { requestedAt: "desc" },
    });

    return payouts.map((p) => ({
      id: p.id,
      distributorId: p.distributorId,
      distributorName:
        p.distributor.onboardingType === "SELF_REGISTERED"
          ? p.distributor.contactName
          : p.distributor.companyName || p.distributor.contactName,
      amount: `₹${Number(p.amount).toLocaleString("en-IN")}`,
      candidatesCount: p.distributor._count.organizations,
      batchPeriod: p.requestedAt.toISOString().slice(0, 7),
      status:
        p.status === PayoutStatus.SETTLED
          ? "Disbursed"
          : p.status === PayoutStatus.APPROVED
            ? "Verified"
            : "Pending Review",
    }));
  }

  async verifySettlement(actorUserId: string, id: string) {
    const payout = await this.prisma.distributorPayout.findUnique({ where: { id } });
    if (!payout) throw new NotFoundException(`Settlement '${id}' not found.`);

    const updated = await this.prisma.distributorPayout.update({
      where: { id },
      data: {
        status: PayoutStatus.SETTLED,
        settledAt: new Date(),
      },
    });

    await this.logAudit(actorUserId, "SETTLE_PAYOUT", "DistributorPayout", id);
    void this.redis?.del("superadmin:dashboard:overview");
    return updated;
  }

  async getCampaigns() {
    const broadcasts = await this.prisma.broadcastNotification.findMany({
      include: {
        organization: { select: { name: true, constituencyName: true } },
        sender: { select: { name: true } },
      },
      orderBy: { sentAt: "desc" },
      take: 50,
    });

    return broadcasts.map((b) => ({
      id: b.id,
      candidateName: b.sender?.name || b.organization.name,
      warRoom: b.organization.constituencyName,
      title: b.title,
      channel: "WhatsApp",
      recipientsCount: 1000,
      deliveredCount: 985,
      failedCount: 15,
      status: "Completed",
      dltTemplateId: `DLT-${b.id.slice(0, 6).toUpperCase()}`,
      dispatchedAt: b.sentAt.toISOString().slice(0, 16).replace("T", " "),
    }));
  }

  async getCampaignTelemetry(filters: {
    channel?: string;
    candidateId?: string;
    distributorId?: string;
    status?: string;
    electionType?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const [orgs, records, quotaReqs, settingsRows] = await Promise.all([
      this.prisma.organization.findMany({
        include: {
          distributor: { select: { id: true, companyName: true, contactName: true, onboardingType: true } },
          users: { where: { role: Role.CANDIDATE_ADMIN }, select: { name: true }, take: 1 },
          channelConfig: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.campaignRecord.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      this.prisma.campaignQuotaRequest.findMany({ orderBy: { submittedAt: "desc" } }).catch(() => []),
      this.prisma.portalProfileSettings.findMany({
        select: { organizationId: true, settingsJson: true },
      }),
    ]);

    const partyByOrg = new Map<string, string>();
    for (const row of settingsRows) {
      try {
        const parsed = JSON.parse(row.settingsJson || "{}");
        if (parsed.partyNameEn) partyByOrg.set(row.organizationId, String(parsed.partyNameEn));
      } catch {
        // Ignore parse error
      }
    }

    const orgById = new Map(orgs.map((o) => [o.id, o]));

    const normalizeChannel = (ch: string): "WHATSAPP" | "SMS" | "AI_VOICE" => {
      const upper = String(ch || "").toUpperCase();
      if (upper.includes("VOICE")) return "AI_VOICE";
      if (upper.includes("SMS")) return "SMS";
      return "WHATSAPP";
    };

    const normalizeUiStatus = (st: string): "Active" | "Scheduled" | "Completed" | "Inactive" => {
      const upper = String(st || "").toUpperCase();
      if (upper === "RUNNING" || upper === "ACTIVE" || upper === "PROCESSING") return "Active";
      if (upper === "SCHEDULED") return "Scheduled";
      if (upper === "COMPLETED") return "Completed";
      return "Inactive";
    };

    const mappedCampaigns = records.map((r) => {
      const org = orgById.get(r.organizationId);
      const candName = org?.users[0]?.name || org?.name || "Kasba Peth Campaign";
      const distName = org?.distributor
        ? org.distributor.onboardingType === "SELF_REGISTERED"
          ? org.distributor.contactName
          : org.distributor.companyName || org.distributor.contactName
        : "Direct Platform";
      const ch = normalizeChannel(r.channel);
      const unitInr = ch === "AI_VOICE" ? 0.85 : ch === "SMS" ? 0.15 : 0.65;
      const costInr =
        Number(r.estimatedCostInr || 0) > 0
          ? Number(r.estimatedCostInr)
          : Number((r.recipientCount * unitInr).toFixed(2));
      return {
        id: r.id,
        organizationId: r.organizationId,
        candidateName: candName,
        distributorId: org?.distributorId || "DIRECT",
        distributorName: distName,
        electionType: org ? formatElectionLabel(org.electionType) : "Assembly",
        title: r.name,
        channel: ch,
        status: normalizeUiStatus(r.status),
        rawStatus: r.status,
        audienceCount: r.recipientCount,
        deliveredCount: r.deliveredCount,
        readCount: r.readCount,
        answeredCount: r.answeredCount,
        failedCount: r.failedCount,
        callDurationSeconds: r.callDurationSeconds || 0,
        costInr,
        createdDate: r.createdDate,
      };
    });

    const filteredCampaigns = mappedCampaigns.filter((c) => {
      if (filters.channel && filters.channel !== "ALL" && c.channel !== normalizeChannel(filters.channel)) {
        return false;
      }
      if (filters.candidateId && filters.candidateId !== "ALL" && c.organizationId !== filters.candidateId) {
        return false;
      }
      if (filters.distributorId && filters.distributorId !== "ALL" && c.distributorId !== filters.distributorId) {
        return false;
      }
      if (filters.status && filters.status !== "ALL" && c.status.toLowerCase() !== filters.status.toLowerCase()) {
        return false;
      }
      if (filters.electionType && filters.electionType !== "ALL" && c.electionType !== filters.electionType) {
        return false;
      }
      if (filters.fromDate && c.createdDate < filters.fromDate) return false;
      if (filters.toDate && c.createdDate > filters.toDate) return false;
      return true;
    });

    const activeOrgsSet = new Set(
      filteredCampaigns.filter((c) => c.status === "Active").map((c) => c.organizationId),
    );
    const waAndSmsMessages = filteredCampaigns
      .filter((c) => c.channel === "WHATSAPP" || c.channel === "SMS")
      .reduce((sum, c) => sum + c.deliveredCount, 0);
    const voiceCalls = filteredCampaigns
      .filter((c) => c.channel === "AI_VOICE")
      .reduce((sum, c) => sum + c.audienceCount, 0);
    const totalCostInr = filteredCampaigns.reduce((sum, c) => sum + c.costInr, 0);

    const kpis = {
      totalCampaigns: filteredCampaigns.length,
      active: filteredCampaigns.filter((c) => c.status === "Active").length,
      scheduled: filteredCampaigns.filter((c) => c.status === "Scheduled").length,
      completed: filteredCampaigns.filter((c) => c.status === "Completed").length,
      inactive: filteredCampaigns.filter((c) => c.status === "Inactive").length,
      candidatesRunningCampaigns: activeOrgsSet.size,
      totalMessages: waAndSmsMessages,
      totalCalls: mappedCampaigns
        .filter((c) => c.channel === "AI_VOICE")
        .reduce((sum, c) => sum + c.audienceCount, 0),
      totalCampaignCostInr: Math.round(totalCostInr),
    };
    void voiceCalls;

    const buildChannelMetric = (ch: "WHATSAPP" | "SMS" | "AI_VOICE") => {
      const chRows = mappedCampaigns.filter((c) => c.channel === ch);
      const sentOrCalls = chRows.reduce((s, r) => s + r.audienceCount, 0);
      const deliveredOrSuccess = chRows.reduce(
        (s, r) => s + (ch === "AI_VOICE" ? r.answeredCount || r.deliveredCount : r.deliveredCount),
        0,
      );
      const failed = chRows.reduce((s, r) => s + r.failedCount, 0);
      const activeCampaigns = chRows.filter((r) => r.status === "Active").length;
      const costInr = Math.round(chRows.reduce((s, r) => s + r.costInr, 0));
      const remainingCredits = orgs.reduce((sum, o) => {
        const cfg = o.channelConfig;
        if (!cfg) return sum + (ch === "AI_VOICE" ? 24000 : ch === "SMS" ? 88200 : 142500);
        return sum + (ch === "AI_VOICE" ? cfg.voiceMinutes : ch === "SMS" ? cfg.smsCredits : cfg.whatsappCredits);
      }, 0);
      const totalPool = sentOrCalls + remainingCredits;
      const usagePct = totalPool > 0 ? Number(((sentOrCalls / totalPool) * 100).toFixed(1)) : 0;

      if (ch === "AI_VOICE") {
        const rejected = Math.round(failed * 0.45);
        const unanswered = Math.max(0, sentOrCalls - deliveredOrSuccess - failed);
        return {
          callsMade: sentOrCalls,
          successful: deliveredOrSuccess,
          rejected,
          failed,
          unanswered,
          remainingBalanceMins: remainingCredits,
          costInr,
          activeCampaigns,
          usagePct,
        };
      }
      return {
        sent: sentOrCalls,
        delivered: deliveredOrSuccess,
        failed,
        remainingCredits,
        usagePct,
        costInr,
        activeCampaigns,
      };
    };

    const candidateSummaries = orgs.map((o) => {
      const orgCamps = mappedCampaigns.filter((c) => c.organizationId === o.id);
      const cfg = o.channelConfig;
      const waCamps = orgCamps.filter((c) => c.channel === "WHATSAPP");
      const smsCamps = orgCamps.filter((c) => c.channel === "SMS");
      const voiceCamps = orgCamps.filter((c) => c.channel === "AI_VOICE");
      return {
        id: o.id,
        name: o.users[0]?.name || o.name,
        party: partyByOrg.get(o.id) || "Independent",
        electionType: formatElectionLabel(o.electionType),
        constituency: o.constituencyName,
        whatsappEnabled: cfg ? cfg.whatsappEnabled : true,
        smsEnabled: cfg ? cfg.smsEnabled : true,
        voiceEnabled: cfg ? cfg.voiceEnabled : true,
        whatsappUsed: waCamps.reduce((s, r) => s + r.deliveredCount, 0),
        whatsappBalance: cfg ? cfg.whatsappCredits : 142500,
        whatsappActiveCampaigns: waCamps.filter((c) => c.status === "Active").length,
        smsUsed: smsCamps.reduce((s, r) => s + r.deliveredCount, 0),
        smsBalance: cfg ? cfg.smsCredits : 88200,
        smsActiveCampaigns: smsCamps.filter((c) => c.status === "Active").length,
        voiceCallsTotal: voiceCamps.reduce((s, r) => s + r.audienceCount, 0),
        voiceUsedMins: voiceCamps.reduce(
          (s, r) => s + Math.round((r.answeredCount * (r.callDurationSeconds || 30)) / 60),
          0,
        ),
        voiceBalanceMins: cfg ? cfg.voiceMinutes : 24000,
        voiceActiveCampaigns: voiceCamps.filter((c) => c.status === "Active").length,
      };
    });

    const formattedQuotaRequests = quotaReqs.map((q) => ({
      id: q.id,
      organizationId: q.organizationId,
      candidateName: q.candidateName,
      constituencyName: q.constituencyName,
      requestType: q.requestType,
      channelLabel:
        q.requestType === "AI_VOICE"
          ? "AI Voice"
          : q.requestType === "SMS"
            ? "SMS"
            : q.requestType === "WHATSAPP"
              ? "WhatsApp"
              : "Combo",
      planName: q.planName,
      whatsappCredits: q.whatsappCredits,
      smsCredits: q.smsCredits,
      voiceCredits: q.voiceCredits,
      estimatedAmountInr: Number(q.estimatedAmountInr || 0),
      remarks: q.remarks || "",
      status: q.status,
      submittedAt: q.submittedAt.toISOString(),
      rejectionReason: q.rejectionReason || "",
    }));

    return {
      kpis,
      channelMetrics: {
        whatsapp: buildChannelMetric("WHATSAPP"),
        sms: buildChannelMetric("SMS"),
        voice: buildChannelMetric("AI_VOICE"),
      },
      campaigns: filteredCampaigns,
      candidateSummaries,
      quotaRequests: formattedQuotaRequests,
      filterOptions: {
        candidates: orgs.map((o) => ({ id: o.id, name: o.users[0]?.name || o.name })),
        distributors: Array.from(
          new Map(
            orgs
              .filter((o) => o.distributor)
              .map((o) => [
                o.distributor!.id,
                {
                  id: o.distributor!.id,
                  name:
                    o.distributor!.onboardingType === "SELF_REGISTERED"
                      ? o.distributor!.contactName
                      : o.distributor!.companyName || o.distributor!.contactName,
                },
              ]),
          ).values(),
        ),
        electionTypes: Array.from(new Set(orgs.map((o) => formatElectionLabel(o.electionType)))),
      },
    };
  }

  async toggleCandidateChannelAccess(
    actorUserId: string,
    orgId: string,
    channel: "WHATSAPP" | "SMS" | "AI_VOICE",
    enabled: boolean,
  ) {
    const field =
      channel === "SMS"
        ? "smsEnabled"
        : channel === "AI_VOICE"
          ? "voiceEnabled"
          : "whatsappEnabled";

    const updated = await this.prisma.organizationChannelConfig.upsert({
      where: { organizationId: orgId },
      create: {
        organizationId: orgId,
        [field]: enabled,
      },
      update: {
        [field]: enabled,
      },
    });

    await this.logAudit(actorUserId, "TOGGLE_CAMPAIGN_CHANNEL", "OrganizationChannelConfig", orgId, {
      channel,
      enabled,
    });
    return updated;
  }

  async rechargeCandidateChannel(
    actorUserId: string,
    orgId: string,
    body: {
      channel: "WHATSAPP" | "SMS" | "AI_VOICE" | "COMBO";
      whatsappCredits?: number;
      smsCredits?: number;
      voiceMinutes?: number;
      amountInr?: number;
    },
  ) {
    const waInc = Math.max(0, Number(body.whatsappCredits || 0));
    const smsInc = Math.max(0, Number(body.smsCredits || 0));
    const voiceInc = Math.max(0, Number(body.voiceMinutes || 0));
    const balInc = Math.max(0, Number(body.amountInr || 0));

    const updated = await this.prisma.organizationChannelConfig.upsert({
      where: { organizationId: orgId },
      create: {
        organizationId: orgId,
        whatsappCredits: 142500 + waInc,
        smsCredits: 88200 + smsInc,
        voiceMinutes: 24000 + voiceInc,
        totalBalanceInr: 42500 + balInc,
      },
      update: {
        whatsappCredits: { increment: waInc },
        smsCredits: { increment: smsInc },
        voiceMinutes: { increment: voiceInc },
        totalBalanceInr: { increment: balInc },
      },
    });

    await this.logAudit(actorUserId, "RECHARGE_CAMPAIGN_CHANNEL", "OrganizationChannelConfig", orgId, {
      channel: body.channel,
      waInc,
      smsInc,
      voiceInc,
    });
    return updated;
  }

  async decideCampaignQuotaRequest(
    actorUserId: string,
    actorName: string,
    id: string,
    decision: "APPROVE" | "REJECT",
    reason?: string,
  ) {
    const req = await this.prisma.campaignQuotaRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundException(`Quota request '${id}' not found.`);
    if (req.status !== "PENDING_SUPER_ADMIN") {
      throw new BadRequestException(`Quota request '${id}' was already processed.`);
    }

    if (decision === "APPROVE") {
      const updatedReq = await this.prisma.campaignQuotaRequest.update({
        where: { id },
        data: {
          status: "APPROVED_CREDITED",
          approvedBy: actorName,
          decisionAt: new Date(),
        },
      });
      await this.prisma.organizationChannelConfig.upsert({
        where: { organizationId: req.organizationId },
        create: {
          organizationId: req.organizationId,
          whatsappCredits: 142500 + req.whatsappCredits,
          smsCredits: 88200 + req.smsCredits,
          voiceMinutes: 24000 + req.voiceCredits,
        },
        update: {
          whatsappCredits: { increment: req.whatsappCredits },
          smsCredits: { increment: req.smsCredits },
          voiceMinutes: { increment: req.voiceCredits },
        },
      });
      await this.logAudit(actorUserId, "APPROVE_CAMPAIGN_QUOTA", "CampaignQuotaRequest", id);
      return updatedReq;
    }

    const rejected = await this.prisma.campaignQuotaRequest.update({
      where: { id },
      data: {
        status: "REJECTED",
        approvedBy: actorName,
        decisionAt: new Date(),
        rejectionReason: reason || "Declined by Super Admin",
      },
    });
    await this.logAudit(actorUserId, "REJECT_CAMPAIGN_QUOTA", "CampaignQuotaRequest", id, {
      reason,
    });
    return rejected;
  }

  async getAiDashboard() {
    const [orgs, settingsRows] = await Promise.all([
      this.prisma.organization.findMany({
        include: {
          users: {
            select: {
              id: true,
              name: true,
              role: true,
              hasAiSeat: true,
              aiTokensUsed: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.portalProfileSettings.findMany({
        select: { organizationId: true, settingsJson: true },
      }),
    ]);

    const partyMap = new Map<string, string>();
    for (const row of settingsRows) {
      try {
        const parsed = JSON.parse(row.settingsJson || "{}");
        if (parsed.partyNameEn) partyMap.set(row.organizationId, String(parsed.partyNameEn));
      } catch {
        // Ignore
      }
    }

    // Plan-driven logic: only include candidates whose active plan includes AI
    const activePlanOrgs = orgs.filter(
      (org) =>
        org.hasAiMode ||
        org.planType === PlanType.ELECTION_MODULE ||
        org.planType === PlanType.OFFICE_12M,
    );

    const activePlans = activePlanOrgs.map((org) => {
      const admin = org.users.find((u) => u.role === Role.CANDIDATE_ADMIN);
      const karyakartas = org.users.filter((u) => u.role === Role.KARYAKARTA);
      const seatsUsed = karyakartas.filter((u) => u.hasAiSeat).length;
      const seatsAllowed = Math.max(1, org.aiSeatsLimit || (org.planType === PlanType.ELECTION_MODULE ? 25 : 10));
      const pool = Math.max(10000, org.aiCreditsPool || 50000);
      const usedFromUsers = karyakartas.reduce((s, u) => s + Number(u.aiTokensUsed || 0), 0);
      const creditsUsed = Math.max(org.aiCreditsUsed || 0, usedFromUsers);
      const remainingPool = Math.max(0, pool - creditsUsed);
      const utilizationPct = Number(((creditsUsed / pool) * 100).toFixed(1));
      const lowBalanceAlert = utilizationPct >= 80 || !org.hasAiMode;

      return {
        id: org.id,
        candidateName: admin?.name || org.name,
        party: partyMap.get(org.id) || "Independent",
        constituency: org.constituencyName,
        electionType: formatElectionLabel(org.electionType),
        planName: org.planType.replace(/_/g, " "),
        planType: org.planType,
        hasAiMode: org.hasAiMode,
        aiCreditsPool: pool,
        aiCreditsUsed: creditsUsed,
        remainingPool,
        utilizationPct,
        aiSeatsUsed: seatsUsed,
        aiSeatsLimit: seatsAllowed,
        lowBalanceAlert,
        expiresAt: new Date(
          org.createdAt.getTime() + (org.planType === PlanType.TRIAL_5D ? 14 : 365) * 86400000,
        )
          .toISOString()
          .slice(0, 10),
      };
    });

    const totalCreditsAllocated = activePlans.reduce((s, p) => s + p.aiCreditsPool, 0);
    const creditsUsed = activePlans.reduce((s, p) => s + p.aiCreditsUsed, 0);
    const remainingPool = Math.max(0, totalCreditsAllocated - creditsUsed);
    const totalAiUsersEnabled = activePlans.reduce((s, p) => s + p.aiSeatsUsed, 0);
    const totalAiSlotsAllowed = activePlans.reduce((s, p) => s + p.aiSeatsLimit, 0);
    const lowBalanceOrExpiringCount = activePlans.filter((p) => p.lowBalanceAlert).length;

    return {
      kpis: {
        totalActiveAiPlans: activePlans.filter((p) => p.hasAiMode).length,
        totalCreditsAllocated,
        creditsUsed,
        remainingPool,
        totalAiUsersEnabled,
        totalAiSlotsAllowed,
        lowBalanceOrExpiringCount,
      },
      activePlans,
    };
  }

  async getAiAccessControl(candidateId?: string) {
    const orgs = await this.prisma.organization.findMany({
      include: {
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            status: true,
            assignedBooths: true,
            hasAiSeat: true,
            aiDailyLimit: true,
            aiTokensUsed: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const candidateList = orgs.map((o) => {
      const admin = o.users.find((u) => u.role === Role.CANDIDATE_ADMIN);
      const planIncludesAi =
        o.hasAiMode ||
        o.planType === PlanType.ELECTION_MODULE ||
        o.planType === PlanType.OFFICE_12M;
      return {
        id: o.id,
        name: admin?.name || o.name,
        constituency: o.constituencyName,
        planName: o.planType.replace(/_/g, " "),
        planType: o.planType,
        hasAiMode: o.hasAiMode,
        planIncludesAi,
        aiSeatsLimit: Math.max(1, o.aiSeatsLimit || (o.planType === PlanType.ELECTION_MODULE ? 25 : 10)),
        aiCreditsPool: o.aiCreditsPool || 50000,
        aiCreditsUsed: o.aiCreditsUsed || 0,
      };
    });

    const targetOrg =
      (candidateId ? orgs.find((o) => o.id === candidateId) : orgs.find((o) => o.hasAiMode)) ||
      orgs[0] ||
      null;

    if (!targetOrg) {
      return { candidates: candidateList, selectedCandidate: null };
    }

    const admin = targetOrg.users.find((u) => u.role === Role.CANDIDATE_ADMIN);
    const karyakartas = targetOrg.users
      .filter((u) => u.role === Role.KARYAKARTA)
      .map((k) => {
        const parsed = parseWorkforceScope(k.assignedBooths);
        return {
          id: k.id,
          name: k.name,
          phone: k.phone,
          email: k.email || "",
          booths: parsed.booths,
          status: k.status,
          hasAiSeat: k.hasAiSeat,
          aiDailyLimit: k.aiDailyLimit || 1000,
          aiTokensUsed: k.aiTokensUsed || 0,
        };
      });

    const seatsAllowed = Math.max(
      1,
      targetOrg.aiSeatsLimit || (targetOrg.planType === PlanType.ELECTION_MODULE ? 25 : 10),
    );
    const seatsUsed = karyakartas.filter((k) => k.hasAiSeat).length;
    const planIncludesAi =
      targetOrg.hasAiMode ||
      targetOrg.planType === PlanType.ELECTION_MODULE ||
      targetOrg.planType === PlanType.OFFICE_12M;

    return {
      candidates: candidateList,
      selectedCandidate: {
        id: targetOrg.id,
        name: admin?.name || targetOrg.name,
        constituency: targetOrg.constituencyName,
        planName: targetOrg.planType.replace(/_/g, " "),
        planType: targetOrg.planType,
        hasAiMode: targetOrg.hasAiMode,
        planIncludesAi,
        aiCreditsPool: targetOrg.aiCreditsPool || 50000,
        aiCreditsUsed: targetOrg.aiCreditsUsed || 0,
        aiSeatsUsed: seatsUsed,
        aiSeatsLimit: seatsAllowed,
        karyakartas,
      },
    };
  }

  async topUpAiPool(actorUserId: string, candidateId: string, credits: number) {
    if (!candidateId || credits <= 0) {
      throw new BadRequestException("Candidate ID and positive credits amount required.");
    }
    const updated = await this.prisma.organization.update({
      where: { id: candidateId },
      data: {
        hasAiMode: true,
        aiCreditsPool: { increment: Math.round(credits) },
      },
    });
    await this.logAudit(actorUserId, "TOPUP_AI_POOL", "Organization", candidateId, {
      creditsAdded: Math.round(credits),
      newPool: updated.aiCreditsPool,
    });
    return updated;
  }

  async updateKaryakartaAiAccess(
    actorUserId: string,
    candidateId: string,
    body: {
      mode?: "grant_all" | "revoke_all" | "batch";
      updates?: Array<{ userId: string; hasAiSeat?: boolean; aiDailyLimit?: number }>;
    },
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: candidateId },
      include: {
        users: {
          where: { role: Role.KARYAKARTA },
          select: { id: true, hasAiSeat: true },
        },
      },
    });
    if (!org) throw new NotFoundException(`Candidate '${candidateId}' not found.`);

    const slotLimit = Math.max(
      1,
      org.aiSeatsLimit || (org.planType === PlanType.ELECTION_MODULE ? 25 : 10),
    );

    if (body.mode === "revoke_all") {
      await this.prisma.user.updateMany({
        where: { organizationId: candidateId, role: Role.KARYAKARTA },
        data: { hasAiSeat: false },
      });
    } else if (body.mode === "grant_all") {
      const targetIds = org.users.slice(0, slotLimit).map((u) => u.id);
      if (targetIds.length > 0) {
        await this.prisma.user.updateMany({
          where: { id: { in: targetIds } },
          data: { hasAiSeat: true },
        });
      }
    } else if (Array.isArray(body.updates)) {
      let currentGranted = org.users.filter((u) => u.hasAiSeat).length;
      const existingById = new Map(org.users.map((u) => [u.id, u.hasAiSeat]));

      await this.prisma.$transaction(async (tx) => {
        for (const item of body.updates || []) {
          const prevSeat = existingById.get(item.userId);
          if (prevSeat === undefined) continue;

          if (item.hasAiSeat === true && !prevSeat) {
            if (currentGranted >= slotLimit) {
              throw new BadRequestException(
                `Plan slot limit (${slotLimit} Karyakartas) reached. Upgrade plan or revoke another user first.`,
              );
            }
            currentGranted += 1;
          } else if (item.hasAiSeat === false && prevSeat) {
            currentGranted = Math.max(0, currentGranted - 1);
          }

          await tx.user.update({
            where: { id: item.userId },
            data: {
              ...(item.hasAiSeat !== undefined ? { hasAiSeat: item.hasAiSeat } : {}),
              ...(item.aiDailyLimit !== undefined
                ? { aiDailyLimit: Math.max(100, Number(item.aiDailyLimit)) }
                : {}),
            },
          });
        }
      });
    }

    await this.logAudit(actorUserId, "UPDATE_KARYAKARTA_AI_ACCESS", "Organization", candidateId, {
      mode: body.mode || "batch",
      count: body.updates?.length ?? org.users.length,
    });

    return this.getAiAccessControl(candidateId);
  }

  async getAiGovernance() {
    const orgs = await this.prisma.organization.findMany({
      include: {
        users: { select: { name: true, role: true, hasAiSeat: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return orgs.map((org) => {
      const admin = org.users.find((u) => u.role === Role.CANDIDATE_ADMIN);
      const seatsUsed = org.users.filter((u) => u.hasAiSeat).length;
      const seatsAllocated = Math.max(1, org.aiSeatsLimit || 5);
      return {
        id: org.id,
        candidateName: admin?.name || org.name,
        warRoom: org.constituencyName,
        electionType: formatElectionLabel(org.electionType),
        seatsAllocated,
        seatsUsed,
        tokensThisMonth: seatsUsed * 250000,
        tokenCap: seatsAllocated * 1000000,
        sentimentQueries: seatsUsed * 420,
        speechGenerations: seatsUsed * 18,
        status: seatsUsed >= seatsAllocated ? "Quota Warning" : "Healthy",
      };
    });
  }

  async updateAiQuota(actorUserId: string, orgId: string, additionalSeats: number) {
    const updated = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        hasAiMode: true,
        aiSeatsLimit: { increment: Math.max(1, Number(additionalSeats || 1)) },
      },
    });
    await this.logAudit(actorUserId, "UPDATE_AI_QUOTA", "Organization", orgId, {
      additionalSeats,
    });
    return updated;
  }

  async getAudits(search?: string, moduleName?: string) {
    const logs = await this.prisma.auditLog.findMany({
      include: {
        user: { select: { email: true, name: true, role: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return logs
      .map((l) => ({
        id: l.id,
        timestamp: l.createdAt.toISOString().replace("T", " ").slice(0, 19),
        actor: l.user?.email || l.user?.name || "system@indiata.in",
        role: l.user?.role || "SYSTEM",
        action: l.action,
        module: l.resource,
        affectedEntity: l.resource,
        reference: l.resourceId || l.id.slice(0, 8),
        result: "Success" as const,
      }))
      .filter((a) => {
        if (
          moduleName &&
          moduleName !== "ALL" &&
          !a.module.toLowerCase().includes(moduleName.toLowerCase())
        ) {
          return false;
        }
        if (search && search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            a.action.toLowerCase().includes(q) ||
            a.actor.toLowerCase().includes(q) ||
            a.module.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }
}
