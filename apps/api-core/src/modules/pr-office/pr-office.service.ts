import { resolveKaryakartaVoterScope, scopedVoterRelation } from "../../common/utils/karyakarta-scope.util";
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  CreateGovernmentSchemeDto,
  CreateGrievanceDto,
  ForwardGrievanceDto,
  GrievanceStatus,
  ResolveGrievanceDto,
  RunSchemeMatcherDto,
  SchemeEligibilityStatus,
  UpdateSchemeBeneficiaryDto,
} from "@rajtantra/common-types";

@Injectable()
export class PrOfficeService {
  constructor(private readonly prisma: PrismaService) {}

  private safeParseDocs(raw?: string | null): string[] {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }

  async getPrOfficeOverview(organizationId: string, user?: AuthenticatedUser) {
    const access = await scopedVoterRelation(this.prisma, organizationId, user);
    const [org, schemes, matches, grievances] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, constituencyName: true, electionType: true },
      }),
      this.prisma.governmentScheme.findMany({
        where: {
          isActive: true,
          OR: [{ organizationId: null }, { organizationId }],
        },
        orderBy: [{ organizationId: "asc" }, { createdAt: "desc" }],
      }),
      this.prisma.schemeBeneficiaryMatch.findMany({
        where: { organizationId, ...access },
        include: {
          scheme: {
            select: {
              id: true,
              schemeCode: true,
              name: true,
              nameLocal: true,
              benefitSummary: true,
              department: true,
            },
          },
        },
        orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }],
        take: 250,
      }),
      this.prisma.constituencyGrievance.findMany({
        where: { organizationId, ...access },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 200,
      }),
    ]);

    const normalizedSchemes = schemes.map((s) => ({
      ...s,
      requiredDocs: this.safeParseDocs(s.requiredDocsJson),
    }));

    const stats = {
      totalSchemes: normalizedSchemes.length,
      totalMatched: matches.length,
      sanctionedCount: matches.filter(
        (m) => m.status === SchemeEligibilityStatus.BENEFIT_SANCTIONED,
      ).length,
      appliedCount: matches.filter(
        (m) => m.status === SchemeEligibilityStatus.APPLIED,
      ).length,
      openGrievances: grievances.filter(
        (g) => g.status === GrievanceStatus.OPEN,
      ).length,
      forwardedGrievances: grievances.filter(
        (g) =>
          g.status === GrievanceStatus.FORWARDED_TO_OFFICIAL ||
          g.status === GrievanceStatus.IN_PROGRESS,
      ).length,
      resolvedGrievances: grievances.filter(
        (g) =>
          g.status === GrievanceStatus.RESOLVED ||
          g.status === GrievanceStatus.CLOSED,
      ).length,
      autoSmsSentCount: grievances.filter((g) => g.autoSmsSent).length,
    };

    return {
      organization: org,
      stats,
      schemes: normalizedSchemes,
      matches,
      grievances,
    };
  }

  async createScheme(organizationId: string, dto: CreateGovernmentSchemeDto) {
    const created = await this.prisma.governmentScheme.create({
      data: {
        id: randomUUID(),
        organizationId,
        schemeCode: dto.schemeCode.toUpperCase(),
        name: dto.name,
        nameLocal: dto.nameLocal ?? null,
        department: dto.department,
        benefitSummary: dto.benefitSummary,
        minAge: dto.minAge ?? null,
        maxAge: dto.maxAge ?? null,
        targetGender: dto.targetGender === "ALL" ? null : dto.targetGender,
        maxAnnualIncomeInr: dto.maxAnnualIncomeInr ?? null,
        occupationKeywords: dto.occupationKeywords ?? null,
        requiredDocsJson: JSON.stringify(dto.requiredDocs ?? []),
        isActive: true,
      },
    });

    return {
      ...created,
      requiredDocs: dto.requiredDocs ?? [],
    };
  }

  async runSchemeEligibilityMatcher(
    organizationId: string,
    user: AuthenticatedUser,
    dto: RunSchemeMatcherDto,
  ) {
    const scheme = await this.prisma.governmentScheme.findFirst({
      where: {
        id: dto.schemeId,
        isActive: true,
        OR: [{ organizationId: null }, { organizationId }],
      },
    });

    if (!scheme) {
      throw new NotFoundException(`Government scheme '${dto.schemeId}' not found.`);
    }

    const voterWhere: Prisma.VoterWhereInput = {
      ...await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber?.trim()),
      organizationId,
      isDeceased: false,
    };

    if (!voterWhere.boothNumber && dto.boothNumber && dto.boothNumber.trim()) {
      voterWhere.boothNumber = dto.boothNumber.trim();
    }
    if (dto.ward && dto.ward.trim()) {
      voterWhere.ward = dto.ward.trim();
    }

    if (scheme.minAge !== null && scheme.maxAge !== null) {
      voterWhere.age = { gte: scheme.minAge, lte: scheme.maxAge };
    } else if (scheme.minAge !== null) {
      voterWhere.age = { gte: scheme.minAge };
    } else if (scheme.maxAge !== null) {
      voterWhere.age = { lte: scheme.maxAge };
    }

    if (scheme.targetGender === "F") {
      voterWhere.gender = { in: ["F", "Female", "FEMALE", "f"] };
    } else if (scheme.targetGender === "M") {
      voterWhere.gender = { in: ["M", "Male", "MALE", "m"] };
    }

    const candidates = await this.prisma.voter.findMany({
      where: voterWhere,
      select: {
        id: true,
        name: true,
        phone: true,
        boothNumber: true,
        ward: true,
        age: true,
        gender: true,
        occupation: true,
        scheme: true,
        demand: true,
      },
      take: dto.limit,
    });

    const keywords = (scheme.occupationKeywords || "")
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    const incomeCeiling =
      dto.assumedMaxIncomeInr ?? scheme.maxAnnualIncomeInr ?? null;

    const toInsert: Prisma.SchemeBeneficiaryMatchCreateManyInput[] = [];

    for (const voter of candidates) {
      const textBlob = `${voter.occupation || ""} ${voter.scheme || ""} ${voter.demand || ""}`.toLowerCase();
      const matchedKeyword = keywords.find((kw) => textBlob.includes(kw));

      if (keywords.length > 0 && voter.occupation && voter.occupation.trim() && !matchedKeyword) {
        // Explicit non-matching occupation (e.g. corporate engineer for farm scheme)
        continue;
      }

      const reasons: string[] = [];
      if (voter.gender) reasons.push(`Gender: ${voter.gender}`);
      if (voter.age !== null) reasons.push(`Age ${voter.age} yrs`);
      if (matchedKeyword) {
        reasons.push(`Keyword match (${matchedKeyword})`);
      } else if (keywords.length > 0) {
        reasons.push("Verify occupation eligibility docs");
      }
      if (incomeCeiling !== null) {
        reasons.push(`Income cap ≤ ₹${incomeCeiling.toLocaleString("en-IN")}`);
      }

      const matchScore = matchedKeyword ? 95 : 85;

      toInsert.push({
        id: randomUUID(),
        organizationId,
        schemeId: scheme.id,
        voterId: voter.id,
        voterName: voter.name,
        voterPhone: voter.phone ?? null,
        boothNumber: voter.boothNumber ?? null,
        ward: voter.ward ?? null,
        age: voter.age ?? null,
        gender: voter.gender ?? null,
        occupation: voter.occupation ?? null,
        annualIncomeInr: incomeCeiling,
        matchScore,
        matchReasons: reasons.join(" • ").slice(0, 255) || "Demographic profile match",
        status: SchemeEligibilityStatus.ELIGIBLE_UNAPPLIED,
        handledById: user.id,
        handledByName: user.name || user.phone || "PR Desk",
      });
    }

    let newlyMatchedCount = 0;
    if (toInsert.length > 0) {
      const result = await this.prisma.schemeBeneficiaryMatch.createMany({
        data: toInsert,
        skipDuplicates: true,
      });
      newlyMatchedCount = result.count;
    }

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "RUN_SCHEME_ELIGIBILITY_MATCHER",
        resource: "PrOfficeCrm",
        resourceId: scheme.id,
        diff: JSON.stringify({
          schemeCode: scheme.schemeCode,
          candidatesScanned: candidates.length,
          qualifiedCount: toInsert.length,
          newlyMatchedCount,
        }),
      },
    });

    return {
      schemeId: scheme.id,
      schemeName: scheme.name,
      candidatesScanned: candidates.length,
      qualifiedCount: toInsert.length,
      newlyMatchedCount,
    };
  }

  async updateSchemeBeneficiaryStatus(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: UpdateSchemeBeneficiaryDto,
  ) {
    const where = { id, organizationId, ...await scopedVoterRelation(this.prisma, organizationId, user) };
    const existing = await this.prisma.schemeBeneficiaryMatch.findFirst({
      where,
    });
    if (!existing) {
      throw new NotFoundException(`Scheme beneficiary record '${id}' not found.`);
    }

    return this.prisma.schemeBeneficiaryMatch.update({
      where,
      data: {
        status: dto.status,
        ...(dto.annualIncomeInr !== undefined
          ? { annualIncomeInr: dto.annualIncomeInr }
          : {}),
        ...(dto.applicationRefNo !== undefined
          ? { applicationRefNo: dto.applicationRefNo }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        handledById: user.id,
        handledByName: user.name || user.phone || "PR Desk",
      },
    });
  }

  async createGrievance(
    organizationId: string,
    user: AuthenticatedUser,
    dto: CreateGrievanceDto,
  ) {
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, dto.boothNumber);
    if (scope.boothNumber && !dto.voterId) throw new ForbiddenException("An assigned voter is required.");
    let validVoterId: string | null = null;
    if (dto.voterId) {
      const voter = await this.prisma.voter.findFirst({
        where: { id: dto.voterId, organizationId, ...scope },
        select: { id: true },
      });
      if (scope.boothNumber && !voter) throw new ForbiddenException("Voter outside assignment.");
      if (voter) validVoterId = voter.id;
    }

    const year = new Date().getFullYear();
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const grievanceNumber = `GRV-${year}-${suffix}`;

    const created = await this.prisma.constituencyGrievance.create({
      data: {
        id: randomUUID(),
        organizationId,
        grievanceNumber,
        voterId: validVoterId,
        citizenName: dto.citizenName,
        citizenPhone: dto.citizenPhone,
        epicId: dto.epicId ?? null,
        ward: dto.ward ?? null,
        boothNumber: dto.boothNumber ?? null,
        category: dto.category,
        subject: dto.subject,
        description: dto.description,
        status: GrievanceStatus.OPEN,
        notifyChannel: dto.notifyChannel,
        handledById: user.id,
        handledByName: user.name || user.phone || "PR Desk",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "CREATE_PR_GRIEVANCE",
        resource: "PrOfficeCrm",
        resourceId: created.id,
        diff: JSON.stringify({
          grievanceNumber,
          category: dto.category,
          subject: dto.subject,
        }),
      },
    });

    return created;
  }

  async forwardGrievanceToOfficial(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: ForwardGrievanceDto,
  ) {
    const existing = await this.prisma.constituencyGrievance.findFirst({
      where: { id, organizationId },
    });
    if (!existing) {
      throw new NotFoundException(`Grievance '${id}' not found.`);
    }

    const updated = await this.prisma.constituencyGrievance.update({
      where: { id },
      data: {
        departmentName: dto.departmentName,
        officialName: dto.officialName,
        officialDesignation: dto.officialDesignation ?? null,
        officialPhone: dto.officialPhone ?? null,
        officialRefNo: dto.officialRefNo ?? null,
        forwardedAt: new Date(),
        status: GrievanceStatus.FORWARDED_TO_OFFICIAL,
        handledById: user.id,
        handledByName: user.name || user.phone || "PR Desk",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "FORWARD_GRIEVANCE_TO_OFFICIAL",
        resource: "PrOfficeCrm",
        resourceId: id,
        diff: JSON.stringify({
          grievanceNumber: existing.grievanceNumber,
          departmentName: dto.departmentName,
          officialName: dto.officialName,
        }),
      },
    });

    return updated;
  }

  async resolveGrievance(
    organizationId: string,
    user: AuthenticatedUser,
    id: string,
    dto: ResolveGrievanceDto,
  ) {
    const [existing, org] = await Promise.all([
      this.prisma.constituencyGrievance.findFirst({
        where: { id, organizationId },
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, constituencyName: true },
      }),
    ]);

    if (!existing) {
      throw new NotFoundException(`Grievance '${id}' not found.`);
    }

    const now = new Date();
    const officeLabel = org?.constituencyName || org?.name || "Constituency PR Office";
    const smsText = dto.sendAutoNotification
      ? `Namaskar ${existing.citizenName}! Your grievance ${existing.grievanceNumber} (${existing.subject}) is RESOLVED: ${dto.resolutionSummary}. - ${officeLabel} PR Desk`
      : null;

    const updated = await this.prisma.constituencyGrievance.update({
      where: { id },
      data: {
        status: GrievanceStatus.RESOLVED,
        resolutionSummary: dto.resolutionSummary,
        resolvedAt: now,
        notifyChannel: dto.notifyChannel,
        autoSmsSent: dto.sendAutoNotification,
        smsNotificationText: smsText,
        smsSentAt: dto.sendAutoNotification ? now : null,
        handledById: user.id,
        handledByName: user.name || user.phone || "PR Desk",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        organizationId,
        action: "RESOLVE_GRIEVANCE_AUTO_SMS",
        resource: "PrOfficeCrm",
        resourceId: id,
        diff: JSON.stringify({
          grievanceNumber: existing.grievanceNumber,
          autoSmsSent: dto.sendAutoNotification,
          notifyChannel: dto.notifyChannel,
        }),
      },
    });

    return updated;
  }
}
