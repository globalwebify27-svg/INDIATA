import type { AppLanguage } from "@rajtantra/common-types";
import hindi from "./hi.json";
import marathi from "./mr.json";

export type UiNamespace = "common" | "nav" | "candidateDashboard" | "voters" | "office" | "karyakarta" | "distributor" | "superadmin" | "settings";
type Catalog = Partial<Record<UiNamespace, Record<string, string>>>;
const catalogs: Record<"mr" | "hi", Catalog> = { hi: hindi, mr: marathi };

// English source labels are stable keys within each feature namespace.
export function lookupUiText(language: AppLanguage, id: string): string | undefined {
  if (language === "en") return;
  const dot = id.indexOf(".");
  const namespace = id.slice(0, dot) as UiNamespace;
  return catalogs[language][namespace]?.[id.slice(dot + 1)];
}
