import { binaryFreeBodySchema } from "@rajtantra/common-types";
import { UnprocessableEntityException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Logger } from "@nestjs/common";
import helmet from "helmet";
import compression from "compression";
import { json, static as expressStatic, urlencoded } from "express";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import { AppModule } from "./app.module";
import { env } from "./config/env.config";

async function bootstrap(): Promise<void> {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes({ transform(value, metadata) {
    if (metadata.type === "body" && !binaryFreeBodySchema.safeParse(value).success) {
      throw new UnprocessableEntityException("Upload binary files before saving.");
    }
    return value;
  } });

  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
  const frameAncestors = allowedOrigins.includes("*")
    ? ["*"]
    : [
        "'self'",
        ...allowedOrigins,
        "https://*.vercel.app",
        ...(env.NODE_ENV !== "production"
          ? ["http://localhost:*", "http://127.0.0.1:*"]
          : []),
      ];

  // Security Headers & HTTP Gzip/Deflate Compression (skips SSE streams)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      xFrameOptions: false,
      contentSecurityPolicy: {
        directives: {
          "frame-ancestors": frameAncestors,
        },
      },
    }),
  );
  app.use(
    compression({
      filter: (req, res) => {
        if (req.headers.accept === "text/event-stream") {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );
  app.use(json({ limit: "10mb" }));
  app.use(urlencoded({ extended: true, limit: "10mb" }));

  // Serve non-sensitive local uploads; Form 6 identity documents require signed authorized access
  const uploadsDir = join(process.cwd(), "uploads");
  if (!existsSync(uploadsDir)) {
    mkdirSync(uploadsDir, { recursive: true });
  }
  app.use("/uploads/form6", (_req: unknown, res: any) => {
    res.status(403).json({
      success: false,
      statusCode: 403,
      message: "Direct unauthenticated access to Form 6 documents is prohibited.",
    });
  });
  app.use("/uploads", expressStatic(uploadsDir));

  // CORS Configuration
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-side)
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/$/, "");

      // 1. Direct match with configured CORS_ORIGIN or wildcard
      if (
        allowedOrigins.includes("*") ||
        allowedOrigins.includes(normalizedOrigin)
      ) {
        return callback(null, true);
      }

      // 2. Automatically allow all Vercel deployments (*.vercel.app) & localhost
      try {
        const url = new URL(normalizedOrigin);
        if (
          url.hostname.endsWith(".vercel.app") ||
          url.hostname === "localhost" ||
          url.hostname === "127.0.0.1"
        ) {
          return callback(null, true);
        }
      } catch {
        // Fallback for non-URL origins
      }

      callback(new Error(`Origin ${origin} not allowed by CORS policy`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Request-Id",
      "X-Organization-Id",
      "Idempotency-Key",
    ],
  });

  // Versioned API Prefix: /api/v1
  app.setGlobalPrefix(env.API_PREFIX);

  logger.log(`Binding Rajtantra Core API to 0.0.0.0:${env.PORT}...`);
  await app.listen(env.PORT, "0.0.0.0");
  logger.log(
    `Rajtantra Core API successfully started on 0.0.0.0:${env.PORT} with prefix ${env.API_PREFIX}`,
  );
  logger.log(`Environment: ${env.NODE_ENV}`);
}

bootstrap().catch((err) => {
  console.error("Fatal error during NestJS bootstrap:", err);
  process.exit(1);
});
