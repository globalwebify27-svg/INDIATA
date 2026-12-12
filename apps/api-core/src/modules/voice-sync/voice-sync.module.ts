import { Module } from "@nestjs/common";
import { VoiceSyncController } from "./voice-sync.controller";
import { VoiceSyncService } from "./voice-sync.service";

@Module({
  controllers: [VoiceSyncController],
  providers: [VoiceSyncService],
  exports: [VoiceSyncService],
})
export class VoiceSyncModule {}
