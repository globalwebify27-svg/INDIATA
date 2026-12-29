import { randomUUID } from "node:crypto";
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import Redis, { RedisOptions } from "ioredis";
import { env } from "../config/env.config";

export interface BullMqConnectionConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
  tls?: { rejectUnauthorized: boolean };
  maxRetriesPerRequest: null;
}

/**
 * Tenant-aware Redis cache & coordination client.
 * Degrades gracefully when Redis is unavailable in local dev so API calls never crash.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isReady = false;
  private warnedOffline = false;

  private tlsOptions() {
    return { rejectUnauthorized: env.NODE_ENV === "production" || env.REDIS_TLS_INSECURE !== "true" };
  }

  get isAvailable(): boolean {
    return this.isReady && this.client !== null;
  }

  /**
   * Parses REDIS_URL into BullMQ-compatible connection options.
   */
  getBullMqConnection(): BullMqConnectionConfig {
    try {
      const parsed = new URL(env.REDIS_URL);
      const dbPath = parsed.pathname.replace("/", "");
      return {
        host: parsed.hostname || "localhost",
        port: Number(parsed.port || 6379),
        ...(parsed.password ? { password: decodeURIComponent(parsed.password) } : {}),
        db: dbPath ? Number(dbPath) || 0 : 0,
        ...(parsed.protocol === "rediss:" ? { tls: this.tlsOptions() } : {}),
        maxRetriesPerRequest: null,
      };
    } catch {
      return {
        host: "localhost",
        port: 6379,
        db: 0,
        maxRetriesPerRequest: null,
      };
    }
  }

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === "test") {
      return;
    }

    const useTls = env.REDIS_URL.startsWith("rediss://");
    const options: RedisOptions = {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2500,
      commandTimeout: 2500,
      ...(useTls ? { tls: this.tlsOptions() } : {}),
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 500, 2000);
      },
    };

    let timer: NodeJS.Timeout | undefined;
    try {
      this.client = new Redis(env.REDIS_URL, options);

      this.client.on("ready", () => {
        this.isReady = true;
        this.warnedOffline = false;
        this.logger.log("Connected to Redis 7.0 cache & BullMQ broker");
      });

      this.client.on("error", (err: Error) => {
        this.isReady = false;
        if (!this.warnedOffline) {
          this.warnedOffline = true;
          this.logger.warn(
            `Redis unavailable (${err.message}). Running with direct MySQL fallback.`,
          );
        }
      });

      this.client.on("end", () => {
        this.isReady = false;
      });

      const connectPromise = this.client.connect().catch(() => {
        // Error listener handles logging; allow app startup without Redis
      });

      // Never block NestJS port binding if Redis handshake stalls or times out
      await Promise.race([
        connectPromise,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, 2500);
          timer.unref();
        }),
      ]);
    } catch {
      this.isReady = false;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
      this.client = null;
      this.isReady = false;
    }
  }

  // A writer rotates the generation after commit. An overlapping reader can
  // only populate its old generation, which expires with the result TTL.
  async statsKey(organizationId: string, variant: string): Promise<string> {
    let generation = "initial";
    if (this.isAvailable) {
      try { generation = (await this.client!.get(`stats-version:${organizationId}`)) ?? generation; } catch {}
    }
    return `stats:${organizationId}:${generation}:${variant}`;
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.isAvailable) return null;
    try {
      const raw = await this.client!.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    if (!this.isAvailable) return;
    try {
      await this.client!.set(key, JSON.stringify(value), "EX", ttlSeconds);
    } catch {
      // Non-fatal cache write failure
    }
  }

  async del(key: string): Promise<void> {
    if (!this.isAvailable) return;
    try {
      await this.client!.del(key);
    } catch {
      // Non-fatal
    }
  }

  /**
   * Non-blocking SCAN-based prefix invalidation (safe for production Redis).
   */
  async invalidatePrefix(prefix: string): Promise<void> {
    if (!this.isAvailable) return;
    try {
      const organization = /^stats:([^:]+):$/.exec(prefix)?.[1];
      if (organization) {
        await this.client!.set(`stats-version:${organization}`, randomUUID());
        return;
      }
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.client!.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client!.del(...keys);
        }
      } while (cursor !== "0");
    } catch {
      // Non-fatal
    }
  }

  async isHealthy(): Promise<boolean> {
    if (!this.isAvailable) return false;
    try {
      const res = await this.client!.ping();
      return res === "PONG";
    } catch {
      return false;
    }
  }
}
