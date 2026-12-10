import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  AutoGroupHouseholdsDto,
  CreateInfluencerDto,
  LogInfluencerOutreachDto,
  QueryHouseholdsDto,
  QueryInfluencersDto,
  SetHouseholdHeadDto,
  UpdateInfluencerDto,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";
import { Prisma } from "@prisma/client";

@Injectable()
export class HouseholdsService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeHouseToken(houseNo?: string | null): string {
    return (houseNo || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  private extractSurname(voter: {
    lastName?: string | null;
    name: string;
  }): string {
    if (voter.lastName && voter.lastName.trim()) {
      return voter.lastName.trim().toUpperCase();
    }
    const parts = voter.name.trim().split(/\s+/).filter(Boolean);
    const lastPart = parts.length > 1 ? parts[parts.length - 1] : parts[0];
    return (lastPart || "FAMILY").toUpperCase();
  }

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

  // ==========================================================================
  // 1. HOUSEHOLD GRAPH (AUTO-GROUPING & DECISION-MAKER DETECTION)
  // ==========================================================================

  async autoGroupHouseholds(organizationId: string, dto: AutoGroupHouseholdsDto) {
    const where: Prisma.VoterWhereInput = {
      organizationId,
      houseNo: { not: null },
      NOT: { houseNo: "" },
      ...(dto.boothNumber ? { boothNumber: dto.boothNumber } : {}),
    };

    const voters = await this.prisma.voter.findMany({
      where,
      select: {
        id: true,
        name: true,
        lastName: true,
        houseNo: true,
        boothNumber: true,
        age: true,
        gender: true,
        relation: true,
        phone: true,
        isKeyInfluencer: true,
        familyId: true,
        familyHead: true,
      },
      take: 10000, // Bounded batch per invocation for 22L-30L safety
    });

    const groups = new Map<string, typeof voters>();
    for (const v of voters) {
      const houseToken = this.normalizeHouseToken(v.houseNo);
      if (!houseToken) continue;
      const surname = this.extractSurname(v);
      const booth = (v.boothNumber || "0").trim();
      const key = `${booth}__${houseToken}__${surname}`;
      const list = groups.get(key) || [];
      list.push(v);
      groups.set(key, list);
    }

    let familiesFormed = 0;
    let votersUpdated = 0;
    const previewFamilies: Array<{
      familyId: string;
      boothNumber: string;
      houseNo: string;
      surname: string;
      membersCount: number;
      headVoterName: string;
    }> = [];

    for (const [key, members] of groups.entries()) {
      const firstMember = members[0];
      if (!firstMember) continue;
      const [booth = "0", houseToken = "H", surname = "FAMILY"] = key.split("__");
      const familyId = `FAM-${booth}-${houseToken.slice(0, 12)}-${surname.slice(0, 10)}`;

      // Pick highest-scoring potential Head of Household (preserving manual head if already set)
      const headVoter =
        members.find((m) => m.familyHead) ||
        [...members].sort(
          (a, b) => this.scoreDecisionMaker(b) - this.scoreDecisionMaker(a),
        )[0] ||
        firstMember;

      familiesFormed += 1;
      if (previewFamilies.length < 25) {
        previewFamilies.push({
          familyId,
          boothNumber: booth,
          houseNo: firstMember.houseNo || houseToken,
          surname,
          membersCount: members.length,
          headVoterName: headVoter.name,
        });
      }

      if (!dto.dryRun) {
        const memberIds = members.map((m) => m.id);
        await this.prisma.$transaction([
          this.prisma.voter.updateMany({
            where: { organizationId, id: { in: memberIds } },
            data: {
              familyId,
              familyMembersCount: members.length,
              familyHead: false,
            },
          }),
          this.prisma.voter.update({
            where: { id: headVoter.id },
            data: { familyHead: true },
          }),
        ]);
        votersUpdated += members.length;
      }
    }

    return {
      dryRun: dto.dryRun,
      scannedVoters: voters.length,
      familiesFormed,
      votersUpdated,
      preview: previewFamilies,
    };
  }

  async listHouseholds(user: AuthenticatedUser, organizationId: string, query: QueryHouseholdsDto) {
    const boothFilter = await this.resolveKaryakartaBoothFilter(user, query.boothNumber);

    const where: Prisma.VoterWhereInput = {
      organizationId,
      familyId: { not: null },
      NOT: { familyId: "" },
      ...(boothFilter ? { boothNumber: boothFilter } : {}),
      ...(query.ward ? { ward: query.ward } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q } },
              { houseNo: { contains: query.q } },
              { familyId: { contains: query.q } },
              { lastName: { contains: query.q } },
            ],
          }
        : {}),
    };

    const voters = await this.prisma.voter.findMany({
      where,
      select: {
        id: true,
        name: true,
        marathiName: true,
        epicId: true,
        age: true,
        gender: true,
        phone: true,
        houseNo: true,
        address: true,
        ward: true,
        boothNumber: true,
        serialNumber: true,
        classification: true,
        isKeyInfluencer: true,
        familyId: true,
        familyHead: true,
        familyMembersCount: true,
      },
      orderBy: [{ boothNumber: "asc" }, { houseNo: "asc" }, { serialNumber: "asc" }],
      take: 2500,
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
          headVoter: null,
          members: [],
        };
        familyMap.set(fId, card);
      }
      card.members.push(v);
      card.membersCount += 1;
      if (v.classification === VoterClassification.SUPPORTER) card.supportersCount += 1;
      else if (v.classification === VoterClassification.OPPONENT) card.opponentsCount += 1;
      else if (v.classification === VoterClassification.DOUBTFUL) card.doubtfulCount += 1;
      if (v.familyHead || !card.headVoter) {
        if (v.familyHead || this.scoreDecisionMaker(v) > this.scoreDecisionMaker(card.headVoter || {})) {
          card.headVoter = v;
        }
      }
    }

    const allCards = Array.from(familyMap.values()).filter(
      (c) => c.membersCount >= query.minMembers,
    );
    const totalRecords = allCards.length;
    const start = (query.page - 1) * query.limit;
    const households = allCards.slice(start, start + query.limit);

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

  async getHouseholdDetail(organizationId: string, familyId: string) {
    const members = await this.prisma.voter.findMany({
      where: { organizationId, familyId },
      orderBy: [{ familyHead: "desc" }, { age: "desc" }, { serialNumber: "asc" }],
    });

    if (members.length === 0) {
      throw new NotFoundException(`Household '${familyId}' not found.`);
    }

    const firstMember = members[0]!;
    const memberIds = members.map((m) => m.id);
    const linkedInfluencers = await this.prisma.localInfluencer.findMany({
      where: {
        organizationId,
        OR: [
          { voterId: { in: memberIds } },
          ...(firstMember.boothNumber ? [{ boothNumber: firstMember.boothNumber }] : []),
        ],
      },
      take: 10,
      orderBy: { estimatedReach: "desc" },
    });

    const headVoter = members.find((m) => m.familyHead) || firstMember;
    return {
      familyId,
      boothNumber: headVoter.boothNumber,
      ward: headVoter.ward,
      houseNo: headVoter.houseNo,
      address: headVoter.address,
      membersCount: members.length,
      headVoter,
      members,
      linkedInfluencers,
    };
  }

  async setHouseholdHead(organizationId: string, dto: SetHouseholdHeadDto) {
    const target = await this.prisma.voter.findFirst({
      where: { id: dto.voterId, organizationId, familyId: dto.familyId },
      select: { id: true, name: true },
    });

    if (!target) {
      throw new NotFoundException(
        `Voter '${dto.voterId}' is not a member of household '${dto.familyId}'.`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.voter.updateMany({
        where: { organizationId, familyId: dto.familyId },
        data: { familyHead: false },
      }),
      this.prisma.voter.update({
        where: { id: dto.voterId },
        data: { familyHead: true },
      }),
    ]);

    return {
      familyId: dto.familyId,
      headVoterId: target.id,
      headVoterName: target.name,
    };
  }

  // ==========================================================================
  // 2. LOCAL INFLUENCER MAPPING & OUTREACH FREQUENCY TRACKER
  // ==========================================================================

  async getInfluencerStats(organizationId: string) {
    const [totalInfluencers, uncontactedCount, totalReachAgg, outreachTotal, byCategory] =
      await Promise.all([
        this.prisma.localInfluencer.count({ where: { organizationId, isActive: true } }),
        this.prisma.localInfluencer.count({
          where: { organizationId, isActive: true, outreachCount: 0 },
        }),
        this.prisma.localInfluencer.aggregate({
          where: { organizationId, isActive: true },
          _sum: { estimatedReach: true, outreachCount: true },
        }),
        this.prisma.influencerOutreachLog.count({ where: { organizationId } }),
        this.prisma.localInfluencer.groupBy({
          by: ["category"],
          where: { organizationId, isActive: true },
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

  async listInfluencers(organizationId: string, query: QueryInfluencersDto) {
    const where: Prisma.LocalInfluencerWhereInput = {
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
  ) {
    if (dto.voterId) {
      const voter = await this.prisma.voter.findFirst({
        where: { id: dto.voterId, organizationId },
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
          where: { id: dto.voterId },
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
  ) {
    const existing = await this.prisma.localInfluencer.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Local influencer '${id}' not found.`);
    }

    return this.prisma.localInfluencer.update({
      where: { id },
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

  async listOutreachLogs(organizationId: string, influencerId: string) {
    const existing = await this.prisma.localInfluencer.findFirst({
      where: { id: influencerId, organizationId },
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
      where: { id: influencerId, organizationId },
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

  private async resolveKaryakartaBoothFilter(
    user: AuthenticatedUser,
    requestedBooth?: string,
  ): Promise<string | Prisma.StringNullableFilter | undefined> {
    if (user.role !== UserRole.KARYAKARTA) {
      return requestedBooth;
    }

    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { assignedBooths: true },
    });

    const booths = (dbUser?.assignedBooths || "")
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean);

    if (requestedBooth && booths.includes(requestedBooth)) {
      return requestedBooth;
    }
    return booths.length > 0 ? { in: booths } : undefined;
  }
}
