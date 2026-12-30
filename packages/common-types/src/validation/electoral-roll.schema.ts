import { z } from "zod";
import {
  ElectoralRollStatus,
  ImportErrorResolution,
  ImportErrorSeverity,
  VoterImportBatchStatus,
} from "../enums/electoral-roll.enum";

export const CreateConstituencyDtoSchema = z.object({
  geoNodeId: z.string().trim().min(1).max(36).optional(),
  acNo: z.coerce.number().int().positive(),
  pcNo: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(150),
  nameLocal: z.string().trim().max(150).optional(),
  state: z.string().trim().min(2).max(80).default("Maharashtra"),
  district: z.string().trim().min(2).max(100),
  electionType: z.string().trim().min(2).max(40).default("VIDHAN_SABHA"),
});
export type CreateConstituencyDto = z.infer<typeof CreateConstituencyDtoSchema>;

export const CreateElectoralRollDtoSchema = z.object({
  constituencyId: z.string().trim().min(1).max(64),
  rollName: z.string().trim().min(2).max(150),
  editionCode: z.string().trim().min(2).max(50),
  revisionYear: z.coerce.number().int().min(1950).max(2100),
  isCurrent: z.boolean().default(true),
  status: z.nativeEnum(ElectoralRollStatus).default(ElectoralRollStatus.DRAFT),
});
export type CreateElectoralRollDto = z.infer<typeof CreateElectoralRollDtoSchema>;

export const StartVoterImportBatchDtoSchema = z.object({
  electoralRollId: z.string().trim().min(1).max(64),
  fileName: z.string().trim().min(1).max(255),
  sheetName: z.string().trim().max(100).optional(),
  totalRows: z.coerce.number().int().min(0).default(0),
});
export type StartVoterImportBatchDto = z.infer<typeof StartVoterImportBatchDtoSchema>;

export const ExcelVoterRowDtoSchema = z.object({
  sourceRowNumber: z.coerce.number().int().positive(),
  acNo: z.coerce.number().int().positive(),
  partNo: z.coerce.number().int().positive(),
  slnoInPart: z.coerce.number().int().positive(),
  sectionNo: z.coerce.number().int().nonnegative().optional(),
  epicId: z.string().trim().max(30).optional().nullable(),
  firstName: z.string().trim().max(100).optional().nullable(),
  firstNameLocal: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  lastNameLocal: z.string().trim().max(100).optional().nullable(),
  name: z.string().trim().max(150).optional().nullable(),
  marathiName: z.string().trim().max(150).optional().nullable(),
  relation: z.string().trim().max(20).optional().nullable(),
  relativeName: z.string().trim().max(150).optional().nullable(),
  relativeNameLocal: z.string().trim().max(150).optional().nullable(),
  relativeLastName: z.string().trim().max(100).optional().nullable(),
  relativeLastNameLocal: z.string().trim().max(100).optional().nullable(),
  age: z.coerce.number().int().optional().nullable(),
  gender: z.string().trim().max(10).optional().nullable(),
  houseNo: z.string().trim().max(100).optional().nullable(),
  address: z.string().trim().max(1000).optional().nullable(),
  marathiAddress: z.string().trim().max(1000).optional().nullable(),
  boothName: z.string().trim().max(255).optional().nullable(),
  boothNameMarathi: z.string().trim().max(255).optional().nullable(),
  pollingAddress: z.string().trim().max(1000).optional().nullable(),
  ward: z.string().trim().max(50).optional().nullable(),
  prabhaag: z.string().trim().max(50).optional().nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
});
export type ExcelVoterRowDto = z.infer<typeof ExcelVoterRowDtoSchema>;

export const MAX_ELECTORAL_IMPORT_CHUNK_ROWS = 1000;

export const IngestImportChunkDtoSchema = z.object({
  rows: z.array(ExcelVoterRowDtoSchema).min(1).max(MAX_ELECTORAL_IMPORT_CHUNK_ROWS),
});
export type IngestImportChunkDto = z.infer<typeof IngestImportChunkDtoSchema>;

export const QueryImportBatchesDtoSchema = z.object({
  electoralRollId: z.string().trim().min(1).max(64).optional(),
  status: z.nativeEnum(VoterImportBatchStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type QueryImportBatchesDto = z.infer<typeof QueryImportBatchesDtoSchema>;

export const QueryImportErrorsDtoSchema = z.object({
  severity: z.nativeEnum(ImportErrorSeverity).optional(),
  resolution: z.nativeEnum(ImportErrorResolution).optional(),
  errorCode: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type QueryImportErrorsDto = z.infer<typeof QueryImportErrorsDtoSchema>;

export const ResolveImportErrorDtoSchema = z.object({
  resolution: z.nativeEnum(ImportErrorResolution),
});
export type ResolveImportErrorDto = z.infer<typeof ResolveImportErrorDtoSchema>;
