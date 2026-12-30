"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api-client";

type Booth = {
  boothNumber: string;
  boothName: string;
  pollingCentre?: string;
  actualRegisteredVoters: number;
};

export function useBoothDirectory() {
  const [booths, setBooths] = useState<Booth[]>([]);
  const [query, setQuery] = useState("");
  const delayedQuery = useDebouncedValue(query, 300);
  const [status, setStatus] = useState("Loading booths…");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const rows: Booth[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const { data } = await apiFetch<{ booths: Booth[]; meta: { totalPages: number } }>(
          `/booths?lightweight=true&limit=100&page=${page}`, { signal },
        );
        rows.push(...data.booths);
        totalPages = data.meta.totalPages;
        page++;
      } while (page <= totalPages && !signal.aborted);
      if (signal.aborted) return;
      setBooths(rows.sort((a, b) => a.boothNumber.localeCompare(b.boothNumber, "en", { numeric: true })));
      setStatus(rows.length ? "" : "No booths available in this constituency.");
    }
    void load().catch((error) => {
      if (!signal.aborted) setStatus(error.message || "Unable to load booths.");
    });
    return () => controller.abort();
  }, []);
  const matches = useMemo(() => booths.filter((b) =>
    [b.boothNumber, b.boothName, b.pollingCentre].join(" ").toLowerCase().includes(delayedQuery.trim().toLowerCase()),
  ), [booths, delayedQuery]);
  const search = (
    <>
      <input type="search" value={query} placeholder="Search booth number or name"
        onChange={(event) => setQuery(event.target.value)}
        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 mb-2" />
      {(status || !matches.length) && <p role="status" className="text-xs py-2">{status || "No matching booths"}</p>}
    </>
  );
  return { booths, matches, search };
}

export function BoothPicker({ selected, onChange }: { selected: string[]; onChange: (values: string[]) => void }) {
  const { matches, search } = useBoothDirectory();
  return (
    <>
      {search}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
        {matches.map(({ boothNumber, boothName, actualRegisteredVoters }) => {
          const active = selected.includes(boothNumber);
          return (
            <button key={boothNumber} type="button" aria-pressed={active}
              onClick={() => onChange(active ? selected.filter((n) => n !== boothNumber) : [...selected, boothNumber])}
              className={`p-2 rounded-xl border text-center cursor-pointer transition-all font-bold ${active
                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-900 dark:text-blue-300"
                : "bg-slate-50 dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300"}`}>
              Booth #{boothNumber}
              <span className="block font-medium break-words">{boothName}</span>
              <span className="font-normal">{actualRegisteredVoters.toLocaleString("en-IN")} voters</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
