import { Module } from "@nestjs/common";
import { ElectoralRollsController } from "./electoral-rolls.controller";
import { ElectoralRollsService } from "./electoral-rolls.service";

@Module({
  controllers: [ElectoralRollsController],
  providers: [ElectoralRollsService],
  exports: [ElectoralRollsService],
})
export class ElectoralRollsModule {}
