import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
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
  constructor(private readonly superAdminService: SuperAdminService) {}

  @Get("dashboard")
  @HttpCode(HttpStatus.OK)
  async getDashboard() {
    return this.superAdminService.getDashboardOverview();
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

  @Get("candidates/requests")
  @HttpCode(HttpStatus.OK)
  async getCandidateRequests() {
    return this.superAdminService.getCandidateRequests();
  }

  @Post("candidates/requests")
  @HttpCode(HttpStatus.OK)
  async handleCandidateRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { id: string; action: "approve" | "decline" },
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
