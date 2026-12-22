import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { NotificationsControlService } from "./notifications-control.service";
import {
  CreateNotificationJobSchema,
  type CreateNotificationJobDto,
  UpdateNotificationJobSchema,
  type UpdateNotificationJobDto,
  UpdateNotificationMatrixSchema,
  type UpdateNotificationMatrixDto,
  CreateNotificationTemplateSchema,
  type CreateNotificationTemplateDto,
  UpdateNotificationTemplateSchema,
  type UpdateNotificationTemplateDto,
} from "./notifications-control.dto";

@Controller("notifications-control")
@Roles(UserRole.SUPER_ADMIN)
export class NotificationsControlController {
  constructor(private readonly service: NotificationsControlService) {}

  @Post("jobs")
  @HttpCode(HttpStatus.CREATED)
  async createJob(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateNotificationJobSchema))
    dto: CreateNotificationJobDto,
    @Ip() ip: string,
  ) {
    return this.service.createJob(user.id, dto, ip);
  }

  @Get("jobs")
  @HttpCode(HttpStatus.OK)
  async listJobs() {
    return this.service.listJobs();
  }

  @Patch("jobs/:id")
  @HttpCode(HttpStatus.OK)
  async updateJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateNotificationJobSchema))
    dto: UpdateNotificationJobDto,
    @Ip() ip: string,
  ) {
    return this.service.updateJob(user.id, id, dto, ip);
  }

  @Post("jobs/:id/toggle")
  @HttpCode(HttpStatus.OK)
  async toggleJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Ip() ip: string,
  ) {
    return this.service.toggleJobPause(user.id, id, ip);
  }

  @Post("jobs/:id/run-now")
  @HttpCode(HttpStatus.OK)
  async runNow(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.service.executeJob(id, false, user.id);
  }

  @Post("jobs/:id/duplicate")
  @HttpCode(HttpStatus.CREATED)
  async duplicate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Ip() ip: string,
  ) {
    return this.service.duplicateJob(user.id, id, ip);
  }

  @Delete("jobs/:id")
  @HttpCode(HttpStatus.OK)
  async deleteJob(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Ip() ip: string,
  ) {
    return this.service.deleteJob(user.id, id, ip);
  }

  @Get("settings")
  @HttpCode(HttpStatus.OK)
  async getSettings() {
    return this.service.getMatrixSettings();
  }

  @Put("settings")
  @HttpCode(HttpStatus.OK)
  async updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdateNotificationMatrixSchema))
    dto: UpdateNotificationMatrixDto,
    @Ip() ip: string,
  ) {
    return this.service.updateMatrixSettings(user.id, dto, ip);
  }

  @Get("templates")
  @HttpCode(HttpStatus.OK)
  async listTemplates() {
    return this.service.listTemplates();
  }

  @Post("templates")
  @HttpCode(HttpStatus.CREATED)
  async createTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateNotificationTemplateSchema))
    dto: CreateNotificationTemplateDto,
    @Ip() ip: string,
  ) {
    return this.service.createTemplate(user.id, dto, ip);
  }

  @Patch("templates/:id")
  @HttpCode(HttpStatus.OK)
  async updateTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateNotificationTemplateSchema))
    dto: UpdateNotificationTemplateDto,
    @Ip() ip: string,
  ) {
    return this.service.updateTemplate(user.id, id, dto, ip);
  }

  @Delete("templates/:id")
  @HttpCode(HttpStatus.OK)
  async deleteTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Ip() ip: string,
  ) {
    return this.service.deleteTemplate(user.id, id, ip);
  }

  @Get("logs")
  @HttpCode(HttpStatus.OK)
  async listLogs(
    @Query("notificationType") notificationType?: string,
    @Query("channel") channel?: string,
    @Query("role") role?: string,
    @Query("status") status?: string,
    @Query("fromDate") fromDate?: string,
    @Query("toDate") toDate?: string,
  ) {
    return this.service.listLogs({
      notificationType,
      channel,
      role,
      status,
      fromDate,
      toDate,
    });
  }

  @Post("logs/:id/retry")
  @HttpCode(HttpStatus.OK)
  async retryLog(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Ip() ip: string,
  ) {
    return this.service.retryDeliveryLog(user.id, id, ip);
  }
}
