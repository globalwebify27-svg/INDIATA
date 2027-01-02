"use client";

import type { Facets } from "@/lib/voter-facets";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  X,
  SlidersHorizontal,
  RotateCcw,
  CheckCircle2,
  Users,
  MapPin,
  Phone,
  Star,
  Check,
  ChevronDown,
  ChevronUp,
  Briefcase,
  AlertTriangle,
  Vote,
  Lock,
  Crown,
} from "lucide-react";
import {
  FilterState,
  STANDARD_ISSUE_CATEGORIES,
  VOTER_CLASSIFICATION_META,
  VoterClassification,
} from "../../types/karyakarta.types";

interface AdvancedFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onApply?: () => void;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  onResetFilters: () => void;
  facets?: Facets;
  booths: { id: string; boothNumber: string; totalVoters?: number }[];
  matchingCount: number;
  allowCasteFilter?: boolean;
  surveyorOptions?: { id: string; name: string }[];
}

const AGE_PRESETS = [
  { label: "First-Time (18–21)", min: "18", max: "21" },
  { label: "Youth (18–25)", min: "18", max: "25" },
  { label: "Middle-Aged (26–59)", min: "26", max: "59" },
  { label: "Senior Citizens (60–79)", min: "60", max: "79" },
  { label: "Super Seniors (80+)", min: "80", max: "120" },
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const QUALIFICATIONS = [
  "Under-Graduate",
  "Graduate",
  "Post-Graduate",
  "Professional",
  "Other",
];
const EMPLOYMENT_STATUSES = [
  "Self-Employed / Business Owner",
  "Salaried (Private)",
  "Government Employee",
  "Student",
  "Homemaker",
  "Retired",
  "Unemployed",
];
const OCCUPATION_LIST = [
  "Retail Trader / Merchant",
  "IT Professional / Software Engineer",
  "Homemaker & Self-Help Group",
  "College Student (Engineering)",
  "Retired Bank Manager",
  "Auto / Taxi Driver",
  "Government Employee",
];
const SCHEME_LIST = [
  "Ladki Bahin Yojana",
  "Ayushman Bharat Golden Card",
  "PM Awas Yojana",
  "PM Mudra Loan Scheme",
  "PM-KISAN Samman Nidhi",
  "Senior Citizen Travel Concession",
];
const COMMUNITY_GROUPS_LIST = [
  { id: "Farmers", label: "Farmers / Krishi Vikas Sangh" },
  { id: "Sugar Industry", label: "Sugar Factory Workers / Society" },
  { id: "Childcare & Community Services", label: "Anganwadi / Balwadi / ASHA Workers" },
  { id: "Village Community", label: "Village Community & Youth Mandals" },
  { id: "Local Organisations", label: "Vyapar Mandals & Trade Guilds" },
  { id: "Cooperatives", label: "Cooperative Societies & Transport Unions" },
  { id: "Self-Help Groups", label: "Self-Help Groups (Mahila Bachat Gat)" },
  { id: "Other", label: "Other Civic & Cultural Collectives" },
];
const PAST_ELECTIONS = [
  "2024 Lok Sabha",
  "2019 Vidhan Sabha",
  "2019 Lok Sabha",
  "2017 PMC Civic",
  "2014 Lok Sabha",
];
const SPECTRUM_ORDER: VoterClassification[] = [
  "STRONG_SUPPORTER",
  "LEANING_SUPPORTER",
  "NEUTRAL",
  "LEANING_OPPOSITION",
  "STRONG_OPPOSITION",
];

function toggleArrayItem(arr: string[] | undefined, value: string): string[] {
  const current = arr || [];
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

export function AdvancedFilterDrawer({
  isOpen,
  onClose,
  onApply,
  filters,
  onFiltersChange,
  onResetFilters,
  booths,
  matchingCount,
  allowCasteFilter = false,
  facets,
  surveyorOptions = IS_DEV_PREVIEW ? [
    { id: "KAR-2026-001", name: "Sachin D. Mane (#KAR-001)" },
    { id: "KAR-2026-104", name: "Ganesh Patil (#104)" },
    { id: "KAR-2026-108", name: "Pooja Jadhav (#108)" },
  ] : [],
}: AdvancedFilterDrawerProps) {
  const ui = useUiText("karyakarta");
  const [openGroups, setOpenGroups] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: false,
    4: false,
    5: false,
    6: false,
    7: false,
  });

  if (!isOpen) return null;

  const update = (patch: Partial<FilterState>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  const toggleGroup = (idx: number) => {
    setOpenGroups((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const expandAll = () =>
    setOpenGroups({ 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true });
  const collapseAll = () =>
    setOpenGroups({ 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false });

  const names = (key: keyof Facets, preview: string[]) =>
    IS_DEV_PREVIEW ? preview : facets?.[key].map(option => option.name) ?? [];
  const prabhaagChoices = names("prabhaags", []);

  // Per-group active filter counts
  const g1Count = [
    Boolean(filters.searchQuery.trim()),
    Boolean(filters.assemblySegment && filters.assemblySegment !== "all"),
    (filters.prabhaags?.length || 0) > 0,
    (filters.boothNumbers?.length || 0) > 0 || filters.boothNumber !== "all",
    Boolean(filters.serialFrom || filters.serialTo || filters.serialNo),
    Boolean(filters.addressQuery?.trim() || filters.houseNo?.trim()),
    Boolean(filters.rollVerificationStatus && filters.rollVerificationStatus !== "all"),
  ].filter(Boolean).length;

  const g2Count = [
    (filters.classifications?.length || 0) > 0 || filters.classification !== "all",
    Boolean(filters.kutumbPramukhFilter && filters.kutumbPramukhFilter !== "all"),
    Boolean(filters.minFamilyVotes),
    filters.isImportant !== null,
    filters.isFavourite !== null,
    filters.isVerifiedCheck !== null && filters.isVerifiedCheck !== undefined,
    (filters.surveyStatus && filters.surveyStatus !== "all") || filters.visitedStatus !== "all",
    Boolean(filters.surveyorId),
    Boolean((filters.minSupportScore && filters.minSupportScore > 1) || (filters.maxSupportScore && filters.maxSupportScore < 10)),
  ].filter(Boolean).length;

  const g3Count = [
    filters.gender !== "all",
    Boolean(filters.minAge || filters.maxAge),
    (filters.bloodGroups?.length || 0) > 0,
    (filters.qualifications?.length || 0) > 0,
    allowCasteFilter && ((filters.castes?.length || 0) > 0 || Boolean(filters.caste)),
  ].filter(Boolean).length;

  const g4Count = [
    filters.mobileStatus !== "all",
    Boolean(filters.emailStatus && filters.emailStatus !== "all"),
    Boolean(filters.migrationStatus && filters.migrationStatus !== "all"),
  ].filter(Boolean).length;

  const g5Count = [
    (filters.employmentStatuses?.length || 0) > 0,
    Boolean(filters.occupation),
    Boolean(filters.incomeTier && filters.incomeTier !== "all"),
    (filters.schemes?.length || 0) > 0 || Boolean(filters.scheme),
    Boolean(filters.communityAssociation && filters.communityAssociation !== "all") ||
      Boolean(filters.communityGroup),
  ].filter(Boolean).length;

  const g6Count = [
    Boolean(filters.ticketStatus && filters.ticketStatus !== "all"),
    (filters.grievanceCategories?.length || 0) > 0,
    Boolean(filters.ticketPriority && filters.ticketPriority !== "all"),
    Boolean(filters.officeInteraction && filters.officeInteraction !== "all"),
  ].filter(Boolean).length;

  const g7Count = [
    filters.votedStatus !== "all",
    Boolean(filters.slipDeliveryStatus && filters.slipDeliveryStatus !== "all"),
    (filters.historicalElections?.length || 0) > 0 || Boolean(filters.minPastElectionsVoted),
  ].filter(Boolean).length;

  const totalActive = g1Count + g2Count + g3Count + g4Count + g5Count + g6Count + g7Count;

  const handleApplyClick = () => {
    if (onApply) {
      onApply();
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-300">
        {/* Sticky Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#E0EDFE] text-[#2087FE] border border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/80">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>{ui("Advanced Voter Search & Filter")}</span>
                {totalActive > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#2087FE] text-white text-[10px] font-bold">
                    {totalActive} {ui("Active")}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {ui("7-Group multi-attribute query builder")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={expandAll}
              className="px-2 py-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg cursor-pointer"
            >
              {ui("Expand All")}
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {ui("Collapse All")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable 7 Collapsible Filter Groups */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 text-xs">
          {/* ============================================================== */}
          {/* GROUP 1: ELECTORAL ROLL & BOOTH IDENTIFICATION                 */}
          {/* ============================================================== */}
          <GroupSection
            index={1}
            title={ui("Electoral Roll & Booth Identification")}
            icon={<MapPin className="w-3.5 h-3.5 text-blue-500" />}
            activeCount={g1Count}
            isOpen={Boolean(openGroups[1])}
            onToggle={() => toggleGroup(1)}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Keyword Search (Name English/Marathi, Relative, EPIC ID)")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g. Rajesh Verma, राजेश, MH34089211...")}
                  value={filters.searchQuery}
                  onChange={(e) => update({ searchQuery: e.target.value })}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Assembly Segment")}
                  </label>
                  <select
                    value={filters.assemblySegment || "all"}
                    onChange={(e) => update({ assemblySegment: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Segments")}</option>
                    <option value="215 - Kasba Peth">{ui("215 - Kasba Peth")}</option>
                    <option value="214 - Kothrud">{ui("214 - Kothrud")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Roll Verification Status")}
                  </label>
                  <select
                    value={filters.rollVerificationStatus || "all"}
                    onChange={(e) =>
                      update({
                        rollVerificationStatus: e.target.value as FilterState["rollVerificationStatus"],
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Statuses")}</option>
                    <option value="FINAL_VERIFIED">{ui("Final Roll Verified")}</option>
                    <option value="CORRECTION_PENDING">{ui("Correction Pending")}</option>
                    <option value="DELETED_SHIFTED">{ui("Deleted / Shifted")}</option>
                  </select>
                </div>
              </div>

              {/* Prabhaag / Ward Multi-Select */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Prabhaag / Ward (Multi-Select)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {prabhaagChoices.map((pr) => {
                    const selected = (filters.prabhaags || []).includes(pr);
                    return (
                      <button
                        key={pr}
                        type="button"
                        onClick={() =>
                          update({ prabhaags: toggleArrayItem(filters.prabhaags, pr) })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          selected
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {pr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assigned Booth Multi-Select */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Assigned Booth / Part Number (Multi-Select)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {booths.map((b) => {
                    const selected =
                      (filters.boothNumbers || []).includes(b.boothNumber) ||
                      filters.boothNumber === b.boothNumber;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          update({
                            boothNumber: "all",
                            boothNumbers: toggleArrayItem(filters.boothNumbers, b.boothNumber),
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                          selected
                            ? "bg-[#2087FE] text-white border-[#2087FE]"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui("Booth")} {b.boothNumber} {facets && `(${b.totalVoters})`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Serial Number Range & House/Address */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Serial Number Range")}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      placeholder={ui("From #")}
                      value={filters.serialFrom || ""}
                      onChange={(e) => update({ serialFrom: e.target.value })}
                      className="w-1/2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="number"
                      placeholder={ui("To #")}
                      value={filters.serialTo || ""}
                      onChange={(e) => update({ serialTo: e.target.value })}
                      className="w-1/2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("House / Flat No. & Address")}
                  </label>
                  <input
                    type="text"
                    placeholder={ui("e.g. Flat 402, Shaniwar Peth")}
                    value={filters.addressQuery ?? filters.houseNo ?? ""}
                    onChange={(e) => update({ addressQuery: e.target.value, houseNo: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 2: POLITICAL SENTIMENT & PRIORITY FLAGS                  */}
          {/* ============================================================== */}
          <GroupSection
            index={2}
            title={ui("Political Sentiment & Priority Flags")}
            icon={<Crown className="w-3.5 h-3.5 text-amber-500" />}
            activeCount={g2Count}
            isOpen={Boolean(openGroups[2])}
            onToggle={() => toggleGroup(2)}
          >
            <div className="space-y-3">
              {/* 5-Point Spectrum Multi-Select */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {ui("Political Leaning (5-Point Spectrum — Multi-Select)")}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {SPECTRUM_ORDER.map((cls) => {
                    const meta = VOTER_CLASSIFICATION_META[cls];
                    const selected =
                      (filters.classifications || []).includes(cls) ||
                      filters.classification === cls;
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() =>
                          update({
                            classification: "all",
                            classifications: toggleArrayItem(filters.classifications, cls),
                          })
                        }
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border text-left transition-all cursor-pointer ${
                          selected
                            ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        classification: "all",
                        classifications: toggleArrayItem(filters.classifications, "UNCLASSIFIED"),
                      })
                    }
                    className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border text-left transition-all cursor-pointer ${
                      (filters.classifications || []).includes("UNCLASSIFIED")
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {ui("Unclassified / Pending")}
                  </button>
                </div>
              </div>

              {/* Kutumb Pramukh & Min Family Vote Size */}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Kutumb Pramukh (Family Head)")}
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { val: "all", label: "All" },
                      { val: "only", label: "★ Head Only" },
                      { val: "non_head", label: "Non-Head" },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          update({
                            kutumbPramukhFilter: opt.val as FilterState["kutumbPramukhFilter"],
                          })
                        }
                        className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          (filters.kutumbPramukhFilter || "all") === opt.val
                            ? "bg-amber-500 text-white border-amber-500"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(opt.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Min Family Votes")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 4+"
                    value={filters.minFamilyVotes || ""}
                    onChange={(e) => update({ minFamilyVotes: e.target.value })}
                    className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Quick Flags */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Quick Profile Flags")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      update({ isImportant: filters.isImportant === true ? null : true })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      filters.isImportant === true
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Star className="w-3 h-3" />
                    <span>{ui("Starred / Priority")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update({ isVerifiedCheck: filters.isVerifiedCheck === true ? null : true })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      filters.isVerifiedCheck === true
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{ui("Verified Check")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update({ isFavourite: filters.isFavourite === true ? null : true })
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      filters.isFavourite === true
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {ui("Favorited")}
                  </button>
                </div>
              </div>

              {/* Field Survey Status & Surveyor */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Field Survey Status")}
                  </label>
                  <select
                    value={
                      filters.surveyStatus ||
                      (filters.visitedStatus === "visited"
                        ? "completed"
                        : filters.visitedStatus === "not_visited"
                        ? "pending"
                        : "all")
                    }
                    onChange={(e) => {
                      const val = e.target.value as "all" | "completed" | "pending";
                      update({
                        surveyStatus: val,
                        visitedStatus:
                          val === "completed"
                            ? "visited"
                            : val === "pending"
                            ? "not_visited"
                            : "all",
                      });
                    }}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Voters")}</option>
                    <option value="completed">{ui("Survey Completed")}</option>
                    <option value="pending">{ui("Survey Pending")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Surveyor (Karyakarta)")}
                  </label>
                  <select
                    value={filters.surveyorId || ""}
                    onChange={(e) => update({ surveyorId: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">{ui("All Surveyors")}</option>
                    {(facets ? facets.karyakartas.map(k => ({ id: k.id!, name: k.name })) : surveyorOptions).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Confidence / Support Score */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  <span>{ui("Confidence / Support Score")}</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">
                    {filters.minSupportScore ?? 1}/10 – {filters.maxSupportScore ?? 10}/10
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={filters.minSupportScore ?? 1}
                    onChange={(e) => update({ minSupportScore: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={filters.maxSupportScore ?? 10}
                    onChange={(e) => update({ maxSupportScore: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 3: DEMOGRAPHICS & PERSONAL PROFILE                       */}
          {/* ============================================================== */}
          <GroupSection
            index={3}
            title={ui("Demographics & Personal Profile")}
            icon={<Users className="w-3.5 h-3.5 text-purple-500" />}
            activeCount={g3Count}
            isOpen={Boolean(openGroups[3])}
            onToggle={() => toggleGroup(3)}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Gender")}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { val: "all", label: "All" },
                    { val: "M", label: "Male" },
                    { val: "F", label: "Female" },
                    { val: "Other", label: "Other" },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => update({ gender: opt.val })}
                      className={`py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        filters.gender === opt.val
                          ? "bg-[#2087FE] text-white border-[#2087FE]"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {ui(opt.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Age Group Quick Presets & Custom Bounds")}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {AGE_PRESETS.map((preset) => {
                    const active = filters.minAge === preset.min && filters.maxAge === preset.max;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          update({
                            minAge: active ? "" : preset.min,
                            maxAge: active ? "" : preset.max,
                          })
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          active
                            ? "bg-purple-600 text-white border-purple-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(preset.label)}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder={ui("Min Age")}
                    value={filters.minAge}
                    onChange={(e) => update({ minAge: e.target.value })}
                    className="w-1/2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <span className="text-slate-400">{ui("to")}</span>
                  <input
                    type="number"
                    placeholder={ui("Max Age")}
                    value={filters.maxAge}
                    onChange={(e) => update({ maxAge: e.target.value })}
                    className="w-1/2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Blood Group (Emergency Community Outreach)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {names("bloodGroups", BLOOD_GROUPS).map((bg) => {
                    const selected = (filters.bloodGroups || []).includes(bg);
                    return (
                      <button
                        key={bg}
                        type="button"
                        onClick={() =>
                          update({ bloodGroups: toggleArrayItem(filters.bloodGroups, bg) })
                        }
                        className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold border cursor-pointer ${
                          selected
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(bg)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Education / Qualification")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {names("qualifications", QUALIFICATIONS).map((q) => {
                    const selected = (filters.qualifications || []).includes(q);
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() =>
                          update({ qualifications: toggleArrayItem(filters.qualifications, q) })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          selected
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(q)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {allowCasteFilter ? (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Caste Cluster (Admin Authorized)")}
                  </label>
                  <input
                    type="text"
                    placeholder={ui("e.g. Maratha, Brahmin, OBC...")}
                    value={filters.caste}
                    onChange={(e) => update({ caste: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {ui("Caste Cluster filtering is role-restricted to Candidate / Admin accounts.")}
                  </span>
                </div>
              )}
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 4: CONTACT REACHABILITY & OUTSTATION STATUS              */}
          {/* ============================================================== */}
          <GroupSection
            index={4}
            title={ui("Contact Reachability & Outstation Status")}
            icon={<Phone className="w-3.5 h-3.5 text-cyan-500" />}
            activeCount={g4Count}
            isOpen={Boolean(openGroups[4])}
            onToggle={() => toggleGroup(4)}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Mobile Number Availability")}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { val: "all", label: "All" },
                    { val: "available", label: "Mobile Available" },
                    { val: "unavailable", label: "Mobile Missing" },
                    { val: "alternate", label: "Alternate Number Available" },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        update({ mobileStatus: opt.val as FilterState["mobileStatus"] })
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        filters.mobileStatus === opt.val
                          ? "bg-cyan-600 text-white border-cyan-600"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {ui(opt.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Email Address")}
                  </label>
                  <select
                    value={filters.emailStatus || "all"}
                    onChange={(e) =>
                      update({ emailStatus: e.target.value as FilterState["emailStatus"] })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All")}</option>
                    <option value="has_email">{ui("Has Email")}</option>
                    <option value="no_email">{ui("No Email")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Availability / Migration")}
                  </label>
                  <select
                    value={filters.migrationStatus || "all"}
                    onChange={(e) =>
                      update({
                        migrationStatus: e.target.value as FilterState["migrationStatus"],
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All")}</option>
                    <option value="local">{ui("Local / Available at Address")}</option>
                    <option value="outstation">{ui("Outstation / Shifted")}</option>
                  </select>
                </div>
              </div>
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 5: SOCIO-ECONOMIC, SCHEMES & STAKEHOLDER GROUPS          */}
          {/* ============================================================== */}
          <GroupSection
            index={5}
            title={ui("Socio-Economic, Schemes & Stakeholders")}
            icon={<Briefcase className="w-3.5 h-3.5 text-teal-500" />}
            activeCount={g5Count}
            isOpen={Boolean(openGroups[5])}
            onToggle={() => toggleGroup(5)}
          >
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Employment Status (Multi-Select)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {names("employmentStatuses", EMPLOYMENT_STATUSES).map((emp) => {
                    const selected = (filters.employmentStatuses || []).includes(emp);
                    return (
                      <button
                        key={emp}
                        type="button"
                        onClick={() =>
                          update({
                            employmentStatuses: toggleArrayItem(filters.employmentStatuses, emp),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                          selected
                            ? "bg-teal-600 text-white border-teal-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(emp)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Primary Occupation")}
                  </label>
                  <select
                    value={filters.occupation}
                    onChange={(e) => update({ occupation: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">{ui("All Occupations")}</option>
                    {names("occupations", OCCUPATION_LIST).map((occ) => (
                      <option key={occ} value={occ}>
                        {ui(occ)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Estimated Income Tier")}
                  </label>
                  <select
                    value={filters.incomeTier || "all"}
                    onChange={(e) =>
                      update({ incomeTier: e.target.value as FilterState["incomeTier"] })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Income Tiers")}</option>
                    <option value="LIG">{ui("Low Income (LIG)")}</option>
                    <option value="MIG">{ui("Middle Income (MIG)")}</option>
                    <option value="HIG">{ui("High Income (HIG)")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Government Welfare Schemes (Multi-Select)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {names("schemes", SCHEME_LIST).map((sch) => {
                    const selected =
                      (filters.schemes || []).includes(sch) || filters.scheme === sch;
                    return (
                      <button
                        key={sch}
                        type="button"
                        onClick={() =>
                          update({
                            scheme: "",
                            schemes: toggleArrayItem(filters.schemes, sch),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                          selected
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(sch)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Community Disclosure")}
                  </label>
                  <select
                    value={filters.communityAssociation || "all"}
                    onChange={(e) =>
                      update({
                        communityAssociation: e.target.value as FilterState["communityAssociation"],
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Voters")}</option>
                    <option value="associated">{ui("Associated with a Group")}</option>
                    <option value="not_associated">{ui("Not Associated")}</option>
                    <option value="not_disclosed">{ui("Not Disclosed")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Stakeholder Collective")}
                  </label>
                  <select
                    value={filters.communityGroup || ""}
                    onChange={(e) => update({ communityGroup: e.target.value })}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">{ui("All Collectives / Mandals")}</option>
                    {(IS_DEV_PREVIEW ? COMMUNITY_GROUPS_LIST : names("communityGroups", []).map(name => ({ id: name, label: name }))).map((cg) => (
                      <option key={cg.id} value={cg.id}>
                        {ui(cg.label)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 6: GRIEVANCES, TICKETS & OFFICE INTERACTIONS             */}
          {/* ============================================================== */}
          <GroupSection
            index={6}
            title={ui("Grievances, Tickets & Office Interactions")}
            icon={<AlertTriangle className="w-3.5 h-3.5 text-orange-500" />}
            activeCount={g6Count}
            isOpen={Boolean(openGroups[6])}
            onToggle={() => toggleGroup(6)}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Ticket Status")}
                  </label>
                  <select
                    value={filters.ticketStatus || "all"}
                    onChange={(e) =>
                      update({ ticketStatus: e.target.value as FilterState["ticketStatus"] })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All")}</option>
                    <option value="open">{ui("Has Open / In-Progress Ticket")}</option>
                    <option value="resolved">{ui("Has Resolved Ticket")}</option>
                    <option value="none">{ui("No Tickets")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Ticket Priority")}
                  </label>
                  <select
                    value={filters.ticketPriority || "all"}
                    onChange={(e) =>
                      update({ ticketPriority: e.target.value as FilterState["ticketPriority"] })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Priorities")}</option>
                    <option value="HIGH">{ui("High Priority")}</option>
                    <option value="MEDIUM">{ui("Medium Priority")}</option>
                    <option value="LOW">{ui("Low Priority")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Grievance Category (Multi-Select)")}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STANDARD_ISSUE_CATEGORIES.map((cat) => {
                    const selected = (filters.grievanceCategories || []).includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          update({
                            grievanceCategories: toggleArrayItem(
                              filters.grievanceCategories,
                              cat
                            ),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                          selected
                            ? "bg-orange-600 text-white border-orange-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Office Interaction History")}
                  </label>
                  <select
                    value={filters.officeInteraction || "all"}
                    onChange={(e) =>
                      update({
                        officeInteraction: e.target.value as FilterState["officeInteraction"],
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Voters")}</option>
                    <option value="visited">{ui("Visited Constituency Office")}</option>
                    <option value="follow_up">{ui("Follow-up Scheduled")}</option>
                    <option value="never">{ui("Never Visited Office")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Follow-up Scheduled Date")}
                  </label>
                  <input
                    type="date"
                    value={filters.officeFollowUpDate || ""}
                    onChange={(e) =>
                      update({
                        officeInteraction: e.target.value ? "follow_up" : filters.officeInteraction,
                        officeFollowUpDate: e.target.value,
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>
            </div>
          </GroupSection>

          {/* ============================================================== */}
          {/* GROUP 7: POLLING DAY TURNOUT, SLIPS & VOTING HISTORY           */}
          {/* ============================================================== */}
          <GroupSection
            index={7}
            title={ui("Polling Day Turnout, Slips & History")}
            icon={<Vote className="w-3.5 h-3.5 text-emerald-500" />}
            activeCount={g7Count}
            isOpen={Boolean(openGroups[7])}
            onToggle={() => toggleGroup(7)}
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Live Polling Day Status")}
                  </label>
                  <select
                    value={filters.votedStatus}
                    onChange={(e) =>
                      update({ votedStatus: e.target.value as FilterState["votedStatus"] })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Voters")}</option>
                    <option value="voted">{ui("Voted")}</option>
                    <option value="non_voted">{ui("Remaining Unvoted")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {ui("Voter Slip Delivery Status")}
                  </label>
                  <select
                    value={filters.slipDeliveryStatus || "all"}
                    onChange={(e) =>
                      update({
                        slipDeliveryStatus: e.target.value as FilterState["slipDeliveryStatus"],
                      })
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="all">{ui("All Slip Statuses")}</option>
                    <option value="delivered_whatsapp">{ui("Delivered (WhatsApp)")}</option>
                    <option value="printed">{ui("Printed (Physical)")}</option>
                    <option value="pending">{ui("Not Delivered / Pending")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {ui("Historical Turnout Track Record (Past Elections)")}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PAST_ELECTIONS.map((el) => {
                    const selected = (filters.historicalElections || []).includes(el);
                    return (
                      <button
                        key={el}
                        type="button"
                        onClick={() =>
                          update({
                            historicalElections: toggleArrayItem(filters.historicalElections, el),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                          selected
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {ui(el)}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-slate-500 whitespace-nowrap">
                    {ui("Min Past Elections Voted:")}
                  </label>
                  <select
                    value={filters.minPastElectionsVoted || ""}
                    onChange={(e) => update({ minPastElectionsVoted: e.target.value })}
                    className="flex-1 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">{ui("Any Track Record")}</option>
                    <option value="1">{ui("1+ of last 5 elections")}</option>
                    <option value="2">{ui("2+ of last 5 elections")}</option>
                    <option value="3">{ui("3+ of last 5 elections (Habitual)")}</option>
                    <option value="4">{ui("4+ of last 5 elections")}</option>
                    <option value="5">{ui("5 of 5 elections")}</option>
                  </select>
                </div>
              </div>
            </div>
          </GroupSection>
        </div>

        {/* Sticky Drawer Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              {ui("Matching Voters:")}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono font-black">
              {matchingCount.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{ui("Reset All Filters")}</span>
            </button>

            <button
              type="button"
              onClick={handleApplyClick}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer transition-all"
            >
              <Check className="w-4 h-4" />
              <span>{ui("Apply Filters (")}{matchingCount.toLocaleString()})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function GroupSection({
  index,
  title,
  icon,
  activeCount,
  isOpen,
  onToggle,
  children,
}: {
  index: number;
  title: string;
  icon: React.ReactNode;
  activeCount: number;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between p-3 bg-slate-50/80 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="font-bold text-slate-800 dark:text-slate-200 text-xs truncate">
            {index}. {title}
          </span>
          {activeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shrink-0">
              {activeCount}
            </span>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>
      {isOpen && <div className="p-3.5 border-t border-slate-100 dark:border-slate-800">{children}</div>}
    </div>
  );
}
