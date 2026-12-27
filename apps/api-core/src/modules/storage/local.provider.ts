import { mkdir, writeFile, unlink } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { StorageProvider, StorageFile, UploadOptions, makeKey, isPrivateKey } from "./storage.provider";

export class LocalDiskStorageProvider implements StorageProvider {
  path(key: string) {
    if (!/^[\w-]+(?:\/[\w-]+)*\/[\w-]+\.(jpg|png|webp|pdf)$/.test(key)) throw new Error("Invalid storage key");
    return resolve(process.cwd(), isPrivateKey(key) ? "private-uploads" : "uploads", key);
  }
  async upload(file: StorageFile, opts: UploadOptions) {
    const key = makeKey(file, opts);
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.buffer, { flag: "wx" });
    return { provider: "local", key, url: isPrivateKey(key) ? key : "/uploads/" + key, bytes: file.buffer.length, mimeType: file.mimeType };
  }
  async getAccessUrl(value: string) {
    const key = value.replace(/^\/uploads\//, "");
    if (isPrivateKey(key)) throw new Error("Use the authorized local document stream");
    return "/uploads/" + key;
  }
  async delete(value: string) { await unlink(this.path(value.replace(/^\/uploads\//, ""))); }
}
