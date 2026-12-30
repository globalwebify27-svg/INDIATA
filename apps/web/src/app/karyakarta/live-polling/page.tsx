"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect } from "react";
import {
  Radio,
  Clock,
  Users,
  CheckCircle2,
  AlertTriangle,
  Search,
  TrendingUp,
  Vote,
  RotateCcw,
  Check,
  MessageSquare,
  AlertCircle,
  X,
} from "lucide-react";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { readScopedPages } from "@/karyakarta/services/scoped-live-data";
import { mapDbVoterToRecord } from "@/karyakarta/utils/map-db-voter";
import { useToast } from "@/context/toast-context";
import { MOCK_SCOPED_VOTERS } from "@/karyakarta/data/mock-karyakarta-data";
import { VoterRecord } from "@/karyakarta/types/karyakarta.types";
import {
  dispatchLowCrowdAlert,
  normalizeIndianMobile10,
  LowCrowdAlertResult,
} from "@/karyakarta/utils/whatsapp-alerts";

type RowAlertStatus =
  | { state: "SENT"; detail: string }
  | { state: "REDIRECTED"; detail: string }
  | { state: "SKIPPED_NO_MOBILE"; detail: string }
  | { state: "FAILED"; detail: string };

export default function KaryakartaLivePollingPage() {
  const ui = useUiText("karyakarta");
  const { user, assignedBooths } = useKaryakartaAuth();
  const { showToast } = useToast();

  const [voters, setVoters] = useState<VoterRecord[]>(IS_DEV_PREVIEW ? MOCK_SCOPED_VOTERS : []);
  const [loadStatus, setLoadStatus] = useState(IS_DEV_PREVIEW ? "" : "Loading assigned voters…");
  const [isSavingTurnout, setIsSavingTurnout] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (IS_DEV_PREVIEW || !userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setVoters([]);
    setLoadStatus("Loading assigned voters…");
    void readScopedPages<Parameters<typeof mapDbVoterToRecord>[0]>("/voters?limit=500", "voters", signal)
      .then((rows) => {
        if (signal.aborted) return;
        setVoters(rows.map((raw) => ({
          ...mapDbVoterToRecord(raw),
          votedAt: raw.votedAt ?? undefined,
          votedBy: raw.votedBy ?? undefined,
        })));
        setLoadStatus("");
      })
      .catch(() => {
        if (!signal.aborted) setLoadStatus("Unable to load assigned voters.");
      });
    return () => controller.abort();
  }, [userId]);
  const [searchQuery, setSearchQuery] = useState("");
  const delayedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [selectedBoothFilter, setSelectedBoothFilter] = useState("all");
  const [turnoutFilter, setTurnoutFilter] = useState<"all" | "voted" | "unvoted">("all");

  // Confirmation & justification modals
  const [confirmVoteVoter, setConfirmVoteVoter] = useState<VoterRecord | null>(null);
  const [correctStatusVoter, setCorrectStatusVoter] = useState<VoterRecord | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");

  // Low Crowd Alert (2-Flow WhatsApp Dispatch) state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [rowAlertStatuses, setRowAlertStatuses] = useState<Record<string, RowAlertStatus>>({});
  const [bulkAlertModalVoters, setBulkAlertModalVoters] = useState<VoterRecord[]>([]);
  const [isSendingAlert, setIsSendingAlert] = useState(false);
  const [lastAlertResult, setLastAlertResult] = useState<LowCrowdAlertResult | null>(null);

  // Base electors scoped to karyakarta assigned booths
  const scopedVoters = useMemo(() => {
    if (!assignedBooths?.length) return IS_DEV_PREVIEW ? voters : [];
    const normalized = new Set(assignedBooths.map((b) => String(b).replace(/^#/, "").trim()));
    return voters.filter((v) =>
      normalized.has(String(v.boothNumber).replace(/^#/, "").trim())
    );
  }, [voters, assignedBooths]);

  // Aggregate Turnout Metrics
  const totalElectors = scopedVoters.length;
  const totalVotesCast = scopedVoters.filter((v) => Boolean(v.hasVoted ?? v.isVoted)).length;
  const remainingElectors = totalElectors - totalVotesCast;
  const turnoutPercentage = totalElectors > 0 ? ((totalVotesCast / totalElectors) * 100).toFixed(1) : "0.0";

  const maleVoters = scopedVoters.filter((v) => v.gender === "M");
  const maleVotes = maleVoters.filter((v) => Boolean(v.hasVoted ?? v.isVoted)).length;
  const maleTurnout = maleVoters.length > 0 ? ((maleVotes / maleVoters.length) * 100).toFixed(1) : "0.0";

  const femaleVoters = scopedVoters.filter((v) => v.gender === "F");
  const femaleVotes = femaleVoters.filter((v) => Boolean(v.hasVoted ?? v.isVoted)).length;
  const femaleTurnout = femaleVoters.length > 0 ? ((femaleVotes / femaleVoters.length) * 100).toFixed(1) : "0.0";

  // Filtered queue for rapid field marking
  const displayQueue = useMemo(() => {
    return scopedVoters.filter((v) => {
      const isElectorVoted = Boolean(v.hasVoted ?? v.isVoted);
      if (
        selectedBoothFilter !== "all" &&
        String(v.boothNumber).replace(/^#/, "").trim() !==
          String(selectedBoothFilter).replace(/^#/, "").trim()
      ) {
        return false;
      }
      if (turnoutFilter === "voted" && !isElectorVoted) return false;
      if (turnoutFilter === "unvoted" && isElectorVoted) return false;

      if (delayedSearchQuery.trim()) {
        const q = delayedSearchQuery.toLowerCase().trim();
        const matchName = v.name.toLowerCase().includes(q);
        const matchMr = v.marathiName.toLowerCase().includes(q);
        const matchEpic = v.epicId.toLowerCase().includes(q);
        const matchPhone = v.phone ? v.phone.includes(q) : false;
        const matchHouse = v.houseNo.toLowerCase().includes(q);
        if (!matchName && !matchMr && !matchEpic && !matchPhone && !matchHouse) return false;
      }
      return true;
    });
  }, [scopedVoters, selectedBoothFilter, turnoutFilter, delayedSearchQuery]);

  const handleConfirmVote = async () => {
    if (!confirmVoteVoter || isSavingTurnout) return;
    const voter = confirmVoteVoter;
    if (IS_DEV_PREVIEW) {
      const votedAt = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
      setVoters((previous) => previous.map((row) => row.id === voter.id
        ? { ...row, isVoted: true, hasVoted: true, votedAt, votedBy: user?.name }
        : row));
    } else {
      setIsSavingTurnout(true);
      try {
        const result = await apiFetch<{ id: string; isVoted: boolean; votedAt?: string; votedBy?: string }>(
          `/voters/${encodeURIComponent(voter.id)}/turnout`,
          { method: "PATCH", body: JSON.stringify({ isVoted: true }) },
        );
        if (!result.success || result.data?.id !== voter.id || result.data.isVoted !== true) {
          throw new Error("The server did not confirm voter turnout.");
        }
        const { votedAt, votedBy } = result.data;
        setVoters((previous) => previous.map((row) => row.id === voter.id
          ? { ...row, isVoted: true, hasVoted: true, votedAt, votedBy }
          : row));
      } catch (error) {
        showToast("error", ui("Turnout Update Failed"), error instanceof Error ? error.message : "Unable to record turnout.");
        return;
      } finally {
        setIsSavingTurnout(false);
      }
    }
    showToast("success", ui("Voter Turnout Recorded"), String(voter.name) + " " + ui("marked as VOTED."));
    setConfirmVoteVoter(null);
  };

  const handleConfirmCorrection = () => {
    if (!correctStatusVoter) return;
    if (!correctionReason.trim()) {
      showToast("error", ui("Reason Mandatory"), ui("Please enter a justification note to correct voting status."));
      return;
    }
    if (!IS_DEV_PREVIEW) {
      showToast("warning", ui("Turnout Correction Unavailable"), ui("The current service cannot record the required correction reason."));
      return;
    }
    setVoters((previous) => previous.map((row) => row.id === correctStatusVoter.id
      ? { ...row, isVoted: false, hasVoted: false, votedAt: undefined, votedBy: undefined }
      : row));
    showToast("info", ui("Turnout Status Reverted"), ui("Status for") + " " + String(correctStatusVoter.name) + " " + ui("reverted to Not Voted."));
    setCorrectStatusVoter(null);
    setCorrectionReason("");
  };

  // Selection helpers for Low Crowd Alert
  const selectedVotersList = useMemo(
    () => displayQueue.filter((v) => selectedIds.has(v.id)),
    [displayQueue, selectedIds]
  );

  const isAllVisibleSelected =
    displayQueue.length > 0 && displayQueue.every((v) => selectedIds.has(v.id));

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllVisibleSelected) {
        displayQueue.forEach((v) => next.delete(v.id));
      } else {
        displayQueue.forEach((v) => next.add(v.id));
      }
      return next;
    });
  };

  const toggleSelectRow = (voterId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(voterId)) next.delete(voterId);
      else next.add(voterId);
      return next;
    });
  };

  const handleSelectAllUnvoted = () => {
    const unvoted = displayQueue.filter((v) => !Boolean(v.hasVoted ?? v.isVoted));
    setSelectedIds(new Set(unvoted.map((v) => v.id)));
  };

  const applyAlertOutcomeToRows = (result: LowCrowdAlertResult) => {
    setRowAlertStatuses((prev) => {
      const next = { ...prev };
      for (const skippedId of result.skippedVoterIds) {
        next[skippedId] = { state: "SKIPPED_NO_MOBILE", detail: "Skipped: No Mobile" };
      }
      for (const okId of result.eligibleVoterIds) {
        if (result.flowType === "ONE_ON_ONE" && result.status === "REDIRECTED") {
          next[okId] = { state: "REDIRECTED", detail: "Redirected (wa.me)" };
        } else if (result.confirmed && result.sentCount > 0) {
          next[okId] = { state: "SENT", detail: "Sent ✓" };
        } else {
          next[okId] = {
            state: "FAILED",
            detail: "Failed (API unconfigured)",
          };
        }
      }
      return next;
    });
  };

  // Flow A (single row or 1 checked) vs Flow B (>=2 checked -> confirm modal)
  const handleSendLowCrowdAlert = async (targets: VoterRecord[]) => {
    if (targets.length === 0) {
      showToast("info", ui("Select Voters"), ui("Check at least 1 voter or click a row Send Alert button."));
      return;
    }

    // Flow A: Single voter -> direct wa.me/91... redirect (no Business API confirmation)
    if (targets.length === 1) {
      setIsSendingAlert(true);
      const res = await dispatchLowCrowdAlert(targets, "ONE_ON_ONE");
      setIsSendingAlert(false);
      setLastAlertResult(res);
      applyAlertOutcomeToRows(res);

      if (res.skippedMissingMobile > 0) {
        showToast(
          "warning",
          ui("Skipped Missing Mobile"),
          ui("1 voter skipped due to missing mobile number.")
        );
      } else {
        showToast(
          "success",
          ui("WhatsApp Redirect Opened"),
          ui("Opened direct WhatsApp chat for") + " " + String(targets[0]!.name) + " " + ui("(\"Booth") + " " + String(targets[0]!.boothNumber.replace(/^#/, "")) + " " + ui("crowd is low, come and vote!\").")
        );
      }
      return;
    }

    // Flow B: Multiple voters (>= 2) -> confirmation modal before calling Bulk Business API
    setBulkAlertModalVoters(targets);
  };

  const handleConfirmBulkLowCrowdAlert = async () => {
    if (bulkAlertModalVoters.length === 0) return;
    setIsSendingAlert(true);
    const res = await dispatchLowCrowdAlert(bulkAlertModalVoters, "BULK_API");
    setIsSendingAlert(false);
    setBulkAlertModalVoters([]);
    setLastAlertResult(res);
    applyAlertOutcomeToRows(res);

    if (res.confirmed && res.sentCount > 0) {
      showToast(
        "success",
        ui("Bulk Low Crowd Alerts Sent"),
        ui("Confirmed delivery to") + " " + String(res.sentCount) + " " + ui("voter(s).") + String(res.skippedMissingMobile > 0
            ? ` ${res.skippedMissingMobile} voters skipped due to missing mobile number.`
            : "")
      );
    } else {
      showToast(
        "error",
        ui("Bulk WhatsApp Delivery Not Confirmed"),
        `${res.errors[0] || "Provider credentials not configured."}${
          res.skippedMissingMobile > 0
            ? ` (${res.skippedMissingMobile} voters skipped due to missing mobile number.)`
            : ""
        }`
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* HEADER BANNER WITH LIVE BADGE & COUNTDOWN                             */}
      {/* ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 border border-blue-900/40 text-white shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              {ui("Live Polling Day")}
            </span>
            <span className="text-xs text-slate-400">
              {ui("Assigned Booths:")} {assignedBooths?.map((b) => `Booth #${b}`).join(", ") || "101, 102"}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
            <Radio className="w-6 h-6 text-[#2087FE] animate-pulse" />
            <span>{ui("Booth Live Turnout Console")}</span>
          </h1>
          <p className="text-xs text-slate-300">
            {ui("Real-time voter turnout recording, demographic velocity, and ECI queue audit ledger.")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-white/10 backdrop-blur-md border border-white/10 text-right">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 justify-end">
              <Clock className="w-3 h-3 text-cyan-400" />
              {ui("Polls Active")}
            </div>
            <div className="text-sm font-mono font-black text-cyan-300">{ui("07:00 AM – 06:00 PM IST")}</div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4 PRIMARY TURNOUT KPI CARDS                                          */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">{ui("Total Assigned Voters")}</span>
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white font-tabular">{totalElectors}</div>
          <div className="text-[11px] text-slate-400">{ui("Across allocated polling stations")}</div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 shadow-xs space-y-1 bg-gradient-to-br from-emerald-500/5 to-transparent">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-xs font-semibold">{ui("Total Votes Cast")}</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-tabular">{totalVotesCast}</div>
          <div className="text-[11px] text-emerald-600/80 font-bold">{turnoutPercentage}{ui("% Overall Turnout")}</div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 shadow-xs space-y-1 bg-gradient-to-br from-amber-500/5 to-transparent">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-xs font-semibold">{ui("Remaining Unvoted")}</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-tabular">{remainingElectors}</div>
          <div className="text-[11px] text-amber-600/80 font-bold">{ui("Target for field mobilization")}</div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">{ui("Current Turnout Rate")}</span>
            <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400 font-tabular">{turnoutPercentage}%</div>
          <div className="text-[11px] text-slate-400">{ui("Male:")} {maleTurnout}{ui("% • Female:")} {femaleTurnout}%</div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* DEMOGRAPHIC GENDER PROGRESS BARS                                      */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Male Turnout */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              {ui("Male Turnout:")} {maleVotes} / {maleVoters.length}
            </span>
            <span className="text-blue-600 dark:text-blue-400">{maleTurnout}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${maleTurnout}%` }} />
          </div>
        </div>

        {/* Female Turnout */}
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-pink-500" />
              {ui("Female Turnout:")} {femaleVotes} / {femaleVoters.length}
            </span>
            <span className="text-pink-600 dark:text-pink-400">{femaleTurnout}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-pink-600 rounded-full transition-all duration-500" style={{ width: `${femaleTurnout}%` }} />
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* RAPID BOOTH VOTER TURN-OUT QUEUE                                     */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Vote className="w-4 h-4 text-[#2087FE]" />
              <span>{ui("Polling Booth Voter Queue")}</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              {ui("Search by EPIC or Name to verify elector and record official turnout in 1 click.")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Turnout status filter tabs */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs">
              <button
                onClick={() => setTurnoutFilter("all")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  turnoutFilter === "all" ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {ui("All (")}{scopedVoters.length})
              </button>
              <button
                onClick={() => setTurnoutFilter("unvoted")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  turnoutFilter === "unvoted" ? "bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {ui("Unvoted (")}{remainingElectors})
              </button>
              <button
                onClick={() => setTurnoutFilter("voted")}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  turnoutFilter === "voted" ? "bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {ui("Voted (")}{totalVotesCast})
              </button>
            </div>
          </div>
        </div>

        {/* Search & Bulk Low Crowd Alert controls */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={ui("Search EPIC, voter name, Marathi spelling, mobile...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {assignedBooths && assignedBooths.length > 1 && (
            <select
              value={selectedBoothFilter}
              onChange={(e) => setSelectedBoothFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <option value="all">{ui("All Assigned Booths")}</option>
              {assignedBooths.map((b) => (
                <option key={b} value={b}>
                  {ui("Booth #")}{String(b).replace(/^#/, "")}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSelectAllUnvoted}
              className="px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              {ui("Select All Unvoted")}
            </button>
            <button
              type="button"
              disabled={selectedVotersList.length === 0 || isSendingAlert}
              onClick={() => handleSendLowCrowdAlert(selectedVotersList)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>
                {ui("Send Low Crowd Alert")}{" "}
                {selectedVotersList.length > 0
                  ? selectedVotersList.length === 1
                    ? ui("(1-on-1)")
                    : `(${selectedVotersList.length} via Bulk API)`
                  : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Missing Mobile Safeguard / Provider Delivery Feedback Banner */}
        {lastAlertResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
              lastAlertResult.confirmed || lastAlertResult.status === "REDIRECTED"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {lastAlertResult.status === "REDIRECTED"
                    ? ui("1-on-1 WhatsApp Alert Opened (wa.me Redirect)")
                    : lastAlertResult.confirmed
                    ? `Low Crowd Alert Sent ✓ (${lastAlertResult.sentCount}/${lastAlertResult.eligibleCount})`
                    : ui("WhatsApp Business API Delivery Not Confirmed")}
                </div>
                {lastAlertResult.errors.map((e, i) => (
                  <div key={i} className="text-[11px]">
                    {e}
                  </div>
                ))}
                {lastAlertResult.skippedMissingMobile > 0 && (
                  <div className="text-[11px] font-bold">
                    {lastAlertResult.skippedMissingMobile} {ui("voters skipped due to missing mobile number")}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastAlertResult(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Elector Queue Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                    title={ui("Select all visible voters")}
                  />
                </th>
                <th className="py-3 px-3.5">{ui("EPIC / ID")}</th>
                <th className="py-3 px-3.5">{ui("Voter Name")}</th>
                <th className="py-3 px-3.5">{ui("Demographics")}</th>
                <th className="py-3 px-3.5">{ui("Booth #")}</th>
                <th className="py-3 px-3.5">{ui("Turnout Status")}</th>
                <th className="py-3 px-3.5">{ui("Alert Status")}</th>
                <th className="py-3 px-3.5 text-right">{ui("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayQueue.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    {loadStatus || ui("No voters found matching your search or filters.")}
                  </td>
                </tr>
              ) : (
                displayQueue.map((v) => {
                  const hasValidMobile = Boolean(normalizeIndianMobile10(v.phone));
                  const alertStatus = rowAlertStatuses[v.id];
                  const isVoted = Boolean(v.hasVoted ?? v.isVoted);
                  return (
                    <tr
                      key={v.id}
                      className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors ${
                        selectedIds.has(v.id) ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(v.id)}
                          onChange={() => toggleSelectRow(v.id)}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3.5">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{v.epicId}</span>
                        <div className="text-[10px] text-slate-400">{ui("Sr. #")}{v.serialNumber}</div>
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{v.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-devanagari">{v.marathiName}</div>
                      </td>
                      <td className="py-3 px-3.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          {v.gender === "M" ? ui("Male") : v.gender === "F" ? ui("Female") : ui("Other")} • {v.age} {ui("yrs")}
                        </span>
                        {v.phone ? (
                          <div className="text-[10px] text-slate-500 font-mono">{v.phone}</div>
                        ) : (
                          <div className="text-[10px] text-amber-600 font-semibold">{ui("No Mobile")}</div>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <span className="font-bold text-blue-600 dark:text-blue-400">{ui("Booth #")}{String(v.boothNumber).replace(/^#/, "")}</span>
                      </td>
                      <td className="py-3 px-3.5">
                        {isVoted ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300">
                              <Check className="w-3 h-3" /> {ui("Voted")}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">{v.votedAt || "—"}</div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300">
                            <Clock className="w-3 h-3" /> {ui("Unvoted")}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        {alertStatus ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              alertStatus.state === "SENT" || alertStatus.state === "REDIRECTED"
                                ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                                : alertStatus.state === "SKIPPED_NO_MOBILE"
                                ? "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                                : "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                            }`}
                          >
                            {alertStatus.detail}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button
                            type="button"
                            disabled={!hasValidMobile || isSendingAlert}
                            onClick={() => handleSendLowCrowdAlert([v])}
                            title={
                              hasValidMobile
                                ? ui("Send 1-on-1 Low Crowd Alert via WhatsApp")
                                : ui("Skipped: Missing valid 10-digit mobile number")
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-[11px] font-bold shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>{ui("Send Alert")}</span>
                          </button>

                          {isVoted ? (
                            <button
                              type="button"
                              onClick={() => setCorrectStatusVoter(v)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3 text-slate-400" />
                              <span>{ui("Correct")}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmVoteVoter(v)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                            >
                              <Vote className="w-3.5 h-3.5" />
                              <span>{ui("Mark as Voted")}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* FLOW B: BULK LOW CROWD ALERT CONFIRMATION MODAL (>= 2 VOTERS)          */}
      {/* ===================================================================== */}
      {bulkAlertModalVoters.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <MessageSquare className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {ui("Send Bulk Low Crowd Alert")}
              </h3>
              <p className="text-xs text-slate-500">
                {ui("Send Low Crowd Alert via WhatsApp to")}{" "}
                <strong>{bulkAlertModalVoters.length}</strong> {ui("selected voters?")}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-300">
              {ui("Template: \"Booth {{booth_no}} crowd is low, come and vote!\"")}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBulkAlertModalVoters([])}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                disabled={isSendingAlert}
                onClick={handleConfirmBulkLowCrowdAlert}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isSendingAlert ? ui("Sending...") : ui("Confirm & Send")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CONFIRMATION DIALOG MODAL ("Mark as Voted")                           */}
      {/* ===================================================================== */}
      {confirmVoteVoter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Vote className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{ui("Confirm Voter Turnout")}</h3>
              <p className="text-xs text-slate-500">
                {ui("Are you sure you want to mark this elector as voted? This will update the live polling rate and log an official audit timestamp.")}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{confirmVoteVoter.name}</div>
              <div className="text-[11px] text-slate-400 font-devanagari">{confirmVoteVoter.marathiName}</div>
              <div className="flex items-center gap-2 pt-1 font-mono text-[11px] text-blue-600 dark:text-blue-400">
                <span>{ui("EPIC:")} {confirmVoteVoter.epicId}</span>
                <span>•</span>
                <span>{ui("Booth #")}{confirmVoteVoter.boothNumber}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmVoteVoter(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmVote}
                disabled={isSavingTurnout}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {ui("Confirm Vote")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* STATUS CORRECTION MODAL (WITH MANDATORY JUSTIFICATION)                */}
      {/* ===================================================================== */}
      {correctStatusVoter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{ui("Correct Voting Status")}</h3>
              <p className="text-xs text-slate-500">
                {ui("To revert an elector to \"Not Voted\", an audit justification reason is required by statutory election rules.")}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 text-xs">
              <span className="font-bold text-slate-900 dark:text-white">{correctStatusVoter.name}</span>
              <span className="text-slate-400"> ({correctStatusVoter.epicId})</span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                {ui("Reason for Reversal / Correction")} <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                placeholder={ui("e.g. Inadvertent click during queue verification, clerical error...")}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCorrectStatusVoter(null);
                  setCorrectionReason("");
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmCorrection}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {ui("Confirm Correction")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
