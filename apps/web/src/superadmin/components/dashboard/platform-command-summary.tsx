"use client";

import { useUiText } from "@/context/app-language";
import React from "react";
import {
  Plus,
  ClipboardList,
  Inbox,
  Users,
  CheckCircle2,
  PauseCircle,
  Clock,
  BadgeCheck,
  Briefcase,
  CreditCard,
  MessageSquareMore,
  ArrowUpRight,
} from "lucide-react";
import {
  CandidateRecord,
  DistributorRecord,
  EnquiryRecord,
  NavKey,
} from "../../types/superadmin.types";

export interface PlatformCommandSummaryData {
  candidateFootprint: {
    total: number;
    active: number;
    inactive: number;
    demo: number;
    sale: number;
  };
  distributors: {
    total: number;
    active: number;
    pendingApprovals: number;
    suspended: number;
  };
  subscriptions: {
    active: number;
    expiringIn7Days: number;
    upgradeRequests: number;
    expired: number;
  };
  enquiriesPipeline: {
    pendingReview: number;
    underProcessing: number;
    approvedThisWeek: number;
    totalLogged: number;
  };
  pendingReviewRequestsCount?: number;
}

export interface PlatformCommandSummaryProps {
  commandSummary?: PlatformCommandSummaryData | null;
  candidateOverview: {
    totalCandidates: number;
    totalEnquiries: number;
    candidates: Array<{
      id: string;
      accountType: string;
      status: string;
    }>;
    enquiries: Array<{
      id: string;
      source: "SUBSCRIPTION" | "REGISTRATION" | "DISTRIBUTOR";
      status: string;
      submittedAt: string;
    }>;
  };
  distributorOverview: {
    total: number;
    active: number;
    pendingRequests: number;
    distributors: Array<{
      id: string;
      status: string;
    }>;
    requests: Array<{
      id: string;
    }>;
  };
  candidates: CandidateRecord[];
  distributors: DistributorRecord[];
  enquiries: EnquiryRecord[];
  loading?: boolean;
  onOpenAddCandidate: () => void;
  onNavigate: (key: NavKey) => void;
}

