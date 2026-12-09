import { z } from "zod";
import {
  KaryakartaAppScreenShortcut,
  KaryakartaNotificationCategory,
  KaryakartaNotificationTargetMode,
} from "../enums/karyakarta-notification.enum";

export const CreateKaryakartaNotificationDtoSchema = z
  .object({
    targetMode: z.nativeEnum(KaryakartaNotificationTargetMode),
    recipientIds: z.array(z.string().trim().min(1)).optional().default([]),
    category: z.nativeEnum(KaryakartaNotificationCategory),
    title: z
      .string()
      .trim()
      .min(2, "Subject / headline is required")
      .max(80, "Subject / headline cannot exceed 80 characters"),
    message: z
      .string()
      .trim()
      .min(2, "Instruction / announcement message body is required")
      .max(500, "Message body cannot exceed 500 characters"),
    screenShortcut: z
      .nativeEnum(KaryakartaAppScreenShortcut)
      .optional()
      .default(KaryakartaAppScreenShortcut.NONE),
    requireAcknowledgment: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.targetMode === KaryakartaNotificationTargetMode.MULTI_SELECT &&
      data.recipientIds.length < 1
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientIds"],
        message: "Select at least one Active Karyakarta.",
      });
    }
    if (
      data.targetMode === KaryakartaNotificationTargetMode.ONE_ON_ONE &&
      data.recipientIds.length !== 1
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientIds"],
        message: "Select exactly one Active Karyakarta for a 1-on-1 order.",
      });
    }
  });

export type CreateKaryakartaNotificationDto = z.infer<
  typeof CreateKaryakartaNotificationDtoSchema
>;

export const QuerySentKaryakartaNotificationsDtoSchema = z.object({
  search: z.string().trim().max(150).optional(),
  category: z.nativeEnum(KaryakartaNotificationCategory).optional(),
  targetMode: z.nativeEnum(KaryakartaNotificationTargetMode).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type QuerySentKaryakartaNotificationsDto = z.infer<
  typeof QuerySentKaryakartaNotificationsDtoSchema
>;
