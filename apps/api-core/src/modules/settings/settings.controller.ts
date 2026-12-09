import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { SettingsService } from "./settings.service";
import {
  SavePortalSettingsSchema,
  type SavePortalSettingsDto,
  BuildKaryakartaApkSchema,
  type BuildKaryakartaApkDto,
} from "./settings.dto";

@Controller("settings")
@UseGuards(TenantIsolationGuard)
export class ProfileSettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get("profile")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async getProfile(@TenantId() organizationId: string) {
    return this.settingsService.getProfileSettings(organizationId);
  }

  @Put("profile")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() organizationId: string,
    @Body(new ZodValidationPipe(SavePortalSettingsSchema))
    dto: SavePortalSettingsDto,
  ) {
    return this.settingsService.saveProfileSettings(user, organizationId, dto);
  }
}

@Controller("karyakarta")
@UseGuards(TenantIsolationGuard)
export class KaryakartaConfigController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get("app-config")
  @HttpCode(HttpStatus.OK)
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.CANDIDATE_ADMIN,
    UserRole.KARYAKARTA,
  )
  async getAppConfig(@TenantId() organizationId: string) {
    return this.settingsService.getKaryakartaAppConfig(organizationId);
  }

  @Post("build-apk")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async buildApk(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() organizationId: string,
    @Body(new ZodValidationPipe(BuildKaryakartaApkSchema))
    dto: BuildKaryakartaApkDto,
  ) {
    return this.settingsService.triggerApkBuild(user, organizationId, dto);
  }
}
