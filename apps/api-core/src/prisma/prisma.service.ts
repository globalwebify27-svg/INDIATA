import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from "@nestjs/common";
import { PrismaClient } from "@rajtantra/database";
import { env } from "../config/env.config";

/**
 * Ensures MySQL connection URLs always carry explicit pool bounds
 * for high-concurrency (22-30L scale) workloads.
 */
function buildPooledDatabaseUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", "20");
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "10");
    }
    if (!parsed.searchParams.has("connect_timeout")) {
      parsed.searchParams.set("connect_timeout", "10");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      datasources: {
        db: {
          url: buildPooledDatabaseUrl(env.DATABASE_URL),
        },
      },
      log:
        process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }

  async onModuleInit(): Promise<void> {
    const STARTUP_CONNECT_TIMEOUT_MS = 5000;
    let timer: NodeJS.Timeout | undefined;
    try {
      const connectPromise = this.$connect().then(() => "connected" as const);
      connectPromise.catch(() => undefined);

      const outcome = await Promise.race([
        connectPromise,
        new Promise<"timeout">((resolve) => {
          timer = setTimeout(() => resolve("timeout"), STARTUP_CONNECT_TIMEOUT_MS);
          timer.unref();
        }),
      ]);

      if (outcome === "connected") {
        this.logger.log("Successfully connected to MySQL database");
      } else {
        this.logger.warn(
          `MySQL initial connection exceeded ${STARTUP_CONNECT_TIMEOUT_MS}ms during startup; continuing boot in lazy-connect mode`,
        );
      }
    } catch (error) {
      this.logger.error(
        "Failed to connect to MySQL database during startup",
        error,
      );
      // We don't crash the entire app here to allow health check to report database status
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log("Disconnected from MySQL database");
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
