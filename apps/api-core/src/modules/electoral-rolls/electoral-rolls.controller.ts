import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from "@nestjs/common";
import { interval, Observable, from } from "rxjs";
import { switchMap, takeWhile } from "rxjs/operators";
import { ElectoralRollsService } from "./electoral-rolls.service";
import { ElectoralRollQueueService } from "./electoral-roll-queue.service";
import { SkipTimeout } from "../../common/interceptors/timeout.interceptor";
import { TenantIsolationGuard } from "../../common/guards/tenant-isolation.guard";
import { TenantId } from "../../common/decorators/tenant.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  AuthenticatedUser,
  CreateConstituencyDto,
  CreateConstituencyDtoSchema,
  CreateElectoralRollDto,
  CreateElectoralRollDtoSchema,
  IngestImportChunkDto,
  IngestImportChunkDtoSchema,
  QueryImportBatchesDto,
  QueryImportBatchesDtoSchema,
  QueryImportErrorsDto,
  QueryImportErrorsDtoSchema,
  ResolveImportErrorDto,
  ResolveImportErrorDtoSchema,
  StartVoterImportBatchDto,
  StartVoterImportBatchDtoSchema,
  UserRole,
} from "@rajtantra/common-types";

@Controller("electoral-rolls")
@UseGuards(TenantIsolationGuard)
export class ElectoralRollsController {
  constructor(
    private readonly electoralRollsService: ElectoralRollsService,
    private readonly electoralRollQueue: ElectoralRollQueueService,
  ) {}

  @Get("constituencies")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listConstituencies(@TenantId() tenantId: string) {
    return this.electoralRollsService.listConstituencies(tenantId);
  }

  @Post("constituencies")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async createConstituency(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(CreateConstituencyDtoSchema)) dto: CreateConstituencyDto,
  ) {
    return this.electoralRollsService.createConstituency(tenantId, dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  async listRolls(
    @TenantId() tenantId: string,
    @Query("constituencyId") constituencyId?: string,
  ) {
    return this.electoralRollsService.listElectoralRolls(tenantId, constituencyId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async createRoll(
    @TenantId() tenantId: string,
    @Body(new ZodValidationPipe(CreateElectoralRollDtoSchema)) dto: CreateElectoralRollDto,
  ) {
    return this.electoralRollsService.createElectoralRoll(tenantId, dto);
  }

  @Patch(":id/activate")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async activateRoll(@TenantId() tenantId: string, @Param("id") id: string) {
    return this.electoralRollsService.activateElectoralRoll(tenantId, id);
  }

  @Get("import-batches")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async listBatches(
    @TenantId() tenantId: string,
    @Query(new ZodValidationPipe(QueryImportBatchesDtoSchema)) query: QueryImportBatchesDto,
  ) {
    return this.electoralRollsService.listImportBatches(tenantId, query);
  }

  @Post("import-batches")
  @HttpCode(HttpStatus.CREATED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async startBatch(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(StartVoterImportBatchDtoSchema))
    dto: StartVoterImportBatchDto,
  ) {
    return this.electoralRollsService.startImportBatch(tenantId, user.id, dto);
  }

  @Get("import-batches/:batchId")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async getBatch(@TenantId() tenantId: string, @Param("batchId") batchId: string) {
    return this.electoralRollsService.getImportBatch(tenantId, batchId);
  }

  @Post("import-batches/:batchId/chunks")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async ingestChunk(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("batchId") batchId: string,
    @Body(new ZodValidationPipe(IngestImportChunkDtoSchema)) dto: IngestImportChunkDto,
  ) {
    return this.electoralRollsService.ingestImportChunk(tenantId, user.id, batchId, dto);
  }

  @Post("import-batches/:batchId/chunks/async")
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async ingestChunkAsync(
    @TenantId() tenantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("batchId") batchId: string,
    @Body(new ZodValidationPipe(IngestImportChunkDtoSchema)) dto: IngestImportChunkDto,
  ) {
    return this.electoralRollQueue.enqueueChunk({
      organizationId: tenantId,
      userId: user.id,
      batchId,
      dto,
    });
  }

  @Get("import-batches/:batchId/progress")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async getBatchProgress(
    @TenantId() tenantId: string,
    @Param("batchId") batchId: string,
  ) {
    return this.electoralRollsService.getImportBatchProgress(tenantId, batchId);
  }

  @Sse("import-batches/:batchId/progress/stream")
  @SkipTimeout()
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  streamBatchProgress(
    @TenantId() tenantId: string,
    @Param("batchId") batchId: string,
  ): Observable<MessageEvent> {
    return interval(1000).pipe(
      switchMap(() =>
        from(this.electoralRollsService.getImportBatchProgress(tenantId, batchId)),
      ),
      takeWhile(
        (progress) => {
          const st = String((progress as Record<string, unknown>).status || "");
          return (
            st !== "COMPLETED" &&
            st !== "COMPLETED_WITH_WARNINGS" &&
            st !== "FAILED"
          );
        },
        true,
      ),
      switchMap((progress) =>
        from(Promise.resolve({ data: progress } as MessageEvent)),
      ),
    );
  }

  @Post("import-batches/:batchId/complete")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async completeBatch(@TenantId() tenantId: string, @Param("batchId") batchId: string) {
    return this.electoralRollsService.completeImportBatch(tenantId, batchId);
  }

  @Get("import-batches/:batchId/errors")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async listErrors(
    @TenantId() tenantId: string,
    @Param("batchId") batchId: string,
    @Query(new ZodValidationPipe(QueryImportErrorsDtoSchema)) query: QueryImportErrorsDto,
  ) {
    return this.electoralRollsService.listImportErrors(tenantId, batchId, query);
  }

  @Patch("import-errors/:errorId/resolve")
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  async resolveError(
    @TenantId() tenantId: string,
    @Param("errorId") errorId: string,
    @Body(new ZodValidationPipe(ResolveImportErrorDtoSchema)) dto: ResolveImportErrorDto,
  ) {
    return this.electoralRollsService.resolveImportError(tenantId, errorId, dto);
  }

  @Get("voters/:voterId/history")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA)
  history(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("voterId") id: string,
  ) {
    return this.electoralRollsService.voterHistory(org, user, id);
  }

  @Post("import-batches/:batchId/rollback")
  @Roles(UserRole.SUPER_ADMIN, UserRole.CANDIDATE_ADMIN)
  rollback(
    @TenantId() org: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param("batchId") id: string,
  ) {
    return this.electoralRollsService.rollbackImportBatch(org, user.id, id);
  }
}
