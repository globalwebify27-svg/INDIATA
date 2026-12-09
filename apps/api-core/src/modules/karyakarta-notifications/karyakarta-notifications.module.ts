import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";
import { KaryakartaNotificationsController } from "./karyakarta-notifications.controller";
import { KaryakartaNotificationsService } from "./karyakarta-notifications.service";

@Module({
  imports: [PrismaModule],
  controllers: [KaryakartaNotificationsController],
  providers: [KaryakartaNotificationsService],
  exports: [KaryakartaNotificationsService],
})
export class KaryakartaNotificationsModule {}
