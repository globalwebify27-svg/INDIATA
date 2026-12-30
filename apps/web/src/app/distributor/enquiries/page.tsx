"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Eye,
  X,
  Lock,
} from "lucide-react";
import { DistributorLayout } from "../../../distributor/components/distributor-layout";
import { useDistributorAuth } from "../../../distributor/context/distributor-auth-context";
import { type ScopedCandidate, type ScopedEnquiry } from "../../../distributor/data/mock-distributor-data";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { apiFetch } from "@/lib/api-client";
import { useDistributorLiveData } from "../../../distributor/hooks/use-distributor-live-data";
import {
  loadSubscriptionRequests,
  SUBSCRIPTION_UPDATED_EVENT,
  type SubscriptionRequestRecord,
} from "@/lib/subscription-requests";

const VALID_ENQUIRY_STATUS_FILTERS = [
  "ALL",
  "APPROVED_FULFILLED",
  "PENDING_GROUP",
  "Pending",
  "Under Review",
  "Approved",
  "Completed",
  "Rejected",
] as const;

type ReferredSubscriptionResponse = Omit<SubscriptionRequestRecord, "submittedAt"> & { createdAt: string };

function resolveInitialEnquiryFilter(searchParams: ReturnType<typeof useSearchParams>): string {
  const statusGroup = searchParams.get("statusGroup")?.toUpperCase();
  if (statusGroup === "APPROVED_FULFILLED") return "APPROVED_FULFILLED";
  if (statusGroup === "PENDING") return "PENDING_GROUP";

  const statusParam = searchParams.get("status");
  if (statusParam && VALID_ENQUIRY_STATUS_FILTERS.includes(statusParam as any)) {
    return statusParam;
  }
  return "ALL";
}

