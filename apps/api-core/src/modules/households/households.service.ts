import { ForbiddenException } from "@nestjs/common";
import { resolveKaryakartaVoterScope, scopedVoterRelation } from "../../common/utils/karyakarta-scope.util";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";
import {
  ApplyFamilySentimentDto,
  groupHouseholds,
  householdIdentity,
  normalizeHouseholdText,
  AuthenticatedUser,
  AutoGroupHouseholdsDto,
  CreateInfluencerDto,
  LogInfluencerOutreachDto,
  QueryHouseholdsDto,
  QueryInfluencersDto,
  SetHouseholdHeadDto,
  UpdateInfluencerDto,
  VoterClassification,
} from "@rajtantra/common-types";
import { KutumbPramukhSource, Prisma } from "@prisma/client";

import { assignManualHead, householdFields, householdScope, isValidHousehold, requireHousehold } from "./household-members";

interface HouseholdChange {
  id: string;
  updatedAt: Date;
  familyId: string | null;
  count: number;
  isHead: boolean;
  source: KutumbPramukhSource | null;
  locked: boolean;
  important: boolean;
}

@Injectable()
export class HouseholdsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  private scoreDecisionMaker(voter: {
    age?: number | null;
    relation?: string | null;
    phone?: string | null;
    isKeyInfluencer?: boolean;
    gender?: string | null;
  }): number {
    let score = 0;
    const age = voter.age ?? 35;
    if (age >= 40 && age <= 70) score += 40;
    else if (age >= 30 && age < 40) score += 25;
    else if (age > 70) score += 20;
    else score += 5;

    const rel = (voter.relation || "").toLowerCase();
    if (rel === "f" || rel === "father" || rel === "h" || rel === "husband") {
      score += 20;
    }
    if (voter.phone && voter.phone.trim()) score += 15;
    if (voter.isKeyInfluencer) score += 25;
    return score;
  }

  private pickAutoKutumbPramukh<
    T extends {
      id: string;
      name: string;
      relativeName?: string | null;
      age?: number | null;
      relation?: string | null;
      phone?: string | null;
      isKeyInfluencer?: boolean;
      gender?: string | null;
      familyHead?: boolean;
      kutumbPramukhLocked?: boolean;
      kutumbPramukhSource?: KutumbPramukhSource | null;
    },
  >(members: T[]): { headVoter: T; isManuallyLocked: boolean; matchedViaRelativeName: boolean } {
    const lockedHead = members.find((m) => m.kutumbPramukhLocked && m.familyHead);
    if (lockedHead) {
      return { headVoter: lockedHead, isManuallyLocked: true, matchedViaRelativeName: false };
    }
    // Count exact full-name or given-name references, never substrings or self-references.
    const relativeCounts = new Map<string, number>();
    for (const member of members) {
      const relative = normalizeHouseholdText(member.relativeName);
      if (relative) relativeCounts.set(relative, (relativeCounts.get(relative) ?? 0) + 1);
    }
    let mostReferences = 0;
    let referenced: T | undefined;
    for (const member of members) {
      const name = normalizeHouseholdText(member.name);
      const tokens = new Set([name, ...name.split(" ")]);
      const ownRelative = normalizeHouseholdText(member.relativeName);
      let count = 0;
      for (const token of tokens) {
        count += (relativeCounts.get(token) ?? 0) - (token === ownRelative && token ? 1 : 0);
      }
      if (count > mostReferences) {
        mostReferences = count;
        referenced = member;
      }
    }
    if (referenced) {
      return { headVoter: referenced, isManuallyLocked: false, matchedViaRelativeName: true };
    }

    // Deterministic fallback: decision-maker score -> age desc -> id asc
    const fallbackHead =
      members.find((m) => m.familyHead && m.kutumbPramukhSource === "MANUAL") ||
      [...members].sort((a, b) => {
        const scoreDiff = this.scoreDecisionMaker(b) - this.scoreDecisionMaker(a);
        if (scoreDiff !== 0) return scoreDiff;
        const ageDiff = (b.age ?? 0) - (a.age ?? 0);
        if (ageDiff !== 0) return ageDiff;
        return a.id.localeCompare(b.id);
      })[0] ||
      members[0]!;

    return {
      headVoter: fallbackHead,
      isManuallyLocked: false,
      matchedViaRelativeName: false,
    };
  }

  // ==========================================================================
  // 1. HOUSEHOLD GRAPH (AUTO-GROUPING & DECISION-MAKER DETECTION)
  // ==========================================================================

  async autoGroupHouseholds(organizationId: string, dto: AutoGroupHouseholdsDto) {
    // Finish whole booths before advancing the cursor. Splitting a booth at a row limit
    // would hide relatives on the next page and change the size of large localities.
    const paged = dto.boothCursor !== undefined && !dto.boothNumber;
    const pageSize = 5;
    const booths = dto.boothNumber
      ? [{ boothNumber: dto.boothNumber }]
      : await this.prisma.voter.groupBy({
          by: ["boothNumber"],
          where: {
            organizationId,
            ...(dto.boothCursor ? { boothNumber: { gt: dto.boothCursor } } : {}),
          },
          orderBy: { boothNumber: "asc" },
          ...(paged ? { take: pageSize + 1 } : {}),
        });
    const page = paged ? booths.slice(0, pageSize) : booths;
    const nextBoothCursor = booths.length > page.length ? page[page.length - 1]!.boothNumber : null;
    let scannedVoters = 0;
    let familiesFormed = 0;
    let votersUpdated = 0;
    let lockedPreserved = 0;
    const preview: Array<{
      familyId: string;
      boothNumber: string;
      houseNo: string;
      surname: string;
      membersCount: number;
      headVoterName: string;
      kutumbPramukhSource: "AUTO" | "MANUAL";
      kutumbPramukhLocked: boolean;
    }> = [];

    for (const { boothNumber } of page) {
      const voters = await this.prisma.voter.findMany({
        where: { organizationId, boothNumber },
        select: {
          ...householdFields,
          age: true, relation: true, phone: true, isKeyInfluencer: true,
          rollEntries: {
            where: { organizationId, isCurrent: true },
            orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
            take: 1,
            select: { sectionNo: true },
          },
        },
        orderBy: { id: "asc" },
      });
      scannedVoters += voters.length;
      const rows = voters.map((row) => ({ ...row, sectionNo: row.rollEntries?.[0]?.sectionNo }));
      const assignments = new Map<string, { familyId: string; count: number; headId: string }>();
      for (const { key, members } of groupHouseholds(rows)) {
        const locked = members.filter((member) => member.familyHead && member.kutumbPramukhLocked);
        const clusters: { token: string; subset: typeof members }[] = [];
        if (locked.length <= 1) {
          clusters.push({ token: key, subset: members });
        } else {
          // Keep compatible co-members only where the old ID identifies one locked head.
          const protectedGroups = new Map<string, typeof members>();
          for (const member of members) {
            if (!member.familyId) continue;
            const subset = protectedGroups.get(member.familyId);
            if (subset) subset.push(member);
            else protectedGroups.set(member.familyId, [member]);
          }
          for (const subset of protectedGroups.values()) {
            const heads = subset.filter((m) => m.familyHead && m.kutumbPramukhLocked);
            if (heads.length === 1 && subset.length >= 2) {
              clusters.push({ token: JSON.stringify([key, heads[0]!.id]), subset });
            }
          }
        }

        for (const { token, subset } of clusters) {
          const first = subset[0]!;
          const identity = householdIdentity(first)!;
          const familyId = "FAM2-" + createHash("sha256")
            .update(JSON.stringify([organizationId, token])).digest("hex").slice(0, 40);
          const { headVoter, isManuallyLocked } = this.pickAutoKutumbPramukh(subset);
          const assignment = { familyId, count: subset.length, headId: headVoter.id };
          for (const member of subset) assignments.set(member.id, assignment);
          familiesFormed++;
          if (isManuallyLocked) lockedPreserved++;
          if (preview.length < 25) {
            preview.push({
              familyId,
              boothNumber: identity.booth,
              houseNo: identity.house ? first.houseNo! : "N/A",
              surname: identity.surname,
              membersCount: subset.length,
              headVoterName: headVoter.name,
              kutumbPramukhSource: isManuallyLocked ? "MANUAL" : "AUTO",
              kutumbPramukhLocked: isManuallyLocked,
            });
          }
        }
      }

      const changes: HouseholdChange[] = [];
      for (const voter of rows) {
        const assignment = assignments.get(voter.id);
        const lockedHead = voter.kutumbPramukhLocked && voter.familyHead;
        if (lockedHead && !assignment) lockedPreserved++;
        const isHead = lockedHead || assignment?.headId === voter.id;
        const source = isHead
          ? lockedHead ? KutumbPramukhSource.MANUAL : KutumbPramukhSource.AUTO
          : null;
        const familyId = assignment?.familyId ?? null;
        const count = assignment?.count ?? 1;
        const important = lockedHead ? voter.isImportant : isHead || (!voter.familyHead && voter.isImportant);
        if (voter.familyId === familyId && voter.familyMembersCount === count &&
          voter.familyHead === isHead && voter.kutumbPramukhSource === source &&
          voter.kutumbPramukhLocked === lockedHead && voter.isImportant === important) continue;

        changes.push({
          id: voter.id, updatedAt: voter.updatedAt, familyId, count,
          isHead, source, locked: lockedHead, important,
        });
      }
      if (!dto.dryRun && changes.length) {
        await this.saveBooth(organizationId, changes);
        votersUpdated += changes.length;
      }
    }
    if (votersUpdated) await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    return { dryRun: dto.dryRun, scannedVoters, familiesFormed, votersUpdated, lockedPreserved, preview, nextBoothCursor };
  }

  private async saveBooth(organizationId: string, changes: HouseholdChange[]) {
    // One atomic transaction per booth. A parameterized derived table keeps writes
    // proportional to chunks of voters rather than the number of individual families.
    await this.prisma.$transaction(async (tx) => {
      for (let start = 0; start < changes.length; start += 250) {
        const rows = changes.slice(start, start + 250);
        const values = rows.map((row) => Prisma.sql`SELECT
          ${row.id} AS voterId, ${row.updatedAt} AS versionAt, ${row.familyId} AS familyId,
          ${row.count} AS memberCount, ${row.isHead} AS isHead, ${row.source} AS headSource,
          ${row.locked} AS lockedHead, ${row.important} AS important`);
        const affected = await tx.$executeRaw(Prisma.sql`
          UPDATE voters AS v
          JOIN (${Prisma.join(values, " UNION ALL ")}) AS g ON v.id = g.voterId
          SET v.familyId = g.familyId, v.familyMembersCount = g.memberCount,
              v.familyHead = g.isHead, v.kutumbPramukhSource = g.headSource,
              v.kutumbPramukhLocked = g.lockedHead, v.isImportant = g.important,
              v.updatedAt = CURRENT_TIMESTAMP(3)
          WHERE v.organizationId = ${organizationId} AND v.updatedAt = g.versionAt
        `);
        if (affected !== rows.length) {
          throw new ConflictException("Voter records changed during grouping. Retry this booth.");
        }
      }
    }, { timeout: 20_000 });
  }

  async listHouseholds(user: AuthenticatedUser, organizationId: string, query: QueryHouseholdsDto) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, query.boothNumber);
    const where: Prisma.VoterWhereInput = {
      organizationId,
      familyId: { not: null },
      familyMembersCount: { gte: Math.max(2, query.minMembers) },
      NOT: { familyId: "" },
      AND: [scope, ...(query.boothNumber ? [{ boothNumber: query.boothNumber }] : [])],
      ...(query.ward ? { ward: query.ward } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { address: { contains: query.q } },
              { houseNo: { contains: query.q } },
              { familyId: { contains: query.q } },
              { lastName: { contains: query.q } },
            ],
          }
        : {}),
    };

    // Page family IDs first so search and page boundaries never cut a card in half.
    const ids = await this.prisma.voter.groupBy({
      by: ["familyId"],
      where,
      orderBy: { familyId: "asc" },
    });
    const start = (query.page - 1) * query.limit;
    const pageIds = ids.slice(start, start + query.limit).map((row) => row.familyId!);
    const voters = await this.prisma.voter.findMany({
      where: { organizationId, ...scope, familyId: { in: pageIds } },
      select: {
        ...householdFields,
        marathiName: true,
        epicId: true,
        age: true,
        gender: true,
        phone: true,
        ward: true,
        classification: true,
        isKeyInfluencer: true,
      },
      orderBy: [{ boothNumber: "asc" }, { houseNo: "asc" }, { serialNumber: "asc" }],
    });

    const familyMap = new Map<
      string,
      {
        familyId: string;
        boothNumber: string | null;
        ward: string | null;
        houseNo: string | null;
        address: string | null;
        membersCount: number;
        supportersCount: number;
        opponentsCount: number;
        doubtfulCount: number;
        strongSupportersCount: number;
        leaningSupportersCount: number;
        neutralCount: number;
        leaningOppositionCount: number;
        strongOppositionCount: number;
        headVoter: (typeof voters)[number] | null;
        members: typeof voters;
      }
    >();

    for (const v of voters) {
      const fId = v.familyId!;
      let card = familyMap.get(fId);
      if (!card) {
        card = {
          familyId: fId,
          boothNumber: v.boothNumber,
          ward: v.ward,
          houseNo: v.houseNo,
          address: v.address,
          membersCount: 0,
          supportersCount: 0,
          opponentsCount: 0,
          doubtfulCount: 0,
          strongSupportersCount: 0,
          leaningSupportersCount: 0,
          neutralCount: 0,
          leaningOppositionCount: 0,
          strongOppositionCount: 0,
          headVoter: null,
          members: [],
        };
        familyMap.set(fId, card);
      }
      card.members.push(v);
      card.membersCount += 1;
      if (v.classification === VoterClassification.STRONG_SUPPORTER) {
        card.strongSupportersCount += 1;
        card.supportersCount += 1;
      } else if (v.classification === VoterClassification.LEANING_SUPPORTER) {
        card.leaningSupportersCount += 1;
        card.supportersCount += 1;
      } else if (v.classification === VoterClassification.NEUTRAL) {
        card.neutralCount += 1;
        card.doubtfulCount += 1;
      } else if (v.classification === VoterClassification.LEANING_OPPOSITION) {
        card.leaningOppositionCount += 1;
        card.opponentsCount += 1;
      } else if (v.classification === VoterClassification.STRONG_OPPOSITION) {
        card.strongOppositionCount += 1;
        card.opponentsCount += 1;
      }
      if (v.familyHead) card.headVoter = v;
    }

    const households = Array.from(familyMap.values()).filter((card) =>
      card.membersCount >= query.minMembers && isValidHousehold(card.members),
    );
    const totalRecords = ids.length;
    return {
      households,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async getHouseholdDetail(organizationId: string, familyId: string, user?: AuthenticatedUser) {
    const scope = await householdScope(this.prisma, user);
    const members = await this.prisma.voter.findMany({
      where: { organizationId, familyId, ...scope },
      orderBy: [{ familyHead: "desc" }, { age: "desc" }, { serialNumber: "asc" }],
    });

    if (!isValidHousehold(members)) {
      throw new NotFoundException(`Household '${familyId}' not found or needs regrouping.`);
    }

    const firstMember = members[0]!;
    const memberIds = members.map((m) => m.id);
    const linkedInfluencers = await this.prisma.localInfluencer.findMany({
      where: {
        organizationId,
        OR: [
          { voterId: { in: memberIds } },
          ...(!scope.boothNumber && firstMember.boothNumber ? [{ boothNumber: firstMember.boothNumber }] : []),
        ],
      },
      take: 10,
      orderBy: { estimatedReach: "desc" },
    });

    const headVoter = members.find((m) => m.familyHead) ?? null;
    return {
      familyId,
      boothNumber: firstMember.boothNumber,
      ward: firstMember.ward,
      houseNo: firstMember.houseNo,
      address: firstMember.address,
      membersCount: members.length,
      headVoter,
      members,
      linkedInfluencers,
    };
  }

  async setHouseholdHead(
    organizationId: string,
    dto: SetHouseholdHeadDto,
    user?: AuthenticatedUser,
  ) {
    const scope = await householdScope(this.prisma, user);
    const target = await this.prisma.voter.findFirst({
      where: { organizationId, ...scope, familyId: dto.familyId, id: dto.voterId },
      select: { id: true, name: true, familyId: true },
    });
    if (!target) throw new NotFoundException("Voter is outside this household or your assigned scope.");

    await this.prisma.$transaction((tx) =>
      assignManualHead(tx, organizationId, { id: dto.voterId, familyId: dto.familyId }, scope, true, true),
    );

    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    return {
      familyId: dto.familyId,
      headVoterId: target.id,
      headVoterName: target.name,
      kutumbPramukhSource: KutumbPramukhSource.MANUAL,
      kutumbPramukhLocked: true,
    };
  }

  async applyFamilySentiment(
    organizationId: string,
    familyId: string,
    dto: ApplyFamilySentimentDto,
    user?: AuthenticatedUser,
  ) {
    const scope = await householdScope(this.prisma, user);
    const result = await this.prisma.$transaction(async (tx) => {
      const members = await requireHousehold(tx, organizationId, familyId, scope);
      const memberIds = members.map((m) => m.id);
      if (dto.voterId && !memberIds.includes(dto.voterId)) {
        throw new ConflictException("The selected voter has moved to a different household.");
      }
      const updated = await tx.voter.updateMany({
        where: { organizationId, familyId, ...scope, id: { in: memberIds } },
        data: { classification: dto.classification },
      });
      if (updated.count !== members.length) throw new ConflictException("Household membership changed.");
      return { familyId, classification: dto.classification, updatedCount: updated.count, memberIds };
    });
    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    return result;
  }

  // ==========================================================================
  // 2. LOCAL INFLUENCER MAPPING & OUTREACH FREQUENCY TRACKER
  // ==========================================================================

  async getInfluencerStats(organizationId: string, user?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, organizationId, user);
    const [totalInfluencers, uncontactedCount, totalReachAgg, outreachTotal, byCategory] =
      await Promise.all([
        this.prisma.localInfluencer.count({ where: { organizationId, ...access, isActive: true } }),
        this.prisma.localInfluencer.count({
          where: { organizationId, ...access, isActive: true, outreachCount: 0 },
        }),
        this.prisma.localInfluencer.aggregate({
          where: { organizationId, ...access, isActive: true },
          _sum: { estimatedReach: true, outreachCount: true },
        }),
        this.prisma.influencerOutreachLog.count({ where: { organizationId, influencer: { organizationId, ...access } } }),
        this.prisma.localInfluencer.groupBy({
          by: ["category"],
          where: { organizationId, ...access, isActive: true },
          _count: { _all: true },
          _sum: { estimatedReach: true },
        }),
      ]);

    return {
      totalInfluencers,
      uncontactedCount,
      contactedCount: totalInfluencers - uncontactedCount,
      totalEstimatedReach: totalReachAgg._sum.estimatedReach ?? 0,
      totalOutreachTouchpoints: outreachTotal,
      categoryBreakdown: byCategory.map((row) => ({
        category: row.category,
        count: row._count._all,
        estimatedReach: row._sum.estimatedReach ?? 0,
      })),
    };
  }

  async listInfluencers(organizationId: string, query: QueryInfluencersDto, user?: AuthenticatedUser) {
    const where: Prisma.LocalInfluencerWhereInput = {
      ...await scopedVoterRelation(this.prisma, organizationId, user, query.boothNumber),
      organizationId,
      isActive: true,
      ...(query.category ? { category: query.category } : {}),
      ...(query.boothNumber ? { boothNumber: query.boothNumber } : {}),
      ...(query.ward ? { ward: query.ward } : {}),
      ...(query.supportLeaning ? { supportLeaning: query.supportLeaning } : {}),
      ...(query.uncontactedOnly ? { outreachCount: 0 } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { marathiName: { contains: query.q } },
              { organizationName: { contains: query.q } },
              { phone: { contains: query.q } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [influencers, totalRecords] = await Promise.all([
      this.prisma.localInfluencer.findMany({
        where,
        include: {
          voter: { select: { id: true, name: true, epicId: true, familyId: true } },
        },
        orderBy: [{ outreachCount: "asc" }, { estimatedReach: "desc" }],
        skip,
        take: query.limit,
      }),
      this.prisma.localInfluencer.count({ where }),
    ]);

    return {
      influencers,
      meta: {
        page: query.page,
        limit: query.limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / query.limit),
      },
    };
  }

  async createInfluencer(
    organizationId: string,
    userId: string,
    dto: CreateInfluencerDto,
    user?: AuthenticatedUser,
  ) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber);
    if (scope.boothNumber && !dto.voterId) throw new ForbiddenException("An assigned voter is required.");
    if (dto.voterId) {
      const voter = await this.prisma.voter.findFirst({
        where: { id: dto.voterId, organizationId, ...scope },
        select: { id: true },
      });
      if (!voter) {
        throw new BadRequestException("Linked voter does not belong to this workspace.");
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const influencer = await tx.localInfluencer.create({
        data: {
          id: randomUUID(),
          organizationId,
          voterId: dto.voterId ?? null,
          createdById: userId,
          name: dto.name,
          marathiName: dto.marathiName ?? null,
          phone: dto.phone ?? null,
          category: dto.category,
          organizationName: dto.organizationName ?? null,
          ward: dto.ward ?? null,
          boothNumber: dto.boothNumber ?? null,
          estimatedReach: dto.estimatedReach,
          supportLeaning: dto.supportLeaning,
          notes: dto.notes ?? null,
        },
      });

      if (dto.voterId) {
        await tx.voter.update({
          where: { id: dto.voterId, organizationId, ...scope },
          data: { isKeyInfluencer: true },
        });
      }

      return influencer;
    });
  }

  async updateInfluencer(
    organizationId: string,
    id: string,
    dto: UpdateInfluencerDto,
    user?: AuthenticatedUser,
  ) {
    const access = await scopedVoterRelation(this.prisma, organizationId, user, dto.boothNumber ?? undefined);
    const existing = await this.prisma.localInfluencer.findFirst({
      where: { id, organizationId, ...access },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Local influencer '${id}' not found.`);
    }

    return this.prisma.localInfluencer.update({
      where: { id, organizationId, ...access },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.marathiName !== undefined ? { marathiName: dto.marathiName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.organizationName !== undefined ? { organizationName: dto.organizationName } : {}),
        ...(dto.ward !== undefined ? { ward: dto.ward } : {}),
        ...(dto.boothNumber !== undefined ? { boothNumber: dto.boothNumber } : {}),
        ...(dto.estimatedReach !== undefined ? { estimatedReach: dto.estimatedReach } : {}),
        ...(dto.supportLeaning !== undefined ? { supportLeaning: dto.supportLeaning } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async listOutreachLogs(organizationId: string, influencerId: string, user?: AuthenticatedUser) {
    const existing = await this.prisma.localInfluencer.findFirst({
      where: { id: influencerId, organizationId, ...await scopedVoterRelation(this.prisma, organizationId, user) },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Local influencer '${influencerId}' not found.`);
    }

    return this.prisma.influencerOutreachLog.findMany({
      where: { organizationId, influencerId },
      orderBy: { contactedAt: "desc" },
    });
  }

  async logOutreach(
    organizationId: string,
    user: AuthenticatedUser,
    influencerId: string,
    dto: LogInfluencerOutreachDto,
  ) {
    const existing = await this.prisma.localInfluencer.findFirst({
      where: { id: influencerId, organizationId, ...await scopedVoterRelation(this.prisma, organizationId, user) },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Local influencer '${influencerId}' not found.`);
    }

    const now = new Date();
    const [log, influencer] = await this.prisma.$transaction([
      this.prisma.influencerOutreachLog.create({
        data: {
          id: randomUUID(),
          organizationId,
          influencerId,
          contactedById: user.id,
          contactedByName: user.name || user.phone || "Campaign Team",
          channel: dto.channel,
          sentiment: dto.sentiment,
          summary: dto.summary,
          nextFollowUpAt: dto.nextFollowUpAt ? new Date(dto.nextFollowUpAt) : null,
          contactedAt: now,
        },
      }),
      this.prisma.localInfluencer.update({
        where: { id: influencerId },
        data: {
          outreachCount: { increment: 1 },
          lastContactedAt: now,
        },
      }),
    ]);

    return { log, influencer };
  }


}
