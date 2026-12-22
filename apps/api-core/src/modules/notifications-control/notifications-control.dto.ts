import { z } from "zod";

export const STRICT_NOTIFICATION_CHANNELS = ["IN_APP_PUSH", "EMAIL"] as const;

export const NotificationChannelSchema = z.enum(STRICT_NOTIFICATION_CHANNELS, {
  errorMap: () => ({
    message:
      "Only IN_APP_PUSH and EMAIL are permitted in Notification Control. WhatsApp and SMS belong exclusively to Broadcast Campaigns.",
  }),
});

export const NotificationTypeSchema = z.enum([
  "PUSH",
  "MARKETING",
  "UTILITY",
  "SERVICE",
  "SYSTEM",
]);

export const NotificationPrioritySchema = z.enum(["NORMAL", "HIGH", "CRITICAL"]);

export const NotificationTargetRoleSchema = z.enum([
  "DISTRIBUTORS",
  "CANDIDATES",
  "KARYAKARTAS",
]);

export const RepeatFrequencySchema = z.enum([
  "HOURLY",
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "CUSTOM_CRON",
]);

export const EndConditionSchema = z.enum(["NEVER", "ON_DATE", "AFTER_COUNT"]);

export const CreateNotificationJobSchema = z.object({
  title: z.string().trim().min(2, "Title / Subject is required").max(200),
  body: z.string().trim().min(2, "Message body is required").max(5000),
  notificationType: NotificationTypeSchema,
  priority: NotificationPrioritySchema.default("NORMAL"),
  targetRoles: z
    .array(NotificationTargetRoleSchema)
    .min(1, "Select at least one target role"),
  stateFilter: z.string().trim().max(100).optional(),
  districtFilter: z.string().trim().max(100).optional(),
  electionCategoryFilter: z.string().trim().max(100).optional(),
  planTierFilter: z.string().trim().max(64).optional(),
  specificUserIds: z.array(z.string().trim()).optional(),
  channels: z
    .array(NotificationChannelSchema)
    .min(1, "Select In-App/Push, Email, or Both"),
  langContent: z
    .object({
      en: z.object({ title: z.string(), body: z.string() }).optional(),
      mr: z.object({ title: z.string(), body: z.string() }).optional(),
      hi: z.object({ title: z.string(), body: z.string() }).optional(),
    })
    .optional(),
  bannerUrl: z.string().trim().max(500).optional(),
  ctaLabel: z.string().trim().max(80).optional(),
  ctaUrl: z.string().trim().max(500).optional(),
  scheduleType: z.enum(["IMMEDIATE", "ONCE", "RECURRING"]).default("IMMEDIATE"),
  scheduledAtIst: z.string().trim().optional(),
  repeatFrequency: RepeatFrequencySchema.optional(),
  everyHours: z.coerce.number().int().min(1).max(720).optional(),
  weeklyDays: z.array(z.number().int().min(0).max(6)).optional(),
  monthlyDay: z.coerce.number().int().min(1).max(28).optional(),
  cronExpression: z.string().trim().max(80).optional(),
  repeatTimeIst: z.string().trim().optional(),
  endCondition: EndConditionSchema.default("NEVER"),
  endDateIst: z.string().trim().optional(),
  maxOccurrences: z.coerce.number().int().min(1).max(1000).optional(),
  saveAsDraft: z.boolean().default(false),
  sendTestToAdmin: z.boolean().default(false),
});

export type CreateNotificationJobDto = z.infer<typeof CreateNotificationJobSchema>;

export const UpdateNotificationJobSchema = CreateNotificationJobSchema.partial().extend({
  status: z
    .enum(["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "SENT", "CANCELLED", "FAILED"])
    .optional(),
});

export type UpdateNotificationJobDto = z.infer<typeof UpdateNotificationJobSchema>;

export const UpdateNotificationMatrixSchema = z.object({
  matrix: z.record(
    z.string(),
    z.record(
      z.string(),
      z.object({
        IN_APP_PUSH: z.boolean(),
        EMAIL: z.boolean(),
      }),
    ),
  ),
  quietHoursEnabled: z.boolean(),
  quietHoursStart: z.string().trim().min(4).max(10),
  quietHoursEnd: z.string().trim().min(4).max(10),
  dailyPushCap: z.coerce.number().int().min(1).max(100),
  dailyEmailCap: z.coerce.number().int().min(1).max(100),
  retryMaxAttempts: z.coerce.number().int().min(0).max(10).default(3),
  retryBackoffMins: z.coerce.number().int().min(1).max(1440).default(15),
  killPush: z.boolean().default(false),
  killEmail: z.boolean().default(false),
  pauseAllMarketing: z.boolean().default(false),
  pauseAllNonCritical: z.boolean().default(false),
  criticalOverrideQuietHours: z.boolean().default(true),
});

export type UpdateNotificationMatrixDto = z.infer<
  typeof UpdateNotificationMatrixSchema
>;

export const CreateNotificationTemplateSchema = z.object({
  code: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(150),
  notificationType: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  language: z.enum(["en", "mr", "hi"]).default("en"),
  subject: z.string().trim().max(220).optional().nullable(),
  body: z.string().trim().min(2).max(5000),
  variables: z.array(z.string().trim()).default([]),
  isActive: z.boolean().default(true),
});

export type CreateNotificationTemplateDto = z.infer<
  typeof CreateNotificationTemplateSchema
>;

export const UpdateNotificationTemplateSchema =
  CreateNotificationTemplateSchema.partial();

export type UpdateNotificationTemplateDto = z.infer<
  typeof UpdateNotificationTemplateSchema
>;
