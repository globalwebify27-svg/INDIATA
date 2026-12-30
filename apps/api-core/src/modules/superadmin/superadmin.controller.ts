import { Optional } from "@nestjs/common";
import { StorageService } from "../storage/storage.service";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  AuthenticatedUser,
  ReviewDistributorApplicationDto,
  ReviewDistributorApplicationDtoSchema,
  UserRole,
} from "@rajtantra/common-types";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { SuperAdminService } from "./superadmin.service";

@Controller("superadmin")
@Roles(UserRole.SUPER_ADMIN)
export class SuperAdminController {
  constructor(private readonly superAdminService: SuperAdminService, @Optional() private readonly storage: StorageService = new StorageService()) {}

  @Get("dashboard")
  @HttpCode(HttpStatus.OK)
  async getDashboard() {
    return this.superAdminService.getDashboardOverview();
  }

  @Get("dashboard/command-overview")
  @HttpCode(HttpStatus.OK)
  async getCommandOverview() {
    return this.superAdminService.getCommandOverview();
  }

  @Get("dashboard/pending-approvals")
  @HttpCode(HttpStatus.OK)
  async getPendingApprovals() {
    return this.superAdminService.getPendingApprovals();
  }

  @Post("dashboard/pending-approvals")
  @HttpCode(HttpStatus.OK)
  async handlePendingApproval(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; action: "approve" | "reject" | "verify" },
  ) {
    return this.superAdminService.handlePendingApproval(user.id, body.id, body.action);
  }

  @Get("organizations")
  @HttpCode(HttpStatus.OK)
  async getOrganizations(
    @Query("status") status?: string,
    @Query("electionType") electionType?: string,
    @Query("search") search?: string,
  ) {
    return this.superAdminService.getOrganizations({ status, electionType, search });
  }

  @Post("organizations")
  @HttpCode(HttpStatus.CREATED)
  async addOrganization(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.createOrganization(user.id, body);
  }

  @Patch("organizations/:id")
  @HttpCode(HttpStatus.OK)
  async updateOrganization(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.updateOrganization(user.id, id, body);
  }

  @Patch("organizations/:id/status")
  @HttpCode(HttpStatus.OK)
  async updateOrganizationStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: { status: string; reason?: string },
  ) {
    return this.superAdminService.updateOrganizationStatus(
      user.id,
      id,
      body.status,
      body.reason,
    );
  }

  @Get("candidates")
  @HttpCode(HttpStatus.OK)
  async getCandidates(
    @Query("party") party?: string,
    @Query("electionType") electionType?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
  ) {
    return this.superAdminService.getCandidates({ party, electionType, status, search });
  }

  @Post("candidates")
  @HttpCode(HttpStatus.CREATED)
  async addCandidate(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.addCandidate(user.id, body);
  }

  @Patch("candidates/:id")
  @HttpCode(HttpStatus.OK)
  async toggleCandidateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.superAdminService.toggleCandidateStatus(user.id, id);
  }

  @Get("candidates/:id/karyakartas")
  @HttpCode(HttpStatus.OK)
  async getCandidateKaryakartas(@Param("id") id: string) {
    return this.superAdminService.getCandidateKaryakartas(id);
  }

  @Patch("candidates/:id/ai-access")
  @HttpCode(HttpStatus.OK)
  async toggleCandidateAiAccess(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: { enabled: boolean },
  ) {
    return this.superAdminService.toggleCandidateAiAccess(user.id, id, body.enabled);
  }

  @Get("candidates/:id/profile")
  @HttpCode(HttpStatus.OK)
  async getCandidateProfile(@Param("id") id: string) {
    return this.superAdminService.getCandidateProfile(id);
  }

  @Patch("candidates/:id/profile")
  @HttpCode(HttpStatus.OK)
  async updateCandidateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.updateCandidateProfile(user.id, id, body);
  }

  @Patch("candidates/:id/karyakartas/:karyakartaId")
  @HttpCode(HttpStatus.OK)
  async updateCandidateKaryakarta(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("karyakartaId") karyakartaId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.updateCandidateKaryakarta(
      user.id,
      id,
      karyakartaId,
      body,
    );
  }

  @Post("uploads/branding")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadBrandingAsset(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number } | undefined,
    @Body("preserveFormat") preserveFormat?: string,
  ) {
    if (!file || file.size > 5 * 1024 * 1024) throw new BadRequestException("Choose a branding image under 5 MB.");
    const stored = await this.storage.upload(file, `platform/${user.id}/branding`, { preserveFormat: preserveFormat === "true" });
    return { ...stored, fileName: file.originalname };
  }

  @Get("candidates/requests")
  @HttpCode(HttpStatus.OK)
  async getCandidateRequests() {
    return this.superAdminService.getCandidateRequests();
  }

  @Post("candidates/requests")
  @HttpCode(HttpStatus.OK)
  async handleCandidateRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; action: "approve" | "decline" | "reject" },
  ) {
    return this.superAdminService.handleCandidateRequest(user.id, body.id, body.action);
  }

  @Get("enquiries")
  @HttpCode(HttpStatus.OK)
  async getEnquiries() {
    return this.superAdminService.getEnquiries();
  }

  @Patch("enquiries")
  @HttpCode(HttpStatus.OK)
  async updateEnquiryStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; status: string; remarks?: string },
  ) {
    return this.superAdminService.updateEnquiryStatus(
      user.id,
      body.id,
      body.status,
      body.remarks,
    );
  }

  @Get("distributors")
  @HttpCode(HttpStatus.OK)
  async getDistributors(@Query("search") search?: string) {
    return this.superAdminService.getDistributors(search);
  }

  @Get("distributors/applications")
  @HttpCode(HttpStatus.OK)
  async getDistributorApplications(@Query("status") status?: string) {
    return this.superAdminService.getDistributorApplications(status);
  }

  @Get("distributors/:id/kyc-file/:docType")
  @HttpCode(HttpStatus.OK)
  async downloadDistributorKycFile(
    @Param("id") id: string,
    @Param("docType")
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) {
    return this.superAdminService.getDistributorKycFilePayload(id, docType);
  }

  @Patch("distributors/:id/review")
  @HttpCode(HttpStatus.OK)
  async reviewDistributorApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ReviewDistributorApplicationDtoSchema))
    dto: ReviewDistributorApplicationDto,
  ) {
    return this.superAdminService.reviewDistributorApplication(user.id, id, dto);
  }

  @Post("distributors")
  @HttpCode(HttpStatus.CREATED)
  async addDistributor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, any>,
  ) {
    return this.superAdminService.addDistributor(user.id, body);
  }

  @Post("distributors/:id/resend-credentials")
  @HttpCode(HttpStatus.OK)
  async resendDistributorCredentials(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: { channel?: "whatsapp" | "email" | "both" },
  ) {
    return this.superAdminService.resendDistributorCredentials(
      user.id,
      id,
      body?.channel || "both",
    );
  }

  @Patch("distributors/:id/status")
  @HttpCode(HttpStatus.OK)
  async toggleDistributorStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.superAdminService.toggleDistributorStatus(user.id, id);
  }

  @Get("distributors/settlements")
  @HttpCode(HttpStatus.OK)
  async getSettlements() {
    return this.superAdminService.getSettlements();
  }

  @Post("distributors/settlements")
  @HttpCode(HttpStatus.OK)
  async verifySettlement(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string },
  ) {
    return this.superAdminService.verifySettlement(user.id, body.id);
  }

  @Get("campaigns")
  @HttpCode(HttpStatus.OK)
  async getCampaigns() {
    return this.superAdminService.getCampaigns();
  }

  @Get("campaigns/telemetry")
  @HttpCode(HttpStatus.OK)
  async getCampaignTelemetry(
    @Query("channel") channel?: string,
    @Query("candidateId") candidateId?: string,
    @Query("distributorId") distributorId?: string,
    @Query("status") status?: string,
    @Query("electionType") electionType?: string,
    @Query("fromDate") fromDate?: string,
    @Query("toDate") toDate?: string,
  ) {
    return this.superAdminService.getCampaignTelemetry({
      channel,
      candidateId,
      distributorId,
      status,
      electionType,
      fromDate,
      toDate,
    });
  }

  @Patch("campaigns/channels/:orgId")
  @HttpCode(HttpStatus.OK)
  async toggleCandidateChannelAccess(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orgId") orgId: string,
    @Body() body: { channel: "WHATSAPP" | "SMS" | "AI_VOICE"; enabled: boolean },
  ) {
    return this.superAdminService.toggleCandidateChannelAccess(
      user.id,
      orgId,
      body.channel,
      Boolean(body.enabled),
    );
  }

  @Post("campaigns/recharge/:orgId")
  @HttpCode(HttpStatus.OK)
  async rechargeCandidateChannel(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orgId") orgId: string,
    @Body()
    body: {
      channel: "WHATSAPP" | "SMS" | "AI_VOICE" | "COMBO";
      whatsappCredits?: number;
      smsCredits?: number;
      voiceMinutes?: number;
      amountInr?: number;
    },
  ) {
    return this.superAdminService.rechargeCandidateChannel(user.id, orgId, body);
  }

  @Post("campaigns/quota-requests/:id/approve")
  @HttpCode(HttpStatus.OK)
  async approveCampaignQuotaRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.superAdminService.decideCampaignQuotaRequest(
      user.id,
      user.name || user.email || "Super Admin",
      id,
      "APPROVE",
    );
  }

  @Post("campaigns/quota-requests/:id/reject")
  @HttpCode(HttpStatus.OK)
  async rejectCampaignQuotaRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: { reason?: string },
  ) {
    return this.superAdminService.decideCampaignQuotaRequest(
      user.id,
      user.name || user.email || "Super Admin",
      id,
      "REJECT",
      body?.reason,
    );
  }

  @Get("ai/dashboard")
  @HttpCode(HttpStatus.OK)
  async getAiDashboard() {
    return this.superAdminService.getAiDashboard();
  }

  @Get("ai/access-control")
  @HttpCode(HttpStatus.OK)
  async getAiAccessControl(@Query("candidateId") candidateId?: string) {
    return this.superAdminService.getAiAccessControl(candidateId);
  }

  @Post("ai/topup-pool")
  @HttpCode(HttpStatus.OK)
  async topUpAiPool(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { candidateId: string; credits: number },
  ) {
    return this.superAdminService.topUpAiPool(
      user.id,
      body.candidateId,
      Number(body.credits || 0),
    );
  }

  @Patch("ai/access-control/:candidateId/karyakartas")
  @HttpCode(HttpStatus.OK)
  async updateKaryakartaAiAccess(
    @CurrentUser() user: AuthenticatedUser,
    @Param("candidateId") candidateId: string,
    @Body()
    body: {
      mode?: "grant_all" | "revoke_all" | "batch";
      updates?: Array<{
        userId: string;
        hasAiSeat?: boolean;
        aiDailyLimit?: number;
      }>;
    },
  ) {
    return this.superAdminService.updateKaryakartaAiAccess(
      user.id,
      candidateId,
      body,
    );
  }

  @Get("ai-governance")
  @HttpCode(HttpStatus.OK)
  async getAiGovernance() {
    return this.superAdminService.getAiGovernance();
  }

  @Patch("ai-governance")
  @HttpCode(HttpStatus.OK)
  async updateAiQuota(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; additionalSeats: number },
  ) {
    return this.superAdminService.updateAiQuota(
      user.id,
      body.id,
      body.additionalSeats,
    );
  }

  @Get("audit")
  @HttpCode(HttpStatus.OK)
  async getAudits(
    @Query("search") search?: string,
    @Query("module") moduleName?: string,
  ) {
    return this.superAdminService.getAudits(search, moduleName);
  }
}
