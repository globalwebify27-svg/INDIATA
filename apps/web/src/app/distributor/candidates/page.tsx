"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Search,
  UserPlus,
  ExternalLink,
  LayoutGrid,
  List,
  Edit,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Phone,
  Mail,
} from "lucide-react";
import { DistributorLayout } from "../../../distributor/components/distributor-layout";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { mapDistributorCandidate } from "@/distributor/hooks/use-distributor-live-data";
import { candidateStore, CandidateProfile } from "../../../distributor/data/candidate-store";
import { EditCandidateModal } from "../../../distributor/components/edit-candidate-modal";
import { Badge } from "@rajtantra/ui/feedback";
import { apiFetch } from "@/lib/api-client";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const VALID_STATUS_FILTERS = ["ALL", "ACTIVE", "PENDING_APPROVAL", "EXPIRED", "SUSPENDED"] as const;
const VALID_ACCOUNT_TYPES = ["ALL", "SALE", "DEMO"] as const;

function CandidatesDirectoryContent() {
  const ui = useUiText("distributor");
  const searchParams = useSearchParams();
  const router = useRouter();

  const initialStatusParam = searchParams.get("status")?.toUpperCase() || "ALL";
  const initialAccountTypeParam = searchParams.get("accountType")?.toUpperCase() || "ALL";

  const [candidates, setCandidates] = useState<(ReturnType<typeof mapDistributorCandidate> & { images?: CandidateProfile["images"] })[]>([]);
  const [loadStatus, setLoadStatus] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(
    VALID_STATUS_FILTERS.includes(initialStatusParam as any) ? initialStatusParam : "ALL"
  );
  const [accountTypeFilter, setAccountTypeFilter] = useState<string>(
    VALID_ACCOUNT_TYPES.includes(initialAccountTypeParam as any) ? initialAccountTypeParam : "ALL"
  );
  const [partyFilter, setPartyFilter] = useState("ALL");
  const [electionFilter, setElectionFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;

  // Keep filters synced when URL query params change (e.g., navigating from Dashboard KPI cards)
  useEffect(() => {
    const statusParam = searchParams.get("status")?.toUpperCase() || "ALL";
    const accountTypeParam = searchParams.get("accountType")?.toUpperCase() || "ALL";
    setStatusFilter(VALID_STATUS_FILTERS.includes(statusParam as any) ? statusParam : "ALL");
    setAccountTypeFilter(VALID_ACCOUNT_TYPES.includes(accountTypeParam as any) ? accountTypeParam : "ALL");
    setCurrentPage(1);
  }, [searchParams]);

  // Selected candidate for Quick Edit Modal
  const [editingCandidate, setEditingCandidate] = useState<CandidateProfile | null>(null);

  // Subscribe to central candidate store + load live backend candidates
  const debouncedSearch = useDebouncedValue(searchTerm, 300);

  useEffect(() => {
    if (IS_DEV_PREVIEW) {
      const loadPreview = () => setCandidates(candidateStore.getAllCandidates());
      loadPreview();
      return candidateStore.subscribe(loadPreview);
    }

    const controller = new AbortController();
    const search = debouncedSearch.trim();
    setLoadStatus("Loading candidates?");
    async function loadCandidates() {
      try {
        const candidates = [];
        let page = 1;
        let totalPages = 1;
        do {
          const query = new URLSearchParams({ page: String(page), limit: "100" });
          if (search) query.set("search", search);
          const result = await apiFetch<{
            candidates: unknown[];
            meta: { totalPages: number };
          }>(`/distributor/candidates?${query}`, { signal: controller.signal });
          candidates.push(...result.data.candidates);
          totalPages = result.meta?.totalPages ?? totalPages;
          page++;
        } while (page <= totalPages);
        if (controller.signal.aborted) return;
        setCandidates(candidates.map((org) => mapDistributorCandidate(org, "")));
        setLoadStatus("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setCandidates([]);
        setLoadStatus(error instanceof Error ? error.message : "Unable to load candidates.");
      }
    }
    void loadCandidates();
    return () => controller.abort();
  }, [debouncedSearch]);

  // Unique parties for filter dropdown
  const uniqueParties = Array.from(new Set(candidates.map((c) => c.partyAcronym))).filter(Boolean);

  // Filtering candidates strictly assigned to this distributor
  const filteredCandidates = candidates.filter((cand) => {
    const q = debouncedSearch.toLowerCase().trim();
    const matchesSearch =
      !IS_DEV_PREVIEW || !q ||
      cand.name.toLowerCase().includes(q) ||
      (cand.marathiName && cand.marathiName.includes(debouncedSearch)) ||
      cand.mobile.includes(q) ||
      (cand.email && cand.email.toLowerCase().includes(q)) ||
      cand.constituency.toLowerCase().includes(q) ||
      cand.party.toLowerCase().includes(q);

    const matchesStatus =
      statusFilter === "ALL" || cand.status === statusFilter;
    const matchesAccountType =
      accountTypeFilter === "ALL" || cand.accountType.toUpperCase() === accountTypeFilter;
    const matchesParty =
      partyFilter === "ALL" || cand.partyAcronym === partyFilter;
    const matchesElection =
      electionFilter === "ALL" || cand.electionType === electionFilter;

    return matchesSearch && matchesStatus && matchesAccountType && matchesParty && matchesElection;
  });

  const hasActiveFilters =
    searchTerm.trim() !== "" ||
    statusFilter !== "ALL" ||
    accountTypeFilter !== "ALL" ||
    partyFilter !== "ALL" ||
    electionFilter !== "ALL";

  const handleClearFilters = () => {
    setSearchTerm("");
    setStatusFilter("ALL");
    setAccountTypeFilter("ALL");
    setPartyFilter("ALL");
    setElectionFilter("ALL");
    setCurrentPage(1);
    if (searchParams.toString()) {
      router.replace("/distributor/candidates");
    }
  };

  // Pagination calculation
  const totalItems = filteredCandidates.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedCandidates = filteredCandidates.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <DistributorLayout
      title={ui("Assigned Candidates Directory")}
      subtitle={ui("Manage, review, and configure electoral war rooms for candidates in your franchise")}
    >
      {loadStatus && <p role="status" className="mb-3 text-sm text-slate-600">{loadStatus}</p>}
      <div className="space-y-6">
        {/* Controls & Filter Header */}
        <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={ui("Search candidate name, mobile, email, constituency, party...")}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20 focus:border-[#1D61E0]"
            />
          </div>

          {/* Filter Dropdowns & View Mode */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20 cursor-pointer"
            >
              <option value="ALL">{ui("All Statuses")}</option>
              <option value="ACTIVE">{ui("Active")}</option>
              <option value="PENDING_APPROVAL">{ui("Pending Approval")}</option>
              <option value="EXPIRED">{ui("Expired")}</option>
              <option value="SUSPENDED">{ui("Suspended")}</option>
            </select>

            {/* Account Type Filter */}
            <select
              value={accountTypeFilter}
              onChange={(e) => {
                setAccountTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20 cursor-pointer"
            >
              <option value="ALL">{ui("All Account Types")}</option>
              <option value="SALE">{ui("Sale Accounts")}</option>
              <option value="DEMO">{ui("Demo Accounts")}</option>
            </select>

            {/* Party Filter */}
            <select
              value={partyFilter}
              onChange={(e) => {
                setPartyFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20 cursor-pointer"
            >
              <option value="ALL">{ui("All Parties")}</option>
              {uniqueParties.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            {/* Election Type Filter */}
            <select
              value={electionFilter}
              onChange={(e) => {
                setElectionFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-700 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]/20 cursor-pointer"
            >
              <option value="ALL">{ui("All Election Types")}</option>
              <option value="Vidhan Sabha">{ui("Vidhan Sabha")}</option>
              <option value="Municipal Corporation">{ui("Municipal Corporation")}</option>
              <option value="Zilla Parishad">{ui("Zilla Parishad")}</option>
              <option value="Lok Sabha">{ui("Lok Sabha")}</option>
            </select>

            {/* View Mode Toggle */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#1B2638] rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "table"
                    ? "bg-white dark:bg-[#243247] text-blue-600 dark:text-[#2087FE] shadow-sm"
                    : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white"
                }`}
                title={ui("Table View")}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white dark:bg-[#243247] text-blue-600 dark:text-[#2087FE] shadow-sm"
                    : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white"
                }`}
                title={ui("Grid Cards View")}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Add Candidate Shortcut */}
            <Link
              href="/distributor/candidates/new"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white shadow-premium-xs transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{ui("Add Candidate")}</span>
            </Link>
          </div>
        </div>

        {/* Candidate Count and Filter Indicators */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#94A3B8] px-1">
          <div className="flex items-center gap-3">
            <span>
              {ui("Showing")} <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{filteredCandidates.length}</span> {ui("of")}{" "}
              <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{candidates.length}</span> {ui("assigned candidates")}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-[11px] font-bold text-blue-600 dark:text-[#2087FE] hover:underline cursor-pointer"
              >
                {ui("Reset Filters")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>{ui("Active (")}{candidates.filter((c) => c.status === "ACTIVE").length})</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>{ui("Pending (")}{candidates.filter((c) => c.status === "PENDING_APPROVAL").length})</span>
            </span>
          </div>
        </div>

        {/* View Mode: Table */}
        {viewMode === "table" ? (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl border border-slate-200 dark:border-[#29364A] shadow-premium-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="candidate-table dark-theme-table w-full text-left text-xs text-slate-600 dark:text-[#94A3B8]">
                <thead className="bg-slate-50 dark:bg-[#111A28] text-slate-700 dark:text-[#94A3B8] font-bold border-b border-slate-200 dark:border-[#29364A]">
                  <tr>
                    <th className="px-5 py-3.5">{ui("Candidate Details")}</th>
                    <th className="px-4 py-3.5">{ui("Party & Symbol")}</th>
                    <th className="px-4 py-3.5">{ui("Contact Details")}</th>
                    <th className="px-4 py-3.5">{ui("State, District & Constituency")}</th>
                    <th className="px-4 py-3.5">{ui("Status & Registered")}</th>
                    <th className="px-5 py-3.5 text-right">{ui("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-transparent">
                  {paginatedCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                        {ui("No candidates match the selected filters.")}{" "}
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={handleClearFilters}
                            className="font-bold text-blue-600 dark:text-[#2087FE] hover:underline ml-1 cursor-pointer"
                          >
                            {ui("Reset Filters")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedCandidates.map((cand) => (
                    <tr
                      key={cand.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-[#202D40] transition-colors border-b border-slate-100 dark:border-white/[0.18] group"
                    >
                      {/* 1. Candidate Details with Photo */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-950/60 p-0.5 border border-slate-200 dark:border-[#29364A] shrink-0 overflow-hidden shadow-xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <LazyImage
                              src={cand.images?.profilePhotoUrl}
                              alt={cand.name}
                              className="w-full h-full object-cover rounded-xl"
                            />
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                              {cand.name}
                            </div>
                            <div className="text-[11px] text-amber-600 dark:text-amber-400 font-marathi font-medium">
                              {cand.marathiName}
                            </div>
                            <span className="font-mono text-[9.5px] text-slate-400">
                              {ui("ID:")} {cand.id}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* 2. Party & Symbol */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-white p-0.5 border border-slate-200 shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <LazyImage
                              src={cand.images?.partySymbolUrl}
                              alt="Party Symbol"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                              {cand.party}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {ui("Code:")} <span className="font-mono font-bold text-blue-600 dark:text-[#2087FE]">{cand.partyAcronym}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Contact Details */}
                      <td className="px-4 py-3.5 space-y-0.5">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-slate-800 dark:text-[#F8FAFC]">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{cand.mobile}</span>
                        </div>
                        {cand.email && (
                          <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                            <Mail className="w-3 h-3 text-slate-400" />
                            <span className="truncate max-w-[150px]">{cand.email}</span>
                          </div>
                        )}
                      </td>

                      {/* 4. Geography */}
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                          {cand.constituency}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{cand.district}, {cand.state}</span>
                        </div>
                        <span className="text-[9.5px] text-blue-600 dark:text-[#2087FE] font-bold">
                          {cand.electionType}
                        </span>
                      </td>

                      {/* 5. Status & Registration Date */}
                      <td className="px-4 py-3.5 space-y-1">
                        <div>
                          <Badge
                            variant={
                              cand.status === "ACTIVE"
                                ? "success"
                                : cand.status === "PENDING_APPROVAL"
                                ? "warning"
                                : "neutral"
                            }
                            size="sm"
                          >
                            {cand.status === "PENDING_APPROVAL" ? ui("Pending Approval") : cand.status.replace("_", " ")}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {ui("Reg:")} {cand.registrationDate || cand.createdDate}
                        </div>
                      </td>

                      {/* 6. Actions */}
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick Edit Basic Info */}
                          <button
                            type="button"
                            onClick={() => {
                              if (IS_DEV_PREVIEW) setEditingCandidate(candidateStore.getCandidateById(cand.id) ?? null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#243247] border border-slate-200 dark:border-[#3E4F68] transition cursor-pointer"
                            title={ui("Edit Candidate Information")}
                          >
                            <Edit className="w-3 h-3 text-blue-600 dark:text-[#2087FE]" />
                            <span>{ui("Edit")}</span>
                          </button>

                          {/* View Profile */}
                          <Link
                            href={`/distributor/candidates/${cand.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] transition shadow-sm"
                          >
                            <span>{ui("View Profile")}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                <span>
                  {ui("Page")} {currentPage} {ui("of")} {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] hover:bg-slate-100 dark:hover:bg-[#1B2638] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] hover:bg-slate-100 dark:hover:bg-[#1B2638] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* View Mode: Grid Cards */
          paginatedCandidates.length === 0 ? (
            <div className="bg-white dark:bg-[#151E2D] rounded-3xl border border-slate-200 dark:border-[#29364A] p-10 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
              {ui("No candidates match the selected filters.")}{" "}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="font-bold text-blue-600 dark:text-[#2087FE] hover:underline ml-1 cursor-pointer"
                >
                  {ui("Reset Filters")}
                </button>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {paginatedCandidates.map((cand) => (
              <div
                key={cand.id}
                className="bg-white dark:bg-[#151E2D] rounded-3xl border border-slate-200 dark:border-[#29364A] p-5 shadow-premium-xs hover:border-slate-300 dark:hover:border-[#3E4F68] transition flex flex-col justify-between overflow-hidden"
              >
                <div>
                  {/* Card Top: Photo & Status */}
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-13 h-13 rounded-2xl bg-blue-100 dark:bg-blue-950/60 p-0.5 border border-slate-200 dark:border-[#29364A] shrink-0 overflow-hidden shadow-xs">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <LazyImage
                          src={cand.images?.profilePhotoUrl}
                          alt={cand.name}
                          className="w-full h-full object-cover rounded-xl"
                        />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC]">
                          {cand.name}
                        </h4>
                        <p className="text-xs text-amber-600 dark:text-amber-400 font-marathi font-medium">
                          {cand.marathiName}
                        </p>
                        <span className="font-mono text-[9.5px] text-slate-400">
                          {cand.id}
                        </span>
                      </div>
                    </div>

                    <Badge
                      variant={
                        cand.status === "ACTIVE"
                          ? "success"
                          : cand.status === "PENDING_APPROVAL"
                          ? "warning"
                          : "neutral"
                      }
                      size="sm"
                    >
                      {cand.status === "PENDING_APPROVAL" ? ui("Pending Approval") : cand.status.replace("_", " ")}
                    </Badge>
                  </div>

                  {/* Card Data Attributes */}
                  <div className="space-y-2 py-3 border-y border-slate-100 dark:border-[#29364A] text-xs text-slate-600 dark:text-[#94A3B8]">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400">{ui("Party & Symbol:")}</span>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-[#F8FAFC]">
                        <div className="w-5 h-5 rounded bg-white p-0.5 border border-slate-200 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <LazyImage
                            src={cand.images?.partySymbolUrl}
                            alt="Symbol"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <span className="truncate max-w-[140px]">{cand.party}</span>
                      </div>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-400">{ui("Constituency:")}</span>
                      <span className="font-semibold text-slate-800 dark:text-[#F8FAFC] text-right">
                        {cand.constituency}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-400">{ui("District / State:")}</span>
                      <span className="text-slate-600 dark:text-[#94A3B8]">
                        {cand.district}, {cand.state}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-400">{ui("Contact:")}</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-[#F8FAFC]">
                        {cand.mobile}
                      </span>
                    </div>

                    {cand.email && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">{ui("Email:")}</span>
                        <span className="truncate max-w-[160px] text-slate-600 dark:text-[#94A3B8]">
                          {cand.email}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="mt-4 pt-2 flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (IS_DEV_PREVIEW) setEditingCandidate(candidateStore.getCandidateById(cand.id) ?? null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#243247] border border-slate-200 dark:border-[#3E4F68] transition cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5 text-blue-600 dark:text-[#2087FE]" />
                      <span>{ui("Edit")}</span>
                    </button>
                  </div>

                  <Link
                    href={`/distributor/candidates/${cand.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] transition shadow-premium-xs"
                  >
                    <span>{ui("View Profile")}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
          )
        )}
      </div>

      {/* Quick Edit Candidate Profile Modal */}
      {editingCandidate && (
        <EditCandidateModal
          isOpen={!!editingCandidate}
          candidate={editingCandidate}
          initialTab="personal"
          onClose={() => setEditingCandidate(null)}
          onSaved={() => {
            setEditingCandidate(null);
          }}
        />
      )}
    </DistributorLayout>
  );
}

export default function CandidatesDirectoryPage() {
  const ui = useUiText("distributor");
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">{ui("Loading candidates directory...")}</div>}>
      <CandidatesDirectoryContent />
    </Suspense>
  );
}
