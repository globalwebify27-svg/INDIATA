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
  UseGuards,
} from "@nestjs/common";
import {
  AuthenticatedUser,
  CreateKaryakartaNotificationDto,
  CreateKaryakartaNotificationDtoSchema,
  QuerySentKaryakartaNotificationsDto,
  QuerySentKaryakartaNotificationsDtoSchema,
  UserRole,
} from "@rajtantra/common-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { KaryakartaNotificationsService } from "./karyakarta-notifications.service";

@Controller("karyakarta-notifications")
@UseGuards(TenantIsolationGuard)
export class KaryakartaNotificationsController {
  constructor(
    private readonly notificationsService: KaryakartaNotificationsService,
  ) {}

  /**
   * Returns only Active Karyakartas belonging to the authenticated Candidate's organization.
   */
  @Get("active-recipients")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async getActiveRecipients(
    @TenantId() tenantId: string,
    @Query("search") search?: string,
  ) {
    return this.notificationsService.getActiveRecipients(tenantId, search);
  }

  /**
   * Dispatches an in-app notification to targeted Active Karyakartas (zero external channel credits).
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async sendNotification(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateKaryakartaNotificationDtoSchema))
    dto: CreateKaryakartaNotificationDto,
  ) {
    return this.notificationsService.sendNotification(tenantId, user, dto);
  }

  /**
   * Returns searchable, filterable history of sent notifications with delivery & acknowledgment progress.
   */
  @Get("sent")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async listSent(
    @TenantId() tenantId: string,
    @Query(new ZodValidationPipe(QuerySentKaryakartaNotificationsDtoSchema))
    query: QuerySentKaryakartaNotificationsDto,
  ) {
    return this.notificationsService.listSentNotifications(tenantId, query);
  }

  /**
   * Returns per-Karyakarta receipt status (Pending / Seen / Acknowledged) for a sent notification.
   */
  @Get("sent/:id/receipts")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async getReceipts(
    @TenantId() tenantId: string,
    @Param("id") id: string,
  ) {
    return this.notificationsService.getNotificationReceipts(tenantId, id);
  }

  /**
   * Karyakarta Mobile App / Portal Inbox feed & foreground pop-up queue.
   */
  @Get("my-inbox")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.KARYAKARTA, UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async getMyInbox(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string,
  ) {
    return this.notificationsService.getMyInbox(user, tenantId);
  }

  /**
   * Records when a Karyakarta sees/opens a notification in-app.
   */
  @Patch("receipts/:receiptId/seen")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.KARYAKARTA, UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async markSeen(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string,
    @Param("receiptId") receiptId: string,
  ) {
    return this.notificationsService.markSeen(user, tenantId, receiptId);
  }

  /**
   * Records explicit "Acknowledge / Understood" confirmation from the Karyakarta.
   */
  @Patch("receipts/:receiptId/acknowledge")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.KARYAKARTA, UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async acknowledge(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string,
    @Param("receiptId") receiptId: string,
  ) {
    return this.notificationsService.acknowledge(user, tenantId, receiptId);
  }
}
