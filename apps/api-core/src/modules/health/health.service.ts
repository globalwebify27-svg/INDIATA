import { Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { RedisService } from "../../redis/redis.service";

export interface HealthStatus {
  status: "ok" | "degraded";
  uptimeSeconds: number;
  database: "healthy" | "unreachable";
  redis: "healthy" | "fallback";
  timestamp: string;
  version: string;
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async checkHealth(): Promise<HealthStatus> {
    const [isDbHealthy, isRedisHealthy] = await Promise.all([
      this.prisma.isHealthy().catch(() => false),
      this.redis ? this.redis.isHealthy().catch(() => false) : Promise.resolve(false),
    ]);

    return {
      status: isDbHealthy ? "ok" : "degraded",
      uptimeSeconds: Math.floor(process.uptime()),
      database: isDbHealthy ? "healthy" : "unreachable",
      redis: isRedisHealthy ? "healthy" : "fallback",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
    };
  }
}
