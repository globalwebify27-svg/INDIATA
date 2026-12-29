import * as fs from "fs";
import * as path from "path";
import { z } from "zod";

// Auto-load .env file if available in environment
if (typeof process.loadEnvFile === "function") {
  const possiblePaths = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "apps/api-core/.env"),
    path.resolve(process.cwd(), "../../.env"),
    path.resolve(__dirname, "../../../.env"),
    path.resolve(__dirname, "../../../../.env"),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      try {
        process.loadEnvFile(p);
        break;
      } catch {
        // Continue if parse error or missing
      }
    }
  }
}

export const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  STORAGE_PROVIDER: z.enum(["cloudinary", "s3", "local"]).default("cloudinary"),
  STORAGE_MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(10),
  CLOUDINARY_FOLDER_PREFIX: z.string().regex(/^[a-zA-Z0-9_-]+$/).default("rajtantra"),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  S3_ENDPOINT: z.string().default(""),
  S3_REGION: z.string().default(""),
  S3_BUCKET: z.string().default(""),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  S3_PUBLIC_BASE_URL: z.string().default(""),
  API_PREFIX: z.string().default("/api/v1"),
  DATABASE_URL: z
    .string()
    .default("mysql://app_user:SecurePassword123@localhost:3306/election_db"),
  REDIS_TLS_INSECURE: z.enum(["true", "false"]).default("false"),
  REDIS_REQUIRED: z.enum(["true", "false"]).optional(),
  REDIS_URL: z.string().default("redis://:RedisAuthPass@localhost:6379/0"),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters")
    .default("rajtantra_dev_access_secret_super_secure_key_1234567890_abcdef"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters")
    .default("rajtantra_dev_refresh_secret_super_secure_key_0987654321_fedcba"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGIN: z
    .string()
    .default(
      "http://localhost:3000,http://localhost:3001,http://localhost:3002",
    ),
  WHATSAPP_PROVIDER: z.enum(["META_CLOUD", "BSP", ""]).default(""),
  WHATSAPP_API_URL: z.string().default("https://graph.facebook.com/v21.0"),
  WHATSAPP_ACCESS_TOKEN: z.string().default(""),
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(""),
  WHATSAPP_TEMPLATE_NAME: z.string().default("low_crowd_booth_alert"),
});

export type EnvConfig = z.infer<typeof EnvSchema>;

export function validateEnv(
  rawEnv: Record<string, unknown> = process.env,
): EnvConfig {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const errorDetails = result.error.errors
      .map((err) => `${err.path.join(".")}: ${err.message}`)
      .join(", ");
    throw new Error(`Environment validation failed: ${errorDetails}`);
  }
  return result.data;
}

export const env = validateEnv(process.env);

// Ensure process.env has values populated so Prisma and external tools can read them
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = env.DATABASE_URL;
}
for (const [key, val] of Object.entries(env)) {
  if (process.env[key] === undefined && val !== undefined) {
    process.env[key] = String(val);
  }
}

