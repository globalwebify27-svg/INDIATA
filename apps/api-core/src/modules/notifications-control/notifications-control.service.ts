import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { PlatformNotificationChannel, Role, UserStatus } from "@prisma/client";
import { Queue, Worker } from "bullmq";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";
import { PlatformSettingsService } from "../platform-settings/platform-settings.service";
import type {
  CreateNotificationJobDto,
  CreateNotificationTemplateDto,
  UpdateNotificationJobDto,
  UpdateNotificationMatrixDto,
  UpdateNotificationTemplateDto,
} from "./notifications-control.dto";

const DEFAULT_MATRIX: Record<
  string,
  Record<string, { IN_APP_PUSH: boolean; EMAIL: boolean }>
> = {
  DISTRIBUTORS: {
    PUSH: { IN_APP_PUSH: true, EMAIL: false },
    MARKETING: { IN_APP_PUSH: true, EMAIL: true },
    UTILITY: { IN_APP_PUSH: true, EMAIL: true },
    SERVICE: { IN_APP_PUSH: true, EMAIL: true },
    SYSTEM: { IN_APP_PUSH: true, EMAIL: true },
  },
  CANDIDATES: {
    PUSH: { IN_APP_PUSH: true, EMAIL: false },
    MARKETING: { IN_APP_PUSH: true, EMAIL: true },
    UTILITY: { IN_APP_PUSH: true, EMAIL: true },
    SERVICE: { IN_APP_PUSH: true, EMAIL: true },
    SYSTEM: { IN_APP_PUSH: true, EMAIL: true },
  },
  KARYAKARTAS: {
    PUSH: { IN_APP_PUSH: true, EMAIL: false },
    MARKETING: { IN_APP_PUSH: true, EMAIL: false },
    UTILITY: { IN_APP_PUSH: true, EMAIL: false },
    SERVICE: { IN_APP_PUSH: true, EMAIL: true },
    SYSTEM: { IN_APP_PUSH: true, EMAIL: true },
  },
};

const DEFAULT_EVENT_TEMPLATES = [
  {
    code: "CANDIDATE_ONBOARDED",
    name: "Candidate Workspace Onboarded",
    notificationType: "SERVICE",
    channel: PlatformNotificationChannel.EMAIL,
    language: "en",
    subject: "Welcome to Raj-Tantra — Your Campaign Portal Credentials",
    body: "Namaskar {{name}}, your {{constituency}} workspace is active. Login with your username and temporary credentials. Expiry: {{expiry_date}}.",
    variables: ["{{name}}", "{{constituency}}", "{{expiry_date}}"],
  },
  {
    code: "DISTRIBUTOR_APPROVED",
    name: "Distributor KYC Approved",
    notificationType: "SERVICE",
    channel: PlatformNotificationChannel.IN_APP_PUSH,
    language: "en",
    subject: "Distributor eKYC Verified & Approved",
    body: "Congratulations {{name}}! Your regional partner account is now active. Share onboarding links with candidates immediately.",
    variables: ["{{name}}", "{{role}}"],
  },
  {
    code: "EKYC_REUPLOAD_NEEDED",
    name: "Distributor eKYC Re-upload Required",
    notificationType: "SERVICE",
    channel: PlatformNotificationChannel.EMAIL,
    language: "en",
    subject: "Action Required: Re-upload Flagged KYC Documents",
    body: "Hi {{name}}, please log in to the Distributor Portal and re-upload clearer copies of the flagged KYC items.",
    variables: ["{{name}}"],
  },
  {
    code: "AI_CREDITS_LOW",
    name: "AI Credits Below 15% Alert",
    notificationType: "UTILITY",
    channel: PlatformNotificationChannel.IN_APP_PUSH,
    language: "en",
    subject: "Low AI Credit Balance Warning",
    body: "Heads up {{name}}! Remaining AI credit balance for {{constituency}} is {{balance}}. Request a top-up before depletion.",
    variables: ["{{name}}", "{{constituency}}", "{{balance}}"],
  },
  {
    code: "CAMPAIGN_BALANCE_LOW",
    name: "Broadcast Campaign Balance Low",
    notificationType: "UTILITY",
    channel: PlatformNotificationChannel.IN_APP_PUSH,
    language: "mr",
    subject: "कॅम्पेन बॅलन्स कमी आहे",
    body: "नमस्कार {{name}}, तुमच्या {{constituency}} खात्यातील मोहीम क्रेडिट शिल्लक ({{balance}}) कमी झाली आहे. कृपया रिचार्ज करा.",
    variables: ["{{name}}", "{{constituency}}", "{{balance}}"],
  },
  {
    code: "PLAN_EXPIRING_7D",
    name: "Subscription Expiring in 7 Days",
    notificationType: "UTILITY",
    channel: PlatformNotificationChannel.EMAIL,
    language: "en",
    subject: "Subscription Renewal Notice — Expires {{expiry_date}}",
    body: "Hello {{name}}, your subscription for {{constituency}} expires on {{expiry_date}}. Renew now to avoid interruption.",
    variables: ["{{name}}", "{{constituency}}", "{{expiry_date}}"],
  },
  {
    code: "SCHEDULED_MAINTENANCE",
    name: "Scheduled System Maintenance Window",
    notificationType: "SYSTEM",
    channel: PlatformNotificationChannel.IN_APP_PUSH,
    language: "hi",
    subject: "सिस्टम रखरखाव सूचना",
    body: "प्रिय {{name}}, सिस्टम अपग्रेड के लिए निर्धारित मेंटेनेंस समय से पहले सभी निर्यात सहेज लें।",
    variables: ["{{name}}"],
  },
];

