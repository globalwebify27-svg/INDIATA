import { z } from "zod";
import {
  GrievanceNotifyChannel,
  SchemeEligibilityStatus,
} from "../enums/phase6.enum";

const entityIdSchema = z.string().trim().min(1).max(64);

export const CreateGovernmentSchemeDtoSchema = z.object({
  schemeCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(3).max(180),
  nameLocal: z.string().trim().max(180).optional().nullable(),
  department: z.string().trim().min(2).max(120),
  benefitSummary: z.string().trim().min(3).max(255),
  minAge: z.coerce.number().int().min(0).max(120).optional().nullable(),
  maxAge: z.coerce.number().int().min(0).max(120).optional().nullable(),
  targetGender: z.enum(["ALL", "F", "M"]).default("ALL"),
  maxAnnualIncomeInr: z.coerce
    .number()
    .int()
    .min(0)
    .max(50000000)
    .optional()
    .nullable(),
  occupationKeywords: z.string().trim().max(255).optional().nullable(),
  requiredDocs: z.array(z.string().trim().min(1).max(80)).default([]),
});
export type CreateGovernmentSchemeDto = z.infer<
  typeof CreateGovernmentSchemeDtoSchema
>;

export const RunSchemeMatcherDtoSchema = z.object({
  schemeId: entityIdSchema,
  boothNumber: z.string().trim().max(50).optional().nullable(),
  ward: z.string().trim().max(80).optional().nullable(),
  assumedMaxIncomeInr: z.coerce
    .number()
    .int()
    .min(0)
    .max(50000000)
    .optional()
    .nullable(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export type RunSchemeMatcherDto = z.infer<typeof RunSchemeMatcherDtoSchema>;

export const UpdateSchemeBeneficiaryDtoSchema = z.object({
  status: z.nativeEnum(SchemeEligibilityStatus),
  annualIncomeInr: z.coerce
    .number()
    .int()
    .min(0)
    .max(50000000)
    .optional()
    .nullable(),
  applicationRefNo: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type UpdateSchemeBeneficiaryDto = z.infer<
  typeof UpdateSchemeBeneficiaryDtoSchema
>;

export const CreateGrievanceDtoSchema = z.object({
  voterId: entityIdSchema.optional().nullable(),
  citizenName: z.string().trim().min(2).max(150),
  citizenPhone: z.string().trim().min(7).max(20),
  epicId: z.string().trim().max(30).optional().nullable(),
  ward: z.string().trim().max(80).optional().nullable(),
  boothNumber: z.string().trim().max(50).optional().nullable(),
  category: z.string().trim().min(2).max(100),
  subject: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(3000),
  notifyChannel: z
    .nativeEnum(GrievanceNotifyChannel)
    .default(GrievanceNotifyChannel.SMS),
});
export type CreateGrievanceDto = z.infer<typeof CreateGrievanceDtoSchema>;

export const ForwardGrievanceDtoSchema = z.object({
  departmentName: z.string().trim().min(2).max(150),
  officialName: z.string().trim().min(2).max(150),
  officialDesignation: z.string().trim().max(120).optional().nullable(),
  officialPhone: z.string().trim().max(20).optional().nullable(),
  officialRefNo: z.string().trim().max(80).optional().nullable(),
});
export type ForwardGrievanceDto = z.infer<typeof ForwardGrievanceDtoSchema>;

export const ResolveGrievanceDtoSchema = z.object({
  resolutionSummary: z.string().trim().min(5).max(2000),
  notifyChannel: z
    .nativeEnum(GrievanceNotifyChannel)
    .default(GrievanceNotifyChannel.SMS),
  sendAutoNotification: z.boolean().default(true),
});
export type ResolveGrievanceDto = z.infer<typeof ResolveGrievanceDtoSchema>;
