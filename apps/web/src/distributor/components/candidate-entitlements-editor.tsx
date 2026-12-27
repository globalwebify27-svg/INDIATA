"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  Sparkles,
  History,
  MapPin,
  Building2,
  FileSpreadsheet,
  Users,
  ShieldCheck,
  Search,
  Check,
  Info,
} from "lucide-react";
import {
  CandidateFeatureEntitlements,
  KARYAKARTA_ACCESS_MODULES,
  type KaryakartaAccessModuleCode,
} from "@rajtantra/common-types";

export interface ScopedKaryakartaSummary {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  status: string;
  hasAiSeat?: boolean;
  assignedBooths?: string[];
  extraPermissions: string[];
}

interface CandidateEntitlementsEditorProps {
  mode: "onboarding" | "control-panel";
  featureEntitlements: CandidateFeatureEntitlements;
  onChangeEntitlements: (next: CandidateFeatureEntitlements) => void;
  karyakartas?: ScopedKaryakartaSummary[];
  karyakartaModuleAccess?: Record<string, string[]>;
  onChangeKaryakartaAccess?: (next: Record<string, string[]>) => void;
  defaultKaryakartaPermissions?: string[];
  onChangeDefaultKaryakartaPermissions?: (next: string[]) => void;
  candidateName?: string;
}

