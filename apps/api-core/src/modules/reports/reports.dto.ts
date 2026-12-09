import { z } from "zod";

export const GenerateReportExportSchema = z.object({
  reportId: z.string().min(2).max(80),
  reportTitle: z.string().min(2).max(160),
  moduleKey: z.enum([
    "WAR_ROOM",
    "LIVE_POLLING",
    "OFFICE_ISSUES",
    "TOTAL_VOTERS",
    "PHONE_BOOK",
    "KARYAKARTAS",
    "BLO_INFO",
    "AUDIT_TRAILS",
    "CAMPAIGNS",
    "VOTER_SLIPS",
  ]),
  format: z.enum(["EXCEL", "PDF", "DOCX", "CSV"]),
  prabhaag: z.string().max(80).default("ALL"),
  booth: z.string().max(80).default("ALL"),
  karyakarta: z.string().max(120).default("ALL"),
  dateRange: z.string().max(80).default("ALL_TIME"),
  rowScope: z.string().max(120).optional(),
});

export type GenerateReportExportDto = z.infer<
  typeof GenerateReportExportSchema
>;
