import { Module } from "@nestjs/common";
import { KnowledgeCenterController } from "./knowledge-center.controller";
import { KnowledgeCenterService } from "./knowledge-center.service";

@Module({
  controllers: [KnowledgeCenterController],
  providers: [KnowledgeCenterService],
  exports: [KnowledgeCenterService],
})
export class KnowledgeCenterModule {}
