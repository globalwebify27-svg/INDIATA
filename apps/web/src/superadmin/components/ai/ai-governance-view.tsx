"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";

export type AiGovernanceViewMode = "dashboard" | "access-control";

interface ActiveAiPlanRow {
  id: string;
  candidateName: string;
  party: string;
  constituency: string;
  electionType: string;
  planName: string;
  planType: string;
  hasAiMode: boolean;
  aiCreditsPool: number;
  aiCreditsUsed: number;
  remainingPool: number;
  utilizationPct: number;
  aiSeatsUsed: number;
  aiSeatsLimit: number;
  lowBalanceAlert: boolean;
  expiresAt: string;
}

interface KaryakartaAiRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  booths: string[];
  status: string;
  hasAiSeat: boolean;
  aiDailyLimit: number;
  aiTokensUsed: number;
}

interface AiGovernanceViewProps {
  activeView?: AiGovernanceViewMode;
  onNavigateView?: (view: AiGovernanceViewMode) => void;
  onOpenSubscriptions?: () => void;
}

export function AiGovernanceView({
  activeView = "dashboard",
  onNavigateView,
  onOpenSubscriptions,
}: AiGovernanceViewProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const [view, setView] = useState<AiGovernanceViewMode>(activeView);
  const [loading, setLoading] = useState(true);

  // Dashboard state
  const [dashboardData, setDashboardData] = useState<{
    kpis: any;
    activePlans: ActiveAiPlanRow[];
  } | null>(null);

  // Access control state
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>("");
  const [accessData, setAccessData] = useState<{
    candidates: any[];
    selectedCandidate: {
      id: string;
      name: string;
      constituency: string;
      planName: string;
      hasAiMode: boolean;
      planIncludesAi: boolean;
      aiCreditsPool: number;
      aiCreditsUsed: number;
      aiSeatsUsed: number;
      aiSeatsLimit: number;
      karyakartas: KaryakartaAiRow[];
    } | null;
  } | null>(null);

  // Access Control table filters & edits
  const [userSearch, setUserSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<
    "ALL" | "ENABLED" | "DISABLED"
  >("ALL");
  const [dailyLimitDrafts, setDailyLimitDrafts] = useState<
    Record<string, string>
  >({});

  // Modals
  const [topUpModal, setTopUpModal] = useState<{
    candidateId: string;
    candidateName: string;
    credits: string;
  } | null>(null);
  const [utilizationModal, setUtilizationModal] =
    useState<ActiveAiPlanRow | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setView(activeView);
  }, [activeView]);

  const switchView = (next: AiGovernanceViewMode) => {
    setView(next);
    if (onNavigateView) onNavigateView(next);
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getAiDashboard();
      if (res.success && res.data) {
        setDashboardData(res.data);
      }
    } catch {
      toast(ui("Failed to load AI Dashboard & Active Plans."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  const loadAccessControl = useCallback(
    async (candId?: string) => {
      setLoading(true);
      try {
        const res = await superAdminApi.getAiAccessControl(
          candId || selectedCandidateId || undefined,
        );
        if (res.success && res.data) {
          setAccessData(res.data);
          if (res.data.selectedCandidate?.id && !candId && !selectedCandidateId) {
            setSelectedCandidateId(res.data.selectedCandidate.id);
          }
          const drafts: Record<string, string> = {};
          for (const k of res.data.selectedCandidate?.karyakartas || []) {
            drafts[k.id] = String(k.aiDailyLimit || 1000);
          }
          setDailyLimitDrafts(drafts);
        }
      } catch {
        toast(ui("Failed to load Karyakarta AI access control."), "error");
      } finally {
        setLoading(false);
      }
    },
    [selectedCandidateId, toast, ui],
  );

  useEffect(() => {
    if (view === "dashboard") {
      void loadDashboard();
    } else {
      void loadAccessControl(selectedCandidateId || undefined);
    }
  }, [view, loadDashboard, loadAccessControl, selectedCandidateId]);

  const handleToggleMasterAi = async (candidateId: string, next: boolean) => {
    setBusyAction(true);
    try {
      const res = await superAdminApi.toggleCandidateAiAccess(candidateId, next);
      if (res.success) {
        toast(
          ui("Master AI access") + " " + String(next ? "enabled" : "revoked") + " " + ui("for candidate."),
          next ? "success" : "info",
        );
        if (view === "dashboard") await loadDashboard();
        else await loadAccessControl(candidateId);
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Failed to toggle AI access.",
        "error",
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topUpModal) return;
    const qty = Math.max(0, Number(topUpModal.credits || 0));
    if (!qty) {
      toast(ui("Enter positive AI credit pool amount."), "error");
      return;
    }
    setBusyAction(true);
    try {
      const res = await superAdminApi.topUpAiPool(topUpModal.candidateId, qty);
      if (res.success) {
        toast(
          ui("Added +") + String(qty.toLocaleString("en-IN")) + " " + ui("AI credits to") + " " + String(topUpModal.candidateName) + ".",
          "success",
        );
        setTopUpModal(null);
        if (view === "dashboard") await loadDashboard();
        else await loadAccessControl(topUpModal.candidateId);
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Top-up failed.", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateKaryakartas = async (payload: {
    mode?: "grant_all" | "revoke_all" | "batch";
    updates?: Array<{
      userId: string;
      hasAiSeat?: boolean;
      aiDailyLimit?: number;
    }>;
  }) => {
    const targetId = accessData?.selectedCandidate?.id;
    if (!targetId) return;
    setBusyAction(true);
    try {
      const res = await superAdminApi.updateKaryakartaAiAccess(targetId, payload);
      if (res.success && res.data) {
        setAccessData(res.data);
        toast(ui("Karyakarta AI permissions & limits updated."), "success");
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Update failed.",
        "error",
      );
    } finally {
      setBusyAction(false);
    }
  };

  const kpis = dashboardData?.kpis || {
    totalActiveAiPlans: 0,
    totalCreditsAllocated: 0,
    creditsUsed: 0,
    remainingPool: 0,
    totalAiUsersEnabled: 0,
    totalAiSlotsAllowed: 0,
    lowBalanceOrExpiringCount: 0,
  };

  const activePlans: ActiveAiPlanRow[] = dashboardData?.activePlans || [];
  const selectedCand = accessData?.selectedCandidate;

  const filteredKaryakartas = useMemo(() => {
    const list = selectedCand?.karyakartas || [];
    const q = userSearch.trim().toLowerCase();
    return list.filter((k) => {
      if (accessFilter === "ENABLED" && !k.hasAiSeat) return false;
      if (accessFilter === "DISABLED" && k.hasAiSeat) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        k.phone.toLowerCase().includes(q) ||
        k.booths.join(",").toLowerCase().includes(q)
      );
    });
  }, [selectedCand, userSearch, accessFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Strict 2-View Switcher (NO AI Enquiries view) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6]">
              {ui("Plan-Driven AI Governance & Credit Pool")}
            </h2>
          </div>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("AI availability is automatically unlocked by Subscription Plans; manage credit pools and Karyakarta seat quotas here.")}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#F1F5F9] dark:bg-[#041827] p-1 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554]">
          <button
            onClick={() => switchView("dashboard")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              view === "dashboard"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8]"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            {ui("AI Dashboard & Active Plans")}
          </button>
          <button
            onClick={() => switchView("access-control")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              view === "access-control"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8]"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            {ui("Candidate & Karyakarta Access")}
          </button>
        </div>
      </div>

      {/* ================= VIEW 1: AI DASHBOARD & ACTIVE PLANS ================= */}
      {view === "dashboard" && (
        <div className="space-y-6">
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              {
                label: "Active AI Plans",
                val: kpis.totalActiveAiPlans,
                sub: "Plan-enabled tenants",
                accent: "text-[#2087FE]",
              },
              {
                label: "Total Credits Allocated",
                val: Number(kpis.totalCreditsAllocated || 0).toLocaleString("en-IN"),
                sub: "Global tenant pool",
                accent: "text-[#010627] dark:text-white",
              },
              {
                label: "Credits Used",
                val: Number(kpis.creditsUsed || 0).toLocaleString("en-IN"),
                sub: "Tokens consumed",
                accent: "text-indigo-600",
              },
              {
                label: "Remaining Pool",
                val: Number(kpis.remainingPool || 0).toLocaleString("en-IN"),
                sub: "Available balance",
                accent: "text-emerald-600",
              },
              {
                label: "AI Users Enabled",
                val: `${kpis.totalAiUsersEnabled} / ${kpis.totalAiSlotsAllowed}`,
                sub: "Enabled / Allowed slots",
                accent: "text-purple-600",
              },
              {
                label: "Low-Balance / Alerts",
                val: kpis.lowBalanceOrExpiringCount,
                sub: ">= 80% used or paused",
                accent:
                  kpis.lowBalanceOrExpiringCount > 0
                    ? "text-amber-600"
                    : "text-emerald-600",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="p-4 rounded-xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs"
              >
                <p className="text-[10.5px] font-semibold text-[#717785] dark:text-[#94A3B8]">
                  {ui(card.label)}
                </p>
                <p className={`text-lg font-extrabold mt-1 ${card.accent}`}>
                  {card.val}
                </p>
                <p className="text-[10px] text-[#717785] mt-0.5">{ui(card.sub)}</p>
              </div>
            ))}
          </div>

          {/* Active AI Plans Table */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
                  {ui("Active AI Plans (")}{activePlans.length})
                </h3>
                <p className="text-[11px] text-[#717785]">
                  {ui("Showing only candidates whose subscription plan unlocks AI capabilities. Candidates without AI upgrade via Subscriptions & Licences.")}
                </p>
              </div>
              <button
                onClick={() => void loadDashboard()}
                className="text-xs font-semibold text-[#2087FE] flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                {ui("Refresh")}
              </button>
            </div>

            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Candidate")}</th>
                  <th className="py-3 px-4">{ui("Subscription Plan")}</th>
                  <th className="py-3 px-4">{ui("Credit Pool Utilization")}</th>
                  <th className="py-3 px-4 text-center">{ui("Karyakarta Slots")}</th>
                  <th className="py-3 px-4">{ui("Status")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                {activePlans.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#041827]/60"
                  >
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#010627] dark:text-white">
                        {p.candidateName}
                      </p>
                      <p className="text-[11px] text-[#717785]">
                        {p.party} • {p.constituency} ({p.electionType})
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 text-[11px] font-bold">
                        {p.planName}
                      </span>
                      <p className="text-[10.5px] text-[#717785] mt-1">
                        {ui("Expires:")} {p.expiresAt}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <div className="flex justify-between text-[11px] font-semibold mb-1">
                        <span>
                          {p.aiCreditsUsed.toLocaleString("en-IN")} /{" "}
                          {p.aiCreditsPool.toLocaleString("en-IN")}
                        </span>
                        <span className="font-bold">{p.utilizationPct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#041827] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            p.utilizationPct >= 80
                              ? "bg-amber-500"
                              : "bg-[#2087FE]"
                          }`}
                          style={{ width: `${Math.min(100, p.utilizationPct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold">
                      {p.aiSeatsUsed} / {p.aiSeatsLimit}
                    </td>
                    <td className="py-3.5 px-4">
                      {!p.hasAiMode ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          {ui("Revoked")}
                        </span>
                      ) : p.lowBalanceAlert ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {ui("Low Balance")}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {ui("Active")}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setUtilizationModal(p)}
                          className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          {ui("View Utilization")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCandidateId(p.id);
                            switchView("access-control");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2087FE] border border-[#2087FE]/30 text-[11px] font-bold"
                        >
                          {ui("Manage Access")}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTopUpModal({
                              candidateId: p.id,
                              candidateName: p.candidateName,
                              credits: "25000",
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#2087FE] text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          {ui("Top-up")}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            handleToggleMasterAi(p.id, !p.hasAiMode)
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            p.hasAiMode
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {p.hasAiMode ? ui("Revoke") : ui("Restore")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {activePlans.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-[#717785]">
                      {ui("No active AI subscription plans currently provisioned.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= VIEW 2: CANDIDATE & KARYAKARTA ACCESS CONTROL ================= */}
      {view === "access-control" && (
        <div className="space-y-6">
          {/* Master Candidate AI Control Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex-1 max-w-md">
                <label className="block text-[10.5px] font-bold uppercase text-[#717785] mb-1">
                  {ui("Select Candidate Workspace")}
                </label>
                <select
                  value={selectedCandidateId || selectedCand?.id || ""}
                  onChange={(e) => {
                    setSelectedCandidateId(e.target.value);
                    void loadAccessControl(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white font-semibold"
                >
                  {(accessData?.candidates || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.constituency} ({c.planName})
                    </option>
                  ))}
                </select>
              </div>

              {selectedCand && (
                <div className="flex flex-wrap items-center gap-3">
                  {/* AI User Slot Meter */}
                  <div className="px-4 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] text-xs">
                    <p className="text-[10px] font-bold uppercase text-[#717785]">
                      {ui("AI User Slot Meter")}
                    </p>
                    <p className="font-extrabold text-[#2087FE]">
                      {selectedCand.aiSeatsUsed} / {selectedCand.aiSeatsLimit}{" "}
                      {ui("Karyakartas Enabled")}
                    </p>
                  </div>

                  {/* Credit Pool Meter */}
                  <div className="px-4 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] text-xs">
                    <p className="text-[10px] font-bold uppercase text-[#717785]">
                      {ui("Candidate Credit Pool")}
                    </p>
                    <p className="font-extrabold text-[#010627] dark:text-white">
                      {Math.max(
                        0,
                        selectedCand.aiCreditsPool - selectedCand.aiCreditsUsed,
                      ).toLocaleString("en-IN")}{" "}
                      / {selectedCand.aiCreditsPool.toLocaleString("en-IN")}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setTopUpModal({
                        candidateId: selectedCand.id,
                        candidateName: selectedCand.name,
                        credits: "25000",
                      })
                    }
                    className="px-3.5 py-2 rounded-xl border border-[#2087FE] text-[#2087FE] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {ui("Top-up Credits")}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      handleToggleMasterAi(
                        selectedCand.id,
                        !selectedCand.hasAiMode,
                      )
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                      selectedCand.hasAiMode
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {selectedCand.hasAiMode ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        {ui("Master AI: Enabled")}
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4" />
                        {ui("Master AI: Revoked")}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {selectedCand && !selectedCand.planIncludesAi && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-amber-800 dark:text-amber-300 text-xs flex flex-wrap items-center justify-between gap-3">
                <span>
                  <strong>{ui("AI not included in current subscription plan (")}{selectedCand.planName}).</strong>{" "}
                  {ui("Upgrade candidate plan under Subscriptions & Licences to unlock full AI features.")}
                </span>
                {onOpenSubscriptions && (
                  <button
                    type="button"
                    onClick={onOpenSubscriptions}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-[11px]"
                  >
                    {ui("Open Subscriptions & Licences")}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Karyakarta AI Access Table */}
          {selectedCand && (
            <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
              <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#0e3554] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#2087FE]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
                    {ui("Karyakarta AI Seat Matrix (")}{filteredKaryakartas.length})
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#717785] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={ui("Search Karyakarta or booth...")}
                      className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                    />
                  </div>

                  {(["ALL", "ENABLED", "DISABLED"] as const).map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setAccessFilter(pill)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                        accessFilter === pill
                          ? "bg-[#2087FE] text-white"
                          : "bg-[#F1F5F9] dark:bg-[#041827] text-[#717785]"
                      }`}
                    >
                      {pill === "ALL"
                        ? ui("All")
                        : pill === "ENABLED"
                          ? ui("AI Enabled")
                          : ui("AI Disabled")}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleUpdateKaryakartas({ mode: "grant_all" })}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    {ui("Bulk Grant (Up to Plan Cap)")}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleUpdateKaryakartas({ mode: "revoke_all" })}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold"
                  >
                    {ui("Bulk Revoke All")}
                  </button>
                </div>
              </div>

              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                  <tr>
                    <th className="py-3 px-4">{ui("Karyakarta")}</th>
                    <th className="py-3 px-4">{ui("Assigned Booths")}</th>
                    <th className="py-3 px-4">{ui("Tokens Consumed")}</th>
                    <th className="py-3 px-4">{ui("Daily Token Limit")}</th>
                    <th className="py-3 px-4">{ui("AI Access")}</th>
                    <th className="py-3 px-4 text-right">{ui("Toggle")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                  {filteredKaryakartas.map((k) => (
                    <tr key={k.id}>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-[#010627] dark:text-white">
                          {k.name}
                        </p>
                        <p className="text-[11px] text-[#717785]">{k.phone}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#475569] dark:text-slate-300">
                        {k.booths.length > 0
                          ? `Booths: ${k.booths.join(", ")}`
                          : ui("All Assigned Booths")}
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        {k.aiTokensUsed.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={100}
                            step={500}
                            value={dailyLimitDrafts[k.id] ?? String(k.aiDailyLimit)}
                            onChange={(e) =>
                              setDailyLimitDrafts((prev) => ({
                                ...prev,
                                [k.id]: e.target.value,
                              }))
                            }
                            className="w-24 px-2 py-1 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                          />
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() =>
                              handleUpdateKaryakartas({
                                mode: "batch",
                                updates: [
                                  {
                                    userId: k.id,
                                    aiDailyLimit: Number(
                                      dailyLimitDrafts[k.id] || k.aiDailyLimit,
                                    ),
                                  },
                                ],
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#F1F5F9] dark:bg-[#041827] border border-[#ACB9D1] dark:border-[#0e3554] text-[10.5px] font-bold text-[#2087FE]"
                          >
                            {ui("Save")}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            k.hasAiSeat
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {k.hasAiSeat ? ui("Enabled") : ui("Disabled")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            handleUpdateKaryakartas({
                              mode: "batch",
                              updates: [
                                { userId: k.id, hasAiSeat: !k.hasAiSeat },
                              ],
                            })
                          }
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold ${
                            k.hasAiSeat
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-[#2087FE] text-white"
                          }`}
                        >
                          {k.hasAiSeat ? ui("Turn OFF") : ui("Turn ON")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredKaryakartas.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-[#717785]">
                        {ui("No Karyakartas enrolled under this candidate workspace match your filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TOP-UP MODAL */}
      {topUpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleTopUpSubmit}
            className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#010627] dark:text-white">
                {ui("Top-up AI Credit Pool")}
              </h3>
              <button
                type="button"
                onClick={() => setTopUpModal(null)}
                className="p-1 text-[#717785]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#717785]">
              {ui("Add extra AI tokens/credits to")} <strong>{topUpModal.candidateName}</strong>.
            </p>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#717785] mb-1">
                {ui("Credits to Add")}
              </label>
              <input
                type="number"
                min={1000}
                step={5000}
                required
                value={topUpModal.credits}
                onChange={(e) =>
                  setTopUpModal({ ...topUpModal, credits: e.target.value })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopUpModal(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] text-xs font-bold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold"
              >
                {busyAction ? ui("Applying...") : ui("Apply Top-up")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UTILIZATION INSPECTION MODAL */}
      {utilizationModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#010627] dark:text-white">
                  {utilizationModal.candidateName}
                </h3>
                <p className="text-[#717785]">
                  {utilizationModal.planName} • {utilizationModal.constituency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUtilizationModal(null)}
                className="p-1 text-[#717785]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554]">
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Pool Allocated")}</p>
                <p className="font-bold text-sm">
                  {utilizationModal.aiCreditsPool.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Used")}</p>
                <p className="font-bold text-sm text-indigo-600">
                  {utilizationModal.aiCreditsUsed.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Remaining")}</p>
                <p className="font-bold text-sm text-emerald-600">
                  {utilizationModal.remainingPool.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Karyakarta Slots")}</p>
                <p className="font-bold text-sm">
                  {utilizationModal.aiSeatsUsed} / {utilizationModal.aiSeatsLimit}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = utilizationModal.id;
                  setUtilizationModal(null);
                  setSelectedCandidateId(id);
                  switchView("access-control");
                }}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
              >
                {ui("Configure Karyakartas")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
