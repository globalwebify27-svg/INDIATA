"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Building2,
  CheckCircle2,
  Download,
  Forward,
  Landmark,
  MessageSquareCheck,
  Plus,
  RefreshCw,
  SearchCheck,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface SchemeItem {
  id: string;
  schemeCode: string;
  name: string;
  nameLocal?: string | null;
  department: string;
  benefitSummary: string;
  minAge?: number | null;
  maxAge?: number | null;
  targetGender?: string | null;
  maxAnnualIncomeInr?: number | null;
  occupationKeywords?: string | null;
  requiredDocs: string[];
}

interface BeneficiaryMatchItem {
  id: string;
  schemeId: string;
  voterId: string;
  voterName: string;
  voterPhone?: string | null;
  boothNumber?: string | null;
  ward?: string | null;
  age?: number | null;
  gender?: string | null;
  occupation?: string | null;
  annualIncomeInr?: number | null;
  matchScore: number;
  matchReasons: string;
  status:
    | "ELIGIBLE_UNAPPLIED"
    | "DOCUMENTS_COLLECTED"
    | "APPLIED"
    | "BENEFIT_SANCTIONED"
    | "REJECTED";
  applicationRefNo?: string | null;
  notes?: string | null;
  scheme?: {
    id: string;
    schemeCode: string;
    name: string;
    nameLocal?: string | null;
    benefitSummary: string;
    department: string;
  };
}

interface GrievanceItem {
  id: string;
  grievanceNumber: string;
  citizenName: string;
  citizenPhone: string;
  epicId?: string | null;
  ward?: string | null;
  boothNumber?: string | null;
  category: string;
  subject: string;
  description: string;
  departmentName?: string | null;
  officialName?: string | null;
  officialDesignation?: string | null;
  officialPhone?: string | null;
  officialRefNo?: string | null;
  forwardedAt?: string | null;
  status:
    | "OPEN"
    | "FORWARDED_TO_OFFICIAL"
    | "IN_PROGRESS"
    | "RESOLVED"
    | "CLOSED";
  resolutionSummary?: string | null;
  resolvedAt?: string | null;
  autoSmsSent: boolean;
  smsNotificationText?: string | null;
  smsSentAt?: string | null;
  notifyChannel: "SMS" | "WHATSAPP" | "BOTH";
  handledByName: string;
  createdAt: string;
}

interface PrOfficeOverviewResponse {
  organization?: { name?: string; constituencyName?: string } | null;
  stats: {
    totalSchemes: number;
    totalMatched: number;
    sanctionedCount: number;
    appliedCount: number;
    openGrievances: number;
    forwardedGrievances: number;
    resolvedGrievances: number;
    autoSmsSentCount: number;
  };
  schemes: SchemeItem[];
  matches: BeneficiaryMatchItem[];
  grievances: GrievanceItem[];
}

