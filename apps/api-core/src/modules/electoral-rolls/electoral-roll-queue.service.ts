import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Queue, Worker, Job } from "bullmq";
import { IngestImportChunkDto } from "@rajtantra/common-types";
import { RedisService } from "../../redis/redis.service";
import { ElectoralRollsService } from "./electoral-rolls.service";

export interface VoterImportChunkJobData {
  organizationId: string;
  userId: string;
  batchId: string;
  dto: IngestImportChunkDto;
}

export const VOTER_IMPORT_QUEUE_NAME = "voter-import-chunks";

/**
 * BullMQ async chunk processor for 1,000-2,000+ row electoral roll uploads.
 * Each job commits one API chunk and can run synchronously when Redis is unavailable.
 */
@Injectable()
export class ElectoralRollQueueService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ElectoralRollQueueService.name);
  private queue: Queue<VoterImportChunkJobData> | null = null;
  private worker: Worker<VoterImportChunkJobData> | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly electoralRollsService: ElectoralRollsService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === "test") {
      return;
    }

    // Give RedisService a brief moment if connecting; only attach BullMQ when Redis is reachable
    if (!this.redis.isAvailable) {
      this.logger.warn(
        "BullMQ worker disabled (Redis not connected). Async endpoints will execute in chunked fallback mode.",
      );
      return;
    }

    const connection = this.redis.getBullMqConnection();
    this.queue = new Queue<VoterImportChunkJobData>(VOTER_IMPORT_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });

    this.worker = new Worker<VoterImportChunkJobData>(
      VOTER_IMPORT_QUEUE_NAME,
      async (job: Job<VoterImportChunkJobData>) => {
        await this.processChunk(job.data, job);
      },
      {
        connection,
        concurrency: 2,
      },
    );

    this.worker.on("failed", (job, err) => {
      this.logger.error(
        `BullMQ import job ${job?.id} failed for batch ${job?.data?.batchId}: ${err.message}`,
      );
    });

    this.logger.log("BullMQ voter-import worker initialized (concurrency=2)");
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
  }

  async enqueueChunk(data: VoterImportChunkJobData): Promise<{
    queued: boolean;
    mode: "BULLMQ" | "FALLBACK_SYNC";
    jobId: string | null;
    batchId: string;
    chunkSize: number;
  }> {
    if (this.queue && this.redis.isAvailable) {
      const firstRow = data.dto.rows[0]?.sourceRowNumber;
      const lastRow = data.dto.rows[data.dto.rows.length - 1]?.sourceRowNumber;
      if (firstRow === undefined || lastRow === undefined) {
        throw new BadRequestException("The import chunk is empty.");
      }
      const job = await this.queue.add("ingest-chunk", data, {
        jobId: `${data.batchId}-${firstRow}-${lastRow}`,
      });
      return {
        queued: true,
        mode: "BULLMQ",
        jobId: job.id ?? null,
        batchId: data.batchId,
        chunkSize: data.dto.rows.length,
      };
    }

    // Graceful fallback when Redis is unavailable locally
    await this.processChunk(data);
    return {
      queued: false,
      mode: "FALLBACK_SYNC",
      jobId: null,
      batchId: data.batchId,
      chunkSize: data.dto.rows.length,
    };
  }

  private async processChunk(
    data: VoterImportChunkJobData,
    job?: Job<VoterImportChunkJobData>,
  ): Promise<void> {
    const { organizationId, userId, batchId, dto } = data;
    const { batchProgress } = await this.electoralRollsService.ingestImportChunk(
      organizationId, userId, batchId, dto,
    );
    if (job) {
      const totalRows = Math.max(1, batchProgress.totalRows || dto.rows.length);
      const percent = Math.min(100, Math.floor((batchProgress.processedRows / totalRows) * 100));
      await job.updateProgress(percent).catch((error: Error) => {
        this.logger.warn(`Unable to update progress for import job ${job.id}: ${error.message}`);
      });
    }
  }
}
