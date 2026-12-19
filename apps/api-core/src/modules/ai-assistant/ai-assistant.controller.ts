import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@rajtantra/common-types";
import { z } from "zod";
import { Roles } from "../../common/decorators/roles.decorator";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AiAssistantService } from "./ai-assistant.service";

const AiQuerySchema = z.object({
  prompt: z.string().trim().min(1, "Prompt is required").max(2000),
  attachmentSummary: z.string().trim().max(2000).optional(),
});

type AiQueryDto = z.infer<typeof AiQuerySchema>;

@Controller("ai-assistant")
@UseGuards(TenantIsolationGuard)
export class AiAssistantController {
  constructor(private readonly aiAssistantService: AiAssistantService) {}

  @Post("query")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async query(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(AiQuerySchema)) dto: AiQueryDto,
  ) {
    return this.aiAssistantService.runQuery(
      tenantId,
      dto.prompt,
      dto.attachmentSummary,
    );
  }
}
