import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { PrOfficeService } from "./pr-office.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  CreateGovernmentSchemeDto,
  CreateGovernmentSchemeDtoSchema,
  CreateGrievanceDto,
  CreateGrievanceDtoSchema,
  ForwardGrievanceDto,
  ForwardGrievanceDtoSchema,
  ResolveGrievanceDto,
  ResolveGrievanceDtoSchema,
  RunSchemeMatcherDto,
  RunSchemeMatcherDtoSchema,
  UpdateSchemeBeneficiaryDto,
  UpdateSchemeBeneficiaryDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("pr-office")
@UseGuards(TenantIsolationGuard)
export class PrOfficeController {
  constructor(private readonly prOfficeService: PrOfficeService) {}

  @Get("overview")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getOverview(@TenantId() tenantId: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.prOfficeService.getPrOfficeOverview(tenantId, user);
  }

  @Post("schemes")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async createScheme(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(CreateGovernmentSchemeDtoSchema))
    dto: CreateGovernmentSchemeDto,
  ) {
    return this.prOfficeService.createScheme(tenantId, dto);
  }

  @Post("schemes/match")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async runSchemeMatcher(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(RunSchemeMatcherDtoSchema))
    dto: RunSchemeMatcherDto,
  ) {
    return this.prOfficeService.runSchemeEligibilityMatcher(tenantId, user, dto);
  }

  @Patch("beneficiaries/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async updateBeneficiary(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateSchemeBeneficiaryDtoSchema))
    dto: UpdateSchemeBeneficiaryDto,
  ) {
    return this.prOfficeService.updateSchemeBeneficiaryStatus(
      tenantId,
      user,
      id,
      dto,
    );
  }

  @Post("grievances")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createGrievance(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateGrievanceDtoSchema))
    dto: CreateGrievanceDto,
  ) {
    return this.prOfficeService.createGrievance(tenantId, user, dto);
  }

  @Patch("grievances/:id/forward")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async forwardGrievance(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ForwardGrievanceDtoSchema))
    dto: ForwardGrievanceDto,
  ) {
    return this.prOfficeService.forwardGrievanceToOfficial(
      tenantId,
      user,
      id,
      dto,
    );
  }

  @Patch("grievances/:id/resolve")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async resolveGrievance(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ResolveGrievanceDtoSchema))
    dto: ResolveGrievanceDto,
  ) {
    return this.prOfficeService.resolveGrievance(tenantId, user, id, dto);
  }
}
