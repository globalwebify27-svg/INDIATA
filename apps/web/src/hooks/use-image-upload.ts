import { useEffect, useRef, useState } from "react";
import { apiFetch, getApiBaseUrl } from "@/lib/api-client";

export async function prepareImage(file: File, maxDim: number, preserveFormat: boolean) {
  if (preserveFormat || !["image/jpeg", "image/png"].includes(file.type) || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
    if (blob?.type !== "image/webp" || !blob.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: blob.type, lastModified: file.lastModified });
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

// Object URLs are owned by the hook and never enter the persisted form values.
export function useImageUpload() {
  const requests = useRef(new Map<string, { preview: string; controller: AbortController }>());
  const [previews, setPreviews] = useState<Record<string, string>>({});
  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const { preview, controller } of active.values()) { controller.abort(); URL.revokeObjectURL(preview); }
      active.clear();
    };
  }, []);
  async function upload(slot: string, file: File, folder: "voters" | "symbols" | "branding", endpoint = "/storage/upload", preserveFormat = /print|thermal|whatsapp/i.test(slot)) {
    const existing = requests.current.get(slot);
    if (existing) { existing.controller.abort(); URL.revokeObjectURL(existing.preview); }
    const controller = new AbortController();
    const preview = URL.createObjectURL(file);
    requests.current.set(slot, { preview, controller });
    setPreviews(prev => ({ ...prev, [slot]: preview }));
    try {
      const prepared = await prepareImage(file, folder === "branding" ? 1600 : 512, preserveFormat);
      if (controller.signal.aborted) return;
      const body = new FormData();
      body.append("file", prepared);
      body.append("folder", folder);
      if (preserveFormat) body.append("preserveFormat", "true");
      const { data } = await apiFetch<{ url: string }>(endpoint, { method: "POST", body, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!data.url || !/^(?:https:\/\/|\/uploads\/)/.test(data.url)) throw new Error("Invalid image upload response.");
      return data.url;
    } finally {
      if (requests.current.get(slot)?.controller === controller) {
        URL.revokeObjectURL(preview);
        requests.current.delete(slot);
        setPreviews(prev => { const next = { ...prev }; delete next[slot]; return next; });
      }
    }
  }
  return { upload, previews, busy: Object.keys(previews).length > 0 };
}

export function imageSource(value: string) {
  return value.startsWith("/uploads/") ? new URL(value, getApiBaseUrl()).href : value;
}
