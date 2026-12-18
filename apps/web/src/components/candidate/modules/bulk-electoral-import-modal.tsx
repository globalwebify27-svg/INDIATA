"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { MAX_ELECTORAL_IMPORT_CHUNK_ROWS } from "@rajtantra/common-types";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, getApiBaseUrl } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface ParsedExcelRow {
  sourceRowNumber: number;
  acNo: number;
  partNo: number;
  slnoInPart: number;
  sectionNo?: number;
  epicId?: string | null;
  firstName?: string | null;
  firstNameLocal?: string | null;
  lastName?: string | null;
  lastNameLocal?: string | null;
  name?: string | null;
  marathiName?: string | null;
  relation?: string | null;
  relativeName?: string | null;
  relativeNameLocal?: string | null;
  relativeLastName?: string | null;
  relativeLastNameLocal?: string | null;
  age?: number | null;
  gender?: string | null;
  houseNo?: string | null;
  address?: string | null;
  marathiAddress?: string | null;
  boothName?: string | null;
  boothNameMarathi?: string | null;
  pollingAddress?: string | null;
  ward?: string | null;
  prabhaag?: string | null;
  phone?: string | null;
}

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

const CHUNK_SIZE = Math.min(500, MAX_ELECTORAL_IMPORT_CHUNK_ROWS);
const ERROR_PAGE_SIZE = 100;

function pickCol(raw: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const val = raw[k];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val).trim();
    }
  }
  return "";
}

function mapRawSheetRow(raw: Record<string, unknown>, idx: number): ParsedExcelRow {
  const acNo = Number(pickCol(raw, ["AC_NO", "acNo", "ac_no"]) || 162) || 162;
  const partNo = Number(pickCol(raw, ["PART_NO", "partNo", "part_no", "BoothNo"]) || 1) || 1;
  const slnoInPart =
    Number(pickCol(raw, ["SLNOINPART", "slnoInPart", "serialNo", "SrNo"]) || idx + 1) ||
    idx + 1;
  const sectionRaw = pickCol(raw, ["section_no", "SECTION_NO", "sectionNo"]);
  const firstName = pickCol(raw, ["APPLICANT_FIRST_NAME", "firstName", "FirstName"]);
  const lastName = pickCol(raw, ["APPLICANT_LAST_NAME", "lastName", "LastName"]);
  const fullName =
    pickCol(raw, ["fullName", "name", "VoterName", "ENGLISH_NAME"]) ||
    [firstName, lastName].filter(Boolean).join(" ").trim() ||
    null;

  const firstNameLocal = pickCol(raw, ["APPLICANT_FIRST_NAME_L1", "firstNameLocal"]);
  const lastNameLocal = pickCol(raw, ["APPLICANT_LAST_NAME_L1", "lastNameLocal"]);
  const marathiName =
    pickCol(raw, ["marathiName", "MARATHI_NAME", "LOCAL_NAME"]) ||
    [firstNameLocal, lastNameLocal].filter(Boolean).join(" ").trim() ||
    null;

  const ageRaw = pickCol(raw, ["AGE", "age", "Age"]);
  const parsedAge = ageRaw ? Number(ageRaw) : null;

  return {
    sourceRowNumber: idx + 2,
    acNo,
    partNo,
    slnoInPart,
    ...(sectionRaw ? { sectionNo: Number(sectionRaw) || 0 } : {}),
    epicId: pickCol(raw, ["EPIC_NUMBER", "epicId", "EPIC_NO", "epicNo"]) || null,
    firstName: firstName || null,
    firstNameLocal: firstNameLocal || null,
    lastName: lastName || null,
    lastNameLocal: lastNameLocal || null,
    name: fullName,
    marathiName,
    relation: pickCol(raw, ["RELATION_TYPE", "relation"]) || null,
    relativeName: pickCol(raw, ["RELATION_NAME", "relativeName"]) || null,
    relativeNameLocal: pickCol(raw, ["RELATION_NAME_L1", "relativeNameLocal"]) || null,
    relativeLastName: pickCol(raw, ["RELATION_L_NAME", "relativeLastName"]) || null,
    relativeLastNameLocal: pickCol(raw, ["RLN_L_NM_V1", "relativeLastNameLocal"]) || null,
    age: parsedAge && Number.isFinite(parsedAge) ? parsedAge : null,
    gender: pickCol(raw, ["GENDER", "gender", "SEX"]) || null,
    houseNo: pickCol(raw, ["hno", "HOUSE_NO", "houseNo"]) || null,
    address: pickCol(raw, ["v_address_en", "address", "ADDRESS_EN"]) || null,
    marathiAddress: pickCol(raw, ["v_address", "marathiAddress", "ADDRESS_L1"]) || null,
    boothName: pickCol(raw, ["EnglishBoothAddress", "boothName", "BOOTH_NAME"]) || null,
    boothNameMarathi: pickCol(raw, ["BoothName", "boothNameMarathi"]) || null,
    pollingAddress: pickCol(raw, ["EnglishBoothAddress", "pollingAddress"]) || null,
    ward: pickCol(raw, ["ward", "WARD"]) || null,
    prabhaag: pickCol(raw, ["prabhaag", "PRABHAAG"]) || null,
    phone: pickCol(raw, ["phone", "mobile", "MOBILE"]) || null,
  };
}

