import { resolveGeography } from "../geography/geography.service";
import { StorageService } from "../storage/storage.service";
import {
  Injectable,
  Optional,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  UserRole,
  QueryTransactionsDto,
  RecordTransactionDto,
  QueryPayoutsDto,
  RequestPayoutDto,
  QueryCandidatesDto,
  OnboardCandidateDto,
  QueryEnquiriesDto,
  CreateEnquiryDto,
  UpdateBankDetailsDto,
  UpdateCandidatePermissionsDto,
  ResubmitDistributorKycDto,
  KARYAKARTA_ACCESS_MODULES,
} from "@rajtantra/common-types";
import { OrganizationStatus, Prisma, PlanType, TransactionStatus, UserStatus } from "@prisma/client";
import { RedisService } from "../../redis/redis.service";
import { candidateDeclinedAction } from "../../common/utils/candidate-review.util";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import {
  generateTemporaryPassword,
  isNonProductionEnv,
  logDevCandidateCredentials,
} from "../../common/utils/temp-password.util";
import {
  parseWorkforceScope,
  serializeWorkforceScope,
} from "../../common/utils/karyakarta-scope.util";
import {
  extractPortalSettingsBundle,
  mergeCandidateEntitlements,
} from "../../common/utils/feature-entitlements.util";
import {
  encryptAadhaar,
  hashAadhaar,
  maskAadhaar,
  parseFlaggedFields,
} from "../../common/utils/distributor-kyc.util";

