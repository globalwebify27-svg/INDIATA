import { Module } from "@nestjs/common";
import { PrOfficeController } from "./pr-office.controller";
import { PrOfficeService } from "./pr-office.service";

@Module({
  controllers: [PrOfficeController],
  providers: [PrOfficeService],
  exports: [PrOfficeService],
})
export class PrOfficeModule {}
