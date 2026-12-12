import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ComplianceService } from "./compliance.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  CreateDpdpRequestDto,
  CreateDpdpRequestDtoSchema,
  CreateExpenseEntryDto,
  CreateExpenseEntryDtoSchema,
  UpdateDpdpRequestStatusDto,
  UpdateDpdpRequestStatusDtoSchema,
  UpdateDpdpSettingsDto,
  UpdateDpdpSettingsDtoSchema,
  UpdateExpenseEntryStatusDto,
  UpdateExpenseEntryStatusDtoSchema,
  UpsertExpenseConfigDto,
  UpsertExpenseConfigDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("compliance")
@UseGuards(TenantIsolationGuard)
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @Get("overview")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getOverview(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complianceService.getComplianceOverview(tenantId, user);
  }

  @Put("expenses/config")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async upsertExpenseConfig(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpsertExpenseConfigDtoSchema))
    dto: UpsertExpenseConfigDto,
  ) {
    return this.complianceService.upsertExpenseConfig(tenantId, user, dto);
  }

  @Post("expenses")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createExpenseEntry(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateExpenseEntryDtoSchema))
    dto: CreateExpenseEntryDto,
  ) {
    return this.complianceService.createExpenseEntry(tenantId, user, dto);
  }

  @Patch("expenses/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateExpenseStatus(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateExpenseEntryStatusDtoSchema))
    dto: UpdateExpenseEntryStatusDto,
  ) {
    return this.complianceService.updateExpenseStatus(tenantId, user, id, dto);
  }

  @Delete("expenses/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async deleteExpenseEntry(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.complianceService.deleteExpenseEntry(tenantId, user, id);
  }

  @Put("dpdp/settings")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateDpdpSettings(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateDpdpSettingsDtoSchema))
    dto: UpdateDpdpSettingsDto,
  ) {
    return this.complianceService.updateDpdpSettings(tenantId, user, dto);
  }

  @Post("dpdp/requests")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createDpdpRequest(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateDpdpRequestDtoSchema))
    dto: CreateDpdpRequestDto,
  ) {
    return this.complianceService.createDpdpRequest(tenantId, user, dto);
  }

  @Patch("dpdp/requests/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateDpdpRequestStatus(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateDpdpRequestStatusDtoSchema))
    dto: UpdateDpdpRequestStatusDto,
  ) {
    return this.complianceService.updateDpdpRequestStatus(
      tenantId,
      user,
      id,
      dto,
    );
  }
}
