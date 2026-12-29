import { z } from "zod";
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { SurveysService } from "./surveys.service";
import { SlipAnalyticsService } from "./slip-analytics.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  UserRole,
  AuthenticatedUser,
  SlipQueryDto,
  SlipQueryDtoSchema,
  CreateSlipDispatchDto,
  CreateSlipDispatchDtoSchema,
  BulkSlipDispatchDto,
  BulkSlipDispatchDtoSchema,
  UpdateSlipStatusDto,
  UpdateSlipStatusDtoSchema,
  SlipAnalyticsQueryDto,
  SlipAnalyticsQueryDtoSchema,
  FilteredBulkSlipDispatchDto,
  FilteredBulkSlipDispatchDtoSchema,
} from "@rajtantra/common-types";

const whatsappSlipSchema = z.object({
  voterId: z.string().trim().min(1),
  voterIds: z.array(z.string().trim().min(1)).min(1),
  recipient: z.string().trim().min(1).max(20),
  message: z.string().max(4096),
  imageDataUrl: z.string().max(7_000_000).regex(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/).optional(),
}).strict().refine(dto => dto.imageDataUrl ? dto.message.length <= 1024 : !!dto.message.trim(), {
  message: "Check the slip text or shorten the image caption.",
});

@Controller("slips")
@UseGuards(TenantIsolationGuard)
export class SlipsController {
  constructor(
    private readonly surveysService: SurveysService,
    private readonly slipAnalyticsService: SlipAnalyticsService,
  ) {}

  /**
   * Phase 2 Command-Center Slip Distribution Analytics Dashboard.
   */
  @Get("analytics")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getAnalyticsDashboard(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(SlipAnalyticsQueryDtoSchema))
    query: SlipAnalyticsQueryDto,
  ) {
    return this.slipAnalyticsService.getAnalyticsDashboard(tenantId, user, query);
  }

  /**
   * Phase 2 Filtered Bulk Digital / Thermal Slip Dispatch.
   */
  @Post("dispatch-filtered")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async dispatchFiltered(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(FilteredBulkSlipDispatchDtoSchema))
    dto: FilteredBulkSlipDispatchDto,
  ) {
    return this.slipAnalyticsService.dispatchFilteredSlips(tenantId, user.id, dto, user);
  }

  /**
   * Aggregate statistics for voter slip dispatches & channel distribution.
   */
  @Get("stats")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getStats(@TenantId() tenantId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.surveysService.getSlipStats(tenantId, user);
  }

  /**
   * List all voter slip dispatches with filtering and pagination.
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async findAll(
    @TenantId() tenantId: string, @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(SlipQueryDtoSchema)) query: SlipQueryDto,
    @Query("boothNumber") boothNumber?: string,
  ) {
    return this.surveysService.findAllSlips(tenantId, query, user, boothNumber);
  }

  @Post("whatsapp")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async sendWhatsAppSlip(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(whatsappSlipSchema)) dto: z.infer<typeof whatsappSlipSchema>,
  ) {
    return this.surveysService.sendWhatsAppSlip(tenantId, user, dto);
  }

  /**
   * Dispatch a single voter slip (WhatsApp, Physical, or Thermal).
   */
  @Post("dispatch")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async dispatch(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateSlipDispatchDtoSchema)) dto: CreateSlipDispatchDto,
  ) {
    return this.surveysService.dispatchSlip(tenantId, user.id, dto, user);
  }

  /**
   * Bulk dispatch voter slips.
   */
  @Post("dispatch-bulk")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async dispatchBulk(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(BulkSlipDispatchDtoSchema)) dto: BulkSlipDispatchDto,
  ) {
    return this.surveysService.dispatchBulkSlips(tenantId, user.id, dto, user);
  }

  /**
   * Update slip status (e.g. PRINTED -> DELIVERED).
   */
  @Patch(":id/status")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async updateStatus(
    @TenantId() tenantId: string, @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateSlipStatusDtoSchema)) dto: UpdateSlipStatusDto,
  ) {
    return this.surveysService.updateSlipStatus(tenantId, id, dto, user);
  }
}
