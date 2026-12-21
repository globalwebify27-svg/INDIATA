import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { randomUUID } from "node:crypto";
import { extname, join } from "path";
import { DistributorService } from "./distributor.service";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  UploadedKycFilePayload,
  validateAndSaveKycFile,
} from "../../common/utils/distributor-kyc.util";
import {
  UserRole,
  AuthenticatedUser,
  QueryTransactionsDto,
  QueryTransactionsDtoSchema,
  RecordTransactionDto,
  RecordTransactionDtoSchema,
  QueryPayoutsDto,
  QueryPayoutsDtoSchema,
  RequestPayoutDto,
  RequestPayoutDtoSchema,
  QueryCandidatesDto,
  QueryCandidatesDtoSchema,
  OnboardCandidateDto,
  OnboardCandidateDtoSchema,
  QueryEnquiriesDto,
  QueryEnquiriesDtoSchema,
  CreateEnquiryDto,
  CreateEnquiryDtoSchema,
  UpdateBankDetailsDto,
  UpdateBankDetailsDtoSchema,
  UpdateCandidatePermissionsDto,
  UpdateCandidatePermissionsDtoSchema,
  ResubmitDistributorKycDto,
  ResubmitDistributorKycDtoSchema,
} from "@rajtantra/common-types";

@Controller("distributor")
@Roles(UserRole.SUPER_ADMIN, UserRole.DISTRIBUTOR)
export class DistributorController {
  constructor(private readonly distributorService: DistributorService) {}

  /**
   * 1. Commercial Ledger Summary & Earnings Telemetry
   */
  @Get("ledger/summary")
  @HttpCode(HttpStatus.OK)
  async getLedgerSummary(@CurrentUser() user: AuthenticatedUser) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getLedgerSummary(distributor.id);
  }

  /**
   * 2. Financial Transactions Ledger
   */
  @Get("ledger/transactions")
  @HttpCode(HttpStatus.OK)
  async getTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryTransactionsDtoSchema)) query: QueryTransactionsDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getTransactions(distributor.id, query);
  }

  @Post("ledger/transactions")
  @HttpCode(HttpStatus.CREATED)
  async recordTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RecordTransactionDtoSchema)) dto: RecordTransactionDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.recordTransaction(distributor.id, dto);
  }

  /**
   * 3. Commission Payout Withdrawal Requests & Settlement History
   */
  @Get("payouts")
  @HttpCode(HttpStatus.OK)
  async getPayouts(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryPayoutsDtoSchema)) query: QueryPayoutsDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getPayouts(distributor.id, query);
  }

  @Post("payouts/request")
  @HttpCode(HttpStatus.CREATED)
  async requestPayout(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RequestPayoutDtoSchema)) dto: RequestPayoutDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.requestPayout(distributor.id, dto);
  }

  /**
   * 4. Managed Candidate Organizations (Scoped Sub-Tenants)
   */
  @Get("candidates")
  @HttpCode(HttpStatus.OK)
  async getCandidates(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryCandidatesDtoSchema)) query: QueryCandidatesDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getCandidates(distributor.id, query);
  }

  @Get("candidates/:id")
  @HttpCode(HttpStatus.OK)
  async getCandidateById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getCandidateById(distributor.id, id);
  }

  @Patch("candidates/:id/permissions")
  @HttpCode(HttpStatus.OK)
  async updateCandidatePermissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateCandidatePermissionsDtoSchema))
    dto: UpdateCandidatePermissionsDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.updateCandidatePermissions(distributor.id, id, dto);
  }

  @Post("candidates")
  @HttpCode(HttpStatus.CREATED)
  async onboardCandidate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(OnboardCandidateDtoSchema)) dto: OnboardCandidateDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.onboardCandidate(distributor.id, dto);
  }

  /**
   * Upload a white-label branding asset (Splash, App Icon, WhatsApp Splash, Printer Splash B&W)
   * scoped under the authenticated distributor's folder.
   */
  @Post("uploads/branding")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor("file"))
  async uploadBrandingAsset(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    if (!file) {
      throw new BadRequestException("No branding image uploaded.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new BadRequestException("Image exceeds maximum 5 MB size limit.");
    }

    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException("Only PNG, JPG, or WEBP branding images are allowed.");
    }

    if (!this.hasValidBrandingImageSignature(file.buffer, file.mimetype)) {
      throw new BadRequestException("Uploaded image content does not match its declared file type.");
    }

    const safeDistributorId = distributor.id.replace(/[^a-z0-9_-]/gi, "");
    const dir = join(process.cwd(), "uploads", "branding", safeDistributorId);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    const extByMime: Record<string, string> = {
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/jpg": ".jpg",
      "image/webp": ".webp",
    };
    const ext = extname(file.originalname).toLowerCase() || extByMime[file.mimetype] || ".png";
    const safeExt = [".png", ".jpg", ".jpeg", ".webp"].includes(ext) ? ext : extByMime[file.mimetype] || ".png";
    const storedName = `${randomUUID()}${safeExt}`;
    writeFileSync(join(dir, storedName), file.buffer);

    return {
      url: `/uploads/branding/${safeDistributorId}/${storedName}`,
      fileName: file.originalname,
    };
  }

  private hasValidBrandingImageSignature(buffer: Buffer, mimetype: string): boolean {
    if (!buffer || buffer.length < 12) return false;
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";

    if (mimetype === "image/png") return isPng;
    if (mimetype === "image/jpeg" || mimetype === "image/jpg") return isJpeg;
    if (mimetype === "image/webp") return isWebp;
    return false;
  }

  /**
   * 5. Enquiries & Prospective Candidate Leads
   */
  @Get("enquiries")
  @HttpCode(HttpStatus.OK)
  async getEnquiries(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryEnquiriesDtoSchema)) query: QueryEnquiriesDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getEnquiries(distributor.id, query);
  }

  @Post("enquiries")
  @HttpCode(HttpStatus.CREATED)
  async createEnquiry(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateEnquiryDtoSchema)) dto: CreateEnquiryDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.createEnquiry(distributor.id, dto);
  }

  /**
   * 6. Distributor Profile & Bank Settlements
   */
  @Get("profile")
  @HttpCode(HttpStatus.OK)
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.getProfile(distributor.id);
  }

  @Patch("profile/bank-details")
  @HttpCode(HttpStatus.OK)
  async updateBankDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateBankDetailsDtoSchema)) dto: UpdateBankDetailsDto,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user);
    return this.distributorService.updateBankDetails(distributor.id, dto);
  }

  /**
   * 7. Scoped Self-Registered Distributor Onboarding & KYC Resubmission
   */
  @Get("onboarding/status")
  @HttpCode(HttpStatus.OK)
  async getOnboardingStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.distributorService.getOnboardingStatus(user);
  }

  @Post("onboarding/upload-kyc")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @HttpCode(HttpStatus.CREATED)
  async uploadResubmitKycFile(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedKycFilePayload | undefined,
  ) {
    const dist = await this.distributorService.resolveDistributorOnboardingRecord(user);
    return validateAndSaveKycFile(file, dist.id);
  }

  @Patch("onboarding/resubmit")
  @HttpCode(HttpStatus.OK)
  async resubmitFlaggedKyc(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ResubmitDistributorKycDtoSchema))
    dto: ResubmitDistributorKycDto,
  ) {
    return this.distributorService.resubmitFlaggedKyc(user, dto);
  }
}
