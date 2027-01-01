"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { MAX_ELECTORAL_IMPORT_CHUNK_ROWS, type ExcelVoterRowDto } from "@rajtantra/common-types";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { ApiError, apiFetch, getApiBaseUrl } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";
import type { ElectoralWorkbookMessage } from "./electoral-roll-workbook.worker";

interface BatchProgressState {
  batchId: string;
  status: string;
  percent: number;
  totalRows: number;
  processedRows: number;
  totalInserted: number;
  totalUpdated: number;
  totalWarnings: number;
  totalErrors: number;
}

interface BulkElectoralImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportCompleted: () => void;
}

const CHUNK_SIZE = MAX_ELECTORAL_IMPORT_CHUNK_ROWS;
const UPLOAD_CONCURRENCY = 3;
const REQUEST_TIMEOUT_MS = 45_000;
const RATE_LIMIT_RETRY_MS = 10_000;
const MAX_RATE_LIMIT_RETRIES = 6;
const POLL_INTERVAL_MS = 2_000;
const PROCESSING_IDLE_TIMEOUT_MS = 10 * 60_000;
const ERROR_PAGE_SIZE = 100;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function BulkElectoralImportModal({
  open,
  onClose,
  onImportCompleted,
}: BulkElectoralImportModalProps) {
  const ui = useUiText("voters");
  const { showToast } = useToast();
  const [fileName, setFileName] = useState<string>("");
  const [sheetName, setSheetName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ExcelVoterRowDto[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<BatchProgressState | null>(null);
  const [importErrors, setImportErrors] = useState<any[]>([]);
  const [newEdition, setNewEdition] = useState(false);
  const [revisionYear, setRevisionYear] = useState(String(new Date().getFullYear()));
  const [targetRollId, setTargetRollId] = useState<string | null>(null);
  const [queuedBatchId, setQueuedBatchId] = useState<string | null>(null);
  const [uploadedRows, setUploadedRows] = useState(0);
  const acknowledgedOffsets = useRef(new Set<number>());
  const parserRef = useRef<Worker | null>(null);
  const [errorPage, setErrorPage] = useState(0);
  const [hasMoreErrors, setHasMoreErrors] = useState(false);
  const [loadingErrors, setLoadingErrors] = useState(false);
  const previewParentRef = useRef<HTMLDivElement>(null);
  const errorsParentRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: parsedRows.length,
    getScrollElement: () => previewParentRef.current,
    estimateSize: () => 36,
    overscan: 12,
  });
  const errorVirtualizer = useVirtualizer({
    count: importErrors.length,
    getScrollElement: () => errorsParentRef.current,
    estimateSize: () => 32,
    overscan: 8,
  });

  useEffect(() => () => parserRef.current?.terminate(), []);

  const previewSummary = useMemo(() => {
    const booths = new Set<number>();
    let missingEpic = 0;
    for (const row of parsedRows) {
      booths.add(row.partNo);
      if (!row.epicId) missingEpic++;
    }
    return { total: parsedRows.length, boothsCount: booths.size, missingEpic };
  }, [parsedRows]);

  // A new edition starts a new batch. Resume always uses the same roll and chunk receipts.
  const prepareImport = (revised: boolean) => {
    setNewEdition(revised);
    setTargetRollId(null);
    setRevisionYear(String(new Date().getFullYear()));
    setProgress(null);
    setImportErrors([]);
    setQueuedBatchId(null);
    acknowledgedOffsets.current.clear();
    setUploadedRows(0);
    setErrorPage(0);
    setHasMoreErrors(false);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setIsParsing(true);
    prepareImport(false);
    setParsedRows([]);
    setFileName("");

    const finishParsing = () => {
      parserRef.current?.terminate();
      parserRef.current = null;
      setIsParsing(false);
    };
    const failParsing = (message: string) => {
      finishParsing();
      showToast("error", ui("Parse Failed"), message);
    };

    try {
      const parser = new Worker(new URL("./electoral-roll-workbook.worker.ts", import.meta.url));
      parserRef.current = parser;
      const rows: ExcelVoterRowDto[] = [];
      parser.onmessage = ({ data }: MessageEvent<ElectoralWorkbookMessage>) => {
        if (data.type === "rows") {
          rows.push(...data.rows);
          return;
        }
        if (data.type === "error") {
          failParsing(data.message);
          return;
        }

        finishParsing();
        setFileName(file.name);
        setSheetName(data.sheetName);
        setParsedRows(rows);
        showToast("success", ui("Excel Parsed"),
          ui("Loaded") + " " + String(rows.length.toLocaleString()) + " " + ui("rows from \"") + String(data.sheetName) + "\".");
      };
      parser.onerror = () => failParsing("Could not read Excel/CSV file.");
      parser.onmessageerror = () => failParsing("Could not read rows from the workbook parser.");
      parser.postMessage(file);
    } catch (error) {
      failParsing(error instanceof Error ? error.message : "Could not start the workbook parser.");
    }
  };

  const resolveOrCreateElectoralRollId = async (sampleAcNo: number): Promise<string> => {
    const constRes = await apiFetch<{ id: string; acNo: number }[]>("/electoral-rolls/constituencies");
    let constituencyId = constRes.data.find((item) => item.acNo === sampleAcNo)?.id;

    if (!constituencyId) {
      const createdConst = await apiFetch<any>("/electoral-rolls/constituencies", {
        method: "POST",
        body: JSON.stringify({
          acNo: sampleAcNo || 162,
          name: `Assembly Constituency ${sampleAcNo || 162}`,
          state: "Maharashtra",
          district: "Pune",
          electionType: "VIDHAN_SABHA",
        }),
      });
      constituencyId = createdConst.data?.id;
    }
    if (!constituencyId) throw new Error("Unable to resolve the import constituency.");
    const rollsRes = await apiFetch<{ id: string; isCurrent: boolean }[]>(
      `/electoral-rolls?${new URLSearchParams({ constituencyId })}`,
    );
    const currentRoll = rollsRes.data.find((roll) => roll.isCurrent);
    if (currentRoll && !newEdition) return currentRoll.id;

    const year = newEdition ? Number(revisionYear) : new Date().getFullYear();
    const createdRoll = await apiFetch<{ id: string }>("/electoral-rolls", {
      method: "POST",
      body: JSON.stringify({
        constituencyId,
        rollName: `AC-${sampleAcNo} Electoral Roll ${year}`,
        editionCode: `ROLL-${year}-${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0]}`,
        revisionYear: year,
        isCurrent: true,
      }),
    });
    return createdRoll.data.id;
  };

  const loadErrorPage = async (batchId: string, page: number) => {
    setLoadingErrors(true);
    try {
      const { data } = await apiFetch<{ errors: any[]; meta: { totalPages: number } }>(
        `/electoral-rolls/import-batches/${batchId}/errors?page=${page}&limit=${ERROR_PAGE_SIZE}`,
      );
      setImportErrors((previous) => page === 1 ? data.errors : [...previous, ...data.errors]);
      setErrorPage(page);
      setHasMoreErrors(page < data.meta.totalPages);
    } catch {
      setHasMoreErrors(true);
      showToast("error", ui("Import diagnostics unavailable"), ui("Try loading the flagged rows again."));
    } finally {
      setLoadingErrors(false);
    }
  };

  const handleStartAsyncImport = async () => {
    if (parsedRows.length === 0) return;
    setIsUploading(true);

    try {
      let batchId = queuedBatchId;
      if (!batchId) {
        const sampleAc = parsedRows[0]?.acNo || 162;
        const electoralRollId = targetRollId ?? (await resolveOrCreateElectoralRollId(sampleAc));
        setTargetRollId(electoralRollId);

        const batchRes = await apiFetch<{ id: string }>("/electoral-rolls/import-batches", {
          method: "POST",
          body: JSON.stringify({
            electoralRollId,
            fileName: fileName || "electoral-roll.xlsx",
            sheetName: sheetName || "Query3",
            totalRows: parsedRows.length,
          }),
        });

        const newBatchId: string = batchRes.data.id;
        batchId = newBatchId;
        setQueuedBatchId(newBatchId);
        setProgress({
          batchId: newBatchId,
          status: "PROCESSING",
          percent: 0,
          totalRows: parsedRows.length,
          processedRows: 0,
          totalInserted: 0,
          totalUpdated: 0,
          totalWarnings: 0,
          totalErrors: 0,
        });
      }

      const batchPath = `/electoral-rolls/import-batches/${batchId}`;
      const acknowledged = acknowledgedOffsets.current;
      let nextOffset = 0;
      let stopDispatch = false;
      let dispatchFailure: Error | undefined;

      const postChunk = async (offset: number, chunk: ExcelVoterRowDto[]) => {
        const body = JSON.stringify({ rows: chunk });
        for (let attempt = 0; !stopDispatch && !dispatchFailure; attempt++) {
          try {
            const { data } = await apiFetch<{ batchId: string; chunkSize: number }>(`${batchPath}/chunks/async`, {
              method: "POST",
              idempotencyKey: `roll-${batchId}-${offset}`,
              body,
              signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
            if (data?.batchId !== batchId || data.chunkSize !== chunk.length) {
              throw new Error("The server did not confirm receipt of this chunk.");
            }
            acknowledged.add(offset);
            setUploadedRows((count) => count + chunk.length);
            return;
          } catch (error) {
            if (!(error instanceof ApiError) || error.statusCode !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) {
              throw error;
            }
            await wait(RATE_LIMIT_RETRY_MS);
          }
        }
      };

      const dispatchWorker = async () => {
        while (!stopDispatch && !dispatchFailure && nextOffset < parsedRows.length) {
          const offset = nextOffset;
          nextOffset += CHUNK_SIZE;
          if (acknowledged.has(offset)) continue;

          const chunk = parsedRows.slice(offset, offset + CHUNK_SIZE);
          const firstRow = chunk[0];
          if (!firstRow) return;
          try {
            await postChunk(offset, chunk);
          } catch (error) {
            const message = error instanceof Error ? error.message : "The upload request failed.";
            const lastRow = chunk[chunk.length - 1] ?? firstRow;
            dispatchFailure ??= new Error(
              `Worksheet rows ${firstRow.sourceRowNumber}–${lastRow.sourceRowNumber}: ${message}`,
            );
          }
        }
      };

      let dispatchFinished = false;
      const dispatch = Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, dispatchWorker))
        .then(() => { dispatchFinished = true; });

      let finalProgress: BatchProgressState;
      try {
        let lastActivityAt = Date.now();
        let processedRows = 0;
        for (;;) {
          if (dispatchFailure) throw dispatchFailure;
          if (!dispatchFinished) lastActivityAt = Date.now();

          let batchProgress: BatchProgressState | undefined;
          let pollError: unknown;
          try {
            const response = await apiFetch<BatchProgressState>(`${batchPath}/progress`, {
              signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            });
            batchProgress = response.data;
          } catch (error) {
            if (
              error instanceof ApiError && error.statusCode < 500 &&
              ![408, 429, 499].includes(error.statusCode)
            ) throw error;
            pollError = error;
          }

          if (dispatchFailure) throw dispatchFailure;
          if (batchProgress) {
            setProgress(batchProgress);
            if (batchProgress.status === "FAILED") throw new Error("The import batch failed.");
            if (batchProgress.processedRows > parsedRows.length) {
              throw new Error("The batch processed more rows than expected.");
            }
            if (batchProgress.processedRows > processedRows) {
              processedRows = batchProgress.processedRows;
              lastActivityAt = Date.now();
            }
            if (dispatchFinished && batchProgress.processedRows === parsedRows.length) {
              finalProgress = batchProgress;
              break;
            }
          }

          if (dispatchFinished && Date.now() - lastActivityAt >= PROCESSING_IDLE_TIMEOUT_MS) {
            if (pollError) throw pollError;
            showToast("info", ui("Import progress paused"), ui("No new rows were processed for 10 minutes. Check this batch again to continue tracking it."));
            return;
          }
          await wait(POLL_INTERVAL_MS);
        }
      } finally {
        // Preserve acknowledgements from requests already in flight before offering Resume.
        stopDispatch = true;
        await dispatch;
      }

      if (!["COMPLETED", "COMPLETED_WITH_WARNINGS"].includes(finalProgress.status)) {
        const { data } = await apiFetch<{
          status: string;
          processedRows: number;
          insertedCount: number;
          updatedCount: number;
          warningCount: number;
          errorCount: number;
        }>(`${batchPath}/complete`, { method: "POST", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        if (
          !["COMPLETED", "COMPLETED_WITH_WARNINGS"].includes(data?.status) ||
          data.processedRows !== parsedRows.length
        ) {
          throw new Error("The server has not confirmed completion for every row.");
        }
        finalProgress = {
          ...finalProgress,
          status: data.status,
          percent: 100,
          processedRows: data.processedRows,
          totalInserted: data.insertedCount,
          totalUpdated: data.updatedCount,
          totalWarnings: data.warningCount,
          totalErrors: data.errorCount,
        };
      }

      setProgress(finalProgress);

      if (finalProgress.totalWarnings + finalProgress.totalErrors > 0) {
        void loadErrorPage(batchId, 1);
      }

      const applied = finalProgress.totalInserted + finalProgress.totalUpdated;
      showToast(
        applied ? "success" : "info",
        applied ? ui("Bulk Import Completed") : ui("No voters were changed"),
        applied
          ? ui("Inserted:") + " " + finalProgress.totalInserted.toLocaleString() +
            " · " + ui("Updated:") + " " + finalProgress.totalUpdated.toLocaleString()
          : ui("Check the flagged rows before retrying."),
      );
      onImportCompleted();
    } catch (err: any) {
      showToast(
        "error",
        ui("Import Error"),
        err?.message || `Failed to import against ${getApiBaseUrl()}`,
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!open) return null;

  const uploadPercent = parsedRows.length > 0
    ? Math.floor(uploadedRows / parsedRows.length * 1_000) / 10
    : 0;
  const batchFinished = progress?.status.startsWith("COMPLETED") || progress?.status === "FAILED";
  const canRetryEdition =
    progress?.status === "COMPLETED_WITH_WARNINGS" &&
    progress.totalInserted === 0 &&
    progress.totalUpdated === 0 &&
    importErrors.some((error) => error.errorCode === "POSITION_OCCUPIED");
  const invalidYear =
    newEdition && (!/^\d{4}$/.test(revisionYear) || Number(revisionYear) < 1950 || Number(revisionYear) > 2100);


  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {ui("Bulk Electoral Roll Upload")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {ui("Virtualized preview + BullMQ async queue with automatic duplicate & error detection")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* File Picker */}
          <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer transition">
            <Upload className="w-6 h-6 text-blue-600" />
            <div className="font-bold text-slate-800 dark:text-slate-200">
              {isParsing
                ? ui("Parsing Excel / CSV worksheet...")
                : fileName
                  ? `${fileName} (${sheetName})`
                  : ui("Click to select ECI Electoral Roll (.xlsx / .csv)")}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {ui("Uploads up to")} {CHUNK_SIZE.toLocaleString()} {ui("rows per request")}
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelected}
              className="hidden"
              disabled={isParsing || isUploading}
            />
          </label>

          {parsedRows.length > 0 && !queuedBatchId && (
            <div className="space-y-1.5 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={newEdition}
                  disabled={isUploading || !!targetRollId}
                  onChange={(event) => setNewEdition(event.target.checked)}
                  className="accent-blue-600"
                />
                {ui("New roll edition")}
              </label>
              {newEdition ? (
                <>
                  <label className="flex items-center gap-2">
                    {ui("Revision year")}
                    <input
                      type="number"
                      min={1950}
                      max={2100}
                      value={revisionYear}
                      onChange={(event) => setRevisionYear(event.target.value)}
                      disabled={isUploading || !!targetRollId}
                      aria-invalid={invalidYear}
                      className="w-24 rounded-lg border border-slate-200 bg-transparent px-2 py-1 dark:border-slate-700"
                    />
                  </label>
                  <p className="text-slate-500">
                    {ui("This becomes the current edition for this constituency. A unique EPIC updates the existing voter's age, part and serial. Earlier entries stay in history.")}
                  </p>
                </>
              ) : (
                <p className="text-slate-500">
                  {ui("Use the current edition for additional pages. Select New roll edition for a revised list with changed positions.")}
                </p>
              )}
            </div>
          )}

          {canRetryEdition && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
              <span className="flex-1">
                {ui("No rows were saved. A position is already taken in this edition. Check the part and serial, or use a new edition for a revised list.")}
              </span>
              <button
                type="button"
                disabled={isUploading || loadingErrors}
                onClick={() => prepareImport(true)}
                className="rounded-lg border border-amber-400 px-3 py-2 font-bold"
              >
                {ui("Retry as new roll edition")}
              </button>
            </div>
          )}

          {/* Summary KPIs */}
          {parsedRows.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">{ui("Parsed Rows")}</div>
                <div className="text-base font-black text-slate-900 dark:text-white">
                  {previewSummary.total.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">{ui("Detected Booths / Parts")}</div>
                <div className="text-base font-black text-blue-600">
                  {previewSummary.boothsCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">{ui("Missing EPIC Warnings")}</div>
                <div className="text-base font-black text-amber-600">
                  {previewSummary.missingEpic.toLocaleString()}
                </div>
              </div>
            </div>
          )}

          {/* Live BullMQ Progress Card */}
          {progress && (
            <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2.5">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2 text-slate-900 dark:text-white">
                  {progress.status.startsWith("COMPLETED") ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : isUploading ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  ) : null}
                  {ui("Batch")} {progress.batchId.slice(0, 8)} • {progress.status}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>{ui("Uploaded")} {uploadedRows.toLocaleString()} / {parsedRows.length.toLocaleString()} {ui("rows")}</span>
                <span className="text-blue-600 font-black">{uploadPercent}%</span>
              </div>
              <div role="progressbar" aria-label={ui("Rows uploaded")} aria-valuenow={uploadPercent}
                className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
              <div className="flex justify-between gap-2">
                <span>{ui("Processed")} {progress.processedRows.toLocaleString()} / {progress.totalRows.toLocaleString()} {ui("rows")}</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-black">{progress.percent}%</span>
              </div>
              <div role="progressbar" aria-label={ui("Rows processed")} aria-valuenow={progress.percent}
                className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                <div className="text-emerald-700 dark:text-emerald-400">{ui("Inserted:")} <b>{progress.totalInserted.toLocaleString()}</b></div>
                <div className="text-blue-700 dark:text-blue-400">{ui("Updated:")} <b>{progress.totalUpdated.toLocaleString()}</b></div>
                <div className="text-amber-700 dark:text-amber-400">{ui("Warnings/Errors:")} <b>{(progress.totalWarnings + progress.totalErrors).toLocaleString()}</b></div>
              </div>
            </div>
          )}

          {/* Virtualized 60fps Preview Table */}
          {parsedRows.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="grid grid-cols-12 bg-slate-100 dark:bg-slate-800 px-3 py-2 font-bold text-[11px] text-slate-700 dark:text-slate-300">
                <div className="col-span-1">{ui("Row")}</div>
                <div className="col-span-2">{ui("Booth / Sr")}</div>
                <div className="col-span-2">{ui("EPIC ID")}</div>
                <div className="col-span-4">{ui("Elector Name")}</div>
                <div className="col-span-1">{ui("Age/Sex")}</div>
                <div className="col-span-2">{ui("House No")}</div>
              </div>
              <div
                ref={previewParentRef}
                className="h-56 overflow-auto bg-white dark:bg-slate-900"
              >
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: "100%",
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((vRow) => {
                    const row = parsedRows[vRow.index];
                    if (!row) return null;
                    return (
                      <div
                        key={vRow.key}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${vRow.size}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        className="grid grid-cols-12 items-center px-3 border-b border-slate-100 dark:border-slate-800/80 text-[11px]"
                      >
                        <div className="col-span-1 font-mono text-slate-500">
                          {row.sourceRowNumber}
                        </div>
                        <div className="col-span-2 font-semibold">
                          #{row.partNo} / {row.slnoInPart}
                        </div>
                        <div className="col-span-2 font-mono truncate">
                          {row.epicId || "—"}
                        </div>
                        <div className="col-span-4 truncate font-medium text-slate-900 dark:text-slate-100">
                          {row.name || row.marathiName || ui("Missing Name")}
                        </div>
                        <div className="col-span-1">
                          {row.age ?? "—"}/{row.gender || "—"}
                        </div>
                        <div className="col-span-2 truncate text-slate-600 dark:text-slate-400">
                          {row.houseNo || "—"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Flagged Warnings / Errors */}
          {(importErrors.length > 0 || hasMoreErrors || loadingErrors) && (
            <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 space-y-1.5">
              <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>{ui("Flagged rows (")}{importErrors.length} {ui("loaded)")}</span>
              </div>
              <div ref={errorsParentRef} className="max-h-40 overflow-y-auto text-[11px]">
                <div className="relative" style={{ height: errorVirtualizer.getTotalSize() }}>
                  {errorVirtualizer.getVirtualItems().map((row) => {
                    const err = importErrors[row.index];
                    return (
                      <div key={err.id} data-index={row.index} ref={errorVirtualizer.measureElement}
                        className="absolute inset-x-0 top-0 flex justify-between gap-2 py-1 text-slate-700 dark:text-slate-300"
                        style={{ transform: `translateY(${row.start}px)` }}>
                        <span>{ui("Row #")}{err.sourceRowNumber}: <b>{err.errorCode}</b> — {err.message}</span>
                        <span className="font-mono text-slate-500">{err.epicId || ""}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              {hasMoreErrors && progress && (
                <button type="button" disabled={loadingErrors} className="text-xs underline"
                  onClick={() => void loadErrorPage(progress.batchId, errorPage + 1)}>
                  {loadingErrors ? ui("Loading…") : ui("Load more flagged rows")}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            {ui("Close")}
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0 || isParsing || isUploading || batchFinished || invalidYear}
            onClick={handleStartAsyncImport}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white shadow-xs cursor-pointer flex items-center gap-2"
          >
            {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isUploading
                ? !queuedBatchId ? ui("Starting import…") : uploadedRows < parsedRows.length ? ui("Uploading rows…") : ui("Processing import…")
                : queuedBatchId
                  ? uploadedRows < parsedRows.length ? ui("Resume upload") : ui("Check batch progress")
                  : newEdition
                    ? ui("Import new edition") + " (" + revisionYear + ")"
                    : `Start Bulk Import (${parsedRows.length.toLocaleString()} Rows)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
