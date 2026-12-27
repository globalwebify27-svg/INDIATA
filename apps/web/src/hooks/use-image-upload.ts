import { useEffect, useRef, useState } from "react";
import { apiFetch, getApiBaseUrl } from "@/lib/api-client";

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
  async function upload(slot: string, file: File, folder: "voters" | "symbols" | "branding", endpoint = "/storage/upload") {
    const existing = requests.current.get(slot);
    if (existing) { existing.controller.abort(); URL.revokeObjectURL(existing.preview); }
    const controller = new AbortController();
    const preview = URL.createObjectURL(file);
    requests.current.set(slot, { preview, controller });
    setPreviews(prev => ({ ...prev, [slot]: preview }));
    const body = new FormData();
    body.append("file", file);
    body.append("folder", folder);
    try {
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
