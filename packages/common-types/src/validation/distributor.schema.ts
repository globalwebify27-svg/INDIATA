import { z } from "zod";
import {
  DistributorTransactionStatus,
  DistributorPayoutStatus,
  CommissionPlanType,
} from "../enums/distributor.enum";

export const RequestPayoutDtoSchema = z.object({
  amount: z.number().min(1000, "Minimum payout request amount is ₹1,000"),
  remarks: z.string().max(255).optional(),
});

export type RequestPayoutDto = z.infer<typeof RequestPayoutDtoSchema>;

export const QueryTransactionsDtoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.nativeEnum(DistributorTransactionStatus).optional(),
  search: z.string().optional(),
});

export type QueryTransactionsDto = z.infer<typeof QueryTransactionsDtoSchema>;

export const QueryPayoutsDtoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.nativeEnum(DistributorPayoutStatus).optional(),
});

export type QueryPayoutsDto = z.infer<typeof QueryPayoutsDtoSchema>;

export const QueryCandidatesDtoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.string().optional(),
  search: z.string().optional(),
});

export type QueryCandidatesDto = z.infer<typeof QueryCandidatesDtoSchema>;

const BRANDING_URL_OR_DATA_IMAGE = z
  .string()
  .trim()
  .max(7_000_000)
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("/uploads/branding/") ||
      /^https?:\/\/.+/i.test(v) ||
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
    "Must be a valid uploaded branding image, http(s) URL, or base64 PNG/JPG/WEBP image",
  );

const OPTIONAL_HTTP_URL = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => v === "" || /^https?:\/\/.+/i.test(v),
    "Must be a valid URL starting with http:// or https://",
  );

export const WhiteLabelAppSetupSchema = z.object({
  appTitle: z.string().trim().min(2, "Application title must be at least 2 characters").max(80).optional(),
  facebookUrl: OPTIONAL_HTTP_URL.optional(),
  instagramUrl: OPTIONAL_HTTP_URL.optional(),
  supportNumber: z.string().trim().max(30).optional(),
  splashScreenUrl: BRANDING_URL_OR_DATA_IMAGE.optional(),
  appIconUrl: BRANDING_URL_OR_DATA_IMAGE.optional(),
  whatsappSplashUrl: BRANDING_URL_OR_DATA_IMAGE.optional(),
  printerSplashBwUrl: BRANDING_URL_OR_DATA_IMAGE.optional(),
  pdfExcelImport: z.boolean().optional().default(false),
  allowImage: z.boolean().optional().default(false),
  buildApk: z.boolean().optional().default(false),
});

export type WhiteLabelAppSetupDto = z.infer<typeof WhiteLabelAppSetupSchema>;

export const KARYAKARTA_ACCESS_MODULES = [
  {
    code: "AI_MODE",
    label: "AI Mode",
    description: "Select Karyakarta access to use AI Field Assistant & Voice Autofill",
  },
  {
    code: "HARKAT_OBJECTIONS",
    label: "Harkat",
    description: "Submit and review voter roll claims & objections (Form 7 / Form 8)",
  },
  {
    code: "LIVE_POLLING",
    label: "Live Polling",
    description: "Monitor live turnout, hourly logs, and polling booth queues",
  },
  {
    code: "LIVE_FIELD_MAP",
    label: "Live Field Map",
    description: "View interactive booth GIS heatmaps and micro-issue briefings",
  },
  {
    code: "OFFICE_ISSUES",
    label: "Office & Issues",
    description: "Manage citizen grievances, office helpdesk tickets, and follow-ups",
  },
  {
    code: "CAMPAIGN_BROADCAST",
    label: "Campaign Control",
    description: "Access WhatsApp, SMS, and outbound campaign broadcast tools",
  },
  {
    code: "SLIP_ANALYTICS",
    label: "Slip Distribution Analytics",
    description: "View voter slip distribution telemetry and booth coverage analytics",
  },
  {
    code: "PREVIOUS_ELECTION",
    label: "Previous Election & Strategy",
    description: "Access historical election archives and strategic booth comparisons",
  },
  {
    code: "KNOWLEDGE_CENTER",
    label: "Knowledge Center & Forms",
    description: "Access ECI forms, nomination checklists, and MCC rulebooks",
  },
  {
    code: "EXPENSE_MANAGEMENT",
    label: "ECI Expense & DPDP",
    description: "Record campaign expenses and manage DPDP compliance requests",
  },
] as const;

export type KaryakartaAccessModuleCode = (typeof KARYAKARTA_ACCESS_MODULES)[number]["code"];

