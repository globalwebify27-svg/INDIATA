"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useMemo } from "react";
import {
  Search,
  Download,
  Eye,
  X,
  RefreshCw,
  ShieldCheck,
  Clock,
  ArrowRight,
  Database,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import {
  AuditActionType,
  AuditEventRecord,
  AuditSourceCategory,
  SEED_SYNCED_AUDIT_LOGS,
  inferAuditType,
  isVisibleToCandidateAudit,
  loadSyncedCandidateAuditLogs,
  loadPendingKaryakartaSyncQueue,
  syncAndMergePendingKaryakartaQueue,
} from "@/lib/audit-sync";

export type { AuditEventRecord };

const AUDIT_TYPE_OPTIONS: { value: "ALL" | AuditActionType; label: string }[] = [
  { value: "ALL", label: "All Audit Types" },
  { value: "VOTER_PROFILE_SURVEY", label: "Voter Profile & Survey Updates" },
  { value: "VOTER_SLIP_WHATSAPP", label: "Voter Slip & WhatsApp Delivery" },
  { value: "KARYAKARTA_PROVISION_EDIT", label: "Karyakarta Provisioning & Edits" },
  { value: "MASTER_FILTER_CHANGE", label: "Master Filters & Dropdown Changes" },
  { value: "CAMPAIGN_BROADCAST", label: "Campaign Broadcasts" },
  { value: "DATA_EXPORT_REPORT", label: "Data Exports & Report Downloads" },
  { value: "ELECTION_LIVE_POLLING", label: "Election-Day & Live Polling Edits" },
  { value: "OFFICE_GRIEVANCE", label: "Office Grievances & Visitor Logs" },
  { value: "LOGIN_SECURITY", label: "Login & Security Events" },
];

const STANDARD_MODULES = [
  "Total Voters",
  "Users & Karyakartas",
  "Filters & Master Options",
  "Campaign Control",
  "Office & Issues",
  "Live Polling",
  "Analytical Reports",
];

type CategoryFilterTab = "ALL" | AuditSourceCategory;

const CATEGORY_TABS: { id: CategoryFilterTab; label: string }[] = [
  { id: "ALL", label: "All Operations" },
  { id: "CANDIDATE_PORTAL", label: "Candidate Portal" },
  { id: "KARYAKARTA_APP", label: "Karyakarta App" },
  { id: "CAMPAIGN_SETTINGS", label: "Campaign & Settings" },
  { id: "DATA_ROLL_SYNC", label: "Data & Roll Syncs" },
];

const SOURCE_LABELS: Record<AuditSourceCategory, { label: string; cls: string }> = {
  CANDIDATE_PORTAL: {
    label: "Candidate Portal",
    cls: "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  },
  KARYAKARTA_APP: {
    label: "Karyakarta App",
    cls: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  CAMPAIGN_SETTINGS: {
    label: "Campaign & Settings",
    cls: "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800",
  },
  DATA_ROLL_SYNC: {
    label: "Data & Roll Syncs",
    cls: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
};

export function UserActivitiesAuditView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const [logs, setLogs] = useState<AuditEventRecord[]>(() =>
    SEED_SYNCED_AUDIT_LOGS.filter(isVisibleToCandidateAudit)
  );
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const [categoryTab, setCategoryTab] = useState<CategoryFilterTab>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [auditTypeFilter, setAuditTypeFilter] = useState<"ALL" | AuditActionType>("ALL");
  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState("ALL");
  const [selectedEvent, setSelectedEvent] = useState<AuditEventRecord | null>(null);

  useEffect(() => {
    const hydrate = () => {
      setLogs(loadSyncedCandidateAuditLogs());
      setPendingQueueCount(loadPendingKaryakartaSyncQueue().length);
    };
    hydrate();
    window.addEventListener("storage", hydrate);
    window.addEventListener("rajtantra:audit-updated", hydrate);
    return () => {
      window.removeEventListener("storage", hydrate);
      window.removeEventListener("rajtantra:audit-updated", hydrate);
    };
  }, []);

  const uniqueModules = useMemo(() => {
    const s = new Set<string>(STANDARD_MODULES);
    logs.forEach((l) => {
      if (l.module) s.add(l.module);
    });
    return Array.from(s);
  }, [logs]);

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      // Strictly enforce sync gate so unsynced Karyakarta activities never surface
      if (!isVisibleToCandidateAudit(item)) return false;

      if (categoryTab !== "ALL" && item.sourceCategory !== categoryTab) return false;

      if (auditTypeFilter !== "ALL") {
        const resolvedType = item.auditType || inferAuditType(item.action, item.module);
        if (resolvedType !== auditTypeFilter) return false;
      }

      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.actor.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        item.operationDescription.toLowerCase().includes(q) ||
        item.relatedRecord.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q) ||
        item.ipAddress.toLowerCase().includes(q);

      const matchesModule = moduleFilter === "ALL" || item.module === moduleFilter;
      const matchesOutcome = outcomeFilter === "ALL" || item.outcome === outcomeFilter;

      return matchesSearch && matchesModule && matchesOutcome;
    });
  }, [logs, categoryTab, auditTypeFilter, searchTerm, moduleFilter, outcomeFilter]);

  const handleSyncAndMergeKaryakartaDb = () => {
    if (pendingQueueCount === 0 || isSyncing) {
      showToast(
        "info",
        ui("Master Database Up to Date"),
        ui("All associated Karyakarta app databases are already synced and merged.")
      );
      return;
    }

    setIsSyncing(true);
    setTimeout(() => {
      const { mergedCount, updatedLogs } = syncAndMergePendingKaryakartaQueue();
      setLogs(updatedLogs);
      setPendingQueueCount(0);
      setIsSyncing(false);
      showToast(
        "success",
        ui("Karyakarta DB Synced & Merged"),
        String(mergedCount) + " " + ui("Karyakarta operation(s) merged into master database and unlocked with dual timestamps in Audit Log & Recent Activity Feed.")
      );
    }, 250);
  };

  const handleExportCsv = () => {
    const headers = [
      "Event ID",
      "Original Action Timestamp",
      "Master DB Sync Timestamp",
      "Source Category",
      "Performed By",
      "Role",
      "Module",
      "Action Code",
      "Operation Description",
      "Before / After Changes",
      "Related Record",
      "Outcome",
    ];

    const rows = filteredLogs.map((e) => {
      const diffText = (e.beforeAfter || [])
        .map((d) => `${d.field}: ${d.before} -> ${d.after}`)
        .join("; ");
      return [
        e.id,
        e.timestamp,
        e.syncedAt || e.timestamp,
        e.sourceCategory,
        `"${e.actor}"`,
        e.role,
        e.module,
        e.action,
        `"${e.operationDescription}"`,
        `"${diffText}"`,
        `"${e.relatedRecord}"`,
        e.outcome,
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Indiata_Audit_Log_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(
      "success",
      ui("Export Complete"),
      ui("Exported") + " " + String(filteredLogs.length) + " " + ui("synchronized audit log events to CSV.")
    );
  };

  return (
    <div className="space-y-5 pb-12 animate-fade-in">
      {/* HEADER CARD */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
              {ui("Centralized Governance & Compliance")}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <ShieldCheck className="w-3 h-3" />
              <span>{ui("Sync-Gated Visibility Active")}</span>
            </span>
            {pendingQueueCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <Database className="w-3 h-3" />
                <span>{pendingQueueCount} {ui("Unsynced Karyakarta Batch(es) Held Back")}</span>
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {ui("Audit Trails")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            {ui("Complete chronological log of all actions performed by the Candidate across the portal.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncAndMergeKaryakartaDb}
            disabled={isSyncing}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              pendingQueueCount > 0
                ? "bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-xs"
                : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
            <span>
              {pendingQueueCount > 0
                ? `Sync & Merge Karyakarta DB (${pendingQueueCount})`
                : ui("Verify Master DB Sync")}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{ui("Export Audit Trail CSV")}</span>
          </button>
        </div>
      </div>

      {/* SYNC-GATE INFO BANNER */}
      <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 flex items-start gap-2.5 text-xs">
        <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
          <strong className="text-slate-900 dark:text-white">{ui("Database Synchronization Policy:")}</strong>{" "}
          {ui("Karyakarta app actions are withheld from both this Audit Log and the War Room Recent Activity Feed until their updated mobile database is successfully synced and merged into the Candidate's master database. Each synced Karyakarta record preserves both its")} <strong>{ui("Original Action Timestamp")}</strong> {ui("and")} <strong>{ui("Master DB Sync Timestamp")}</strong>.
        </p>
      </div>

      {/* CATEGORY FILTER TABS */}
      <div className="flex items-center gap-2 flex-wrap">
        {CATEGORY_TABS.map((tab) => {
          const isActive = categoryTab === tab.id;
          const count =
            tab.id === "ALL"
              ? logs.filter(isVisibleToCandidateAudit).length
              : logs.filter((l) => isVisibleToCandidateAudit(l) && l.sourceCategory === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                  : "bg-white dark:bg-[#151E2D] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#29364A] hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <span>{ui(tab.label)}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* SEARCH & HORIZONTAL FILTER BAR */}
      <div className="bg-white dark:bg-[#151E2D] p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col lg:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={ui("Search audit trail by action, module, record, or details...")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs focus:ring-2 focus:ring-blue-500 text-slate-800 dark:text-white"
          />
        </div>

        <div className="w-full lg:w-60">
          <select
            value={auditTypeFilter}
            onChange={(e) => setAuditTypeFilter(e.target.value as "ALL" | AuditActionType)}
            className="w-full py-2 px-3 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs font-medium text-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            {AUDIT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {ui(opt.label)}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full lg:w-52">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="w-full py-2 px-3 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs font-medium text-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">{ui("All Modules")}</option>
            {uniqueModules.map((mod) => (
              <option key={mod} value={mod}>
                {mod}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full lg:w-40">
          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value)}
            className="w-full py-2 px-3 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs font-medium text-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">{ui("All Outcomes")}</option>
            <option value="SUCCESS">{ui("SUCCESS")}</option>
            <option value="FAILED">{ui("FAILED")}</option>
          </select>
        </div>
      </div>

      {/* AUDIT LOG TABLE */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-[#29364A] uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">{ui("Date / Time & Sync Status")}</th>
                <th className="py-3 px-4">{ui("Performed By")}</th>
                <th className="py-3 px-4">{ui("Module")}</th>
                <th className="py-3 px-4">{ui("Operation Description")}</th>
                <th className="py-3 px-4">{ui("Before → After Changes")}</th>
                <th className="py-3 px-4">{ui("Outcome")}</th>
                <th className="py-3 px-4 text-right">{ui("Inspect")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364A] text-slate-700 dark:text-slate-300">
              {filteredLogs.map((item) => {
                const srcMeta = SOURCE_LABELS[item.sourceCategory];
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* Date/Time & Sync Timestamp */}
                    <td className="py-3 px-4 whitespace-nowrap space-y-1">
                      <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{ui("Action:")} {item.timestamp}</span>
                      </div>
                      {item.sourceCategory === "KARYAKARTA_APP" && item.syncedAt && (
                        <div className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded inline-block">
                          {ui("DB Synced:")} {item.syncedAt}
                        </div>
                      )}
                    </td>

                    {/* Performed By */}
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {item.actor}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">
                          {item.role}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${srcMeta.cls}`}>
                          {srcMeta.label}
                        </span>
                      </div>
                    </td>

                    {/* Module */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                        {item.module}
                      </span>
                    </td>

                    {/* Operation Description */}
                    <td className="py-3 px-4 max-w-xs">
                      <span className="font-semibold text-slate-900 dark:text-white block">
                        {item.operationDescription}
                      </span>
                      <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 block mt-0.5">
                        {item.action} • {item.relatedRecord}
                      </span>
                    </td>

                    {/* Before -> After Changes */}
                    <td className="py-3 px-4 max-w-xs">
                      {item.beforeAfter && item.beforeAfter.length > 0 ? (
                        <div className="space-y-1">
                          {item.beforeAfter.slice(0, 2).map((diff, idx) => (
                            <div
                              key={idx}
                              className="text-[11px] flex items-center gap-1 flex-wrap bg-slate-50 dark:bg-slate-800/70 px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
                            >
                              <span className="font-bold text-slate-600 dark:text-slate-300">
                                {diff.field}:
                              </span>
                              <span className="text-rose-600 dark:text-rose-400 line-through">
                                {diff.before}
                              </span>
                              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                {diff.after}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">{item.details}</span>
                      )}
                    </td>

                    {/* Outcome */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.outcome === "SUCCESS"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.outcome === "FAILED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {item.outcome}
                      </span>
                    </td>

                    {/* Inspect */}
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEvent(item)}
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        title={ui("Inspect Operation & Diff")}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    {ui("No synchronized audit log entries match the active filters.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* EVENT INSPECTOR MODAL */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl shadow-xl max-w-lg w-full border border-slate-200 dark:border-[#29364A] overflow-hidden p-6 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div>
                <span className="text-[10px] font-mono text-slate-400 block">
                  {selectedEvent.id} • {SOURCE_LABELS[selectedEvent.sourceCategory].label}
                </span>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  {ui("Audit Operation Record")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Performed By:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {selectedEvent.actor}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Module:")}</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400">
                    {selectedEvent.module}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Original Action Timestamp:")}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {selectedEvent.timestamp}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Master DB Sync Timestamp:")}</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {selectedEvent.syncedAt || selectedEvent.timestamp}
                  </span>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1">
                  {ui("Operation Description:")}
                </span>
                <p className="p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium">
                  {selectedEvent.operationDescription}
                </p>
              </div>

              {selectedEvent.beforeAfter && selectedEvent.beforeAfter.length > 0 && (
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1">
                    {ui("Before & After Changes:")}
                  </span>
                  <div className="space-y-1.5">
                    {selectedEvent.beforeAfter.map((diff, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {diff.field}
                        </span>
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <span className="text-rose-600 dark:text-rose-400 line-through">
                            {diff.before}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                            {diff.after}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1">
                  {ui("Audit Details & Related Record:")}
                </span>
                <p className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedEvent.details}
                </p>
              </div>

              <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>
                  {ui("Origin:")} {selectedEvent.ipAddress} • {selectedEvent.device}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-4 mt-2">
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                {ui("Close Inspector")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