function GeneratedEnquiriesContent() {
  const ui = useUiText("distributor");
  const { distributor } = useDistributorAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const referredDistributorId = distributor?.id ?? (IS_DEV_PREVIEW ? "DIS-101" : undefined);

  const [activeTab, setActiveTab] = useState<"ENQUIRIES" | "REFERRED_SUBSCRIPTIONS">("ENQUIRIES");
  const [referredList, setReferredList] = useState<{ distributorId: string; requests: SubscriptionRequestRecord[] } | null>(null);
  const referredRequests = referredList?.distributorId === referredDistributorId ? referredList?.requests ?? [] : [];
  const [referredLoading, setReferredLoading] = useState(false);
  const [referredError, setReferredError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const delayedSearchTerm = useDebouncedValue(searchTerm, 300);
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<string>(() =>
    resolveInitialEnquiryFilter(searchParams)
  );
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("ALL");
  const [fulfilmentStatusFilter, setFulfilmentStatusFilter] = useState("ALL");

  useEffect(() => {
    setEnquiryStatusFilter(resolveInitialEnquiryFilter(searchParams));
    setActiveTab("ENQUIRIES");
  }, [searchParams]);

  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Sync strictly referred candidate subscription requests (read-only)
  useEffect(() => {
    if (!IS_DEV_PREVIEW || !referredDistributorId) return;
    const sync = () => {
      const all = loadSubscriptionRequests();
      setReferredList({ distributorId: referredDistributorId, requests: all.filter((req) => req.distributorId === referredDistributorId) });
    };
    sync();
    window.addEventListener(SUBSCRIPTION_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SUBSCRIPTION_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [referredDistributorId]);

  useEffect(() => {
    if (IS_DEV_PREVIEW || !referredDistributorId) return;
    const controller = new AbortController();
    setReferredLoading(true);
    setReferredError("");

    apiFetch<ReferredSubscriptionResponse[]>("/subscriptions/distributor/referred", {
      signal: controller.signal,
    }).then(({ data, success, message }) => {
      if (controller.signal.aborted) return;
      if (!success || !Array.isArray(data)) {
        throw new Error(message || "Unable to load referred candidate requests.");
      }
      setReferredList({
        distributorId: referredDistributorId,
        requests: data.map(({ createdAt, ...request }) => ({
          ...request,
          submittedAt: new Date(createdAt).toLocaleDateString("en-IN"),
        })),
      });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setReferredList(null);
      setReferredError(error instanceof Error ? error.message : "Unable to load referred candidate requests.");
    }).finally(() => {
      if (!controller.signal.aborted) setReferredLoading(false);
    });

    return () => controller.abort();
  }, [activeTab, referredDistributorId]);

  const { candidates: liveCandidates, enquiries: liveEnquiries, createEnquiry, error: loadError, loading } = useDistributorLiveData(distributor?.id);
  const [newCandidateId, setNewCandidateId] = useState("");
  const [newPackage, setNewPackage] = useState("AI Voice Caller 10,000 Minutes Pack");
  const [newNotes, setNewNotes] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!newCandidateId && liveCandidates[0]?.id) {
      setNewCandidateId(liveCandidates[0].id);
    }
  }, [liveCandidates, newCandidateId]);

  const filteredEnquiries = React.useMemo(() => liveEnquiries.filter((enq) => {
    const matchesSearch =
      enq.enquiryNumber.toLowerCase().includes(delayedSearchTerm.toLowerCase()) ||
      enq.candidateName.toLowerCase().includes(delayedSearchTerm.toLowerCase()) ||
      enq.requestedPackage.toLowerCase().includes(delayedSearchTerm.toLowerCase()) ||
      enq.constituency.toLowerCase().includes(delayedSearchTerm.toLowerCase());

    const matchesEnquiry =
      enquiryStatusFilter === "ALL" ||
      (enquiryStatusFilter === "APPROVED_FULFILLED"
        ? enq.enquiryStatus === "Approved" || enq.enquiryStatus === "Completed"
        : enquiryStatusFilter === "PENDING_GROUP"
        ? enq.enquiryStatus === "Pending" || enq.enquiryStatus === "Under Review"
        : enq.enquiryStatus === enquiryStatusFilter);
    const matchesPayment =
      paymentStatusFilter === "ALL" || enq.paymentStatus === paymentStatusFilter;
    const matchesFulfilment =
      fulfilmentStatusFilter === "ALL" || enq.fulfilmentStatus === fulfilmentStatusFilter;

    return matchesSearch && matchesEnquiry && matchesPayment && matchesFulfilment;
  }), [liveEnquiries, delayedSearchTerm, enquiryStatusFilter, paymentStatusFilter, fulfilmentStatusFilter]);

  const hasActiveFilters =
    delayedSearchTerm.trim() !== "" ||
    enquiryStatusFilter !== "ALL" ||
    paymentStatusFilter !== "ALL" ||
    fulfilmentStatusFilter !== "ALL";

  const handleClearFilters = () => {
    setSearchTerm("");
    setEnquiryStatusFilter("ALL");
    setPaymentStatusFilter("ALL");
    setFulfilmentStatusFilter("ALL");
    if (searchParams.toString()) {
      router.replace("/distributor/enquiries");
    }
  };

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    const cand = liveCandidates.find((c) => c.id === newCandidateId);
    if (!cand || !/^\+?[1-9]\d{9,14}$/.test(cand.mobile)) {
      setCreateError("Select a candidate with a valid mobile number.");
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const created = await createEnquiry({
        candidateName: cand.name,
        mobile: cand.mobile,
        constituency: cand.constituency,
        requestedPackage: newPackage,
        amount: 45000,
        notes: newNotes || "Requested via Distributor Portal",
      });
      setIsCreateModalOpen(false);
      setNewNotes("");
      if (created) {
        setSelectedEnquiry({
          id: created.id,
          enquiryNumber: created.enquiryNumber,
          candidateName: created.candidateName,
          constituency: created.constituency,
          requestedPackage: newPackage,
          amount: "₹ 45,000",
          createdAt: new Date().toISOString().slice(0, 10),
          enquiryStatus: "Pending",
          paymentStatus: "Payment Pending",
          fulfilmentStatus: "Awaiting Payment",
          notes: newNotes || "Requested via Distributor Portal",
        });
      }
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Unable to save the enquiry.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <DistributorLayout
      title={ui("Generated Enquiries & Service Tracking")}
      subtitle={ui("Track add-on campaigns and subscription requests with 3 independent status lifecycles")}
    >
      <div className="space-y-6">
        {(loading || loadError) && <p role="status" className="text-sm">{loading ? ui("Loading enquiries?") : loadError}</p>}
        {/* Top Mode Tabs: Service Enquiries vs. Read-Only Referred Candidate Subscription Requests */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#151E2D] rounded-2xl p-3 border border-slate-200 dark:border-[#29364A]">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#0B101A] p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("ENQUIRIES")}
              className={`px-3.5 py-2 rounded-lg font-bold transition cursor-pointer ${
                activeTab === "ENQUIRIES"
                  ? "bg-white dark:bg-[#151E2D] text-[#1D61E0] dark:text-[#38BDF8] shadow-xs"
                  : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900"
              }`}
            >
              {ui("Service & Add-on Enquiries (")}{filteredEnquiries.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("REFERRED_SUBSCRIPTIONS")}
              className={`px-3.5 py-2 rounded-lg font-bold transition cursor-pointer ${
                activeTab === "REFERRED_SUBSCRIPTIONS"
                  ? "bg-white dark:bg-[#151E2D] text-[#1D61E0] dark:text-[#38BDF8] shadow-xs"
                  : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900"
              }`}
            >
              {ui("Referred Candidate Requests (")}{referredRequests.length})
            </button>
          </div>
          {activeTab === "REFERRED_SUBSCRIPTIONS" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              <Lock className="w-3 h-3" />
              {ui("Read-Only • Super Admin Controlled")}
            </span>
          )}
        </div>

        {activeTab === "REFERRED_SUBSCRIPTIONS" ? (
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-premium-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-[#29364A] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Referred Candidate Subscription Requests (Read-Only)")}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {ui("Live status tracking for candidates onboarded via your referral (")}{distributor?.distributorCode || ui("DIS-101")}{ui("). Only Super Admin can approve or decline subscriptions.")}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-[#94A3B8]">
                <thead className="bg-slate-50 dark:bg-[#111A28] font-bold text-slate-700 dark:text-[#94A3B8] border-b border-slate-200 dark:border-[#29364A]">
                  <tr>
                    <th className="px-5 py-3.5">{ui("Reference ID")}</th>
                    <th className="px-4 py-3.5">{ui("Candidate")}</th>
                    <th className="px-4 py-3.5">{ui("State & Constituency")}</th>
                    <th className="px-4 py-3.5">{ui("Selected Plan")}</th>
                    <th className="px-4 py-3.5">{ui("Submitted On")}</th>
                    <th className="px-5 py-3.5 text-right">{ui("Live Approval Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.12]">
                  {referredRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/60 dark:hover:bg-[#202D40] transition">
                      <td className="px-5 py-3.5 font-mono font-bold text-blue-600 dark:text-[#38BDF8]">
                        {req.referenceId}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                          {req.candidateName}
                        </div>
                        <div className="text-[11px] text-slate-500">{req.partyName}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                          {req.constituency}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {req.state} {ui("•")} {req.electionType}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900 dark:text-[#F8FAFC]">
                          {req.planName}
                        </div>
                        <div className="text-[10px] text-slate-500">{req.durationLabel}</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px]">{req.submittedAt}</td>
                      <td className="px-5 py-3.5 text-right">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            req.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : req.status === "DECLINED"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {req.status === "ACTIVE"
                            ? ui("Approved")
                            : req.status === "DECLINED"
                            ? ui("Declined")
                            : ui("Pending")}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(referredRequests.length === 0 || referredError) && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400" role="status">
                        {referredError || (referredLoading
                          ? "Loading referred candidate requests…"
                          : "No referred candidate subscription requests recorded yet.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
        <>
        {/* Controls Bar */}
        <div className="bg-white dark:bg-[#151E2D] rounded-2xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={ui("Search by Enquiry No, Candidate, or Service...")}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20"
            />
          </div>

          {/* 3 Status Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={enquiryStatusFilter}
              onChange={(e) => setEnquiryStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC]"
            >
              <option value="ALL">{ui("All Enquiry Statuses")}</option>
              <option value="APPROVED_FULFILLED">{ui("Approved & Fulfilled (Approved / Completed)")}</option>
              <option value="PENDING_GROUP">{ui("Pending & Under Review")}</option>
              <option value="Pending">{ui("Pending")}</option>
              <option value="Under Review">{ui("Under Review")}</option>
              <option value="Approved">{ui("Approved")}</option>
              <option value="Completed">{ui("Completed")}</option>
              <option value="Rejected">{ui("Rejected")}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-3 py-2 text-xs font-bold text-blue-600 dark:text-[#38BDF8] hover:underline cursor-pointer"
              >
                {ui("Reset")}
              </button>
            )}

            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC]"
            >
              <option value="ALL">{ui("All Payment Statuses")}</option>
              <option value="Payment Pending">{ui("Payment Pending")}</option>
              <option value="Payment Received">{ui("Payment Received")}</option>
              <option value="Payment Verified">{ui("Payment Verified")}</option>
              <option value="Payment Failed">{ui("Payment Failed")}</option>
            </select>

            <select
              value={fulfilmentStatusFilter}
              onChange={(e) => setFulfilmentStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC]"
            >
              <option value="ALL">{ui("All Fulfilment Statuses")}</option>
              <option value="Awaiting Payment">{ui("Awaiting Payment")}</option>
              <option value="Awaiting Verification">{ui("Awaiting Verification")}</option>
              <option value="Awaiting Fulfilment">{ui("Awaiting Fulfilment")}</option>
              <option value="In Progress">{ui("In Progress")}</option>
              <option value="Fulfilled">{ui("Fulfilled")}</option>
            </select>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white shadow-premium-xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{ui("Raise Enquiry")}</span>
            </button>
          </div>
        </div>

        {/* 3 Status Architecture Explanation Pill */}
        <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 dark:bg-[#1D61E0] text-white flex items-center justify-center font-bold shrink-0">
              3S
            </div>
            <div>
              <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                {ui("Independent 3-Status Lifecycle Engine")}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                {ui("1. Enquiry Status (Commercial) • 2. Payment Status (Finance Verification) • 3. Fulfilment Status (Tech Rollout)")}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/40 px-2.5 py-1 rounded-full">
            {ui("Payment Verification: Super Admin Controlled")}
          </span>
        </div>

        {/* Enquiries Table */}
        <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-premium-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600 dark:text-[#94A3B8] candidate-table dark-theme-table">
              <thead className="bg-slate-50 dark:bg-[#111A28] font-bold text-slate-700 dark:text-[#94A3B8] border-b border-slate-200 dark:border-[#29364A]">
                <tr>
                  <th className="px-5 py-3.5">{ui("Enquiry Number")}</th>
                  <th className="px-4 py-3.5">{ui("Candidate Name")}</th>
                  <th className="px-4 py-3.5">{ui("Service / Add-on")}</th>
                  <th className="px-4 py-3.5">{ui("Enquiry Status")}</th>
                  <th className="px-4 py-3.5">{ui("Payment Status")}</th>
                  <th className="px-4 py-3.5">{ui("Fulfilment Status")}</th>
                  <th className="px-5 py-3.5 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.18]">
                {filteredEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                      {ui("No enquiries match the selected filters.")}{" "}
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="font-bold text-blue-600 dark:text-[#38BDF8] hover:underline ml-1 cursor-pointer"
                        >
                          {ui("Reset Filters")}
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredEnquiries.map((enq: ScopedEnquiry) => (
                  <tr
                    key={enq.id}
                    className="border-b border-slate-100 dark:border-white/[0.18] hover:bg-slate-50/60 dark:hover:bg-[#202D40] transition"
                  >
                    <td className="px-5 py-3.5 font-mono">
                      <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {enq.enquiryNumber}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-[#94A3B8]">
                        {enq.createdAt}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-800 dark:text-[#F8FAFC]">
                        {enq.candidateName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        {enq.constituency}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                        {enq.requestedPackage}
                      </div>
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {ui("Est:")} {enq.amount}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                          enq.enquiryStatus === "Approved" || enq.enquiryStatus === "Completed"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : enq.enquiryStatus === "Rejected"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                        }`}
                      >
                        {enq.enquiryStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                          enq.paymentStatus === "Payment Verified" || enq.paymentStatus === "Payment Received"
                            ? "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300"
                            : enq.paymentStatus === "Payment Failed"
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            : "bg-slate-100 text-slate-800 dark:bg-[#1B2638] dark:text-[#94A3B8]"
                        }`}
                      >
                        {enq.paymentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                          enq.fulfilmentStatus === "Fulfilled"
                            ? "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                            : enq.fulfilmentStatus === "In Progress"
                            ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300"
                            : "bg-slate-100 text-slate-800 dark:bg-[#1B2638] dark:text-[#94A3B8]"
                        }`}
                      >
                        {enq.fulfilmentStatus}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => setSelectedEnquiry(enq)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-blue-600 dark:text-[#38BDF8] bg-blue-50 dark:bg-[#1B2638] hover:bg-blue-100 dark:hover:bg-[#243247] transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{ui("Inspect")}</span>
                      </button>
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Enquiry Inspect Drawer / Modal */}
        {selectedEnquiry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-2xl max-w-lg w-full space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#29364A]">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Enquiry Details:")} {selectedEnquiry.enquiryNumber}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    {ui("Logged on")} {selectedEnquiry.createdAt}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedEnquiry(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#243247] text-slate-500 dark:text-[#94A3B8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/60 dark:border-[#29364A] space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Candidate:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {selectedEnquiry.candidateName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Constituency:")}</span>
                    <span className="font-medium text-slate-800 dark:text-[#F8FAFC]">
                      {selectedEnquiry.constituency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Requested Package:")}</span>
                    <span className="font-bold text-blue-600 dark:text-[#38BDF8]">
                      {selectedEnquiry.requestedPackage}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Amount:")}</span>
                    <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">{selectedEnquiry.amount}</span>
                  </div>
                </div>

                {/* 3 Status Details */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A]">
                    <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-bold mb-1">{ui("Enquiry")}</div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      {selectedEnquiry.enquiryStatus}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A]">
                    <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-bold mb-1">{ui("Payment")}</div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                      {selectedEnquiry.paymentStatus}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A]">
                    <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] font-bold mb-1">{ui("Fulfilment")}</div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                      {selectedEnquiry.fulfilmentStatus}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-[#29364A] text-[11px] text-slate-600 dark:text-[#94A3B8]">
                  <span className="font-bold text-slate-700 dark:text-[#F8FAFC]">{ui("Administrative Note:")}</span> {selectedEnquiry.notes || ui("No additional notes recorded.")}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setSelectedEnquiry(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-[#3E4F68] bg-slate-100 dark:bg-[#243247] hover:bg-slate-200 dark:hover:bg-[#1B2638] text-slate-700 dark:text-[#F8FAFC] transition cursor-pointer"
                >
                  {ui("Close")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Raise Enquiry Modal */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-2xl max-w-md w-full space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#29364A]">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Raise Candidate Service Enquiry")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                    {ui("Request an add-on service or package upgrade for your candidate")}
                  </p>
                </div>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#243247] text-slate-500 dark:text-[#94A3B8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateEnquiry} className="space-y-3.5 text-xs">
                {createError && <p role="alert" className="text-red-600">{createError}</p>}
                <div>
                  <label className="block font-bold text-slate-700 dark:text-white mb-1">
                    {ui("Select Assigned Candidate *")}
                  </label>
                  <select
                    value={newCandidateId}
                    onChange={(e) => setNewCandidateId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                  >
                    {liveCandidates.map((c: ScopedCandidate) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.constituency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-white mb-1">
                    {ui("Requested Add-on / Service *")}
                  </label>
                  <select
                    value={newPackage}
                    onChange={(e) => setNewPackage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                  >
                    <option value="AI Voice Caller 10,000 Minutes Pack">
                      {ui("AI Voice Caller 10,000 Minutes Pack (₹ 45,000)")}
                    </option>
                    <option value="Official WhatsApp Verified Blue-Tick Bot">
                      {ui("Official WhatsApp Verified Blue-Tick Bot (₹ 25,000)")}
                    </option>
                    <option value="Voter Family Tree AI Clustering Module">
                      {ui("Voter Family Tree AI Clustering Module (₹ 35,000)")}
                    </option>
                    <option value="Booth Slip PDF High-Speed Cloud Server">
                      {ui("Booth Slip PDF High-Speed Cloud Server (₹ 20,000)")}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-white mb-1">
                    {ui("Candidate Campaign Notes")}
                  </label>
                  <textarea
                    rows={3}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder={ui("Enter special timing requirements or campaign urgency...")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] dark:placeholder-slate-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl font-bold border border-slate-200 dark:border-[#3E4F68] bg-slate-100 dark:bg-[#243247] hover:bg-slate-200 dark:hover:bg-[#1B2638] text-slate-700 dark:text-[#F8FAFC] transition cursor-pointer"
                  >
                    {ui("Cancel")}
                  </button>
                  <button
                    type="submit"
                  disabled={creating}
                    className="px-5 py-2 rounded-xl font-bold bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white shadow-premium-xs transition cursor-pointer"
                  >
                    {ui("Generate Enquiry")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        </>
        )}
      </div>
    </DistributorLayout>
  );
}

export default function GeneratedEnquiriesPage() {
  const ui = useUiText("distributor");
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">{ui("Loading enquiries...")}</div>}>
      <GeneratedEnquiriesContent />
    </Suspense>
  );
}