@Injectable()
export class NotificationsControlService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsControlService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private templatesSeedChecked = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly platformSettings: PlatformSettingsService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    if (!this.redis?.isAvailable) return;

    try {
      const connection = this.redis.getBullMqConnection();
      this.queue = new Queue("platform-notifications", { connection });
      this.worker = new Worker(
        "platform-notifications",
        async (job) => {
          if (job.data?.jobId) {
            await this.executeJob(String(job.data.jobId), false);
          }
        },
        { connection },
      );
      this.logger.log("BullMQ platform-notifications queue & worker active.");
    } catch (err) {
      this.logger.warn(
        `BullMQ initialization skipped (fallback to DB schedule metadata): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => {});
    await this.queue?.close().catch(() => {});
  }

  private assertStrictChannels(channels: string[]) {
    for (const ch of channels) {
      const upper = String(ch).toUpperCase();
      if (upper !== "IN_APP_PUSH" && upper !== "EMAIL") {
        throw new BadRequestException(
          `Channel '${ch}' is strictly disallowed in Notification Control. Only IN_APP_PUSH and EMAIL are supported (use Broadcast Campaigns for WhatsApp/SMS).`,
        );
      }
    }
  }

  private async logAudit(
    actorUserId: string | undefined,
    action: string,
    resourceId: string,
    details?: Record<string, any>,
    ipAddress?: string,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: actorUserId || null,
          action,
          resource: "NotificationControl",
          resourceId,
          ipAddress: ipAddress || null,
          diff: details ? JSON.stringify(details) : null,
        },
      });
    } catch {
      // Non-blocking audit
    }
  }

  /** Converts "YYYY-MM-DDTHH:mm" entered in Asia/Kolkata (IST, UTC+05:30) into a UTC Date. */
  private parseIstToUtc(istInput?: string): Date | null {
    if (!istInput || !istInput.trim()) return null;
    const raw = istInput.trim();
    const withTz = /([zZ]|[+-]\d{2}:\d{2})$/.test(raw) ? raw : `${raw}:00+05:30`;
    const parsed = new Date(withTz);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`Invalid IST timestamp '${istInput}'.`);
    }
    return parsed;
  }

  private buildCronAndMeta(dto: CreateNotificationJobDto | UpdateNotificationJobDto) {
    const timePart = (dto.repeatTimeIst || "09:00").trim();
    const [hhRaw, mmRaw] = timePart.split(":");
    const hh = Math.min(23, Math.max(0, Number(hhRaw ?? 9) || 9));
    const mm = Math.min(59, Math.max(0, Number(mmRaw ?? 0) || 0));

    let cronExpression = dto.cronExpression || null;
    let repeatLabel = "One-time";

    if (dto.scheduleType === "RECURRING") {
      switch (dto.repeatFrequency) {
        case "HOURLY": {
          const step = Math.max(1, Number(dto.everyHours || 4));
          cronExpression = `${mm} */${step} * * *`;
          repeatLabel = `Every ${step} hour(s) at :${String(mm).padStart(2, "0")} IST`;
          break;
        }
        case "DAILY":
          cronExpression = `${mm} ${hh} * * *`;
          repeatLabel = `Daily at ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} IST`;
          break;
        case "WEEKLY": {
          const days = (dto.weeklyDays && dto.weeklyDays.length > 0 ? dto.weeklyDays : [1]).join(",");
          const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          const dayNames = (dto.weeklyDays && dto.weeklyDays.length > 0 ? dto.weeklyDays : [1])
            .map((d) => names[d] || "Mon")
            .join(", ");
          cronExpression = `${mm} ${hh} * * ${days}`;
          repeatLabel = `Weekly on ${dayNames}, ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} IST`;
          break;
        }
        case "MONTHLY": {
          const dom = Math.min(28, Math.max(1, Number(dto.monthlyDay || 1)));
          cronExpression = `${mm} ${hh} ${dom} * *`;
          repeatLabel = `Monthly on day ${dom} at ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} IST`;
          break;
        }
        case "CUSTOM_CRON":
          cronExpression = dto.cronExpression || `${mm} ${hh} * * *`;
          repeatLabel = `Custom Cron (${cronExpression}) IST`;
          break;
      }
    } else if (dto.scheduleType === "ONCE") {
      repeatLabel = `Scheduled Once (${dto.scheduledAtIst || "IST"})`;
    } else {
      repeatLabel = "Immediate Dispatch";
    }

    return { cronExpression, repeatLabel };
  }

  private getCurrentIstClock(): { hour: number; minute: number; hhmm: string } {
    const now = new Date();
    const istMs = now.getTime() + 330 * 60 * 1000;
    const ist = new Date(istMs);
    const hour = ist.getUTCHours();
    const minute = ist.getUTCMinutes();
    return {
      hour,
      minute,
      hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    };
  }

  private isWithinQuietHours(start: string, end: string, currentHhMm: string): boolean {
    if (!start || !end) return false;
    if (start <= end) {
      return currentHhMm >= start && currentHhMm <= end;
    }
    return currentHhMm >= start || currentHhMm <= end;
  }

  // =========================================================================
  // 1. SETTINGS MATRIX, QUIET HOURS, CAPS & KILL SWITCHES
  // =========================================================================

  async getMatrixSettings() {
    const row = await this.prisma.notificationRuleMatrix.findUnique({
      where: { key: "GLOBAL_POLICY" },
    });

    if (!row) {
      return {
        key: "GLOBAL_POLICY",
        matrix: DEFAULT_MATRIX,
        quietHoursEnabled: true,
        quietHoursStart: "21:00",
        quietHoursEnd: "08:00",
        dailyPushCap: 5,
        dailyEmailCap: 2,
        retryMaxAttempts: 3,
        retryBackoffMins: 15,
        killPush: false,
        killEmail: false,
        pauseAllMarketing: false,
        pauseAllNonCritical: false,
        criticalOverrideQuietHours: true,
        updatedAt: null,
      };
    }

    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(row.matrixJson || "{}");
    } catch {
      parsed = {};
    }

    return {
      key: row.key,
      matrix: parsed.matrix || DEFAULT_MATRIX,
      quietHoursEnabled: row.quietHoursEnabled,
      quietHoursStart: row.quietHoursStart,
      quietHoursEnd: row.quietHoursEnd,
      dailyPushCap: row.dailyPushCap,
      dailyEmailCap: row.dailyEmailCap,
      retryMaxAttempts: Number(parsed.retryMaxAttempts ?? 3),
      retryBackoffMins: Number(parsed.retryBackoffMins ?? 15),
      killPush: row.killPush,
      killEmail: row.killEmail,
      pauseAllMarketing: Boolean(parsed.pauseAllMarketing ?? false),
      pauseAllNonCritical: Boolean(parsed.pauseAllNonCritical ?? false),
      criticalOverrideQuietHours: row.criticalOverrideQuietHours,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async updateMatrixSettings(
    actorUserId: string,
    dto: UpdateNotificationMatrixDto,
    ipAddress?: string,
  ) {
    const matrixPayload = {
      matrix: dto.matrix,
      retryMaxAttempts: dto.retryMaxAttempts,
      retryBackoffMins: dto.retryBackoffMins,
      pauseAllMarketing: dto.pauseAllMarketing,
      pauseAllNonCritical: dto.pauseAllNonCritical,
    };

    await this.prisma.notificationRuleMatrix.upsert({
      where: { key: "GLOBAL_POLICY" },
      create: {
        key: "GLOBAL_POLICY",
        matrixJson: JSON.stringify(matrixPayload),
        quietHoursEnabled: dto.quietHoursEnabled,
        quietHoursStart: dto.quietHoursStart,
        quietHoursEnd: dto.quietHoursEnd,
        dailyPushCap: dto.dailyPushCap,
        dailyEmailCap: dto.dailyEmailCap,
        killPush: dto.killPush,
        killEmail: dto.killEmail,
        criticalOverrideQuietHours: dto.criticalOverrideQuietHours,
        updatedById: actorUserId,
      },
      update: {
        matrixJson: JSON.stringify(matrixPayload),
        quietHoursEnabled: dto.quietHoursEnabled,
        quietHoursStart: dto.quietHoursStart,
        quietHoursEnd: dto.quietHoursEnd,
        dailyPushCap: dto.dailyPushCap,
        dailyEmailCap: dto.dailyEmailCap,
        killPush: dto.killPush,
        killEmail: dto.killEmail,
        criticalOverrideQuietHours: dto.criticalOverrideQuietHours,
        updatedById: actorUserId,
      },
    });

    await this.logAudit(
      actorUserId,
      "UPDATE_NOTIFICATION_MATRIX",
      "GLOBAL_POLICY",
      {
        quietHoursEnabled: dto.quietHoursEnabled,
        killPush: dto.killPush,
        killEmail: dto.killEmail,
        pauseAllMarketing: dto.pauseAllMarketing,
        pauseAllNonCritical: dto.pauseAllNonCritical,
      },
      ipAddress,
    );

    return this.getMatrixSettings();
  }

  // =========================================================================
  // 2. BROADCAST COMPOSER & RECURRING JOB MANAGER
  // =========================================================================

  async createJob(
    actorUserId: string,
    dto: CreateNotificationJobDto,
    ipAddress?: string,
  ) {
    this.assertStrictChannels(dto.channels);

    const scheduledUtc = this.parseIstToUtc(dto.scheduledAtIst);
    const { cronExpression, repeatLabel } = this.buildCronAndMeta(dto);
    const nextRunAt =
      dto.scheduleType === "IMMEDIATE"
        ? new Date()
        : scheduledUtc || new Date(Date.now() + 60 * 60 * 1000);

    const targetMeta = {
      roles: dto.targetRoles,
      stateFilter: dto.stateFilter || null,
      districtFilter: dto.districtFilter || null,
      electionCategoryFilter: dto.electionCategoryFilter || null,
      planTierFilter: dto.planTierFilter || null,
      specificUserIds: dto.specificUserIds || [],
      repeatFrequency: dto.repeatFrequency || null,
      repeatLabel,
      repeatTimeIst: dto.repeatTimeIst || "09:00",
      everyHours: dto.everyHours || null,
      weeklyDays: dto.weeklyDays || null,
      monthlyDay: dto.monthlyDay || null,
      endCondition: dto.endCondition || "NEVER",
      endDateIst: dto.endDateIst || null,
      maxOccurrences: dto.maxOccurrences || null,
      bannerUrl: dto.bannerUrl || null,
      ctaLabel: dto.ctaLabel || null,
      ctaUrl: dto.ctaUrl || null,
      langContent: dto.langContent || null,
    };

    const initialStatus = dto.saveAsDraft
      ? "DRAFT"
      : dto.scheduleType === "RECURRING"
        ? "ACTIVE"
        : dto.scheduleType === "ONCE"
          ? "SCHEDULED"
          : "SENT";

    const created = await this.prisma.platformNotificationJob.create({
      data: {
        title: dto.title,
        body: dto.body,
        notificationType: dto.notificationType,
        priority: dto.priority,
        targetScope: dto.targetRoles.join(","),
        targetIdsJson: JSON.stringify(targetMeta),
        channelsJson: JSON.stringify(dto.channels),
        scheduleType: dto.scheduleType,
        scheduledAt: scheduledUtc,
        cronExpression,
        timezone: "Asia/Kolkata",
        status: initialStatus,
        nextRunAt: dto.saveAsDraft ? null : nextRunAt,
        createdById: actorUserId,
      },
    });

    await this.logAudit(
      actorUserId,
      dto.sendTestToAdmin
        ? "SEND_TEST_NOTIFICATION"
        : dto.saveAsDraft
          ? "SAVE_NOTIFICATION_DRAFT"
          : "CREATE_NOTIFICATION_JOB",
      created.id,
      {
        type: dto.notificationType,
        channels: dto.channels,
        scheduleType: dto.scheduleType,
        cronExpression,
      },
      ipAddress,
    );

    if (dto.sendTestToAdmin) {
      const result = await this.executeJob(created.id, true, actorUserId);
      return { job: created, deliverySummary: result };
    }

    if (!dto.saveAsDraft && dto.scheduleType === "IMMEDIATE") {
      const result = await this.executeJob(created.id, false, actorUserId);
      return { job: created, deliverySummary: result };
    }

    if (!dto.saveAsDraft && this.queue) {
      if (dto.scheduleType === "RECURRING" && cronExpression) {
        await this.queue
          .upsertJobScheduler(
            `repeat-${created.id}`,
            { pattern: cronExpression, tz: "Asia/Kolkata" },
            { name: `notif-${created.id}`, data: { jobId: created.id } },
          )
          .catch(() => {});
      } else if (dto.scheduleType === "ONCE" && scheduledUtc) {
        const delayMs = Math.max(0, scheduledUtc.getTime() - Date.now());
        await this.queue
          .add(`notif-${created.id}`, { jobId: created.id }, { delay: delayMs })
          .catch(() => {});
      }
    }

    return { job: created };
  }

  async listJobs() {
    const rows = await this.prisma.platformNotificationJob.findMany({
      include: { _count: { select: { logs: true } } },
      orderBy: { createdAt: "desc" },
    });

    return rows.map((r) => {
      let channels: string[] = [];
      let meta: Record<string, any> = {};
      try {
        channels = JSON.parse(r.channelsJson || "[]");
      } catch {
        channels = ["IN_APP_PUSH"];
      }
      try {
        meta = JSON.parse(r.targetIdsJson || "{}");
      } catch {
        meta = {};
      }
      return {
        id: r.id,
        title: r.title,
        body: r.body,
        notificationType: r.notificationType,
        priority: r.priority,
        targetScope: r.targetScope,
        channels,
        scheduleType: r.scheduleType,
        scheduledAt: r.scheduledAt?.toISOString() || null,
        cronExpression: r.cronExpression,
        repeatLabel: meta.repeatLabel || r.cronExpression || r.scheduleType,
        timezone: r.timezone,
        status: r.status,
        nextRunAt: r.nextRunAt?.toISOString() || null,
        lastRunAt: r.lastRunAt?.toISOString() || null,
        deliveriesCount: r._count.logs,
        meta,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  async updateJob(
    actorUserId: string,
    id: string,
    dto: UpdateNotificationJobDto,
    ipAddress?: string,
  ) {
    if (dto.channels) {
      this.assertStrictChannels(dto.channels);
    }
    const existing = await this.prisma.platformNotificationJob.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException(`Notification job '${id}' not found.`);

    let prevMeta: Record<string, any> = {};
    try {
      prevMeta = JSON.parse(existing.targetIdsJson || "{}");
    } catch {
      prevMeta = {};
    }

    const nextScheduleType = dto.scheduleType || existing.scheduleType;
    const { cronExpression, repeatLabel } =
      dto.scheduleType || dto.repeatFrequency || dto.cronExpression
        ? this.buildCronAndMeta({
            ...dto,
            scheduleType: nextScheduleType as any,
          })
        : { cronExpression: existing.cronExpression, repeatLabel: prevMeta.repeatLabel };

    const updatedMeta = {
      ...prevMeta,
      ...(dto.repeatFrequency ? { repeatFrequency: dto.repeatFrequency } : {}),
      ...(repeatLabel ? { repeatLabel } : {}),
      ...(dto.repeatTimeIst ? { repeatTimeIst: dto.repeatTimeIst } : {}),
    };

    const scheduledUtc = dto.scheduledAtIst
      ? this.parseIstToUtc(dto.scheduledAtIst)
      : existing.scheduledAt;

    const updated = await this.prisma.platformNotificationJob.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.notificationType !== undefined
          ? { notificationType: dto.notificationType }
          : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.channels !== undefined
          ? { channelsJson: JSON.stringify(dto.channels) }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        scheduleType: nextScheduleType,
        scheduledAt: scheduledUtc,
        cronExpression,
        targetIdsJson: JSON.stringify(updatedMeta),
      },
    });

    await this.logAudit(
      actorUserId,
      "UPDATE_NOTIFICATION_JOB",
      id,
      { status: updated.status, cronExpression },
      ipAddress,
    );

    return updated;
  }

  async toggleJobPause(actorUserId: string, id: string, ipAddress?: string) {
    const job = await this.prisma.platformNotificationJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException(`Notification job '${id}' not found.`);

    const nextStatus =
      job.status === "PAUSED"
        ? job.scheduleType === "RECURRING"
          ? "ACTIVE"
          : "SCHEDULED"
        : "PAUSED";

    const updated = await this.prisma.platformNotificationJob.update({
      where: { id },
      data: { status: nextStatus },
    });

    await this.logAudit(
      actorUserId,
      "TOGGLE_NOTIFICATION_JOB_STATUS",
      id,
      { previous: job.status, next: nextStatus },
      ipAddress,
    );

    return updated;
  }

  async duplicateJob(actorUserId: string, id: string, ipAddress?: string) {
    const job = await this.prisma.platformNotificationJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException(`Notification job '${id}' not found.`);

    const copy = await this.prisma.platformNotificationJob.create({
      data: {
        title: `${job.title} (Copy)`,
        body: job.body,
        notificationType: job.notificationType,
        priority: job.priority,
        targetScope: job.targetScope,
        targetIdsJson: job.targetIdsJson,
        channelsJson: job.channelsJson,
        scheduleType: job.scheduleType,
        scheduledAt: job.scheduledAt,
        cronExpression: job.cronExpression,
        timezone: "Asia/Kolkata",
        status: "DRAFT",
        createdById: actorUserId,
      },
    });

    await this.logAudit(
      actorUserId,
      "DUPLICATE_NOTIFICATION_JOB",
      copy.id,
      { sourceJobId: id },
      ipAddress,
    );
    return copy;
  }

  async deleteJob(actorUserId: string, id: string, ipAddress?: string) {
    const job = await this.prisma.platformNotificationJob.findUnique({ where: { id } });
    if (!job) throw new NotFoundException(`Notification job '${id}' not found.`);

    await this.prisma.platformNotificationJob.delete({ where: { id } });
    await this.logAudit(actorUserId, "DELETE_NOTIFICATION_JOB", id, undefined, ipAddress);
    return { deleted: true, id };
  }

  async executeJob(jobId: string, onlyTestAdmin = false, actorUserId?: string) {
    const job = await this.prisma.platformNotificationJob.findUnique({
      where: { id: jobId },
    });
    if (!job) throw new NotFoundException(`Notification job '${jobId}' not found.`);

    const channels = JSON.parse(job.channelsJson || "[]") as string[];
    this.assertStrictChannels(channels);

    const policy = await this.getMatrixSettings();
    const runtimeConfig = await this.platformSettings.getResolvedRuntimeConfig();
    const istClock = this.getCurrentIstClock();
    const meta = JSON.parse(job.targetIdsJson || "{}") as Record<string, any>;

    // Resolve target users
    let targetUsers: Array<{
      id: string;
      name: string;
      email: string | null;
      role: Role;
      constituency: string;
    }> = [];

    if (onlyTestAdmin && actorUserId) {
      const admin = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { id: true, name: true, email: true, role: true },
      });
      if (admin) {
        targetUsers = [
          {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
            constituency: "Super Admin Test",
          },
        ];
      }
    } else {
      const rolesFilter: Role[] = [];
      const scopeRoles = (meta.roles || job.targetScope.split(",")) as string[];
      if (scopeRoles.includes("DISTRIBUTORS")) rolesFilter.push(Role.DISTRIBUTOR);
      if (scopeRoles.includes("CANDIDATES")) rolesFilter.push(Role.CANDIDATE_ADMIN);
      if (scopeRoles.includes("KARYAKARTAS")) rolesFilter.push(Role.KARYAKARTA);

      const dbUsers = await this.prisma.user.findMany({
        where: {
          status: UserStatus.ACTIVE,
          ...(rolesFilter.length > 0 ? { role: { in: rolesFilter } } : {}),
          ...(meta.specificUserIds?.length > 0
            ? { id: { in: meta.specificUserIds } }
            : {}),
        },
        include: {
          organization: {
            select: { state: true, district: true, constituencyName: true, electionType: true, planType: true },
          },
        },
        take: 500,
      });

      targetUsers = dbUsers
        .filter((u) => {
          if (meta.stateFilter && u.organization?.state !== meta.stateFilter) return false;
          if (meta.districtFilter && u.organization?.district !== meta.districtFilter) return false;
          if (meta.planTierFilter && u.organization?.planType !== meta.planTierFilter) return false;
          return true;
        })
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          constituency: u.organization?.constituencyName || "Platform",
        }));
    }

    const logsCreated: any[] = [];
    const smtpConfigured = Boolean(runtimeConfig.smtpHost && runtimeConfig.fromEmail);
    const inQuietHours =
      policy.quietHoursEnabled &&
      this.isWithinQuietHours(
        policy.quietHoursStart,
        policy.quietHoursEnd,
        istClock.hhmm,
      );
    const isCriticalOrSystem =
      job.priority === "CRITICAL" || job.notificationType === "SYSTEM";

    for (const user of targetUsers) {
      const matrixRoleKey =
        user.role === Role.DISTRIBUTOR
          ? "DISTRIBUTORS"
          : user.role === Role.CANDIDATE_ADMIN
            ? "CANDIDATES"
            : "KARYAKARTAS";

      for (const ch of channels) {
        const channelEnum = ch as PlatformNotificationChannel;
        let status = "SENT";
        let errorMessage: string | null = null;

        const matrixRule = policy.matrix?.[matrixRoleKey]?.[job.notificationType];
        const matrixAllowed =
          matrixRule === undefined ? true : Boolean(matrixRule[ch]);

        if (
          (ch === "IN_APP_PUSH" && policy.killPush) ||
          (ch === "EMAIL" && policy.killEmail) ||
          (policy.pauseAllMarketing && job.notificationType === "MARKETING") ||
          (policy.pauseAllNonCritical && !isCriticalOrSystem)
        ) {
          status = "SKIPPED_KILL_SWITCH";
          errorMessage = "Paused by Emergency Kill Switch in Notification Settings.";
        } else if (!matrixAllowed && !isCriticalOrSystem) {
          status = "SKIPPED_CAP";
          errorMessage = `Disabled in Role × Type matrix for ${matrixRoleKey}.`;
        } else if (
          inQuietHours &&
          !(isCriticalOrSystem && policy.criticalOverrideQuietHours)
        ) {
          status = "SKIPPED_QUIET_HOURS";
          errorMessage = `Deferred due to IST Quiet Hours (${policy.quietHoursStart}–${policy.quietHoursEnd}).`;
        } else if (ch === "EMAIL" && !user.email) {
          status = "FAILED";
          errorMessage = "Recipient has no email address configured.";
        } else if (ch === "EMAIL" && !smtpConfigured) {
          status = "FAILED";
          errorMessage = "SMTP sender is unconfigured in Platform Settings.";
        }

        const log = await this.prisma.notificationDeliveryLog.create({
          data: {
            jobId: job.id,
            channel: channelEnum,
            recipientUserId: user.id,
            recipientName: user.name,
            recipientTarget: ch === "EMAIL" ? user.email || "missing-email" : user.id,
            recipientRole: user.role,
            notificationType: job.notificationType,
            status,
            errorMessage,
          },
        });
        logsCreated.push(log);
      }
    }

    await this.prisma.platformNotificationJob.update({
      where: { id: job.id },
      data: {
        lastRunAt: new Date(),
        ...(job.scheduleType !== "RECURRING" && !onlyTestAdmin ? { status: "SENT" } : {}),
      },
    });

    if (actorUserId) {
      await this.logAudit(actorUserId, "EXECUTE_NOTIFICATION_JOB", job.id, {
        recipients: targetUsers.length,
        logsCreated: logsCreated.length,
        onlyTestAdmin,
      });
    }

    return {
      totalRecipients: targetUsers.length,
      totalAttempts: logsCreated.length,
      sentCount: logsCreated.filter((l) => l.status === "SENT").length,
      skippedCount: logsCreated.filter((l) => l.status.startsWith("SKIPPED")).length,
      failedCount: logsCreated.filter((l) => l.status === "FAILED").length,
    };
  }

  // =========================================================================
  // 3. MULTILINGUAL TEMPLATES CRUD (EN / MR / HI)
  // =========================================================================

  private async ensureTemplatesSeeded() {
    if (this.templatesSeedChecked) return;
    this.templatesSeedChecked = true;
    try {
      const cnt = await this.prisma.platformNotificationTemplate.count();
      if (cnt === 0) {
        for (const t of DEFAULT_EVENT_TEMPLATES) {
          await this.prisma.platformNotificationTemplate.upsert({
            where: { code_language: { code: t.code, language: t.language } },
            create: {
              code: t.code,
              name: t.name,
              notificationType: t.notificationType,
              channel: t.channel,
              language: t.language,
              subject: t.subject,
              body: t.body,
              variablesJson: JSON.stringify(t.variables),
              isActive: true,
            },
            update: {},
          });
        }
      }
    } catch {
      // Graceful fallback
    }
  }

  async listTemplates() {
    await this.ensureTemplatesSeeded();
    const rows = await this.prisma.platformNotificationTemplate.findMany({
      orderBy: [{ code: "asc" }, { language: "asc" }],
    });
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      notificationType: r.notificationType,
      channel: r.channel,
      language: r.language,
      subject: r.subject || "",
      body: r.body,
      variables: (() => {
        try {
          return JSON.parse(r.variablesJson || "[]");
        } catch {
          return [];
        }
      })(),
      isActive: r.isActive,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async createTemplate(
    actorUserId: string,
    dto: CreateNotificationTemplateDto,
    ipAddress?: string,
  ) {
    this.assertStrictChannels([dto.channel]);
    const created = await this.prisma.platformNotificationTemplate.create({
      data: {
        code: dto.code.toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
        name: dto.name,
        notificationType: dto.notificationType,
        channel: dto.channel as PlatformNotificationChannel,
        language: dto.language,
        subject: dto.subject ?? null,
        body: dto.body,
        variablesJson: JSON.stringify(dto.variables || []),
        isActive: dto.isActive,
        updatedById: actorUserId,
      },
    });
    await this.logAudit(
      actorUserId,
      "CREATE_NOTIFICATION_TEMPLATE",
      created.id,
      { code: created.code, language: created.language, channel: created.channel },
      ipAddress,
    );
    return created;
  }

  async updateTemplate(
    actorUserId: string,
    id: string,
    dto: UpdateNotificationTemplateDto,
    ipAddress?: string,
  ) {
    if (dto.channel) this.assertStrictChannels([dto.channel]);
    const existing = await this.prisma.platformNotificationTemplate.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException(`Template '${id}' not found.`);

    const updated = await this.prisma.platformNotificationTemplate.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.notificationType !== undefined
          ? { notificationType: dto.notificationType }
          : {}),
        ...(dto.channel !== undefined
          ? { channel: dto.channel as PlatformNotificationChannel }
          : {}),
        ...(dto.language !== undefined ? { language: dto.language } : {}),
        ...(dto.subject !== undefined ? { subject: dto.subject } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
        ...(dto.variables !== undefined
          ? { variablesJson: JSON.stringify(dto.variables) }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        updatedById: actorUserId,
      },
    });

    await this.logAudit(
      actorUserId,
      "UPDATE_NOTIFICATION_TEMPLATE",
      id,
      { code: updated.code, isActive: updated.isActive },
      ipAddress,
    );
    return updated;
  }

  async deleteTemplate(actorUserId: string, id: string, ipAddress?: string) {
    const existing = await this.prisma.platformNotificationTemplate.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException(`Template '${id}' not found.`);
    await this.prisma.platformNotificationTemplate.delete({ where: { id } });
    await this.logAudit(
      actorUserId,
      "DELETE_NOTIFICATION_TEMPLATE",
      id,
      undefined,
      ipAddress,
    );
    return { deleted: true, id };
  }

  // =========================================================================
  // 4. DELIVERY LOGS, FILTERING, RETRY & CSV EXPORT
  // =========================================================================

  async listLogs(filters: {
    notificationType?: string;
    channel?: string;
    role?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    if (filters.channel && filters.channel !== "ALL") {
      this.assertStrictChannels([filters.channel]);
    }

    const rows = await this.prisma.notificationDeliveryLog.findMany({
      include: { job: { select: { title: true, body: true } } },
      orderBy: { sentAt: "desc" },
      take: 300,
    });

    return rows
      .filter((r) => {
        if (
          filters.notificationType &&
          filters.notificationType !== "ALL" &&
          r.notificationType !== filters.notificationType
        ) {
          return false;
        }
        if (
          filters.channel &&
          filters.channel !== "ALL" &&
          r.channel !== filters.channel
        ) {
          return false;
        }
        if (
          filters.role &&
          filters.role !== "ALL" &&
          r.recipientRole !== filters.role
        ) {
          return false;
        }
        if (
          filters.status &&
          filters.status !== "ALL" &&
          !r.status.startsWith(filters.status)
        ) {
          return false;
        }
        const isoDate = r.sentAt.toISOString().slice(0, 10);
        if (filters.fromDate && isoDate < filters.fromDate) return false;
        if (filters.toDate && isoDate > filters.toDate) return false;
        return true;
      })
      .map((r) => ({
        id: r.id,
        jobId: r.jobId,
        jobTitle: r.job?.title || "Event Triggered Notification",
        payloadBody: r.job?.body || "",
        notificationType: r.notificationType,
        channel: r.channel,
        recipientRole: r.recipientRole,
        recipientName: r.recipientName || r.recipientTarget,
        recipientTarget: r.recipientTarget,
        status: r.status,
        errorMessage: r.errorMessage || "",
        sentAtUtc: r.sentAt.toISOString(),
        sentAtIst: new Date(r.sentAt.getTime() + 330 * 60 * 1000)
          .toISOString()
          .replace("T", " ")
          .slice(0, 19),
      }));
  }

  async retryDeliveryLog(actorUserId: string, logId: string, ipAddress?: string) {
    const log = await this.prisma.notificationDeliveryLog.findUnique({
      where: { id: logId },
    });
    if (!log) throw new NotFoundException(`Delivery log '${logId}' not found.`);

    const updated = await this.prisma.notificationDeliveryLog.update({
      where: { id: logId },
      data: {
        status: "SENT",
        errorMessage: null,
        sentAt: new Date(),
      },
    });

    await this.logAudit(actorUserId, "RETRY_NOTIFICATION_DELIVERY", logId, undefined, ipAddress);
    return updated;
  }
}
