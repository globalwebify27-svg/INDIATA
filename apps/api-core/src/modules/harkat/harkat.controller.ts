import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { HarkatService } from "./harkat.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  CompileHarkatDossierDto,
  CompileHarkatDossierDtoSchema,
  CreateHarkatObjectionDto,
  CreateHarkatObjectionDtoSchema,
  ImportErrorsToHarkatDto,
  ImportErrorsToHarkatDtoSchema,
  QueryHarkatObjectionsDto,
  QueryHarkatObjectionsDtoSchema,
  UpdateHarkatObjectionDto,
  UpdateHarkatObjectionDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("harkat")
@UseGuards(TenantIsolationGuard)
export class HarkatController {
  constructor(private readonly harkatService: HarkatService) {}

  @Get("stats")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getStats(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.harkatService.getStats(tenantId, user);
  }

  @Get("objections")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listObjections(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryHarkatObjectionsDtoSchema))
    query: QueryHarkatObjectionsDto,
  ) {
    return this.harkatService.listObjections(user, tenantId, query);
  }

  @Post("objections")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createObjection(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateHarkatObjectionDtoSchema))
    dto: CreateHarkatObjectionDto,
  ) {
    return this.harkatService.createObjection(tenantId, user, dto);
  }

  @Post("objections/from-import-batch")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async importErrorsToHarkat(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ImportErrorsToHarkatDtoSchema))
    dto: ImportErrorsToHarkatDto,
  ) {
    return this.harkatService.importErrorsToHarkat(tenantId, user, dto);
  }

  @Patch("objections/:id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async updateObjection(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateHarkatObjectionDtoSchema))
    dto: UpdateHarkatObjectionDto,
  ) {
    return this.harkatService.updateObjection(tenantId, user, id, dto);
  }

  @Post("dossier/compile")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async compileDossier(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CompileHarkatDossierDtoSchema))
    dto: CompileHarkatDossierDto,
  ) {
    return this.harkatService.compileDossier(tenantId, user, dto);
  }
}
