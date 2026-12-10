import { z } from "zod";
import {
  DpdpRequestStatus,
  DpdpRequestType,
  ExpenseApprovalStatus,
  ExpenseCategory,
  ExpensePaymentMode,
} from "../enums/phase4.enum";

export const UpsertExpenseConfigDtoSchema = z.object({
  electionTier: z.string().trim().min(2).max(40).default("ASSEMBLY"),
  statutoryLimitInr: z.coerce.number().min(10000).max(50000000),
  alertThresholdPct: z.coerce.number().int().min(50).max(99).default(80),
  bankAccountLast4: z.string().trim().max(10).optional().nullable(),
  roSubmissionDesk: z.string().trim().max(150).optional().nullable(),
});
export type UpsertExpenseConfigDto = z.infer<typeof UpsertExpenseConfigDtoSchema>;

export const CreateExpenseEntryDtoSchema = z.object({
  category: z.nativeEnum(ExpenseCategory),
  title: z.string().trim().min(2).max(200),
  vendorName: z.string().trim().min(2).max(150),
  amountInr: z.coerce.number().positive().max(25000000),
  expenseDate: z.string().trim().min(8).max(32),
  paymentMode: z
    .nativeEnum(ExpensePaymentMode)
    .default(ExpensePaymentMode.ELECTION_BANK_ACCOUNT),
  invoiceNumber: z.string().trim().max(80).optional().nullable(),
  receiptUrl: z.string().trim().max(500).optional().nullable(),
  mccApproved: z.boolean().default(true),
  boothNumber: z.string().trim().max(50).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type CreateExpenseEntryDto = z.infer<typeof CreateExpenseEntryDtoSchema>;

export const UpdateExpenseEntryStatusDtoSchema = z.object({
  approvalStatus: z.nativeEnum(ExpenseApprovalStatus),
  mccApproved: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});
export type UpdateExpenseEntryStatusDto = z.infer<
  typeof UpdateExpenseEntryStatusDtoSchema
>;

export const UpdateDpdpSettingsDtoSchema = z.object({
  maskPhoneInExports: z.boolean(),
  requireConsentForSurveys: z.boolean(),
  retentionDaysPostPoll: z.coerce.number().int().min(30).max(1825),
  dpoName: z.string().trim().min(2).max(150),
  dpoEmail: z.string().trim().email().max(150),
  dpoPhone: z.string().trim().max(20).optional().nullable(),
  privacyNoticeText: z.string().trim().min(10).max(4000),
  markAuditVerified: z.boolean().optional(),
});
export type UpdateDpdpSettingsDto = z.infer<typeof UpdateDpdpSettingsDtoSchema>;

export const CreateDpdpRequestDtoSchema = z.object({
  requestType: z.nativeEnum(DpdpRequestType),
  citizenName: z.string().trim().min(2).max(150),
  epicId: z.string().trim().max(30).optional().nullable(),
  phoneRaw: z.string().trim().max(20).optional().nullable(),
  purposeLabel: z.string().trim().min(3).max(150),
  resolutionNotes: z.string().trim().max(500).optional().nullable(),
});
export type CreateDpdpRequestDto = z.infer<typeof CreateDpdpRequestDtoSchema>;

export const UpdateDpdpRequestStatusDtoSchema = z.object({
  status: z.nativeEnum(DpdpRequestStatus),
  resolutionNotes: z.string().trim().max(500).optional().nullable(),
});
export type UpdateDpdpRequestStatusDto = z.infer<
  typeof UpdateDpdpRequestStatusDtoSchema
>;
