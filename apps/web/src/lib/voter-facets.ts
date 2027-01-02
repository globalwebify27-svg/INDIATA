"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "./api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

type Facet = { name: string; count: number; id?: string };
const empty = {
  prabhaags: [], gans: [], booths: [], parts: [], karyakartas: [], surnames: [], colors: [],
  schemes: [], occupations: [], qualifications: [], castes: [], communityGroups: [],
  employmentStatuses: [], bloodGroups: [],
};
export type Facets = Record<keyof typeof empty, Facet[]>;

export function useVoterFacets(scope: string) {
  const [result, setResult] = useState<{ scope: string; facets: Facets }>();
  useEffect(() => {
    if (IS_DEV_PREVIEW) return;
    const controller = new AbortController();
    apiFetch<Facets>("/voters/filter-options", { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setResult({ scope, facets: { ...empty, ...data } });
      }).catch(() => { if (!controller.signal.aborted) setResult(undefined); });
    return () => controller.abort();
  }, [scope]);
  return result?.scope === scope ? result.facets : empty as Facets;
}
