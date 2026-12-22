import { BadRequestException } from "@nestjs/common";
import { PlatformNotificationChannel, Role, UserStatus } from "@prisma/client";
import { NotificationsControlService } from "./notifications-control.service";
import { CreateNotificationJobSchema } from "./notifications-control.dto";

describe("NotificationsControlService (Strict Push & Email Only)", () => {
  let service: NotificationsControlService;
  let mockPrisma: any;
  let mockSettings: any;

  beforeEach(() => {
    mockPrisma = {
      notificationRuleMatrix: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({ key: "GLOBAL_POLICY" }),
      },
      platformNotificationJob: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "job-1",
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        })),
        findUnique: jest.fn().mockResolvedValue({
          id: "job-1",
          title: "Test Push & Email",
          body: "Hello {{name}}",
          notificationType: "UTILITY",
          priority: "NORMAL",
          targetScope: "CANDIDATES",
          targetIdsJson: JSON.stringify({ roles: ["CANDIDATES"] }),
          channelsJson: JSON.stringify(["IN_APP_PUSH", "EMAIL"]),
          scheduleType: "IMMEDIATE",
          timezone: "Asia/Kolkata",
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      platformNotificationTemplate: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "tpl-1",
          ...data,
        })),
      },
      notificationDeliveryLog: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: "log-1",
          ...data,
        })),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "u-cand-1",
            name: "Anand Shinde",
            email: "anand@example.com",
            role: Role.CANDIDATE_ADMIN,
            status: UserStatus.ACTIVE,
            organization: {
              state: "Maharashtra",
              district: "Pune",
              constituencyName: "Kasba Peth",
              electionType: "VIDHAN_SABHA",
              planType: "ELECTION_MODULE",
            },
          },
        ]),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    mockSettings = {
      getResolvedRuntimeConfig: jest.fn().mockResolvedValue({
        smtpHost: "smtp.rajtantra.in",
        fromEmail: "noreply@rajtantra.in",
        fcmServerKey: "fcm-live-key",
      }),
    };

    service = new NotificationsControlService(mockPrisma, mockSettings);
  });

  it("rejects WHATSAPP and SMS in CreateNotificationJobSchema validation", () => {
    const resWa = CreateNotificationJobSchema.safeParse({
      title: "Invalid WhatsApp Attempt",
      body: "Testing blocked channel",
      notificationType: "PUSH",
      targetRoles: ["CANDIDATES"],
      channels: ["WHATSAPP"],
    });
    expect(resWa.success).toBe(false);

    const resSms = CreateNotificationJobSchema.safeParse({
      title: "Invalid SMS Attempt",
      body: "Testing blocked channel",
      notificationType: "UTILITY",
      targetRoles: ["DISTRIBUTORS"],
      channels: ["SMS"],
    });
    expect(resSms.success).toBe(false);
  });

  it("rejects disallowed channels at service execution boundary", async () => {
    await expect(
      service.createJob("admin-1", {
        title: "Blocked",
        body: "Should reject",
        notificationType: "SYSTEM",
        priority: "HIGH",
        targetRoles: ["CANDIDATES"],
        channels: ["WHATSAPP" as any],
        scheduleType: "IMMEDIATE",
        endCondition: "NEVER",
        saveAsDraft: false,
        sendTestToAdmin: false,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createTemplate("admin-1", {
        code: "BAD_SMS",
        name: "Invalid",
        notificationType: "UTILITY",
        channel: "SMS" as any,
        language: "en",
        body: "Invalid",
        variables: [],
        isActive: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("schedules recurring IST job, generates cron expression, and logs audit", async () => {
    const result = await service.createJob(
      "admin-1",
      {
        title: "Weekly Quota Reminder",
        body: "Your balance is {{balance}}",
        notificationType: "UTILITY",
        priority: "NORMAL",
        targetRoles: ["CANDIDATES"],
        channels: ["IN_APP_PUSH", "EMAIL"],
        scheduleType: "RECURRING",
        repeatFrequency: "WEEKLY",
        weeklyDays: [1, 4],
        repeatTimeIst: "09:30",
        endCondition: "NEVER",
        saveAsDraft: false,
        sendTestToAdmin: false,
      },
      "127.0.0.1",
    );

    expect(result.job.cronExpression).toBe("30 9 * * 1,4");
    expect(result.job.timezone).toBe("Asia/Kolkata");
    expect(result.job.status).toBe("ACTIVE");
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "CREATE_NOTIFICATION_JOB",
          ipAddress: "127.0.0.1",
        }),
      }),
    );
  });

  it("enforces emergency kill switch and writes delivery logs as SKIPPED_KILL_SWITCH", async () => {
    mockPrisma.notificationRuleMatrix.findUnique.mockResolvedValue({
      key: "GLOBAL_POLICY",
      matrixJson: JSON.stringify({
        matrix: {
          CANDIDATES: { UTILITY: { IN_APP_PUSH: true, EMAIL: true } },
        },
        pauseAllMarketing: false,
        pauseAllNonCritical: false,
      }),
      quietHoursEnabled: false,
      quietHoursStart: "21:00",
      quietHoursEnd: "08:00",
      dailyPushCap: 5,
      dailyEmailCap: 2,
      killPush: true,
      killEmail: false,
      criticalOverrideQuietHours: true,
      updatedAt: new Date(),
    });

    const summary = await service.executeJob("job-1", false, "admin-1");
    expect(summary.totalRecipients).toBe(1);
    expect(summary.sentCount).toBe(1); // EMAIL went through
    expect(summary.skippedCount).toBe(1); // IN_APP_PUSH killed
    expect(mockPrisma.notificationDeliveryLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: PlatformNotificationChannel.IN_APP_PUSH,
          status: "SKIPPED_KILL_SWITCH",
        }),
      }),
    );
  });
});
