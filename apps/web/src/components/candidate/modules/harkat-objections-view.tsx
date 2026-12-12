"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  FileWarning,
  Plus,
  Search,
  RefreshCw,
  FileCheck2,
  Download,
  ShieldAlert,
  CheckCircle2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface HarkatObjectionItem {
  id: string;
  objectionNumber: string;
  voterName: string;
  epicId?: string | null;
  boothNumber?: string | null;
  partNo?: number | null;
  slnoInPart?: number | null;
  objectionType: string;
  eciFormType: string;
  status: string;
  reason: string;
  proofUrls: string[];
  dossierBatchCode?: string | null;
  flaggedByName: string;
  createdAt: string;
}

interface HarkatStats {
  totalObjections: number;
  byForm: Array<{ form: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

interface CompiledDossier {
  dossierBatchCode: string;
  compiledAt: string;
  compiledBy: string;
  totalRecords: number;
  summary: {
    form7DeletionObjections: number;
    form8CorrectionObjections: number;
  };
  entries: Array<{
    srNo: number;
    objectionNumber: string;
    eciFormType: string;
    objectionType: string;
    voterName: string;
    epicId: string;
    boothNumber: string;
    partNo: number | string;
    slnoInPart: number | string;
    reason: string;
    proofCount: number;
    flaggedByName: string;
  }>;
}

const OBJECTION_TYPE_LABELS: Record<string, string> = {
  DUPLICATE_DUBAR: "Duplicate / Dubar Voter",
  WRONG_EPIC: "Wrong / Missing EPIC ID",
  WRONG_BOOTH: "Wrong Booth Allocation",
  SHIFTED_DECEASED: "Shifted / Deceased Voter",
  ADDRESS_MISMATCH: "Address Mismatch",
};

export function HarkatObjectionsView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const { showToast } = useToast();
  const [objections, setObjections] = useState<HarkatObjectionItem[]>([]);
  const [stats, setStats] = useState<HarkatStats | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [formFilter, setFormFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Flag modal
  const [showFlagModal, setShowFlagModal] = useState(false);
  const [selectedVoterId, setSelectedVoterId] = useState<string | null>(null);
  const [voterSearchQuery, setVoterSearchQuery] = useState("");
  const [voterSearchResults, setVoterSearchResults] = useState<any[]>([]);
  const [isSearchingVoters, setIsSearchingVoters] = useState(false);
  const [voterName, setVoterName] = useState("");
  const [epicId, setEpicId] = useState("");
  const [boothNumber, setBoothNumber] = useState("");
  const [partNo, setPartNo] = useState("");
  const [slnoInPart, setSlnoInPart] = useState("");
  const [objectionType, setObjectionType] = useState("DUPLICATE_DUBAR");
  const [reason, setReason] = useState("");
  const [proofUrl, setProofUrl] = useState("");

  useEffect(() => {
    if (!showFlagModal) return;
    const q = voterSearchQuery.trim();
    if (q.length < 2) {
      setVoterSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingVoters(true);
      try {
        const res = await apiFetch<any>(`/voters?search=${encodeURIComponent(q)}&limit=8`);
        const raw = res as any;
        const list = raw?.data?.voters ?? raw?.voters ?? (Array.isArray(raw?.data) ? raw.data : []);
        setVoterSearchResults(Array.isArray(list) ? list : []);
      } catch {
        setVoterSearchResults([]);
      } finally {
        setIsSearchingVoters(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [voterSearchQuery, showFlagModal]);

  // Dossier preview modal
  const [dossier, setDossier] = useState<CompiledDossier | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [syncingErrors, setSyncingErrors] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (search.trim()) params.set("q", search.trim());
      if (typeFilter) params.set("objectionType", typeFilter);
      if (formFilter) params.set("eciFormType", formFilter);
      if (statusFilter) params.set("status", statusFilter);

      const [listRes, statsRes] = await Promise.all([
        apiFetch<{ objections: HarkatObjectionItem[] }>(
          `/harkat/objections?${params.toString()}`,
        ),
        apiFetch<HarkatStats>("/harkat/stats"),
      ]);
      setObjections(listRes.data?.objections || []);
      setStats(statsRes.data || null);
    } catch (err) {
      showToast(
        "error",
        "Harkat Load Failed",
        err instanceof Error ? err.message : "Could not load objections",
      );
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter, formFilter, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFlagVoter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voterName.trim() || !reason.trim()) return;
    try {
      await apiFetch("/harkat/objections", {
        method: "POST",
        body: JSON.stringify({
          ...(selectedVoterId ? { voterId: selectedVoterId } : {}),
          voterName: voterName.trim(),
          epicId: epicId.trim() || null,
          boothNumber: boothNumber.trim() || null,
          partNo: partNo ? Number(partNo) : null,
          slnoInPart: slnoInPart ? Number(slnoInPart) : null,
          objectionType,
          reason: reason.trim(),
          proofUrls: proofUrl.trim() ? [proofUrl.trim()] : [],
        }),
      });
      showToast("success", "Harkat Flag Submitted", "Objection added to ECI verification queue.");
      setShowFlagModal(false);
      setSelectedVoterId(null);
      setVoterSearchQuery("");
      setVoterSearchResults([]);
      setVoterName("");
      setEpicId("");
      setBoothNumber("");
      setPartNo("");
      setSlnoInPart("");
      setReason("");
      setProofUrl("");
      await loadData();
    } catch (err) {
      showToast("error", "Flag Failed", err instanceof Error ? err.message : "Error");
    }
  };

  const handleStatusUpdate = async (id: string, status: string) => {
    try {
      await apiFetch(`/harkat/objections/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast("success", "Status Updated", `Objection marked ${status}.`);
      await loadData();
    } catch (err) {
      showToast("error", "Update Failed", err instanceof Error ? err.message : "Error");
    }
  };

  const handleSyncImportErrors = async () => {
    setSyncingErrors(true);
    try {
      const batchesRes = await apiFetch<{ batches: Array<{ id: string }> }>(
        "/electoral-rolls/import-batches?page=1&limit=1",
      );
      const latestBatch = batchesRes.data?.batches?.[0];
      if (!latestBatch) {
        showToast("info", "No Import Batches", "No Excel import batches found to sync.");
        return;
      }
      const res = await apiFetch<{ importedCount: number; message: string }>(
        "/harkat/objections/from-import-batch",
        {
          method: "POST",
          body: JSON.stringify({ importBatchId: latestBatch.id, limit: 100 }),
        },
      );
      showToast("success", "Import Errors Synced", res.data.message);
      await loadData();
    } catch (err) {
      showToast("error", "Sync Failed", err instanceof Error ? err.message : "Error");
    } finally {
      setSyncingErrors(false);
    }
  };

  const handleCompileDossier = async () => {
    setCompiling(true);
    try {
      const res = await apiFetch<CompiledDossier>("/harkat/dossier/compile", {
        method: "POST",
        body: JSON.stringify({
          ...(formFilter ? { eciFormType: formFilter } : {}),
        }),
      });
      setDossier(res.data);
      showToast(
        "success",
        "ECI Dossier Compiled",
        `${res.data.dossierBatchCode}: ${res.data.totalRecords} objections ready for Returning Officer.`,
      );
      await loadData();
    } catch (err) {
      showToast("error", "Compilation Failed", err instanceof Error ? err.message : "Error");
    } finally {
      setCompiling(false);
    }
  };

  const downloadDossierCsv = () => {
    if (!dossier) return;
    const headers = [
      "SrNo",
      "ObjectionNo",
      "ECIForm",
      "Type",
      "VoterName",
      "EPIC",
      "Booth",
      "PartNo",
      "SlNo",
      "Reason",
      "FlaggedBy",
    ];
    const rows = dossier.entries.map((e) =>
      [
        e.srNo,
        e.objectionNumber,
        e.eciFormType,
        e.objectionType,
        `"${e.voterName.replace(/"/g, '""')}"`,
        e.epicId,
        e.boothNumber,
        e.partNo,
        e.slnoInPart,
        `"${e.reason.replace(/"/g, '""')}"`,
        `"${e.flaggedByName.replace(/"/g, '""')}"`,
      ].join(","),
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${dossier.dossierBatchCode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const form7Count = stats?.byForm.find((f) => f.form === "FORM_7")?.count ?? 0;
  const form8Count = stats?.byForm.find((f) => f.form === "FORM_8")?.count ?? 0;
  const filedCount =
    stats?.byStatus.find((s) => s.status === "FILED_WITH_RO")?.count ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <FileWarning className="w-5 h-5 text-amber-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Voter Roll Claims & Objections (Harkat)
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Flag Duplicate (Dubar), Wrong EPIC, Wrong Booth, and Shifted/Deceased entries with proof and compile ECI Form 7 / Form 8 dossiers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFlagModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Flag Harkat Entry
          </button>
          {portalMode === "CANDIDATE" && (
            <>
              <button
                type="button"
                disabled={syncingErrors}
                onClick={handleSyncImportErrors}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-rose-500" />
                {syncingErrors ? "Syncing..." : "Sync Excel Errors"}
              </button>
              <button
                type="button"
                disabled={compiling}
                onClick={handleCompileDossier}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4" />
                {compiling ? "Compiling..." : "Compile Form 7/8 Dossier"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Harkat Flags</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats?.totalObjections ?? objections.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-rose-500 uppercase">Form 7 (Deletion / Dubar)</div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">{form7Count}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-blue-500 uppercase">Form 8 (Corrections)</div>
          <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{form8Count}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-emerald-500 uppercase">Filed With RO</div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {filedCount}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search voter name, EPIC, HRK #..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="">All Objection Types</option>
          {Object.entries(OBJECTION_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={formFilter}
          onChange={(e) => setFormFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="">All ECI Forms</option>
          <option value="FORM_7">ECI Form 7</option>
          <option value="FORM_8">ECI Form 8</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED_BY_BLA">Submitted by BLA</option>
          <option value="VERIFIED_BY_LEGAL">Verified by Legal</option>
          <option value="FILED_WITH_RO">Filed with RO</option>
          <option value="RESOLVED">Resolved</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading Harkat entries...</div>
        ) : objections.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No Claims & Objections entries found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Harkat #</th>
                  <th className="px-4 py-3">Voter & EPIC</th>
                  <th className="px-4 py-3">Type / Form</th>
                  <th className="px-4 py-3">Booth / Part / Sl</th>
                  <th className="px-4 py-3">Reason & Proof</th>
                  <th className="px-4 py-3">Status</th>
                  {portalMode === "CANDIDATE" && <th className="px-4 py-3">Legal Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {objections.map((obj) => (
                  <tr key={obj.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {obj.objectionNumber}
                      {obj.dossierBatchCode && (
                        <div className="text-[10px] text-slate-500">{obj.dossierBatchCode}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900 dark:text-white">{obj.voterName}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {obj.epicId || "Missing EPIC"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {OBJECTION_TYPE_LABELS[obj.objectionType] || obj.objectionType}
                      </span>
                      <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                        {obj.eciFormType}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      Booth #{obj.boothNumber || "-"} • Part {obj.partNo ?? "-"} / Sl{" "}
                      {obj.slnoInPart ?? "-"}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="text-slate-700 dark:text-slate-300 line-clamp-2">{obj.reason}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        By: {obj.flaggedByName} • {obj.proofUrls.length} proof(s)
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {obj.status}
                      </span>
                    </td>
                    {portalMode === "CANDIDATE" && (
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {obj.status !== "VERIFIED_BY_LEGAL" && obj.status !== "FILED_WITH_RO" && (
                            <button
                              type="button"
                              onClick={() => handleStatusUpdate(obj.id, "VERIFIED_BY_LEGAL")}
                              className="px-2 py-1 rounded bg-blue-50 text-blue-700 font-bold text-[10px] hover:bg-blue-100 cursor-pointer"
                            >
                              Verify
                            </button>
                          )}
                          {obj.status !== "FILED_WITH_RO" && (
                            <button
                              type="button"
                              onClick={() => handleStatusUpdate(obj.id, "FILED_WITH_RO")}
                              className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px] hover:bg-emerald-100 cursor-pointer"
                            >
                              Mark Filed
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: FLAG HARKAT ENTRY */}
      {showFlagModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleFlagVoter}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Flag Electoral Roll Anomaly (Harkat)
              </h3>
              <button type="button" onClick={() => setShowFlagModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {/* Search & Select Voter from Candidate DB */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Search &amp; Select Voter from Your Voter Database
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={voterSearchQuery}
                  onChange={(e) => setVoterSearchQuery(e.target.value)}
                  placeholder="Type voter name, EPIC ID, or mobile to auto-fill..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              {isSearchingVoters && (
                <p className="text-[11px] text-slate-400">Searching voter roll...</p>
              )}
              {selectedVoterId && (
                <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  <span>Linked to DB Voter: {voterName} ({epicId || "No EPIC"})</span>
                  <button
                    type="button"
                    onClick={() => setSelectedVoterId(null)}
                    className="text-rose-500 font-bold hover:underline"
                  >
                    Unlink
                  </button>
                </div>
              )}
              {voterSearchResults.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-950">
                  {voterSearchResults.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVoterId(v.id);
                        setVoterName(v.name || "");
                        setEpicId(v.epicId || "");
                        setBoothNumber(v.boothNumber ? String(v.boothNumber) : "");
                        setPartNo(v.partNo ? String(v.partNo) : v.boothNumber ? String(v.boothNumber) : "");
                        setSlnoInPart(v.serialNumber ? String(v.serialNumber) : "");
                        setVoterSearchResults([]);
                        setVoterSearchQuery("");
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-indigo-50 dark:hover:bg-slate-800 text-xs flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {v.name}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          EPIC: {v.epicId || "N/A"} • Booth #{v.boothNumber || "-"} • Sr {v.serialNumber || "-"}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-indigo-600 shrink-0">Select</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                value={voterName}
                onChange={(e) => setVoterName(e.target.value)}
                placeholder="Voter Name *"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                value={epicId}
                onChange={(e) => setEpicId(e.target.value)}
                placeholder="EPIC ID (e.g. MH/12/001)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={objectionType}
                onChange={(e) => setObjectionType(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 sm:col-span-2"
              >
                {Object.entries(OBJECTION_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                value={boothNumber}
                onChange={(e) => setBoothNumber(e.target.value)}
                placeholder="Booth # (e.g. 101)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={partNo}
                  onChange={(e) => setPartNo(e.target.value)}
                  placeholder="Part No"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="number"
                  value={slnoInPart}
                  onChange={(e) => setSlnoInPart(e.target.value)}
                  placeholder="Sl No"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <input
              value={proofUrl}
              onChange={(e) => setProofUrl(e.target.value)}
              placeholder="Supporting proof link / document reference (optional)"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Detailed legal objection reason..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFlagModal(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white hover:bg-amber-700 inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Submit Flag
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: COMPILED ECI DOSSIER */}
      {dossier && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  ECI Claims & Objections Dossier — {dossier.dossierBatchCode}
                </h3>
                <p className="text-xs text-slate-500">
                  Total: {dossier.totalRecords} • Form 7: {dossier.summary.form7DeletionObjections} • Form 8:{" "}
                  {dossier.summary.form8CorrectionObjections}
                </p>
              </div>
              <button type="button" onClick={() => setDossier(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] uppercase">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Form</th>
                    <th className="px-3 py-2">Voter / EPIC</th>
                    <th className="px-3 py-2">Part / Sl</th>
                    <th className="px-3 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dossier.entries.map((e) => (
                    <tr key={e.objectionNumber}>
                      <td className="px-3 py-2 font-mono">{e.srNo}</td>
                      <td className="px-3 py-2 font-bold">{e.eciFormType}</td>
                      <td className="px-3 py-2">
                        <div className="font-bold">{e.voterName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{e.epicId}</div>
                      </td>
                      <td className="px-3 py-2">
                        Part {e.partNo} / Sl {e.slnoInPart}
                      </td>
                      <td className="px-3 py-2">{e.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={downloadDossierCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download ECI CSV Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
