import { Module } from "@nestjs/common";
import { PhoneBookService } from "./phone-book.service";
import { PhoneBookController } from "./phone-book.controller";
import { PrismaModule } from "../../prisma/prisma.module";

@Module({
  imports: [PrismaModule],
  controllers: [PhoneBookController],
  providers: [PhoneBookService],
  exports: [PhoneBookService],
})
export class PhoneBookModule {}
