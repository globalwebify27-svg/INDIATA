"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Eye,
  Filter,
  Megaphone,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";

export type CampaignViewMode = "overview" | "whatsapp" | "sms" | "voice";

interface CampaignTelemetryItem {
  id: string;
  organizationId: string;
  candidateName: string;
  distributorId: string;
  distributorName: string;
  electionType: string;
  title: string;
  channel: "WHATSAPP" | "SMS" | "AI_VOICE";
  status: "Active" | "Scheduled" | "Completed" | "Inactive";
  rawStatus: string;
  audienceCount: number;
  deliveredCount: number;
  readCount: number;
  answeredCount: number;
  failedCount: number;
  callDurationSeconds: number;
  costInr: number;
  createdDate: string;
}

interface CandidateSummaryItem {
  id: string;
  name: string;
  party: string;
  electionType: string;
  constituency: string;
  whatsappEnabled: boolean;
  smsEnabled: boolean;
  voiceEnabled: boolean;
  whatsappUsed: number;
  whatsappBalance: number;
  whatsappActiveCampaigns: number;
  smsUsed: number;
  smsBalance: number;
  smsActiveCampaigns: number;
  voiceCallsTotal: number;
  voiceUsedMins: number;
  voiceBalanceMins: number;
  voiceActiveCampaigns: number;
}

interface QuotaRequestItem {
  id: string;
  organizationId: string;
  candidateName: string;
  constituencyName: string;
  requestType: "COMBO" | "WHATSAPP" | "SMS" | "AI_VOICE";
  channelLabel: string;
  planName: string;
  whatsappCredits: number;
  smsCredits: number;
  voiceCredits: number;
  estimatedAmountInr: number;
  remarks: string;
  status: "PENDING_SUPER_ADMIN" | "APPROVED_CREDITED" | "REJECTED";
  submittedAt: string;
  rejectionReason?: string;
}

interface BroadcastCampaignsViewProps {
  activeView?: CampaignViewMode;
  onNavigateView?: (view: CampaignViewMode) => void;
  onOpenCandidateCampaign?: (candidateId: string) => void;
}

const CHANNEL_BADGE: Record<string, string> = {
  WHATSAPP:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  SMS: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300",
  AI_VOICE:
    "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
};

