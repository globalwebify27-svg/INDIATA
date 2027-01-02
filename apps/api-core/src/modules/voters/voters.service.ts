import { decodeCursor, encodeCursor, seek } from "../../common/utils/keyset";
import { loadKaryakartaAssignment, voterScopeFilter } from "../../common/utils/karyakarta-scope.util";
import { createHash } from "node:crypto";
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
  MasterOptionsDto,
  VoterQueryDto,
  CreateVoterDto,
  UpdateVoterDto,
  UpdateVoterClassificationDto,
  UpdateVoterTurnoutDto,
  BulkImportVoterDto,
  SetKutumbPramukhDto,
  VoterClassification,
} from "@rajtantra/common-types";
import { assignManualHead, householdFields, householdScope, isValidHousehold } from "../households/household-members";
import { Prisma, SlipChannel, TicketPriority, TicketStatus } from "@prisma/client";

// New records cannot join a family through a caller-supplied legacy ID.
function initialHousehold(manualHead: boolean) {
  return {
    familyId: null,
    familyMembersCount: 1,
    familyHead: manualHead,
    kutumbPramukhSource: manualHead ? "MANUAL" as const : null,
    kutumbPramukhLocked: manualHead,
  };
}

export interface VoterStatsSummary {
  totalElectors: number;
  cardCounts: {
    prabhaag: number;
    gan: number;
    parts: number;
    karyakarta: number;
    booth: number;
    alphabets: number;
    dob: number;
    favorites: number;
    helped: number;
    address: number;
    outside: number;
    printed: number;
    deceased: number;
    house: number;
    schemes: number;
    household_influence: number;
  };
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
   * Search and paginated filtering of voters.
   */
  async findAll(
    user: AuthenticatedUser,
    query: VoterQueryDto,
    explicitTenantId?: string,
  ) {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await loadKaryakartaAssignment(this.prisma, user);

    const boothNumber = query.boothNo ?? query.boothNumber;
    const where: Prisma.VoterWhereInput = {
      organizationId: orgId,
    };

    // Scoping to assigned booths & serial number range for field karyakartas
    if (karyakartaScope !== null) {
      const requested = [query.boothNo, query.boothNumber, ...(query.boothNumbers ?? [])]
        .filter((booth): booth is string => Boolean(booth));
      Object.assign(where, voterScopeFilter(karyakartaScope, requested));
    } else if (query.boothNumbers && query.boothNumbers.length > 0) {
      where.boothNumber = { in: query.boothNumbers };
    } else if (boothNumber) {
      where.boothNumber = boothNumber;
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

    // Search query term (Name, Marathi, EPIC ID, Phone, House No)
    if (query.q && query.q.trim()) {
      const term = query.q.trim();
      where.OR = [
        { name: { contains: term } },
        { marathiName: { contains: term } },
        { epicId: term.length >= 6 ? { startsWith: term.toUpperCase() } : { contains: term } },
        { phone: { contains: term } },
        { houseNo: { contains: term } },
        { relativeName: { contains: term } },
        { buildingChawl: { contains: term } },
      ];
    }

    // Political Leaning / 5-Point Sentiment Filter
    const andConditions: Prisma.VoterWhereInput[] = [];
    if (query.classifications?.length) {
      const classifications = Object.values(VoterClassification).filter(value => query.classifications!.includes(value));
      const alternatives: Prisma.VoterWhereInput[] = [{ classification: { in: classifications } }];
      if (query.classifications.includes("UNCLASSIFIED")) alternatives.push({ isVisited: false });
      andConditions.push({ OR: alternatives });
    } else if (query.classification) {
      where.classification = query.classification;
    }
    // Gender Filter
    if (query.gender) {
      const g = query.gender.toUpperCase().charAt(0);
      where.gender = { startsWith: g };
    }

    // Age Range Filter
    const minAge = query.ageFrom ?? query.minAge;
    const maxAge = query.ageTo ?? query.maxAge;
    if (minAge !== undefined || maxAge !== undefined) {
      where.age = {};
      if (minAge !== undefined) where.age.gte = minAge;
      if (maxAge !== undefined) where.age.lte = maxAge;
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
      const surname = query.surname.trim();
      andConditions.push({ OR: [
        { lastName: surname },
        { AND: [{ OR: [{ lastName: null }, { lastName: "" }] }, { OR: [{ name: surname }, { name: { endsWith: " " + surname } }] }] },
      ] });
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
          { constituency: { organizationId: orgId, name: { contains: seg } } },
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
      const epic = query.epicId.trim().toUpperCase();
      andConditions.push({ epicId: epic.length >= 6 ? { startsWith: epic } : { contains: epic } });
    }
    if (query.houseNo && query.houseNo.trim()) {
      andConditions.push({ houseNo: { contains: query.houseNo.trim() } });
    }
    // Group 4: Survey & Kutumb Pramukh
    if (query.surveyStatus === "COMPLETED") {
      andConditions.push({ OR: [{ isVisited: true }, { surveys: { some: { organizationId: orgId } } }] });
    } else if (query.surveyStatus === "PENDING") {
      andConditions.push({ isVisited: false, surveys: { none: { organizationId: orgId } } });
    }
    if (query.surveyorId && query.surveyorId.trim()) {
      andConditions.push({ surveys: { some: { organizationId: orgId, karyakartaId: query.surveyorId.trim() } } });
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
            organizationId: orgId,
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
          some: { organizationId: orgId, status: { in: [TicketStatus.RESOLVED, TicketStatus.CLOSED] } },
        },
      });
    } else if (query.ticketStatus === "NONE") {
      andConditions.push({ tickets: { none: { organizationId: orgId } } });
    }
    if (query.grievanceCategories && query.grievanceCategories.length > 0) {
      andConditions.push({
        tickets: { some: { organizationId: orgId, category: { in: query.grievanceCategories } } },
      });
    }
    if (query.ticketPriority && query.ticketPriority.trim()) {
      const normalizedPriority = query.ticketPriority.trim().toUpperCase() as TicketPriority;
      if (Object.values(TicketPriority).includes(normalizedPriority)) {
        andConditions.push({
          tickets: { some: { organizationId: orgId, priority: normalizedPriority } },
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
        slipDispatches: { some: { organizationId: orgId, channel: SlipChannel.WHATSAPP_DIGITAL, status: "DELIVERED" } },
      });
    } else if (query.slipDeliveryStatus === "PRINTED") {
      andConditions.push({
        slipDispatches: {
          some: { organizationId: orgId, channel: { in: [SlipChannel.THERMAL_58MM, SlipChannel.PHYSICAL_DELIVERY] } },
        },
      });
    } else if (query.slipDeliveryStatus === "NOT_DELIVERED") {
      andConditions.push({ slipDispatches: { none: { organizationId: orgId } } });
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

    if (query.boothNo) andConditions.push({ boothNumber: query.boothNo });
    if (query.boothStation) where.boothName = query.boothStation;
    if (query.constituencyNo) andConditions.push({ constituency: { organizationId: orgId, acNo: Number(query.constituencyNo) } });
    if (query.karyakartaName) where.assignedKaryakarta = { organizationId: orgId, name: query.karyakartaName };
    if (query.village) where.village = query.village;
    if (query.followUp) where.nextOfficeFollowUpAt = { not: null };
    if (query.color) where.colorCode = query.color;
    if (query.bloodGroup) where.bloodGroup = query.bloodGroup;
    if (query.householdOnly) andConditions.push({ OR: [{ familyHead: true }, { isKeyInfluencer: true }, { familyId: { not: "" } }] });
    for (const [field, flag] of [
      ["newAddress", query.hasNewAddress], ["houseNo", query.hasHouseNo],
      ["communityGroup", query.hasCommunity], ["dob", query.hasDob], ["candidateHelp", query.helped],
    ] as const) {
      if (flag === true) andConditions.push({ [field]: { not: null } }, { NOT: { [field]: "" } });
      if (flag === false) andConditions.push({ OR: [{ [field]: null }, { [field]: "" }] });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const sortOrder: Prisma.SortOrder = query.sortOrder === "desc" ? "desc" : "asc";
    const sortBy = query.sortBy ?? "serialNumber";
    const backward = Boolean(!query.cursor && query.cursorId && query.cursorDirection === "previous");
    const direction = backward ? (sortOrder === "asc" ? "desc" : "asc") : sortOrder;
    const orderBy: Prisma.VoterOrderByWithRelationInput[] = [
      { [sortBy]: direction },
      { id: direction },
    ];

    let boundary: Prisma.VoterWhereInput | undefined;
    const nullableSort = !["name", "createdAt", "updatedAt"].includes(sortBy);
    if (query.cursor) {
      boundary = seek(sortBy, sortOrder, decodeCursor(query.cursor, sortBy, sortOrder), nullableSort);
    } else if (query.cursorId) {
      let value: string | number | Date | null;
      if (sortBy === "serialNumber" && query.cursorSerialNumber !== undefined) {
        value = query.cursorSerialNumber;
      } else {
        const cursor = await this.prisma.voter.findFirst({
          where: { ...where, id: query.cursorId },
          select: { serialNumber: true, name: true, age: true, lastName: true, epicId: true, boothNumber: true, createdAt: true, updatedAt: true },
        });
        if (!cursor) throw new BadRequestException("The voter cursor is no longer available.");
        value = cursor[sortBy];
      }
      boundary = seek(sortBy, direction, { id: query.cursorId, value }, nullableSort);
    } else if (query.cursorSerialNumber !== undefined && sortBy === "serialNumber") {
      boundary = { serialNumber: { [direction === "asc" ? "gt" : "lt"]: query.cursorSerialNumber } };
    }
    const pageWhere = boundary ? { AND: [where, boundary] } : where;
    const [ids, totalRecords] = await Promise.all([
      this.prisma.voter.findMany({ where: pageWhere, orderBy, skip: boundary ? 0 : skip, take: limit + 1, select: { id: true } }),
      query.skipCount ? undefined : this.countMatches(orgId, where, user.role),
    ]);
    const rows = ids.length ? await this.prisma.voter.findMany({
      where: { AND: [where, { id: { in: ids.slice(0, limit).map(row => row.id) } }] },
      orderBy,
      select: {
        id: true, serialNumber: true, name: true, lastName: true, createdAt: true, marathiName: true,
        relativeName: true, relation: true, gender: true, age: true, dob: true, epicId: true,
        communityGroup: true, alternatePhone: true, village: true, votedAt: true, votedBy: true,
        employmentStatus: true, incomeTier: true, lastVisitDate: true, updatedAt: true,
        phone: true, email: true, hasPhoto: true, photoUrl: true, boothNumber: true,
        boothName: true, electoralPart: true, ward: true, prabhaag: true, address: true,
        houseNo: true, area: true, buildingChawl: true, street: true, occupation: true,
        caste: canFilterSensitiveCaste, qualification: true, bloodGroup: true, scheme: true,
        familyId: true, familyHead: true, familyMembersCount: true, classification: true,
        isImportant: true, isKeyInfluencer: true, isFavourite: true, isVisited: true,
        isVoted: true, isDeceased: true, isOutside: true, colorCode: true, newAddress: true,
        assignedKaryakartaId: true, assignedKaryakarta: { select: { organizationId: true, name: true } },
        constituency: { select: { organizationId: true, acNo: true, name: true } }, supportScore: true,
        kutumbPramukhLocked: true, kutumbPramukhSource: true, rollVerificationStatus: true,
      },
    }) : [];
    const voters = rows.map(({ assignedKaryakarta, constituency, ...row }) => ({
      ...row,
      assignedKaryakarta: assignedKaryakarta?.organizationId === orgId ? { name: assignedKaryakarta.name } : null,
      constituency: constituency?.organizationId === orgId ? { acNo: constituency.acNo, name: constituency.name } : null,
    }));
    if (backward) voters.reverse();
    const lastVoter = (backward ? page * limit < (totalRecords ?? Infinity) : ids.length > limit) ? voters[voters.length - 1] : null;

    return {
      voters,
      meta: {
        page,
        limit,
        ...(totalRecords === undefined ? {} : { totalRecords, totalPages: Math.ceil(totalRecords / limit) }),
        hasMore: Boolean(lastVoter),
        nextCursor: lastVoter ? encodeCursor(lastVoter, sortBy, sortOrder) : null,
        nextCursorId: lastVoter?.id ?? null,
        nextCursorSerialNumber: lastVoter?.serialNumber ?? null,
      },
    };
  }

  private async masterTenant(user: AuthenticatedUser, tenant?: string) {
    if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.CANDIDATE_ADMIN) {
      throw new ForbiddenException("Admin access required.");
    }
    return this.resolveTargetOrgId(user, tenant);
  }

  async getMasterOptions(user: AuthenticatedUser, tenant?: string) {
    const organizationId = await this.masterTenant(user, tenant);
    return this.prisma.tenantFilterOption.findMany({
      where: { organizationId }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
  }

  async saveMasterOptions(user: AuthenticatedUser, options: MasterOptionsDto["options"], tenant?: string) {
    const organizationId = await this.masterTenant(user, tenant);
    if (new Set(options.map(option => option.id.toLowerCase())).size !== options.length) {
      throw new BadRequestException("Duplicate master option id.");
    }
    await this.prisma.$transaction(async tx => {
      await tx.tenantFilterOption.deleteMany({ where: { organizationId } });
      if (options.length) await tx.tenantFilterOption.createMany({
        data: options.map(option => ({ ...option, organizationId })),
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    return options;
  }

  async getFilterOptions(user: AuthenticatedUser, tenant?: string) {
    const organizationId = await this.resolveTargetOrgId(user, tenant);
    const assignment = await loadKaryakartaAssignment(this.prisma, user);
    const scope = voterScopeFilter(assignment);
    const hash = createHash("sha256").update(JSON.stringify(assignment)).digest("hex");
    const key = await this.redis?.statsKey(organizationId, `voters:facets:v2:${user.role}:${hash}`);
    type Option = { name: string; count: number; id?: string };
    const cached = key && await this.redis?.getJson<Record<string, Option[]>>(key);
    if (cached) return cached;

    const columns: Record<string, string> = {
      prabhaags: "prabhaag", gans: "ward", parts: "electoralPart", booths: "boothNumber",
      karyakartas: "assignedKaryakartaId", surnames: "lastName", occupations: "occupation",
      qualifications: "qualification", schemes: "scheme", colors: "colorCode", bloodGroups: "bloodGroup",
      communityGroups: "communityGroup", employmentStatuses: "employmentStatus",
    };
    if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.CANDIDATE_ADMIN) columns.castes = "caste";
    const scopeSql = [Prisma.sql`TRUE`];
    if (scope.boothNumber) scopeSql.push(scope.boothNumber.in.length ? Prisma.sql`AND boothNumber IN (${Prisma.join(scope.boothNumber.in)})` : Prisma.sql`AND FALSE`);
    if (scope.serialNumber?.gte !== undefined) scopeSql.push(Prisma.sql`AND serialNumber >= ${scope.serialNumber.gte}`);
    if (scope.serialNumber?.lte !== undefined) scopeSql.push(Prisma.sql`AND serialNumber <= ${scope.serialNumber.lte}`);
    const result: Record<string, Option[]> = {};
    // Only the server's closed column list is interpolated. Bound values always use parameters.
    for (const [facet, column] of Object.entries(columns)) {
      const expression = facet === "surnames" ? Prisma.sql`COALESCE(NULLIF(TRIM(lastName), ''), SUBSTRING_INDEX(TRIM(name), ' ', -1))`
        : facet === "parts" ? Prisma.sql`REPLACE(LOWER(TRIM(electoralPart)), 'part ', '')`
        : Prisma.sql`TRIM(${Prisma.raw("`" + column + "`")})`;
      const rows = await this.prisma.$queryRaw<Array<{ label: string; n: bigint }>>`
        SELECT ${expression} AS label, COUNT(*) AS n FROM voters
        WHERE organizationId = ${organizationId} AND ${Prisma.join(scopeSql, " ")}
        GROUP BY label HAVING label <> '' ORDER BY label`;
      result[facet] = rows.map(row => ({ name: row.label, count: Number(row.n) }));
    }
    // Schemes are stored as a comma-separated list. Count each voter once per scheme.
    const counts = new Map<string, number>();
    for (const { name, count } of result.schemes!) {
      const labels = new Set(name.split(",").map(s => s.trim()).filter(Boolean));
      for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + count);
    }
    result.schemes = Array.from(counts, ([name, count]) => ({ name, count }));
    const assigned = result.karyakartas!;
    const users = assigned.length ? await this.prisma.user.findMany({
      where: { organizationId, id: { in: assigned.map(item => item.name) } }, select: { id: true, name: true },
    }) : [];
    const names = new Map(users.map(person => [person.id, person.name]));
    result.karyakartas = assigned.flatMap(({ name: id, count }) => {
      const name = names.get(id);
      return name ? [{ id, name, count }] : [];
    });
    if (key) await this.redis?.setJson(key, result, 90);
    return result;
  }

  private async countMatches(orgId: string, where: Prisma.VoterWhereInput, role: UserRole): Promise<number> {
    const hash = createHash("sha256").update(JSON.stringify(where)).digest("hex");
    const key = await this.redis?.statsKey(orgId, `voter-count:${role}:${hash}`) ?? "";
    const cached = await this.redis?.getJson<number>(key);
    if (cached != null) return cached;
    const count = await this.prisma.voter.count({ where });
    await this.redis?.setJson(key, count, 45);
    return count;
  }

  /**
   * Statistical summary aggregates for dashboard vitals cards.
   */
  async getStats(
    user: AuthenticatedUser,
    explicitTenantId?: string,
  ): Promise<VoterStatsSummary> {
    const orgId = await this.resolveTargetOrgId(user, explicitTenantId);
    const karyakartaScope = await loadKaryakartaAssignment(this.prisma, user);

    const scopeKey = karyakartaScope ? createHash("sha256").update(JSON.stringify(karyakartaScope)).digest("hex") : "all";
    const cacheKey = await this.redis?.statsKey(orgId, `voters:cards:v3:${user.role}:${scopeKey}`) ?? "";
    const cachedStats = await this.redis?.getJson<VoterStatsSummary>(cacheKey);
    if (cachedStats) {
      return cachedStats;
    }

    const scopeConditions = [Prisma.empty];
    if (karyakartaScope) {
      scopeConditions.push(karyakartaScope.booths.length ? Prisma.sql`AND boothNumber IN (${Prisma.join(karyakartaScope.booths)})` : Prisma.sql`AND FALSE`);
      if (karyakartaScope.serialFrom !== undefined) scopeConditions.push(Prisma.sql`AND serialNumber >= ${karyakartaScope.serialFrom}`);
      if (karyakartaScope.serialTo !== undefined) scopeConditions.push(Prisma.sql`AND serialNumber <= ${karyakartaScope.serialTo}`);
    }
    const [agg] = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`SELECT
          COUNT(*) AS totalElectors,
          COALESCE(SUM(classification = 'STRONG_SUPPORTER'), 0) AS strongSupportersCount,
          COALESCE(SUM(classification = 'LEANING_SUPPORTER'), 0) AS leaningSupportersCount,
          COALESCE(SUM(classification = 'NEUTRAL'), 0) AS neutralCount,
          COALESCE(SUM(classification = 'LEANING_OPPOSITION'), 0) AS leaningOppositionCount,
          COALESCE(SUM(classification = 'STRONG_OPPOSITION'), 0) AS strongOppositionCount,
          COALESCE(SUM(isVisited = 1), 0) AS visitedCount,
          COALESCE(SUM(isVoted = 1), 0) AS votedCount,
          COALESCE(SUM(UPPER(TRIM(gender)) IN ('M', 'MALE')), 0) AS maleCount,
          COALESCE(SUM(UPPER(TRIM(gender)) IN ('F', 'FEMALE')), 0) AS femaleCount,
          COALESCE(SUM(isKeyInfluencer = 1), 0) AS keyInfluencersCount,
          COALESCE(SUM(familyHead = 1), 0) AS kutumbPramukhCount,
          COALESCE(SUM(phone IS NOT NULL AND phone <> ''), 0) AS mobileAvailable,
          COUNT(DISTINCT NULLIF(TRIM(prabhaag), '')) AS prabhaagCount,
          COUNT(DISTINCT NULLIF(TRIM(ward), '')) AS ganCount,
          COUNT(DISTINCT NULLIF(REPLACE(LOWER(TRIM(electoralPart)), 'part ', ''), '')) AS partsCount,
          COUNT(DISTINCT assignedKaryakartaId) AS karyakartaCount,
          COUNT(DISTINCT NULLIF(TRIM(boothNumber), '')) AS boothCount,
          COUNT(DISTINCT CASE WHEN TRIM(name) REGEXP '^[A-Za-z]' THEN UPPER(LEFT(TRIM(name), 1)) END) AS alphabetsCount,
          COUNT(CASE WHEN dob REGEXP '^([0-9]{4}-|[0-9]{1,2}[-/])(0?[1-9]|1[0-2])[-/][0-9]{1,4}' THEN 1 END) AS dobCount,
          SUM(isFavourite = 1) AS favoritesCount,
          COUNT(NULLIF(TRIM(candidateHelp), '')) AS helpedCount,
          COUNT(NULLIF(TRIM(newAddress), '')) AS addressCount,
          SUM(isOutside = 1) AS outsideCount,
          SUM(EXISTS (SELECT 1 FROM voter_slip_dispatches d WHERE d.organizationId = voters.organizationId AND d.voterId = voters.id AND d.channel IN ('THERMAL_58MM', 'PHYSICAL_DELIVERY'))) AS printedCount,
          SUM(isDeceased = 1) AS deceasedCount,
          COUNT(NULLIF(TRIM(houseNo), '')) AS houseCount,
          COUNT(NULLIF(TRIM(scheme), '')) AS schemesCount,
          SUM(familyHead = 1 OR isKeyInfluencer = 1 OR (familyId IS NOT NULL AND familyId <> '')) AS household_influenceCount
        FROM voters
        WHERE organizationId = ${orgId} ${Prisma.join(scopeConditions, " ")}`;
    const totalElectors = Number(agg?.totalElectors ?? 0);
    const strongSupportersCount = Number(agg?.strongSupportersCount ?? 0);
    const leaningSupportersCount = Number(agg?.leaningSupportersCount ?? 0);
    const neutralCount = Number(agg?.neutralCount ?? 0);
    const leaningOppositionCount = Number(agg?.leaningOppositionCount ?? 0);
    const strongOppositionCount = Number(agg?.strongOppositionCount ?? 0);
    const visitedCount = Number(agg?.visitedCount ?? 0);
    const votedCount = Number(agg?.votedCount ?? 0);
    const maleCount = Number(agg?.maleCount ?? 0);
    const femaleCount = Number(agg?.femaleCount ?? 0);
    const keyInfluencersCount = Number(agg?.keyInfluencersCount ?? 0);
    const kutumbPramukhCount = Number(agg?.kutumbPramukhCount ?? 0);
    const mobileAvailable = Number(agg?.mobileAvailable ?? 0);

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
      cardCounts: {
        prabhaag: Number(agg?.prabhaagCount ?? 0),
        gan: Number(agg?.ganCount ?? 0),
        parts: Number(agg?.partsCount ?? 0),
        karyakarta: Number(agg?.karyakartaCount ?? 0),
        booth: Number(agg?.boothCount ?? 0),
        alphabets: Number(agg?.alphabetsCount ?? 0),
        dob: Number(agg?.dobCount ?? 0),
        favorites: Number(agg?.favoritesCount ?? 0),
        helped: Number(agg?.helpedCount ?? 0),
        address: Number(agg?.addressCount ?? 0),
        outside: Number(agg?.outsideCount ?? 0),
        printed: Number(agg?.printedCount ?? 0),
        deceased: Number(agg?.deceasedCount ?? 0),
        house: Number(agg?.houseCount ?? 0),
        schemes: Number(agg?.schemesCount ?? 0),
        household_influence: Number(agg?.household_influenceCount ?? 0),
      },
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

    await this.redis?.setJson(cacheKey, summary, 60);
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
    const scope = await householdScope(this.prisma, user);

    const voter = await this.prisma.voter.findFirst({
      where: { id, organizationId: orgId, ...scope },
      include: {
        booth: true,
        assignedKaryakarta: { select: { name: true, organizationId: true } },
        constituency: { select: { name: true, acNo: true, organizationId: true } },
        rollEntries: {
          where: { organizationId: orgId, isCurrent: true },
          select: { sectionNo: true },
          orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
          take: 1,
        },
        tickets: { where: { organizationId: orgId }, orderBy: { createdAt: "desc" } },
        surveys: {
          where: { organizationId: orgId }, orderBy: { createdAt: "desc" },
          include: { karyakarta: { select: { name: true, organizationId: true } } },
        },
        turnoutAudits: { where: { organizationId: orgId }, orderBy: { createdAt: "desc" } },
        slipDispatches: { where: { organizationId: orgId }, include: { dispatchedBy: { select: { name: true, organizationId: true } } }, orderBy: { dispatchedAt: "desc" } },
        notes: { where: { organizationId: orgId }, orderBy: { createdAt: "desc" } },
      },
    });

    if (!voter) {
      if (user.role === UserRole.KARYAKARTA) throw new ForbiddenException("Voter outside assignment.");
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    if (voter.assignedKaryakarta?.organizationId !== orgId) voter.assignedKaryakarta = null;
    if (voter.constituency && voter.constituency.organizationId !== orgId) voter.constituency = null;
    if (voter.booth && (voter.booth.organizationId !== orgId ||
        (voter.boothNumber && voter.booth.boothNumber !== voter.boothNumber))) voter.booth = null;
    if (!voter.booth && voter.boothNumber) {
      voter.booth = await this.prisma.pollingBooth.findFirst({
        where: { organizationId: orgId, boothNumber: voter.boothNumber },
      });
    }
    const members = voter.familyId
      ? await this.prisma.voter.findMany({
          where: { organizationId: orgId, familyId: voter.familyId, ...scope },
          select: {
            ...householdFields, marathiName: true, relation: true, age: true, gender: true,
            epicId: true, phone: true, classification: true, isVoted: true, isVisited: true,
          },
          orderBy: [{ familyHead: "desc" }, { serialNumber: "asc" }, { id: "asc" }],
        })
      : [];
    const valid = members.some((member) => member.id === voter.id) && isValidHousehold(members);
    return {
      ...voter,
      slipDispatches: voter.slipDispatches?.map(({ dispatchedBy, ...slip }) => ({
        ...slip, dispatchedBy: dispatchedBy?.organizationId === orgId ? { name: dispatchedBy.name } : null,
      })),
      surveys: voter.surveys?.map(({ karyakarta, ...survey }) => ({
        ...survey, surveyor: karyakarta?.organizationId === orgId ? karyakarta.name : null,
      })),
      ...(!valid && voter.kutumbPramukhSource === "AUTO"
        ? { familyHead: false, kutumbPramukhSource: null, kutumbPramukhLocked: false }
        : {}),
      familyId: valid ? voter.familyId : null,
      householdMembers: valid ? members : [],
      householdNeedsRegrouping: Boolean(voter.familyId && !valid),
    };
  }

  async addNote(id: string, text: string, user: AuthenticatedUser, tenantId: string) {
    const organizationId = await this.resolveTargetOrgId(user, tenantId);
    const scope = await householdScope(this.prisma, user);
    return this.prisma.voter.update({
      where: { ...scope, id, organizationId },
      data: { notes: { create: {
        organizationId, authorId: user.id, authorName: user.name || user.role, text,
      } } },
      select: { notes: { where: { organizationId }, orderBy: { createdAt: "desc" } } },
    });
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
      lastName: dto.lastName,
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
      ...initialHousehold(dto.familyHead),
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
      data.booth = { connect: { id: dto.boothId, organizationId: orgId } };
    }

    if (dto.assignedKaryakartaId) {
      data.assignedKaryakarta = { connect: { id: dto.assignedKaryakartaId, organizationId: orgId, role: "KARYAKARTA" } };
    }

    const created = await this.prisma.voter.create({ data });
    await this.redis?.invalidatePrefix(`stats:${orgId}:`);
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
      // Grouping owns membership and counts. Both head endpoints enforce the lock transaction.
      familyId: undefined,
      familyMembersCount: undefined,
      familyHead: undefined,
      kutumbPramukhSource: undefined,
      kutumbPramukhLocked: undefined,
      classification: dto.classification
        ? (dto.classification as VoterClassification)
        : undefined,
    };

    delete (data as any).boothId;
    delete (data as any).assignedKaryakartaId;

    if (dto.boothId) {
      data.booth = { connect: { id: dto.boothId, organizationId: orgId } };
    }

    if (dto.assignedKaryakartaId) {
      data.assignedKaryakarta = { connect: { id: dto.assignedKaryakartaId, organizationId: orgId, role: "KARYAKARTA" } };
    }

    const updated = await this.prisma.voter.update({
      where: { id, organizationId: orgId },
      data,
    });
    await this.redis?.invalidatePrefix(`stats:${orgId}:`);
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
    const scope = await householdScope(this.prisma, user);

    const existing = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...scope,
      },
      select: { id: true },
    });

    if (!existing) {
      if (user.role === UserRole.KARYAKARTA) throw new ForbiddenException("Voter outside assignment.");
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    const updated = await this.prisma.voter.update({
      where: { ...scope, id, organizationId: orgId },
      data: {
        classification: dto.classification as VoterClassification,
        remarks: dto.remarks || undefined,
      },
    });
    await this.redis?.invalidatePrefix(`stats:${orgId}:`);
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
    const scope = await householdScope(this.prisma, user);
    const existing = await this.prisma.voter.findFirst({
      where: { id, organizationId: orgId, ...scope, familyId: dto.expectedFamilyId },
      select: { id: true, familyId: true },
    });
    if (!existing && user.role === UserRole.KARYAKARTA) throw new ForbiddenException("Voter outside assignment.");
    if (!existing) throw new NotFoundException(`Voter record with ID '${id}' not found.`);

    const updated = await this.prisma.$transaction((tx) =>
      assignManualHead(tx, orgId, existing, scope, dto.isKutumbPramukh, dto.lockOverride !== false),
    );
    await this.redis?.invalidatePrefix(`stats:${orgId}:`);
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
    const scope = await householdScope(this.prisma, user);

    const existing = await this.prisma.voter.findFirst({
      where: {
        id,
        organizationId: orgId,
        ...scope,
      },
      select: { id: true, boothNumber: true },
    });

    if (!existing) {
      if (user.role === UserRole.KARYAKARTA) throw new ForbiddenException("Voter outside assignment.");
      throw new NotFoundException(`Voter record with ID '${id}' not found.`);
    }

    const timestamp = dto.votedAt || new Date().toISOString();
    const actor = (user.name || user.role).slice(0, 150);
    const updated = await this.prisma.voter.update({
      where: { ...scope, id, organizationId: orgId },
      data: {
        isVoted: dto.isVoted,
        votedAt: dto.isVoted ? timestamp : null,
        votedBy: dto.isVoted ? actor.slice(0, 100) : null,
        turnoutAudits: {
          create: {
            organizationId: orgId, boothNumber: existing.boothNumber ?? "",
            status: dto.isVoted ? "VOTED" : "NOT_VOTED",
            actingUserId: user.id, actingUserName: actor, timestamp, reason: dto.reason,
          },
        },
      },
      include: { turnoutAudits: { where: { organizationId: orgId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
    });
    await this.redis?.invalidatePrefix(`stats:${orgId}:`);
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

    const boothIds = [...new Set(dto.voters.flatMap(voter => voter.boothId ? [voter.boothId] : []))];
    const cadreIds = [...new Set(dto.voters.flatMap(voter => voter.assignedKaryakartaId ? [voter.assignedKaryakartaId] : []))];
    const [boothCount, cadreCount] = await Promise.all([
      boothIds.length ? this.prisma.pollingBooth.count({ where: { organizationId: orgId, id: { in: boothIds } } }) : 0,
      cadreIds.length ? this.prisma.user.count({ where: { organizationId: orgId, role: "KARYAKARTA", id: { in: cadreIds } } }) : 0,
    ]);
    if (boothCount !== boothIds.length || cadreCount !== cadreIds.length) {
      throw new BadRequestException("A booth or assigned Karyakarta is unavailable in this organization.");
    }

    const rows = dto.voters.map((v) => ({
      ...v,
      ...initialHousehold(v.familyHead),
      organizationId: orgId,
      createdById: user.id,
      classification: v.classification as VoterClassification,
      primaryLanguage: v.primaryLanguage || "Marathi",
    }));

    let importedCount = 0;
    const batchSize = 500;
    try {
      for (let i = 0; i < rows.length; i += batchSize) {
        const slice = rows.slice(i, i + batchSize);
        const res = await this.prisma.voter.createMany({
          data: slice as any,
          skipDuplicates: true,
        });
        importedCount += res.count;
      }
    } finally {
      if (importedCount > 0) await this.redis?.invalidatePrefix(`stats:${orgId}:`);
    }

    return {
      importedCount,
      totalSubmitted: dto.voters.length,
      message: `Successfully imported ${importedCount} voter records into constituency registry.`,
    };
  }
}
