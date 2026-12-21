"use client";

import React, { useState, useEffect } from "react";
import {
  Briefcase,
  RefreshCw,
  Search,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { DistributorRecord, DistributorRequestItem } from "../../types/superadmin.types";
import { DistributorStatus, DISTRIBUTOR_KYC_FLAGGABLE_FIELDS } from "@rajtantra/common-types";
import { SettlementBatch } from "@/app/api/superadmin/store";

interface LiveDistributorApplication {
  id: string;
  applicationId: string;
  fullName: string;
  email: string;
  phone: string;
  state?: string | null;
  district?: string | null;
  cityTaluka?: string | null;
  pinCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  aadhaarMasked?: string | null;
  panNumber?: string | null;
  hasAadhaarFront?: boolean;
  hasAadhaarBack?: boolean;
  hasPanCard?: boolean;
  hasCancelledCheque?: boolean;
  status: string;
  flaggedFields: string[];
  adminRemarks?: string | null;
  submittedAt: string;
}

export function DistributorDirectory() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"network" | "requests" | "settlements">("network");
  const [distributors, setDistributors] = useState<DistributorRecord[]>([]);
  const [requests, setRequests] = useState<DistributorRequestItem[]>([]);
  const [liveApplications, setLiveApplications] = useState<LiveDistributorApplication[]>([]);
  const [reviewingApp, setReviewingApp] = useState<LiveDistributorApplication | null>(null);
  const [flaggedSelection, setFlaggedSelection] = useState<string[]>([]);
  const [reviewRemarks, setReviewRemarks] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    mimeType: string;
    objectUrl: string;
    dataUrl: string;
  } | null>(null);
  const [settlements, setSettlements] = useState<SettlementBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [distRes, reqRes, appRes, settleRes] = await Promise.allSettled([
        superAdminApi.getDistributors(),
        IS_DEV_PREVIEW ? superAdminApi.getDistributorRequests() : Promise.resolve({ success: true, data: [] }),
        !IS_DEV_PREVIEW ? superAdminApi.getDistributorApplications() : Promise.resolve({ success: true, data: [] }),
        superAdminApi.getSettlements(),
      ]);
      if (distRes.status === "fulfilled" && distRes.value.success) setDistributors(distRes.value.data);
      if (reqRes.status === "fulfilled" && reqRes.value.success) setRequests(reqRes.value.data);
      if (appRes.status === "fulfilled" && appRes.value.success) setLiveApplications(appRes.value.data || []);
      if (settleRes.status === "fulfilled" && settleRes.value.success) setSettlements(settleRes.value.data);
      if ([distRes, reqRes, appRes, settleRes].some((result) => result.status === "rejected")) {
        toast("Some distributor records could not be loaded.", "error");
      }
    } catch {
      toast("Failed to load distributor data.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleStatus = async (id: string) => {
    try {
      const res = await superAdminApi.toggleDistributorStatus(id);
      if (res.success) {
        toast(`Franchise partner status updated to ${res.data.status}.`, "success");
        loadData();
      }
    } catch {
      toast("Status update failed.", "error");
    }
  };

  const handleRequestAction = async (id: string, action: "approve" | "decline") => {
    try {
      const res = await superAdminApi.handleDistributorRequest(id, action);
      if (res.success) {
        toast(`Partner application ${action === "approve" ? "Approved & Onboarded" : "Declined"}.`, "success");
        loadData();
      }
    } catch {
      toast("Action failed.", "error");
    }
  };

  const handleVerifySettlement = async (id: string) => {
    try {
      const res = await superAdminApi.verifySettlement(id);
      if (res.success) {
        toast("Settlement batch verified for disbursement.", "success");
        loadData();
      }
    } catch {
      toast("Verification failed.", "error");
    }
  };

  const handleLiveReview = async (
    appId: string,
    action: "APPROVE" | "UNDER_REVIEW" | "MORE_INFO_REQUIRED" | "REJECT",
    flaggedFields?: string[],
    remarks?: string,
  ) => {
    setReviewBusy(true);
    try {
      const res = await superAdminApi.reviewDistributorApplication(appId, {
        action,
        flaggedFields,
        adminRemarks: remarks,
        reason: remarks,
      });
      if (res.success) {
        toast(`Distributor application updated to ${action}.`, "success");
        setReviewingApp(null);
        setFlaggedSelection([]);
        setReviewRemarks("");
        loadData();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Review update failed.", "error");
    } finally {
      setReviewBusy(false);
    }
  };

  const closePreviewDoc = () => {
    if (previewDoc?.objectUrl) {
      URL.revokeObjectURL(previewDoc.objectUrl);
    }
    setPreviewDoc(null);
  };

  const handleOpenKycDoc = async (
    id: string,
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) => {
    const labelMap: Record<typeof docType, string> = {
      aadhaarFront: "Aadhaar Front",
      aadhaarBack: "Aadhaar Back",
      panCard: "PAN Card",
      cancelledCheque: "Cancelled Cheque",
    };
    try {
      const res = await superAdminApi.getDistributorKycFile(id, docType);
      if (!res.success || !res.data?.dataUrl) {
        throw new Error(res.message || "Unable to load KYC document");
      }
      const { fileName, mimeType, dataUrl } = res.data;
      const base64Part = dataUrl.split(",")[1] || "";
      const binary = atob(base64Part);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      setPreviewDoc({
        title: labelMap[docType],
        fileName,
        mimeType,
        objectUrl,
        dataUrl,
      });
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Could not open KYC document.",
        "error",
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Distributor Franchise Partners &amp; Commercial Settlements
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Regional franchise network governance, incoming partner applications, and commission settlement verification.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab("network")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "network"
                ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Active Network ({distributors.length})
          </button>
          <button
            onClick={() => setActiveTab("requests")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "requests"
                ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Applications ({IS_DEV_PREVIEW
              ? requests.filter((r) => r.status === "Pending").length
              : liveApplications.filter((a) => ["PENDING_VERIFICATION", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].includes(a.status)).length})
          </button>
          <button
            onClick={() => setActiveTab("settlements")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "settlements"
                ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            Settlements ({settlements.length})
          </button>
        </div>
      </div>

      {/* Filter and Refresh Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search franchise by name, city, contact..."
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

      {activeTab === "requests" && !IS_DEV_PREVIEW && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Applicant &amp; ID</th>
                  <th className="p-4">Contact &amp; Location</th>
                  <th className="p-4">eKYC &amp; Docs</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Super Admin Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {liveApplications.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400">
                      No self-registered distributor applications in review queue.
                    </td>
                  </tr>
                ) : (
                  liveApplications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-white">{app.fullName}</div>
                        <div className="font-mono text-[11px] text-[#2087FE]">{app.applicationId}</div>
                        <div className="text-[10px] text-slate-400">{app.submittedAt.slice(0, 10)}</div>
                      </td>
                      <td className="p-4">
                        <div>{app.phone} • {app.email}</div>
                        <div className="text-[11px] text-slate-500">
                          {[app.cityTaluka, app.district, app.state, app.pinCode].filter(Boolean).join(", ")}
                        </div>
                        {app.latitude !== null && app.longitude !== null && (
                          <div className="font-mono text-[10px] text-slate-400">
                            GPS: {app.latitude}, {app.longitude}
                          </div>
                        )}
                      </td>
                      <td className="p-4 space-y-1">
                        <div className="font-mono text-[11px]">
                          Aadhaar: {app.aadhaarMasked || "—"} • PAN: {app.panNumber || "—"}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {app.hasAadhaarFront && (
                            <button type="button" onClick={() => handleOpenKycDoc(app.id, "aadhaarFront")} className="underline text-[#2087FE] text-[10px]">
                              Aadhaar Front
                            </button>
                          )}
                          {app.hasAadhaarBack && (
                            <button type="button" onClick={() => handleOpenKycDoc(app.id, "aadhaarBack")} className="underline text-[#2087FE] text-[10px]">
                              Aadhaar Back
                            </button>
                          )}
                          {app.hasPanCard && (
                            <button type="button" onClick={() => handleOpenKycDoc(app.id, "panCard")} className="underline text-[#2087FE] text-[10px]">
                              PAN Card
                            </button>
                          )}
                          {app.hasCancelledCheque && (
                            <button type="button" onClick={() => handleOpenKycDoc(app.id, "cancelledCheque")} className="underline text-[#2087FE] text-[10px]">
                              Cheque
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                          {app.status}
                        </span>
                        {app.adminRemarks && (
                          <div className="text-[10px] text-slate-500 mt-1 max-w-[180px] truncate">{app.adminRemarks}</div>
                        )}
                      </td>
                      <td className="p-4 text-right space-x-1.5">
                        <button
                          type="button"
                          disabled={reviewBusy}
                          onClick={() => handleLiveReview(app.id, "APPROVE")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingApp(app);
                            setFlaggedSelection(app.flaggedFields || []);
                            setReviewRemarks(app.adminRemarks || "");
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200"
                        >
                          Flag / Remarks
                        </button>
                        <button
                          type="button"
                          disabled={reviewBusy}
                          onClick={() => handleLiveReview(app.id, "REJECT", [], "Failed eKYC verification")}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-100 text-rose-700 hover:bg-rose-200"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {reviewingApp && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                  Request More Info for {reviewingApp.fullName} ({reviewingApp.applicationId})
                </h4>
                <button type="button" onClick={() => setReviewingApp(null)} className="text-xs text-slate-500">
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {DISTRIBUTOR_KYC_FLAGGABLE_FIELDS.map((field) => (
                  <label key={field.key} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={flaggedSelection.includes(field.key)}
                      onChange={(e) =>
                        setFlaggedSelection((prev) =>
                          e.target.checked ? [...prev, field.key] : prev.filter((k) => k !== field.key),
                        )
                      }
                    />
                    <span>{field.label}</span>
                  </label>
                ))}
              </div>
              <textarea
                rows={2}
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                placeholder="Super Admin remarks visible on the re-upload screen..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={reviewBusy || flaggedSelection.length === 0}
                  onClick={() => handleLiveReview(reviewingApp.id, "MORE_INFO_REQUIRED", flaggedSelection, reviewRemarks)}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  Send MORE_INFO_REQUIRED Notice
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Network Tab */}
      {activeTab === "network" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Franchise Agency</th>
                <th className="p-4">Contact Person</th>
                <th className="p-4">Territory / City</th>
                <th className="p-4">Candidates Onboarded</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">License Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {distributors
                .filter((d) => d.name.toLowerCase().includes(searchTerm.toLowerCase()) || d.city.toLowerCase().includes(searchTerm.toLowerCase()))
                .map((dist) => (
                  <tr key={dist.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="p-4">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        {dist.name}
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-[#2087FE] font-bold">
                          {dist.id}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">Reg: {dist.registeredDate}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{dist.contactPerson}</div>
                      <div className="text-[11px] text-slate-400">{dist.phone}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{dist.city}</div>
                      <div className="text-[11px] text-slate-400">{dist.state}</div>
                    </td>
                    <td className="p-4">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">{dist.candidateCount}</span>
                      <span className="text-slate-400 ml-1 text-[11px]">War Rooms</span>
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          dist.status === DistributorStatus.ACTIVE
                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                            : dist.status === DistributorStatus.PENDING
                            ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                            : dist.status === DistributorStatus.BLOCKED
                            ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-800"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {dist.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <button
                        onClick={() => handleToggleStatus(dist.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                          dist.status === "ACTIVE"
                            ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                            : "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {dist.status === "ACTIVE" ? "Suspend License" : "Restore Active"}
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Applications Tab */}
      {activeTab === "requests" && IS_DEV_PREVIEW && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-4">Agency Name</th>
                <th className="p-4">Contact</th>
                <th className="p-4">Proposed Territory</th>
                <th className="p-4">Submitted At</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Clearance Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {requests.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                  <td className="p-4 font-bold text-slate-900 dark:text-white">{req.agencyName}</td>
                  <td className="p-4">
                    <div>{req.contactPerson}</div>
                    <div className="text-[11px] text-slate-400">{req.phone} • {req.email}</div>
                  </td>
                  <td className="p-4 font-medium text-slate-800 dark:text-slate-200">{req.proposedTerritory}</td>
                  <td className="p-4 text-[11px] text-slate-500">{req.submittedAt}</td>
                  <td className="p-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        req.status === "Approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : req.status === "Declined"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {req.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {req.status === "Pending" ? (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleRequestAction(req.id, "approve")}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#2087FE] hover:bg-blue-600 text-white transition shadow-xs"
                        >
                          Approve Partner
                        </button>
                        <button
                          onClick={() => handleRequestAction(req.id, "decline")}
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
      )}

      {/* Settlements Tab */}
      {activeTab === "settlements" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Pending Franchise Payouts</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">₹4,80,000</div>
              <p className="text-[11px] text-emerald-600 font-semibold mt-1">3 batches ready for verification</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Verified This Cycle</span>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                ₹{settlements.filter((s) => s.status === "Verified").length > 0 ? "2,40,000" : "0"}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Bank direct remittance route</p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <span className="text-xs text-slate-500 font-medium">Commission Margin Rules</span>
              <div className="text-base font-bold text-slate-900 dark:text-white mt-1">15% Standard / 18% Platinum</div>
              <p className="text-[11px] text-slate-400 mt-1">Automated revenue share ledger</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Batch ID</th>
                  <th className="p-4">Distributor Partner</th>
                  <th className="p-4">Settlement Period</th>
                  <th className="p-4">Mapped Candidates</th>
                  <th className="p-4">Payout Amount</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Audit &amp; Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {settlements.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="p-4 font-mono font-bold text-slate-900 dark:text-white">{batch.id}</td>
                    <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{batch.distributorName}</td>
                    <td className="p-4 text-slate-500">{batch.batchPeriod}</td>
                    <td className="p-4 font-semibold">{batch.candidatesCount} War Rooms</td>
                    <td className="p-4 font-black text-sm text-[#2087FE]">{batch.amount}</td>
                    <td className="p-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          batch.status === "Verified"
                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {batch.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {batch.status !== "Verified" ? (
                        <button
                          onClick={() => handleVerifySettlement(batch.id)}
                          className="px-3 py-1 rounded-lg text-xs font-bold bg-[#2087FE] hover:bg-blue-600 text-white transition shadow-xs"
                        >
                          Verify Settlement
                        </button>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-bold">✓ Verified &amp; Queued</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-3xl w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {previewDoc.title} — eKYC Verification Preview
                </h4>
                <p className="text-[11px] font-mono text-slate-500">{previewDoc.fileName}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.objectUrl}
                  download={previewDoc.fileName}
                  className="px-3 py-1.5 rounded-lg bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={closePreviewDoc}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="max-h-[75vh] overflow-auto rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center p-2">
              {previewDoc.mimeType === "application/pdf" ? (
                <iframe
                  src={previewDoc.objectUrl}
                  title={previewDoc.title}
                  className="w-full h-[70vh] rounded-lg"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="max-h-[70vh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
