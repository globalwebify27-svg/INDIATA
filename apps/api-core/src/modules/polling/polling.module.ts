import { Module } from "@nestjs/common";
import { PollingService } from "./polling.service";
import { PollingController } from "./polling.controller";
import { PollingQueueService } from "./polling-queue.service";
import { PollingQueueController } from "./polling-queue.controller";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [PollingController, PollingQueueController],
  providers: [PollingService, PollingQueueService],
  exports: [PollingService, PollingQueueService],
})
export class PollingModule {}