function deriveFallbackSummary({
  candidateOverview,
  distributorOverview,
  candidates,
  distributors,
  enquiries,
}: Pick<
  PlatformCommandSummaryProps,
  "candidateOverview" | "distributorOverview" | "candidates" | "distributors" | "enquiries"
>): PlatformCommandSummaryData {
  const overviewCandidates = candidateOverview.candidates;
  const useOverviewCands = overviewCandidates.length > 0;

  const totalCands = useOverviewCands ? overviewCandidates.length : candidates.length;
  const activeCands = useOverviewCands
    ? overviewCandidates.filter((c) => c.status === "Active").length
    : candidates.filter((c) => c.status === "Active").length;
  const inactiveCands = Math.max(0, totalCands - activeCands);
  const demoCands = useOverviewCands
    ? overviewCandidates.filter((c) => c.accountType === "Demo").length
    : candidates.filter((c) => c.accountType === "Demo").length;
  const saleCands = Math.max(0, totalCands - demoCands);

  const distTotal =
    distributorOverview.total > 0 ? distributorOverview.total : distributors.length;
  const distActive =
    distributorOverview.distributors.length > 0
      ? distributorOverview.active
      : distributors.filter(
          (d) =>
            d.uiStatus === "Active" ||
            String(d.status).toUpperCase() === "ACTIVE" ||
            String(d.status).toUpperCase() === "APPROVED_ACTIVE",
        ).length;
  const distPending =
    distributorOverview.pendingRequests > 0
      ? distributorOverview.pendingRequests
      : distributors.filter((d) =>
          ["PENDING", "PENDING_VERIFICATION", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].includes(
            String(d.status).toUpperCase(),
          ),
        ).length;
  const distSuspended =
    distributorOverview.distributors.length > 0
      ? distributorOverview.distributors.filter((d) => d.status !== "Active").length
      : distributors.filter(
          (d) =>
            d.uiStatus === "Suspended" ||
            ["SUSPENDED", "INACTIVE", "REJECTED"].includes(String(d.status).toUpperCase()),
        ).length;

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 86400000;
  const expiringIn7Days = candidates.filter((c) => {
    if (c.subscriptionStatus === "Trial Expiring") return true;
    if (!c.expiresAt || c.status !== "Active") return false;
    const expMs = Date.parse(c.expiresAt);
    if (Number.isNaN(expMs)) return false;
    const rem = expMs - nowMs;
    return rem >= 0 && rem <= sevenDaysMs;
  }).length;

  const expiredSubs = candidates.filter(
    (c) => c.subscriptionStatus === "Expired" || c.status === "Inactive",
  ).length;

  const useOverviewEnq = candidateOverview.enquiries.length > 0;
  const weekAgoMs = nowMs - sevenDaysMs;

  const upgradeRequests = useOverviewEnq
    ? candidateOverview.enquiries.filter(
        (e) => e.source === "SUBSCRIPTION" && e.status === "Pending",
      ).length
    : candidates.filter((c) => c.subscriptionStatus === "Pending Renewal").length;

  const pendingReview = useOverviewEnq
    ? candidateOverview.enquiries.filter((e) => e.status === "Pending").length
    : enquiries.filter((e) => e.status === "Pending").length;
  const underProcessing = useOverviewEnq
    ? candidateOverview.enquiries.filter((e) => e.status === "Under Review").length
    : enquiries.filter((e) => e.status === "Under Review").length;
  const approvedThisWeek = useOverviewEnq
    ? candidateOverview.enquiries.filter((e) => {
        if (e.status !== "Approved") return false;
        const ts = Date.parse(e.submittedAt);
        return Number.isNaN(ts) || ts >= weekAgoMs;
      }).length
    : enquiries.filter((e) => {
        if (e.status !== "Approved" && e.status !== "Completed") return false;
        const ts = Date.parse(e.submissionDate);
        return Number.isNaN(ts) || ts >= weekAgoMs;
      }).length;
  const totalLogged = useOverviewEnq
    ? candidateOverview.totalEnquiries || candidateOverview.enquiries.length
    : enquiries.length;

  const pendingCandidates = candidateOverview?.enquiries.filter(
    e => e.source === "DISTRIBUTOR" && e.status === "Pending",
  ).length ?? candidates.filter(c => c.status === "Pending").length;

  return {
    candidateFootprint: {
      total: totalCands,
      active: activeCands,
      inactive: inactiveCands,
      demo: demoCands,
      sale: saleCands,
    },
    distributors: {
      total: distTotal,
      active: distActive,
      pendingApprovals: distPending,
      suspended: distSuspended,
    },
    subscriptions: {
      active: activeCands,
      expiringIn7Days,
      upgradeRequests,
      expired: expiredSubs,
    },
    enquiriesPipeline: {
      pendingReview,
      underProcessing,
      approvedThisWeek,
      totalLogged,
    },
    pendingReviewRequestsCount: distPending + pendingCandidates,
  };
}

