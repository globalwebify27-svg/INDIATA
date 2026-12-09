import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { ReportsService } from "./reports.service";
import {
  GenerateReportExportSchema,
  type GenerateReportExportDto,
} from "./reports.dto";

@Controller("reports")
@UseGuards(TenantIsolationGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get("metrics")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async getMetrics(@TenantId() organizationId: string) {
    return this.reportsService.getTenantMetrics(organizationId);
  }

  @Post("export")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async exportReport(
    @CurrentUser() user: AuthenticatedUser,
    @TenantId() organizationId: string,
    @Body(new ZodValidationPipe(GenerateReportExportSchema))
    dto: GenerateReportExportDto,
  ) {
    return this.reportsService.generateReportExport(user, organizationId, dto);
  }
}
