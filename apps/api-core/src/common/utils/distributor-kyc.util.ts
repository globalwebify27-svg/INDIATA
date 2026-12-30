import { StorageService } from "../../modules/storage/storage.service";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, unlink } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { BadRequestException, Logger } from "@nestjs/common";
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
  if (mimetype === "image/webp") return buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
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

export async function validateAndSaveKycFile(file: UploadedKycFilePayload | undefined, owner: string) {
  if (!file || file.size > MAX_KYC_FILE_BYTES || !hasValidKycDocumentSignature(file.buffer, file.mimetype)) {
    throw new BadRequestException("Choose a JPG, PNG, WebP, or PDF document under 5 MB.");
  }
  const stored = await new StorageService().upload(file, `distributors/${owner}/kyc`);
  return { fileKey: stored.key, fileName: file.originalname, mimeType: stored.mimeType };
}

// Existing installations may still have files in the original private directory.
export function resolvePrivateKycFilePath(value: string | null | undefined, owner: string): string | null {
  if (!value || !/^[\w-]+$/.test(owner) || !value.startsWith(owner + "/")) return null;
  const name = value.slice(owner.length + 1);
  if (!/^[\w-]+\.(pdf|jpg|jpeg|png|webp)$/i.test(name)) return null;
  const path = join(PRIVATE_KYC_ROOT, owner, name);
  return existsSync(path) ? path : null;
}

async function promoteStagedKycFile(storage: StorageService, value: string, distributorId: string) {
  const legacy = resolvePrivateKycFilePath(value, "staging");
  const buffer = legacy ? await readFile(legacy) : await storage.privateContent("distributors/staging/kyc", value);
  const mimetype = value.endsWith(".webp") ? "image/webp" : value.endsWith(".pdf") ? "application/pdf" : value.endsWith(".png") ? "image/png" : "image/jpeg";
  const stored = await storage.upload({ buffer, mimetype, originalname: basename(value), size: buffer.length }, `distributors/${distributorId}/kyc`);
  return stored.key;
}

export async function withPromotedKycFiles<T>(
  distributorId: string,
  staged: string[],
  persist: (keys: string[]) => Promise<T>,
): Promise<T> {
  const storage = new StorageService();
  const promoted: string[] = [];
  let committed = false;
  try {
    for (const key of staged) {
      promoted.push(await promoteStagedKycFile(storage, key, distributorId));
    }
    const result = await persist(promoted);
    committed = true;
    return result;
  } finally {
    const cleanup = committed ? [...new Set(staged)] : promoted;
    const results = await Promise.allSettled(cleanup.map(async key => {
      const legacy = committed && resolvePrivateKycFilePath(key, "staging");
      if (legacy) await unlink(legacy);
      else await storage.delete(key);
    }));
    if (results.some(result => result.status === "rejected")) {
      Logger.warn("A private KYC upload could not be cleaned up.", "KycStorage");
    }
  }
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
