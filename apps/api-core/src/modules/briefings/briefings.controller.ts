import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import { BriefingsService } from "./briefings.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireFeatureAccess } from "../../common/decorators/require-feature-access.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  GenerateBriefingsDto,
  GenerateBriefingsDtoSchema,
  GeoCheckBriefingDto,
  GeoCheckBriefingDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("briefings")
@UseGuards(TenantIsolationGuard)
@RequireFeatureAccess({
  entitlement: "liveFieldMap",
  karyakartaPermission: "LIVE_FIELD_MAP",
})
export class BriefingsController {
  constructor(private readonly briefingsService: BriefingsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listBriefings(@TenantId() tenantId: string) {
    return this.briefingsService.listBriefings(tenantId);
  }

  @Post("generate")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async generateBriefings(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(GenerateBriefingsDtoSchema))
    dto: GenerateBriefingsDto,
  ) {
    return this.briefingsService.generateBriefings(tenantId, dto);
  }

  @Post("geo-check")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async checkGeoTrigger(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(GeoCheckBriefingDtoSchema))
    dto: GeoCheckBriefingDto,
  ) {
    return this.briefingsService.checkGeoTrigger(tenantId, user, dto);
  }
}
