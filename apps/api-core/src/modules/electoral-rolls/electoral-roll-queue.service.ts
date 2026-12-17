import {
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
const SUB_BATCH_SIZE = 500;

/**
 * BullMQ async chunk processor for 1,000-2,000+ row electoral roll uploads.
 * Splits incoming chunks into 500-row sub-batches to keep MySQL transactions short,
 * publishes live progress into Redis, and falls back gracefully if Redis is offline.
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
        await this.processChunkInSubBatches(job.data, job);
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
      const job = await this.queue.add("ingest-chunk", data);
      return {
        queued: true,
        mode: "BULLMQ",
        jobId: job.id ?? null,
        batchId: data.batchId,
        chunkSize: data.dto.rows.length,
      };
    }

    // Graceful fallback when Redis is unavailable locally
    await this.processChunkInSubBatches(data);
    return {
      queued: false,
      mode: "FALLBACK_SYNC",
      jobId: null,
      batchId: data.batchId,
      chunkSize: data.dto.rows.length,
    };
  }

  private async processChunkInSubBatches(
    data: VoterImportChunkJobData,
    job?: Job<VoterImportChunkJobData>,
  ): Promise<void> {
    const { organizationId, userId, batchId, dto } = data;
    const rows = dto.rows;

    for (let i = 0; i < rows.length; i += SUB_BATCH_SIZE) {
      const slice = rows.slice(i, i + SUB_BATCH_SIZE);
      const result = await this.electoralRollsService.ingestImportChunk(
        organizationId,
        userId,
        batchId,
        { rows: slice },
      );

      const totalRows = Math.max(1, result.batchProgress.totalRows || rows.length);
      const percent = Math.min(
        100,
        Math.round((result.batchProgress.processedRows / totalRows) * 100),
      );

      await this.redis.setJson(
        `import-progress:${organizationId}:${batchId}`,
        {
          batchId,
          status: "PROCESSING",
          percent,
          ...result.batchProgress,
          updatedAt: new Date().toISOString(),
        },
        3600,
      );

      if (job) {
        await job.updateProgress(percent);
      }
    }
  }
}