export function PlatformCommandSummary({
  commandSummary,
  candidateOverview,
  distributorOverview,
  candidates,
  distributors,
  enquiries,
  loading = false,
  onOpenAddCandidate,
  onNavigate,
}: PlatformCommandSummaryProps) {
  const ui = useUiText("superadmin");
  const summary =
    commandSummary ??
    deriveFallbackSummary({
      candidateOverview,
      distributorOverview,
      candidates,
      distributors,
      enquiries,
    });

  const reviewRequestsCount =
    summary.pendingReviewRequestsCount ?? summary.distributors.pendingApprovals;
  const enquiriesCount = summary.enquiriesPipeline.pendingReview;

  const footprintCards = [
    {
      label: "Total Candidates",
      value: summary.candidateFootprint.total,
      sublabel: "All provisioned accounts",
      subColor: "text-[#717785] dark:text-[#94A3B8]",
      valueColor: "text-[#010627] dark:text-[#F5F6F6]",
      accentBorder: "hover:border-[#2087FE]/50",
      icon: Users,
      iconBg: "bg-slate-100 dark:bg-slate-800/70 text-[#010627] dark:text-[#E2E8F0]",
    },
    {
      label: "Active Deployments",
      value: summary.candidateFootprint.active,
      sublabel: "Live in field",
      subColor: "text-emerald-600 dark:text-emerald-400",
      valueColor: "text-emerald-600 dark:text-emerald-400",
      accentBorder: "hover:border-emerald-400/60",
      icon: CheckCircle2,
      iconBg: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Inactive Accounts",
      value: summary.candidateFootprint.inactive,
      sublabel: "Dormant / concluded",
      subColor: "text-amber-600 dark:text-amber-400",
      valueColor: "text-amber-600 dark:text-amber-400",
      accentBorder: "hover:border-amber-400/60",
      icon: PauseCircle,
      iconBg: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400",
    },
    {
      label: "Demo Accounts",
      value: summary.candidateFootprint.demo,
      sublabel: "14-day evaluation",
      subColor: "text-purple-600 dark:text-purple-400",
      valueColor: "text-purple-600 dark:text-purple-400",
      accentBorder: "hover:border-purple-400/60",
      icon: Clock,
      iconBg: "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400",
    },
    {
      label: "Sale Accounts",
      value: summary.candidateFootprint.sale,
      sublabel: "Commercial licenses",
      subColor: "text-[#2087FE] dark:text-[#38BDF8]",
      valueColor: "text-[#2087FE] dark:text-[#38BDF8]",
      accentBorder: "hover:border-[#2087FE]/60",
      icon: BadgeCheck,
      iconBg: "bg-blue-50 dark:bg-blue-950/50 text-[#2087FE] dark:text-[#38BDF8]",
    },
  ];

  const handleReviewRequestsClick = () => {
    if (reviewRequestsCount === summary.distributors.pendingApprovals && summary.distributors.pendingApprovals > 0) {
      onNavigate("distributor-requests");
      return;
    }
    onNavigate("candidate-requests");
  };

  return (
    <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm p-4 sm:p-5 space-y-5">
      {/* Top Bar: Platform Command Dashboard Header + Quick Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#F1F5F9] dark:border-[#0e3554]">
        <div>
          <h2 className="text-[16px] sm:text-[18px] font-bold text-[#010627] dark:text-[#F5F6F6] tracking-tight">
            {ui("Platform Command Dashboard")}
          </h2>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-0.5">
            {ui("High-level telemetry across candidate deployments, distributor pipelines, and core engines.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAddCandidate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2087FE] hover:bg-[#1A77E8] active:bg-[#1267D8] text-white text-xs font-semibold shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Add Candidate")}</span>
          </button>

          <button
            type="button"
            onClick={handleReviewRequestsClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#072439] border border-[#ACB9D1] dark:border-[#0e3554] hover:border-[#2087FE]/50 hover:bg-[#F3F8FD] dark:hover:bg-[#0a2f4a] text-[#010627] dark:text-[#F5F6F6] text-xs font-semibold transition-all active:scale-95 cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
            <span>{ui("Review Requests (")}{reviewRequestsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("enquiries")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#072439] border border-[#ACB9D1] dark:border-[#0e3554] hover:border-[#2087FE]/50 hover:bg-[#F3F8FD] dark:hover:bg-[#0a2f4a] text-[#010627] dark:text-[#F5F6F6] text-xs font-semibold transition-all active:scale-95 cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
            <span>{ui("Enquiries (")}{enquiriesCount})</span>
          </button>
        </div>
      </div>

      {/* CANDIDATE FOOTPRINT: 5-Card Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#717785] dark:text-[#94A3B8]">
            {ui("CANDIDATE FOOTPRINT")}
          </span>
          {loading && (
            <span className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] animate-pulse">
              {ui("Syncing live telemetry...")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {footprintCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigate("all-candidates")}
                className={`text-left rounded-xl bg-[#F8FAFC] dark:bg-[#072439] border border-[#E2E8F0] dark:border-[#0e3554] ${card.accentBorder} p-3.5 transition-all hover:shadow-xs cursor-pointer group`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#717785] dark:text-[#94A3B8]">
                    {ui(card.label)}
                  </span>
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${card.iconBg}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className={`mt-2 text-2xl font-bold tracking-tight ${card.valueColor}`}>
                  {card.value}
                </div>
                <div className={`mt-0.5 text-[11px] font-medium ${card.subColor}`}>
                  {ui(card.sublabel)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom 3-Column Summary Panels: DISTRIBUTORS, SUBSCRIPTIONS, ENQUIRIES PIPELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: DISTRIBUTORS */}
        <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#072439] border border-[#E2E8F0] dark:border-[#0e3554] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#010627] dark:text-[#F5F6F6]">
                {ui("DISTRIBUTORS")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("all-distributors")}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2087FE] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              <span>{ui("View All")}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("all-distributors")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-[#2087FE]/40 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Total Channel Partners")}
              </div>
              <div className="text-lg font-bold text-[#010627] dark:text-[#F5F6F6] mt-0.5">
                {summary.distributors.total}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("all-distributors")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-emerald-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Active Network")}
              </div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {summary.distributors.active}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("distributor-requests")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-amber-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Pending Approvals")}
              </div>
              <div className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                {summary.distributors.pendingApprovals}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("all-distributors")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-rose-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Suspended")}
              </div>
              <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                {summary.distributors.suspended}
              </div>
            </button>
          </div>
        </div>

        {/* Column 2: SUBSCRIPTIONS */}
        <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#072439] border border-[#E2E8F0] dark:border-[#0e3554] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#010627] dark:text-[#F5F6F6]">
                {ui("SUBSCRIPTIONS")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2087FE] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              <span>{ui("Manage Plans")}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-[#2087FE]/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Active Subscriptions")}
              </div>
              <div className="text-lg font-bold text-[#2087FE] dark:text-[#38BDF8] mt-0.5">
                {summary.subscriptions.active}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-rose-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Expiring in 7 Days")}
              </div>
              <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                {summary.subscriptions.expiringIn7Days}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-[#2087FE]/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Upgrade Requests")}
              </div>
              <div className="text-lg font-bold text-[#2087FE] dark:text-[#38BDF8] mt-0.5">
                {summary.subscriptions.upgradeRequests}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("subscriptions")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-slate-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Concluded / Expired")}
              </div>
              <div className="text-lg font-bold text-[#010627] dark:text-[#F5F6F6] mt-0.5">
                {summary.subscriptions.expired}
              </div>
            </button>
          </div>
        </div>

        {/* Column 3: ENQUIRIES PIPELINE */}
        <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#072439] border border-[#E2E8F0] dark:border-[#0e3554] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquareMore className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#010627] dark:text-[#F5F6F6]">
                {ui("ENQUIRIES PIPELINE")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2087FE] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              <span>{ui("Resolve")}</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-amber-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Pending Review")}
              </div>
              <div className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                {summary.enquiriesPipeline.pendingReview}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-[#2087FE]/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Under Processing")}
              </div>
              <div className="text-lg font-bold text-[#2087FE] dark:text-[#38BDF8] mt-0.5">
                {summary.enquiriesPipeline.underProcessing}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-emerald-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Approved This Wk")}
              </div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {summary.enquiriesPipeline.approvedThisWeek}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="text-left rounded-lg bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] p-2.5 hover:border-slate-400/50 transition-colors cursor-pointer"
            >
              <div className="text-[10.5px] text-[#717785] dark:text-[#94A3B8] font-medium">
                {ui("Total Logged")}
              </div>
              <div className="text-lg font-bold text-[#010627] dark:text-[#F5F6F6] mt-0.5">
                {summary.enquiriesPipeline.totalLogged}
              </div>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
