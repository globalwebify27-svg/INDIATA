"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { normalizeBoothNumber, readOwnSlipDispatches, readScopedPages, type OwnSlipDispatch } from "@/karyakarta/services/scoped-live-data";
import { mapDbVoterToRecord } from "@/karyakarta/utils/map-db-voter";
import {
  Users,
  Search,
  Sparkles,
  MapPin,
  Building,
} from "lucide-react";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";
import {
  MOCK_SCOPED_VOTERS,
  MOCK_BOOTHS,
  MOCK_ISSUES,
  MOCK_SLIPS,
  MOCK_ACTIVITIES,
  computeKaryakartaKpiStats,
} from "@/karyakarta/data/mock-karyakarta-data";
import { VoterRecord, PollingBooth, IssueTicket } from "@/karyakarta/types/karyakarta.types";
import { KaryakartaKpiGrid } from "@/karyakarta/components/dashboard/karyakarta-kpi-grid";
import { KaryakartaCharts } from "@/karyakarta/components/dashboard/karyakarta-charts";
import { RecentActivityFeed } from "@/karyakarta/components/dashboard/recent-activity-feed";
import { ResultantVoterList } from "@/karyakarta/components/voters/resultant-voter-list";
import { CentralVoterProfile } from "@/karyakarta/components/voters/central-voter-profile";
import { IndividualSurveyModal } from "@/karyakarta/components/surveys/individual-survey-modal";
import { BulkSurveyModal } from "@/karyakarta/components/surveys/bulk-survey-modal";
import { FamilyTreeModal } from "@/karyakarta/components/voters/family-tree-modal";
import { VoterUpdateRequestModal } from "@/karyakarta/components/voters/voter-update-request-modal";

interface ScopedVoterStats {
  totalElectors: number;
  visitedCount: number;
  surveysCompleted: number;
  surveysRemaining: number;
  kutumbPramukhCount: number;
  mobileAvailable: number;
  mobileMissing: number;
  strongSupportersCount: number;
  leaningSupportersCount: number;
  neutralCount: number;
  leaningOppositionCount: number;
  strongOppositionCount: number;
  supportersCount: number;
  doubtfulCount: number;
  opponentsCount: number;
  reachPercentage: number;
}

