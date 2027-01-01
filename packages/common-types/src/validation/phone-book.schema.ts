import { z } from "zod";
import { VoterClassification } from "../enums/voter.enum";

export const SyncPhoneBookContactsDtoSchema = z.object({
  deviceType: z.enum(["ANDROID", "IOS"]).default("ANDROID"),
  contacts: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(150),
        phone: z.string().trim().min(7).max(25),
        deviceContactId: z.string().trim().max(120).optional(),
      }),
    )
    .min(1)
    .max(2000),
});

export type SyncPhoneBookContactsDto = z.infer<typeof SyncPhoneBookContactsDtoSchema>;

export const CreatePhoneBookContactDtoSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(150),
  phone: z.string().trim().min(7, "Valid mobile number is required").max(25),
  familyName: z.string().trim().max(150).optional(),
  notes: z.string().trim().max(4000).optional(),
  linkedEpicId: z.string().trim().toUpperCase().max(30).optional(),
  boothNumber: z.string().trim().max(50).optional(),
});

export type CreatePhoneBookContactDto = z.infer<typeof CreatePhoneBookContactDtoSchema>;

export const QueryPhoneBookContactsDtoSchema = z.object({
  q: z.string().trim().max(120).optional(),
  boothNumber: z.string().trim().max(50).optional(),
  phoneStatus: z.enum(["ALL", "WITH_PHONE", "NO_PHONE", "MATCHED", "UNMAPPED"]).default("ALL"),
  classification: z.nativeEnum(VoterClassification).optional(),
  ownerUserId: z.string().trim().max(64).optional(),
  groupDuplicates: z
    .union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")])
    .default(false),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type QueryPhoneBookContactsDto = z.infer<typeof QueryPhoneBookContactsDtoSchema>;

const contactNumber = z.string().trim().max(25).regex(/^[+()0-9 .-]+$/)
  .refine(value => value.replace(/\D/g, "").length >= 10, "A ten-digit number is required");

export const ImportEnrichmentBatchDtoSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  sourceType: z.enum(["CSV", "EXCEL"]),
  rows: z.array(z.object({
    rowNumber: z.number().int().positive().max(2147483647),
    epicId: z.string().trim().max(30).optional(),
    name: z.string().trim().max(150).optional(),
    phone: contactNumber,
    whatsapp: contactNumber.optional(),
    email: z.string().trim().email().max(120).optional(),
    boothNumber: z.coerce.string().trim().max(50).optional(),
  })).min(1).max(5000),
});
export type ImportEnrichmentBatchDto = z.infer<typeof ImportEnrichmentBatchDtoSchema>;

export const ResolveEnrichmentConflictDtoSchema = z.object({
  resolution: z.enum(["KEEP_EXISTING","ACCEPT_INCOMING","SAVE_AS_ALTERNATE","DISMISS"]),
  selectedVoterId: z.string().trim().min(1).max(36).optional(),
});
export type ResolveEnrichmentConflictDto = z.infer<typeof ResolveEnrichmentConflictDtoSchema>;

export const QueryEnrichmentConflictsSchema = z.object({
  status: z.enum(["PENDING","KEPT_EXISTING","ACCEPTED_INCOMING","SAVED_AS_ALTERNATE","DISMISSED"]).optional(),
  batchId: z.string().min(1).max(36).optional(),
});
export type QueryEnrichmentConflicts = z.infer<typeof QueryEnrichmentConflictsSchema>;
