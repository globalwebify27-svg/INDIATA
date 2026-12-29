import { env } from "../../config/env.config";
import { Controller, Get, ServiceUnavailableException, HttpCode, HttpStatus } from "@nestjs/common";
import { HealthService, HealthStatus } from "./health.service";
import { Public } from "../../common/decorators/public.decorator";

@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @Public()
  @HttpCode(HttpStatus.OK)
  async getHealth(): Promise<HealthStatus> {
    return this.healthService.checkHealth();
  }

  @Get("ready")
  @Public()
  async getReadiness(): Promise<HealthStatus> {
    const health = await this.healthService.checkHealth();
    const redisRequired = env.NODE_ENV === "production" || env.REDIS_REQUIRED === "true";
    if (health.database !== "healthy" || (redisRequired && health.redis !== "healthy")) {
      throw new ServiceUnavailableException({ ...health, status: "degraded" });
    }
    return health;
  }
}
