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
import { PollingQueueService } from "./polling-queue.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  EvaluateTurnoutAlertsDto,
  EvaluateTurnoutAlertsDtoSchema,
  ReportBoothQueueDto,
  ReportBoothQueueDtoSchema,
  SendBoothLowCrowdMobilizationDto,
  SendBoothLowCrowdMobilizationDtoSchema,
  UpdateTurnoutAlertDto,
  UpdateTurnoutAlertDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("polling")
@UseGuards(TenantIsolationGuard)
export class PollingQueueController {
  constructor(private readonly pollingQueueService: PollingQueueService) {}

  @Get("queue-status")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getQueueOverview(@TenantId() tenantId: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.pollingQueueService.getQueueOverview(tenantId, user);
  }

  @Post("queue-status")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async reportQueue(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ReportBoothQueueDtoSchema)) dto: ReportBoothQueueDto,
  ) {
    return this.pollingQueueService.reportBoothQueue(tenantId, user, dto);
  }

  @Post("queue-status/mobilize")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async mobilizeLowCrowdBooth(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SendBoothLowCrowdMobilizationDtoSchema))
    dto: SendBoothLowCrowdMobilizationDto,
  ) {
    return this.pollingQueueService.mobilizeLowCrowdBooth(tenantId, user, dto);
  }

  @Post("turnout-alerts/evaluate")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async evaluateTurnoutAlerts(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(EvaluateTurnoutAlertsDtoSchema))
    dto: EvaluateTurnoutAlertsDto,
  ) {
    return this.pollingQueueService.evaluatePredictiveTurnoutAlerts(tenantId, dto);
  }

  @Patch("turnout-alerts/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateTurnoutAlert(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateTurnoutAlertDtoSchema))
    dto: UpdateTurnoutAlertDto,
  ) {
    return this.pollingQueueService.updateTurnoutAlert(tenantId, user, id, dto);
  }
}
