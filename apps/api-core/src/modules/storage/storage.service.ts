import sharp from "sharp";
import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { env } from "../../config/env.config";
import { StorageProvider, isPrivateKey } from "./storage.provider";
import { CloudinaryStorageProvider } from "./cloudinary.provider";
import { S3CompatibleStorageProvider } from "./s3.provider";
import { LocalDiskStorageProvider } from "./local.provider";

export interface MultipartFile { originalname: string; mimetype: string; buffer: Buffer; size: number }
export const uploadLimit = env.STORAGE_MAX_FILE_SIZE_MB * 1024 * 1024;

@Injectable()
export class StorageService {
  private provider?: StorageProvider;
  private get active(): StorageProvider {
    if (this.provider) return this.provider;
    const cloud = [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET];
    const s3 = [env.S3_ACCESS_KEY_ID, env.S3_SECRET_ACCESS_KEY, env.S3_BUCKET];
    if (env.STORAGE_PROVIDER === "cloudinary" && cloud.every(Boolean)) return this.provider = new CloudinaryStorageProvider();
    if (env.STORAGE_PROVIDER === "s3" && s3.every(Boolean)) return this.provider = new S3CompatibleStorageProvider();
    if (env.NODE_ENV !== "production" && ![...cloud, ...s3].some(Boolean)) return this.provider = new LocalDiskStorageProvider();
    throw new ServiceUnavailableException("Configure credentials for the selected storage provider.");
  }

  folder(scope: string) {
    if (!/^(?:orgs\/[\w-]+\/(?:voters|branding|symbols|form6)|distributors\/[\w-]+\/(?:kyc|branding)|platform\/[\w-]+\/branding)$/.test(scope)) {
      throw new BadRequestException("Missing or invalid upload scope.");
    }
    return `${env.CLOUDINARY_FOLDER_PREFIX}/${env.NODE_ENV}/${scope}`;
  }

  async upload(file: MultipartFile | undefined, scope: string, options?: { preserveFormat?: boolean }) {
    const folder = this.folder(scope);
    if (!file?.buffer?.length || file.buffer.length > uploadLimit) throw new BadRequestException("Invalid upload size.");
    let mimeType = file.mimetype === "image/jpg" ? "image/jpeg" : file.mimetype;
    const privateFile = isPrivateKey(folder + "/");
    const b = file.buffer;
    const signatures: Record<string, boolean> = {
      "image/jpeg": b.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")),
      "image/png": b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
      "image/webp": b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
      "application/pdf": privateFile && b.toString("ascii", 0, 5) === "%PDF-",
    };
    if (signatures[mimeType] !== true) throw new BadRequestException("File type or signature is invalid.");
    let buffer: Buffer = b;
    let originalName = file.originalname;
    if (!options?.preserveFormat && (mimeType === "image/png" || mimeType === "image/jpeg")) {
      const maxDim = /\/(symbols|voters)$/.test(scope) ? 512 : 1600;
      try {
        buffer = await sharp(b, { limitInputPixels: 50_000_000 }).rotate()
          .resize({ width: maxDim, height: maxDim, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 82 }).toBuffer();
      } catch {
        throw new BadRequestException("Unable to decode image.");
      }
      originalName = originalName.replace(/\.[^.]+$/, "") + ".webp";
      mimeType = "image/webp";
    }
    const stored = await this.active.upload({ buffer, originalName, mimeType },
      { folder, visibility: privateFile ? "private" : "public", resourceType: mimeType === "application/pdf" ? "raw" : "image" });
    if (stored.url.length > 255 || stored.key.length > 255 || (!privateFile && stored.provider !== "local" && !stored.url.startsWith("https://"))) {
      await this.active.delete(stored.key);
      throw new ServiceUnavailableException("Storage returned an unsupported asset URL.");
    }
    return stored;
  }

  async privateContent(scope: string, key: string) {
    if (!isPrivateKey(key) || !key.startsWith(this.folder(scope) + "/") ||
        !/^[\da-f-]{36}\.(jpg|png|pdf|webp)$/.test(key.slice(this.folder(scope).length + 1))) {
      throw new BadRequestException("Invalid private document reference.");
    }
    if (this.active instanceof LocalDiskStorageProvider) return readFile(this.active.path(key));
    const response = await fetch(await this.active.getAccessUrl(key, { expiresInSeconds: 120 }));
    if (!response.ok) throw new ServiceUnavailableException("Document is unavailable.");
    return Buffer.from(await response.arrayBuffer());
  }
  async delete(key: string) { await this.active.delete(key); }
}
