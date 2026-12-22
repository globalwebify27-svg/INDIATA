"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Inbox,
  RefreshCw,
  Search,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { CandidateRequestItem, EnquiryRecord } from "../../types/superadmin.types";
import {
  loadQuotaRequests,
  approveQuotaRequestAsSuperAdmin,
  rejectQuotaRequestAsSuperAdmin,
  formatQuotaBreakdown,
  QUOTA_UPDATED_EVENT,
  type QuotaRequestRecord,
} from "@/lib/quota-requests";

type LiveQuotaRequest = Omit<QuotaRequestRecord, "planOrChannelLabel"> & {
  channelLabel: string;
  planName: string | null;
};

export function CandidateRequestsView({
  initialTab = "leads",
}: {
  initialTab?: "leads" | "enquiries";
} = {}) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"leads" | "enquiries">(initialTab);
  const [leads, setLeads] = useState<CandidateRequestItem[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [quotaRequests, setQuotaRequests] = useState<QuotaRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [rejectModalReq, setRejectModalReq] = useState<QuotaRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [quotaDecisionPending, setQuotaDecisionPending] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    if (IS_DEV_PREVIEW) setQuotaRequests(loadQuotaRequests());
    try {
      const [leadsRes, enqRes, quotaRes] = await Promise.allSettled([
        superAdminApi.getCandidateRequests(),
        superAdminApi.getEnquiries(),
        IS_DEV_PREVIEW ? Promise.resolve(null) : superAdminApi.getCampaignTelemetry(),
      ]);
      if (leadsRes.status === "fulfilled" && leadsRes.value.success) setLeads(leadsRes.value.data);
      if (enqRes.status === "fulfilled" && enqRes.value.success) setEnquiries(enqRes.value.data);
      if (!IS_DEV_PREVIEW) {
        if (quotaRes.status === "fulfilled" && quotaRes.value?.success && Array.isArray(quotaRes.value.data?.quotaRequests)) {
          const liveRequests: LiveQuotaRequest[] = quotaRes.value.data.quotaRequests;
          setQuotaRequests(liveRequests.map((request) => ({
            ...request,
            planOrChannelLabel: request.planName || request.channelLabel,
          })));
        } else {
          setQuotaRequests([]);
          toast("Failed to load channel quota requests.", "error");
        }
      }
      if (leadsRes.status === "rejected" || !leadsRes.value.success || enqRes.status === "rejected" || !enqRes.value.success) {
        toast("Some candidate requests could not be loaded.", "error");
      }
    } catch {
      toast("Failed to load candidate requests.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
    if (!IS_DEV_PREVIEW) return;
    const sync = () => setQuotaRequests(loadQuotaRequests());
    window.addEventListener(QUOTA_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(QUOTA_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [loadData]);

  const reviewQuotaRequest = async (request: QuotaRequestRecord, decision: "approve" | "reject") => {
    setQuotaDecisionPending(true);
    try {
      const reason = rejectReason.trim() || "Rejected by Super Admin";
      if (IS_DEV_PREVIEW) {
        const updated = decision === "approve"
          ? approveQuotaRequestAsSuperAdmin(request.id)
          : rejectQuotaRequestAsSuperAdmin(request.id, reason);
        if (!updated) return;
        setQuotaRequests(loadQuotaRequests());
      } else {
        const response = decision === "approve"
          ? await superAdminApi.approveCampaignQuotaRequest(request.id)
          : await superAdminApi.rejectCampaignQuotaRequest(request.id, reason);
        if (!response.success) throw new Error("Quota decision could not be confirmed.");
        await loadData();
      }
      if (decision === "approve") {
        toast(`Approved ${request.id} & credited ${formatQuotaBreakdown(request)}.`, "success");
      } else {
        toast(`Rejected quota request ${request.id}.`, "info");
        setRejectModalReq(null);
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "Quota review failed.", "error");
    } finally {
      setQuotaDecisionPending(false);
    }
  };

  const handleLeadAction = async (id: string, action: "approve" | "decline") => {
    try {
      const res = await superAdminApi.handleCandidateRequest(id, action);
      if (res.success) {
        toast(`Lead ${action === "approve" ? "Approved" : "Declined"}.`, "success");
        loadData();
      }
    } catch {
      toast("Action failed.", "error");
    }
  };

  const handleEnquiryAction = async (id: string, status: "Approved" | "Completed" | "Rejected") => {
    try {
      const res = await superAdminApi.updateEnquiryStatus(id, status);
      if (res.success) {
        toast(`Enquiry marked as ${status}.`, "success");
        loadData();
      }
    } catch {
      toast("Action failed.", "error");
    }
  };

  const filteredLeads = leads.filter(
    (l) =>
      l.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.constituency.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.party.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredEnquiries = enquiries.filter(
    (e) =>
      e.candidateName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Inbox className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Candidate Registration Leads &amp; Quota Requests
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Review public portal leads and candidate add-on quota requests awaiting administrative clearance.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab("leads")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "leads"
                ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Registration Leads ({leads.filter((l) => l.status === "Pending").length})
          </button>
          <button
            onClick={() => setActiveTab("enquiries")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "enquiries"
                ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Quota Requests ({quotaRequests.filter((q) => q.status === "PENDING_SUPER_ADMIN").length + enquiries.filter((e) => e.status === "Pending" || e.status === "Under Review").length})
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, party, constituency..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
          />
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Table Content */}
      {activeTab === "leads" ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Candidate &amp; Party</th>
                <th className="p-4">Constituency</th>
                <th className="p-4">Contact</th>
                <th className="p-4">Source</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Clearance Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLeads.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                  <td className="p-4">
                    <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                    <div className="text-[11px] text-slate-500 font-medium">{item.party}</div>
                  </td>
                  <td className="p-4">
                    <div className="font-medium text-slate-800 dark:text-slate-200">{item.constituency}</div>
                    <div className="text-[10px] text-[#2087FE] font-bold">{item.electionType}</div>
                  </td>
                  <td className="p-4">
                    <div>{item.phone}</div>
                    <div className="text-[11px] text-slate-400">{item.email}</div>
                  </td>
                  <td className="p-4 text-[11px] text-slate-500">{item.source}</td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.status === "Approved"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                          : item.status === "Declined"
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400"
                          : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {item.status === "Pending" ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleLeadAction(item.id, "approve")}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#2087FE] hover:bg-blue-600 text-white transition shadow-xs"
                        >
                          Approve &amp; Onboard
                        </button>
                        <button
                          onClick={() => handleLeadAction(item.id, "decline")}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
                        >
                          Decline
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Processed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Candidate Quota Approval Queue (Synced with Candidate Billing) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Candidate Channel Quota Approval Queue ({quotaRequests.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Approving atomically credits the Candidate&apos;s WhatsApp, SMS, or AI Voice balance.
                </p>
              </div>
            </div>
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Req ID &amp; Time</th>
                  <th className="p-4">Candidate &amp; Constituency</th>
                  <th className="p-4">Plan / Channel</th>
                  <th className="p-4">Requested Quota</th>
                  <th className="p-4">Est. Amount</th>
                  <th className="p-4">Remarks</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {quotaRequests
                  .filter(
                    (q) =>
                      !searchTerm.trim() ||
                      q.candidateName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      q.constituencyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      q.planOrChannelLabel.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-mono font-bold text-[#2087FE]">{req.id}</div>
                        <div className="text-[10px] font-mono text-slate-400">{req.submittedAt}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-white">{req.candidateName}</div>
                        <div className="text-[10px] text-slate-500">{req.constituencyName}</div>
                      </td>
                      <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                        {req.planOrChannelLabel}
                      </td>
                      <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                        {formatQuotaBreakdown(req)}
                      </td>
                      <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">
                        ₹{req.estimatedAmountInr.toLocaleString("en-IN")}
                      </td>
                      <td className="p-4 text-[11px] text-slate-500 max-w-xs truncate">
                        {req.remarks || "—"}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            req.status === "APPROVED_CREDITED"
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                              : req.status === "REJECTED"
                              ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400"
                              : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {req.status === "APPROVED_CREDITED"
                            ? "APPROVED & CREDITED"
                            : req.status === "REJECTED"
                            ? "REJECTED"
                            : "PENDING APPROVAL"}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        {req.status === "PENDING_SUPER_ADMIN" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={quotaDecisionPending}
                              onClick={() => reviewQuotaRequest(req, "approve")}
                              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-xs cursor-pointer"
                            >
                              Approve Quota
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReason("");
                                setRejectModalReq(req);
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer"
                            >
                              Reject Request
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {req.approvedBy || "Processed"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Candidate</th>
                  <th className="p-4">Request Type &amp; Category</th>
                  <th className="p-4">Requested Quota</th>
                  <th className="p-4">Remarks</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEnquiries.map((enq) => (
                  <tr key={enq.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="p-4">
                      <div className="font-bold text-slate-900 dark:text-white">{enq.candidateName}</div>
                      <div className="text-[10px] font-mono text-slate-400">{enq.candidateId}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{enq.type}</div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#2087FE] font-bold">
                        {enq.category}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-slate-900 dark:text-white">{enq.requestedQuantity}</td>
                    <td className="p-4 text-[11px] text-slate-500 max-w-xs truncate">{enq.remarks}</td>
                    <td className="p-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          enq.status === "Approved" || enq.status === "Completed"
                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                            : enq.status === "Rejected"
                            ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400"
                            : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {enq.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {enq.status !== "Completed" && enq.status !== "Approved" ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleEnquiryAction(enq.id, "Approved")}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition shadow-xs"
                          >
                            Approve Quota
                          </button>
                          <button
                            onClick={() => handleEnquiryAction(enq.id, "Rejected")}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-bold">✓ Fulfilled</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Reject Quota Request {rejectModalReq.id}
            </h3>
            <p className="text-xs text-slate-500">
              Record a reason for rejecting {rejectModalReq.candidateName}&apos;s request ({rejectModalReq.planOrChannelLabel}). Zero credits will be added.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter rejection reason..."
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={quotaDecisionPending}
                onClick={() => reviewQuotaRequest(rejectModalReq, "reject")}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
