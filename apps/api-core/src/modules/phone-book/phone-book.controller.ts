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
  Res,
  UseGuards,
} from "@nestjs/common";
import { Response } from "express";
import { PhoneBookService } from "./phone-book.service";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  ImportEnrichmentBatchDto, ImportEnrichmentBatchDtoSchema, ResolveEnrichmentConflictDto,
  ResolveEnrichmentConflictDtoSchema,QueryEnrichmentConflicts,QueryEnrichmentConflictsSchema,
  CreatePhoneBookContactDto,
  CreatePhoneBookContactDtoSchema,
  QueryPhoneBookContactsDto,
  QueryPhoneBookContactsDtoSchema,
  SyncPhoneBookContactsDto,
  SyncPhoneBookContactsDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("phone-book")
@UseGuards(TenantIsolationGuard)
export class PhoneBookController {
  constructor(private readonly phoneBookService: PhoneBookService) {}

  @Post("sync")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async syncContacts(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SyncPhoneBookContactsDtoSchema))
    dto: SyncPhoneBookContactsDto,
  ) {
    return this.phoneBookService.syncContacts(tenantId, user, dto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async createManualContact(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreatePhoneBookContactDtoSchema))
    dto: CreatePhoneBookContactDto,
  ) {
    return this.phoneBookService.createManualContact(tenantId, user, dto);
  }

  @Get("export")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async exportContacts(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryPhoneBookContactsDtoSchema))
    query: QueryPhoneBookContactsDto,
    @Query("format") format: "csv" | "vcf" | "json" = "csv",
    @Res({ passthrough: true }) res?: Response,
  ) {
    const resolvedFormat = format === "vcf" || format === "json" ? format : "csv";
    const exported = await this.phoneBookService.exportContacts(
      tenantId,
      user,
      query,
      resolvedFormat,
    );

    if (resolvedFormat === "json") {
      return exported;
    }

    if (res && exported.format !== "json") {
      res.setHeader("Content-Type", exported.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${exported.filename}"`,
      );
      return exported.data;
    }

    return exported;
  }

  @Get("sync-logs")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async getSyncLogs(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query("limit") limit?: string,
  ) {
    return this.phoneBookService.getSyncLogs(
      tenantId,
      user,
      limit ? Number(limit) : 25,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listContacts(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryPhoneBookContactsDtoSchema))
    query: QueryPhoneBookContactsDto,
  ) {
    return this.phoneBookService.listContacts(tenantId, user, query);
  }

  @Post("enrichment/import")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  importEnrichmentBatch(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ImportEnrichmentBatchDtoSchema)) dto: ImportEnrichmentBatchDto,
  ) {
    return this.phoneBookService.importEnrichmentBatch(org, user, dto);
  }

  @Get("enrichment/batches")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  listEnrichmentBatches(@TenantId() org: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phoneBookService.listEnrichmentBatches(org, user);
  }

  @Get("enrichment/batches/:batchId")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  getEnrichmentBatch(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("batchId") id: string,
  ) {
    return this.phoneBookService.getEnrichmentBatch(org, user, id);
  }

  @Get("enrichment/conflicts")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  listEnrichmentConflicts(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(QueryEnrichmentConflictsSchema)) query: QueryEnrichmentConflicts,
  ) {
    return this.phoneBookService.listEnrichmentConflicts(org, user, query);
  }

  @Patch("enrichment/conflicts/:id/resolve")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  resolveEnrichmentConflict(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ResolveEnrichmentConflictDtoSchema))
    dto: ResolveEnrichmentConflictDto,
  ) {
    return this.phoneBookService.resolveEnrichmentConflict(org, user, id, dto);
  }

  @Post("enrichment/batches/:batchId/rollback")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  rollbackEnrichmentBatch(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("batchId") id: string,
  ) {
    return this.phoneBookService.rollbackEnrichmentBatch(org, user, id);
  }
}