@Injectable()
export class DistributorService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly redis?: RedisService) {}

  async resolveDistributor(user: AuthenticatedUser, distributorId?: string) {
    const distributor = await this.findLinkedDistributor(user, distributorId);
    if (user.kycResubmitOnly || !distributor.canAccessPortal ||
        !["ACTIVE", "APPROVED_ACTIVE"].includes(distributor.status)) {
      throw new ForbiddenException("Distributor portal access denied.");
    }
    return distributor;
  }

  // ==========================================================================
  // 1. COMMERCIAL LEDGER & FINANCIAL TELEMETRY
  // ==========================================================================

  async getLedgerSummary(distributorId: string) {
    const distributor = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });

    if (!distributor) {
      throw new NotFoundException(`Distributor '${distributorId}' not found`);
    }

    const [transactions, payouts, totalCandidates, activeCandidates] = await Promise.all([
      this.prisma.distributorTransaction.findMany({
        where: { distributorId },
      }),
      this.prisma.distributorPayout.findMany({
        where: { distributorId },
      }),
      this.prisma.organization.count({
        where: { distributorId },
      }),
      this.prisma.organization.count({
        where: { distributorId, status: "ACTIVE" },
      }),
    ]);

    const completedTxns = transactions.filter((t) => t.status === "COMPLETED");
    const grossTurnover = completedTxns.reduce((sum, t) => sum + Number(t.grossAmount), 0);
    const totalCommission = completedTxns.reduce((sum, t) => sum + Number(t.commissionAmount), 0);

    const settledPayouts = payouts
      .filter((p) => p.status === "SETTLED")
      .reduce((sum, p) => sum + Number(p.amount), 0);

    const pendingPayouts = payouts
      .filter((p) => p.status === "PENDING" || p.status === "APPROVED")
      .reduce((sum, p) => sum + Number(p.amount), 0);

    const availableBalance = Math.max(0, totalCommission - settledPayouts - pendingPayouts);

    const recentEarningsMonthly = [
      { month: "Jan 2026", gross: 350000, commission: 70000 },
      { month: "Feb 2026", gross: 420000, commission: 84000 },
      { month: "Mar 2026", gross: 500000, commission: 100000 },
      { month: "Current", gross: grossTurnover, commission: totalCommission },
    ];

    return {
      distributorId: distributor.id,
      companyName: distributor.companyName,
      contactName: distributor.contactName,
      commissionRatePct: Number(distributor.commissionRatePct),
      grossTurnover,
      totalCommission,
      settledPayouts,
      pendingPayouts,
      availableBalance,
      totalCandidates,
      activeCandidates,
      bankDetails: {
        bankAccountName: distributor.bankAccountName,
        bankAccountNumber: distributor.bankAccountNumber,
        bankIfsc: distributor.bankIfsc,
        bankName: distributor.bankName,
      },
      recentEarningsMonthly,
    };
  }

  // ==========================================================================
  // 2. TRANSACTIONS LEDGER
  // ==========================================================================

  async getTransactions(distributorId: string, query: QueryTransactionsDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.DistributorTransactionWhereInput = {
      distributorId,
    };

    if (query.status) {
      where.status = query.status as any;
    }

    if (query.search) {
      where.OR = [
        { transactionRef: { contains: query.search } },
        { utrNumber: { contains: query.search } },
        { organization: { name: { contains: query.search } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.distributorTransaction.count({ where }),
      this.prisma.distributorTransaction.findMany({
        where,
        include: {
          organization: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const transactions = items.map((t) => {
      const org = t.organization?.distributorId === distributorId ? t.organization : null;
      return {
        id: t.id,
        transactionRef: t.transactionRef,
        organizationId: org?.id ?? null,
        candidateName: org?.name || "Constituency Candidate",
        constituency: org?.constituencyName || "Maharashtra Assembly",
        planType: t.planType,
        grossAmount: Number(t.grossAmount),
        commissionRatePct: Number(t.commissionRatePct),
        commissionAmount: Number(t.commissionAmount),
        status: t.status,
        paymentMethod: t.paymentMethod,
        utrNumber: t.utrNumber,
        receiptUrl: t.receiptUrl,
        settledAt: t.settledAt,
        createdAt: t.createdAt,
      };
    });

    return {
      transactions,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async recordTransaction(distributorId: string, dto: RecordTransactionDto) {
    const distributor = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });

    if (!distributor) {
      throw new NotFoundException(`Distributor '${distributorId}' not found`);
    }

    if (dto.organizationId) {
      const candidate = await this.prisma.organization.findFirst({
        where: { id: dto.organizationId, distributorId },
        select: {
          id: true, status: true,
          auditLogs: { where: { action: candidateDeclinedAction }, select: { id: true }, take: 1 },
        },
      });
      if (!candidate) throw new ForbiddenException("Candidate is outside your distributor account.");
      if (candidate.status === OrganizationStatus.PENDING || candidate.auditLogs?.length) {
        throw new BadRequestException("Candidate payments require Super Admin approval.");
      }
    }

    const commissionRate = dto.commissionRatePct || Number(distributor.commissionRatePct) || 20;
    const commissionAmount = Number(((dto.grossAmount * commissionRate) / 100).toFixed(2));
    const transactionRef = `TXN-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    const txn = await this.prisma.distributorTransaction.create({
      data: {
        transactionRef,
        distributorId,
        organizationId: dto.organizationId,
        planType: dto.planType as PlanType,
        grossAmount: dto.grossAmount,
        commissionRatePct: commissionRate,
        commissionAmount,
        status: "COMPLETED",
        paymentMethod: dto.paymentMethod || "Bank Transfer (NEFT)",
        utrNumber: dto.utrNumber || `UTR-${Date.now().toString().slice(-8)}`,
        settledAt: new Date(),
      },
      include: {
        organization: true,
      },
    });

    return {
      id: txn.id,
      transactionRef: txn.transactionRef,
      grossAmount: Number(txn.grossAmount),
      commissionAmount: Number(txn.commissionAmount),
      commissionRatePct: Number(txn.commissionRatePct),
      status: txn.status,
      paymentMethod: txn.paymentMethod,
      utrNumber: txn.utrNumber,
      createdAt: txn.createdAt,
    };
  }

  // ==========================================================================
  // 3. PAYOUT WITHDRAWAL REQUESTS
  // ==========================================================================

  async getPayouts(distributorId: string, query: QueryPayoutsDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.DistributorPayoutWhereInput = {
      distributorId,
    };

    if (query.status) {
      where.status = query.status as any;
    }

    const [total, items] = await Promise.all([
      this.prisma.distributorPayout.count({ where }),
      this.prisma.distributorPayout.findMany({
        where,
        orderBy: { requestedAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const payouts = items.map((p) => ({
      id: p.id,
      payoutNumber: p.payoutNumber,
      amount: Number(p.amount),
      status: p.status,
      requestedAt: p.requestedAt,
      settledAt: p.settledAt,
      utrNumber: p.utrNumber,
      remarks: p.remarks,
    }));

    return {
      payouts,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async requestPayout(distributorId: string, dto: RequestPayoutDto) {
    const summary = await this.getLedgerSummary(distributorId);

    if (dto.amount > summary.availableBalance) {
      throw new BadRequestException(
        `Requested payout ₹${dto.amount.toLocaleString()} exceeds available wallet balance ₹${summary.availableBalance.toLocaleString()}`,
      );
    }

    const payoutNumber = `PAY-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    const payout = await this.prisma.distributorPayout.create({
      data: {
        payoutNumber,
        distributorId,
        amount: dto.amount,
        status: "PENDING",
        remarks: dto.remarks || "Franchise commission payout withdrawal",
      },
    });

    return {
      success: true,
      message: `Payout request ${payoutNumber} submitted successfully for ₹${dto.amount.toLocaleString()}`,
      payout: {
        id: payout.id,
        payoutNumber: payout.payoutNumber,
        amount: Number(payout.amount),
        status: payout.status,
        requestedAt: payout.requestedAt,
        remarks: payout.remarks,
      },
    };
  }

  // ==========================================================================
  // 4. CANDIDATE MANAGEMENT (MANAGED SCOPED TENANTS)
  // ==========================================================================

  async getCandidates(distributorId: string, query: QueryCandidatesDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.OrganizationWhereInput = {
      distributorId,
    };

    if (query.status) {
      where.status = query.status as any;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search } },
        { constituencyName: { contains: query.search } },
        { slug: { contains: query.search } },
        { users: { some: { role: "CANDIDATE_ADMIN", OR: [
          { name: { contains: query.search } },
          { phone: { contains: query.search } },
          { email: { contains: query.search } },
        ] } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.organization.count({ where }),
      this.prisma.organization.findMany({
        where,
        include: {
          users: {
            where: { role: "CANDIDATE_ADMIN" },
            take: 1,
          },
          _count: {
            select: {
              users: true,
              voters: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const candidates = items.map((org) => {
      const adminUser = org.users[0];
      return {
        id: org.id,
        name: org.name,
        code: org.slug ? org.slug.toUpperCase() : org.id.slice(0, 8).toUpperCase(),
        slug: org.slug || org.id,
        candidateName: adminUser?.name || org.name,
        mobile: adminUser?.phone || "—",
        email: adminUser?.email || "—",
        constituency: org.constituencyName,
        district: org.district,
        state: org.state,
        electionType: org.electionType,
        planType: org.planType,
        status: org.status,
        totalUsers: org._count.users,
        totalVoters: org._count.voters,
        createdAt: org.createdAt,
      };
    });

    return {
      candidates,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getCandidateById(distributorId: string, id: string) {
    const org = await this.prisma.organization.findFirst({
      where: {
        id,
        distributorId,
      },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            role: true,
            status: true,
            hasAiSeat: true,
            assignedBooths: true,
          },
        },
        _count: {
          select: {
            voters: true,
            users: true,
          },
        },
      },
    });

    if (!org) {
      throw new NotFoundException(`Candidate organization '${id}' not found`);
    }

    const settingsRow = await (this.prisma as any).portalProfileSettings?.findUnique?.({
      where: { organizationId: org.id },
      select: { settingsJson: true },
    });
    const { featureEntitlements, defaultKaryakartaPermissions } =
      extractPortalSettingsBundle(settingsRow?.settingsJson, org.hasAiMode);

    const karyakartas = org.users
      .filter((u) => u.role === "KARYAKARTA")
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
        };
      });

    return {
      id: org.id,
      name: org.name,
      code: org.slug ? org.slug.toUpperCase() : org.id.slice(0, 8).toUpperCase(),
      slug: org.slug || org.id,
      constituency: org.constituencyName,
      district: org.district,
      state: org.state,
      electionType: org.electionType,
      planType: org.planType,
      hasAiMode: org.hasAiMode,
      status: org.status,
      totalVoters: org._count.voters,
      totalUsers: org._count.users,
      users: org.users.map(({ assignedBooths: _ab, ...rest }) => rest),
      karyakartas,
      featureEntitlements,
      defaultKaryakartaPermissions,
      createdAt: org.createdAt,
    };
  }

  async updateCandidatePermissions(
    distributorId: string,
    candidateId: string,
    dto: UpdateCandidatePermissionsDto,
  ) {
    const org = await this.prisma.organization.findFirst({
      where: {
        id: candidateId,
        distributorId,
      },
      include: {
        users: {
          where: { role: "KARYAKARTA" },
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            status: true,
            hasAiSeat: true,
            assignedBooths: true,
          },
        },
      },
    });

    if (!org) {
      throw new NotFoundException(`Candidate organization '${candidateId}' not found`);
    }

    const delegatableCodes = new Set<string>(
      KARYAKARTA_ACCESS_MODULES.map((m) => m.code),
    );
    const candidateKaryakartaIds = new Set(org.users.map((u) => u.id));

    if (dto.karyakartaModuleAccess) {
      for (const [moduleCode, userIds] of Object.entries(dto.karyakartaModuleAccess)) {
        if (!delegatableCodes.has(moduleCode)) {
          throw new BadRequestException(`Unsupported Karyakarta module '${moduleCode}'.`);
        }
        for (const uid of userIds) {
          if (!candidateKaryakartaIds.has(uid)) {
            throw new BadRequestException(
              "One or more selected Karyakartas do not belong to this candidate.",
            );
          }
        }
      }
    }

    const normalizedEntitlements = mergeCandidateEntitlements(
      dto.featureEntitlements,
      dto.featureEntitlements.aiMode.enabled,
    );

    const existingSettings = await (this.prisma as any).portalProfileSettings?.findUnique?.({
      where: { organizationId: org.id },
      select: { settingsJson: true },
    });
    const { rawSettings, defaultKaryakartaPermissions: prevDefaults } =
      extractPortalSettingsBundle(existingSettings?.settingsJson, org.hasAiMode);

    const nextDefaults =
      dto.defaultKaryakartaPermissions !== undefined
        ? dto.defaultKaryakartaPermissions.filter((c) => delegatableCodes.has(c))
        : prevDefaults;

    const nextSettingsJson = JSON.stringify({
      ...rawSettings,
      featureEntitlements: normalizedEntitlements,
      defaultKaryakartaPermissions: nextDefaults,
    });

    const updatedKaryakartas = await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({
        where: { id: org.id, distributorId },
        data: { hasAiMode: normalizedEntitlements.aiMode.enabled },
      });

      if ((tx as any).portalProfileSettings?.upsert) {
        await (tx as any).portalProfileSettings.upsert({
          where: { organizationId: org.id },
          create: {
            organizationId: org.id,
            configVersion: 1,
            settingsJson: nextSettingsJson,
            updatedBy: "Distributor",
          },
          update: {
            settingsJson: nextSettingsJson,
            updatedBy: "Distributor",
          },
        });
      }

      if (!dto.karyakartaModuleAccess) {
        return org.users.map((u) => {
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
          };
        });
      }

      const results = [];
      for (const k of org.users) {
        const prevScope = parseWorkforceScope(k.assignedBooths);
        const preservedCustom = prevScope.extraPermissions.filter(
          (code) => !delegatableCodes.has(code),
        );
        const grantedForUser: string[] = [];
        for (const mod of KARYAKARTA_ACCESS_MODULES) {
          const assignedIds = dto.karyakartaModuleAccess[mod.code];
          if (Array.isArray(assignedIds) && assignedIds.includes(k.id)) {
            grantedForUser.push(mod.code);
          } else if (assignedIds === undefined && prevScope.extraPermissions.includes(mod.code)) {
            grantedForUser.push(mod.code);
          }
        }
        const nextExtraPermissions = Array.from(
          new Set([...preservedCustom, ...grantedForUser]),
        );

        const nextAssignedBooths = serializeWorkforceScope(prevScope.booths, {
          prabhaag: prevScope.prabhaag,
          voterSerialRange: prevScope.voterSerialRange,
          serialFrom: prevScope.serialFrom,
          serialTo: prevScope.serialTo,
          extraPermissions: nextExtraPermissions,
        });

        await tx.user.update({
          where: { id: k.id, organizationId: org.id, role: "KARYAKARTA" },
          data: { assignedBooths: nextAssignedBooths },
        });

        results.push({
          id: k.id,
          name: k.name,
          phone: k.phone,
          email: k.email,
          status: k.status,
          hasAiSeat: k.hasAiSeat,
          assignedBooths: prevScope.booths,
          extraPermissions: nextExtraPermissions,
        });
      }
      return results;
    });

    return {
      success: true,
      message: "Candidate feature entitlements and Karyakarta access updated successfully.",
      featureEntitlements: normalizedEntitlements,
      defaultKaryakartaPermissions: nextDefaults,
      karyakartas: updatedKaryakartas,
    };
  }

  private candidatePortalSettings(dto: OnboardCandidateDto) {
    const whiteLabel = dto.whiteLabel;
    const permissions = dto.defaultKaryakartaPermissions ?? [];
    if (!whiteLabel && !dto.featureEntitlements && !permissions.length) return undefined;

    const portalSettingsPayload: Record<string, unknown> = {
      configVersion: 1,
      candidateNameEn: dto.candidateName,
      partyNameEn: dto.partyName,
      primaryWhatsAppPhone: dto.mobile,
      officialEmail: dto.email || "",
      electionType: dto.electionType,
      constituencyGeography: dto.constituencyName,
    };

    if (whiteLabel) {
      portalSettingsPayload.supportHelplinePhone =
        whiteLabel.supportNumber || "+91 98765 43210";
      portalSettingsPayload.facebookUrl = whiteLabel.facebookUrl || "";
      portalSettingsPayload.instagramUrl = whiteLabel.instagramUrl || "";
      portalSettingsPayload.mobileApkConfig = {
        applicationName: whiteLabel.appTitle || `${dto.candidateName} Connect`,
        theme: "Blue",
        accountType: dto.planType === "TRIAL_5D" ? "DEMO" : "SALE",
        electionProject: `${dto.district} Election`,
        pdfExcelImport: whiteLabel.pdfExcelImport ?? false,
        allowImage: whiteLabel.allowImage ?? false,
        buildApkChecked: whiteLabel.buildApk ?? false,
        lastBuildStatus: "IDLE",
        lastApkDownloadUrl: "",
        lastApkBuiltAt: "",
      };
      portalSettingsPayload.mobileImageAssets = {
        splashScreenUrl: whiteLabel.splashScreenUrl || "",
        appIconUrl: whiteLabel.appIconUrl || "",
        whatsappSplashUrl: whiteLabel.whatsappSplashUrl || "",
        printerSplashBwUrl: whiteLabel.printerSplashBwUrl || "",
      };
    }

    if (dto.featureEntitlements) {
      portalSettingsPayload.featureEntitlements = mergeCandidateEntitlements(
        dto.featureEntitlements,
        dto.featureEntitlements.aiMode.enabled,
      );
    }

    if (permissions.length) {
      const validCodes = new Set<string>(
        KARYAKARTA_ACCESS_MODULES.map((m) => m.code),
      );
      portalSettingsPayload.defaultKaryakartaPermissions = permissions.filter(code => validCodes.has(code));
    }

    return JSON.stringify(portalSettingsPayload);
  }

  async onboardCandidate(distributorId: string, dto: OnboardCandidateDto) {
    const distributor = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });

    if (!distributor) {
      throw new NotFoundException(`Distributor '${distributorId}' not found`);
    }

    const geo = await resolveGeography(this.prisma, dto);
    const reference = randomUUID().slice(0, 18);
    const commissionRate = Number(distributor.commissionRatePct);
    const grossAmount = dto.grossAmount ?? 150000;
    const commissionAmount = Number(((grossAmount * commissionRate) / 100).toFixed(2));
    const hasExplicitPassword = Boolean(dto.password && dto.password.trim());
    const rawPassword = hasExplicitPassword
      ? dto.password!.trim()
      : generateTemporaryPassword();
    if (Buffer.byteLength(rawPassword) > 72) {
      throw new BadRequestException("Password must be at most 72 bytes.");
    }
    const [existingUser, candidateRole, candidatePortal] = await Promise.all([
      this.prisma.user.findUnique({ where: { phone: dto.mobile }, select: { id: true } }),
      this.prisma.roleDefinition.findUnique({ where: { code: "CANDIDATE_ADMIN" }, select: { id: true } }),
      this.prisma.portal.findUnique({ where: { key: "CANDIDATE_WAR_ROOM" }, select: { id: true } }),
    ]);
    if (existingUser) throw new ConflictException("A user with this mobile number already exists.");

    const passwordHash = await hash(rawPassword, 12);
    const hasExplicitAiEntitlement = dto.featureEntitlements?.aiMode?.enabled !== undefined;
    const settingsJson = this.candidatePortalSettings(dto);
    // Preallocate the tenant ID so Prisma can run every write in one ordered,
    // atomic batch without holding an interactive transaction across round trips.
    const organizationId = randomUUID();
    const [organization, , transaction] = await this.prisma.$transaction([
      this.prisma.organization.create({
        data: {
          id: organizationId,
          name: `${dto.candidateName} Campaign (${dto.constituencyName})`,
          slug: `cand-${reference}`,
          geoNodeId: geo?.geoNodeId,
          state: geo?.state ?? dto.state ?? "Maharashtra",
          district: dto.district,
          constituencyName: dto.constituencyName,
          electionType: dto.electionType,
          planType: dto.planType as PlanType,
          ...(hasExplicitAiEntitlement
            ? { hasAiMode: Boolean(dto.featureEntitlements?.aiMode?.enabled) }
            : {}),
          status: OrganizationStatus.PENDING,
          distributorId,
          karyakartaUniqueKey: randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase(),
          karyakartaReactivationKey: String(Math.floor(100000 + Math.random() * 900000)),
        },
      }),
      this.prisma.user.create({
        data: {
          name: dto.candidateName,
          phone: dto.mobile,
          email: dto.email,
          passwordHash,
          role: "CANDIDATE_ADMIN",
          status: UserStatus.PENDING_APPROVAL,
          organizationId,
          userRoles: candidateRole ? { create: { roleId: candidateRole.id } } : undefined,
          portalAssignments: candidatePortal
            ? { create: { portalId: candidatePortal.id, isDefault: true } }
            : undefined,
          hasAiSeat: true,
        },
      }),
      this.prisma.distributorTransaction.create({
        data: {
          transactionRef: `TXN-${new Date().getFullYear()}-${reference}`,
          distributorId,
          organizationId,
          planType: dto.planType as PlanType,
          grossAmount,
          commissionRatePct: commissionRate,
          commissionAmount,
          status: TransactionStatus.PENDING,
          paymentMethod: "Bank Transfer (NEFT)",
          utrNumber: `UTR-${reference}`,
          settledAt: null,
        },
      }),
      ...(settingsJson ? [
        this.prisma.portalProfileSettings.create({
          data: {
            organizationId,
            configVersion: 1,
            settingsJson,
            updatedBy: distributor.contactName || "Distributor",
          },
        }),
      ] : []),
    ]).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        // Concurrent submissions can pass the phone check before either commits.
        if (error.code === "P2002") {
          throw new ConflictException("A candidate with this email, phone, or workspace key already exists.");
        }
        if (error.code === "P2028" || error.code === "P2024") {
          throw new ServiceUnavailableException("Candidate setup timed out. Check All Candidates before trying again.");
        }
      }
      throw error;
    });

    await this.redis?.del("superadmin:dashboard:overview");
    const exposeTempPassword = !hasExplicitPassword && isNonProductionEnv();
    if (exposeTempPassword) {
      logDevCandidateCredentials({
        orgName: organization.name,
        candidateName: dto.candidateName,
        email: dto.email,
        phone: dto.mobile,
        tempPassword: rawPassword,
      });
    }

    return {
      success: true,
      message: "Pending Super Admin Approval",
      candidate: {
        organizationId: organization.id,
        code: organization.slug ? organization.slug.toUpperCase() : organization.id.slice(0, 8).toUpperCase(),
        name: organization.name,
        candidateName: dto.candidateName,
        constituency: organization.constituencyName,
        planType: organization.planType,
        grossAmount,
        commissionEarned: 0,
        commissionPending: commissionAmount,
        status: OrganizationStatus.PENDING,
        transactionRef: transaction.transactionRef,
        ...(exposeTempPassword ? { tempPassword: rawPassword } : {}),
      },
    };
  }

  // ==========================================================================
  // 5. ENQUIRIES & LEADS MANAGEMENT
  // ==========================================================================

  async getEnquiries(distributorId: string, query: QueryEnquiriesDto) {
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const where: Prisma.RegistrationEnquiryWhereInput = { distributorId };

    if (query.status) {
      where.status = query.status as any;
    }

    if (query.search) {
      where.OR = [
        { candidateName: { contains: query.search } },
        { constituencyName: { contains: query.search } },
        { enquiryNumber: { contains: query.search } },
        { mobile: { contains: query.search } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.registrationEnquiry.count({ where }),
      this.prisma.registrationEnquiry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
    ]);

    const enquiries = items.map((e) => ({
      id: e.id,
      enquiryNumber: e.enquiryNumber,
      candidateName: e.candidateName,
      contactPerson: e.fullName,
      mobile: e.mobile,
      email: e.email,
      partyName: e.partyName,
      electionType: e.electionType,
      constituency: e.constituencyName,
      district: e.district,
      status: e.status,
      requestedServices: e.requestedServices,
      notes: e.notes,
      createdAt: e.createdAt,
    }));

    return {
      enquiries,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async createEnquiry(distributorId: string, dto: CreateEnquiryDto) {
    const enquiryNumber = `ENQ-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

    const enquiry = await this.prisma.registrationEnquiry.create({
      data: {
        enquiryNumber,
        distributorId,
        fullName: dto.candidateName,
        candidateName: dto.candidateName,
        candidateContact: dto.mobile,
        candidateType: "PROSPECTIVE_CANDIDATE",
        partyName: "Political Aspirant",
        electionType: "Vidhan Sabha",
        state: "Maharashtra",
        district: "Pune",
        constituencyName: dto.constituency,
        mobile: dto.mobile,
        email: dto.email,
        passwordHash: "ENQ_HASH_PLACEHOLDER",
        status: "PENDING",
        requestedServices: `${dto.serviceType}: ${dto.requestedPackage} (₹${dto.amount})`,
        notes: dto.notes,
      },
    });

    return {
      success: true,
      message: `Enquiry lead '${enquiryNumber}' created successfully`,
      enquiry: {
        id: enquiry.id,
        enquiryNumber: enquiry.enquiryNumber,
        candidateName: enquiry.candidateName,
        constituency: enquiry.constituencyName,
        status: enquiry.status,
        createdAt: enquiry.createdAt,
      },
    };
  }

  // ==========================================================================
  // 6. DISTRIBUTOR PROFILE & BANK DETAILS
  // ==========================================================================

  async getProfile(distributorId: string) {
    const distributor = await this.prisma.distributor.findUnique({
      where: { id: distributorId },
    });

    if (!distributor) {
      throw new NotFoundException(`Distributor '${distributorId}' not found`);
    }

    const displayName =
      distributor.onboardingType === "SELF_REGISTERED"
        ? distributor.contactName
        : distributor.companyName || distributor.contactName;

    return {
      id: distributor.id,
      applicationId: distributor.applicationId,
      onboardingType: distributor.onboardingType,
      isVisibleInDirectory: distributor.isVisibleInDirectory,
      canAccessPortal: distributor.canAccessPortal,
      companyName: distributor.companyName || distributor.contactName,
      displayName,
      contactName: distributor.contactName,
      email: distributor.email,
      phone: distributor.phone,
      status: distributor.status,
      state: distributor.state,
      district: distributor.district,
      cityTaluka: distributor.cityTaluka,
      pinCode: distributor.pinCode,
      fullAddress: distributor.fullAddress,
      maskedAadhaar: distributor.aadhaarMasked,
      panNumber: distributor.panNumber,
      commissionRatePct: Number(distributor.commissionRatePct),
      bankDetails: {
        bankAccountName: distributor.bankAccountName,
        bankAccountNumber: distributor.bankAccountNumber,
        bankIfsc: distributor.bankIfsc,
        bankName: distributor.bankName,
      },
      createdAt: distributor.createdAt,
    };
  }

  async resolveDistributorOnboardingRecord(user: AuthenticatedUser, distributorId?: string) {
    const dist = await this.findLinkedDistributor(user, distributorId);
    if (dist.status !== "MORE_INFO_REQUIRED" &&
        (!dist.canAccessPortal || !["ACTIVE", "APPROVED_ACTIVE"].includes(dist.status))) {
      throw new ForbiddenException("Distributor onboarding access denied.");
    }
    return dist;
  }

  private async findLinkedDistributor(user: AuthenticatedUser, distributorId?: string) {
    const admin = user.role === UserRole.SUPER_ADMIN;
    if (admin ? typeof distributorId !== "string" || !distributorId.trim()
              : user.role !== UserRole.DISTRIBUTOR || !user.id) {
      throw new ForbiddenException("An explicit distributor account is required.");
    }
    const distributor = await this.prisma.distributor.findFirst({
      where: admin ? { id: distributorId } : { userId: user.id },
    });
    if (!distributor || (!admin && distributor.userId !== user.id) ||
        (distributorId !== undefined && distributorId !== distributor.id)) {
      throw new ForbiddenException("Distributor account unavailable.");
    }
    return distributor;
  }

  async getOnboardingStatus(user: AuthenticatedUser, distributorId?: string) {
    const dist = await this.resolveDistributorOnboardingRecord(user, distributorId);
    return {
      id: dist.id,
      applicationId: dist.applicationId,
      onboardingType: dist.onboardingType,
      displayName:
        dist.onboardingType === "SELF_REGISTERED"
          ? dist.contactName
          : dist.companyName || dist.contactName,
      email: dist.email,
      phone: dist.phone,
      status: dist.status,
      flaggedFields: parseFlaggedFields(dist.flaggedFieldsJson),
      adminRemarks: dist.adminRemarks,
      rejectionReason: dist.rejectionReason,
      suspendedReason: dist.suspendedReason,
      maskedAadhaar: dist.aadhaarMasked,
      panNumber: dist.panNumber,
      state: dist.state,
      district: dist.district,
      cityTaluka: dist.cityTaluka,
      pinCode: dist.pinCode,
      fullAddress: dist.fullAddress,
    };
  }

  async resubmitFlaggedKyc(
    user: AuthenticatedUser,
    dto: ResubmitDistributorKycDto,
    distributorId?: string,
  ) {
    const dist = await this.resolveDistributorOnboardingRecord(user, distributorId);
    if (String(dist.status) !== "MORE_INFO_REQUIRED") {
      throw new BadRequestException(
        "Resubmission is only allowed when Super Admin marks the application as MORE_INFO_REQUIRED.",
      );
    }

    const folder = new StorageService().folder(`distributors/${dist.id}/kyc`) + "/";
    for (const key of [dto.aadhaarFrontUrl, dto.aadhaarBackUrl, dto.panCardUrl, dto.cancelledChequeUrl]) {
      if (key && (!key.startsWith(folder) || !/^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/.test(key.slice(folder.length)))) {
        throw new BadRequestException("Invalid distributor document reference.");
      }
    }
    const flagged = parseFlaggedFields(dist.flaggedFieldsJson);
    const updateData: Prisma.DistributorUpdateInput = {
      status: "UNDER_REVIEW",
      flaggedFieldsJson: null,
      canAccessPortal: false,
      isVisibleInDirectory: false,
    };

    const hasFlag = (key: string) => flagged.length === 0 || flagged.includes(key);

    if (dto.aadhaarNumber && hasFlag("AADHAAR_NUMBER")) {
      const digits = dto.aadhaarNumber.replace(/\D/g, "");
      updateData.aadhaarHash = hashAadhaar(digits);
      updateData.aadhaarEncrypted = encryptAadhaar(digits);
      updateData.aadhaarMasked = maskAadhaar(digits);
    }
    if (dto.aadhaarFrontUrl && hasFlag("AADHAAR_FRONT")) {
      updateData.aadhaarFrontUrl = dto.aadhaarFrontUrl;
    }
    if (dto.aadhaarBackUrl && hasFlag("AADHAAR_BACK")) {
      updateData.aadhaarBackUrl = dto.aadhaarBackUrl;
    }
    if (dto.panNumber && hasFlag("PAN_NUMBER")) {
      updateData.panNumber = dto.panNumber.trim().toUpperCase();
    }
    if (dto.panCardUrl && hasFlag("PAN_CARD")) {
      updateData.panCardUrl = dto.panCardUrl;
    }
    if (dto.cancelledChequeUrl && hasFlag("BANK_CHEQUE")) {
      updateData.cancelledChequeUrl = dto.cancelledChequeUrl;
    }
    if (hasFlag("ADDRESS")) {
      if (dto.state) updateData.state = dto.state.trim();
      if (dto.district) updateData.district = dto.district.trim();
      if (dto.cityTaluka) updateData.cityTaluka = dto.cityTaluka.trim();
      if (dto.pinCode) updateData.pinCode = dto.pinCode.trim();
      if (dto.fullAddress) updateData.fullAddress = dto.fullAddress.trim();
    }

    const updated = await this.prisma.distributor.update({
      where: { id: dist.id },
      data: updateData,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "DISTRIBUTOR_KYC_RESUBMITTED",
        resource: "Distributor",
        resourceId: dist.id,
        diff: JSON.stringify({ applicationId: dist.applicationId, resubmittedFields: flagged }),
      },
    });

    return {
      success: true,
      status: updated.status,
      applicationId: updated.applicationId,
      message: "Updated eKYC details submitted. Your application is now under review by the Super Admin.",
    };
  }

  async updateBankDetails(distributorId: string, dto: UpdateBankDetailsDto) {
    const updated = await this.prisma.distributor.update({
      where: { id: distributorId },
      data: {
        bankAccountName: dto.bankAccountName,
        bankAccountNumber: dto.bankAccountNumber,
        bankIfsc: dto.bankIfsc,
        bankName: dto.bankName,
      },
    });

    return {
      success: true,
      message: "Bank account details updated successfully for commission settlements",
      bankDetails: {
        bankAccountName: updated.bankAccountName,
        bankAccountNumber: updated.bankAccountNumber,
        bankIfsc: updated.bankIfsc,
        bankName: updated.bankName,
      },
    };
  }
}
