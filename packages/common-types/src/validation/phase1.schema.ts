import { z } from "zod";
import {
  EciFormType,
  HarkatObjectionStatus,
  HarkatObjectionType,
  InfluencerCategory,
  OutreachChannel,
  OutreachSentiment,
} from "../enums/phase1.enum";
import { VoterClassification } from "../enums/voter.enum";

export const AutoGroupHouseholdsDtoSchema = z.object({
  boothNumber: z.string().trim().max(50).optional(),
  boothCursor: z.string().max(50).optional(),
  dryRun: z.boolean().default(false),
});
export type AutoGroupHouseholdsDto = z.infer<typeof AutoGroupHouseholdsDtoSchema>;

export const QueryHouseholdsDtoSchema = z.object({
  boothNumber: z.string().trim().max(50).optional(),
  ward: z.string().trim().max(50).optional(),
  q: z.string().trim().max(120).optional(),
  minMembers: z.coerce.number().int().min(1).default(1),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type QueryHouseholdsDto = z.infer<typeof QueryHouseholdsDtoSchema>;

export const SetHouseholdHeadDtoSchema = z.object({
  familyId: z.string().trim().min(1).max(50),
  voterId: z.string().trim().min(1, "Voter ID is required").max(64),
});
export type SetHouseholdHeadDto = z.infer<typeof SetHouseholdHeadDtoSchema>;

export const CreateInfluencerDtoSchema = z.object({
  voterId: z.string().trim().min(1).max(64).optional().nullable(),
  name: z.string().trim().min(2).max(150),
  marathiName: z.string().trim().max(150).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  category: z.nativeEnum(InfluencerCategory).default(InfluencerCategory.COMMUNITY_LEADER),
  organizationName: z.string().trim().max(150).optional().nullable(),
  ward: z.string().trim().max(50).optional().nullable(),
  boothNumber: z.string().trim().max(50).optional().nullable(),
  estimatedReach: z.coerce.number().int().min(1).max(100000).default(50),
  supportLeaning: z.nativeEnum(VoterClassification).default(VoterClassification.NEUTRAL),
  notes: z.string().trim().max(2000).optional().nullable(),
});
export type CreateInfluencerDto = z.infer<typeof CreateInfluencerDtoSchema>;

export const UpdateInfluencerDtoSchema = CreateInfluencerDtoSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateInfluencerDto = z.infer<typeof UpdateInfluencerDtoSchema>;

export const QueryInfluencersDtoSchema = z.object({
  category: z.nativeEnum(InfluencerCategory).optional(),
  boothNumber: z.string().trim().max(50).optional(),
  ward: z.string().trim().max(50).optional(),
  supportLeaning: z.nativeEnum(VoterClassification).optional(),
  q: z.string().trim().max(120).optional(),
  uncontactedOnly: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type QueryInfluencersDto = z.infer<typeof QueryInfluencersDtoSchema>;

export const LogInfluencerOutreachDtoSchema = z.object({
  channel: z.nativeEnum(OutreachChannel).default(OutreachChannel.IN_PERSON_VISIT),
  sentiment: z.nativeEnum(OutreachSentiment).default(OutreachSentiment.POSITIVE),
  summary: z.string().trim().min(3).max(2000),
  nextFollowUpAt: z.string().datetime().optional().nullable(),
});
export type LogInfluencerOutreachDto = z.infer<typeof LogInfluencerOutreachDtoSchema>;

export const CreateHarkatObjectionDtoSchema = z.object({
  voterId: z.string().trim().min(1).max(64).optional().nullable(),
  electoralRollId: z.string().trim().min(1).max(64).optional().nullable(),
  importErrorId: z.string().trim().min(1).max(64).optional().nullable(),
  voterName: z.string().trim().min(2).max(150),
  epicId: z.string().trim().max(30).optional().nullable(),
  boothNumber: z.string().trim().max(50).optional().nullable(),
  partNo: z.coerce.number().int().positive().optional().nullable(),
  slnoInPart: z.coerce.number().int().positive().optional().nullable(),
  objectionType: z.nativeEnum(HarkatObjectionType),
  eciFormType: z.nativeEnum(EciFormType).optional(),
  reason: z.string().trim().min(4).max(2000),
  proofUrls: z.array(z.string().trim().max(500)).max(10).default([]),
});
export type CreateHarkatObjectionDto = z.infer<typeof CreateHarkatObjectionDtoSchema>;

export const UpdateHarkatObjectionDtoSchema = z.object({
  status: z.nativeEnum(HarkatObjectionStatus).optional(),
  eciFormType: z.nativeEnum(EciFormType).optional(),
  legalRemarks: z.string().trim().max(2000).optional().nullable(),
  dossierBatchCode: z.string().trim().max(50).optional().nullable(),
  proofUrls: z.array(z.string().trim().max(500)).max(10).optional(),
});
export type UpdateHarkatObjectionDto = z.infer<typeof UpdateHarkatObjectionDtoSchema>;

export const QueryHarkatObjectionsDtoSchema = z.object({
  objectionType: z.nativeEnum(HarkatObjectionType).optional(),
  eciFormType: z.nativeEnum(EciFormType).optional(),
  status: z.nativeEnum(HarkatObjectionStatus).optional(),
  boothNumber: z.string().trim().max(50).optional(),
  dossierBatchCode: z.string().trim().max(50).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(25),
});
export type QueryHarkatObjectionsDto = z.infer<typeof QueryHarkatObjectionsDtoSchema>;

export const CompileHarkatDossierDtoSchema = z.object({
  objectionIds: z.array(z.string().trim().min(1).max(64)).min(1).max(500).optional(),
  eciFormType: z.nativeEnum(EciFormType).optional(),
  boothNumber: z.string().trim().max(50).optional(),
  dossierBatchCode: z.string().trim().max(50).optional(),
});
export type CompileHarkatDossierDto = z.infer<typeof CompileHarkatDossierDtoSchema>;

export const ImportErrorsToHarkatDtoSchema = z.object({
  importBatchId: z.string().trim().min(1).max(64),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});
export type ImportErrorsToHarkatDto = z.infer<typeof ImportErrorsToHarkatDtoSchema>;
