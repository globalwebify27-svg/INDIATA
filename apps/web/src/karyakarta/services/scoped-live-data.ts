import { apiFetch } from "@/lib/api-client";

export function normalizeBoothNumber(value: string | number | null | undefined) {
  return String(value ?? "").trim().replace(/^booth\s*#?\s*|^#\s*/i, "");
}

export async function readScopedPages<T>(
  endpoint: string,
  field: string,
  signal: AbortSignal,
): Promise<T[]> {
  const records: T[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const separator = endpoint.includes("?") ? "&" : "?";
    const response = await apiFetch<{ meta: { totalPages: number } } & Record<string, unknown>>(
      `${endpoint}${separator}page=${page}`,
      { signal },
    );
    const rows = response.data?.[field];
    const pages = response.data?.meta?.totalPages;
    if (!response.success || !Array.isArray(rows) || typeof pages !== "number" || !Number.isInteger(pages)) {
      throw new Error("The server did not return the requested records.");
    }
    records.push(...rows);
    totalPages = pages;
  }
  return records;
}

export interface OwnSlipDispatch {
  id: string;
  voterId: string;
  boothNumber: string | null;
  channel: "THERMAL_58MM" | "WHATSAPP_DIGITAL" | "SMS_DIGITAL" | "PHYSICAL_DELIVERY";
  status: "GENERATED" | "PRINTED" | "DELIVERED" | "FAILED";
  dispatchedAt: string;
  dispatchedById: string | null;
  voter: { id: string; name: string; epicId: string; boothNumber: string };
}

export async function readOwnSlipDispatches(
  userId: string,
  assignedBooths: string[],
  signal: AbortSignal,
) {
  const allowedBooths = new Set(assignedBooths.map(normalizeBoothNumber).filter(Boolean));
  if (!allowedBooths.size) return [];
  const query = new URLSearchParams({ dispatchedById: userId, limit: "100" });
  const rows = await readScopedPages<OwnSlipDispatch>(`/slips?${query}`, "slips", signal);

  return rows.filter((row) => {
    const voterBooth = normalizeBoothNumber(row.voter?.boothNumber);
    const dispatchBooth = normalizeBoothNumber(row.boothNumber);
    return row.dispatchedById === userId &&
      allowedBooths.has(voterBooth) &&
      (!dispatchBooth || allowedBooths.has(dispatchBooth));
  });
}
