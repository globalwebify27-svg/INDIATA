import { StorageService } from "../storage/storage.service";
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
import { Optional } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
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
  constructor(private readonly distributorService: DistributorService, @Optional() private readonly storage: StorageService = new StorageService()) {}

  /**
   * 1. Commercial Ledger Summary & Earnings Telemetry
   */
  @Get("ledger/summary")
  @HttpCode(HttpStatus.OK)
  async getLedgerSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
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
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getTransactions(distributor.id, query);
  }

  @Post("ledger/transactions")
  @HttpCode(HttpStatus.CREATED)
  async recordTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RecordTransactionDtoSchema)) dto: RecordTransactionDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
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
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getPayouts(distributor.id, query);
  }

  @Post("payouts/request")
  @HttpCode(HttpStatus.CREATED)
  async requestPayout(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RequestPayoutDtoSchema)) dto: RequestPayoutDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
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
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getCandidates(distributor.id, query);
  }

  @Get("candidates/:id")
  @HttpCode(HttpStatus.OK)
  async getCandidateById(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getCandidateById(distributor.id, id);
  }

  @Patch("candidates/:id/permissions")
  @HttpCode(HttpStatus.OK)
  async updateCandidatePermissions(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateCandidatePermissionsDtoSchema))
    dto: UpdateCandidatePermissionsDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.updateCandidatePermissions(distributor.id, id, dto);
  }

  @Post("candidates")
  @HttpCode(HttpStatus.CREATED)
  async onboardCandidate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(OnboardCandidateDtoSchema)) dto: OnboardCandidateDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.onboardCandidate(distributor.id, dto);
  }

  /**
   * Upload a white-label branding asset (Splash, App Icon, WhatsApp Splash, Printer Splash B&W)
   * scoped under the authenticated distributor's folder.
   */
  @Post("uploads/branding")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadBrandingAsset(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
    @Query("distributorId") distributorId?: string,
    @Body("preserveFormat") preserveFormat?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    if (!file || file.size > 5 * 1024 * 1024) throw new BadRequestException("Choose a branding image under 5 MB.");
    const stored = await this.storage.upload(file, `distributors/${distributor.id}/branding`, { preserveFormat: preserveFormat === "true" });
    return { ...stored, fileName: file.originalname };
  }

  /**
   * 5. Enquiries & Prospective Candidate Leads
   */
  @Get("enquiries")
  @HttpCode(HttpStatus.OK)
  async getEnquiries(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryEnquiriesDtoSchema)) query: QueryEnquiriesDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getEnquiries(distributor.id, query);
  }

  @Post("enquiries")
  @HttpCode(HttpStatus.CREATED)
  async createEnquiry(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateEnquiryDtoSchema)) dto: CreateEnquiryDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.createEnquiry(distributor.id, dto);
  }

  /**
   * 6. Distributor Profile & Bank Settlements
   */
  @Get("profile")
  @HttpCode(HttpStatus.OK)
  async getProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.getProfile(distributor.id);
  }

  @Patch("profile/bank-details")
  @HttpCode(HttpStatus.OK)
  async updateBankDetails(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateBankDetailsDtoSchema)) dto: UpdateBankDetailsDto,
    @Query("distributorId") distributorId?: string,
  ) {
    const distributor = await this.distributorService.resolveDistributor(user, distributorId);
    return this.distributorService.updateBankDetails(distributor.id, dto);
  }

  /**
   * 7. Scoped Self-Registered Distributor Onboarding & KYC Resubmission
   */
  @Get("onboarding/status")
  @HttpCode(HttpStatus.OK)
  async getOnboardingStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Query("distributorId") distributorId?: string,
  ) {
    return this.distributorService.getOnboardingStatus(user, distributorId);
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
    @Query("distributorId") distributorId?: string,
  ) {
    const dist = await this.distributorService.resolveDistributorOnboardingRecord(user, distributorId);
    return validateAndSaveKycFile(file, dist.id);
  }

  @Patch("onboarding/resubmit")
  @HttpCode(HttpStatus.OK)
  async resubmitFlaggedKyc(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ResubmitDistributorKycDtoSchema))
    dto: ResubmitDistributorKycDto,
    @Query("distributorId") distributorId?: string,
  ) {
    return this.distributorService.resubmitFlaggedKyc(user, dto, distributorId);
  }
}
