import { z } from "zod";
import { PlanType } from "@prisma/client";

export const SubmitSubscriptionRequestSchema = z.object({
  candidateName: z.string().min(2, "Candidate name is required").max(150),
  partyName: z.string().min(2, "Party or organization name is required").max(150),
  state: z.string().min(2, "State is required").max(80),
  electionType: z.string().min(2, "Election type is required").max(120),
  constituency: z.string().min(2, "Constituency is required").max(180),
  module: z.enum(["ELECTION", "OFFICE"]),
  planName: z.string().min(2).max(150),
  planType: z.nativeEnum(PlanType).optional(),
  durationLabel: z.string().min(2).max(120),
  durationMonths: z.number().int().positive().nullable().optional(),
  hasAiMode: z.boolean().default(true),
  distributorId: z.string().max(36).nullable().optional(),
  distributorName: z.string().max(150).nullable().optional(),
  referralCode: z.string().max(64).nullable().optional(),
});

export type SubmitSubscriptionRequestDto = z.infer<
  typeof SubmitSubscriptionRequestSchema
>;

export const DecideSubscriptionRequestSchema = z.object({
  decision: z.enum(["APPROVE", "DECLINE"]),
  reason: z.string().max(500).optional(),
});

export type DecideSubscriptionRequestDto = z.infer<
  typeof DecideSubscriptionRequestSchema
>;

export const UpdatePartnerStoreConfigSchema = z.object({
  storeBaseUrl: z.string().url("Valid store base URL required").max(255),
  evmDemoUrl: z.string().url("Valid EVM Demo URL required").max(255),
  voterKioskUrl: z.string().url("Valid Voter Kiosk URL required").max(255),
  merchandiseUrl: z.string().url("Valid Merchandise URL required").max(255),
  printerOrderPhone: z.string().min(6, "Valid order phone required").max(32),
});

export type UpdatePartnerStoreConfigDto = z.infer<
  typeof UpdatePartnerStoreConfigSchema
>;

export const CreateSubscriptionPlanSchema = z.object({
  code: z.string().trim().min(2).max(48).optional(),
  name: z.string().trim().min(2, "Plan name is required").max(120),
  category: z.enum(["TRIAL", "OFFICE", "ELECTION"]),
  planType: z.nativeEnum(PlanType).default(PlanType.OFFICE_1M),
  durationDays: z.coerce.number().int().min(1).max(1825).default(30),
  priceInr: z.coerce.number().min(0).default(0),
  maxKaryakartas: z.coerce.number().int().min(1).max(50000).default(250),
  aiIncluded: z.boolean().default(false),
  aiCreditsPool: z.coerce.number().int().min(0).default(0),
  aiSeatsLimit: z.coerce.number().int().min(0).default(0),
  features: z.array(z.string().trim().min(1)).default([]),
  isPopular: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().default(10),
});

export type CreateSubscriptionPlanDto = z.infer<typeof CreateSubscriptionPlanSchema>;

export const UpdateSubscriptionPlanSchema = CreateSubscriptionPlanSchema.partial();
export type UpdateSubscriptionPlanDto = z.infer<typeof UpdateSubscriptionPlanSchema>;
