import { z } from "zod";
import { KnowledgeCategory, KnowledgeElectionTier } from "../enums/phase2.enum";
import { SlipChannel } from "../enums/survey.enum";
import { VoterClassification } from "../enums/voter.enum";

export const SlipAnalyticsQueryDtoSchema = z.object({
  boothNumber: z.string().trim().max(50).optional(),
  classification: z.nativeEnum(VoterClassification).optional(),
  demographicSegment: z
    .enum(["ALL", "SENIOR_CITIZENS", "FIRST_TIME_YOUTH", "SUPPORTERS"])
    .default("ALL"),
  caste: z.string().trim().max(100).optional(),
});
export type SlipAnalyticsQueryDto = z.infer<typeof SlipAnalyticsQueryDtoSchema>;

export const FilteredBulkSlipDispatchDtoSchema = z.object({
  channel: z.nativeEnum(SlipChannel),
  boothNumber: z.string().trim().max(50).optional(),
  classification: z.nativeEnum(VoterClassification).optional(),
  demographicSegment: z
    .enum(["ALL", "SENIOR_CITIZENS", "FIRST_TIME_YOUTH", "SUPPORTERS"])
    .default("ALL"),
  caste: z.string().trim().max(100).optional(),
  batchTag: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(200),
});
export type FilteredBulkSlipDispatchDto = z.infer<
  typeof FilteredBulkSlipDispatchDtoSchema
>;

export const QueryKnowledgeResourcesDtoSchema = z.object({
  category: z.nativeEnum(KnowledgeCategory).optional(),
  electionTier: z.nativeEnum(KnowledgeElectionTier).optional(),
  officialOnly: z.coerce.boolean().optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type QueryKnowledgeResourcesDto = z.infer<
  typeof QueryKnowledgeResourcesDtoSchema
>;

export const CreateKnowledgeResourceDtoSchema = z.object({
  title: z.string().trim().min(3).max(200),
  titleLocal: z.string().trim().max(200).optional().nullable(),
  category: z.nativeEnum(KnowledgeCategory),
  electionTier: z.nativeEnum(KnowledgeElectionTier).default(KnowledgeElectionTier.ALL),
  formCode: z.string().trim().max(40).optional().nullable(),
  summary: z.string().trim().min(5).max(500),
  contentMarkdown: z.string().trim().min(10).max(20000),
  fileUrl: z.string().trim().max(500).optional().nullable(),
  isOfficialForm: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(1).max(9999).default(100),
});
export type CreateKnowledgeResourceDto = z.infer<
  typeof CreateKnowledgeResourceDtoSchema
>;

export const UpdateKnowledgeResourceDtoSchema = CreateKnowledgeResourceDtoSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateKnowledgeResourceDto = z.infer<
  typeof UpdateKnowledgeResourceDtoSchema
>;
