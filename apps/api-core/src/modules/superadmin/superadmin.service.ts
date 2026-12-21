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
  PayoutStatus,
  PlanType,
  Role,
  UserStatus,
} from "@prisma/client";
import { ReviewDistributorApplicationDto } from "@rajtantra/common-types";
import {
  parseFlaggedFields,
  resolvePrivateKycFilePath,
} from "../../common/utils/distributor-kyc.util";

function formatElectionLabel(raw: string): string {
  const norm = (raw || "").toUpperCase();
  if (norm.includes("LOK")) return "Lok Sabha";
  if (norm.includes("MUNICIPAL") || norm.includes("CORP")) return "Municipal Corporation";
  if (norm.includes("ZILLA")) return "Zilla Parishad";
  if (norm.includes("NAGAR")) return "Nagar Parishad";
  if (norm.includes("GRAM")) return "Gram Panchayat";
  return "Vidhan Sabha";
}

function toDbElectionType(raw?: string): string {
  const norm = (raw || "VIDHAN_SABHA").toUpperCase();
  if (norm.includes("LOK")) return "LOK_SABHA";
  if (norm.includes("MUNICIPAL")) return "MUNICIPAL_CORPORATION";
  if (norm.includes("ZILLA")) return "ZILLA_PARISHAD";
  if (norm.includes("NAGAR")) return "NAGAR_PARISHAD";
  if (norm.includes("GRAM")) return "GRAM_PANCHAYAT";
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

    const [orgs, pendingEnquiries, pendingPayouts, settledSum] = await Promise.all([
      this.prisma.organization.findMany({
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
        pendingRequests: pendingEnquiries,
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

  async getPendingApprovals() {
    const enquiries = await this.prisma.registrationEnquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return enquiries.map((e) => ({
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
  }

  async handlePendingApproval(
    actorUserId: string,
    id: string,
    action: "approve" | "reject" | "verify",
  ) {
    const enquiry = await this.prisma.registrationEnquiry.findUnique({
      where: { id },
    });
    if (!enquiry) {
      throw new NotFoundException(`Approval item '${id}' not found.`);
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
          state: String(body.state || "Maharashtra").trim(),
          district: String(body.district || "Pune").trim(),
          constituencyName: String(body.constituencyName || name).trim(),
          electionType: toDbElectionType(body.electionType),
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
        where: { id },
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

    const updated = await this.prisma.organization.update({
      where: { id },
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
    const orgs = await this.prisma.organization.findMany({
      include: {
        distributor: { select: { companyName: true } },
        users: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return orgs
      .map((org) => {
        const admin =
          org.users.find((u) => u.role === Role.CANDIDATE_ADMIN) || org.users[0];
        const uiStatus =
          org.status === OrganizationStatus.ACTIVE
            ? "Active"
            : org.status === OrganizationStatus.SUSPENDED
              ? "Suspended"
              : org.status === OrganizationStatus.PENDING
                ? "Pending"
                : "Inactive";

        return {
          id: org.id,
          adminUserId: admin?.id,
          name: admin?.name || org.name,
          marathiName: admin?.name || org.name,
          username: admin?.email || org.slug,
          email: admin?.email || "",
          phone: admin?.phone || "",
          isWhatsAppBound: Boolean(admin?.phone),
          whatsAppApiStatus: admin?.phone ? "INTEGRATED" : "UNBOUND",
          party: "Alliance",
          partyMarathi: "आघाडी",
          symbol: "Official",
          electionType: formatElectionLabel(org.electionType),
          electionName: `${org.constituencyName} Election`,
          electionYear: "2026",
          geography: `${org.constituencyName}, ${org.district}`,
          accountType: org.planType === PlanType.TRIAL_5D ? "Demo" : "Sale",
          status: uiStatus,
          subscriptionStatus:
            org.status === OrganizationStatus.EXPIRED ? "Expired" : "Active",
          planName: org.planType.replace(/_/g, " "),
          planType: org.planType,
          usersUsed: org.users.length,
          usersAllowed: 250,
          aiAccess: org.hasAiMode,
          aiSeats: org.aiSeatsLimit,
          campaignStatus: org.status === OrganizationStatus.ACTIVE ? "Active" : "Paused",
          acquisitionSource: org.distributorId ? "Distributor" : "Direct",
          acquisitionDistributor: org.distributor?.companyName || "Direct Platform",
          pendingEnquiries: 0,
          appName: `${org.constituencyName} Connect`,
          slipUrl: `https://slip.indiata.in/${org.slug}`,
          pdfAccess: true,
          excelAccess: true,
          imageAccess: true,
          apkAccess: true,
          createdAt: org.createdAt.toISOString().slice(0, 10),
          expiresAt: new Date(org.createdAt.getTime() + 365 * 86400000)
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
            c.phone.toLowerCase().includes(q)
          );
        }
        return true;
      });
  }

  async addCandidate(actorUserId: string, body: Record<string, any>) {
    const candidateName = String(body.name || "New Candidate").trim();
    const constituency = String(
      body.geography || body.constituencyName || `${candidateName} Constituency`,
    ).trim();
    const slug = `${candidateName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${randomUUID().slice(0, 5)}`;

    const email =
      String(body.email || "").trim().toLowerCase() || `${slug}@candidate.indiata.in`;
    const phone =
      String(body.phone || "").trim() ||
      `+9199${Math.floor(10000000 + Math.random() * 89999999)}`;
    const hasExplicitPassword = Boolean(
      body.password && String(body.password).trim(),
    );
    const rawPassword = hasExplicitPassword
      ? String(body.password).trim()
      : generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const createdOrg = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: `${candidateName} War Room`,
          slug,
          state: String(body.state || "Maharashtra"),
          district: String(body.district || "Pune"),
          constituencyName: constituency,
          electionType: toDbElectionType(body.electionType),
          status: OrganizationStatus.ACTIVE,
          planType: toDbPlanType(body.planType),
          hasAiMode: Boolean(body.aiAccess),
          aiSeatsLimit: Number(body.aiSeats ?? 5),
          distributorId: body.distributorId || null,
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
        orgName: createdOrg.name,
        candidateName,
        email,
        phone,
        tempPassword: rawPassword,
      });
    }

    await this.logAudit(actorUserId, "ONBOARD_CANDIDATE", "Organization", createdOrg.id, {
      candidateName,
      email,
    });
    void this.redis?.del("superadmin:dashboard:overview");

    return {
      id: createdOrg.id,
      name: candidateName,
      email,
      phone,
      geography: constituency,
      status: "Active",
      ...(exposeTempPassword ? { tempPassword: rawPassword } : {}),
    };
  }

  async toggleCandidateStatus(actorUserId: string, orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new NotFoundException(`Candidate workspace '${orgId}' not found.`);

    const next =
      org.status === OrganizationStatus.ACTIVE
        ? OrganizationStatus.SUSPENDED
        : OrganizationStatus.ACTIVE;

    await this.prisma.organization.update({
      where: { id: orgId },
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
    const enquiries = await this.prisma.registrationEnquiry.findMany({
      orderBy: { createdAt: "desc" },
    });

    return enquiries.map((e) => ({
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
  }

  async handleCandidateRequest(
    actorUserId: string,
    id: string,
    action: "approve" | "decline",
  ) {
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
      include: { _count: { select: { organizations: true } } },
      orderBy: { createdAt: "desc" },
    });

    return list
      .map((d) => {
        const displayName =
          d.onboardingType === "SELF_REGISTERED"
            ? d.contactName
            : d.companyName || d.contactName;
        return {
          id: d.id,
          applicationId: d.applicationId,
          onboardingType: d.onboardingType,
          name: displayName,
          contactPerson: d.contactName,
          email: d.email,
          phone: d.phone,
          isWhatsAppBound: true,
          whatsAppApiStatus: "INTEGRATED",
          city: d.cityTaluka || d.district || "Pune",
          state: d.state || "Maharashtra",
          status: d.status,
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
    const resolved = resolvePrivateKycFilePath(keyMap[docType]);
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
    const buffer = readFileSync(filePath);
    const ext = extname(filePath).toLowerCase();
    const mimeType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".png"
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
    const companyName = String(body.name || body.companyName || "").trim();
    const contactName = String(body.contactPerson || body.contactName || companyName).trim();
    const email = String(body.email || "").trim();
    const phone = String(body.phone || "").trim();

    if (!companyName || !email || !phone) {
      throw new BadRequestException("Company name, email, and phone are required.");
    }

    const created = await this.prisma.distributor.create({
      data: {
        companyName,
        contactName,
        email,
        phone,
        status: DistributorStatus.ACTIVE,
        commissionRatePct: Number(body.commissionRatePct ?? 20),
      },
    });

    await this.logAudit(actorUserId, "CREATE_DISTRIBUTOR", "Distributor", created.id, {
      companyName,
    });
    return created;
  }

  async toggleDistributorStatus(actorUserId: string, id: string) {
    const dist = await this.prisma.distributor.findUnique({ where: { id } });
    if (!dist) throw new NotFoundException(`Distributor '${id}' not found.`);

    const next =
      dist.status === DistributorStatus.ACTIVE
        ? DistributorStatus.INACTIVE
        : DistributorStatus.ACTIVE;

    const updated = await this.prisma.distributor.update({
      where: { id },
      data: { status: next },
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