export default function KaryakartaDashboardPage() {
  const ui = useUiText("karyakarta");
  const { user, assignedBooths } = useKaryakartaAuth();

  const userId = user?.id;
  const boothKey = assignedBooths.join(",");
  const [allVoterRecords, setAllVoterRecords] = useState<VoterRecord[]>(IS_DEV_PREVIEW ? MOCK_SCOPED_VOTERS : []);
  const [liveBooths, setLiveBooths] = useState<PollingBooth[]>(IS_DEV_PREVIEW ? MOCK_BOOTHS : []);
  const [liveIssues, setLiveIssues] = useState<IssueTicket[]>(IS_DEV_PREVIEW ? MOCK_ISSUES : []);
  const [liveStats, setLiveStats] = useState<ScopedVoterStats | null>(null);
  const [liveSlips, setLiveSlips] = useState<OwnSlipDispatch[]>([]);;

  const [dataStatus, setDataStatus] = useState(IS_DEV_PREVIEW ? "" : "Loading dashboard…");
  const activities = IS_DEV_PREVIEW ? MOCK_ACTIVITIES : [];
  useEffect(() => {
    if (IS_DEV_PREVIEW || !userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const booths = boothKey.split(",").filter(Boolean);
    setAllVoterRecords([]);
    setLiveStats(null);
    setLiveBooths([]);
    setLiveIssues([]);
    setLiveSlips([]);
    setDataStatus("Loading dashboard…");
    void Promise.allSettled([
      apiFetch<{ voters: Array<Parameters<typeof mapDbVoterToRecord>[0]> }>("/voters?limit=200", { signal }),
      readScopedPages<PollingBooth>("/booths?limit=100", "booths", signal),
      readScopedPages<IssueTicket>(`/tickets?karyakartaId=${encodeURIComponent(userId)}&limit=100`, "tickets", signal),
      apiFetch<ScopedVoterStats>("/voters/stats", { signal }),
      readOwnSlipDispatches(userId, booths, signal),
    ]).then(([voters, boothsResult, tickets, totals, slips]) => {
      if (signal.aborted) return;
      const voterRows = voters.status === "fulfilled" && voters.value.success ? voters.value.data?.voters : null;
      const voterStats = totals.status === "fulfilled" && totals.value.success ? totals.value.data : null;
      if (Array.isArray(voterRows)) setAllVoterRecords(voterRows.map(mapDbVoterToRecord));
      if (boothsResult.status === "fulfilled") setLiveBooths(boothsResult.value);
      if (tickets.status === "fulfilled") setLiveIssues(tickets.value);
      if (voterStats) setLiveStats(voterStats);
      if (slips.status === "fulfilled") setLiveSlips(slips.value);
      const complete = Array.isArray(voterRows) && voterStats &&
        [boothsResult, tickets, slips].every((result) => result.status === "fulfilled");
      setDataStatus(complete ? "" : "Some dashboard records could not be loaded.");
    });
    return () => controller.abort();
  }, [userId, boothKey]);

  // Active Karyakarta's scoped data
  const scopedVoters = useMemo(() => {
    if (!assignedBooths?.length) return IS_DEV_PREVIEW ? allVoterRecords : [];
    return allVoterRecords.filter((v) => assignedBooths.some((b) => normalizeBoothNumber(b) === normalizeBoothNumber(v.boothNumber)));
  }, [assignedBooths, allVoterRecords]);

  const scopedBooths = useMemo(() => {
    if (!assignedBooths?.length) return IS_DEV_PREVIEW ? liveBooths : [];
    return liveBooths.filter((b: any) => assignedBooths.some((assigned) => normalizeBoothNumber(assigned) === normalizeBoothNumber(b.boothNumber)));
  }, [assignedBooths, liveBooths]);

  // Dynamic KPI Stats
  const stats = useMemo(() => {
    const base = computeKaryakartaKpiStats(
      scopedVoters,
      scopedBooths,
      liveIssues,
      IS_DEV_PREVIEW ? MOCK_SLIPS : [],
    );
    if (IS_DEV_PREVIEW) return base;
    const recorded = liveStats && assignedBooths.length ? {
      totalAssignedVoters: liveStats.totalElectors,
      visitedVoters: liveStats.visitedCount,
      unvisitedVoters: liveStats.surveysRemaining,
      surveysCompleted: liveStats.surveysCompleted,
      surveysRemaining: liveStats.surveysRemaining,
      kutumbPramukhCount: liveStats.kutumbPramukhCount,
      mobileAvailable: liveStats.mobileAvailable,
      mobileMissing: liveStats.mobileMissing,
      strongSupportersCount: liveStats.strongSupportersCount,
      leaningSupportersCount: liveStats.leaningSupportersCount,
      neutralCount: liveStats.neutralCount,
      leaningOppositionCount: liveStats.leaningOppositionCount,
      strongOppositionCount: liveStats.strongOppositionCount,
      supportersCount: liveStats.supportersCount,
      doubtfulCount: liveStats.doubtfulCount,
      opponentsCount: liveStats.opponentsCount,
      visitPercentage: liveStats.reachPercentage,
      surveyPercentage: liveStats.reachPercentage,
    } : {};
    return {
      ...base,
      ...recorded,
      slipsGenerated: liveSlips.length,
      slipsPrinted: liveSlips.filter((slip) => slip.channel === "THERMAL_58MM" && ["PRINTED", "DELIVERED"].includes(slip.status)).length,
      digitalSlipsSent: liveSlips.filter((slip) => slip.channel === "WHATSAPP_DIGITAL" && slip.status === "DELIVERED").length,
    };
  }, [scopedVoters, scopedBooths, liveIssues, liveStats, liveSlips, assignedBooths.length]);

  // Modals state
  const [activeKpiFilter, setActiveKpiFilter] = useState<string>("all");
  const [activeProfileVoter, setActiveProfileVoter] = useState<VoterRecord | null>(null);
  const [surveyVoter, setSurveyVoter] = useState<VoterRecord | null>(null);
  const [bulkSurveyVoters, setBulkSurveyVoters] = useState<VoterRecord[]>([]);
  const [familyTreeId, setFamilyTreeId] = useState<string | null>(null);
  const [updateRequestVoter, setUpdateRequestVoter] = useState<VoterRecord | null>(null);

  // Filter voters based on active KPI filter
  const displayedVoters = useMemo(() => {
    if (activeKpiFilter === "visited" || activeKpiFilter === "surveys") {
      return scopedVoters.filter((v) => v.isVisited || !!(v.remarks || v.demand || v.scheme));
    }
    if (activeKpiFilter === "unvisited" || activeKpiFilter === "surveys_remaining") {
      return scopedVoters.filter((v) => !v.isVisited && !(v.remarks || v.demand || v.scheme));
    }
    if (activeKpiFilter === "important" || activeKpiFilter === "kutumb_pramukh") {
      return scopedVoters.filter((v) => v.familyHead || v.isImportant);
    }
    if (activeKpiFilter === "mobile_has") return scopedVoters.filter((v) => !!v.phone);
    if (activeKpiFilter === "mobile_none") return scopedVoters.filter((v) => !v.phone);
    if (activeKpiFilter === "strong_supporter") {
      return scopedVoters.filter((v) => v.classification === "STRONG_SUPPORTER");
    }
    if (activeKpiFilter === "leaning_supporter") {
      return scopedVoters.filter((v) => v.classification === "LEANING_SUPPORTER");
    }
    if (activeKpiFilter === "neutral") {
      return scopedVoters.filter((v) => v.classification === "NEUTRAL");
    }
    if (activeKpiFilter === "leaning_opposition") {
      return scopedVoters.filter((v) => v.classification === "LEANING_OPPOSITION");
    }
    if (activeKpiFilter === "strong_opposition") {
      return scopedVoters.filter((v) => v.classification === "STRONG_OPPOSITION");
    }
    if (activeKpiFilter === "supporters") {
      return scopedVoters.filter(
        (v) => v.classification === "STRONG_SUPPORTER" || v.classification === "LEANING_SUPPORTER",
      );
    }
    if (activeKpiFilter === "doubtful") {
      return scopedVoters.filter((v) => v.classification === "NEUTRAL");
    }
    if (activeKpiFilter === "opponents") {
      return scopedVoters.filter(
        (v) => v.classification === "STRONG_OPPOSITION" || v.classification === "LEANING_OPPOSITION",
      );
    }
    if (activeKpiFilter.startsWith("booth_")) {
      const bNum = activeKpiFilter.replace("booth_", "").replace(/^#/, "");
      return scopedVoters.filter((v) => v.boothNumber.replace(/^#/, "") === bNum);
    }
    return scopedVoters;
  }, [scopedVoters, activeKpiFilter]);

  const handleUpdateVoter = (updated: VoterRecord) => {
    setAllVoterRecords((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    if (activeProfileVoter && activeProfileVoter.id === updated.id) {
      setActiveProfileVoter(updated);
    }
  };

  const handleBulkUpdate = (updatedList: VoterRecord[]) => {
    const map = new Map(updatedList.map((u) => [u.id, u]));
    setAllVoterRecords((prev) => prev.map((v) => (map.has(v.id) ? map.get(v.id)! : v)));
  };

  const handleToggleImportant = (voterId: string) => {
    setAllVoterRecords((prev) =>
      prev.map((v) => (v.id === voterId ? { ...v, isImportant: !v.isImportant } : v))
    );
    if (activeProfileVoter && activeProfileVoter.id === voterId) {
      setActiveProfileVoter((prev) =>
        prev ? { ...prev, isImportant: !prev.isImportant } : null
      );
    }
  };

  return (
    <div className="space-y-6">
      {dataStatus && <p role="status" className="text-sm">{dataStatus}</p>}
      {/* ========================================================= */}
      {/* WELCOME BANNER & FIELD CADRE CONTEXT                      */}
      {/* ========================================================= */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-[#0B1527] text-white shadow-md relative overflow-hidden">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-[#2087FE]/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{ui("FIELD CADRE ACTIVE")}</span>
              </span>
              <span className="text-slate-400 text-xs">•</span>
              <span className="text-slate-300 text-xs font-semibold flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-cyan-400" />
                <span>{ui("Candidate:")} {user?.candidateName || ui("Anand Shinde")}</span>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              {ui("Welcome back,")} {user?.name || ui("Karyakarta")}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
              {ui("Constituency:")} <strong className="text-white">{user?.constituencyName || ui("215 - Kasba Peth")}</strong> {ui("• Assigned Area:")} <span className="text-slate-200">{user?.assignedArea || "—"}</span>
            </p>

            {/* Assigned Booths Pills */}
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400 font-semibold flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                <span>{ui("Allocated Booths:")}</span>
              </span>
              {assignedBooths && assignedBooths.length > 0 ? (
                assignedBooths.map((booth) => (
                  <span
                    key={booth}
                    className="px-2.5 py-0.5 rounded-lg bg-white/10 text-cyan-300 font-mono text-xs font-bold border border-white/15"
                  >
                    {ui("Booth")} {booth}
                  </span>
                ))
              ) : (
                <span className="text-xs text-amber-300">{ui("Pending allocation")}</span>
              )}
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Link
              href="/karyakarta/search-voter"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold text-xs shadow-sm transition-all"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{ui("Search Voter")}</span>
            </Link>

            <Link
              href="/karyakarta/ai-mode"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#2087FE] to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-bold text-xs shadow-sm transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{ui("AI Assistant")}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 15 PERFORMANCE KPI METRIC CARDS                           */}
      {/* ========================================================= */}
      <KaryakartaKpiGrid
        stats={stats}
        onFilterClick={(filterType) => {
          setActiveKpiFilter((prev) => (prev === filterType ? "all" : filterType));
        }}
        activeFilter={activeKpiFilter}
      />

      {/* ========================================================= */}
      {/* 3-BOX INTELLIGENCE GRID (Notifications, Issues, Booths)   */}
      {/* ========================================================= */}
      <KaryakartaCharts
        stats={stats}
        booths={scopedBooths}
        issues={liveIssues}
        voters={scopedVoters}
        onFilterClick={(filterType) => {
          setActiveKpiFilter((prev) => (prev === filterType ? "all" : filterType));
        }}
      />

      {/* ========================================================= */}
      {/* DUAL WORKSPACE SECTION: VOTER LIST & ACTIVITY LOG         */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main 2 Cols: Resultant Voter List Preview */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2087FE]" />
                <span>{ui("Scoped Voter Roll (")}{displayedVoters.length})</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeKpiFilter !== "all"
                  ? `Filtered by: ${activeKpiFilter}`
                  : ui("All voters residing in your allocated polling booths")}
              </p>
            </div>

            {activeKpiFilter !== "all" && (
              <button
                onClick={() => setActiveKpiFilter("all")}
                className="text-xs font-semibold text-[#2087FE] hover:underline cursor-pointer"
              >
                {ui("Reset Filter")}
              </button>
            )}
          </div>

          <ResultantVoterList
            voters={displayedVoters}
            onSelectVoter={(v) => setActiveProfileVoter(v)}
            onConductSurvey={(v) => setSurveyVoter(v)}
            onPrintSlip={(v) => setActiveProfileVoter(v)}
            onRaiseIssue={(v) => setActiveProfileVoter(v)}
            onToggleImportant={handleToggleImportant}
            onBulkSurvey={(selected) => setBulkSurveyVoters(selected)}
            pageSizeDefault={5}
            showBatchActions={true}
          />
        </div>

        {/* Right 1 Col: Recent Activity Timeline */}
        <div className="space-y-4">
          <RecentActivityFeed activities={activities} maxItems={6} />
        </div>
      </div>

      {/* Central Voter Profile Modal (Unified VoterProfileDetailView) */}
      <CentralVoterProfile
        voter={activeProfileVoter}
        isOpen={!!activeProfileVoter}
        onClose={() => setActiveProfileVoter(null)}
        allVoters={allVoterRecords}
        allBooths={liveBooths}
        allActivities={activities}
        allIssues={liveIssues}
        onOpenSurvey={(v) => setSurveyVoter(v)}
        onToggleImportant={handleToggleImportant}
        onSelectFamilyMember={(m) => setActiveProfileVoter(m)}
        onOpenFamilyTree={(fId) => setFamilyTreeId(fId)}
        onRequestCorrection={(v) => setUpdateRequestVoter(v)}
        onUpdateVoter={handleUpdateVoter}
        onBulkUpdateVoters={handleBulkUpdate}
      />

      {/* Individual Doorstep Survey Modal */}
      <IndividualSurveyModal
        voter={surveyVoter}
        isOpen={!!surveyVoter}
        onClose={() => setSurveyVoter(null)}
        onSave={handleUpdateVoter}
      />

      {/* Bulk Survey Stepper Modal */}
      <BulkSurveyModal
        selectedVoters={bulkSurveyVoters}
        isOpen={bulkSurveyVoters.length > 0}
        onClose={() => setBulkSurveyVoters([])}
        onComplete={handleBulkUpdate}
      />

      {/* Family Tree Modal */}
      <FamilyTreeModal
        familyId={familyTreeId}
        isOpen={!!familyTreeId}
        onClose={() => setFamilyTreeId(null)}
        allVoters={allVoterRecords}
        onSelectVoter={(v) => setActiveProfileVoter(v)}
        onOpenSurvey={(v) => setSurveyVoter(v)}
      />

      {/* Quarantine Update Request Modal */}
      <VoterUpdateRequestModal
        voter={updateRequestVoter}
        isOpen={!!updateRequestVoter}
        onClose={() => setUpdateRequestVoter(null)}
        onSubmit={(req) => {
          console.log("Quarantine request submitted from dashboard:", req);
        }}
      />
    </div>
  );
}
