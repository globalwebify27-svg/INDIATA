import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { BadRequestException } from "@nestjs/common";
import { env } from "../../config/env.config";

function resolvePrivateKycRoot(): string {
  const cwd = process.cwd();
  if (existsSync(resolve(join(cwd, "apps", "api-core")))) {
    return resolve(join(cwd, "apps", "api-core", "private-uploads", "distributor-kyc"));
  }
  return resolve(join(cwd, "private-uploads", "distributor-kyc"));
}

const PRIVATE_KYC_ROOT = resolvePrivateKycRoot();
const MAX_KYC_FILE_BYTES = 5 * 1024 * 1024;

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91${digits.slice(2)}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  return raw.trim();
}

export function maskAadhaar(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 12) return "XXXX-XXXX-XXXX";
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function hashAadhaar(digits: string): string {
  return createHash("sha256")
    .update(`aadhaar:${digits}:${env.JWT_ACCESS_SECRET}`)
    .digest("hex");
}

export function encryptAadhaar(digits: string): string {
  const key = createHash("sha256")
    .update(`kyc-aes:${env.JWT_ACCESS_SECRET}`)
    .digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(digits, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function hasValidKycDocumentSignature(buffer: Buffer, mimetype: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isPdf =
    buffer.subarray(0, 4).toString("ascii") === "%PDF";

  if (mimetype === "image/jpeg" || mimetype === "image/jpg") return isJpeg;
  if (mimetype === "image/png") return isPng;
  if (mimetype === "application/pdf") return isPdf;
  return false;
}

export interface UploadedKycFilePayload {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export function validateAndSaveKycFile(
  file: UploadedKycFilePayload | undefined,
  folderKey: string,
): { fileKey: string; fileName: string; mimeType: string } {
  if (!file || !file.buffer) {
    throw new BadRequestException("KYC document file is required.");
  }
  if (file.size > MAX_KYC_FILE_BYTES) {
    throw new BadRequestException("KYC document exceeds 5 MB maximum file size.");
  }
  const allowedMimes = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
  if (!allowedMimes.includes(file.mimetype)) {
    throw new BadRequestException("Only JPG, PNG, or PDF documents are accepted for KYC.");
  }
  if (!hasValidKycDocumentSignature(file.buffer, file.mimetype)) {
    throw new BadRequestException("Uploaded KYC file signature does not match its declared type.");
  }

  const safeFolder = folderKey.replace(/[^a-zA-Z0-9_-]/g, "") || "staging";
  const destDir = resolve(join(PRIVATE_KYC_ROOT, safeFolder));
  if (!destDir.startsWith(PRIVATE_KYC_ROOT)) {
    throw new BadRequestException("Invalid storage path.");
  }
  if (!existsSync(destDir)) {
    mkdirSync(destDir, { recursive: true });
  }

  const ext =
    file.mimetype === "application/pdf"
      ? ".pdf"
      : extname(file.originalname || "").toLowerCase() === ".png" || file.mimetype === "image/png"
      ? ".png"
      : ".jpg";

  const storedName = `${Date.now()}-${randomBytes(8).toString("hex")}${ext}`;
  const fullPath = join(destDir, storedName);
  writeFileSync(fullPath, file.buffer);

  return {
    fileKey: `${safeFolder}/${storedName}`,
    fileName: file.originalname,
    mimeType: file.mimetype,
  };
}

export function promoteStagedKycFile(fileKey: string | undefined, distributorId: string): string | null {
  if (!fileKey) return null;
  const normalized = fileKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const safeId = distributorId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) return normalized;

  if (!normalized.startsWith("staging/")) {
    return normalized;
  }

  const fileName = normalized.slice("staging/".length).replace(/[^a-zA-Z0-9._-]/g, "");
  if (!fileName) return normalized;

  let sourcePath = resolve(join(PRIVATE_KYC_ROOT, normalized));
  if (!sourcePath.startsWith(PRIVATE_KYC_ROOT) || !existsSync(sourcePath)) {
    const recovered = findFileBySafeBasename(fileName);
    if (!recovered) {
      return normalized;
    }
    sourcePath = recovered;
  }

  const targetDir = resolve(join(PRIVATE_KYC_ROOT, safeId));
  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true });
  }
  const targetPath = join(targetDir, fileName);
  try {
    renameSync(sourcePath, targetPath);
    return `${safeId}/${fileName}`;
  } catch {
    return normalized;
  }
}

function findFileBySafeBasename(safeName: string): string | null {
  if (!safeName || !existsSync(PRIVATE_KYC_ROOT)) return null;
  const cleanName = basename(safeName).replace(/[^a-zA-Z0-9._-]/g, "");
  if (!cleanName || cleanName !== safeName) return null;

  try {
    const entries = readdirSync(PRIVATE_KYC_ROOT, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = resolve(join(PRIVATE_KYC_ROOT, entry.name, cleanName));
      if (candidate.startsWith(PRIVATE_KYC_ROOT) && existsSync(candidate)) {
        return candidate;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function resolvePrivateKycFilePath(fileKey: string | null | undefined): string | null {
  if (!fileKey) return null;
  const normalized = fileKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const candidate = resolve(join(PRIVATE_KYC_ROOT, normalized));
  if (candidate.startsWith(PRIVATE_KYC_ROOT) && existsSync(candidate)) {
    return candidate;
  }
  const fallbackName = basename(normalized).replace(/[^a-zA-Z0-9._-]/g, "");
  return findFileBySafeBasename(fallbackName);
}

export function parseFlaggedFields(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