const MATCH_STATUS_BADGE: Record<string, string> = {
  ELIGIBLE_UNAPPLIED: "bg-amber-50 text-amber-700 border-amber-200",
  DOCUMENTS_COLLECTED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  APPLIED: "bg-cyan-50 text-cyan-700 border-cyan-200",
  BENEFIT_SANCTIONED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

const GRIEVANCE_BADGE: Record<string, string> = {
  OPEN: "bg-amber-50 text-amber-700 border-amber-200",
  FORWARDED_TO_OFFICIAL: "bg-indigo-50 text-indigo-700 border-indigo-200",
  IN_PROGRESS: "bg-cyan-50 text-cyan-700 border-cyan-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-200",
};

export function PrOfficeCrmView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const isCandidate = portalMode === "CANDIDATE";

  const [activeTab, setActiveTab] = useState<"schemes" | "grievances">("schemes");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<PrOfficeOverviewResponse | null>(null);

  // Scheme matcher form
  const [selectedSchemeId, setSelectedSchemeId] = useState("");
  const [scanBooth, setScanBooth] = useState("");
  const [scanWard, setScanWard] = useState("");
  const [scanIncomeCeiling, setScanIncomeCeiling] = useState("250000");
  const [schemeFilterId, setSchemeFilterId] = useState("ALL");

  // New Custom Scheme modal
  const [showNewSchemeForm, setShowNewSchemeForm] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newNameLocal, setNewNameLocal] = useState("");
  const [newDept, setNewDept] = useState("");
  const [newBenefit, setNewBenefit] = useState("");
  const [newMinAge, setNewMinAge] = useState("");
  const [newMaxAge, setNewMaxAge] = useState("");
  const [newGender, setNewGender] = useState<"ALL" | "F" | "M">("ALL");
  const [newIncomeCap, setNewIncomeCap] = useState("");
  const [newKeywords, setNewKeywords] = useState("");

  // New Grievance form
  const [grCitizenName, setGrCitizenName] = useState("");
  const [grCitizenPhone, setGrCitizenPhone] = useState("");
  const [grEpicId, setGrEpicId] = useState("");
  const [grWard, setGrWard] = useState("");
  const [grBooth, setGrBooth] = useState("");
  const [grCategory, setGrCategory] = useState("WATER_PIPELINE");
  const [grSubject, setGrSubject] = useState("");
  const [grDesc, setGrDesc] = useState("");
  const [grNotifyChannel, setGrNotifyChannel] = useState<"SMS" | "WHATSAPP" | "BOTH">("SMS");

  // Forward / Resolve active modals
  const [forwardTarget, setForwardTarget] = useState<GrievanceItem | null>(null);
  const [fwdDept, setFwdDept] = useState("");
  const [fwdOfficialName, setFwdOfficialName] = useState("");
  const [fwdDesignation, setFwdDesignation] = useState("");
  const [fwdPhone, setFwdPhone] = useState("");
  const [fwdRefNo, setFwdRefNo] = useState("");

  const [resolveTarget, setResolveTarget] = useState<GrievanceItem | null>(null);
  const [resSummary, setResSummary] = useState("");
  const [resChannel, setResChannel] = useState<"SMS" | "WHATSAPP" | "BOTH">("SMS");
  const [resSendSms, setResSendSms] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PrOfficeOverviewResponse>("/pr-office/overview");
      if (res.data) {
        setData(res.data);
        setSelectedSchemeId((prev) => prev || res.data?.schemes?.[0]?.id || "");
      }
    } catch (err: any) {
      showToast("error", ui("Failed to Load PR Office CRM"), err?.message || "Please retry.");
    } finally {
      setLoading(false);
    }
  }, [showToast, ui]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleRunMatcher(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSchemeId) {
      showToast("error", ui("Select Scheme"), ui("Choose a government welfare scheme first."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        schemeName: string;
        candidatesScanned: number;
        qualifiedCount: number;
        newlyMatchedCount: number;
      }>("/pr-office/schemes/match", {
        method: "POST",
        body: JSON.stringify({
          schemeId: selectedSchemeId,
          boothNumber: scanBooth.trim() || null,
          ward: scanWard.trim() || null,
          assumedMaxIncomeInr: scanIncomeCeiling ? Number(scanIncomeCeiling) : null,
          limit: 150,
        }),
      });
      showToast(
        "success",
        ui("Eligibility Scan Complete (") + String(res.data?.schemeName) + ")",
        ui("Scanned") + " " + String(res.data?.candidatesScanned ?? 0) + " " + ui("voters ->") + " " + String(res.data?.qualifiedCount ?? 0) + " " + ui("qualified (") + String(res.data?.newlyMatchedCount ?? 0) + " " + ui("newly added)."),
      );
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Scan Failed"), err?.message || "Could not match eligible voters.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateScheme(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await apiFetch<SchemeItem>("/pr-office/schemes", {
        method: "POST",
        body: JSON.stringify({
          schemeCode: newCode.trim(),
          name: newName.trim(),
          nameLocal: newNameLocal.trim() || null,
          department: newDept.trim(),
          benefitSummary: newBenefit.trim(),
          minAge: newMinAge ? Number(newMinAge) : null,
          maxAge: newMaxAge ? Number(newMaxAge) : null,
          targetGender: newGender,
          maxAnnualIncomeInr: newIncomeCap ? Number(newIncomeCap) : null,
          occupationKeywords: newKeywords.trim() || null,
          requiredDocs: ["Aadhaar Card", "EPIC Voter ID", "Income Certificate"],
        }),
      });
      showToast("success", ui("Scheme Created"), String(newName) + " " + ui("added to PR Office catalog."));
      setShowNewSchemeForm(false);
      setNewCode("");
      setNewName("");
      setNewNameLocal("");
      setNewDept("");
      setNewBenefit("");
      if (created.data?.id) setSelectedSchemeId(created.data.id);
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Scheme Creation Failed"), err?.message || "Check fields.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBeneficiaryStatus(
    id: string,
    status: "DOCUMENTS_COLLECTED" | "APPLIED" | "BENEFIT_SANCTIONED",
  ) {
    try {
      await apiFetch(`/pr-office/beneficiaries/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          applicationRefNo:
            status === "APPLIED" || status === "BENEFIT_SANCTIONED"
              ? `MAH-${Math.floor(100000 + Math.random() * 900000)}`
              : undefined,
        }),
      });
      showToast("success", ui("Beneficiary Status Updated"), ui("Moved to") + " " + String(status) + ".");
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Update Failed"), err?.message || "Could not update beneficiary.");
    }
  }

  function handleExportEligibleCsv() {
    const rowsToExport = (data?.matches || []).filter(
      (m) => schemeFilterId === "ALL" || m.schemeId === schemeFilterId,
    );
    if (!rowsToExport.length) {
      showToast("error", ui("No Eligible Records"), ui("Run a scheme match scan first."));
      return;
    }
    const headers = [
      "Scheme",
      "Voter_Name",
      "Phone",
      "Booth",
      "Ward",
      "Age",
      "Gender",
      "Occupation",
      "Income_Cap_INR",
      "Match_Score",
      "Status",
      "Application_Ref",
    ];
    const lines = rowsToExport.map((m) => [
      `"${(m.scheme?.name || m.schemeId).replace(/"/g, '""')}"`,
      `"${m.voterName.replace(/"/g, '""')}"`,
      m.voterPhone || "",
      m.boothNumber || "",
      m.ward || "",
      m.age ?? "",
      m.gender || "",
      `"${(m.occupation || "").replace(/"/g, '""')}"`,
      m.annualIncomeInr ?? "",
      m.matchScore,
      m.status,
      m.applicationRefNo || "",
    ]);
    const csv = [headers.join(","), ...lines.map((l) => l.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", `pr-office-scheme-beneficiaries-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("success", ui("Beneficiary List Exported"), ui("CSV downloaded for Seva Kendra camp."));
  }

  async function handleCreateGrievance(e: React.FormEvent) {
    e.preventDefault();
    if (!grCitizenName.trim() || !grCitizenPhone.trim() || !grSubject.trim() || !grDesc.trim()) {
      showToast("error", ui("Validation Error"), ui("Citizen name, phone, subject, and details are required."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<GrievanceItem>("/pr-office/grievances", {
        method: "POST",
        body: JSON.stringify({
          citizenName: grCitizenName.trim(),
          citizenPhone: grCitizenPhone.trim(),
          epicId: grEpicId.trim() || null,
          ward: grWard.trim() || null,
          boothNumber: grBooth.trim() || null,
          category: grCategory,
          subject: grSubject.trim(),
          description: grDesc.trim(),
          notifyChannel: grNotifyChannel,
        }),
      });
      showToast(
        "success",
        ui("Grievance Logged (") + String(res.data?.grievanceNumber || "NEW") + ")",
        ui("Citizen grievance queued for department routing."),
      );
      setGrCitizenName("");
      setGrCitizenPhone("");
      setGrEpicId("");
      setGrWard("");
      setGrBooth("");
      setGrSubject("");
      setGrDesc("");
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Failed to Log Grievance"), err?.message || "Check fields.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForwardGrievance(e: React.FormEvent) {
    e.preventDefault();
    if (!forwardTarget || !fwdDept.trim() || !fwdOfficialName.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/pr-office/grievances/${forwardTarget.id}/forward`, {
        method: "PATCH",
        body: JSON.stringify({
          departmentName: fwdDept.trim(),
          officialName: fwdOfficialName.trim(),
          officialDesignation: fwdDesignation.trim() || null,
          officialPhone: fwdPhone.trim() || null,
          officialRefNo: fwdRefNo.trim() || null,
        }),
      });
      showToast(
        "success",
        ui("Forwarded to Official"),
        String(forwardTarget.grievanceNumber) + " " + ui("escalated to") + " " + String(fwdOfficialName) + " (" + String(fwdDept) + ").",
      );
      setForwardTarget(null);
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Forward Failed"), err?.message || "Could not forward grievance.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolveGrievance(e: React.FormEvent) {
    e.preventDefault();
    if (!resolveTarget || !resSummary.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<GrievanceItem>(
        `/pr-office/grievances/${resolveTarget.id}/resolve`,
        {
          method: "PATCH",
          body: JSON.stringify({
            resolutionSummary: resSummary.trim(),
            notifyChannel: resChannel,
            sendAutoNotification: resSendSms,
          }),
        },
      );
      showToast(
        "success",
        ui("Grievance Resolved") + String(res.data?.autoSmsSent ? " & SMS Dispatched" : ""),
        res.data?.smsNotificationText || "Resolution recorded in PR CRM.",
      );
      setResolveTarget(null);
      setResSummary("");
      await loadOverview();
    } catch (err: any) {
      showToast("error", ui("Resolution Failed"), err?.message || "Could not resolve grievance.");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredMatches = (data?.matches || []).filter(
    (m) => schemeFilterId === "ALL" || m.schemeId === schemeFilterId,
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Landmark className="w-4 h-4" />
            {ui("5-Year Public Service CRM • MLA / Ward Councilor PR Office")}
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {ui("Constituency PR Office CRM & Scheme Matcher")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {ui("Match voters to Ladki Bahin, PM-Kisan & pension schemes using demographic rolls, and track citizen grievances forwarded to officials with automated SMS/WhatsApp resolution alerts.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {ui("Refresh")}
          </button>
          <button
            onClick={handleExportEligibleCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold hover:opacity-90"
          >
            <Download className="w-3.5 h-3.5" />
            {ui("Export Beneficiaries CSV")}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-indigo-500" />
            {ui("Scheme-Eligible Citizens")}
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {data?.stats.totalMatched ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {ui("Across")} {data?.stats.totalSchemes ?? 0} {ui("active welfare schemes")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            {ui("Benefits Applied / Sanctioned")}
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {data?.stats.sanctionedCount ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            + {data?.stats.appliedCount ?? 0} {ui("submitted at Maha-e-Seva Kendra")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-amber-500" />
            {ui("Active Citizen Grievances")}
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">
            {(data?.stats.openGrievances ?? 0) + (data?.stats.forwardedGrievances ?? 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {data?.stats.openGrievances ?? 0} {ui("Open •")} {data?.stats.forwardedGrievances ?? 0} {ui("With Govt Officials")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <MessageSquareCheck className="w-3.5 h-3.5 text-cyan-500" />
            {ui("Resolved + Auto-SMS Sent")}
          </div>
          <div className="text-2xl font-black text-cyan-600 mt-1">
            {data?.stats.resolvedGrievances ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {data?.stats.autoSmsSentCount ?? 0} {ui("automated citizen alerts delivered")}
          </div>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900/70 p-1.5 rounded-2xl w-fit border border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab("schemes")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "schemes"
              ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          {ui("Govt Scheme Eligibility Check (")}{data?.stats.totalMatched ?? 0})
        </button>
        <button
          onClick={() => setActiveTab("grievances")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "grievances"
              ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <Send className="w-4 h-4" />
          {ui("Grievance Redressal & Auto-SMS (")}{data?.grievances.length ?? 0})
        </button>
      </div>

      {activeTab === "schemes" ? (
        <div className="space-y-6">
          {/* Matcher Runner + Custom Scheme Toggle */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <SearchCheck className="w-4 h-4 text-indigo-600" />
                {ui("Run Government Scheme Eligibility Matcher on Voter Roll")}
              </h2>
              {isCandidate && (
                <button
                  onClick={() => setShowNewSchemeForm((v) => !v)}
                  className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> {ui("Add Custom Welfare Scheme")}
                </button>
              )}
            </div>

            {showNewSchemeForm && isCandidate && (
              <form
                onSubmit={handleCreateScheme}
                className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 grid grid-cols-1 md:grid-cols-4 gap-3"
              >
                <input
                  required
                  placeholder={ui("Code (e.g. MAHA-SCHOLAR)")}
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder={ui("Scheme Name")}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  placeholder={ui("Marathi Name (optional)")}
                  value={newNameLocal}
                  onChange={(e) => setNewNameLocal(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder={ui("Department (e.g. Social Justice)")}
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  required
                  placeholder={ui("Benefit Summary (e.g. ₹1,500/month DBT)")}
                  value={newBenefit}
                  onChange={(e) => setNewBenefit(e.target.value)}
                  className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder={ui("Min Age")}
                    value={newMinAge}
                    onChange={(e) => setNewMinAge(e.target.value)}
                    className="w-1/2 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    type="number"
                    placeholder={ui("Max Age")}
                    value={newMaxAge}
                    onChange={(e) => setNewMaxAge(e.target.value)}
                    className="w-1/2 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value as "ALL" | "F" | "M")}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="ALL">{ui("All Genders")}</option>
                    <option value="F">{ui("Women (F)")}</option>
                    <option value="M">{ui("Men (M)")}</option>
                  </select>
                  <input
                    type="number"
                    placeholder={ui("Max Income ₹")}
                    value={newIncomeCap}
                    onChange={(e) => setNewIncomeCap(e.target.value)}
                    className="flex-1 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <input
                  placeholder={ui("Occupation keywords (comma-sep, e.g. farmer,student)")}
                  value={newKeywords}
                  onChange={(e) => setNewKeywords(e.target.value)}
                  className="md:col-span-3 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  {ui("Save Scheme")}
                </button>
              </form>
            )}

            <form onSubmit={handleRunMatcher} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {ui("Target Government Scheme")}
                </label>
                <select
                  value={selectedSchemeId}
                  onChange={(e) => setSelectedSchemeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  {(data?.schemes || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.benefitSummary})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {ui("Filter Booth # (optional)")}
                </label>
                <input
                  placeholder="e.g., 101"
                  value={scanBooth}
                  onChange={(e) => setScanBooth(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {ui("Filter Ward (optional)")}
                </label>
                <input
                  placeholder={ui("e.g., Ward 12")}
                  value={scanWard}
                  onChange={(e) => setScanWard(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {ui("Survey Income Ceiling (₹)")}
                </label>
                <input
                  type="number"
                  value={scanIncomeCeiling}
                  onChange={(e) => setScanIncomeCeiling(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                <Users className="w-4 h-4" />
                {ui("Scan Eligible Voters")}
              </button>
            </form>
          </div>

          {/* Beneficiary Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {ui("Eligible Beneficiaries Facilitation Pipeline")}
              </h2>
              <select
                value={schemeFilterId}
                onChange={(e) => setSchemeFilterId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="ALL">{ui("All Welfare Schemes")}</option>
                {(data?.schemes || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">{ui("Voter / Contact")}</th>
                    <th className="py-3 px-4">{ui("Scheme")}</th>
                    <th className="py-3 px-4">{ui("Eligibility Signals")}</th>
                    <th className="py-3 px-4">{ui("Booth / Ward")}</th>
                    <th className="py-3 px-4">{ui("Status / Ref")}</th>
                    <th className="py-3 px-4 text-right">{ui("Facilitation")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredMatches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        {ui("No matched beneficiaries yet. Run an Eligibility Scan above.")}
                      </td>
                    </tr>
                  ) : (
                    filteredMatches.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{m.voterName}</div>
                          <div className="text-[11px] text-slate-500">
                            {m.age ? `${m.age}y` : ""} {m.gender || ""}{" "}
                            {m.voterPhone ? `• ${m.voterPhone}` : ""}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                            {m.scheme?.name || m.schemeId}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {m.scheme?.benefitSummary}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[11px] text-slate-700 dark:text-slate-300">
                            {m.matchReasons}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-600">
                            {ui("Fit Score:")} {m.matchScore}%
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-500">
                          {m.boothNumber ? `Booth #${m.boothNumber}` : "-"}{" "}
                          {m.ward ? `• ${m.ward}` : ""}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                              MATCH_STATUS_BADGE[m.status] || MATCH_STATUS_BADGE.ELIGIBLE_UNAPPLIED
                            }`}
                          >
                            {m.status}
                          </span>
                          {m.applicationRefNo && (
                            <div className="text-[10px] text-slate-500 mt-1">{ui("Ref:")} {m.applicationRefNo}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          {m.status === "ELIGIBLE_UNAPPLIED" && (
                            <button
                              onClick={() => handleBeneficiaryStatus(m.id, "DOCUMENTS_COLLECTED")}
                              className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
                            >
                              {ui("Docs Collected")}
                            </button>
                          )}
                          {(m.status === "ELIGIBLE_UNAPPLIED" || m.status === "DOCUMENTS_COLLECTED") && (
                            <button
                              onClick={() => handleBeneficiaryStatus(m.id, "APPLIED")}
                              className="px-2 py-1 rounded-lg bg-cyan-50 text-cyan-700 font-semibold hover:bg-cyan-100"
                            >
                              {ui("Mark Applied")}
                            </button>
                          )}
                          {m.status !== "BENEFIT_SANCTIONED" && (
                            <button
                              onClick={() => handleBeneficiaryStatus(m.id, "BENEFIT_SANCTIONED")}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-semibold hover:bg-emerald-100"
                            >
                              {ui("Sanctioned")}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* GRIEVANCE REDRESSAL TAB */
        <div className="space-y-6">
          <form
            onSubmit={handleCreateGrievance}
            className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" />
              {ui("Log Citizen Grievance at PR Office Helpdesk")}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                required
                placeholder={ui("Citizen Full Name *")}
                value={grCitizenName}
                onChange={(e) => setGrCitizenName(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                required
                placeholder={ui("Mobile Number * (for SMS)")}
                value={grCitizenPhone}
                onChange={(e) => setGrCitizenPhone(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                placeholder={ui("Ward / Area (e.g. Ward 12)")}
                value={grWard}
                onChange={(e) => setGrWard(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                placeholder={ui("Booth # / EPIC ID")}
                value={grBooth}
                onChange={(e) => setGrBooth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={grCategory}
                onChange={(e) => setGrCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="WATER_PIPELINE">{ui("Water Supply & Pipeline")}</option>
                <option value="DRAINAGE_SANITATION">{ui("Drainage & Sanitation")}</option>
                <option value="ROADS_POTHOLES">{ui("Roads & Streetlights")}</option>
                <option value="RATION_CARD">{ui("Ration Card / Food Supply")}</option>
                <option value="PENSION_WELFARE">{ui("Pension & Scheme KYC")}</option>
                <option value="ELECTRICITY_MSEB">{ui("MSEDCL / Electricity")}</option>
                <option value="HEALTHCARE">{ui("Hospital / MJPJAY Referral")}</option>
              </select>
              <input
                required
                placeholder={ui("Complaint Subject *")}
                value={grSubject}
                onChange={(e) => setGrSubject(e.target.value)}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <select
                value={grNotifyChannel}
                onChange={(e) => setGrNotifyChannel(e.target.value as "SMS" | "WHATSAPP" | "BOTH")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="SMS">{ui("Notify via SMS")}</option>
                <option value="WHATSAPP">{ui("Notify via WhatsApp")}</option>
                <option value="BOTH">{ui("Notify via SMS + WhatsApp")}</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <textarea
                required
                rows={2}
                placeholder={ui("Describe grievance details, exact lane/building & relief requested...")}
                value={grDesc}
                onChange={(e) => setGrDesc(e.target.value)}
                className="flex-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
              >
                {ui("Log Grievance Ticket")}
              </button>
            </div>
          </form>

          {/* Grievances List */}
          <div className="space-y-3">
            {(data?.grievances || []).map((g) => (
              <div
                key={g.id}
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-indigo-600">{g.grievanceNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                          GRIEVANCE_BADGE[g.status] || GRIEVANCE_BADGE.OPEN
                        }`}
                      >
                        {g.status}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {g.category} {g.ward ? `• ${g.ward}` : ""}
                        {g.boothNumber ? ` • Booth #${g.boothNumber}` : ""}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                      {g.subject}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{g.description}</p>
                    <div className="text-[11px] text-slate-500 mt-1.5">
                      {ui("Citizen:")} <strong>{g.citizenName}</strong> ({g.citizenPhone}{ui(") • Recorded by")}{" "}
                      {g.handledByName}
                    </div>
                  </div>

                  {isCandidate && g.status !== "RESOLVED" && g.status !== "CLOSED" && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        onClick={() => {
                          setForwardTarget(g);
                          setFwdDept(g.departmentName || "PMC Ward Office");
                          setFwdOfficialName(g.officialName || "");
                          setFwdDesignation(g.officialDesignation || "Assistant Engineer");
                          setFwdPhone(g.officialPhone || "");
                          setFwdRefNo(g.officialRefNo || "");
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold"
                      >
                        <Forward className="w-3.5 h-3.5" />
                        {ui("Forward to Official")}
                      </button>
                      <button
                        onClick={() => {
                          setResolveTarget(g);
                          setResChannel(g.notifyChannel || "SMS");
                          setResSummary("");
                          setResSendSms(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ui("Resolve & Auto-SMS")}
                      </button>
                    </div>
                  )}
                </div>

                {g.officialName && (
                  <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                    <strong>{ui("Forwarded to Official:")}</strong> {g.officialName}
                    {g.officialDesignation ? ` (${g.officialDesignation})` : ""} {ui("• Dept:")}{" "}
                    {g.departmentName}
                    {g.officialRefNo ? ` • Docket Ref: ${g.officialRefNo}` : ""}
                  </div>
                )}

                {g.status === "RESOLVED" && (
                  <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                    <div>
                      <strong>{ui("Resolution:")}</strong> {g.resolutionSummary}
                    </div>
                    {g.autoSmsSent && g.smsNotificationText && (
                      <div className="text-[11px] flex items-start gap-1.5 text-emerald-700 dark:text-emerald-300">
                        <MessageSquareCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>{ui("Auto-SMS Dispatched (")}{g.notifyChannel}):</strong> {ui("“")}
                          {g.smsNotificationText}{ui("”")}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Forward Modal */}
      {forwardTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleForwardGrievance}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {ui("Forward")} {forwardTarget.grievanceNumber} {ui("to Government Official")}
            </h3>
            <input
              required
              placeholder={ui("Department Name (e.g. PMC Water Supply Dept)")}
              value={fwdDept}
              onChange={(e) => setFwdDept(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <input
              required
              placeholder={ui("Official Full Name (e.g. Shri V. K. Sawant)")}
              value={fwdOfficialName}
              onChange={(e) => setFwdOfficialName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder={ui("Designation (e.g. Exec. Engineer)")}
                value={fwdDesignation}
                onChange={(e) => setFwdDesignation(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
              <input
                placeholder={ui("Govt File / Docket Ref #")}
                value={fwdRefNo}
                onChange={(e) => setFwdRefNo(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <input
              placeholder={ui("Official Mobile / Helpline (optional)")}
              value={fwdPhone}
              onChange={(e) => setFwdPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForwardTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                {ui("Confirm Forward")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Resolve & Auto-SMS Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleResolveGrievance}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {ui("Resolve")} {resolveTarget.grievanceNumber} {ui("& Notify")} {resolveTarget.citizenName}
            </h3>
            <textarea
              required
              rows={3}
              placeholder={ui("Work completed / official action taken summary (sent in citizen notification)...")}
              value={resSummary}
              onChange={(e) => setResSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={resSendSms}
                  onChange={(e) => setResSendSms(e.target.checked)}
                />
                {ui("Auto-send Resolution Alert")}
              </label>
              <select
                value={resChannel}
                onChange={(e) => setResChannel(e.target.value as "SMS" | "WHATSAPP" | "BOTH")}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="SMS">{ui("SMS")}</option>
                <option value="WHATSAPP">{ui("WhatsApp")}</option>
                <option value="BOTH">{ui("SMS + WhatsApp")}</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolveTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                {ui("Resolve & Notify Citizen")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
