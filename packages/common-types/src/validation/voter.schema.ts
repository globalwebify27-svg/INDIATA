import { assetUrlSchema } from "./asset.schema";
import { z } from "zod";
import { VoterClassification, VoterStatus, VoterRecordSource } from "../enums/voter.enum";

const booleanQueryParam = z
  .union([
    z.boolean(),
    z.enum(["true", "false", "1", "0"]).transform((val) => val === "true" || val === "1"),
  ])
  .optional();

const stringListParam = z
  .union([
    z.array(z.string().trim().min(1)),
    z
      .string()
      .transform((val) =>
        val
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
  ])
  .optional();

export const VoterQueryDtoSchema = z.object({
  q: z.string().optional(),
  boothNumber: z.string().optional(),
  boothNo: z.string().trim().optional(),
  boothStation: z.string().trim().optional(),
  constituencyNo: z.string().trim().regex(/^\d+$/).optional(),
  karyakartaName: z.string().trim().optional(),
  color: z.string().trim().max(40).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  ageFrom: z.coerce.number().int().min(18).max(120).optional(),
  ageTo: z.coerce.number().int().min(18).max(120).optional(),
  hasHouseNo: booleanQueryParam,
  hasNewAddress: booleanQueryParam,
  hasDob: booleanQueryParam,
  helped: booleanQueryParam,
  hasCommunity: booleanQueryParam,
  followUp: booleanQueryParam,
  village: z.string().trim().max(100).optional(),
  cursorDirection: z.enum(["next", "previous"]).optional(),
  householdOnly: booleanQueryParam,
  boothNumbers: stringListParam,
  boothId: z.string().optional(),
  classification: z.nativeEnum(VoterClassification).optional(),
  classifications: stringListParam,
  gender: z.enum(["M", "F", "O", "MALE", "FEMALE", "OTHER"]).optional(),
  minAge: z.coerce.number().min(18).max(120).optional(),
  maxAge: z.coerce.number().min(18).max(120).optional(),
  isVisited: booleanQueryParam,
  isVoted: booleanQueryParam,
  isKeyInfluencer: booleanQueryParam,
  isImportant: booleanQueryParam,
  isFavourite: booleanQueryParam,
  isDeceased: booleanQueryParam,
  isOutside: booleanQueryParam,
  hasMobile: booleanQueryParam,
  hasAlternatePhone: booleanQueryParam,
  hasEmail: booleanQueryParam,
  hasKaryakarta: booleanQueryParam,
  hasScheme: booleanQueryParam,
  namePrefix: z.string().trim().max(5).optional(),
  surname: z.string().trim().max(100).optional(),
  voterName: z.string().trim().max(150).optional(),
  prabhaag: z.string().trim().max(100).optional(),
  prabhaags: stringListParam,
  ward: z.string().trim().max(100).optional(),
  wards: stringListParam,
  electoralPart: z.string().trim().max(50).optional(),
  electoralParts: stringListParam,
  assemblySegment: z.string().trim().max(100).optional(),
  serialFrom: z.coerce.number().int().positive().optional(),
  serialTo: z.coerce.number().int().positive().optional(),
  address: z.string().trim().max(200).optional(),
  rollVerificationStatus: z.string().trim().max(40).optional(),
  assignedKaryakartaId: z.string().trim().max(64).optional(),
  surveyorId: z.string().trim().max(64).optional(),
  surveyStatus: z.enum(["ALL", "COMPLETED", "PENDING"]).optional(),
  kutumbPramukhFilter: z.enum(["ALL", "ONLY", "NON_HEAD"]).optional(),
  minFamilyVotes: z.coerce.number().int().min(1).optional(),
  minSupportScore: z.coerce.number().int().min(0).max(100).optional(),
  maxSupportScore: z.coerce.number().int().min(0).max(100).optional(),
  bloodGroups: stringListParam,
  qualifications: stringListParam,
  castes: stringListParam,
  employmentStatuses: stringListParam,
  incomeTier: z.string().trim().max(40).optional(),
  schemes: stringListParam,
  communityGroups: stringListParam,
  ticketStatus: z.enum(["ALL", "OPEN", "RESOLVED", "NONE"]).optional(),
  grievanceCategories: stringListParam,
  ticketPriority: z.string().trim().max(20).optional(),
  officeVisited: z.enum(["ALL", "VISITED", "NEVER"]).optional(),
  officeFollowUpDate: z.string().trim().max(40).optional(),
  slipDeliveryStatus: z.enum(["ALL", "WHATSAPP_DELIVERED", "PRINTED", "NOT_DELIVERED"]).optional(),
  historicalElections: stringListParam,
  minPastElectionsVoted: z.coerce.number().int().min(1).max(10).optional(),
  dobMonth: z.coerce.number().min(1).max(12).optional(),
  scheme: z.string().trim().max(200).optional(),
  caste: z.string().trim().max(100).optional(),
  occupation: z.string().trim().max(100).optional(),
  qualification: z.string().trim().max(100).optional(),
  epicId: z.string().trim().toUpperCase().max(30).optional(),
  houseNo: z.string().trim().max(100).optional(),
  familyId: z.string().optional(),
  constituencyId: z.string().trim().min(1).max(64).optional(),
  cursor: z.string().min(1).max(2048).optional(),
  skipCount: booleanQueryParam,

  cursorId: z.string().trim().min(1).max(64).optional(),
  cursorSerialNumber: z.coerce.number().int().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(20),
  sortBy: z.enum(["name", "serialNumber", "age", "lastName", "epicId", "boothNumber", "createdAt", "updatedAt"]).default("serialNumber"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});

export const MasterOptionsSchema = z.object({
  options: z.array(z.object({
    id: z.string().trim().min(1).max(64),
    category: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(200),
    code: z.string().trim().max(100),
    description: z.string().max(4000).default(""),
    usageCount: z.number().int().nonnegative().max(2147483647).default(0),
    isActive: z.boolean(),
    sortOrder: z.number().int().nonnegative(),
  })).max(5000),
});
export type MasterOptionsDto = z.infer<typeof MasterOptionsSchema>;

export type VoterQueryDto = z.infer<typeof VoterQueryDtoSchema>;

export const CreateVoterDtoSchema = z.object({
  epicId: z.string().trim().min(3).max(20).optional(),
  serialNumber: z.number().int().positive().optional(),
  name: z.string().trim().min(2, "Full name is required").max(150),
  lastName: z.string().trim().max(100).optional(),
  marathiName: z.string().trim().max(150).optional(),
  relativeName: z.string().trim().max(150).optional(),
  relation: z.string().trim().max(20).optional(),
  age: z.number().int().min(18).max(120).optional(),
  gender: z.string().trim().max(10).optional(),
  dob: z.string().trim().max(20).optional(),
  phone: z.string().trim().max(20).optional(),
  whatsapp: z.string().trim().max(20).optional(),
  email: z.string().email().optional().or(z.literal("")),
  houseNo: z.string().trim().max(100).optional(),
  buildingChawl: z.string().trim().max(150).optional(),
  street: z.string().trim().max(150).optional(),
  area: z.string().trim().max(150).optional(),
  landmark: z.string().trim().max(150).optional(),
  address: z.string().trim().max(500).optional(),
  village: z.string().trim().max(100).optional(),
  ward: z.string().trim().max(50).optional(),
  prabhaag: z.string().trim().max(50).optional(),
  pincode: z.string().trim().max(10).optional(),
  caste: z.string().trim().max(100).optional(),
  subCaste: z.string().trim().max(100).optional(),
  communityGroup: z.string().trim().max(100).optional(),
  primaryLanguage: z.string().trim().max(50).default("Marathi"),
  occupation: z.string().trim().max(100).optional(),
  qualification: z.string().trim().max(100).optional(),
  classification: z.nativeEnum(VoterClassification).default(VoterClassification.NEUTRAL),
  status: z.nativeEnum(VoterStatus).default(VoterStatus.VERIFIED),
  source: z.nativeEnum(VoterRecordSource).default(VoterRecordSource.CANDIDATE_ADMIN),
  isKeyInfluencer: z.boolean().default(false),
  isImportant: z.boolean().default(false),
  isFavourite: z.boolean().default(false),
  votingLikelihoodPct: z.number().min(0).max(100).default(80),
  strategyNotes: z.string().optional(),
  remarks: z.string().optional(),
  familyId: z.string().optional(),
  familyHead: z.boolean().default(false),
  familyMembersCount: z.number().int().min(1).default(1),
  isVisited: z.boolean().default(false),
  lastVisitDate: z.string().optional(),
  scheme: z.string().optional(),
  demand: z.string().optional(),
  candidateHelp: z.string().optional(),
  bloodGroup: z.string().optional(),
  alternatePhone: z.string().optional(),
  employmentStatus: z.string().optional(),
  incomeTier: z.string().optional(),
  supportScore: z.number().int().min(0).max(100).optional(),
  rollVerificationStatus: z.string().optional(),
  historicalTurnoutJson: z.string().optional(),
  kutumbPramukhSource: z.enum(["AUTO", "MANUAL"]).optional(),
  kutumbPramukhLocked: z.boolean().optional(),
  boothId: z.string().optional(),
  boothNumber: z.union([z.string(), z.number()]).transform((val) => String(val)).optional(),
  boothName: z.string().optional(),
  electoralPart: z.string().optional(),
  assignedKaryakartaId: z.string().optional(),
});

export type CreateVoterDto = z.infer<typeof CreateVoterDtoSchema>;

export const VoterNoteSchema = z.object({ text: z.string().trim().min(1).max(4000) });

export const UpdateVoterDtoSchema = CreateVoterDtoSchema.partial().extend({
  photoUrl: assetUrlSchema.nullable().optional(),
  coverImage: z.union([assetUrlSchema, z.string().max(255).regex(/^(?:linear|radial)-gradient\([#\w\s%,.()-]+\)$/)]).nullable().optional(),
  colorCode: z.string().max(40).optional(),
  tagsJson: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
  quickFlagsJson: z.object({ verified: z.boolean(), heart: z.boolean() }).optional(),
  newAddress: z.string().trim().max(500).optional(),
});
export type UpdateVoterDto = z.infer<typeof UpdateVoterDtoSchema>;

export const UpdateVoterClassificationDtoSchema = z.object({
  classification: z.nativeEnum(VoterClassification),
  remarks: z.string().optional(),
});
export type UpdateVoterClassificationDto = z.infer<typeof UpdateVoterClassificationDtoSchema>;

export const UpdateVoterTurnoutDtoSchema = z.object({
  isVoted: z.boolean(),
  votedAt: z.string().trim().min(1).max(50).optional(),
  votedBy: z.string().max(100).optional(),
  reason: z.string().trim().max(255).optional(),
});
export type UpdateVoterTurnoutDto = z.infer<typeof UpdateVoterTurnoutDtoSchema>;

export const BulkImportVoterDtoSchema = z.object({
  voters: z.array(CreateVoterDtoSchema).min(1).max(5000),
});
export type BulkImportVoterDto = z.infer<typeof BulkImportVoterDtoSchema>;

export const SetKutumbPramukhDtoSchema = z.object({
  expectedFamilyId: z.string().trim().min(1).max(50).nullable().optional(),
  isKutumbPramukh: z.boolean(),
  lockOverride: z.boolean().default(true),
});
export type SetKutumbPramukhDto = z.infer<typeof SetKutumbPramukhDtoSchema>;

export const ApplyFamilySentimentDtoSchema = z.object({
  voterId: z.string().trim().min(1).max(64).optional(),
  classification: z.nativeEnum(VoterClassification),
  remarks: z.string().trim().max(500).optional(),
});
export type ApplyFamilySentimentDto = z.infer<typeof ApplyFamilySentimentDtoSchema>;