export const CandidateFeatureEntitlementsSchema = z.object({
  aiMode: z
    .object({
      enabled: z.boolean().default(true),
      strategicAi: z.boolean().default(true),
      headerAiMode: z.boolean().default(true),
      voiceAutofill: z.boolean().default(true),
      familyMapping: z.boolean().default(true),
    })
    .default({
      enabled: true,
      strategicAi: true,
      headerAiMode: true,
      voiceAutofill: true,
      familyMapping: true,
    }),
  previousElectionStrategy: z.boolean().default(true),
  liveFieldMap: z.boolean().default(true),
  officeIssues: z.boolean().default(true),
  reportsExport: z
    .object({
      pdfExport: z.boolean().default(true),
      excelExport: z.boolean().default(true),
    })
    .default({
      pdfExport: true,
      excelExport: true,
    }),
});

export type CandidateFeatureEntitlements = z.infer<typeof CandidateFeatureEntitlementsSchema>;

export const DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS: CandidateFeatureEntitlements = {
  aiMode: {
    enabled: true,
    strategicAi: true,
    headerAiMode: true,
    voiceAutofill: true,
    familyMapping: true,
  },
  previousElectionStrategy: true,
  liveFieldMap: true,
  officeIssues: true,
  reportsExport: {
    pdfExport: true,
    excelExport: true,
  },
};

export const KaryakartaModuleAccessMapSchema = z.record(
  z.string(),
  z.array(z.string()),
);

export const UpdateCandidatePermissionsDtoSchema = z.object({
  featureEntitlements: CandidateFeatureEntitlementsSchema,
  karyakartaModuleAccess: KaryakartaModuleAccessMapSchema.optional(),
  defaultKaryakartaPermissions: z.array(z.string()).optional(),
});

export type UpdateCandidatePermissionsDto = z.infer<typeof UpdateCandidatePermissionsDtoSchema>;

export const OnboardCandidateDtoSchema = z.object({
  candidateName: z.string().min(3, "Candidate name must be at least 3 characters"),
  mobile: z.string().regex(/^\+?[1-9]\d{9,14}$/, "Valid mobile number required"),
  email: z.string().email("Valid email required").optional(),
  password: z.string().min(8).max(72).optional(),
  partyName: z.string().min(2, "Party name required"),
  electionType: z.string().min(2, "Election type required"),
  constituencyName: z.string().min(2, "Constituency name required"),
  district: z.string().min(2, "District required"),
  planType: z.nativeEnum(CommissionPlanType).default(CommissionPlanType.ELECTION_MODULE),
  grossAmount: z.number().min(0).default(150000),
  whiteLabel: WhiteLabelAppSetupSchema.optional(),
  featureEntitlements: CandidateFeatureEntitlementsSchema.optional(),
  defaultKaryakartaPermissions: z.array(z.string()).optional(),
});

export type OnboardCandidateDto = z.infer<typeof OnboardCandidateDtoSchema>;

export const UpdateBankDetailsDtoSchema = z.object({
  bankAccountName: z.string().min(3, "Bank account holder name required"),
  bankAccountNumber: z.string().min(6, "Valid bank account number required"),
  bankIfsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Valid IFSC code required (e.g. HDFC0000123)"),
  bankName: z.string().min(3, "Bank and branch name required"),
});

export type UpdateBankDetailsDto = z.infer<typeof UpdateBankDetailsDtoSchema>;

export const RecordTransactionDtoSchema = z.object({
  organizationId: z.string().optional(),
  planType: z.nativeEnum(CommissionPlanType),
  grossAmount: z.number().min(0, "Gross amount must be positive"),
  commissionRatePct: z.number().min(0).max(100).optional().default(20),
  paymentMethod: z.string().optional().default("Bank Transfer (NEFT)"),
  utrNumber: z.string().optional(),
});

export type RecordTransactionDto = z.infer<typeof RecordTransactionDtoSchema>;

export const QueryEnquiriesDtoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.string().optional(),
  search: z.string().optional(),
});

export type QueryEnquiriesDto = z.infer<typeof QueryEnquiriesDtoSchema>;

export const CreateEnquiryDtoSchema = z.object({
  candidateName: z.string().min(3, "Candidate name must be at least 3 characters"),
  mobile: z.string().regex(/^\+?[1-9]\d{9,14}$/, "Valid mobile number required"),
  email: z.string().email().optional(),
  constituency: z.string().min(2, "Constituency name required"),
  serviceType: z.string().default("Software Subscription"),
  requestedPackage: z.string().min(2, "Requested package required"),
  amount: z.number().min(0).default(50000),
  notes: z.string().optional(),
});

export type CreateEnquiryDto = z.infer<typeof CreateEnquiryDtoSchema>;
