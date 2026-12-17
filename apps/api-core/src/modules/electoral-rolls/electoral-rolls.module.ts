import { Module } from "@nestjs/common";
import { ElectoralRollsController } from "./electoral-rolls.controller";
import { ElectoralRollsService } from "./electoral-rolls.service";
import { ElectoralRollQueueService } from "./electoral-roll-queue.service";

@Module({
  controllers: [ElectoralRollsController],
  providers: [ElectoralRollsService, ElectoralRollQueueService],
  exports: [ElectoralRollsService, ElectoralRollQueueService],
})
export class ElectoralRollsModule {}
