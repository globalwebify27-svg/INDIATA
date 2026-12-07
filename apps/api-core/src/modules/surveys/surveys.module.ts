import { Module } from "@nestjs/common";
import { SurveysService } from "./surveys.service";
import { SurveysController } from "./surveys.controller";
import { SlipsController } from "./slips.controller";
import { TicketsController } from "./tickets.controller";
import { PrismaModule } from "../../prisma/prisma.module";
import { CampaignsModule } from "../campaigns/campaigns.module";

@Module({
  imports: [PrismaModule, CampaignsModule],
  controllers: [SurveysController, SlipsController, TicketsController],
  providers: [SurveysService],
  exports: [SurveysService],
})
export class SurveysModule {}
