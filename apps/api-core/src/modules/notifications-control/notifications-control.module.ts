import { Module } from "@nestjs/common";
import { NotificationsControlController } from "./notifications-control.controller";
import { NotificationsControlService } from "./notifications-control.service";

@Module({
  controllers: [NotificationsControlController],
  providers: [NotificationsControlService],
  exports: [NotificationsControlService],
})
export class NotificationsControlModule {}
