import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";
import {
  AuthenticatedUser,
  UserRole,
  VoterQueryDto,
  CreateVoterDto,
  UpdateVoterDto,
  UpdateVoterClassificationDto,
  UpdateVoterTurnoutDto,
  BulkImportVoterDto,
  SetKutumbPramukhDto,
  VoterClassification,
} from "@rajtantra/common-types";
import { KutumbPramukhSource, Prisma, SlipChannel, TicketPriority, TicketStatus } from "@prisma/client";

export interface VoterStatsSummary {
  totalElectors: number;
  strongSupportersCount: number;
  leaningSupportersCount: number;
  neutralCount: number;
  leaningOppositionCount: number;
  strongOppositionCount: number;
  supportersCount: number;
  opponentsCount: number;
  doubtfulCount: number;
  visitedCount: number;
  surveysCompleted: number;
  surveysRemaining: number;
  votedCount: number;
  maleCount: number;
  femaleCount: number;
  keyInfluencersCount: number;
  kutumbPramukhCount: number;
  mobileAvailable: number;
  mobileMissing: number;
  reachPercentage: number;
  turnoutPercentage: number;
}

@Injectable()
export class VotersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  /**
   * Resolves the target organization tenancy for the calling user.
   */
  private async resolveTargetOrgId(
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ): Promise<string> {
    if (user.role === UserRole.SUPER_ADMIN) {
      if (explicitTenantId) return explicitTenantId;
      // Default to the first active organization for global review
      const firstOrg = await this.prisma.organization.findFirst({
        where: { status: "ACTIVE" },
        select: { id: true },
      });
      if (!firstOrg) {
        throw new BadRequestException("No active organization found on platform.");
      }
      return firstOrg.id;
    }

    if (!user.organizationId) {
      throw new ForbiddenException("User does not belong to any active election organization.");
    }

    return user.organizationId;
  }

  /**
   * Resolves booth & serial range scope if user is Karyakarta.
   */
  private async resolveKaryakartaScope(user: AuthenticatedUser): Promise<{
    booths: string[];
    serialFrom?: number;
    serialTo?: number;
  } | null> {
    if (user.role !== UserRole.KARYAKARTA) return null;

    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { assignedBooths: true },
    });

    if (!dbUser || !dbUser.assignedBooths) return { booths: [] };

    const raw = dbUser.assignedBooths.trim();
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return { booths: parsed.map(String).filter(Boolean) };
      }
      if (parsed && typeof parsed === "object") {
        let sFrom = typeof parsed.serialFrom === "number" ? parsed.serialFrom : undefined;
        let sTo = typeof parsed.serialTo === "number" ? parsed.serialTo : undefined;
        if ((sFrom === undefined || sTo === undefined) && typeof parsed.voterSerialRange === "string") {
          const match = parsed.voterSerialRange.match(/(\d+)\s*(?:to|-|–)\s*(\d+)/i);
          if (match) {
            sFrom = parseInt(match[1], 10);
            sTo = parseInt(match[2], 10);
          }
        }
        return {
          booths: Array.isArray(parsed.booths) ? parsed.booths.map(String).filter(Boolean) : [],
          serialFrom: sFrom,
          serialTo: sTo,
        };
      }
    } catch {}

    return {
      booths: raw
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean),
    };
  }

  /**
   * Search and paginated filtering of voters.
   */
  async findAll(
    user: AuthenticatedUser,
    query: VoterQueryDto,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const where: Prisma.VoterWhereInput = {
      organizationId: orgId,
    };

    // Scoping to assigned booths & serial number range for field karyakartas
    if (karyakartaScope !== null) {
      let allowedBooths = karyakartaScope.booths;
      const requestedBooths = [
        ...(query.boothNumber ? [query.boothNumber] : []),
        ...(query.boothNumbers ?? []),
      ].filter(Boolean);
      if (requestedBooths.length > 0) {
        allowedBooths = allowedBooths.filter((b) => requestedBooths.includes(b));
      }
      where.boothNumber = { in: allowedBooths };
      if (karyakartaScope.serialFrom !== undefined || karyakartaScope.serialTo !== undefined) {
        where.serialNumber = {};
        if (karyakartaScope.serialFrom !== undefined) where.serialNumber.gte = karyakartaScope.serialFrom;
        if (karyakartaScope.serialTo !== undefined) where.serialNumber.lte = karyakartaScope.serialTo;
      }
    } else if (query.boothNumbers && query.boothNumbers.length > 0) {
      where.boothNumber = { in: query.boothNumbers };
    } else if (query.boothNumber) {
      where.boothNumber = query.boothNumber;
    }

    if (query.boothId) {
      where.boothId = query.boothId;
    }

    if (query.constituencyId) {
      where.constituencyId = query.constituencyId;
    }

    // Group 1 additional serial bounds & cursor fast-path
    if (query.serialFrom !== undefined || query.serialTo !== undefined) {
      const existingSerial =
        typeof where.serialNumber === "object" && where.serialNumber !== null
          ? (where.serialNumber as Prisma.IntNullableFilter)
          : {};
      const gteBound =
        query.serialFrom !== undefined
          ? existingSerial.gte !== undefined
            ? Math.max(existingSerial.gte, query.serialFrom)
            : query.serialFrom
          : existingSerial.gte;
      const lteBound =
        query.serialTo !== undefined
          ? existingSerial.lte !== undefined
            ? Math.min(existingSerial.lte, query.serialTo)
            : query.serialTo
          : existingSerial.lte;
      where.serialNumber = {
        ...existingSerial,
        ...(gteBound !== undefined ? { gte: gteBound } : {}),
        ...(lteBound !== undefined ? { lte: lteBound } : {}),
      };
    }

    // Keyset cursor fast-path for 22L-30L scale (avoids O(N) OFFSET scans)
    if (query.cursorSerialNumber !== undefined) {
      const existingSerial =
        typeof where.serialNumber === "object" && where.serialNumber !== null
          ? (where.serialNumber as Prisma.IntNullableFilter)
          : {};
      where.serialNumber =
        query.sortOrder === "desc"
          ? { ...existingSerial, lt: query.cursorSerialNumber }
          : { ...existingSerial, gt: query.cursorSerialNumber };
    }

    // Search query term (Name, Marathi, EPIC ID, Phone, House No)
    if (query.q && query.q.trim()) {
      const term = query.q.trim();
      where.OR = [
        { name: { contains: term } },
        { marathiName: { contains: term } },
        { epicId: { contains: term } },
        { phone: { contains: term } },
        { houseNo: { contains: term } },
        { relativeName: { contains: term } },
        { buildingChawl: { contains: term } },
      ];
    }

    // Political Leaning / 5-Point Sentiment Filter
    if (query.classifications && query.classifications.length > 0) {
      where.classification = {
        in: query.classifications as VoterClassification[],
      };
    } else if (query.classification) {
      where.classification = query.classification as VoterClassification;
    }

    // Gender Filter
    if (query.gender) {
      const g = query.gender.toUpperCase().charAt(0);
      where.gender = { startsWith: g };
    }

    // Age Range Filter
    if (query.minAge !== undefined || query.maxAge !== undefined) {
      where.age = {};
      if (query.minAge !== undefined) where.age.gte = query.minAge;
      if (query.maxAge !== undefined) where.age.lte = query.maxAge;
    }

    // Operational Status Filters
    if (query.isVisited !== undefined) where.isVisited = query.isVisited;
    if (query.isVoted !== undefined) where.isVoted = query.isVoted;
    if (query.isKeyInfluencer !== undefined) where.isKeyInfluencer = query.isKeyInfluencer;
    if (query.isImportant !== undefined) where.isImportant = query.isImportant;
    if (query.isFavourite !== undefined) where.isFavourite = query.isFavourite;
    if (query.isDeceased !== undefined) where.isDeceased = query.isDeceased;
    if (query.isOutside !== undefined) where.isOutside = query.isOutside;
    if (query.familyId) where.familyId = query.familyId;

    // Extended Multi-Attribute 7-Group Filters
    const canFilterSensitiveCaste =
      user.role === UserRole.SUPER_ADMIN || user.role === UserRole.CANDIDATE_ADMIN;
    const andConditions: Prisma.VoterWhereInput[] = [];
    if (query.hasMobile === true) {
      andConditions.push({ phone: { not: null } }, { NOT: { phone: "" } });
    } else if (query.hasMobile === false) {
      andConditions.push({ OR: [{ phone: null }, { phone: "" }] });
    }
    if (query.hasAlternatePhone === true) {
      andConditions.push({ alternatePhone: { not: null } }, { NOT: { alternatePhone: "" } });
    } else if (query.hasAlternatePhone === false) {
      andConditions.push({ OR: [{ alternatePhone: null }, { alternatePhone: "" }] });
    }
    if (query.hasEmail === true) {
      andConditions.push({ email: { not: null } }, { NOT: { email: "" } });
    } else if (query.hasEmail === false) {
      andConditions.push({ OR: [{ email: null }, { email: "" }] });
    }
    if (query.hasKaryakarta === true) {
      andConditions.push({ assignedKaryakartaId: { not: null } });
    } else if (query.hasKaryakarta === false) {
      andConditions.push({ assignedKaryakartaId: null });
    }
    if (query.hasScheme === true) {
      andConditions.push({ scheme: { not: null } }, { NOT: { scheme: "" } });
    }
    if (query.namePrefix && query.namePrefix.trim() && query.namePrefix.toUpperCase() !== "ALL") {
      andConditions.push({ name: { startsWith: query.namePrefix.trim() } });
    }
    if (query.surname && query.surname.trim() && query.surname.toUpperCase() !== "ALL") {
      andConditions.push({ name: { endsWith: query.surname.trim() } });
    }
    if (query.voterName && query.voterName.trim()) {
      const vn = query.voterName.trim();
      andConditions.push({
        OR: [
          { name: { contains: vn } },
          { marathiName: { contains: vn } },
          { relativeName: { contains: vn } },
        ],
      });
    }
    if (query.prabhaags && query.prabhaags.length > 0) {
      andConditions.push({ prabhaag: { in: query.prabhaags } });
    } else if (query.prabhaag && query.prabhaag.trim()) {
      andConditions.push({ prabhaag: query.prabhaag.trim() });
    }
    if (query.wards && query.wards.length > 0) {
      andConditions.push({ ward: { in: query.wards } });
    } else if (query.ward && query.ward.trim()) {
      andConditions.push({ ward: query.ward.trim() });
    }
    if (query.electoralParts && query.electoralParts.length > 0) {
      andConditions.push({ electoralPart: { in: query.electoralParts } });
    } else if (query.electoralPart && query.electoralPart.trim()) {
      andConditions.push({ electoralPart: query.electoralPart.trim() });
    }
    if (query.assemblySegment && query.assemblySegment.trim()) {
      const seg = query.assemblySegment.trim();
      andConditions.push({
        OR: [
          { constituency: { name: { contains: seg } } },
          { ward: { contains: seg } },
          { area: { contains: seg } },
        ],
      });
    }
    if (query.address && query.address.trim()) {
      const addr = query.address.trim();
      andConditions.push({
        OR: [
          { address: { contains: addr } },
          { street: { contains: addr } },
          { area: { contains: addr } },
          { buildingChawl: { contains: addr } },
          { landmark: { contains: addr } },
        ],
      });
    }
    if (query.assignedKaryakartaId && query.assignedKaryakartaId.trim()) {
      andConditions.push({ assignedKaryakartaId: query.assignedKaryakartaId.trim() });
    }
    if (query.dobMonth !== undefined) {
      const mm = String(query.dobMonth).padStart(2, "0");
      andConditions.push({
        OR: [{ dob: { contains: `-${mm}-` } }, { dob: { contains: `/${mm}/` } }],
      });
    }
    if (query.schemes && query.schemes.length > 0) {
      andConditions.push({
        OR: query.schemes.map((s) => ({ scheme: { contains: s } })),
      });
    } else if (query.scheme && query.scheme.trim()) {
      andConditions.push({ scheme: { contains: query.scheme.trim() } });
    }
    if (canFilterSensitiveCaste) {
      if (query.castes && query.castes.length > 0) {
        andConditions.push({ caste: { in: query.castes } });
      } else if (query.caste && query.caste.trim()) {
        andConditions.push({ caste: query.caste.trim() });
      }
    }
    if (query.communityGroups && query.communityGroups.length > 0) {
      andConditions.push({ communityGroup: { in: query.communityGroups } });
    }
    if (query.bloodGroups && query.bloodGroups.length > 0) {
      andConditions.push({ bloodGroup: { in: query.bloodGroups } });
    }
    if (query.employmentStatuses && query.employmentStatuses.length > 0) {
      andConditions.push({ employmentStatus: { in: query.employmentStatuses } });
    }
    if (query.incomeTier && query.incomeTier.trim()) {
      andConditions.push({ incomeTier: query.incomeTier.trim() });
    }
    if (query.rollVerificationStatus && query.rollVerificationStatus.trim()) {
      andConditions.push({ rollVerificationStatus: query.rollVerificationStatus.trim() });
    }
    if (query.occupation && query.occupation.trim()) {
      andConditions.push({ occupation: query.occupation.trim() });
    }
    if (query.qualifications && query.qualifications.length > 0) {
      andConditions.push({ qualification: { in: query.qualifications } });
    } else if (query.qualification && query.qualification.trim()) {
      andConditions.push({ qualification: query.qualification.trim() });
    }
    if (query.epicId && query.epicId.trim()) {
      andConditions.push({ epicId: { contains: query.epicId.trim() } });
    }
    if (query.houseNo && query.houseNo.trim()) {
      andConditions.push({ houseNo: { contains: query.houseNo.trim() } });
    }
    // Group 4: Survey & Kutumb Pramukh
    if (query.surveyStatus === "COMPLETED") {
      andConditions.push({ OR: [{ isVisited: true }, { surveys: { some: {} } }] });
    } else if (query.surveyStatus === "PENDING") {
      andConditions.push({ isVisited: false, surveys: { none: {} } });
    }
    if (query.surveyorId && query.surveyorId.trim()) {
      andConditions.push({ surveys: { some: { karyakartaId: query.surveyorId.trim() } } });
    }
    if (query.kutumbPramukhFilter === "ONLY") {
      andConditions.push({ familyHead: true });
    } else if (query.kutumbPramukhFilter === "NON_HEAD") {
      andConditions.push({ familyHead: false });
    }
    if (query.minFamilyVotes !== undefined) {
      andConditions.push({ familyMembersCount: { gte: query.minFamilyVotes } });
    }
    if (query.minSupportScore !== undefined || query.maxSupportScore !== undefined) {
      andConditions.push({
        supportScore: {
          ...(query.minSupportScore !== undefined ? { gte: query.minSupportScore } : {}),
          ...(query.maxSupportScore !== undefined ? { lte: query.maxSupportScore } : {}),
        },
      });
    }
    // Group 6: Grievances & Office Visits
    if (query.ticketStatus === "OPEN") {
      andConditions.push({
        tickets: {
          some: {
            status: {
              in: [
                TicketStatus.NEW,
                TicketStatus.ASSIGNED,
                TicketStatus.IN_PROGRESS,
                TicketStatus.FOLLOW_UP,
              ],
            },
          },
        },
      });
    } else if (query.ticketStatus === "RESOLVED") {
      andConditions.push({
        tickets: {
          some: { status: { in: [TicketStatus.RESOLVED, TicketStatus.CLOSED] } },
        },
      });
    } else if (query.ticketStatus === "NONE") {
      andConditions.push({ tickets: { none: {} } });
    }
    if (query.grievanceCategories && query.grievanceCategories.length > 0) {
      andConditions.push({
        tickets: { some: { category: { in: query.grievanceCategories } } },
      });
    }
    if (query.ticketPriority && query.ticketPriority.trim()) {
      const normalizedPriority = query.ticketPriority.trim().toUpperCase() as TicketPriority;
      if (Object.values(TicketPriority).includes(normalizedPriority)) {
        andConditions.push({
          tickets: { some: { priority: normalizedPriority } },
        });
      }
    }
    if (query.officeVisited === "VISITED") {
      andConditions.push({ officeInteractionCount: { gt: 0 } });
    } else if (query.officeVisited === "NEVER") {
      andConditions.push({ officeInteractionCount: 0 });
    }
    if (query.officeFollowUpDate && query.officeFollowUpDate.trim()) {
      const start = new Date(query.officeFollowUpDate.trim());
      if (!Number.isNaN(start.getTime())) {
        start.setUTCHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setUTCDate(end.getUTCDate() + 1);
        andConditions.push({ nextOfficeFollowUpAt: { gte: start, lt: end } });
      }
    }
    // Group 7: Polling Slips & Historical Turnout
    if (query.slipDeliveryStatus === "WHATSAPP_DELIVERED") {
      andConditions.push({
        slipDispatches: { some: { channel: SlipChannel.WHATSAPP_DIGITAL, status: "DELIVERED" } },
      });
    } else if (query.slipDeliveryStatus === "PRINTED") {
      andConditions.push({
        slipDispatches: {
          some: { channel: { in: [SlipChannel.THERMAL_58MM, SlipChannel.PHYSICAL_DELIVERY] } },
        },
      });
    } else if (query.slipDeliveryStatus === "NOT_DELIVERED") {
      andConditions.push({ slipDispatches: { none: {} } });
    }
    if (query.historicalElections && query.historicalElections.length > 0) {
      andConditions.push({
        OR: query.historicalElections.map((el) => ({
          historicalTurnoutJson: { contains: el },
        })),
      });
    }
    if (query.minPastElectionsVoted !== undefined && query.minPastElectionsVoted > 0) {
      andConditions.push({
        historicalTurnoutJson: { not: null },
        NOT: { OR: [{ historicalTurnoutJson: "" }, { historicalTurnoutJson: "[]" }] },
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const sortOrder: Prisma.SortOrder = query.sortOrder === "desc" ? "desc" : "asc";
    const orderBy: Prisma.VoterOrderByWithRelationInput[] = [
      { [query.sortBy || "serialNumber"]: sortOrder },
      { id: sortOrder },
    ];

    const [voters, totalRecords] = await Promise.all([
      this.prisma.voter.findMany({
        where,
        orderBy,
        ...(query.cursorId
          ? { cursor: { id: query.cursorId }, skip: 1 }
          : { skip }),
        take: limit,
      }),
      this.prisma.voter.count({ where }),
    ]);

    const lastVoter = voters.length === limit ? voters[voters.length - 1] : null;

    return {
      voters,
      meta: {
        page,
        limit,
        totalRecords,
        totalPages: Math.ceil(totalRecords / limit),
        nextCursorId: lastVoter?.id ?? null,
        nextCursorSerialNumber: lastVoter?.serialNumber ?? null,
      },
    };
  }

  /**
   * Statistical summary aggregates for dashboard vitals cards.
   */
  async getStats(
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ): Promise<VoterStatsSummary> {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const baseWhere: Prisma.VoterWhereInput = {
      organizationId: orgId,
    };

    if (karyakartaScope !== null) {
      baseWhere.boothNumber = { in: karyakartaScope.booths };
      if (karyakartaScope.serialFrom !== undefined || karyakartaScope.serialTo !== undefined) {
        baseWhere.serialNumber = {};
        if (karyakartaScope.serialFrom !== undefined) baseWhere.serialNumber.gte = karyakartaScope.serialFrom;
        if (karyakartaScope.serialTo !== undefined) baseWhere.serialNumber.lte = karyakartaScope.serialTo;
      }
    }

    const scopeKey = karyakartaScope
      ? `k:${karyakartaScope.booths.join(",")}:${karyakartaScope.serialFrom ?? ""}-${karyakartaScope.serialTo ?? ""}`
      : "all";
    const cacheKey = `stats:${orgId}:${scopeKey}`;
    const cachedStats = await this.redis?.getJson<VoterStatsSummary>(cacheKey);
    if (cachedStats) {
      return cachedStats;
    }

    // Fast single-pass conditional aggregation for 22-30L scale (replaces 13 parallel table scans)
    let totalElectors = 0;
    let strongSupportersCount = 0;
    let leaningSupportersCount = 0;
    let neutralCount = 0;
    let leaningOppositionCount = 0;
    let strongOppositionCount = 0;
    let visitedCount = 0;
    let votedCount = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let keyInfluencersCount = 0;
    let kutumbPramukhCount = 0;
    let mobileAvailable = 0;

    let usedSinglePassSql = false;
    if (typeof this.prisma.$queryRawUnsafe === "function") {
      const conditions: string[] = ["organizationId = ?"];
      const params: unknown[] = [orgId];

      if (karyakartaScope !== null) {
        if (karyakartaScope.booths.length === 0) {
          conditions.push("1 = 0");
        } else {
          const placeholders = karyakartaScope.booths.map(() => "?").join(", ");
          conditions.push(`boothNumber IN (${placeholders})`);
          params.push(...karyakartaScope.booths);
        }
        if (karyakartaScope.serialFrom !== undefined) {
          conditions.push("serialNumber >= ?");
          params.push(karyakartaScope.serialFrom);
        }
        if (karyakartaScope.serialTo !== undefined) {
          conditions.push("serialNumber <= ?");
          params.push(karyakartaScope.serialTo);
        }
      }

      const rows = await this.prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT
          COUNT(*) AS totalElectors,
          COALESCE(SUM(classification = 'STRONG_SUPPORTER'), 0) AS strongSupportersCount,
          COALESCE(SUM(classification = 'LEANING_SUPPORTER'), 0) AS leaningSupportersCount,
          COALESCE(SUM(classification = 'NEUTRAL'), 0) AS neutralCount,
          COALESCE(SUM(classification = 'LEANING_OPPOSITION'), 0) AS leaningOppositionCount,
          COALESCE(SUM(classification = 'STRONG_OPPOSITION'), 0) AS strongOppositionCount,
          COALESCE(SUM(isVisited = 1), 0) AS visitedCount,
          COALESCE(SUM(isVoted = 1), 0) AS votedCount,
          COALESCE(SUM(UPPER(gender) IN ('M', 'MALE')), 0) AS maleCount,
          COALESCE(SUM(UPPER(gender) IN ('F', 'FEMALE')), 0) AS femaleCount,
          COALESCE(SUM(isKeyInfluencer = 1), 0) AS keyInfluencersCount,
          COALESCE(SUM(familyHead = 1), 0) AS kutumbPramukhCount,
          COALESCE(SUM(phone IS NOT NULL AND phone <> ''), 0) AS mobileAvailable
        FROM voters
        WHERE ${conditions.join(" AND ")}`,
        ...params,
      );

      const agg = Array.isArray(rows) ? rows[0] : undefined;
      if (agg && agg.totalElectors !== undefined) {
        usedSinglePassSql = true;
        totalElectors = Number(agg.totalElectors || 0);
        strongSupportersCount = Number(agg.strongSupportersCount || 0);
        leaningSupportersCount = Number(agg.leaningSupportersCount || 0);
        neutralCount = Number(agg.neutralCount || 0);
        leaningOppositionCount = Number(agg.leaningOppositionCount || 0);
        strongOppositionCount = Number(agg.strongOppositionCount || 0);
        visitedCount = Number(agg.visitedCount || 0);
        votedCount = Number(agg.votedCount || 0);
        maleCount = Number(agg.maleCount || 0);
        femaleCount = Number(agg.femaleCount || 0);
        keyInfluencersCount = Number(agg.keyInfluencersCount || 0);
        kutumbPramukhCount = Number(agg.kutumbPramukhCount || 0);
        mobileAvailable = Number(agg.mobileAvailable || 0);
      }
    }

    if (!usedSinglePassSql) {
      [
        totalElectors,
        strongSupportersCount,
        leaningSupportersCount,
        neutralCount,
        leaningOppositionCount,
        strongOppositionCount,
        visitedCount,
        votedCount,
        maleCount,
        femaleCount,
        keyInfluencersCount,
        kutumbPramukhCount,
        mobileAvailable,
      ] = await Promise.all([
        this.prisma.voter.count({ where: baseWhere }),
        this.prisma.voter.count({
          where: { ...baseWhere, classification: VoterClassification.STRONG_SUPPORTER },
        }),
        this.prisma.voter.count({
          where: { ...baseWhere, classification: VoterClassification.LEANING_SUPPORTER },
        }),
        this.prisma.voter.count({
          where: { ...baseWhere, classification: VoterClassification.NEUTRAL },
        }),
        this.prisma.voter.count({
          where: { ...baseWhere, classification: VoterClassification.LEANING_OPPOSITION },
        }),
        this.prisma.voter.count({
          where: { ...baseWhere, classification: VoterClassification.STRONG_OPPOSITION },
        }),
        this.prisma.voter.count({ where: { ...baseWhere, isVisited: true } }),
        this.prisma.voter.count({ where: { ...baseWhere, isVoted: true } }),
        this.prisma.voter.count({ where: { ...baseWhere, gender: { in: ["M", "MALE", "m"] } } }),
        this.prisma.voter.count({ where: { ...baseWhere, gender: { in: ["F", "FEMALE", "f"] } } }),
        this.prisma.voter.count({ where: { ...baseWhere, isKeyInfluencer: true } }),
        this.prisma.voter.count({ where: { ...baseWhere, familyHead: true } }),
        this.prisma.voter.count({
          where: { ...baseWhere, phone: { not: null }, NOT: { phone: "" } },
        }),
      ]);
    }

    const supportersCount = strongSupportersCount + leaningSupportersCount;
    const opponentsCount = strongOppositionCount + leaningOppositionCount;
    const doubtfulCount = neutralCount;
    const surveysCompleted = visitedCount;
    const surveysRemaining = Math.max(0, totalElectors - surveysCompleted);
    const mobileMissing = Math.max(0, totalElectors - mobileAvailable);

    const reachPercentage =
      totalElectors > 0 ? Math.round((visitedCount / totalElectors) * 100) : 0;
    const turnoutPercentage =
      totalElectors > 0 ? Math.round((votedCount / totalElectors) * 100) : 0;

    const summary: VoterStatsSummary = {
      totalElectors,
      strongSupportersCount,
      leaningSupportersCount,
      neutralCount,
      leaningOppositionCount,
      strongOppositionCount,
      supportersCount,
      opponentsCount,
      doubtfulCount,
      visitedCount,
      surveysCompleted,
      surveysRemaining,
      votedCount,
      maleCount,
      femaleCount,
      keyInfluencersCount,
      kutumbPramukhCount,
      mobileAvailable,
      mobileMissing,
      reachPercentage,
      turnoutPercentage,
    };

    void this.redis?.setJson(cacheKey, summary, 60);
    return summary;
  }

  /**
   * Comprehensive 9-section elector dossier with household members & tickets.
   */
  async findById(
    id: string,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const voter = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...(karyakartaScope !== null ? { boothNumber: { in: karyakartaScope.booths } } : {}),
      },
      include: {
        booth: true,
        tickets: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    if (!voter) {
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    // Fetch related household electors living in the same family dwelling
    let householdMembers: any[] = [];
    if (voter.familyId) {
      householdMembers = await this.prisma.voter.findMany({
        where: {
          organizationId: orgId,
          familyId: voter.familyId,
          id: { not: voter.id },
        },
        select: {
          id: true,
          name: true,
          marathiName: true,
          relation: true,
          age: true,
          gender: true,
          epicId: true,
          phone: true,
          classification: true,
          isVoted: true,
          isVisited: true,
          familyHead: true,
          isImportant: true,
          kutumbPramukhSource: true,
          kutumbPramukhLocked: true,
        },
      });
    }

    return {
      ...voter,
      householdMembers,
    };
  }

  /**
   * Create a single voter record.
   */
  async create(
    dto: CreateVoterDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);

    const data: Prisma.VoterCreateInput = {
      name: dto.name,
      marathiName: dto.marathiName,
      relativeName: dto.relativeName,
      relation: dto.relation,
      epicId: dto.epicId,
      serialNumber: dto.serialNumber,
      age: dto.age,
      gender: dto.gender,
      dob: dto.dob,
      phone: dto.phone,
      whatsapp: dto.whatsapp,
      email: dto.email || undefined,
      houseNo: dto.houseNo,
      buildingChawl: dto.buildingChawl,
      street: dto.street,
      area: dto.area,
      landmark: dto.landmark,
      address: dto.address,
      village: dto.village,
      ward: dto.ward,
      prabhaag: dto.prabhaag,
      pincode: dto.pincode,
      caste: dto.caste,
      subCaste: dto.subCaste,
      communityGroup: dto.communityGroup,
      primaryLanguage: dto.primaryLanguage || "Marathi",
      occupation: dto.occupation,
      qualification: dto.qualification,
      classification: dto.classification as VoterClassification,
      isKeyInfluencer: dto.isKeyInfluencer || false,
      isImportant: dto.isImportant || false,
      isFavourite: dto.isFavourite || false,
      votingLikelihoodPct: dto.votingLikelihoodPct || 80,
      strategyNotes: dto.strategyNotes,
      remarks: dto.remarks,
      familyId: dto.familyId,
      familyHead: dto.familyHead || false,
      familyMembersCount: dto.familyMembersCount || 1,
      isVisited: dto.isVisited || false,
      lastVisitDate: dto.lastVisitDate,
      scheme: dto.scheme,
      demand: dto.demand,
      candidateHelp: dto.candidateHelp,
      boothNumber: dto.boothNumber,
      boothName: dto.boothName,
      electoralPart: dto.electoralPart,
      organization: { connect: { id: orgId } },
      createdBy: { connect: { id: user.id } },
    };

    if (dto.boothId) {
      data.booth = { connect: { id: dto.boothId } };
    }

    if (dto.assignedKaryakartaId) {
      data.assignedKaryakarta = { connect: { id: dto.assignedKaryakartaId } };
    }

    const created = await this.prisma.voter.create({ data });
    void this.redis?.invalidatePrefix(`stats:${orgId}:`);
    return created;
  }

  /**
   * Update arbitrary voter demographic or operational attributes.
   */
  async update(
    id: string,
    dto: UpdateVoterDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);

    const existing = await this.prisma.voter.findFirst({
      where: { id, organizationId: orgId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    const data: Prisma.VoterUpdateInput = {
      ...dto,
      classification: dto.classification
        ? (dto.classification as VoterClassification)
        : undefined,
    };

    delete (data as any).boothId;
    delete (data as any).assignedKaryakartaId;

    if (dto.boothId) {
      data.booth = { connect: { id: dto.boothId } };
    }

    if (dto.assignedKaryakartaId) {
      data.assignedKaryakarta = { connect: { id: dto.assignedKaryakartaId } };
    }

    const updated = await this.prisma.voter.update({
      where: { id },
      data,
    });
    void this.redis?.invalidatePrefix(`stats:${orgId}:`);
    return updated;
  }

  /**
   * Fast 1-click sentiment / classification update.
   */
  async updateClassification(
    id: string,
    dto: UpdateVoterClassificationDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const existing = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...(karyakartaScope !== null ? { boothNumber: { in: karyakartaScope.booths } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    const updated = await this.prisma.voter.update({
      where: { id },
      data: {
        classification: dto.classification as VoterClassification,
        remarks: dto.remarks || undefined,
      },
    });
    void this.redis?.invalidatePrefix(`stats:${orgId}:`);
    return updated;
  }

  /**
   * Manual Kutumb Pramukh toggle with lock protection so auto-tagging never overrides it.
   */
  async setKutumbPramukh(
    id: string,
    dto: SetKutumbPramukhDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const existing = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...(karyakartaScope !== null ? { boothNumber: { in: karyakartaScope.booths } } : {}),
      },
      select: { id: true, name: true, familyId: true },
    });

    if (!existing) {
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    if (dto.isKutumbPramukh) {
      const updates: Prisma.PrismaPromise<unknown>[] = [];
      if (existing.familyId) {
        updates.push(
          this.prisma.voter.updateMany({
            where: {
              organizationId: orgId,
              familyId: existing.familyId,
              id: { not: existing.id },
            },
            data: {
              familyHead: false,
              isImportant: false,
            },
          }),
        );
      }
      updates.push(
        this.prisma.voter.update({
          where: { id: existing.id },
          data: {
            familyHead: true,
            isImportant: true,
            kutumbPramukhSource: KutumbPramukhSource.MANUAL,
            kutumbPramukhLocked: dto.lockOverride !== false,
          },
        }),
      );
      const results = await this.prisma.$transaction(updates);
      void this.redis?.invalidatePrefix(`stats:${orgId}:`);
      return results[results.length - 1];
    }

    const updated = await this.prisma.voter.update({
      where: { id: existing.id },
      data: {
        familyHead: false,
        isImportant: false,
        kutumbPramukhSource: null,
        kutumbPramukhLocked: false,
      },
    });
    void this.redis?.invalidatePrefix(`stats:${orgId}:`);
    return updated;
  }

  /**
   * Fast 1-click election-day turnout marking (LPIANE).
   */
  async updateTurnout(
    id: string,
    dto: UpdateVoterTurnoutDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await this.resolveKaryakartaScope(user);

    const existing = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...(karyakartaScope !== null ? { boothNumber: { in: karyakartaScope.booths } } : {}),
      },
      select: { id: true, isVoted: true },
    });

    if (!existing) {
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    const updated = await this.prisma.voter.update({
      where: { id },
      data: {
        isVoted: dto.isVoted,
        votedAt: dto.isVoted
          ? dto.votedAt || new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
          : null,
        votedBy: dto.isVoted ? dto.votedBy || user.name : null,
      },
    });
    void this.redis?.invalidatePrefix(`stats:${orgId}:`);
    return updated;
  }

  /**
   * Bulk import of voters (from parsed CSV / Excel), chunked in 500-row batches.
   */
  async bulkImport(
    dto: BulkImportVoterDto,
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);

    const rows = dto.voters.map((v) => ({
      ...v,
      organizationId: orgId,
      createdById: user.id,
      classification: v.classification as VoterClassification,
      primaryLanguage: v.primaryLanguage || "Marathi",
    }));

    let importedCount = 0;
    const batchSize = 500;
    for (let i = 0; i < rows.length; i += batchSize) {
      const slice = rows.slice(i, i + batchSize);
      const res = await this.prisma.voter.createMany({
        data: slice as any,
        skipDuplicates: true,
      });
      importedCount += res.count;
    }

    void this.redis?.invalidatePrefix(`stats:${orgId}:`);

    return {
      importedCount,
      totalSubmitted: dto.voters.length,
      message: `Successfully imported ${importedCount} voter records into constituency registry.`,
    };
  }
}
