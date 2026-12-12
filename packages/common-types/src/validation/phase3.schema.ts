import { z } from "zod";
import {
  BoothQueueLevel,
  QueueAlertChannel,
  TurnoutAlertStatus,
} from "../enums/phase3.enum";

export const ReportBoothQueueDtoSchema = z.object({
  boothNumber: z.string().trim().min(1).max(50),
  queueLevel: z.nativeEnum(BoothQueueLevel),
  estimatedWaitMins: z.coerce.number().int().min(0).max(240).default(5),
  crowdNotes: z.string().trim().max(255).optional().nullable(),
  autoTriggerAlerts: z.boolean().default(true),
  channel: z.nativeEnum(QueueAlertChannel).default(QueueAlertChannel.WHATSAPP),
  targetSegment: z
    .enum(["SENIOR_AND_WORKING", "SENIOR_CITIZENS", "ALL_SUPPORTERS"])
    .default("SENIOR_AND_WORKING"),
});
export type ReportBoothQueueDto = z.infer<typeof ReportBoothQueueDtoSchema>;

export const EvaluateTurnoutAlertsDtoSchema = z.object({
  expectedTurnoutPct: z.coerce.number().min(1).max(100).default(35),
  checkpointLabel: z.string().trim().min(2).max(50).default("12:00 PM Noon Check"),
});
export type EvaluateTurnoutAlertsDto = z.infer<
  typeof EvaluateTurnoutAlertsDtoSchema
>;

export const UpdateTurnoutAlertDtoSchema = z.object({
  status: z.nativeEnum(TurnoutAlertStatus),
  vehiclesDispatched: z.coerce.number().int().min(0).max(100).optional(),
  actionNotes: z.string().trim().max(1000).optional().nullable(),
});
export type UpdateTurnoutAlertDto = z.infer<typeof UpdateTurnoutAlertDtoSchema>;

export const GenerateBriefingsDtoSchema = z.object({
  wardCode: z.string().trim().max(80).optional(),
  radiusMeters: z.coerce.number().int().min(100).max(10000).default(500),
});
export type GenerateBriefingsDto = z.infer<typeof GenerateBriefingsDtoSchema>;

export const GeoCheckBriefingDtoSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  cooldownMinutes: z.coerce.number().int().min(0).max(1440).default(30),
  forceTrigger: z.boolean().default(false),
});
export type GeoCheckBriefingDto = z.infer<typeof GeoCheckBriefingDtoSchema>;

export const SendBoothLowCrowdMobilizationDtoSchema = z.object({
  boothNumber: z.string().trim().min(1).max(50),
  targetSegment: z
    .enum(["ALL_UNVOTED", "SUPPORTERS_ONLY"])
    .default("ALL_UNVOTED"),
  messageText: z.string().trim().min(5).max(1000),
  channel: z.nativeEnum(QueueAlertChannel).default(QueueAlertChannel.WHATSAPP),
});
export type SendBoothLowCrowdMobilizationDto = z.infer<
  typeof SendBoothLowCrowdMobilizationDtoSchema
>;
