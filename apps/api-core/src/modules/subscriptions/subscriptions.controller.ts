import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import {
  Controller,
  UseGuards,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { SubscriptionsService } from "./subscriptions.service";
import {
  SubmitSubscriptionRequestSchema,
  type SubmitSubscriptionRequestDto,
  DecideSubscriptionRequestSchema,
  type DecideSubscriptionRequestDto,
  UpdatePartnerStoreConfigSchema,
  type UpdatePartnerStoreConfigDto,
  CreateSubscriptionPlanSchema,
  type CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanSchema,
  type UpdateSubscriptionPlanDto,
} from "./subscriptions.dto";

@Controller("subscriptions")
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get("requests/current")
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.DISTRIBUTOR,
    UserRole.CANDIDATE_ADMIN,
  )
  async getCurrentRequest(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.getCurrentRequest(user);
  }

  @Post("requests")
  @UseGuards(TenantIsolationGuard)
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.CANDIDATE_ADMIN, UserRole.SUPER_ADMIN)
  async submitRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SubmitSubscriptionRequestSchema))
    dto: SubmitSubscriptionRequestDto,
  ) {
    return this.subscriptionsService.submitRequest(user, dto);
  }

  @Get("admin/requests")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  async listAdminRequests() {
    return this.subscriptionsService.listAdminRequests();
  }

  @Patch("admin/requests/:id/decision")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  async decideRequest(
    @Param("id") id: string,
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(DecideSubscriptionRequestSchema))
    dto: DecideSubscriptionRequestDto,
  ) {
    return this.subscriptionsService.decideRequest(id, adminUser, dto);
  }

  @Get("distributor/referred")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.DISTRIBUTOR, UserRole.SUPER_ADMIN)
  async listDistributorReferredRequests(
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.subscriptionsService.listDistributorReferredRequests(user);
  }

  @Get("store-config")
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.DISTRIBUTOR,
    UserRole.CANDIDATE_ADMIN,
    UserRole.KARYAKARTA,
  )
  async getStoreConfig() {
    return this.subscriptionsService.getStoreConfig();
  }

  @Put("store-config")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  async updateStoreConfig(
    @CurrentUser() adminUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(UpdatePartnerStoreConfigSchema))
    dto: UpdatePartnerStoreConfigDto,
  ) {
    return this.subscriptionsService.updateStoreConfig(adminUser, dto);
  }

  @Get("plans")
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.DISTRIBUTOR,
    UserRole.CANDIDATE_ADMIN,
    UserRole.KARYAKARTA,
  )
  async listPlans() {
    return this.subscriptionsService.listPlans();
  }

  @Post("plans")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN)
  async createPlan(
    @Body(new ZodValidationPipe(CreateSubscriptionPlanSchema))
    dto: CreateSubscriptionPlanDto,
  ) {
    return this.subscriptionsService.createPlan(dto);
  }

  @Patch("plans/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  async updatePlan(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateSubscriptionPlanSchema))
    dto: UpdateSubscriptionPlanDto,
  ) {
    return this.subscriptionsService.updatePlan(id, dto);
  }

  @Delete("plans/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  async deletePlan(@Param("id") id: string) {
    return this.subscriptionsService.deletePlan(id);
  }
}
