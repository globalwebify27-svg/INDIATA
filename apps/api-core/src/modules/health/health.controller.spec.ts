import { HealthController } from "./health.controller";
import { HealthService, HealthStatus } from "./health.service";

describe("HealthController", () => {
  let controller: HealthController;
  let service: jest.Mocked<HealthService>;

  beforeEach(() => {
    service = {
      checkHealth: jest.fn(),
    } as unknown as jest.Mocked<HealthService>;
    controller = new HealthController(service);
  });

  it("should return health status payload", async () => {
    const mockHealth: HealthStatus = {
      status: "ok",
      uptimeSeconds: 120,
      database: "healthy",
      redis: "healthy",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
    };
    service.checkHealth.mockResolvedValue(mockHealth);

    const result = await controller.getHealth();
    expect(result).toEqual(mockHealth);
  });

  it.each(["unreachable", "healthy"])("returns 503 for unavailable required dependencies (%s DB)", async (database) => {
    const { env } = await import("../../config/env.config");
    const prior = env.REDIS_REQUIRED;
    try {
      env.REDIS_REQUIRED = "true";
      service.checkHealth.mockResolvedValue({ database, redis: "fallback" } as HealthStatus);
      await expect(controller.getReadiness()).rejects.toMatchObject({ status: 503 });
    } finally {
      env.REDIS_REQUIRED = prior;
    }
  });
});