const STATUS_BADGE: Record<string, string> = {
  Active:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  Scheduled:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  Completed:
    "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  Inactive:
    "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export function BroadcastCampaignsView({
  activeView = "overview",
  onNavigateView,
  onOpenCandidateCampaign,
}: BroadcastCampaignsViewProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const [view, setView] = useState<CampaignViewMode>(activeView);
  const [loading, setLoading] = useState(true);
  const [telemetry, setTelemetry] = useState<any>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [candidateFilter, setCandidateFilter] = useState("ALL");
  const [distributorFilter, setDistributorFilter] = useState("ALL");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [electionFilter, setElectionFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [enquiryFilter, setEnquiryFilter] = useState<
    "ALL" | "WHATSAPP" | "SMS" | "AI_VOICE"
  >("ALL");

  // Modals
  const [inspectCampaign, setInspectCampaign] =
    useState<CampaignTelemetryItem | null>(null);
  const [rechargeModal, setRechargeModal] = useState<{
    orgId: string;
    candidateName: string;
    channel: "WHATSAPP" | "SMS" | "AI_VOICE";
    credits: string;
  } | null>(null);
  const [rejectModal, setRejectModal] = useState<{
    id: string;
    candidateName: string;
    reason: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setView(activeView);
    if (activeView === "whatsapp") setEnquiryFilter("WHATSAPP");
    else if (activeView === "sms") setEnquiryFilter("SMS");
    else if (activeView === "voice") setEnquiryFilter("AI_VOICE");
    else setEnquiryFilter("ALL");
  }, [activeView]);

  const switchView = (next: CampaignViewMode) => {
    setView(next);
    if (onNavigateView) onNavigateView(next);
  };

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getCampaignTelemetry({
        candidateId: candidateFilter,
        distributorId: distributorFilter,
        channel:
          view === "overview"
            ? channelFilter
            : view === "whatsapp"
              ? "WHATSAPP"
              : view === "sms"
                ? "SMS"
                : "AI_VOICE",
        status: statusFilter,
        electionType: electionFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      if (res.success && res.data) {
        setTelemetry(res.data);
      }
    } catch {
      toast(ui("Failed to load live campaign telemetry."), "error");
    } finally {
      setLoading(false);
    }
  }, [
    candidateFilter,
    distributorFilter,
    channelFilter,
    statusFilter,
    electionFilter,
    fromDate,
    toDate,
    view,
    toast,
   ui]);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  const handleToggleChannel = async (
    orgId: string,
    channel: "WHATSAPP" | "SMS" | "AI_VOICE",
    enabled: boolean,
  ) => {
    setBusyId(`${orgId}-${channel}`);
    try {
      const res = await superAdminApi.toggleCandidateChannelAccess(
        orgId,
        channel,
        enabled,
      );
      if (res.success) {
        toast(
          String(channel.replace("_", " ")) + " " + ui("channel") + " " + String(enabled ? "enabled" : "disabled") + " " + ui("for candidate."),
          "success",
        );
        await loadTelemetry();
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Failed to toggle channel access.",
        "error",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rechargeModal) return;
    const qty = Math.max(0, Number(rechargeModal.credits || 0));
    if (!qty) {
      toast(ui("Enter a positive credit / minute allocation."), "error");
      return;
    }
    setBusyId(rechargeModal.orgId);
    try {
      const payload =
        rechargeModal.channel === "WHATSAPP"
          ? { channel: "WHATSAPP" as const, whatsappCredits: qty }
          : rechargeModal.channel === "SMS"
            ? { channel: "SMS" as const, smsCredits: qty }
            : { channel: "AI_VOICE" as const, voiceMinutes: qty };
      const res = await superAdminApi.rechargeCandidateChannel(
        rechargeModal.orgId,
        payload,
      );
      if (res.success) {
        toast(
          ui("Recharged +") + String(qty.toLocaleString("en-IN")) + " " + String(rechargeModal.channel === "AI_VOICE" ? "mins" : "credits") + " " + ui("for") + " " + String(rechargeModal.candidateName) + ".",
          "success",
        );
        setRechargeModal(null);
        await loadTelemetry();
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Recharge failed.",
        "error",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveQuota = async (id: string) => {
    setBusyId(id);
    try {
      const res = await superAdminApi.approveCampaignQuotaRequest(id);
      if (res.success) {
        toast(ui("Recharge request approved and candidate balance credited."), "success");
        await loadTelemetry();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Approval failed.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;
    setBusyId(rejectModal.id);
    try {
      const res = await superAdminApi.rejectCampaignQuotaRequest(
        rejectModal.id,
        rejectModal.reason.trim() || "Rejected by Super Admin",
      );
      if (res.success) {
        toast(ui("Recharge request rejected."), "info");
        setRejectModal(null);
        await loadTelemetry();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Rejection failed.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const campaigns: CampaignTelemetryItem[] = useMemo(() => {
    const list: CampaignTelemetryItem[] = telemetry?.campaigns || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.candidateName.toLowerCase().includes(q) ||
        c.distributorName.toLowerCase().includes(q),
    );
  }, [telemetry, searchTerm]);

  const candidateSummaries: CandidateSummaryItem[] = useMemo(
    () => telemetry?.candidateSummaries || [],
    [telemetry],
  );

  const quotaRequests: QuotaRequestItem[] = useMemo(() => {
    const list: QuotaRequestItem[] = telemetry?.quotaRequests || [];
    const activeCh =
      view === "whatsapp"
        ? "WHATSAPP"
        : view === "sms"
          ? "SMS"
          : view === "voice"
            ? "AI_VOICE"
            : enquiryFilter;
    if (activeCh === "ALL") return list;
    return list.filter(
      (q) => q.requestType === activeCh || q.requestType === "COMBO",
    );
  }, [telemetry, view, enquiryFilter]);

  const kpis = telemetry?.kpis || {
    totalCampaigns: 0,
    active: 0,
    scheduled: 0,
    completed: 0,
    inactive: 0,
    candidatesRunningCampaigns: 0,
    totalMessages: 0,
    totalCalls: 0,
    totalCampaignCostInr: 0,
  };

  const waMetric = telemetry?.channelMetrics?.whatsapp || {};
  const smsMetric = telemetry?.channelMetrics?.sms || {};
  const voiceMetric = telemetry?.channelMetrics?.voice || {};

  return (
    <div className="space-y-6">
      {/* Header & 4-View Navigation Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6]">
              {ui("Broadcast Campaigns Command Center")}
            </h2>
          </div>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Cross-channel telemetry, candidate quota toggles, DLT/WhatsApp credits, AI Voice minutes, and recharge approvals.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F5F9] dark:bg-[#041827] p-1 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554]">
          {(
            [
              { key: "overview", label: "Overview & Enquiries", icon: Activity },
              { key: "whatsapp", label: "WhatsApp", icon: MessageSquare },
              { key: "sms", label: "SMS", icon: Send },
              { key: "voice", label: "AI Voice Calling", icon: PhoneCall },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => switchView(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  view === tab.key
                    ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                    : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= OVERVIEW & ENQUIRIES ================= */}
      {view === "overview" && (
        <div className="space-y-6">
          {/* 9-Card Top KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
            {[
              { label: "Total Campaigns", val: kpis.totalCampaigns, accent: "text-[#010627] dark:text-white" },
              { label: "Active", val: kpis.active, accent: "text-emerald-600" },
              { label: "Scheduled", val: kpis.scheduled, accent: "text-amber-600" },
              { label: "Completed", val: kpis.completed, accent: "text-[#2087FE]" },
              { label: "Inactive", val: kpis.inactive, accent: "text-slate-500" },
              { label: "Candidates Running", val: kpis.candidatesRunningCampaigns, accent: "text-indigo-600" },
              {
                label: "Total Messages",
                val: Number(kpis.totalMessages || 0).toLocaleString("en-IN"),
                accent: "text-emerald-600",
              },
              {
                label: "Total Calls",
                val: Number(kpis.totalCalls || 0).toLocaleString("en-IN"),
                accent: "text-purple-600",
              },
              {
                label: "Total Cost",
                val: `₹${Number(kpis.totalCampaignCostInr || 0).toLocaleString("en-IN")}`,
                accent: "text-[#010627] dark:text-white",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs"
              >
                <p className="text-[10.5px] font-semibold text-[#717785] dark:text-[#94A3B8] truncate">
                  {ui(card.label)}
                </p>
                <p className={`text-lg font-extrabold mt-1 ${card.accent}`}>
                  {card.val}
                </p>
              </div>
            ))}
          </div>

          {/* Global Telemetry Filters */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Candidate")}
              </label>
              <select
                value={candidateFilter}
                onChange={(e) => setCandidateFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Candidates")}</option>
                {(telemetry?.filterOptions?.candidates || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Distributor")}
              </label>
              <select
                value={distributorFilter}
                onChange={(e) => setDistributorFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Distributors")}</option>
                {(telemetry?.filterOptions?.distributors || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Channel")}
              </label>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Channels")}</option>
                <option value="WHATSAPP">{ui("WhatsApp")}</option>
                <option value="SMS">{ui("SMS")}</option>
                <option value="AI_VOICE">{ui("AI Voice")}</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Status")}
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Statuses")}</option>
                <option value="Active">{ui("Active")}</option>
                <option value="Scheduled">{ui("Scheduled")}</option>
                <option value="Completed">{ui("Completed")}</option>
                <option value="Inactive">{ui("Inactive")}</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Election Type")}
              </label>
              <select
                value={electionFilter}
                onChange={(e) => setElectionFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Elections")}</option>
                {(telemetry?.filterOptions?.electionTypes || []).map((t: string) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("From Date")}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("To Date")}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              />
            </div>
          </div>

          {/* Global Campaign Telemetry Table */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
                {ui("Global Campaign Telemetry (")}{campaigns.length})
              </h3>
              <button
                onClick={() => void loadTelemetry()}
                className="text-xs font-semibold text-[#2087FE] flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                {ui("Refresh")}
              </button>
            </div>
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Campaign")}</th>
                  <th className="py-3 px-4">{ui("Candidate")}</th>
                  <th className="py-3 px-4">{ui("Distributor")}</th>
                  <th className="py-3 px-4">{ui("Channel")}</th>
                  <th className="py-3 px-4">{ui("Status")}</th>
                  <th className="py-3 px-4">{ui("Audience")}</th>
                  <th className="py-3 px-4">{ui("Usage")}</th>
                  <th className="py-3 px-4 text-right">{ui("Cost")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                {campaigns.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#041827]/60"
                  >
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#010627] dark:text-white">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-[#717785]">{c.createdDate}</p>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#010627] dark:text-slate-200">
                      {c.candidateName}
                    </td>
                    <td className="py-3 px-4 text-[#717785]">{c.distributorName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          CHANNEL_BADGE[c.channel] || ""
                        }`}
                      >
                        {c.channel === "AI_VOICE" ? ui("AI Voice") : c.channel}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          STATUS_BADGE[c.status] || ""
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {c.audienceCount.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4">
                      {c.channel === "AI_VOICE"
                        ? `${c.answeredCount.toLocaleString("en-IN")} answered (${c.callDurationSeconds}s avg)`
                        : `${c.deliveredCount.toLocaleString("en-IN")} delivered`}
                    </td>
                    <td className="py-3 px-4 text-right font-bold">
                      ₹{c.costInr.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
                {campaigns.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-[#717785]">
                      {ui("No broadcast campaigns match the active filters.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Combined Enquiries Hub */}
          <EnquiriesTableCard
            title={ui("Combined Channel Recharge & Control Enquiries")}
            showChannelPills
            enquiryFilter={enquiryFilter}
            onChangeFilter={setEnquiryFilter}
            requests={quotaRequests}
            busyId={busyId}
            onApprove={handleApproveQuota}
            onOpenReject={(req) =>
              setRejectModal({
                id: req.id,
                candidateName: req.candidateName,
                reason: "",
              })
            }
          />
        </div>
      )}

      {/* ================= 4-BLOCK STANDARDIZED CHANNEL VIEWS ================= */}
      {view !== "overview" && (
        <div className="space-y-6">
          {/* BLOCK 1: 7-CARD CHANNEL KPI STRIP */}
          {view === "voice" ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: "Calls Made", val: Number(voiceMetric.callsMade || 0).toLocaleString("en-IN"), accent: "text-[#010627] dark:text-white" },
                { label: "Successful", val: Number(voiceMetric.successful || 0).toLocaleString("en-IN"), accent: "text-emerald-600" },
                { label: "Rejected", val: Number(voiceMetric.rejected || 0).toLocaleString("en-IN"), accent: "text-orange-600" },
                { label: "Failed", val: Number(voiceMetric.failed || 0).toLocaleString("en-IN"), accent: "text-rose-600" },
                { label: "Unanswered", val: Number(voiceMetric.unanswered || 0).toLocaleString("en-IN"), accent: "text-amber-600" },
                {
                  label: "Remaining Balance",
                  val: `${Number(voiceMetric.remainingBalanceMins || 0).toLocaleString("en-IN")} mins`,
                  accent: "text-purple-600",
                },
                {
                  label: "Cost",
                  val: `₹${Number(voiceMetric.costInr || 0).toLocaleString("en-IN")}`,
                  accent: "text-[#010627] dark:text-white",
                },
              ].map((k) => (
                <div
                  key={k.label}
                  className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554]"
                >
                  <p className="text-[10.5px] font-semibold text-[#717785]">{ui(k.label)}</p>
                  <p className={`text-lg font-extrabold mt-1 ${k.accent}`}>{k.val}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {(() => {
                const m = view === "whatsapp" ? waMetric : smsMetric;
                const prefix = view === "whatsapp" ? "Messages" : "SMS";
                return [
                  { label: `${prefix} Sent`, val: Number(m.sent || 0).toLocaleString("en-IN"), accent: "text-[#010627] dark:text-white" },
                  { label: "Delivered", val: Number(m.delivered || 0).toLocaleString("en-IN"), accent: "text-emerald-600" },
                  { label: "Failed", val: Number(m.failed || 0).toLocaleString("en-IN"), accent: "text-rose-600" },
                  { label: "Remaining Credits", val: Number(m.remainingCredits || 0).toLocaleString("en-IN"), accent: "text-[#2087FE]" },
                  { label: "Usage %", val: `${m.usagePct || 0}%`, accent: "text-indigo-600" },
                  { label: "Cost", val: `₹${Number(m.costInr || 0).toLocaleString("en-IN")}`, accent: "text-[#010627] dark:text-white" },
                  { label: "Active Campaigns", val: m.activeCampaigns || 0, accent: "text-emerald-600" },
                ];
              })().map((k) => (
                <div
                  key={k.label}
                  className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554]"
                >
                  <p className="text-[10.5px] font-semibold text-[#717785]">{k.label}</p>
                  <p className={`text-lg font-extrabold mt-1 ${k.accent}`}>{k.val}</p>
                </div>
              ))}
            </div>
          )}

          {/* BLOCK 2: CANDIDATE-WISE CHANNEL SUMMARY & QUOTA TOGGLE TABLE */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
                {view === "whatsapp"
                  ? ui("Candidate-Wise WhatsApp Summary")
                  : view === "sms"
                    ? ui("Candidate SMS Access & Quota Summary")
                    : ui("Candidate-Wise AI Voice Summary")}
              </h3>
            </div>
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Candidate")}</th>
                  <th className="py-3 px-4">{ui("Party & Election")}</th>
                  <th className="py-3 px-4">{ui("Access")}</th>
                  <th className="py-3 px-4">
                    {view === "voice" ? ui("Calls / Usage (Mins)") : ui("Messages Sent")}
                  </th>
                  <th className="py-3 px-4">{ui("Remaining Balance")}</th>
                  <th className="py-3 px-4 text-center">{ui("Active Campaigns")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                {candidateSummaries.map((c) => {
                  const chEnum: "WHATSAPP" | "SMS" | "AI_VOICE" =
                    view === "whatsapp"
                      ? "WHATSAPP"
                      : view === "sms"
                        ? "SMS"
                        : "AI_VOICE";
                  const enabled =
                    view === "whatsapp"
                      ? c.whatsappEnabled
                      : view === "sms"
                        ? c.smsEnabled
                        : c.voiceEnabled;
                  const usedText =
                    view === "whatsapp"
                      ? c.whatsappUsed.toLocaleString("en-IN")
                      : view === "sms"
                        ? c.smsUsed.toLocaleString("en-IN")
                        : `${c.voiceCallsTotal.toLocaleString("en-IN")} calls (${c.voiceUsedMins.toLocaleString("en-IN")} mins)`;
                  const balanceText =
                    view === "whatsapp"
                      ? `${c.whatsappBalance.toLocaleString("en-IN")} Credits`
                      : view === "sms"
                        ? `${c.smsBalance.toLocaleString("en-IN")} Credits`
                        : `${c.voiceBalanceMins.toLocaleString("en-IN")} mins`;
                  const activeCnt =
                    view === "whatsapp"
                      ? c.whatsappActiveCampaigns
                      : view === "sms"
                        ? c.smsActiveCampaigns
                        : c.voiceActiveCampaigns;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#041827]/60"
                    >
                      <td className="py-3.5 px-4 font-bold text-[#010627] dark:text-white">
                        {c.name}
                        <p className="text-[11px] font-normal text-[#717785]">
                          {c.constituency}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-[#475569] dark:text-slate-300">
                        {c.party} • {c.electionType}
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          disabled={busyId === `${c.id}-${chEnum}`}
                          onClick={() => handleToggleChannel(c.id, chEnum, !enabled)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                            enabled
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"
                          }`}
                        >
                          {enabled ? ui("ON") : ui("OFF")}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 font-mono">{usedText}</td>
                      <td className="py-3.5 px-4 font-bold text-[#2087FE]">
                        {balanceText}
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold">
                        {activeCnt}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRechargeModal({
                              orgId: c.id,
                              candidateName: c.name,
                              channel: chEnum,
                              credits: view === "voice" ? "5000" : "25000",
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#2087FE] text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          {ui("Recharge")}
                        </button>
                        {onOpenCandidateCampaign && (
                          <button
                            type="button"
                            onClick={() => onOpenCandidateCampaign(c.id)}
                            className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[11px] font-semibold text-[#010627] dark:text-white"
                          >
                            {ui("Manage")}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {candidateSummaries.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-[#717785]">
                      {ui("No candidate workspaces found.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* BLOCK 3: CHANNEL CAMPAIGNS ROSTER */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
                {view === "whatsapp"
                  ? ui("WhatsApp Campaigns Roster")
                  : view === "sms"
                    ? ui("SMS Campaigns Directory")
                    : ui("AI Voice Campaigns Table")}{" "}
                ({campaigns.length})
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#717785] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={ui("Search campaigns...")}
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                >
                  <option value="ALL">{ui("All Statuses")}</option>
                  <option value="Active">{ui("Active")}</option>
                  <option value="Scheduled">{ui("Scheduled")}</option>
                  <option value="Completed">{ui("Completed")}</option>
                </select>
              </div>
            </div>
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Campaign")}</th>
                  <th className="py-3 px-4">{ui("Candidate")}</th>
                  <th className="py-3 px-4">{ui("Status")}</th>
                  <th className="py-3 px-4">{ui("Audience")}</th>
                  <th className="py-3 px-4">
                    {view === "voice" ? ui("Minutes / Answered") : ui("Delivered / Failed")}
                  </th>
                  <th className="py-3 px-4">{ui("Cost")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-bold text-[#010627] dark:text-white">
                      {c.title}
                      <p className="text-[11px] font-normal text-[#717785]">
                        {c.createdDate}
                      </p>
                    </td>
                    <td className="py-3 px-4">{c.candidateName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          STATUS_BADGE[c.status] || ""
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {c.audienceCount.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4">
                      {view === "voice"
                        ? `${Math.round((c.answeredCount * c.callDurationSeconds) / 60)} mins • ${c.answeredCount} answered`
                        : `${c.deliveredCount.toLocaleString("en-IN")} ok / ${c.failedCount} fail`}
                    </td>
                    <td className="py-3 px-4 font-bold">
                      ₹{c.costInr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectCampaign(c)}
                        className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        {ui("Report")}
                      </button>
                    </td>
                  </tr>
                ))}
                {campaigns.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-[#717785]">
                      {ui("No campaigns found on this channel.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* BLOCK 4: CHANNEL RECHARGE & CONTROL ENQUIRIES */}
          <EnquiriesTableCard
            title={`${
              view === "whatsapp"
                ? "WhatsApp"
                : view === "sms"
                  ? "SMS"
                  : "AI Voice"
            } Recharge & Control Enquiries`}
            showChannelPills={false}
            enquiryFilter={enquiryFilter}
            onChangeFilter={setEnquiryFilter}
            requests={quotaRequests}
            busyId={busyId}
            onApprove={handleApproveQuota}
            onOpenReject={(req) =>
              setRejectModal({
                id: req.id,
                candidateName: req.candidateName,
                reason: "",
              })
            }
          />
        </div>
      )}

      {/* RECHARGE MODAL */}
      {rechargeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRecharge}
            className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#010627] dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#2087FE]" />
                {ui("Recharge")} {rechargeModal.channel.replace("_", " ")} {ui("Quota")}
              </h3>
              <button
                type="button"
                onClick={() => setRechargeModal(null)}
                className="p-1 text-[#717785]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#717785]">
              {ui("Credit allocation for")} <strong>{rechargeModal.candidateName}</strong>
            </p>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[#717785] mb-1">
                {rechargeModal.channel === "AI_VOICE"
                  ? ui("Additional Voice Minutes")
                  : ui("Additional Message Credits")}
              </label>
              <input
                type="number"
                min={100}
                step={500}
                required
                value={rechargeModal.credits}
                onChange={(e) =>
                  setRechargeModal({ ...rechargeModal, credits: e.target.value })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRechargeModal(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] text-xs font-bold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={busyId === rechargeModal.orgId}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold"
              >
                {busyId === rechargeModal.orgId ? ui("Crediting...") : ui("Apply Recharge")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REJECT QUOTA MODAL */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectQuota}
            className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#010627] dark:text-white">
                {ui("Reject Recharge Request (")}{rejectModal.id})
              </h3>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="p-1 text-[#717785]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={rejectModal.reason}
              onChange={(e) =>
                setRejectModal({ ...rejectModal, reason: e.target.value })
              }
              placeholder={ui("Provide reason for declining this recharge request...")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] text-xs font-bold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                {ui("Confirm Rejection")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CAMPAIGN REPORT MODAL */}
      {inspectCampaign && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono font-bold text-[#2087FE]">{inspectCampaign.id}</p>
                <h3 className="text-base font-bold text-[#010627] dark:text-white">
                  {inspectCampaign.title}
                </h3>
                <p className="text-[#717785]">
                  {inspectCampaign.candidateName} • {inspectCampaign.electionType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCampaign(null)}
                className="p-1 text-[#717785]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554]">
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Target Audience")}</p>
                <p className="font-bold text-sm">{inspectCampaign.audienceCount.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Delivered / Answered")}</p>
                <p className="font-bold text-sm text-emerald-600">
                  {inspectCampaign.deliveredCount.toLocaleString("en-IN")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Read / Engaged")}</p>
                <p className="font-bold text-sm">{inspectCampaign.readCount.toLocaleString("en-IN")}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Failed / Dropped")}</p>
                <p className="font-bold text-sm text-rose-600">{inspectCampaign.failedCount}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Channel")}</p>
                <p className="font-bold">{inspectCampaign.channel}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-[#717785]">{ui("Estimated Spend")}</p>
                <p className="font-bold">₹{inspectCampaign.costInr.toLocaleString("en-IN")}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectCampaign(null)}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
              >
                {ui("Close Report")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EnquiriesTableCard({
  title,
  showChannelPills,
  enquiryFilter,
  onChangeFilter,
  requests,
  busyId,
  onApprove,
  onOpenReject,
}: {
  title: string;
  showChannelPills: boolean;
  enquiryFilter: "ALL" | "WHATSAPP" | "SMS" | "AI_VOICE";
  onChangeFilter: (next: "ALL" | "WHATSAPP" | "SMS" | "AI_VOICE") => void;
  requests: QuotaRequestItem[];
  busyId: string | null;
  onApprove: (id: string) => void;
  onOpenReject: (req: QuotaRequestItem) => void;
}) {
  const ui = useUiText("superadmin");
  return (
    <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
      <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#2087FE]" />
          {title} ({requests.length})
        </h3>
        {showChannelPills && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL", label: "All (Combined)" },
                { key: "WHATSAPP", label: "WhatsApp" },
                { key: "SMS", label: "SMS" },
                { key: "AI_VOICE", label: "AI Voice" },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => onChangeFilter(p.key)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                  enquiryFilter === p.key
                    ? "bg-[#2087FE] text-white"
                    : "bg-[#F1F5F9] dark:bg-[#041827] text-[#717785] hover:text-[#010627]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <table className="w-full text-left border-collapse min-w-[820px]">
        <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
          <tr>
            <th className="py-3 px-4">{ui("Request ID")}</th>
            <th className="py-3 px-4">{ui("Candidate")}</th>
            <th className="py-3 px-4">{ui("Channel / Pack")}</th>
            <th className="py-3 px-4">{ui("Requested Allocation")}</th>
            <th className="py-3 px-4">{ui("Amount")}</th>
            <th className="py-3 px-4">{ui("Status")}</th>
            <th className="py-3 px-4 text-right">{ui("Actions")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
          {requests.map((r) => (
            <tr key={r.id}>
              <td className="py-3 px-4 font-mono font-bold text-[#2087FE]">{r.id}</td>
              <td className="py-3 px-4 font-bold text-[#010627] dark:text-white">
                {r.candidateName}
                <p className="text-[11px] font-normal text-[#717785]">
                  {r.constituencyName}
                </p>
              </td>
              <td className="py-3 px-4">
                <span className="font-bold">{r.channelLabel}</span>
                <p className="text-[11px] text-[#717785]">{r.planName}</p>
              </td>
              <td className="py-3 px-4 font-mono text-[11px]">
                {r.whatsappCredits > 0 && `WA: ${r.whatsappCredits.toLocaleString("en-IN")} `}
                {r.smsCredits > 0 && `SMS: ${r.smsCredits.toLocaleString("en-IN")} `}
                {r.voiceCredits > 0 && `Voice: ${r.voiceCredits.toLocaleString("en-IN")}m`}
              </td>
              <td className="py-3 px-4 font-bold">
                ₹{r.estimatedAmountInr.toLocaleString("en-IN")}
              </td>
              <td className="py-3 px-4">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                    r.status === "APPROVED_CREDITED"
                      ? "bg-emerald-100 text-emerald-800"
                      : r.status === "REJECTED"
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {r.status.replace(/_/g, " ")}
                </span>
              </td>
              <td className="py-3 px-4 text-right space-x-2">
                {r.status === "PENDING_SUPER_ADMIN" && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => onApprove(r.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {ui("Approve")}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => onOpenReject(r)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3 h-3" />
                      {ui("Reject")}
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
          {requests.length === 0 && (
            <tr>
              <td colSpan={7} className="py-8 text-center text-xs text-[#717785]">
                {ui("No channel recharge or quota enquiries pending.")}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
