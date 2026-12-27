import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env.config";
import { StorageFile, StorageProvider, UploadOptions, AccessOptions, makeKey, isPrivateKey } from "./storage.provider";

export class S3CompatibleStorageProvider implements StorageProvider {
  private client = new S3Client({ endpoint: env.S3_ENDPOINT || undefined, region: env.S3_REGION || "us-east-1",
    forcePathStyle: Boolean(env.S3_ENDPOINT), credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } });
  private base = (env.S3_PUBLIC_BASE_URL || (env.S3_ENDPOINT ? `${env.S3_ENDPOINT}/${env.S3_BUCKET}` :
    `https://${env.S3_BUCKET}.s3.${env.S3_REGION || "us-east-1"}.amazonaws.com`)).replace(/\/$/, "");
  private key(value: string) { return value.startsWith(this.base + "/") ? value.slice(this.base.length + 1) : value; }
  async upload(file: StorageFile, opts: UploadOptions) {
    const key = makeKey(file, opts);
    // Bucket/CDN read policy grants public access only to branding, voters and symbols prefixes.
    await this.client.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, Body: file.buffer, ContentType: file.mimeType }));
    return { provider: "s3", key, url: opts.visibility === "private" ? key : this.base + "/" + key, bytes: file.buffer.length, mimeType: file.mimeType };
  }
  async getAccessUrl(keyOrUrl: string, opts: AccessOptions = {}) {
    const key = this.key(keyOrUrl);
    if (!isPrivateKey(key)) return this.base + "/" + key;
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key,
      ResponseContentDisposition: opts.downloadFilename ? `attachment; filename*=UTF-8''${encodeURIComponent(opts.downloadFilename)}` : undefined }),
      { expiresIn: opts.expiresInSeconds ?? 300 });
  }
  async delete(keyOrUrl: string) { await this.client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: this.key(keyOrUrl) })); }
}
