import { v2 as cloudinary, UploadApiResponse } from "cloudinary";
import { env } from "../../config/env.config";
import { StorageProvider, StorageFile, UploadOptions, AccessOptions, makeKey, isPrivateKey } from "./storage.provider";

export class CloudinaryStorageProvider implements StorageProvider {
  constructor() {
    cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
  }
  private asset(keyOrUrl: string) {
    const key = keyOrUrl.startsWith("https://") ? new URL(keyOrUrl).pathname.split(/\/v\d+\//)[1] : keyOrUrl;
    if (!key) throw new Error("Invalid asset reference");
    const raw = key.endsWith(".pdf");
    return { key, id: raw ? key : key.replace(/\.[^.]+$/, ""), resource_type: raw ? "raw" as const : "image" as const,
      type: isPrivateKey(key) ? "authenticated" : "upload" };
  }
  async upload(file: StorageFile, opts: UploadOptions) {
    const key = makeKey(file, opts);
    const asset = this.asset(key);
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader.upload_stream({ public_id: asset.id, resource_type: opts.resourceType ?? asset.resource_type,
        type: opts.visibility === "private" ? "authenticated" : "upload", overwrite: false },
        (error, value) => error || !value ? reject(error ?? new Error("Upload failed")) : resolve(value)).end(file.buffer);
    });
    return { provider: "cloudinary", key, url: opts.visibility === "private" ? key : this.deliveryUrl(key), bytes: result.bytes, mimeType: file.mimeType };
  }
  private deliveryUrl(key: string) {
    // Preserve original PNG/JPEG delivery for printer and messaging integrations.
    return cloudinary.url(key, { secure: true, ...(key.endsWith(".webp") && { fetch_format: "auto", quality: "auto" }) });
  }
  async getAccessUrl(keyOrUrl: string, opts: AccessOptions = {}) {
    const asset = this.asset(keyOrUrl);
    if (!isPrivateKey(asset.key)) return this.deliveryUrl(asset.key);
    const options = { type: asset.type, resource_type: asset.resource_type, expires_at: Math.floor(Date.now()/1000) + (opts.expiresInSeconds ?? 300), attachment: Boolean(opts.downloadFilename) };
    return cloudinary.utils.private_download_url(asset.id, asset.resource_type === "raw" ? "" : asset.key.split(".").pop()!, options);
  }
  async delete(keyOrUrl: string) {
    const { id, type, resource_type } = this.asset(keyOrUrl);
    await cloudinary.uploader.destroy(id, { type, resource_type, invalidate: true });
  }
}
