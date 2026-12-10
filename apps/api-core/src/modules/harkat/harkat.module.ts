import { Module } from "@nestjs/common";
import { HarkatController } from "./harkat.controller";
import { HarkatService } from "./harkat.service";

@Module({
  controllers: [HarkatController],
  providers: [HarkatService],
  exports: [HarkatService],
})
export class HarkatModule {}
