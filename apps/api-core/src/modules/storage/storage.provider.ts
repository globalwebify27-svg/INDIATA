import { randomUUID } from "node:crypto";
import { BadRequestException } from "@nestjs/common";

export interface StorageFile { buffer: Buffer; originalName: string; mimeType: string }
export interface UploadOptions { folder: string; visibility: "public" | "private"; resourceType?: "image" | "raw" | "auto" }
export interface StoredFile { provider: string; key: string; url: string; bytes: number; mimeType: string }
export interface AccessOptions { expiresInSeconds?: number; downloadFilename?: string }
export interface StorageProvider {
  upload(file: StorageFile, opts: UploadOptions): Promise<StoredFile>;
  getAccessUrl(keyOrUrl: string, opts?: AccessOptions): Promise<string>;
  delete(keyOrUrl: string): Promise<void>;
}

export function makeKey(file: StorageFile, opts: UploadOptions) {
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[file.mimeType];
  if (!ext) throw new BadRequestException("Unsupported file type.");
  return `${opts.folder}/${randomUUID()}.${ext}`;
}
export function isPrivateKey(key: string) { return /\/(form6|kyc)\//.test(key); }
