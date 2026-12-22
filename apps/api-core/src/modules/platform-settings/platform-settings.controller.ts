import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import {
  PlatformSettingsService,
  type SettingsSectionKey,
} from "./platform-settings.service";

@Controller("platform-settings")
@Roles(UserRole.SUPER_ADMIN)
export class PlatformSettingsController {
  constructor(private readonly settingsService: PlatformSettingsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async getAll() {
    return this.settingsService.getAllMasked();
  }

  @Put(":section")
  @HttpCode(HttpStatus.OK)
  async updateSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param("section") section: SettingsSectionKey,
    @Body() body: { values: Record<string, unknown> },
    @Ip() ip: string,
  ) {
    return this.settingsService.updateSection(
      user.id,
      section,
      body?.values || body || {},
      ip,
    );
  }

  @Post("reveal")
  @HttpCode(HttpStatus.OK)
  async revealSecret(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { key: string },
    @Ip() ip: string,
  ) {
    return this.settingsService.revealSecret(user.id, body.key, ip);
  }

  @Post("rotate")
  @HttpCode(HttpStatus.OK)
  async rotateKey(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { key: string },
    @Ip() ip: string,
  ) {
    return this.settingsService.rotateKey(user.id, body.key, ip);
  }

  @Post("test-connection")
  @HttpCode(HttpStatus.OK)
  async testConnection(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { target: string; testEmailTo?: string },
    @Ip() ip: string,
  ) {
    return this.settingsService.testConnection(
      user.id,
      body.target,
      body.testEmailTo,
      ip,
    );
  }
}
