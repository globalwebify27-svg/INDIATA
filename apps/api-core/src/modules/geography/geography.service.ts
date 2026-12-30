import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { GeoPath, GeoQuery, electionConfigSchema, geoNodeSchema } from "@rajtantra/common-types";
import { GeoLocationNode, Prisma } from "@prisma/client";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";

type Db = Pick<Prisma.TransactionClient, "geoLocationNode" | "electionTypeConfig">;
type NodeInput = z.infer<typeof geoNodeSchema>;
type ElectionInput = z.infer<typeof electionConfigSchema>;

export async function activePath(db: Db, id: string) {
  const path: GeoLocationNode[] = [];
  const seen = new Set<string>();
  let current: string | null = id;
  while (current !== null) {
    if (seen.has(current) || path.length >= 16) throw new BadRequestException("Invalid geography cycle or depth");
    seen.add(current);
    const row: GeoLocationNode | null = await db.geoLocationNode.findUnique({ where: { id: current } });
    if (!row?.isActive) throw new BadRequestException("Unknown or inactive geography node");
    path.unshift(row);
    current = row.parentId;
  }
  if (path[0]?.levelType !== "STATE") throw new BadRequestException("Path must start at a state or UT");
  return path;
}

async function checkLevels(db: Db, electionType: string, path: Pick<GeoLocationNode,"levelType"|"electionTypeCodesJson">[]) {
  const config = await db.electionTypeConfig.findUnique({ where: { code: electionType } });
  const levels = config?.levelSchemaJson;
  if (!config?.isActive || !Array.isArray(levels) || path.some((node, i) =>
    levels[i] !== node.levelType || !Array.isArray(node.electionTypeCodesJson) || !node.electionTypeCodesJson.includes(electionType)
  )) throw new BadRequestException("Invalid election type or hierarchy");
}

export async function validatePath(db: Db, input: GeoPath) {
  const ids = input.nodeIds;
  const leaf = input.geoNodeId ?? ids?.at(-1);
  if (!leaf) throw new BadRequestException("A location is required");
  const path = await activePath(db, leaf);
  if (ids && (ids.length !== path.length || path.some((node, i) => node.id !== ids[i]))) {
    throw new BadRequestException("Geography parent mismatch");
  }
  await checkLevels(db, input.electionType, path);
  return path;
}

// Always read the authoritative chain before a tenant write, even on a cache hit.
export async function resolveGeography(db: Db, input: {
  geoNodeId?: unknown; electionType?: string; state?: string; district?: string; constituencyName?: string;
}) {
  if (input.geoNodeId === undefined) return;
  if (typeof input.electionType !== "string") throw new BadRequestException("An election type is required");
  if (typeof input.geoNodeId !== "string" || !input.geoNodeId.trim() || input.geoNodeId.length > 36) {
    throw new BadRequestException("Invalid geography reference");
  }
  const path = await validatePath(db, { geoNodeId: input.geoNodeId, electionType: input.electionType });
  const [state, district] = path;
  const locus = path.slice(2).filter(n => n.levelType !== "BOOTH").at(-1);
  const matches = (label: string | undefined, node: GeoLocationNode | undefined) =>
    !label || (typeof label === "string" && node?.name.toLowerCase() === label.trim().toLowerCase());
  if (!state || !district || !locus || !matches(input.state, state) || !matches(input.district, district) ||
      !matches(input.constituencyName, locus)) throw new BadRequestException("Location does not match the selected path");
  return { geoNodeId: input.geoNodeId, state: state.name, district: district.name, constituencyName: locus.name };
}

@Injectable()
export class GeographyService {
  constructor(private readonly db: PrismaService, private readonly redis: RedisService) {}

  private async cached<T>(key: string, load: () => Promise<T>) {
    const cacheKey = "geography:" + key;
    const hit = await this.redis.getJson<T>(cacheKey);
    if (hit != null) return hit;
    const result = await load();
    await this.redis.setJson(cacheKey, result, 300);
    return result;
  }

  elections() {
    return this.cached("election-types", () => this.db.electionTypeConfig.findMany({
      where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    }));
  }

  nodes(query: GeoQuery) {
    const { parentId, levelType, electionType, q, page, limit } = query;
    return this.cached("nodes:" + JSON.stringify(query), async () => {
      if (electionType && !(await this.elections()).some(e => e.code === electionType)) {
        throw new BadRequestException("Unknown or inactive election type");
      }
      if (parentId) {
        const path = await activePath(this.db, parentId);
        if (electionType) await checkLevels(this.db, electionType, path);
      }
      const where: Prisma.GeoLocationNodeWhereInput = {
        isActive: true, parentId, levelType,
        ...(electionType && { electionTypeCodesJson: { array_contains: [electionType] } }),
        ...(q && { OR: [{ name: { contains: q } }, { nameLocal: { contains: q } }, { code: { contains: q } }] }),
      };
      const [items, total] = await Promise.all([
        this.db.geoLocationNode.findMany({
          where, orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
          skip: (page - 1) * limit, take: limit,
        }),
        this.db.geoLocationNode.count({ where }),
      ]);
      return { items, total, page, limit };
    });
  }

  path(id: string) {
    return this.cached("path:" + id, () => activePath(this.db, id));
  }

  validate(input: GeoPath) {
    return this.cached("validate:" + JSON.stringify(input), async () => ({
      valid: true, path: await validatePath(this.db, input),
    }));
  }

  async saveElection(data: ElectionInput, id?: string) {
    const result = id
      ? await this.db.electionTypeConfig.update({ where: { id }, data })
      : await this.db.electionTypeConfig.create({ data });
    await this.redis.invalidatePrefix("geography:");
    return result;
  }

  async saveNode(input: Partial<NodeInput>, id?: string) {
    const result = await this.db.$transaction(async tx => {
      const current = id ? await tx.geoLocationNode.findUnique({ where: { id } }) : undefined;
      if (id && !current) throw new NotFoundException();
      const parsed = geoNodeSchema.safeParse({ ...current, ...input });
      if (!parsed.success) throw new BadRequestException(parsed.error.issues);
      const data = parsed.data;
      const ancestors = data.parentId ? await activePath(tx, data.parentId) : [];
      if (id && ancestors.some(n => n.id === id)) throw new BadRequestException("Cannot create a geography cycle");
      for (const code of data.electionTypeCodesJson) await checkLevels(tx, code, [...ancestors, data]);
      return id ? tx.geoLocationNode.update({ where: { id }, data }) : tx.geoLocationNode.create({ data });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.redis.invalidatePrefix("geography:");
    return result;
  }

  async patchElection(id: string, changes: Partial<ElectionInput>) {
    const current = await this.db.electionTypeConfig.findUnique({ where: { id } });
    if (!current) throw new NotFoundException();
    const parsed = electionConfigSchema.safeParse({ ...current, ...changes });
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    return this.saveElection(parsed.data, id);
  }
}
