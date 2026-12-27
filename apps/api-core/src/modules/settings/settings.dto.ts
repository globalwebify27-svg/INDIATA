import { binaryFreeBodySchema } from "@rajtantra/common-types";
import { z } from "zod";

export const SavePortalSettingsSchema = z.object({
  settings: z.record(z.unknown()).refine(value => binaryFreeBodySchema.safeParse(value).success, "Upload images before saving settings."),
});

export type SavePortalSettingsDto = z.infer<typeof SavePortalSettingsSchema>;

export const BuildKaryakartaApkSchema = z.object({
  appName: z
    .string()
    .min(2, "Application name must be at least 2 characters")
    .max(80)
    .regex(/^[a-zA-Z0-9\s\-_.]+$/, "Name should be in English"),
  theme: z.string().min(2).max(40),
  accountType: z.enum(["SALE", "DEMO"]),
  electionProject: z.string().min(2).max(120),
  pdfExcelImport: z.boolean().default(true),
  allowImage: z.boolean().default(true),
});

export type BuildKaryakartaApkDto = z.infer<typeof BuildKaryakartaApkSchema>;
