import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  CreateDpdpRequestDto,
  CreateExpenseEntryDto,
  DpdpRequestStatus,
  DpdpRequestType,
  ExpenseApprovalStatus,
  UpdateDpdpRequestStatusDto,
  UpdateDpdpSettingsDto,
  UpdateExpenseEntryStatusDto,
  UpsertExpenseConfigDto,
} from "@rajtantra/common-types";
import { assertKaryakartaExtraPermission } from "../../common/utils/karyakarta-scope.util";

export type ExpenseThresholdLevel =
  | "NORMAL"
  | "WARNING_80_PCT"
  | "EXCEEDED_100_PCT";

@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  private defaultLimitForElectionType(electionType?: string | null): number {
    const normalized = (electionType || "").toUpperCase();
    if (normalized.includes("LOK") || normalized.includes("PARLIAMENT")) {
      return 9500000;
    }
    if (normalized.includes("MUNICIPAL") || normalized.includes("CORP")) {
      return 1500000;
    }
    if (normalized.includes("ZILLA") || normalized.includes("PANCHAYAT")) {
      return 1000000;
    }
    return 4000000;
  }

  private maskPhoneNumber(raw?: string | null): string | null {
    if (!raw || !raw.trim()) return null;
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 4) return "******";
    const last4 = digits.slice(-4);
    return `******${last4}`;
  }

  private computeThresholdMetrics(
    totalSpentInr: number,
    statutoryLimitInr: number,
    alertThresholdPct: number,
  ): {
    remainingInr: number;
    utilizationPct: number;
    thresholdLevel: ExpenseThresholdLevel;
    isWarning80Pct: boolean;
    alertMessage: string | null;
  } {
    const safeLimit = statutoryLimitInr > 0 ? statutoryLimitInr : 4000000;
    const utilizationPct = Number(((totalSpentInr / safeLimit) * 100).toFixed(2));
    const remainingInr = Number(Math.max(0, safeLimit - totalSpentInr).toFixed(2));

    let thresholdLevel: ExpenseThresholdLevel = "NORMAL";
    let alertMessage: string | null = null;

    if (utilizationPct >= 100) {
      thresholdLevel = "EXCEEDED_100_PCT";
      alertMessage = `CRITICAL ECI CAP BREACH RISK: Campaign expenditure has reached ${utilizationPct}% of the statutory ₹${safeLimit.toLocaleString("en-IN")} limit. Freeze non-essential spend and reconcile bills with RO Desk immediately.`;
    } else if (utilizationPct >= alertThresholdPct) {
      thresholdLevel = "WARNING_80_PCT";
      alertMessage = `ECI 80% GUARDRAIL WARNING: Expenditure has crossed ${utilizationPct}% (threshold ${alertThresholdPct}%) of the ₹${safeLimit.toLocaleString("en-IN")} statutory limit. Only ₹${remainingInr.toLocaleString("en-IN")} headroom remains.`;
    }

    return {
      remainingInr,
      utilizationPct,
      thresholdLevel,
      isWarning80Pct: thresholdLevel !== "NORMAL",
      alertMessage,
    };
  }

  async getComplianceOverview(organizationId: string, user?: AuthenticatedUser) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "EXPENSE_MANAGEMENT",
      "ECI Expense Tracker access is not enabled for your account. Contact your Candidate Admin.",
    );

    const [org, config, entries, dpdpSetting, dpdpRequests, complianceAudits] =
      await Promise.all([
        this.prisma.organization.findUnique({
          where: { id: organizationId },
          select: {
            id: true,
            name: true,
            constituencyName: true,
            electionType: true,
            district: true,
            state: true,
          },
        }),
        this.prisma.campaignExpenseConfig.findUnique({
          where: { organizationId },
        }),
        this.prisma.campaignExpenseEntry.findMany({
          where: { organizationId },
          orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
          take: 200,
        }),
        this.prisma.dpdpComplianceSetting.findUnique({
          where: { organizationId },
        }),
        this.prisma.dpdpConsentAndRequestLog.findMany({
          where: { organizationId },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        this.prisma.auditLog.count({
          where: {
            organizationId,
            resource: { in: ["CampaignExpense", "DpdpCompliance"] },
          },
        }),
      ]);

    const defaultLimit = this.defaultLimitForElectionType(org?.electionType);
    const statutoryLimitInr = config
      ? Number(config.statutoryLimitInr)
      : defaultLimit;
    const alertThresholdPct = config?.alertThresholdPct ?? 80;

    let totalSpentInr = 0;
    let verifiedSpentInr = 0;
    let flaggedMccCount = 0;
    const categoryTotals = new Map<
      string,
      { totalInr: number; count: number }
    >();

    const normalizedEntries = entries.map((e) => {
      const amount = Number(e.amountInr);
      totalSpentInr += amount;
      if (e.approvalStatus === ExpenseApprovalStatus.VERIFIED_FOR_ECI) {
        verifiedSpentInr += amount;
      }
      if (
        !e.mccApproved ||
        e.approvalStatus === ExpenseApprovalStatus.FLAGGED_MCC
      ) {
        flaggedMccCount += 1;
      }
      const prev = categoryTotals.get(e.category) ?? { totalInr: 0, count: 0 };
      categoryTotals.set(e.category, {
        totalInr: prev.totalInr + amount,
        count: prev.count + 1,
      });

      return {
        ...e,
        amountInr: amount,
      };
    });

    totalSpentInr = Number(totalSpentInr.toFixed(2));
    verifiedSpentInr = Number(verifiedSpentInr.toFixed(2));

    const categoryBreakdown = Array.from(categoryTotals.entries())
      .map(([category, stats]) => ({
        category,
        totalInr: Number(stats.totalInr.toFixed(2)),
        count: stats.count,
        sharePct:
          totalSpentInr > 0
            ? Number(((stats.totalInr / totalSpentInr) * 100).toFixed(1))
            : 0,
      }))
      .sort((a, b) => b.totalInr - a.totalInr);

    const thresholdMetrics = this.computeThresholdMetrics(
      totalSpentInr,
      statutoryLimitInr,
      alertThresholdPct,
    );

    const effectiveDpdp = dpdpSetting ?? {
      id: "default-dpdp-policy",
      organizationId,
      encryptionStandard: "AES-256-GCM / TLS 1.3",
      maskPhoneInExports: true,
      requireConsentForSurveys: true,
      retentionDaysPostPoll: 180,
      dpoName: org?.name ? `${org.name} Compliance Officer` : "Campaign DPO",
      dpoEmail: "dpo@rajtantra-campaign.in",
      dpoPhone: null,
      privacyNoticeText:
        "Voter contact & civic issue data collected during door-to-door outreach is encrypted in transit (TLS 1.3) and at rest, strictly used for constituency outreach under Digital Personal Data Protection (DPDP) Act, 2023 safeguards, masked on CSV/PDF exports, and purged per retention schedule.",
      lastSecurityAuditAt: null,
      updatedById: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const openErasureOrReviewCount = dpdpRequests.filter(
      (r) => r.status === DpdpRequestStatus.PENDING_REVIEW,
    ).length;
    const totalConsentCaptured = dpdpRequests.filter(
      (r) =>
        r.requestType === DpdpRequestType.CONSENT_CAPTURE &&
        (r.status === DpdpRequestStatus.GRANTED ||
          r.status === DpdpRequestStatus.COMPLETED),
    ).length;

    let complianceScorePct = 60;
    if (effectiveDpdp.maskPhoneInExports) complianceScorePct += 15;
    if (effectiveDpdp.requireConsentForSurveys) complianceScorePct += 15;
    if (effectiveDpdp.lastSecurityAuditAt) complianceScorePct += 10;

    return {
      organization: org,
      expenseSummary: {
        config: {
          electionTier:
            config?.electionTier ?? org?.electionType ?? "ASSEMBLY",
          statutoryLimitInr,
          alertThresholdPct,
          bankAccountLast4: config?.bankAccountLast4 ?? null,
          roSubmissionDesk: config?.roSubmissionDesk ?? null,
          alertTriggeredAt: config?.alertTriggeredAt ?? null,
        },
        totalSpentInr,
        verifiedSpentInr,
        flaggedMccCount,
        entriesCount: normalizedEntries.length,
        categoryBreakdown,
        ...thresholdMetrics,
      },
      expenses: normalizedEntries,
      dpdpSettings: effectiveDpdp,
      dpdpRequests,
      dpdpPosture: {
        encryptionStandard: effectiveDpdp.encryptionStandard,
        maskPhoneInExports: effectiveDpdp.maskPhoneInExports,
        requireConsentForSurveys: effectiveDpdp.requireConsentForSurveys,
        retentionDaysPostPoll: effectiveDpdp.retentionDaysPostPoll,
        openErasureOrReviewCount,
        totalConsentCaptured,
        auditTrailEventsCount: complianceAudits,
        complianceScorePct,
      },
    };
  }

  async upsertExpenseConfig(
    organizationId: string,
    user: AuthenticatedUser,
    dto: UpsertExpenseConfigDto,
  ) {
    const existingEntries = await this.prisma.campaignExpenseEntry.findMany({
      where: { organizationId },
      select: { amountInr: true },
    });
    const totalSpent = existingEntries.reduce(
      (sum, row) => sum + Number(row.amountInr),
      0,
    );
    const metrics = this.computeThresholdMetrics(
      totalSpent,
      dto.statutoryLimitInr,
      dto.alertThresholdPct,
    );

    const saved = await this.prisma.campaignExpenseConfig.upsert({
      where: { organizationId },
      create: {
        id: randomUUID(),
        organizationId,
        electionTier: dto.electionTier,
        statutoryLimitInr: dto.statutoryLimitInr,
        alertThresholdPct: dto.alertThresholdPct,
        bankAccountLast4: dto.bankAccountLast4 ?? null,
        roSubmissionDesk: dto.roSubmissionDesk ?? null,
        alertTriggeredAt: metrics.isWarning80Pct ? new Date() : null,
        updatedById: user.id,
      },
      update: {
        electionTier: dto.electionTier,
        statutoryLimitInr: dto.statutoryLimitInr,
        alertThresholdPct: dto.alertThresholdPct,
        bankAccountLast4: dto.bankAccountLast4 ?? null,
        roSubmissionDesk: dto.roSubmissionDesk ?? null,
        alertTriggeredAt: metrics.isWarning80Pct ? new Date() : null,
        updatedById: user.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "UPDATE_ECI_EXPENSE_CONFIG",
        resource: "CampaignExpense",
        resourceId: saved.id,
        diff: JSON.stringify({
          electionTier: dto.electionTier,
          statutoryLimitInr: dto.statutoryLimitInr,
          alertThresholdPct: dto.alertThresholdPct,
          utilizationPct: metrics.utilizationPct,
        }),
      },
    });

    return {
      config: {
        ...saved,
        statutoryLimitInr: Number(saved.statutoryLimitInr),
      },
      ...metrics,
    };
  }

  async createExpenseEntry(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CreateExpenseEntryDto,
  ) {
    await assertKaryakartaExtraPermission(
      this.prisma,
      user,
      "EXPENSE_MANAGEMENT",
      "ECI Expense Tracker access is not enabled for your account. Contact your Candidate Admin.",
    );

    const parsedDate = new Date(dto.expenseDate);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new BadRequestException("Invalid expenseDate provided.");
    }

    const [org, existingConfig] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { electionType: true },
      }),
      this.prisma.campaignExpenseConfig.findUnique({
        where: { organizationId },
      }),
    ]);

    const statutoryLimitInr = existingConfig
      ? Number(existingConfig.statutoryLimitInr)
      : this.defaultLimitForElectionType(org?.electionType);
    const alertThresholdPct = existingConfig?.alertThresholdPct ?? 80;

    const approvalStatus = dto.mccApproved
      ? ExpenseApprovalStatus.RECORDED
      : ExpenseApprovalStatus.FLAGGED_MCC;

    const entry = await this.prisma.campaignExpenseEntry.create({
      data: {
        id: randomUUID(),
        organizationId,
        category: dto.category,
        title: dto.title,
        vendorName: dto.vendorName,
        amountInr: dto.amountInr,
        expenseDate: parsedDate,
        paymentMode: dto.paymentMode,
        invoiceNumber: dto.invoiceNumber ?? null,
        receiptUrl: dto.receiptUrl ?? null,
        mccApproved: dto.mccApproved,
        boothNumber: dto.boothNumber ?? null,
        notes: dto.notes ?? null,
        approvalStatus,
        loggedById: user.id,
        loggedByName: user.name || user.phone || "Campaign Staff",
      },
    });

    const allEntries = await this.prisma.campaignExpenseEntry.findMany({
      where: { organizationId },
      select: { amountInr: true },
    });
    const totalSpent = allEntries.reduce(
      (sum, row) => sum + Number(row.amountInr),
      0,
    );
    const metrics = this.computeThresholdMetrics(
      totalSpent,
      statutoryLimitInr,
      alertThresholdPct,
    );

    if (metrics.isWarning80Pct) {
      await this.prisma.campaignExpenseConfig.upsert({
        where: { organizationId },
        create: {
          id: randomUUID(),
          organizationId,
          electionTier: org?.electionType ?? "ASSEMBLY",
          statutoryLimitInr,
          alertThresholdPct,
          alertTriggeredAt: new Date(),
          updatedById: user.id,
        },
        update: {
          alertTriggeredAt: existingConfig?.alertTriggeredAt ?? new Date(),
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: metrics.isWarning80Pct
          ? "EXPENSE_THRESHOLD_80_PCT_ALERT"
          : "CREATE_ECI_EXPENSE",
        resource: "CampaignExpense",
        resourceId: entry.id,
        diff: JSON.stringify({
          title: dto.title,
          amountInr: dto.amountInr,
          category: dto.category,
          utilizationPct: metrics.utilizationPct,
          thresholdLevel: metrics.thresholdLevel,
        }),
      },
    });

    return {
      entry: {
        ...entry,
        amountInr: Number(entry.amountInr),
      },
      totalSpentInr: Number(totalSpent.toFixed(2)),
      ...metrics,
    };
  }

  async updateExpenseStatus(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: UpdateExpenseEntryStatusDto,
  ) {
    const existing = await this.prisma.campaignExpenseEntry.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`Expense entry '${id}' not found.`);
    }

    const updated = await this.prisma.campaignExpenseEntry.update({
      where: { id },
      data: {
        approvalStatus: dto.approvalStatus,
        ...(dto.mccApproved !== undefined
          ? { mccApproved: dto.mccApproved }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        verifiedById: user.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "UPDATE_ECI_EXPENSE_STATUS",
        resource: "CampaignExpense",
        resourceId: id,
        diff: JSON.stringify({
          previousStatus: existing.approvalStatus,
          newStatus: dto.approvalStatus,
        }),
      },
    });

    return {
      ...updated,
      amountInr: Number(updated.amountInr),
    };
  }

  async deleteExpenseEntry(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
  ) {
    const existing = await this.prisma.campaignExpenseEntry.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`Expense entry '${id}' not found.`);
    }

    await this.prisma.campaignExpenseEntry.delete({ where: { id } });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "DELETE_ECI_EXPENSE",
        resource: "CampaignExpense",
        resourceId: id,
        diff: JSON.stringify({
          title: existing.title,
          amountInr: Number(existing.amountInr),
        }),
      },
    });

    return { deletedId: id };
  }

  async updateDpdpSettings(
    organizationId: string,
    user: AuthenticatedUser,
    dto: UpdateDpdpSettingsDto,
  ) {
    const auditTime = dto.markAuditVerified ? new Date() : undefined;

    const saved = await this.prisma.dpdpComplianceSetting.upsert({
      where: { organizationId },
      create: {
        id: randomUUID(),
        organizationId,
        encryptionStandard: "AES-256-GCM / TLS 1.3",
        maskPhoneInExports: dto.maskPhoneInExports,
        requireConsentForSurveys: dto.requireConsentForSurveys,
        retentionDaysPostPoll: dto.retentionDaysPostPoll,
        dpoName: dto.dpoName,
        dpoEmail: dto.dpoEmail,
        dpoPhone: dto.dpoPhone ?? null,
        privacyNoticeText: dto.privacyNoticeText,
        lastSecurityAuditAt: auditTime ?? new Date(),
        updatedById: user.id,
      },
      update: {
        maskPhoneInExports: dto.maskPhoneInExports,
        requireConsentForSurveys: dto.requireConsentForSurveys,
        retentionDaysPostPoll: dto.retentionDaysPostPoll,
        dpoName: dto.dpoName,
        dpoEmail: dto.dpoEmail,
        dpoPhone: dto.dpoPhone ?? null,
        privacyNoticeText: dto.privacyNoticeText,
        ...(auditTime ? { lastSecurityAuditAt: auditTime } : {}),
        updatedById: user.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "UPDATE_DPDP_PRIVACY_POLICY",
        resource: "DpdpCompliance",
        resourceId: saved.id,
        diff: JSON.stringify({
          maskPhoneInExports: dto.maskPhoneInExports,
          requireConsentForSurveys: dto.requireConsentForSurveys,
          retentionDaysPostPoll: dto.retentionDaysPostPoll,
          dpoEmail: dto.dpoEmail,
        }),
      },
    });

    return saved;
  }

  async createDpdpRequest(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CreateDpdpRequestDto,
  ) {
    const initialStatus =
      dto.requestType === DpdpRequestType.CONSENT_CAPTURE
        ? DpdpRequestStatus.GRANTED
        : DpdpRequestStatus.PENDING_REVIEW;

    const created = await this.prisma.dpdpConsentAndRequestLog.create({
      data: {
        id: randomUUID(),
        organizationId,
        requestType: dto.requestType,
        citizenName: dto.citizenName,
        epicId: dto.epicId ?? null,
        phoneMasked: this.maskPhoneNumber(dto.phoneRaw),
        purposeLabel: dto.purposeLabel,
        status: initialStatus,
        resolutionNotes: dto.resolutionNotes ?? null,
        recordedById: user.id,
        recordedByName: user.name || user.phone || "Compliance Desk",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: `DPDP_${dto.requestType}`,
        resource: "DpdpCompliance",
        resourceId: created.id,
        diff: JSON.stringify({
          requestType: dto.requestType,
          citizenName: dto.citizenName,
          status: initialStatus,
        }),
      },
    });

    return created;
  }

  async updateDpdpRequestStatus(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: UpdateDpdpRequestStatusDto,
  ) {
    const existing = await this.prisma.dpdpConsentAndRequestLog.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`DPDP request log '${id}' not found.`);
    }

    const updated = await this.prisma.dpdpConsentAndRequestLog.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.resolutionNotes !== undefined
          ? { resolutionNotes: dto.resolutionNotes }
          : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "UPDATE_DPDP_REQUEST_STATUS",
        resource: "DpdpCompliance",
        resourceId: id,
        diff: JSON.stringify({
          previousStatus: existing.status,
          newStatus: dto.status,
        }),
      },
    });

    return updated;
  }
}
