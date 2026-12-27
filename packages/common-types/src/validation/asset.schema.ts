import { z } from "zod";

export const assetUrlSchema = z.string().trim().max(255).refine(
  value => value === "" || /^https:\/\/[^\s]+$/i.test(value) || /^\/uploads\/[\w./-]+$/.test(value),
  "Choose an uploaded file or a short HTTPS URL.",
);

export const binaryFreeBodySchema = z.unknown().refine(function hasNoDataUrl(value): boolean {
  if (typeof value === "string") return !/data:[^\s,]*;base64,/i.test(value);
  return !value || typeof value !== "object" || Object.values(value).every(hasNoDataUrl);
}, "Upload binary files before saving.");