export function CandidateEntitlementsEditor({
  mode,
  featureEntitlements,
  onChangeEntitlements,
  karyakartas = [],
  karyakartaModuleAccess = {},
  onChangeKaryakartaAccess,
  defaultKaryakartaPermissions = [],
  onChangeDefaultKaryakartaPermissions,
  candidateName,
}: CandidateEntitlementsEditorProps) {
  const ui = useUiText("distributor");
  const [karyakartaSearch, setKaryakartaSearch] = useState("");
  const [expandedModule, setExpandedModule] = useState<string>("AI_MODE");

  const toggleAiMaster = (enabled: boolean) => {
    onChangeEntitlements({
      ...featureEntitlements,
      aiMode: {
        ...featureEntitlements.aiMode,
        enabled,
      },
    });
  };

  const toggleAiSub = (
    key: "strategicAi" | "headerAiMode" | "voiceAutofill" | "familyMapping",
    checked: boolean,
  ) => {
    onChangeEntitlements({
      ...featureEntitlements,
      aiMode: {
        ...featureEntitlements.aiMode,
        [key]: checked,
      },
    });
  };

  const toggleReportExport = (
    key: "pdfExport" | "excelExport",
    checked: boolean,
  ) => {
    onChangeEntitlements({
      ...featureEntitlements,
      reportsExport: {
        ...featureEntitlements.reportsExport,
        [key]: checked,
      },
    });
  };

  const toggleDefaultKaryakartaPerm = (code: KaryakartaAccessModuleCode) => {
    if (!onChangeDefaultKaryakartaPermissions) return;
    const exists = defaultKaryakartaPermissions.includes(code);
    onChangeDefaultKaryakartaPermissions(
      exists
        ? defaultKaryakartaPermissions.filter((c) => c !== code)
        : [...defaultKaryakartaPermissions, code],
    );
  };

  const toggleKaryakartaForModule = (
    moduleCode: string,
    karyakartaId: string,
  ) => {
    if (!onChangeKaryakartaAccess) return;
    const current = karyakartaModuleAccess[moduleCode] || [];
    const exists = current.includes(karyakartaId);
    const updatedList = exists
      ? current.filter((id) => id !== karyakartaId)
      : [...current, karyakartaId];

    onChangeKaryakartaAccess({
      ...karyakartaModuleAccess,
      [moduleCode]: updatedList,
    });
  };

  const setAllForModule = (moduleCode: string, selectAll: boolean) => {
    if (!onChangeKaryakartaAccess) return;
    onChangeKaryakartaAccess({
      ...karyakartaModuleAccess,
      [moduleCode]: selectAll ? karyakartas.map((k) => k.id) : [],
    });
  };

  const filteredKaryakartas = karyakartas.filter((k) => {
    const q = karyakartaSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      k.name.toLowerCase().includes(q) ||
      k.phone.toLowerCase().includes(q) ||
      (k.assignedBooths || []).some((b) => b.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* SECTION 1: CANDIDATE-LEVEL FEATURE ENTITLEMENTS */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-[#F8FAFC]">
              {ui("1. Candidate Portal Feature Entitlements")}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Enable or restrict core campaign modules and export tools for")}{" "}
              {candidateName || ui("this candidate")}.
            </p>
          </div>
        </div>

        {/* AI Mode Card (Master + Strategic AI, Header AI Mode, Voice Autofill, Family Mapping) */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("AI Mode Suite")}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                  {ui("Controls Strategic AI, AI Mode (Header), Central Voter Voice Information Autofill, and AI Family Mapping")}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={featureEntitlements.aiMode.enabled}
              onChange={(e) => toggleAiMaster(e.target.checked)}
              className="w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer"
            />
          </label>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/80 dark:border-[#29364A] ${
              !featureEntitlements.aiMode.enabled ? "opacity-50 pointer-events-none" : ""
            }`}
          >
            {[
              {
                key: "strategicAi" as const,
                label: "Strategic AI (Election Intelligence)",
                hint: "Conversational election analysis in Previous Election & Strategy",
              },
              {
                key: "headerAiMode" as const,
                label: "AI Mode (Header Assistant)",
                hint: "Top-bar Global AI query assistant across voters & booths",
              },
              {
                key: "voiceAutofill" as const,
                label: "Central Voter Voice Information Autofill",
                hint: "Multilingual voice-to-form parsing on Central Voter Profiles",
              },
              {
                key: "familyMapping" as const,
                label: "AI Family Tree Hierarchy Mapping",
                hint: "Automatic family grouping by surname, house no., and locality",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer"
              >
                <div>
                  <div className="text-[11.5px] font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui(item.label)}
                  </div>
                  <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                    {ui(item.hint)}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={featureEntitlements.aiMode[item.key]}
                  disabled={!featureEntitlements.aiMode.enabled}
                  onChange={(e) => toggleAiSub(item.key, e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Core Modules: Previous Election & Strategy, Live Field Map, Office & Issues */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex items-start justify-between gap-2.5 p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#1B2638] transition">
            <div className="flex items-start gap-2.5">
              <History className="w-4 h-4 text-fuchsia-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Previous Election & Strategy")}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Historical results & booth strategy")}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={featureEntitlements.previousElectionStrategy}
              onChange={(e) =>
                onChangeEntitlements({
                  ...featureEntitlements,
                  previousElectionStrategy: e.target.checked,
                })
              }
              className="mt-0.5 w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-2.5 p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#1B2638] transition">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-cyan-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Live Field Map")}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("GIS ward tracking & micro-briefings")}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={featureEntitlements.liveFieldMap}
              onChange={(e) =>
                onChangeEntitlements({
                  ...featureEntitlements,
                  liveFieldMap: e.target.checked,
                })
              }
              className="mt-0.5 w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-2.5 p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#1B2638] transition">
            <div className="flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Office & Issues")}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Citizen grievance tickets & helpdesk")}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={featureEntitlements.officeIssues}
              onChange={(e) =>
                onChangeEntitlements({
                  ...featureEntitlements,
                  officeIssues: e.target.checked,
                })
              }
              className="mt-0.5 w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
            />
          </label>
        </div>

        {/* Reports Export Options */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] space-y-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#1D61E0]" />
            <span className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
              {ui("Reports Export Options")}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Voter Roll & Reports PDF Export")}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Allow printing polling-booth voter lists, family chits, and PDF reports")}
                </div>
              </div>
              <input
                type="checkbox"
                checked={featureEntitlements.reportsExport.pdfExport}
                onChange={(e) => toggleReportExport("pdfExport", e.target.checked)}
                className="w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Raw Excel / CSV Data Export")}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Allow exporting filtered voter & analytics subsets to Excel/CSV")}
                </div>
              </div>
              <input
                type="checkbox"
                checked={featureEntitlements.reportsExport.excelExport}
                onChange={(e) => toggleReportExport("excelExport", e.target.checked)}
                className="w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>
      </div>

      {/* SECTION 2: CANDIDATE-SPECIFIC KARYAKARTA ACCESS */}
      <div className="pt-4 border-t border-slate-200 dark:border-[#29364A] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-[#F8FAFC] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#1D61E0]" />
              <span>{ui("2. Candidate-Specific Karyakarta Portal Access")}</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Select which Karyakartas under")} {candidateName || ui("this candidate")} {ui("can access delegated modules on the candidate's behalf.")}
            </p>
          </div>

          {mode === "control-panel" && karyakartas.length > 0 && (
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={karyakartaSearch}
                onChange={(e) => setKaryakartaSearch(e.target.value)}
                placeholder={ui("Filter candidate karyakartas...")}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A]"
              />
            </div>
          )}
        </div>

        {mode === "onboarding" ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#1D61E0] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">{ui("No Karyakartas added yet.")}</span>
                <span>
                  {ui("Once this candidate is created and Karyakartas are added under them, you can select individual Karyakartas for each module in the Candidate Control Panel (")}<code>/distributor/candidates/[id]</code>{ui("). Optionally, select default permissions below to auto-apply when new Karyakartas join:")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {KARYAKARTA_ACCESS_MODULES.map((mod) => {
                const checked = defaultKaryakartaPermissions.includes(mod.code);
                return (
                  <label
                    key={mod.code}
                    className={`flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      checked
                        ? "border-[#1D61E0] bg-blue-50/50 dark:bg-blue-950/20"
                        : "border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D]"
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {mod.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                        {mod.description}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDefaultKaryakartaPerm(mod.code)}
                      className="mt-0.5 w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        ) : karyakartas.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-xs text-slate-600 dark:text-[#94A3B8] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200 block">
                {ui("No Karyakartas registered under this candidate yet.")}
              </span>
              <span>
                {ui("Only Karyakartas belonging to")} {candidateName || ui("this candidate")} {ui("appear here once provisioned in the War Room Workforce.")}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {KARYAKARTA_ACCESS_MODULES.map((mod) => {
              const selectedIds = karyakartaModuleAccess[mod.code] || [];
              const isExpanded = expandedModule === mod.code;

              return (
                <div
                  key={mod.code}
                  className="rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedModule(isExpanded ? "" : mod.code)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1B2638] transition cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {mod.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                        {mod.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${
                          selectedIds.length > 0
                            ? "bg-blue-100 text-[#1D61E0] dark:bg-blue-950/60 dark:text-blue-300"
                            : "bg-slate-100 text-slate-600 dark:bg-[#0B101A] dark:text-[#94A3B8]"
                        }`}
                      >
                        {mod.code === "AI_MODE"
                          ? `Select Karyakarta Access (${selectedIds.length}/${karyakartas.length})`
                          : `${selectedIds.length} of ${karyakartas.length} Selected`}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-[#29364A] bg-slate-50/50 dark:bg-[#0B101A] space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
                          {ui("Karyakartas under")} {candidateName || ui("Candidate")}:
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAllForModule(mod.code, true)}
                            className="text-[#1D61E0] font-bold hover:underline cursor-pointer"
                          >
                            {ui("Select All")}
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setAllForModule(mod.code, false)}
                            className="text-slate-500 font-bold hover:underline cursor-pointer"
                          >
                            {ui("Clear")}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {filteredKaryakartas.map((k) => {
                          const isChecked = selectedIds.includes(k.id);
                          return (
                            <label
                              key={k.id}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                                isChecked
                                  ? "border-[#1D61E0] bg-blue-50/60 dark:bg-blue-950/30"
                                  : "border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate flex items-center gap-1.5">
                                  <span>{k.name}</span>
                                  {isChecked && <Check className="w-3 h-3 text-[#1D61E0] shrink-0" />}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate">
                                  {k.phone}
                                  {k.assignedBooths && k.assignedBooths.length > 0
                                    ? ` • Booths: ${k.assignedBooths.join(", ")}`
                                    : ""}
                                </div>
                              </div>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleKaryakartaForModule(mod.code, k.id)}
                                className="w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