export function BulkElectoralImportModal({
  open,
  onClose,
  onImportCompleted,
}: BulkElectoralImportModalProps) {
  const { showToast } = useToast();
  const [fileName, setFileName] = useState<string>("");
  const [sheetName, setSheetName] = useState<string>("");
  const [parsedRows, setParsedRows] = useState<ParsedExcelRow[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<BatchProgressState | null>(null);
  const [importErrors, setImportErrors] = useState<any[]>([]);
  const [queuedBatchId, setQueuedBatchId] = useState<string | null>(null);
  const [dispatchOffset, setDispatchOffset] = useState(0);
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

  useEffect(() => {
    if (!open) {
      setIsParsing(false);
    }
  }, [open]);

  const previewSummary = useMemo(() => {
    const booths = new Set(parsedRows.map((r) => r.partNo));
    const missingEpic = parsedRows.filter((r) => !r.epicId).length;
    return {
      total: parsedRows.length,
      boothsCount: booths.size,
      missingEpic,
    };
  }, [parsedRows]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsing(true);
    setProgress(null);
    setImportErrors([]);
    setQueuedBatchId(null);
    setDispatchOffset(0);
    setErrorPage(0);
    setHasMoreErrors(false);
    setParsedRows([]);
    setFileName("");

    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: "array" });
      const targetSheet =
        workbook.SheetNames.find((s) => s.toLowerCase() === "query3") ||
        workbook.SheetNames[0];

      if (!targetSheet) {
        showToast("error", "Empty Workbook", "No worksheet found in the selected file.");
        setIsParsing(false);
        return;
      }

      const sheet = targetSheet ? workbook.Sheets[targetSheet] : undefined;
      if (!sheet) {
        showToast("error", "Empty Worksheet", "Selected worksheet contains no readable cells.");
        setIsParsing(false);
        return;
      }
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      const mapped = rawJson.map(mapRawSheetRow);
      if (!mapped.length) throw new Error("The selected worksheet has no voter rows.");
      if (new Set(mapped.map((row) => row.acNo)).size > 1) {
        throw new Error("Upload one assembly constituency per import.");
      }

      setFileName(file.name);
      setSheetName(targetSheet);
      setParsedRows(mapped);
      showToast(
        "success",
        "Excel Parsed",
        `Loaded ${mapped.length.toLocaleString()} rows from "${targetSheet}".`,
      );
    } catch (err: any) {
      showToast("error", "Parse Failed", err?.message || "Could not read Excel/CSV file.");
    } finally {
      setIsParsing(false);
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
    if (currentRoll) return currentRoll.id;

    const createdRoll = await apiFetch<any>("/electoral-rolls", {
      method: "POST",
      body: JSON.stringify({
        constituencyId,
        rollName: `AC-${sampleAcNo || 162} Electoral Roll`,
        editionCode: `ROLL-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
        revisionYear: new Date().getFullYear(),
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
      showToast("error", "Import diagnostics unavailable", "Try loading the flagged rows again.");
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
        const electoralRollId = await resolveOrCreateElectoralRollId(sampleAc);

        const batchRes = await apiFetch<any>("/electoral-rolls/import-batches", {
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
      for (let offset = dispatchOffset; offset < parsedRows.length; offset += CHUNK_SIZE) {
        const chunk = parsedRows.slice(offset, offset + CHUNK_SIZE);
        await apiFetch(`/electoral-rolls/import-batches/${batchId}/chunks/async`, {
          method: "POST",
          idempotencyKey: `roll-${batchId}-${offset}`,
          body: JSON.stringify({ rows: chunk }),
        });
        setDispatchOffset(offset + chunk.length);
      }

      let readyToComplete = false;
      for (let attempt = 0; attempt < 120; attempt++) {
        const progRes = await apiFetch<BatchProgressState>(
          `/electoral-rolls/import-batches/${batchId}/progress`,
        );
        const p = progRes.data;
        setProgress(p);

        if (p.status === "FAILED") throw new Error("The import batch failed.");
        if (p.processedRows > parsedRows.length) throw new Error("The batch processed more rows than expected.");
        if (p.processedRows === parsedRows.length) {
          readyToComplete = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 800));
      }
      if (!readyToComplete) {
        showToast("info", "Import still processing", "Check this batch again to continue tracking its progress.");
        return;
      }

      const completed = await apiFetch<any>(
        `/electoral-rolls/import-batches/${batchId}/complete`,
        { method: "POST" },
      );
      if (
        !["COMPLETED", "COMPLETED_WITH_WARNINGS"].includes(completed.data?.status) ||
        completed.data.processedRows !== parsedRows.length
      ) {
        throw new Error("The server has not confirmed completion for every row.");
      }

      setProgress((prev) => ({
        ...(prev || {
          batchId,
          totalRows: parsedRows.length,
          processedRows: parsedRows.length,
          totalInserted: 0,
          totalUpdated: 0,
          totalWarnings: 0,
          totalErrors: 0,
        }),
        status: completed.data.status,
        percent: 100,
        processedRows: completed.data?.processedRows ?? parsedRows.length,
        totalInserted: completed.data?.insertedCount ?? prev?.totalInserted ?? 0,
        totalUpdated: completed.data?.updatedCount ?? prev?.totalUpdated ?? 0,
        totalWarnings: completed.data?.warningCount ?? prev?.totalWarnings ?? 0,
        totalErrors: completed.data?.errorCount ?? prev?.totalErrors ?? 0,
      }));

      if ((completed.data?.warningCount || 0) + (completed.data?.errorCount || 0) > 0) {
        void loadErrorPage(batchId, 1);
      }

      showToast(
        "success",
        "Bulk Import Completed",
        `Processed ${completed.data.processedRows.toLocaleString()} voter rows.`,
      );
      onImportCompleted();
    } catch (err: any) {
      showToast(
        "error",
        "Import Error",
        err?.message || `Failed to import against ${getApiBaseUrl()}`,
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!open) return null;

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
                Bulk Electoral Roll Upload (1,000–2,000 Rows/Batch)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Virtualized preview + BullMQ async queue with automatic duplicate &amp; error detection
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
                ? "Parsing Excel / CSV worksheet..."
                : fileName
                  ? `${fileName} (${sheetName})`
                  : "Click to select ECI Electoral Roll (.xlsx / .csv)"}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Chunks automatically into {CHUNK_SIZE.toLocaleString()}-row BullMQ background batches
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelected}
              className="hidden"
              disabled={isParsing || isUploading}
            />
          </label>

          {/* Summary KPIs */}
          {parsedRows.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">Parsed Rows</div>
                <div className="text-base font-black text-slate-900 dark:text-white">
                  {previewSummary.total.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">Detected Booths / Parts</div>
                <div className="text-base font-black text-blue-600">
                  {previewSummary.boothsCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">Missing EPIC Warnings</div>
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
                  ) : (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  )}
                  Batch {progress.batchId.slice(0, 8)} • {progress.status}
                </span>
                <span className="text-blue-600 font-black">{progress.percent}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="grid grid-cols-4 gap-2 text-[11px] pt-1">
                <div>Processed: <b>{progress.processedRows.toLocaleString()}</b></div>
                <div className="text-emerald-700 dark:text-emerald-400">Inserted: <b>{progress.totalInserted.toLocaleString()}</b></div>
                <div className="text-blue-700 dark:text-blue-400">Updated: <b>{progress.totalUpdated.toLocaleString()}</b></div>
                <div className="text-amber-700 dark:text-amber-400">Warnings/Errors: <b>{(progress.totalWarnings + progress.totalErrors).toLocaleString()}</b></div>
              </div>
            </div>
          )}

          {/* Virtualized 60fps Preview Table */}
          {parsedRows.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="grid grid-cols-12 bg-slate-100 dark:bg-slate-800 px-3 py-2 font-bold text-[11px] text-slate-700 dark:text-slate-300">
                <div className="col-span-1">Row</div>
                <div className="col-span-2">Booth / Sr</div>
                <div className="col-span-2">EPIC ID</div>
                <div className="col-span-4">Elector Name</div>
                <div className="col-span-1">Age/Sex</div>
                <div className="col-span-2">House No</div>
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
                          {row.name || row.marathiName || "Missing Name"}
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
                <span>Flagged rows ({importErrors.length} loaded)</span>
              </div>
              <div ref={errorsParentRef} className="max-h-40 overflow-y-auto text-[11px]">
                <div className="relative" style={{ height: errorVirtualizer.getTotalSize() }}>
                  {errorVirtualizer.getVirtualItems().map((row) => {
                    const err = importErrors[row.index];
                    return (
                      <div key={err.id} data-index={row.index} ref={errorVirtualizer.measureElement}
                        className="absolute inset-x-0 top-0 flex justify-between gap-2 py-1 text-slate-700 dark:text-slate-300"
                        style={{ transform: `translateY(${row.start}px)` }}>
                        <span>Row #{err.sourceRowNumber}: <b>{err.errorCode}</b> — {err.message}</span>
                        <span className="font-mono text-slate-500">{err.epicId || ""}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              {hasMoreErrors && progress && (
                <button type="button" disabled={loadingErrors} className="text-xs underline"
                  onClick={() => void loadErrorPage(progress.batchId, errorPage + 1)}>
                  {loadingErrors ? "Loading…" : "Load more flagged rows"}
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
            Close
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0 || isParsing || isUploading || Boolean(progress?.status.startsWith("COMPLETED"))}
            onClick={handleStartAsyncImport}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white shadow-xs cursor-pointer flex items-center gap-2"
          >
            {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {isUploading
                ? "Processing import…"
                : queuedBatchId
                  ? dispatchOffset < parsedRows.length ? "Resume upload" : "Check batch progress"
                  : `Start Bulk Import (${parsedRows.length.toLocaleString()} Rows)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
