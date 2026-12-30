import { Optional } from "@nestjs/common";
import { StorageService } from "../storage/storage.service";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { env } from "../../config/env.config";
import { PrismaService } from "../../prisma/prisma.service";

export interface UpsertForm6Input {
  id?: string;
  status?: "DRAFT" | "SUBMITTED" | "REVIEWED";
  firstNameEn: string;
  middleNameEn?: string;
  lastNameEn: string;
  firstNameLocal?: string;
  middleNameLocal?: string;
  lastNameLocal?: string;
  relativeType: string;
  relativeName: string;
  dob: string;
  birthVillage?: string;
  birthDistrict?: string;
  birthState?: string;
  gender: string;
  mobile: string;
  email?: string;
  contactBelongsTo?: string;
  houseNo?: string;
  streetLocality?: string;
  townVillage?: string;
  pincode?: string;
  addressDistrict?: string;
  addressState?: string;
  residingSinceMonth?: string;
  residingSinceYear?: string;
  hasAadhaar?: boolean;
  aadhaarMasked?: string;
  hasDisability?: boolean;
  disabilityCategory?: string;
  disabilityPercentage?: number | null;
  familyMemberName?: string;
  familyMemberEpic?: string;
  photoFileName?: string;
  photoUrl?: string;
  ageProofType?: string;
  ageProofFileName?: string;
  ageProofUrl?: string;
  addressProofType?: string;
  addressProofFileName?: string;
  addressProofUrl?: string;
}

export interface Form6QueryInput {
  search?: string;
  source?: string;
  gender?: string;
  dateRange?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export function calculateAgeFromDob(dob: string): number {
  if (!dob) return 0;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

@Injectable()
export class NewVoterRegistrationsService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly storage: StorageService = new StorageService()) {}

  private getSafeFolderKey(organizationId: string): string {
    return organizationId.replace(/[^a-z0-9_-]/gi, "");
  }

  signDocumentUrl(
    organizationId: string,
    fileName: string,
    ttlMs = 2 * 60 * 60 * 1000,
  ): string {
    const safeOrg = this.getSafeFolderKey(organizationId);
    const safeFile = fileName.replace(/[^a-z0-9._-]/gi, "");
    const exp = Date.now() + ttlMs;
    const sig = createHmac("sha256", env.JWT_ACCESS_SECRET)
      .update(`${safeOrg}/${safeFile}:${exp}`)
      .digest("hex");
    const prefix = env.API_PREFIX.startsWith("/")
      ? env.API_PREFIX
      : `/${env.API_PREFIX}`;
    return `${prefix}/new-voter-registrations/documents/${safeOrg}/${safeFile}?exp=${exp}&sig=${sig}`;
  }

