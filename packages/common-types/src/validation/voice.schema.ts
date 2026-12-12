import { z } from "zod";
import { VoterClassification } from "../enums/voter.enum";

export const VoiceParseVoterDtoSchema = z.object({
  voterId: z.string().trim().min(1).max(64),
  transcript: z
    .string()
    .trim()
    .min(2, "Transcript must be at least 2 characters")
    .max(2000),
  languageHint: z.enum(["auto", "en", "hi", "mr"]).optional().default("auto"),
});
export type VoiceParseVoterDto = z.infer<typeof VoiceParseVoterDtoSchema>;

export const VoiceApplyVoterDtoSchema = z.object({
  voterId: z.string().trim().min(1).max(64),
  transcript: z.string().trim().max(2000).optional(),
  phone: z.string().trim().max(20).optional(),
  alternatePhone: z.string().trim().max(20).optional(),
  email: z.string().trim().max(120).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  qualification: z.string().trim().max(100).optional(),
  caste: z.string().trim().max(100).optional(),
  houseNo: z.string().trim().max(100).optional(),
  classification: z.nativeEnum(VoterClassification).optional(),
  familyHead: z.boolean().optional(),
  employmentStatus: z.string().trim().max(80).optional(),
  occupation: z.string().trim().max(100).optional(),
  incomeTier: z.string().trim().max(40).optional(),
  scheme: z.string().trim().max(200).optional(),
  remarks: z.string().trim().max(1000).optional(),
  grievanceCategory: z.string().trim().max(100).optional(),
  grievanceDescription: z.string().trim().max(1000).optional(),
});
export type VoiceApplyVoterDto = z.infer<typeof VoiceApplyVoterDtoSchema>;
