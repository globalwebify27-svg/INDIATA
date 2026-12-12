import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  AuthenticatedUser,
  UserRole,
  VoiceApplyVoterDto,
  VoiceApplyVoterDtoSchema,
  VoiceParseVoterDto,
  VoiceParseVoterDtoSchema,
} from "@rajtantra/common-types";
import { VoiceSyncService } from "./voice-sync.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";

@Controller("voice-sync")
@UseGuards(TenantIsolationGuard)
export class VoiceSyncController {
  constructor(private readonly voiceSyncService: VoiceSyncService) {}

  @Get("eligibility")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getEligibility(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.voiceSyncService.getEligibility(tenantId, user);
  }

  @Post("parse")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async parseTranscript(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(VoiceParseVoterDtoSchema)) dto: VoiceParseVoterDto,
  ) {
    return this.voiceSyncService.parseTranscript(tenantId, user, dto);
  }

  @Post("apply")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async applyVoiceUpdates(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(VoiceApplyVoterDtoSchema)) dto: VoiceApplyVoterDto,
  ) {
    return this.voiceSyncService.applyVoiceUpdates(tenantId, user, dto);
  }
}