  verifyDocumentAccess(orgId: string, fileName: string, expRaw?: string, sigRaw?: string): boolean {
    if (!/^[a-z0-9_-]+$/i.test(orgId) || !/^[a-f0-9-]+\.(jpg|jpeg|png|webp|pdf)$/i.test(fileName)) {
      return false;
    }
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || exp < Date.now() || !sigRaw || !/^[a-f0-9]{64}$/i.test(sigRaw)) {
      return false;
    }
    const expected = createHmac("sha256", env.JWT_ACCESS_SECRET)
      .update(`${orgId}/${fileName}:${exp}`)
      .digest("hex");
    try {
      return timingSafeEqual(
        Buffer.from(sigRaw.toLowerCase(), "hex"),
        Buffer.from(expected.toLowerCase(), "hex"),
      );
    } catch {
      return false;
    }
  }

  private normalizeAndValidateDocumentUrl(
    organizationId: string,
    rawUrl?: string | null,
  ): string | null {
    if (!rawUrl || !rawUrl.trim()) return null;
    const trimmed = rawUrl.trim();
    const safeOrg = this.getSafeFolderKey(organizationId);

    const folder = this.storage.folder(`orgs/${safeOrg}/form6`) + "/";
    if (trimmed.startsWith(folder) && /^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/.test(trimmed.slice(folder.length))) return trimmed;

    // Match signed API document route: /api/v1/new-voter-registrations/documents/:orgId/:fileName?...
    const docRouteMatch = trimmed.match(
      /\/new-voter-registrations\/documents\/([a-z0-9_-]+)\/([a-z0-9._-]+)(?:\?.*)?$/i,
    );
    if (docRouteMatch) {
      const urlOrg = docRouteMatch[1]!;
      const fileName = docRouteMatch[2]!;
      if (urlOrg !== safeOrg || fileName.includes("..")) {
        throw new ForbiddenException(
          "Cross-tenant or invalid Form 6 document reference.",
        );
      }
      return `/uploads/form6/${safeOrg}/${fileName}`;
    }

    // Match canonical local storage path: /uploads/form6/:orgId/:fileName
    const localPathMatch = trimmed.match(
      /^\/uploads\/form6\/([a-z0-9_-]+)\/([a-z0-9._-]+)$/i,
    );
    if (localPathMatch) {
      const urlOrg = localPathMatch[1]!;
      const fileName = localPathMatch[2]!;
      if (urlOrg !== safeOrg || fileName.includes("..")) {
        throw new ForbiddenException(
          "Cross-tenant or invalid Form 6 document reference.",
        );
      }
      return trimmed;
    }

    throw new BadRequestException("Invalid Form 6 document URL.");
  }

  private signRecordDocumentUrls<
    T extends {
      organizationId: string;
      photoUrl?: string | null;
      ageProofUrl?: string | null;
      addressProofUrl?: string | null;
    },
  >(record: T): T {
    const signIfLocal = (raw?: string | null): string | null => {
      if (!raw) return null;
      const m = raw.match(/^\/uploads\/form6\/([a-z0-9_-]+)\/([a-z0-9._-]+)$/i);
      if (!m) {
        const folder = this.storage.folder(`orgs/${record.organizationId}/form6`) + "/";
        return raw.startsWith(folder) ? this.signDocumentUrl(record.organizationId, raw.slice(folder.length)) : null;
      }
      return m[1] === record.organizationId ? this.signDocumentUrl(m[1]!, m[2]!) : null;
    };

    return {
      ...record,
      photoUrl: signIfLocal(record.photoUrl),
      ageProofUrl: signIfLocal(record.ageProofUrl),
      addressProofUrl: signIfLocal(record.addressProofUrl),
    };
  }

  private maskAadhaar(raw?: string | null, hasAadhaar = true): string | null {
    if (!hasAadhaar || !raw) return null;
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 4) return raw;
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }

  private generateApplicationNo(): string {
    const year = new Date().getFullYear();
    const rand = randomInt(100000, 1000000);
    return `F6-${year}-${rand}`;
  }

  async ensureRegistrationCode(
    organizationId: string,
    user?: { id: string; role: string; name?: string },
  ): Promise<{
    code: string;
    organizationName: string;
    constituencyName: string;
    karyakartaName?: string;
  }> {
    const isKaryakarta = user?.role === "KARYAKARTA" && Boolean(user.id);

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        constituencyName: true,
      },
    });

    if (!org) {
      throw new NotFoundException("Candidate organization not found.");
    }

    if (isKaryakarta && user) {
      const existingKaryakartaLink =
        await this.prisma.karyakartaVoterRegistrationLink.findUnique({
          where: { userId: user.id },
          select: { code: true, organizationId: true },
        });

      if (
        existingKaryakartaLink?.code &&
        existingKaryakartaLink.organizationId === org.id
      ) {
        return {
          code: existingKaryakartaLink.code,
          organizationName: org.name,
          constituencyName: org.constituencyName,
          karyakartaName: user.name,
        };
      }

      const handle = (user.name || "karyakarta")
        .replace(/[^a-z0-9]/gi, "")
        .toLowerCase()
        .slice(0, 14) || "cadre";
      const code = `${handle}-${randomBytes(4).toString("hex")}`;

      if (existingKaryakartaLink) {
        await this.prisma.karyakartaVoterRegistrationLink.update({
          where: { userId: user.id },
          data: { organizationId: org.id, code },
        });
      } else {
        await this.prisma.karyakartaVoterRegistrationLink.create({
          data: {
            organizationId: org.id,
            userId: user.id,
            code,
          },
        });
      }

      return {
        code,
        organizationName: org.name,
        constituencyName: org.constituencyName,
        karyakartaName: user.name,
      };
    }

    const existingLink = await this.prisma.newVoterRegistrationLink.findUnique({
      where: { organizationId },
      select: { code: true },
    });

    if (existingLink?.code) {
      return {
        code: existingLink.code,
        organizationName: org.name,
        constituencyName: org.constituencyName,
      };
    }

    const baseSlug = (org.slug || "cand")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase()
      .slice(0, 12);
    const code = `${baseSlug}-${randomBytes(4).toString("hex")}`;

    await this.prisma.newVoterRegistrationLink.create({
      data: {
        organizationId: org.id,
        code,
      },
    });

    return {
      code,
      organizationName: org.name,
      constituencyName: org.constituencyName,
    };
  }

  private async resolvePublicLink(code: string) {
    const orgLink = await this.prisma.newVoterRegistrationLink.findUnique({
      where: { code },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            constituencyName: true,
            state: true,
            district: true,
            electionType: true,
          },
        },
      },
    });

    if (orgLink?.organization) {
      return {
        organization: orgLink.organization,
        code: orgLink.code,
        referredByUserId: undefined as string | undefined,
      };
    }

    const karyakartaLink =
      await this.prisma.karyakartaVoterRegistrationLink.findUnique({
        where: { code },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              constituencyName: true,
              state: true,
              district: true,
              electionType: true,
            },
          },
        },
      });

    if (karyakartaLink?.organization) {
      return {
        organization: karyakartaLink.organization,
        code: karyakartaLink.code,
        referredByUserId: karyakartaLink.userId,
      };
    }

    throw new NotFoundException("Invalid or expired Form 6 registration link.");
  }

  async getPublicContext(code: string) {
    const resolved = await this.resolvePublicLink(code);

    return {
      ...resolved.organization,
      voterRegistrationCode: resolved.code,
    };
  }

  async listAndStats(organizationId: string, query: Form6QueryInput) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const skip = (page - 1) * limit;

    const where: Record<string, any> = { organizationId };

    if (query.source && query.source !== "ALL") {
      where.source = query.source;
    }
    if (query.gender && query.gender !== "ALL") {
      where.gender = query.gender;
    }
    if (query.status && query.status !== "ALL") {
      where.status = query.status;
    } else {
      where.status = { not: "ARCHIVED" };
    }

    if (query.dateRange && query.dateRange !== "ALL") {
      const now = new Date();
      let from: Date | null = null;
      if (query.dateRange === "7D") {
        from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (query.dateRange === "30D") {
        from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      } else if (query.dateRange === "THIS_MONTH") {
        from = new Date(now.getFullYear(), now.getMonth(), 1);
      }
      if (from) {
        where.submittedAt = { gte: from };
      }
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { firstNameEn: { contains: term } },
        { lastNameEn: { contains: term } },
        { mobile: { contains: term } },
        { applicationNo: { contains: term } },
        { familyMemberEpic: { contains: term } },
      ];
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      filteredTotal,
      items,
      totalSubmitted,
      viaLinkCount,
      manualCount,
      thisMonthCount,
      todayCount,
      shareInfo,
    ] = await Promise.all([
      this.prisma.newVoterRegistration.count({ where }),
      this.prisma.newVoterRegistration.findMany({
        where,
        orderBy: { submittedAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.newVoterRegistration.count({
        where: { organizationId, status: { not: "DRAFT" } },
      }),
      this.prisma.newVoterRegistration.count({
        where: { organizationId, source: "LINK", status: { not: "DRAFT" } },
      }),
      this.prisma.newVoterRegistration.count({
        where: { organizationId, source: "MANUAL", status: { not: "DRAFT" } },
      }),
      this.prisma.newVoterRegistration.count({
        where: {
          organizationId,
          status: { not: "DRAFT" },
          submittedAt: { gte: monthStart },
        },
      }),
      this.prisma.newVoterRegistration.count({
        where: {
          organizationId,
          status: { not: "DRAFT" },
          submittedAt: { gte: dayStart },
        },
      }),
      this.ensureRegistrationCode(organizationId),
    ]);

    const viaLinkPercentage =
      totalSubmitted > 0 ? Math.round((viaLinkCount / totalSubmitted) * 100) : 0;

    return {
      items: items.map((item) => this.signRecordDocumentUrls(item)),
      meta: {
        total: filteredTotal,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
      },
      kpis: {
        totalNewVoters: totalSubmitted,
        viaLinkCount,
        viaLinkPercentage,
        manualCount,
        thisMonthCount,
        todayCount,
      },
      shareCode: shareInfo.code,
    };
  }

  private validateSubmittedRegistration(
    dto: UpsertForm6Input,
    options?: { strictForm6?: boolean },
  ) {
    if (!dto.firstNameEn?.trim() || !dto.lastNameEn?.trim()) {
      throw new BadRequestException("Applicant first name and surname are required.");
    }
    if (!dto.relativeName?.trim()) {
      throw new BadRequestException("Relative name is required.");
    }
    const age = calculateAgeFromDob(dto.dob);
    if (age < 18) {
      throw new BadRequestException("Applicant must be at least 18 years old for Form 6.");
    }
    const mobileDigits = (dto.mobile || "").replace(/\D/g, "");
    const normalizedMobile =
      mobileDigits.length === 12 && mobileDigits.startsWith("91")
        ? mobileDigits.slice(2)
        : mobileDigits;
    if (!/^\d{10}$/.test(normalizedMobile)) {
      throw new BadRequestException("Please enter a valid 10-digit mobile number.");
    }
    if (
      dto.email?.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.email.trim())
    ) {
      throw new BadRequestException("Please enter a valid email address.");
    }

    if (dto.hasAadhaar !== false && dto.aadhaarMasked?.trim()) {
      const rawAadhaar = dto.aadhaarMasked.trim();
      const digits = rawAadhaar.replace(/\D/g, "");
      const isAlreadyMasked = /^XXXX-XXXX-\d{4}$/i.test(rawAadhaar);
      if (!isAlreadyMasked && (!/^\d{12}$/.test(digits) || /^(\d)\1{11}$/.test(digits))) {
        throw new BadRequestException(
          "Please enter a valid 12-digit Aadhaar number.",
        );
      }
    }

    if (options?.strictForm6) {
      if (!dto.houseNo?.trim() || !dto.townVillage?.trim()) {
        throw new BadRequestException(
          "House/Flat No. and Town/Village are required.",
        );
      }
      if (!dto.pincode?.trim() || !/^\d{6}$/.test(dto.pincode.trim())) {
        throw new BadRequestException("Please enter a valid 6-digit PIN Code.");
      }
      if (!dto.photoUrl?.trim() || !dto.photoFileName?.trim()) {
        throw new BadRequestException(
          "Passport-size photograph upload is required before submission.",
        );
      }
      if (
        !dto.ageProofType?.trim() ||
        !dto.ageProofUrl?.trim() ||
        !dto.ageProofFileName?.trim()
      ) {
        throw new BadRequestException(
          "Proof of Age document upload is required before submission.",
        );
      }
      if (
        !dto.addressProofType?.trim() ||
        !dto.addressProofUrl?.trim() ||
        !dto.addressProofFileName?.trim()
      ) {
        throw new BadRequestException(
          "Proof of Address document upload is required before submission.",
        );
      }
    }
  }

  async createOrSave(
    organizationId: string,
    source: "MANUAL" | "LINK",
    dto: UpsertForm6Input,
    submittedByUserId?: string,
    registrationLinkCode?: string,
    options?: { strictForm6?: boolean },
  ) {
    const status = dto.status || "SUBMITTED";
    if (status !== "DRAFT") {
      this.validateSubmittedRegistration(dto, options);
    }

    const hasAadhaar = dto.hasAadhaar ?? true;
    const aadhaarMasked = this.maskAadhaar(dto.aadhaarMasked, hasAadhaar);
    const normalizedPhotoUrl = this.normalizeAndValidateDocumentUrl(
      organizationId,
      dto.photoUrl,
    );
    const normalizedAgeProofUrl = this.normalizeAndValidateDocumentUrl(
      organizationId,
      dto.ageProofUrl,
    );
    const normalizedAddressProofUrl = this.normalizeAndValidateDocumentUrl(
      organizationId,
      dto.addressProofUrl,
    );

    if (dto.id) {
      const existing = await this.prisma.newVoterRegistration.findFirst({
        where: { id: dto.id, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Registration record not found.");
      }
      return this.prisma.newVoterRegistration.update({
        where: { id: existing.id },
        data: {
          status,
          firstNameEn: dto.firstNameEn.trim(),
          middleNameEn: dto.middleNameEn?.trim() || null,
          lastNameEn: dto.lastNameEn.trim(),
          firstNameLocal: dto.firstNameLocal?.trim() || null,
          middleNameLocal: dto.middleNameLocal?.trim() || null,
          lastNameLocal: dto.lastNameLocal?.trim() || null,
          relativeType: dto.relativeType || "Father",
          relativeName: dto.relativeName.trim(),
          dob: dto.dob,
          birthVillage: dto.birthVillage?.trim() || null,
          birthDistrict: dto.birthDistrict?.trim() || null,
          birthState: dto.birthState?.trim() || null,
          gender: dto.gender || "Male",
          mobile: dto.mobile.trim(),
          email: dto.email?.trim() || null,
          contactBelongsTo: dto.contactBelongsTo || "Self",
          houseNo: dto.houseNo?.trim() || null,
          streetLocality: dto.streetLocality?.trim() || null,
          townVillage: dto.townVillage?.trim() || null,
          pincode: dto.pincode?.trim() || null,
          addressDistrict: dto.addressDistrict?.trim() || null,
          addressState: dto.addressState?.trim() || null,
          residingSinceMonth: dto.residingSinceMonth || null,
          residingSinceYear: dto.residingSinceYear || null,
          hasAadhaar,
          aadhaarMasked,
          hasDisability: Boolean(dto.hasDisability),
          disabilityCategory: dto.hasDisability ? dto.disabilityCategory || null : null,
          disabilityPercentage: dto.hasDisability
            ? dto.disabilityPercentage ?? null
            : null,
          familyMemberName: dto.familyMemberName?.trim() || null,
          familyMemberEpic: dto.familyMemberEpic?.trim() || null,
          photoFileName: dto.photoFileName || null,
          photoUrl: normalizedPhotoUrl,
          ageProofType: dto.ageProofType || null,
          ageProofFileName: dto.ageProofFileName || null,
          ageProofUrl: normalizedAgeProofUrl,
          addressProofType: dto.addressProofType || null,
          addressProofFileName: dto.addressProofFileName || null,
          addressProofUrl: normalizedAddressProofUrl,
          ...(status !== "DRAFT" ? { submittedAt: new Date() } : {}),
        },
      });
    }

    const createPayload = {
      organizationId,
      source,
      status,
      submittedByUserId: submittedByUserId || null,
      registrationLinkCode: registrationLinkCode || null,
      firstNameEn: dto.firstNameEn.trim() || "Draft",
      middleNameEn: dto.middleNameEn?.trim() || null,
      lastNameEn: dto.lastNameEn.trim() || "Applicant",
      firstNameLocal: dto.firstNameLocal?.trim() || null,
      middleNameLocal: dto.middleNameLocal?.trim() || null,
      lastNameLocal: dto.lastNameLocal?.trim() || null,
      relativeType: dto.relativeType || "Father",
      relativeName: dto.relativeName?.trim() || "",
      dob: dto.dob || "",
      birthVillage: dto.birthVillage?.trim() || null,
      birthDistrict: dto.birthDistrict?.trim() || null,
      birthState: dto.birthState?.trim() || null,
      gender: dto.gender || "Male",
      mobile: dto.mobile?.trim() || "",
      email: dto.email?.trim() || null,
      contactBelongsTo: dto.contactBelongsTo || "Self",
      houseNo: dto.houseNo?.trim() || null,
      streetLocality: dto.streetLocality?.trim() || null,
      townVillage: dto.townVillage?.trim() || null,
      pincode: dto.pincode?.trim() || null,
      addressDistrict: dto.addressDistrict?.trim() || null,
      addressState: dto.addressState?.trim() || null,
      residingSinceMonth: dto.residingSinceMonth || null,
      residingSinceYear: dto.residingSinceYear || null,
      hasAadhaar,
      aadhaarMasked,
      hasDisability: Boolean(dto.hasDisability),
      disabilityCategory: dto.hasDisability
        ? dto.disabilityCategory || null
        : null,
      disabilityPercentage: dto.hasDisability
        ? dto.disabilityPercentage ?? null
        : null,
      familyMemberName: dto.familyMemberName?.trim() || null,
      familyMemberEpic: dto.familyMemberEpic?.trim() || null,
      photoFileName: dto.photoFileName || null,
      photoUrl: normalizedPhotoUrl,
      ageProofType: dto.ageProofType || null,
      ageProofFileName: dto.ageProofFileName || null,
      ageProofUrl: normalizedAgeProofUrl,
      addressProofType: dto.addressProofType || null,
      addressProofFileName: dto.addressProofFileName || null,
      addressProofUrl: normalizedAddressProofUrl,
    };

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.newVoterRegistration.create({
          data: {
            applicationNo: this.generateApplicationNo(),
            ...createPayload,
          },
        });
      } catch (err: any) {
        const isUniqueCollision =
          err?.code === "P2002" && attempt < 2;
        if (!isUniqueCollision) {
          throw err;
        }
      }
    }

    return this.prisma.newVoterRegistration.create({
      data: {
        applicationNo: this.generateApplicationNo(),
        ...createPayload,
      },
    });
  }

  async submitPublic(code: string, dto: UpsertForm6Input) {
    const resolved = await this.resolvePublicLink(code);
    return this.createOrSave(
      resolved.organization.id,
      "LINK",
      {
        ...dto,
        status: "SUBMITTED",
      },
      resolved.referredByUserId,
      resolved.code,
    );
  }

  async findOne(organizationId: string, id: string) {
    const rec = await this.prisma.newVoterRegistration.findFirst({
      where: { id, organizationId },
    });
    if (!rec) {
      throw new NotFoundException("Form 6 registration record not found.");
    }
    return this.signRecordDocumentUrls(rec);
  }
}
