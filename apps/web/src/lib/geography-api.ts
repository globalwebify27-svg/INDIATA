import { INDIA_STATES_AND_UTS } from "@/superadmin/data/india-geography";
import { apiFetch } from "./api-client";

export interface ElectionConfig {
  code: string;
  name: string;
  levelSchemaJson: string[];
}

export interface LocationNode {
  id: string;
  name: string;
  code: string;
  levelType: string;
}

export const legacyElections = [
  ["VIDHAN_SABHA", "Vidhan Sabha (Assembly)"],
  ["LOK_SABHA", "Lok Sabha (Parliament)"],
  ["MUNICIPAL_CORP", "Municipal Corporation (Mahanagarpalika)"],
  ["ZILLA_PARISHAD", "Zilla Parishad & Panchayat Samiti"],
].map(([code, name]) => ({ code: code!, name: name!, levelSchemaJson: ["STATE", "DISTRICT"] }));

export async function getElectionTypes(signal: AbortSignal) {
  try {
    const { data } = await apiFetch<ElectionConfig[]>("/geography/election-types", { signal });
    if (data?.length && data.every(item => Array.isArray(item.levelSchemaJson))) return data;
  } catch (error) {
    if (signal.aborted) throw error;
  }
  return legacyElections;
}

export async function getGeoNodes(electionType: string, levelType: string, parent: LocationNode | undefined, signal: AbortSignal) {
  const params = new URLSearchParams({ electionType, levelType, limit: "200" });
  if (parent?.id) params.set("parentId", parent.id);
  const results: LocationNode[] = [];
  if (!parent || parent.id) {
    try {
      let page = 1;
      do {
        params.set("page", String(page++));
        const { data } = await apiFetch<{ items: LocationNode[]; total: number }>("/geography/nodes?" + params, { signal });
        results.push(...data.items);
        if (data.items.length < 200 || results.length >= data.total) break;
      } while (!signal.aborted);
    } catch (error) {
      if (signal.aborted) throw error;
      results.length = 0;
    }
  }
  // Partial coverage must still allow legacy free-text onboarding.
  const local = levelType === "STATE" ? INDIA_STATES_AND_UTS.map(s => s.name)
    : levelType === "DISTRICT" ? INDIA_STATES_AND_UTS.find(s => s.name === parent?.name)?.districts ?? [] : [];
  const unique = new Set(results.map(node => node.name));
  for (const name of local) {
    if (!unique.has(name)) results.push({ id: "", code: "", name, levelType });
  }
  return results;
}
