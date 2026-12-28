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
