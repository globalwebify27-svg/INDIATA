import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { KnowledgeCenterService } from "./knowledge-center.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  CreateKnowledgeResourceDto,
  CreateKnowledgeResourceDtoSchema,
  QueryKnowledgeResourcesDto,
  QueryKnowledgeResourcesDtoSchema,
  UpdateKnowledgeResourceDto,
  UpdateKnowledgeResourceDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("knowledge-center")
@UseGuards(TenantIsolationGuard)
export class KnowledgeCenterController {
  constructor(private readonly knowledgeCenterService: KnowledgeCenterService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async list(
    @TenantId() tenantId: string,
    @Query(new ZodValidationPipe(QueryKnowledgeResourcesDtoSchema))
    query: QueryKnowledgeResourcesDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.knowledgeCenterService.listResources(tenantId, query, user);
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async findById(
    @TenantId() tenantId: string,
    @Param("id") id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.knowledgeCenterService.getResourceById(tenantId, id, user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async create(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateKnowledgeResourceDtoSchema))
    dto: CreateKnowledgeResourceDto,
  ) {
    const orgScope = user.role === UserRole.SUPER_ADMIN ? null : tenantId;
    return this.knowledgeCenterService.createResource(orgScope, dto);
  }

  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async update(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(UpdateKnowledgeResourceDtoSchema))
    dto: UpdateKnowledgeResourceDto,
  ) {
    return this.knowledgeCenterService.updateResource(
      tenantId,
      id,
      user.role === UserRole.SUPER_ADMIN,
      dto,
    );
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async remove(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
  ) {
    return this.knowledgeCenterService.deleteResource(
      tenantId,
      id,
      user.role === UserRole.SUPER_ADMIN,
    );
  }
}
