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
import { SkipTimeout } from "../../common/interceptors/timeout.interceptor";
import { HouseholdsService } from "./households.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  ApplyFamilySentimentDto,
  ApplyFamilySentimentDtoSchema,
  AuthenticatedUser,
  AutoGroupHouseholdsDto,
  AutoGroupHouseholdsDtoSchema,
  CreateInfluencerDto,
  CreateInfluencerDtoSchema,
  LogInfluencerOutreachDto,
  LogInfluencerOutreachDtoSchema,
  QueryHouseholdsDto,
  QueryHouseholdsDtoSchema,
  QueryInfluencersDto,
  QueryInfluencersDtoSchema,
  SetHouseholdHeadDto,
  SetHouseholdHeadDtoSchema,
  UpdateInfluencerDto,
  UpdateInfluencerDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("households")
@UseGuards(TenantIsolationGuard)
export class HouseholdsController {
  constructor(private readonly householdsService: HouseholdsService) {}

  @Post("auto-group")
  @SkipTimeout()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async autoGroup(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(AutoGroupHouseholdsDtoSchema)) dto: AutoGroupHouseholdsDto,
  ) {
    return this.householdsService.autoGroupHouseholds(tenantId, dto);
  }

  @Get("influencers/stats")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getInfluencerStats(@CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string) {
    return this.householdsService.getInfluencerStats(tenantId, user);
  }

  @Get("influencers")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listInfluencers(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string,
    @Query(new ZodValidationPipe(QueryInfluencersDtoSchema)) query: QueryInfluencersDto,
  ) {
    return this.householdsService.listInfluencers(tenantId, query, user);
  }

  @Post("influencers")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createInfluencer(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateInfluencerDtoSchema)) dto: CreateInfluencerDto,
  ) {
    return this.householdsService.createInfluencer(tenantId, user.id, dto, user);
  }

  @Patch("influencers/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async updateInfluencer(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateInfluencerDtoSchema)) dto: UpdateInfluencerDto,
  ) {
    return this.householdsService.updateInfluencer(tenantId, id, dto, user);
  }

  @Get("influencers/:id/outreach")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listOutreach(@CurrentUser() user: AuthenticatedUser,
    @TenantId() tenantId: string, @Param("id") id: string) {
    return this.householdsService.listOutreachLogs(tenantId, id, user);
  }

  @Post("influencers/:id/outreach")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async logOutreach(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(LogInfluencerOutreachDtoSchema)) dto: LogInfluencerOutreachDto,
  ) {
    return this.householdsService.logOutreach(tenantId, user, id, dto);
  }

  @Patch("set-head")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async setHead(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SetHouseholdHeadDtoSchema)) dto: SetHouseholdHeadDto,
  ) {
    return this.householdsService.setHouseholdHead(tenantId, dto, user);
  }

  @Patch(":familyId/sentiment")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async applyFamilySentiment(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("familyId") familyId: string,
    @Body(new ZodValidationPipe(ApplyFamilySentimentDtoSchema)) dto: ApplyFamilySentimentDto,
  ) {
    return this.householdsService.applyFamilySentiment(tenantId, familyId, dto, user);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listHouseholds(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryHouseholdsDtoSchema)) query: QueryHouseholdsDto,
  ) {
    return this.householdsService.listHouseholds(user, tenantId, query);
  }

  @Get(":familyId")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getHouseholdDetail(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("familyId") familyId: string,
  ) {
    return this.householdsService.getHouseholdDetail(tenantId, familyId, user);
  }
}
