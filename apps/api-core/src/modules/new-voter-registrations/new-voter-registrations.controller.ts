import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "crypto";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { extname, join } from "path";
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
  constructor(private readonly service: NewVoterRegistrationsService) {}

  private saveUploadedFileToLocal(
    folderKey: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    if (!file) {
      throw new BadRequestException("No file uploaded.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException("File exceeds maximum 5 MB size limit.");
    }
    const allowed = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "application/pdf",
    ];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException("Only JPG, PNG, or PDF files are allowed.");
    }

    const safeFolder = folderKey.replace(/[^a-z0-9_-]/gi, "");
    const dir = join(process.cwd(), "uploads", "form6", safeFolder);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    const ext = extname(file.originalname) || (file.mimetype === "application/pdf" ? ".pdf" : ".png");
    const storedName = `${randomUUID()}${ext.toLowerCase()}`;
    writeFileSync(join(dir, storedName), file.buffer);

    return {
      url: `/uploads/form6/${safeFolder}/${storedName}`,
      fileName: file.originalname,
    };
  }

  @Post("upload")
  @UseGuards(TenantIsolationGuard)
  @UseInterceptors(FileInterceptor("file"))
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async uploadDocument(
    @TenantId() tenantId: string,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    return this.saveUploadedFileToLocal(tenantId, file);
  }

  @Post("public/:code/upload")
  @Public()
  @UseInterceptors(FileInterceptor("file"))
  @HttpCode(HttpStatus.CREATED)
  async uploadPublicDocument(
    @Param("code") code: string,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    const org = await this.service.getPublicContext(code);
    return this.saveUploadedFileToLocal(org.id, file);
  }

  @Get("share-link")
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getShareLink(@TenantId() tenantId: string) {
    return this.service.ensureRegistrationCode(tenantId);
  }

  @Get("public/:code")
  @Public()
  @HttpCode(HttpStatus.OK)
  async getPublicContext(@Param("code") code: string) {
    return this.service.getPublicContext(code);
  }

  @Post("public/:code")
  @Public()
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
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async create(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpsertForm6Schema))
    dto: z.infer<typeof UpsertForm6Schema>,
  ) {
    return this.service.createOrSave(tenantId, "MANUAL", dto, user.id);
  }

  @Get(":id")
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async findOne(@TenantId() tenantId: string, @Param("id") id: string) {
    return this.service.findOne(tenantId, id);
  }
}
