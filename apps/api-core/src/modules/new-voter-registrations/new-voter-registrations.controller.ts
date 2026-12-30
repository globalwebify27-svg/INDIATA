import { StorageService, MultipartFile } from "../storage/storage.service";
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { existsSync, readFileSync } from "fs";
import { basename, extname, join } from "path";
import { AuthenticatedUser, UserRole } from "@rajtantra/common-types";
import { z } from "zod";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { NewVoterRegistrationsService } from "./new-voter-registrations.service";

const Form6QuerySchema = z.object({
  search: z.string().trim().optional(),
  source: z.string().trim().optional(),
  gender: z.string().trim().optional(),
  dateRange: z.string().trim().optional(),
  status: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const UpsertForm6Schema = z.object({
  id: z.string().trim().optional(),
  status: z.enum(["DRAFT", "SUBMITTED", "REVIEWED"]).default("SUBMITTED"),
  firstNameEn: z.string().trim().default(""),
  middleNameEn: z.string().trim().optional(),
  lastNameEn: z.string().trim().default(""),
  firstNameLocal: z.string().trim().optional(),
  middleNameLocal: z.string().trim().optional(),
  lastNameLocal: z.string().trim().optional(),
  relativeType: z.string().trim().default("Father"),
  relativeName: z.string().trim().default(""),
  dob: z.string().trim().default(""),
  birthVillage: z.string().trim().optional(),
  birthDistrict: z.string().trim().optional(),
  birthState: z.string().trim().optional(),
  gender: z.string().trim().default("Male"),
  mobile: z.string().trim().default(""),
  email: z.string().trim().optional(),
  contactBelongsTo: z.string().trim().default("Self"),
  houseNo: z.string().trim().optional(),
  streetLocality: z.string().trim().optional(),
  townVillage: z.string().trim().optional(),
  pincode: z.string().trim().optional(),
  addressDistrict: z.string().trim().optional(),
  addressState: z.string().trim().optional(),
  residingSinceMonth: z.string().trim().optional(),
  residingSinceYear: z.string().trim().optional(),
  hasAadhaar: z.boolean().default(true),
  aadhaarMasked: z.string().trim().optional(),
  hasDisability: z.boolean().default(false),
  disabilityCategory: z.string().trim().optional(),
  disabilityPercentage: z.coerce.number().min(0).max(100).nullable().optional(),
  familyMemberName: z.string().trim().optional(),
  familyMemberEpic: z.string().trim().optional(),
  photoFileName: z.string().trim().optional(),
  photoUrl: z.string().trim().max(500).optional(),
  ageProofType: z.string().trim().optional(),
  ageProofFileName: z.string().trim().optional(),
  ageProofUrl: z.string().trim().max(500).optional(),
  addressProofType: z.string().trim().optional(),
  addressProofFileName: z.string().trim().optional(),
  addressProofUrl: z.string().trim().max(500).optional(),
});

@Controller("new-voter-registrations")
export class NewVoterRegistrationsController {
  constructor(private readonly service: NewVoterRegistrationsService, @Optional() private readonly storage: StorageService = new StorageService()) {}

  private async saveDocument(org: string, file: MultipartFile | undefined, docType?: string) {
    if (!file || file.size > 5 * 1024 * 1024 || !["image/webp", "image/png", "image/jpeg", "image/jpg", ...(docType === "photo" ? [] : ["application/pdf"])].includes(file.mimetype)) {
      throw new BadRequestException("Choose a supported document under 5 MB.");
    }
    const stored = await this.storage.upload(file, `orgs/${org}/form6`);
    const url = this.service.signDocumentUrl(org, basename(stored.key));
    return { url, storagePath: stored.key, fileName: stored.mimeType === "image/webp" ? file.originalname.replace(/\.[^.]+$/, "") + ".webp" : file.originalname };
  }

  @Get("documents/:orgId/:fileName")
  @Public()
  async getProtectedDocument(
    @Param("orgId") orgId: string,
    @Param("fileName") fileName: string,
    @Query("exp") exp: string | undefined,
    @Query("sig") sig: string | undefined,
    @Res() res: Response,
  ) {
    if (!this.service.verifyDocumentAccess(orgId, fileName, exp, sig)) {
      throw new ForbiddenException(
        "Unauthorized or expired document access link.",
      );
    }

    const safeOrg = orgId.replace(/[^a-z0-9_-]/gi, "");
    const safeFile = basename(fileName);
    const fullPath = join(process.cwd(), "uploads", "form6", safeOrg, safeFile);
    const scope = `orgs/${safeOrg}/form6`;
    const buffer = existsSync(fullPath) ? readFileSync(fullPath) : await this.storage.privateContent(scope, this.storage.folder(scope) + "/" + safeFile);

    const ext = extname(safeFile).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".webp" ? "image/webp" : ext === ".png"
          ? "image/png"
          : "image/jpeg";

    res.setHeader("Content-Type", contentType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${safeFile}"`,
    );
    res.send(buffer);
  }

  @Post("upload")
  @UseGuards(TenantIsolationGuard)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async uploadDocument(
    @TenantId() tenantId: string,
    @Query("docType") docType: string | undefined,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    return this.saveDocument(tenantId, file, docType);
  }

  @Post("public/:code/upload")
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  @HttpCode(HttpStatus.CREATED)
  async uploadPublicDocument(
    @Param("code") code: string,
    @Query("docType") docType: string | undefined,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    const org = await this.service.getPublicContext(code);
    return this.saveDocument(org.id, file, docType);
  }

  @Get("share-link")
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getShareLink(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.ensureRegistrationCode(tenantId, user);
  }

  @Get("public/:code")
  @Public()
  @HttpCode(HttpStatus.OK)
  async getPublicContext(@Param("code") code: string) {
    return this.service.getPublicContext(code);
  }

  @Post("public/:code")
  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  async submitPublic(
    @Param("code") code: string,
    @Body(new ZodValidationPipe(UpsertForm6Schema))
    dto: z.infer<typeof UpsertForm6Schema>,
  ) {
    return this.service.submitPublic(code, dto);
  }

  @Get()
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async list(
    @TenantId() tenantId: string,
    @Query(new ZodValidationPipe(Form6QuerySchema))
    query: z.infer<typeof Form6QuerySchema>,
  ) {
    return this.service.listAndStats(tenantId, query);
  }

  @Post()
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async create(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpsertForm6Schema))
    dto: z.infer<typeof UpsertForm6Schema>,
  ) {
    const isKaryakarta = user.role === UserRole.KARYAKARTA;
    const effectiveDto = isKaryakarta
      ? { ...dto, id: undefined, status: "SUBMITTED" as const }
      : dto;
    return this.service.createOrSave(
      tenantId,
      "MANUAL",
      effectiveDto,
      user.id,
      undefined,
      { strictForm6: isKaryakarta },
    );
  }

  @Get(":id")
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async findOne(@TenantId() tenantId: string, @Param("id") id: string) {
    return this.service.findOne(tenantId, id);
  }
}
