"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  UserPlus,
  Copy,
  Download,
  Search,
  Eye,
  Users,
  Link2,
  FileCheck2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import {
  downloadForm6CompletePacketZip,
  downloadForm6SummaryPdf,
  exportForm6RowsToSheet,
} from "@/lib/form6-exporter";
import {
  type Form6KpiSummary,
  type Form6RegistrationRecord,
  INITIAL_FORM6_SEED,
  calculateAgeYears,
  formatSubmittedDate,
  getFullNameEn,
  getRelationShortTag,
  resolveUploadUrl,
} from "./types";
import {
  Form6WizardModal,
  type Form6WizardPayload,
} from "./form6-wizard-modal";
import { ApplicantDetailDrawer } from "./applicant-detail-drawer";

const STORAGE_KEY_PREFIX = "rajtantra_form6_records_";

export function NewVoterRegistrationView() {
  const ui = useUiText("voters");
  const { user } = useAuth();
  const { showToast } = useToast();

  const orgId = user?.organizationId || "org-kasba-peth-2026";
  const defaultShareCode = useMemo(() => {
    const clean = orgId.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 14);
    return `cand-${clean}`;
  }, [orgId]);

  const [records, setRecords] = useState<Form6RegistrationRecord[]>([]);
  const [shareCode, setShareCode] = useState<string>(defaultShareCode);
  const [serverKpis, setServerKpis] = useState<Form6KpiSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Toolbar filters
  const [searchQuery, setSearchQuery] = useState("");
  const delayedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "LINK" | "MANUAL">("ALL");
  const [genderFilter, setGenderFilter] = useState<
    "ALL" | "Male" | "Female" | "Third Gender"
  >("ALL");
  const [dateRangeFilter, setDateRangeFilter] = useState<
    "ALL" | "7D" | "30D" | "THIS_MONTH"
  >("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Modals / Drawers / Menus
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingDraft, setEditingDraft] =
    useState<Form6RegistrationRecord | null>(null);
  const [selectedApplicant, setSelectedApplicant] =
    useState<Form6RegistrationRecord | null>(null);
  const [rowExportMenuId, setRowExportMenuId] = useState<string | null>(null);
  const [bulkExportMenuOpen, setBulkExportMenuOpen] = useState(false);

  const storageKey = `${STORAGE_KEY_PREFIX}${orgId}`;

  const loadLocalRecords = useCallback((): Form6RegistrationRecord[] => {
    if (typeof window === "undefined") return INITIAL_FORM6_SEED;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_FORM6_SEED;
  }, [storageKey]);

  const persistLocalRecords = useCallback(
    (next: Form6RegistrationRecord[]) => {
      if (typeof window === "undefined") return;
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    },
    [storageKey]
  );

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>("/new-voter-registrations?limit=100");
      const data = res?.data;
      if (data && Array.isArray(data.items)) {
        setRecords(data.items);
        if (data.kpis) setServerKpis(data.kpis);
        if (data.shareCode) setShareCode(data.shareCode);
        persistLocalRecords(data.items);
        setLoading(false);
        return;
      }
    } catch {
      // Fallback to localStorage / seeded state
    }
    const local = loadLocalRecords();
    setRecords(local);
    setLoading(false);
  }, [loadLocalRecords, persistLocalRecords]);

  useEffect(() => {
    void fetchRegistrations();
  }, [fetchRegistrations]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return `https://voters.candidate.in/voter-registration/${shareCode}`;
    }
    return `${window.location.origin}/voter-registration/${shareCode}`;
  }, [shareCode]);

  const handleCopyRegistrationLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // fallback
    }
    showToast(
      "success",
      ui("Link copied!"),
      ui("Candidate Form 6 shareable link copied to clipboard.")
    );
  };

  const filteredRecords = useMemo(() => {
    const q = delayedSearchQuery.trim().toLowerCase();
    const now = Date.now();
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    return records.filter((rec) => {
      if (sourceFilter !== "ALL" && rec.source !== sourceFilter) return false;
      if (genderFilter !== "ALL" && rec.gender !== genderFilter) return false;

      if (dateRangeFilter !== "ALL") {
        const ts = new Date(rec.submittedAt).getTime();
        if (!Number.isNaN(ts)) {
          if (
            dateRangeFilter === "7D" &&
            ts < now - 7 * 24 * 60 * 60 * 1000
          ) {
            return false;
          }
          if (
            dateRangeFilter === "30D" &&
            ts < now - 30 * 24 * 60 * 60 * 1000
          ) {
            return false;
          }
          if (
            dateRangeFilter === "THIS_MONTH" &&
            ts < monthStart.getTime()
          ) {
            return false;
          }
        }
      }

      if (q) {
        const fullName = getFullNameEn(rec).toLowerCase();
        const hay = `${fullName} ${rec.mobile} ${rec.applicationNo} ${
          rec.familyMemberEpic || ""
        } ${rec.email || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [records, delayedSearchQuery, sourceFilter, genderFilter, dateRangeFilter]);

  const computedKpis: Form6KpiSummary = useMemo(() => {
    if (serverKpis && records.length === serverKpis.totalNewVoters) {
      return serverKpis;
    }
    const submitted = records.filter((r) => r.status !== "DRAFT");
    const total = submitted.length;
    const viaLink = submitted.filter((r) => r.source === "LINK").length;
    const manual = submitted.filter((r) => r.source === "MANUAL").length;
    const now = new Date();
    const thisMonth = submitted.filter((r) => {
      const d = new Date(r.submittedAt);
      return (
        !Number.isNaN(d.getTime()) &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear()
      );
    }).length;
    const today = submitted.filter((r) => {
      const d = new Date(r.submittedAt);
      return (
        !Number.isNaN(d.getTime()) &&
        d.toDateString() === now.toDateString()
      );
    }).length;

    return {
      totalNewVoters: total,
      viaLinkCount: viaLink,
      viaLinkPercentage: total > 0 ? Math.round((viaLink / total) * 100) : 0,
      manualCount: manual,
      thisMonthCount: thisMonth,
      todayCount: today,
    };
  }, [records, serverKpis]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const paginatedRecords = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, totalPages]);

  const handleWizardSubmit = async (payload: Form6WizardPayload) => {
    const mask = (raw: string, has: boolean) => {
      if (!has || !raw) return null;
      const d = raw.replace(/\D/g, "");
      return d.length >= 4 ? `XXXX-XXXX-${d.slice(-4)}` : raw;
    };

    const optimisticRecord: Form6RegistrationRecord = {
      id: payload.id || `nvr-${Date.now()}`,
      applicationNo:
        editingDraft?.applicationNo ||
        `F6-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      source: editingDraft?.source || "MANUAL",
      status: payload.status,
      firstNameEn: payload.firstNameEn || "Draft",
      middleNameEn: payload.middleNameEn,
      lastNameEn: payload.lastNameEn || "Applicant",
      firstNameLocal: payload.firstNameLocal,
      middleNameLocal: payload.middleNameLocal,
      lastNameLocal: payload.lastNameLocal,
      relativeType: payload.relativeType,
      relativeName: payload.relativeName,
      dob: payload.dob,
      birthVillage: payload.birthVillage,
      birthDistrict: payload.birthDistrict,
      birthState: payload.birthState,
      gender: payload.gender,
      mobile: payload.mobile,
      email: payload.email,
      contactBelongsTo: payload.contactBelongsTo,
      houseNo: payload.houseNo,
      streetLocality: payload.streetLocality,
      townVillage: payload.townVillage,
      pincode: payload.pincode,
      addressDistrict: payload.addressDistrict,
      addressState: payload.addressState,
      residingSinceMonth: payload.residingSinceMonth,
      residingSinceYear: payload.residingSinceYear,
      hasAadhaar: payload.hasAadhaar,
      aadhaarMasked: mask(payload.aadhaarMasked, payload.hasAadhaar),
      hasDisability: payload.hasDisability,
      disabilityCategory: payload.disabilityCategory,
      disabilityPercentage: payload.disabilityPercentage,
      familyMemberName: payload.familyMemberName,
      familyMemberEpic: payload.familyMemberEpic,
      photoFileName: payload.photoFileName,
      photoUrl: payload.photoUrl,
      ageProofType: payload.ageProofType,
      ageProofFileName: payload.ageProofFileName,
      ageProofUrl: payload.ageProofUrl,
      addressProofType: payload.addressProofType,
      addressProofFileName: payload.addressProofFileName,
      addressProofUrl: payload.addressProofUrl,
      submittedAt: new Date().toISOString(),
    };

    try {
      const res = await apiFetch<Form6RegistrationRecord>(
        "/new-voter-registrations",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      if (res?.data?.id) {
        const saved = res.data;
        setRecords((prev) => {
          const next = payload.id
            ? prev.map((r) => (r.id === payload.id ? saved : r))
            : [saved, ...prev];
          persistLocalRecords(next);
          return next;
        });
      } else {
        throw new Error("Fallback local");
      }
    } catch {
      setRecords((prev) => {
        const next = payload.id
          ? prev.map((r) => (r.id === payload.id ? optimisticRecord : r))
          : [optimisticRecord, ...prev];
        persistLocalRecords(next);
        return next;
      });
    }

    appendCandidateAuditEvent({
      module: "New Voter Registration",
      action:
        payload.status === "DRAFT"
          ? "SAVE_FORM6_DRAFT"
          : "SUBMIT_FORM6_REGISTRATION",
      operationDescription: `${
        payload.status === "DRAFT" ? "Saved draft" : "Submitted"
      } Form 6 registration for ${payload.firstNameEn} ${payload.lastNameEn}`,
      relatedRecord: optimisticRecord.applicationNo,
      auditType: "VOTER_PROFILE_SURVEY",
      sourceCategory: "CANDIDATE_PORTAL",
      details: `Source: Portal Entry (Manual) • Status: ${payload.status}`,
      feedTag: "SYSTEM",
    });

    showToast(
      "success",
      payload.status === "DRAFT"
        ? "Draft Saved"
        : "Form 6 Registration Submitted",
      payload.status === "DRAFT"
        ? "You can resume this draft anytime from the directory."
        : `Registered ${payload.firstNameEn} ${payload.lastNameEn} successfully.`
    );
    setWizardOpen(false);
    setEditingDraft(null);
  };

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {ui("New Voter Registration (Form 6)")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Manage Form 6 applications, track link sign-ups, and export voter records")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Copy Shareable Link */}
          <button
            type="button"
            onClick={handleCopyRegistrationLink}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-left transition cursor-pointer"
            title={ui("Copy Candidate's unique Form 6 shareable URL")}
          >
            <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="leading-tight">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {ui("Copy Registration Link")}
              </div>
              <div className="text-[10px] font-mono text-slate-400 max-w-[170px] truncate">
                {shareUrl.replace(/^https?:\/\//, "")}
              </div>
            </div>
            <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          {/* + Add New Voter */}
          <button
            type="button"
            onClick={() => {
              setEditingDraft(null);
              setWizardOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{ui("+ Add New Voter")}</span>
          </button>

          {/* Export All (CSV/Excel) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBulkExportMenuOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{ui("Export All (CSV/Excel)")}</span>
            </button>
            {bulkExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-1.5 z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setBulkExportMenuOpen(false);
                    exportForm6RowsToSheet(filteredRecords, "CSV");
                    showToast("success", ui("CSV Exported"), ui("Filtered Form 6 records downloaded."));
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                >
                  {ui("Export Filtered (CSV)")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkExportMenuOpen(false);
                    exportForm6RowsToSheet(filteredRecords, "EXCEL");
                    showToast("success", ui("Excel Exported"), ui("Filtered Form 6 Excel file downloaded."));
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                >
                  {ui("Export Filtered (Excel .xlsx)")}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{ui("Total New Voters")}</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {computedKpis.totalNewVoters.toLocaleString()}
          </div>
          <div className="text-[11px] font-semibold text-emerald-600 mt-1">
            {ui("All submitted Form 6 applications")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{ui("Registered via Link")}</span>
            <Link2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {computedKpis.viaLinkCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {computedKpis.viaLinkPercentage}{ui("% self-registered")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{ui("Portal Entries (Manual)")}</span>
            <FileCheck2 className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {computedKpis.manualCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {ui("Added by campaign staff")}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{ui("This Month's Additions")}</span>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">
            {computedKpis.thisMonthCount.toLocaleString()}
          </div>
          <div className="text-[11px] font-semibold text-emerald-600 mt-1">
            +{computedKpis.todayCount} {ui("added today")}
          </div>
        </div>
      </div>

      {/* Registered Voters Directory Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              {ui("Registered Voters Directory")}
            </h2>
            <span className="text-[11px] text-slate-400">
              {filteredRecords.length} {ui("matching application(s)")}
            </span>
          </div>

          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={ui("Search by applicant name, mobile number, or EPIC / application ID...")}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                <option value="ALL">{ui("Source: All")}</option>
                <option value="LINK">{ui("Shareable Link")}</option>
                <option value="MANUAL">{ui("Portal Entry")}</option>
              </select>

              <select
                value={genderFilter}
                onChange={(e) => {
                  setGenderFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                <option value="ALL">{ui("Gender: All")}</option>
                <option value="Male">{ui("Male")}</option>
                <option value="Female">{ui("Female")}</option>
                <option value="Third Gender">{ui("Third Gender")}</option>
              </select>

              <select
                value={dateRangeFilter}
                onChange={(e) => {
                  setDateRangeFilter(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold cursor-pointer"
              >
                <option value="ALL">{ui("All Dates")}</option>
                <option value="7D">{ui("Last 7 Days")}</option>
                <option value="30D">{ui("Last 30 Days")}</option>
                <option value="THIS_MONTH">{ui("This Month")}</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  exportForm6RowsToSheet(filteredRecords, "CSV");
                  showToast("success", ui("Exported CSV"), ui("Filtered applications exported."));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>{ui("Export Filtered (CSV)")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{ui("Applicant")}</th>
                <th className="py-3 px-4">{ui("Relative's Name")}</th>
                <th className="py-3 px-4">{ui("Contact")}</th>
                <th className="py-3 px-4">{ui("Age / Gender")}</th>
                <th className="py-3 px-4">{ui("Source")}</th>
                <th className="py-3 px-4">{ui("Submitted On")}</th>
                <th className="py-3 px-4 text-right">{ui("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {ui("Loading Form 6 registrations...")}
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {ui("No matching voter registrations found.")}
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((rec) => {
                  const fullName = getFullNameEn(rec);
                  const initials = `${rec.firstNameEn[0] || "A"}${rec.lastNameEn[0] || "V"}`.toUpperCase();
                  const age = calculateAgeYears(rec.dob);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedApplicant(rec)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {rec.photoUrl ? (
                            <LazyImage
                              src={resolveUploadUrl(rec.photoUrl)}
                              alt={fullName}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center shrink-0">
                              {initials}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span>{fullName}</span>
                              {rec.status === "DRAFT" && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                                  {ui("DRAFT")}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {rec.applicationNo}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-700 dark:text-slate-200 font-medium">
                          {getRelationShortTag(rec.relativeType)} {rec.relativeName || "—"}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {rec.mobile || "—"}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {rec.email || "—"}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {age > 0 ? `${age} yrs` : "—"}
                        </span>
                        <span className="text-slate-400 mx-1">{ui("•")}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {rec.gender}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            rec.source === "LINK"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {rec.source === "LINK" ? ui("Via Link") : ui("Manual")}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {formatSubmittedDate(rec.submittedAt)}
                      </td>

                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5 relative">
                          <button
                            type="button"
                            onClick={() => setSelectedApplicant(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                            title={ui("View applicant details")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{ui("View")}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setRowExportMenuId((curr) =>
                                curr === rec.id ? null : rec.id
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                            title={ui("Export application PDF or ZIP")}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{ui("Export")}</span>
                          </button>

                          {rowExportMenuId === rec.id && (
                            <div className="absolute right-0 top-full mt-1 w-60 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-1.5 z-50 text-left">
                              <button
                                type="button"
                                onClick={async () => {
                                  setRowExportMenuId(null);
                                  await downloadForm6SummaryPdf(rec);
                                  showToast(
                                    "success",
                                    ui("PDF Downloaded"),
                                    ui("Form 6 Summary generated for") + " " + String(fullName) + "."
                                  );
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {ui("Download Form Summary (PDF)")}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setRowExportMenuId(null);
                                  await downloadForm6CompletePacketZip(rec);
                                  showToast(
                                    "success",
                                    ui("ZIP Packet Downloaded"),
                                    ui("Complete Form 6 packet generated for") + " " + String(fullName) + "."
                                  );
                                }}
                                className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {ui("Download Complete Packet (ZIP)")}
                              </button>
                            </div>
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

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>
            {ui("Showing")} {paginatedRecords.length} {ui("of")} {filteredRecords.length} {ui("entries")}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-bold text-slate-700 dark:text-slate-200">
              {ui("Page")} {Math.min(currentPage, totalPages)} {ui("of")} {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 3-Step Form 6 Wizard Modal */}
      <Form6WizardModal
        isOpen={wizardOpen}
        initialDraft={editingDraft}
        onClose={() => {
          setWizardOpen(false);
          setEditingDraft(null);
        }}
        onSubmit={handleWizardSubmit}
      />

      {/* Slide-Over Applicant Detail Drawer */}
      <ApplicantDetailDrawer
        applicant={selectedApplicant}
        onClose={() => setSelectedApplicant(null)}
        onDownloadPdf={async (rec) => {
          await downloadForm6SummaryPdf(rec);
          showToast("success", ui("PDF Downloaded"), ui("Form 6 summary PDF ready."));
        }}
        onDownloadZip={async (rec) => {
          await downloadForm6CompletePacketZip(rec);
          showToast("success", ui("ZIP Downloaded"), ui("Complete Form 6 packet ready."));
        }}
        onEditDraft={(rec) => {
          setSelectedApplicant(null);
          setEditingDraft(rec);
          setWizardOpen(true);
        }}
      />
    </div>
  );
}
