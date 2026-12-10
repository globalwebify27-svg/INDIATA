"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  IndianRupee,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface ExpenseEntry {
  id: string;
  category: string;
  title: string;
  vendorName: string;
  amountInr: number;
  expenseDate: string;
  paymentMode: string;
  invoiceNumber?: string | null;
  mccApproved: boolean;
  boothNumber?: string | null;
  notes?: string | null;
  approvalStatus: "RECORDED" | "VERIFIED_FOR_ECI" | "FLAGGED_MCC";
  loggedByName: string;
  createdAt: string;
}

interface CategoryBreakdownItem {
  category: string;
  totalInr: number;
  count: number;
  sharePct: number;
}

interface ExpenseSummary {
  config: {
    electionTier: string;
    statutoryLimitInr: number;
    alertThresholdPct: number;
    bankAccountLast4?: string | null;
    roSubmissionDesk?: string | null;
    alertTriggeredAt?: string | null;
  };
  totalSpentInr: number;
  verifiedSpentInr: number;
  flaggedMccCount: number;
  remainingInr: number;
  utilizationPct: number;
  thresholdLevel: "NORMAL" | "WARNING_80_PCT" | "EXCEEDED_100_PCT";
  isWarning80Pct: boolean;
  alertMessage: string | null;
  entriesCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

interface DpdpSettings {
  encryptionStandard: string;
  maskPhoneInExports: boolean;
  requireConsentForSurveys: boolean;
  retentionDaysPostPoll: number;
  dpoName: string;
  dpoEmail: string;
  dpoPhone?: string | null;
  privacyNoticeText: string;
  lastSecurityAuditAt?: string | null;
}

interface DpdpRequestLog {
  id: string;
  requestType: string;
  citizenName: string;
  epicId?: string | null;
  phoneMasked?: string | null;
  purposeLabel: string;
  status: "GRANTED" | "PENDING_REVIEW" | "COMPLETED" | "REJECTED";
  resolutionNotes?: string | null;
  recordedByName: string;
  createdAt: string;
}

interface DpdpPosture {
  encryptionStandard: string;
  maskPhoneInExports: boolean;
  requireConsentForSurveys: boolean;
  retentionDaysPostPoll: number;
  openErasureOrReviewCount: number;
  totalConsentCaptured: number;
  auditTrailEventsCount: number;
  complianceScorePct: number;
}

interface ComplianceOverviewResponse {
  organization?: {
    name?: string;
    constituencyName?: string;
    electionType?: string;
  } | null;
  expenseSummary: ExpenseSummary;
  expenses: ExpenseEntry[];
  dpdpSettings: DpdpSettings;
  dpdpRequests: DpdpRequestLog[];
  dpdpPosture: DpdpPosture;
}

const CATEGORY_LABELS: Record<string, string> = {
  RALLY_STAGE: "Rallies, Pandal & Sound",
  BANNERS_POSTERS: "Banners, Hoardings & Cutouts",
  VEHICLES_FUEL: "Vehicles, Convoy & Fuel",
  SOCIAL_MEDIA_ADS: "Digital & Social Media Ads",
  PRINT_PAMPHLETS: "Pamphlets, Slips & Print",
  OFFICE_BOOTH_OPS: "War Room & Booth Operations",
  REFRESHMENTS: "Cadre Refreshments & Water",
  OTHER: "Other Permissible Expenses",
};

const PAYMENT_LABELS: Record<string, string> = {
  ELECTION_BANK_ACCOUNT: "Separate Election Bank A/C",
  UPI: "Verified UPI",
  CHEQUE: "Account Payee Cheque",
  CASH_PETTY: "Petty Cash (≤ ₹10,000 ECI Rule)",
};

const STATUS_BADGE: Record<string, string> = {
  RECORDED: "bg-slate-100 text-slate-700 border-slate-200",
  VERIFIED_FOR_ECI: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FLAGGED_MCC: "bg-rose-50 text-rose-700 border-rose-200",
  GRANTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  COMPLETED: "bg-cyan-50 text-cyan-700 border-cyan-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function ComplianceGuardrailView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const { showToast } = useToast();
  const isCandidate = portalMode === "CANDIDATE";

  const [activeTab, setActiveTab] = useState<"expenses" | "dpdp">("expenses");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<ComplianceOverviewResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Add Expense form state
  const [expCategory, setExpCategory] = useState("RALLY_STAGE");
  const [expTitle, setExpTitle] = useState("");
  const [expVendor, setExpVendor] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [expPaymentMode, setExpPaymentMode] = useState("ELECTION_BANK_ACCOUNT");
  const [expInvoice, setExpInvoice] = useState("");
  const [expBooth, setExpBooth] = useState("");
  const [expMccApproved, setExpMccApproved] = useState(true);
  const [expNotes, setExpNotes] = useState("");

  // Expense Config editor state
  const [showConfigEditor, setShowConfigEditor] = useState(false);
  const [cfgTier, setCfgTier] = useState("ASSEMBLY");
  const [cfgLimit, setCfgLimit] = useState("4000000");
  const [cfgThreshold, setCfgThreshold] = useState("80");
  const [cfgBankLast4, setCfgBankLast4] = useState("");
  const [cfgRoDesk, setCfgRoDesk] = useState("");

  // DPDP settings form state
  const [dpdpMaskPhones, setDpdpMaskPhones] = useState(true);
  const [dpdpConsentRequired, setDpdpConsentRequired] = useState(true);
  const [dpdpRetentionDays, setDpdpRetentionDays] = useState("180");
  const [dpdpDpoName, setDpdpDpoName] = useState("");
  const [dpdpDpoEmail, setDpdpDpoEmail] = useState("");
  const [dpdpDpoPhone, setDpdpDpoPhone] = useState("");
  const [dpdpNotice, setDpdpNotice] = useState("");

  // DPDP Request form state
  const [reqType, setReqType] = useState("CONSENT_CAPTURE");
  const [reqCitizenName, setReqCitizenName] = useState("");
  const [reqEpicId, setReqEpicId] = useState("");
  const [reqPhoneRaw, setReqPhoneRaw] = useState("");
  const [reqPurpose, setReqPurpose] = useState(
    "Door-to-door civic welfare & voter slip outreach",
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ComplianceOverviewResponse>(
        "/compliance/overview",
      );
      if (res.data) {
        setData(res.data);
        const cfg = res.data.expenseSummary.config;
        setCfgTier(cfg.electionTier);
        setCfgLimit(String(cfg.statutoryLimitInr));
        setCfgThreshold(String(cfg.alertThresholdPct));
        setCfgBankLast4(cfg.bankAccountLast4 || "");
        setCfgRoDesk(cfg.roSubmissionDesk || "");

        const dpdp = res.data.dpdpSettings;
        setDpdpMaskPhones(dpdp.maskPhoneInExports);
        setDpdpConsentRequired(dpdp.requireConsentForSurveys);
        setDpdpRetentionDays(String(dpdp.retentionDaysPostPoll));
        setDpdpDpoName(dpdp.dpoName);
        setDpdpDpoEmail(dpdp.dpoEmail);
        setDpdpDpoPhone(dpdp.dpoPhone || "");
        setDpdpNotice(dpdp.privacyNoticeText);
      }
    } catch (err: any) {
      showToast(
        "error",
        "Failed to Load Compliance Data",
        err?.message || "Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(expAmount);
    if (!expTitle.trim() || !expVendor.trim() || !numericAmount || numericAmount <= 0) {
      showToast("error", "Validation Error", "Enter title, vendor, and a valid ₹ amount.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        utilizationPct: number;
        thresholdLevel: string;
        isWarning80Pct: boolean;
        alertMessage?: string | null;
      }>("/compliance/expenses", {
        method: "POST",
        body: JSON.stringify({
          category: expCategory,
          title: expTitle.trim(),
          vendorName: expVendor.trim(),
          amountInr: numericAmount,
          expenseDate: expDate,
          paymentMode: expPaymentMode,
          invoiceNumber: expInvoice.trim() || null,
          boothNumber: expBooth.trim() || null,
          mccApproved: expMccApproved,
          notes: expNotes.trim() || null,
        }),
      });

      if (res.data?.isWarning80Pct) {
        showToast(
          "error",
          `ECI Spending Alert (${res.data.utilizationPct}% of Cap)`,
          res.data.alertMessage || "Expense crossed the 80% ECI warning threshold!",
        );
      } else {
        showToast(
          "success",
          "Expense Recorded",
          `Logged ${formatInr(numericAmount)}. Utilization is now ${res.data?.utilizationPct ?? 0}%.`,
        );
      }

      setExpTitle("");
      setExpVendor("");
      setExpAmount("");
      setExpInvoice("");
      setExpBooth("");
      setExpNotes("");
      await loadOverview();
    } catch (err: any) {
      showToast("error", "Expense Entry Failed", err?.message || "Could not record expense.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/compliance/expenses/config", {
        method: "PUT",
        body: JSON.stringify({
          electionTier: cfgTier,
          statutoryLimitInr: Number(cfgLimit),
          alertThresholdPct: Number(cfgThreshold),
          bankAccountLast4: cfgBankLast4.trim() || null,
          roSubmissionDesk: cfgRoDesk.trim() || null,
        }),
      });
      showToast("success", "ECI Limit Config Updated", "Statutory limit and alert threshold saved.");
      setShowConfigEditor(false);
      await loadOverview();
    } catch (err: any) {
      showToast("error", "Update Failed", err?.message || "Could not update expense config.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleExpenseStatusChange(
    id: string,
    approvalStatus: "VERIFIED_FOR_ECI" | "FLAGGED_MCC" | "RECORDED",
  ) {
    try {
      await apiFetch(`/compliance/expenses/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          approvalStatus,
          mccApproved: approvalStatus !== "FLAGGED_MCC",
        }),
      });
      showToast("success", "Expense Status Updated", `Marked as ${approvalStatus}.`);
      await loadOverview();
    } catch (err: any) {
      showToast("error", "Action Failed", err?.message || "Could not update status.");
    }
  }

  async function handleDeleteExpense(id: string) {
    try {
      await apiFetch(`/compliance/expenses/${id}`, { method: "DELETE" });
      showToast("success", "Expense Removed", "Entry deleted from ECI register.");
      await loadOverview();
    } catch (err: any) {
      showToast("error", "Delete Failed", err?.message || "Could not delete entry.");
    }
  }

  function handleExportCsv() {
    if (!data?.expenses?.length) {
      showToast("error", "Nothing to Export", "Log at least one expense first.");
      return;
    }
    const headers = [
      "Date",
      "Category",
      "Title",
      "Vendor",
      "Amount_INR",
      "Payment_Mode",
      "Invoice_No",
      "Booth",
      "MCC_Approved",
      "Status",
      "Logged_By",
    ];
    const rows = data.expenses.map((row) => [
      row.expenseDate.slice(0, 10),
      row.category,
      `"${row.title.replace(/"/g, '""')}"`,
      `"${row.vendorName.replace(/"/g, '""')}"`,
      row.amountInr,
      row.paymentMode,
      row.invoiceNumber || "",
      row.boothNumber || "",
      row.mccApproved ? "YES" : "NO",
      row.approvalStatus,
      `"${row.loggedByName.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `eci-expense-register-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("success", "ECI Register Exported", "CSV downloaded for Returning Officer / CA review.");
  }

  async function handleSaveDpdpSettings(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch("/compliance/dpdp/settings", {
        method: "PUT",
        body: JSON.stringify({
          maskPhoneInExports: dpdpMaskPhones,
          requireConsentForSurveys: dpdpConsentRequired,
          retentionDaysPostPoll: Number(dpdpRetentionDays),
          dpoName: dpdpDpoName.trim(),
          dpoEmail: dpdpDpoEmail.trim(),
          dpoPhone: dpdpDpoPhone.trim() || null,
          privacyNoticeText: dpdpNotice.trim(),
          markAuditVerified: true,
        }),
      });
      showToast(
        "success",
        "DPDP Privacy Policy Updated",
        "Encryption, masking & retention controls verified and stamped in Audit Trail.",
      );
      await loadOverview();
    } catch (err: any) {
      showToast("error", "DPDP Save Failed", err?.message || "Check fields and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateDpdpRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!reqCitizenName.trim() || !reqPurpose.trim()) {
      showToast("error", "Validation Error", "Citizen name and purpose are required.");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/compliance/dpdp/requests", {
        method: "POST",
        body: JSON.stringify({
          requestType: reqType,
          citizenName: reqCitizenName.trim(),
          epicId: reqEpicId.trim() || null,
          phoneRaw: reqPhoneRaw.trim() || null,
          purposeLabel: reqPurpose.trim(),
        }),
      });
      showToast(
        "success",
        "DPDP Consent / Request Logged",
        "Citizen phone automatically masked before ledger storage.",
      );
      setReqCitizenName("");
      setReqEpicId("");
      setReqPhoneRaw("");
      await loadOverview();
    } catch (err: any) {
      showToast("error", "DPDP Log Failed", err?.message || "Could not create log.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolveDpdpRequest(
    id: string,
    status: "COMPLETED" | "REJECTED",
  ) {
    try {
      await apiFetch(`/compliance/dpdp/requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          resolutionNotes:
            status === "COMPLETED"
              ? "Verified and processed under DPDP Act Sec 11-13 SLA."
              : "Insufficient EPIC verification details provided.",
        }),
      });
      showToast("success", "DPDP Request Updated", `Request marked ${status}.`);
      await loadOverview();
    } catch (err: any) {
      showToast("error", "Update Failed", err?.message || "Could not update request.");
    }
  }

  const summary = data?.expenseSummary;
  const filteredExpenses = (data?.expenses || []).filter(
    (e) => categoryFilter === "ALL" || e.category === categoryFilter,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <ShieldCheck className="w-4 h-4" />
            Compliance Guardrail • ECI Spending Cap &amp; DPDP Act 2023
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            ECI Expense Tracker &amp; DPDP Privacy Guardrail
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track rally, banner, vehicle &amp; social-media expenditure against ECI statutory caps with automated 80% alerts, and enforce encrypted DPDP voter data safeguards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" />
            Export ECI Register CSV
          </button>
        </div>
      </div>

      {/* Urgent 80% / 100% Cap Warning Banner */}
      {summary?.isWarning80Pct && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 shadow-sm ${
            summary.thresholdLevel === "EXCEEDED_100_PCT"
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
          }`}
        >
          <ShieldAlert className="w-6 h-6 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-bold text-sm">
              {summary.thresholdLevel === "EXCEEDED_100_PCT"
                ? "CRITICAL: 100%+ ECI Statutory Cap Reached"
                : `WARNING: ${summary.config.alertThresholdPct}% ECI Expenditure Threshold Crossed (${summary.utilizationPct}%)`}
            </div>
            <p className="text-xs mt-1 leading-relaxed">{summary.alertMessage}</p>
          </div>
        </div>
      )}

      {/* Mode Switch Tabs */}
      <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900/70 p-1.5 rounded-2xl w-fit border border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab("expenses")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "expenses"
              ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <IndianRupee className="w-4 h-4" />
          ECI Expense Ledger ({summary?.utilizationPct ?? 0}% Used)
        </button>
        <button
          onClick={() => setActiveTab("dpdp")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "dpdp"
              ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <Lock className="w-4 h-4" />
          DPDP Act Encryption &amp; Consent ({data?.dpdpPosture.complianceScorePct ?? 100}%)
        </button>
      </div>

      {activeTab === "expenses" ? (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Total Campaign Spend</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {formatInr(summary?.totalSpentInr ?? 0)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Across {summary?.entriesCount ?? 0} logged vouchers
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">ECI Statutory Cap</span>
                {isCandidate && (
                  <button
                    onClick={() => setShowConfigEditor((v) => !v)}
                    className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                  >
                    <SlidersHorizontal className="w-3 h-3" /> Edit Cap
                  </button>
                )}
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {formatInr(summary?.config.statutoryLimitInr ?? 4000000)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Tier: {summary?.config.electionTier ?? "ASSEMBLY"} • Alert @{" "}
                {summary?.config.alertThresholdPct ?? 80}%
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Cap Utilization &amp; Headroom</div>
              <div
                className={`text-2xl font-black mt-1 ${
                  summary?.thresholdLevel === "EXCEEDED_100_PCT"
                    ? "text-rose-600"
                    : summary?.thresholdLevel === "WARNING_80_PCT"
                      ? "text-amber-600"
                      : "text-emerald-600"
                }`}
              >
                {summary?.utilizationPct ?? 0}%
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                <div
                  className={`h-full transition-all ${
                    summary?.thresholdLevel === "EXCEEDED_100_PCT"
                      ? "bg-rose-500"
                      : summary?.thresholdLevel === "WARNING_80_PCT"
                        ? "bg-amber-500"
                        : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min(100, summary?.utilizationPct ?? 0)}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Remaining: {formatInr(summary?.remainingInr ?? 0)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">RO Audit &amp; MCC Status</div>
              <div className="text-2xl font-black text-emerald-600 mt-1">
                {formatInr(summary?.verifiedSpentInr ?? 0)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Verified for ECI •{" "}
                <span className={(summary?.flaggedMccCount ?? 0) > 0 ? "text-rose-600 font-bold" : ""}>
                  {summary?.flaggedMccCount ?? 0} MCC Flagged
                </span>
              </div>
            </div>
          </div>

          {/* Cap Editor Panel */}
          {showConfigEditor && isCandidate && (
            <form
              onSubmit={handleSaveConfig}
              className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-5 gap-4 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Election Tier
                </label>
                <select
                  value={cfgTier}
                  onChange={(e) => setCfgTier(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="ASSEMBLY">Vidhan Sabha (Assembly)</option>
                  <option value="LOK_SABHA">Lok Sabha (Parliament)</option>
                  <option value="MUNICIPAL_CORP">Municipal Corporation</option>
                  <option value="ZILLA_PARISHAD">Zilla Parishad</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ECI Spending Limit (₹)
                </label>
                <input
                  type="number"
                  min={10000}
                  value={cfgLimit}
                  onChange={(e) => setCfgLimit(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Warning Alert Threshold (%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={cfgThreshold}
                  onChange={(e) => setCfgThreshold(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Election Bank A/C Last 4 / RO Desk
                </label>
                <div className="flex gap-2">
                  <input
                    placeholder="4821"
                    maxLength={10}
                    value={cfgBankLast4}
                    onChange={(e) => setCfgBankLast4(e.target.value)}
                    className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    placeholder="RO Desk Pune"
                    value={cfgRoDesk}
                    onChange={(e) => setCfgRoDesk(e.target.value)}
                    className="flex-1 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2 px-4 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  Save Limit
                </button>
                <button
                  type="button"
                  onClick={() => setShowConfigEditor(false)}
                  className="py-2 px-3 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Main Grid: Add Expense + Category Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddExpense}
              className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-indigo-600" />
                  Log Campaign Expense Voucher (ECI Register)
                </h2>
                <span className="text-[11px] text-slate-400">Auto-checks 80% ECI Cap</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Expense Title / Description *
                  </label>
                  <input
                    required
                    placeholder="e.g., Ward 12 Ganesh Mandir Chowk Sabha LED & Stage"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Vendor / Agency Name *
                  </label>
                  <input
                    required
                    placeholder="e.g., Shivaji Mandap & Sound Decorators"
                    value={expVendor}
                    onChange={(e) => setExpVendor(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (₹) *</label>
                  <input
                    required
                    type="number"
                    min={1}
                    step="0.01"
                    placeholder="45000"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
                  <input
                    required
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Mode</label>
                  <select
                    value={expPaymentMode}
                    onChange={(e) => setExpPaymentMode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    {Object.entries(PAYMENT_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Invoice / Voucher #
                  </label>
                  <input
                    placeholder="INV-2026-108"
                    value={expInvoice}
                    onChange={(e) => setExpInvoice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Booth # (optional)
                  </label>
                  <input
                    placeholder="e.g., 101"
                    value={expBooth}
                    onChange={(e) => setExpBooth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={expMccApproved}
                    onChange={(e) => setExpMccApproved(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  RO / MCMC / Suvidha Permission Attached (Model Code Compliant)
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  Record Expense Entry
                </button>
              </div>
            </form>

            {/* Category Breakdown */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Spend Split by ECI Head
              </h2>
              {summary?.categoryBreakdown?.length ? (
                <div className="space-y-3">
                  {summary.categoryBreakdown.map((cat) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate pr-2">
                          {CATEGORY_LABELS[cat.category] || cat.category}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white shrink-0">
                          {formatInr(cat.totalInr)} ({cat.sharePct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{ width: `${Math.min(100, cat.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No campaign expenses logged yet.</p>
              )}
            </div>
          </div>

          {/* Expense Register Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Day-to-Day Expenditure Ledger
              </h2>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="ALL">All Categories</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Item &amp; Vendor</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Mode / Invoice</th>
                    <th className="py-3 px-4">ECI Status</th>
                    {isCandidate && <th className="py-3 px-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={isCandidate ? 7 : 6} className="py-8 text-center text-slate-400">
                        No matching expense entries found.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4 font-medium whitespace-nowrap">
                          {row.expenseDate.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{row.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.vendorName}
                            {row.boothNumber ? ` • Booth #${row.boothNumber}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
                            {CATEGORY_LABELS[row.category] || row.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-black text-slate-900 dark:text-white whitespace-nowrap">
                          {formatInr(row.amountInr)}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-500">
                          <div>{PAYMENT_LABELS[row.paymentMode] || row.paymentMode}</div>
                          {row.invoiceNumber && <div>Ref: {row.invoiceNumber}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              STATUS_BADGE[row.approvalStatus] || STATUS_BADGE.RECORDED
                            }`}
                          >
                            {row.approvalStatus}
                          </span>
                        </td>
                        {isCandidate && (
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            {row.approvalStatus !== "VERIFIED_FOR_ECI" && (
                              <button
                                onClick={() =>
                                  handleExpenseStatusChange(row.id, "VERIFIED_FOR_ECI")
                                }
                                title="Verify for ECI RO Submission"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" /> Verify
                              </button>
                            )}
                            {row.approvalStatus !== "FLAGGED_MCC" && (
                              <button
                                onClick={() =>
                                  handleExpenseStatusChange(row.id, "FLAGGED_MCC")
                                }
                                title="Flag MCC Issue"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" /> Flag
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteExpense(row.id)}
                              title="Delete Entry"
                              className="inline-flex items-center p-1 rounded-lg text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* DPDP ACT PRIVACY GUARDRAIL TAB */
        <div className="space-y-6">
          {/* Posture Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Transport &amp; Storage Encryption</div>
              <div className="text-sm font-extrabold text-emerald-600 mt-1 flex items-center gap-1.5">
                <Lock className="w-4 h-4" />
                {data?.dpdpPosture.encryptionStandard || "AES-256-GCM / TLS 1.3"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Password hashes (Argon2/bcrypt) &amp; tenant isolation enforced
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">DPDP Readiness Score</div>
              <div className="text-2xl font-black text-indigo-600 mt-1">
                {data?.dpdpPosture.complianceScorePct ?? 100}%
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Masking: {data?.dpdpPosture.maskPhoneInExports ? "ACTIVE" : "OFF"} • Consent:{" "}
                {data?.dpdpPosture.requireConsentForSurveys ? "REQUIRED" : "OPTIONAL"}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Citizen Consents Captured</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {data?.dpdpPosture.totalConsentCaptured ?? 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {data?.dpdpPosture.openErasureOrReviewCount ?? 0} pending access/erasure requests
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500">Post-Poll Auto Retention Window</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {data?.dpdpPosture.retentionDaysPostPoll ?? 180} Days
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {data?.dpdpPosture.auditTrailEventsCount ?? 0} immutable compliance audit logs
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Privacy Policy Form (Candidate Editable, Karyakarta Read-Only) */}
            <form
              onSubmit={handleSaveDpdpSettings}
              className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  DPDP Act, 2023 Safeguards &amp; Data Protection Officer
                </h2>
                {data?.dpdpSettings.lastSecurityAuditAt && (
                  <span className="text-[11px] font-semibold text-emerald-600">
                    Verified {data.dpdpSettings.lastSecurityAuditAt.slice(0, 10)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">DPO Full Name</label>
                  <input
                    disabled={!isCandidate}
                    value={dpdpDpoName}
                    onChange={(e) => setDpdpDpoName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">DPO Email</label>
                  <input
                    disabled={!isCandidate}
                    type="email"
                    value={dpdpDpoEmail}
                    onChange={(e) => setDpdpDpoEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">DPO Helpline Phone</label>
                  <input
                    disabled={!isCandidate}
                    value={dpdpDpoPhone}
                    onChange={(e) => setDpdpDpoPhone(e.target.value)}
                    placeholder="+91 20 2445 0011"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Retention Days Post-Election
                  </label>
                  <input
                    disabled={!isCandidate}
                    type="number"
                    min={30}
                    max={1825}
                    value={dpdpRetentionDays}
                    onChange={(e) => setDpdpRetentionDays(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    disabled={!isCandidate}
                    type="checkbox"
                    checked={dpdpMaskPhones}
                    onChange={(e) => setDpdpMaskPhones(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Mask Citizen Phone Numbers in Field Exports &amp; Logs (DPDP Data Minimization)
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    disabled={!isCandidate}
                    type="checkbox"
                    checked={dpdpConsentRequired}
                    onChange={(e) => setDpdpConsentRequired(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Require Explicit Verbal/Digital Notice Consent Before Storing Survey Preferences
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Citizen Privacy Notice (Displayed to Volunteers &amp; Voters)
                </label>
                <textarea
                  disabled={!isCandidate}
                  rows={3}
                  value={dpdpNotice}
                  onChange={(e) => setDpdpNotice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-60"
                />
              </div>

              {isCandidate && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Save Policy &amp; Stamp Security Audit
                </button>
              )}
            </form>

            {/* Citizen Consent / Erasure Request Logger */}
            <form
              onSubmit={handleCreateDpdpRequest}
              className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                Log Citizen Consent or DPDP Rights Request
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Request Type</label>
                  <select
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="CONSENT_CAPTURE">Consent Capture (Door-to-Door)</option>
                    <option value="DATA_ACCESS_EXPORT">Right to Access Summary</option>
                    <option value="DATA_CORRECTION">Right to Correction</option>
                    <option value="DATA_ERASURE">Right to Erasure (Delete Contact)</option>
                    <option value="CONSENT_WITHDRAWAL">Consent Withdrawal (Opt-Out)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Citizen Name *</label>
                  <input
                    required
                    placeholder="e.g., Madhuri Deshpande"
                    value={reqCitizenName}
                    onChange={(e) => setReqCitizenName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">EPIC ID (optional)</label>
                  <input
                    placeholder="WXE1234567"
                    value={reqEpicId}
                    onChange={(e) => setReqEpicId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Mobile (auto-masked on save)
                  </label>
                  <input
                    placeholder="9822011223"
                    value={reqPhoneRaw}
                    onChange={(e) => setReqPhoneRaw(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Purpose / Notice Basis *</label>
                <input
                  required
                  value={reqPurpose}
                  onChange={(e) => setReqPurpose(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" />
                Record DPDP Ledger Entry
              </button>
            </form>
          </div>

          {/* DPDP Request Ledger Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                DPDP Consent &amp; Citizen Data Rights Audit Log
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Citizen / Masked Contact</th>
                    <th className="py-3 px-4">Purpose / Resolution</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Recorded By</th>
                    {isCandidate && <th className="py-3 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {!(data?.dpdpRequests?.length) ? (
                    <tr>
                      <td colSpan={isCandidate ? 6 : 5} className="py-8 text-center text-slate-400">
                        No DPDP consent or data rights entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.dpdpRequests.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-bold text-slate-700 dark:text-slate-200">
                          {log.requestType}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{log.citizenName}</div>
                          <div className="text-[11px] text-slate-500">
                            {log.phoneMasked ? `Phone: ${log.phoneMasked}` : "No phone"}
                            {log.epicId ? ` • EPIC: ${log.epicId}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div>{log.purposeLabel}</div>
                          {log.resolutionNotes && (
                            <div className="text-[11px] text-slate-500">{log.resolutionNotes}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              STATUS_BADGE[log.status] || STATUS_BADGE.PENDING_REVIEW
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{log.recordedByName}</td>
                        {isCandidate && (
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            {log.status === "PENDING_REVIEW" && (
                              <>
                                <button
                                  onClick={() => handleResolveDpdpRequest(log.id, "COMPLETED")}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100"
                                >
                                  Complete
                                </button>
                                <button
                                  onClick={() => handleResolveDpdpRequest(log.id, "REJECTED")}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
