import { WhatsappProviderService } from "../polling/whatsapp-provider.service";
import { Module } from "@nestjs/common";
import { SurveysService } from "./surveys.service";
import { SlipAnalyticsService } from "./slip-analytics.service";
import { SurveysController } from "./surveys.controller";
import { SlipsController } from "./slips.controller";
import { TicketsController } from "./tickets.controller";
import { PrismaModule } from "../../prisma/prisma.module";
import { CampaignsModule } from "../campaigns/campaigns.module";

@Module({
  imports: [PrismaModule, CampaignsModule],
  controllers: [SurveysController, SlipsController, TicketsController],
  providers: [WhatsappProviderService, SurveysService, SlipAnalyticsService],
  exports: [SurveysService, SlipAnalyticsService],
})
export class SurveysModule {}
