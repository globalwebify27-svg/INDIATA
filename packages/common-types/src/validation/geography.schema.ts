import { z } from "zod";

export const geoId = z.string().trim().min(1).max(36);
const code = z.string().trim().max(40).regex(/^[A-Z][A-Z0-9_]*$/);
const named = z.object({
  name: z.string().trim().min(1).max(120),
  nameLocal: z.string().trim().max(150).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(2147483647).optional(),
});
export const electionConfigSchema = named.extend({
  code,
  levelSchemaJson: z.array(code).min(2).max(16).refine(
    levels => levels[0] === "STATE" && new Set(levels).size === levels.length,
    "Levels must start with STATE and be unique",
  ),
});
export const geoNodeSchema = named.extend({
  name: z.string().trim().min(1).max(150),
  parentId: geoId.nullable().optional(),
  levelType: code,
  code: z.string().trim().min(1).max(64),
  defaultLanguage: z.string().trim().max(16).nullable().optional(),
  electionTypeCodesJson: z.array(code).min(1).max(64),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});
export const geoQuerySchema = z.object({
  parentId: geoId.optional(),
  levelType: code.optional(),
  electionType: code.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export const geoPathSchema = z.object({
  electionType: code,
  geoNodeId: geoId.optional(),
  nodeIds: z.array(geoId).min(1).max(16).optional(),
}).strict().refine(v => v.geoNodeId || v.nodeIds, "Provide geoNodeId or nodeIds");
export type GeoQuery = z.infer<typeof geoQuerySchema>;
export type GeoPath = z.infer<typeof geoPathSchema>;
