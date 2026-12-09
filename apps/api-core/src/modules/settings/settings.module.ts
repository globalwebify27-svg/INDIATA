import { Module } from "@nestjs/common";
import {
  ProfileSettingsController,
  KaryakartaConfigController,
} from "./settings.controller";
import { SettingsService } from "./settings.service";

@Module({
  controllers: [ProfileSettingsController, KaryakartaConfigController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
