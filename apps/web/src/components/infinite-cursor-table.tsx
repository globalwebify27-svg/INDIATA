"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

type Meta = { totalRecords?: number; nextCursor?: string | null; hasMore?: boolean };
type Batch<T> = { rows: T[]; meta?: Meta };
type Loader<T> = (params: URLSearchParams, signal: AbortSignal) => Promise<Batch<T>>;

export function useInfiniteCursorTable<T>({
  scope, load, identify, preview, delay = 250,
}: {
  scope: string;
  load: Loader<T>;
  identify: (item: T) => string;
  preview?: T[];
  delay?: number;
}) {
  const latest = useRef({ load, identify });
  const [rows, setRows] = useState<T[]>(preview ?? []);
  const [meta, setMeta] = useState<Meta>();
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const next = useRef<() => void>(() => {});
  const scroll = useRef<HTMLDivElement>(null);
  const loadMore = useCallback(() => next.current(), []);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => { latest.current = { load, identify }; });

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    const seen = new Set<string>();
    let cursor: string | null = null;
    let busy = false;
    setRows([]);
    setMeta(undefined);
    setLoading(true);
    setError("");
    if (scroll.current) scroll.current.scrollTop = 0;

    async function fetchBatch() {
      if (busy || controller.signal.aborted) return;
      busy = true;
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ skipCount: String(Boolean(cursor)) });
      if (cursor) params.set("cursor", cursor);
      try {
        const { rows: items, meta: info } = await latest.current.load(params, controller.signal);
        if (controller.signal.aborted) return;
        if (info?.hasMore && (!info.nextCursor || info.nextCursor === cursor)) throw Error("Invalid page boundary.");
        const fresh = items.filter(row => {
          const id = latest.current.identify(row);
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        setRows(old => [...old, ...fresh]);
        setMeta(old => ({ ...old, ...info }));
        cursor = info?.nextCursor ?? null;
        next.current = cursor ? fetchBatch : () => {};
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Failed to load rows.");
      } finally {
        busy = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(() => {
      next.current = fetchBatch;
      void fetchBatch();
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
      next.current = () => {};
    };
  }, [scope, revision, delay, Boolean(preview)]);
  return { rows, setRows, scroll, loading, error, meta, loadMore, refresh };
}

type Paging = Pick<ReturnType<typeof useInfiniteCursorTable>, "scroll" | "meta" | "loading" | "error" | "loadMore">;

export function InfiniteTableSentinel({ table, columns }: { table: Paging; columns: number }) {
  const sentinel = useRef<HTMLTableRowElement>(null);
  const { loading, error, meta, scroll, loadMore } = table;
  useEffect(() => {
    if (!sentinel.current || loading || error || !meta?.hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadMore();
    }, { root: scroll.current, rootMargin: "0px 0px 140px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [loading, error, meta, scroll, loadMore]);
  if (!loading && !meta?.hasMore && !error) return null;
  return <tr ref={sentinel}><td colSpan={columns} className="py-2 text-center text-xs" aria-live="polite">
    {error ? <button type="button" onClick={loadMore}>{error} · Retry</button> : loading ? "Loading…" : <button type="button" onClick={loadMore}>Load more</button>}
  </td></tr>;
}

export function VirtualRows<T>({ rows, table, columns, children }: {
  rows: T[];
  table: Paging;
  columns: number;
  children: (item: T, index: number) => React.ReactElement;
}) {
  const virtual = useVirtualizer({
    count: rows.length, getScrollElement: () => table.scroll.current,
    estimateSize: () => 80, overscan: 6,
  });
  const items = virtual.getVirtualItems();
  const spacer = (height: number) => <tr aria-hidden="true"><td colSpan={columns} style={{ height: Math.max(0, height), padding: 0, border: 0 }} /></tr>;
  return <>
    {spacer(items[0]?.start ?? 0)}
    {items.map(({ index }) => React.cloneElement(children(rows[index]!, index) as React.ReactElement<React.HTMLAttributes<HTMLTableRowElement>>, {
      key: index, ...{ "data-index": index, ref: virtual.measureElement },
    }))}
    {spacer(virtual.getTotalSize() - (items.at(-1)?.end ?? 0))}
    <InfiniteTableSentinel table={table} columns={columns} />
  </>;
}
