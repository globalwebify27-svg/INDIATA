"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  SlidersHorizontal,
  Search,
  Download,
  X,
  Filter,
  MessageSquare,
  Send,
  FileSpreadsheet,
  FileText,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";
import { useToast } from "@/context/toast-context";
import {
  MOCK_SCOPED_VOTERS,
  MOCK_BOOTHS,
  MOCK_ACTIVITIES,
  MOCK_ISSUES,
} from "@/karyakarta/data/mock-karyakarta-data";
import {
  VoterRecord,
  FilterState,
  VOTER_CLASSIFICATION_META,
  normalizeIssueCategory,
} from "@/karyakarta/types/karyakarta.types";
import { ResultantVoterList } from "@/karyakarta/components/voters/resultant-voter-list";
import { AdvancedFilterDrawer } from "@/karyakarta/components/voters/advanced-filter-drawer";
import { CentralVoterProfile } from "@/karyakarta/components/voters/central-voter-profile";
import { IndividualSurveyModal } from "@/karyakarta/components/surveys/individual-survey-modal";
import { BulkSurveyModal } from "@/karyakarta/components/surveys/bulk-survey-modal";
import { FamilyTreeModal } from "@/karyakarta/components/voters/family-tree-modal";
import { VoterUpdateRequestModal } from "@/karyakarta/components/voters/voter-update-request-modal";
import {
  dispatchLowCrowdAlert,
  exportKaryakartaVotersReport,
  partitionVotersByMobile,
  buildWhatsAppRedirectUrl,
  normalizeIndianMobile10,
  LowCrowdAlertResult,
} from "@/karyakarta/utils/whatsapp-alerts";
import { apiFetch } from "@/lib/api-client";
import { useVoterFacets } from "@/lib/voter-facets";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { mapDbVoterToRecord } from "@/karyakarta/utils/map-db-voter";

const INITIAL_FILTERS: FilterState = {
  searchQuery: "",
  assemblySegment: "all",
  boothNumber: "all",
  boothNumbers: [],
  prabhaag: "",
  prabhaags: [],
  ward: "",
  village: "",
  serialNo: "",
  serialFrom: "",
  serialTo: "",
  houseNo: "",
  addressQuery: "",
  rollVerificationStatus: "all",
  classification: "all",
  classifications: [],
  kutumbPramukhFilter: "all",
  minFamilyVotes: "",
  isImportant: null,
  isFavourite: null,
  isVerifiedCheck: null,
  visitedStatus: "all",
  surveyStatus: "all",
  surveyorId: "",
  minSupportScore: 1,
  maxSupportScore: 10,
  gender: "all",
  minAge: "",
  maxAge: "",
  bloodGroups: [],
  qualifications: [],
  caste: "",
  castes: [],
  deceasedStatus: "living",
  mobileStatus: "all",
  emailStatus: "all",
  migrationStatus: "all",
  employmentStatuses: [],
  occupation: "",
  incomeTier: "all",
  scheme: "",
  schemes: [],
  communityGroup: "",
  communityAssociation: "all",
  ticketStatus: "all",
  grievanceCategories: [],
  ticketPriority: "all",
  officeInteraction: "all",
  officeFollowUpDate: "",
  votedStatus: "all",
  slipDeliveryStatus: "all",
  historicalElections: [],
  minPastElectionsVoted: "",
};

export default function AdvancedSearchPage() {
  const ui = useUiText("karyakarta");
  const { user, assignedBooths } = useKaryakartaAuth();
  const { showToast } = useToast();

  const [allVoterRecords, setAllVoterRecords] = useState<VoterRecord[]>(IS_DEV_PREVIEW ? MOCK_SCOPED_VOTERS : []);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sort, setSort] = useState({ field: "epicId", order: "asc" });
  const [matches, setMatches] = useState(0);
  const settledFilters = useDebouncedValue(filters, 350);
  const [searchStatus, setSearchStatus] = useState("");
  const facets = useVoterFacets(JSON.stringify([user?.id, user?.organizationId, assignedBooths]));
  const liveBooths = useMemo(() => IS_DEV_PREVIEW ? MOCK_BOOTHS : facets.booths.map(item => ({
    id: item.name, boothNumber: item.name, boothName: item.name, totalVoters: item.count,
  })), [facets]);
  const [liveIssues, setLiveIssues] = useState(IS_DEV_PREVIEW ? MOCK_ISSUES : []);
  const activities = IS_DEV_PREVIEW ? MOCK_ACTIVITIES : [];
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  // Selected rows synced from ResultantVoterList
  const [selectedRows, setSelectedRows] = useState<VoterRecord[]>([]);

  // Bulk Action feedback & confirmations
  const [bulkLowCrowdTargets, setBulkLowCrowdTargets] = useState<VoterRecord[]>([]);
  const [isSendingAlert, setIsSendingAlert] = useState(false);
  const [alertBanner, setAlertBanner] = useState<LowCrowdAlertResult | null>(null);

  // Modals state
  const [activeProfileVoter, setActiveProfileVoter] = useState<VoterRecord | null>(null);
  const [surveyVoter, setSurveyVoter] = useState<VoterRecord | null>(null);
  const [bulkSurveyVoters, setBulkSurveyVoters] = useState<VoterRecord[]>([]);
  const [familyTreeId, setFamilyTreeId] = useState<string | null>(null);
  const [updateRequestVoter, setUpdateRequestVoter] = useState<VoterRecord | null>(null);

  // Build backend query params from the 7-group filters (omitting caste for Karyakarta RBAC)
  const syncVotersFromBackend = useCallback(async (currentFilters: FilterState, signal: AbortSignal) => {
    setSearchStatus("Loading voters?");
    try {
      const params = new URLSearchParams({ limit: String(limit), page: String(page), sortBy: sort.field, sortOrder: sort.order });
      for (const [key, value] of Object.entries({
        boothNumber: currentFilters.boothNumber?.replace(/^#/, ""), ward: currentFilters.ward,
        village: currentFilters.village, prabhaag: currentFilters.prabhaag, scheme: currentFilters.scheme,
        houseNo: currentFilters.houseNo, classification: currentFilters.classification,
      })) if (value && value !== "all") params.set(key, value);
      if (currentFilters.serialNo) { params.set("serialFrom", currentFilters.serialNo); params.set("serialTo", currentFilters.serialNo); }
      if (currentFilters.visitedStatus !== "all") params.set("isVisited", String(currentFilters.visitedStatus === "visited"));
      if (currentFilters.isVerifiedCheck) params.set("rollVerificationStatus", "FINAL_VERIFIED");
      if (currentFilters.deceasedStatus && currentFilters.deceasedStatus !== "all") params.set("isDeceased", String(currentFilters.deceasedStatus === "deceased"));
      if (currentFilters.communityAssociation && currentFilters.communityAssociation !== "all") params.set("hasCommunity", String(currentFilters.communityAssociation === "associated"));
      if (currentFilters.searchQuery.trim()) params.set(/^[a-z]{3}\d{3,}$/i.test(currentFilters.searchQuery.trim()) ? "epicId" : "q", currentFilters.searchQuery.trim());
      if (currentFilters.assemblySegment && currentFilters.assemblySegment !== "all") {
        params.set("assemblySegment", currentFilters.assemblySegment);
      }
      if ((currentFilters.prabhaags?.length || 0) > 0) {
        params.set("prabhaags", currentFilters.prabhaags!.join(","));
      }
      if ((currentFilters.boothNumbers?.length || 0) > 0) {
        params.set("boothNumbers", currentFilters.boothNumbers!.map(value => value.replace(/^#/, "")).join(","));
      }
      if (currentFilters.serialFrom) params.set("serialFrom", currentFilters.serialFrom);
      if (currentFilters.serialTo) params.set("serialTo", currentFilters.serialTo);
      if (currentFilters.addressQuery?.trim()) params.set("address", currentFilters.addressQuery.trim());
      if (currentFilters.rollVerificationStatus && currentFilters.rollVerificationStatus !== "all") {
        params.set("rollVerificationStatus", currentFilters.rollVerificationStatus);
      }
      if ((currentFilters.classifications?.length || 0) > 0) {
        params.set("classifications", currentFilters.classifications!.join(","));
      }
      if (currentFilters.kutumbPramukhFilter && currentFilters.kutumbPramukhFilter !== "all") {
        params.set("kutumbPramukhFilter", currentFilters.kutumbPramukhFilter.toUpperCase());
      }
      if (currentFilters.minFamilyVotes) params.set("minFamilyVotes", currentFilters.minFamilyVotes);
      if (currentFilters.isImportant !== null) params.set("isImportant", String(currentFilters.isImportant));
      if (currentFilters.isFavourite !== null) params.set("isFavourite", String(currentFilters.isFavourite));
      if (currentFilters.surveyStatus && currentFilters.surveyStatus !== "all") {
        params.set("surveyStatus", currentFilters.surveyStatus.toUpperCase());
      }
      if (currentFilters.surveyorId) params.set("assignedKaryakartaId", currentFilters.surveyorId);
      if ((currentFilters.minSupportScore ?? 1) > 1) {
        params.set("minSupportScore", String(currentFilters.minSupportScore));
      }
      if ((currentFilters.maxSupportScore ?? 10) < 10) {
        params.set("maxSupportScore", String(currentFilters.maxSupportScore));
      }
      if (currentFilters.gender !== "all") {
        params.set("gender", currentFilters.gender === "M" ? "MALE" : currentFilters.gender === "F" ? "FEMALE" : "OTHER");
      }
      if (currentFilters.minAge) params.set("minAge", currentFilters.minAge);
      if (currentFilters.maxAge) params.set("maxAge", currentFilters.maxAge);
      if ((currentFilters.bloodGroups?.length || 0) > 0) {
        params.set("bloodGroups", currentFilters.bloodGroups!.join(","));
      }
      if ((currentFilters.qualifications?.length || 0) > 0) {
        params.set("qualifications", currentFilters.qualifications!.join(","));
      }
      if (currentFilters.mobileStatus === "available") params.set("hasMobile", "true");
      if (currentFilters.mobileStatus === "unavailable") params.set("hasMobile", "false");
      if (currentFilters.mobileStatus === "alternate") params.set("hasAlternatePhone", "true");
      if (currentFilters.emailStatus === "has_email") params.set("hasEmail", "true");
      if (currentFilters.emailStatus === "no_email") params.set("hasEmail", "false");
      if (currentFilters.migrationStatus === "outstation") params.set("isOutside", "true");
      if (currentFilters.migrationStatus === "local") params.set("isOutside", "false");
      if ((currentFilters.employmentStatuses?.length || 0) > 0) {
        params.set("employmentStatuses", currentFilters.employmentStatuses!.join(","));
      }
      if (currentFilters.occupation) params.set("occupation", currentFilters.occupation);
      if (currentFilters.incomeTier && currentFilters.incomeTier !== "all") {
        params.set("incomeTier", currentFilters.incomeTier);
      }
      if ((currentFilters.schemes?.length || 0) > 0) {
        params.set("schemes", currentFilters.schemes!.join(","));
      }
      if (currentFilters.communityGroup) params.set("communityGroups", currentFilters.communityGroup);
      if (currentFilters.ticketStatus && currentFilters.ticketStatus !== "all") {
        params.set("ticketStatus", currentFilters.ticketStatus.toUpperCase());
      }
      if ((currentFilters.grievanceCategories?.length || 0) > 0) {
        params.set("grievanceCategories", currentFilters.grievanceCategories!.join(","));
      }
      if (currentFilters.ticketPriority && currentFilters.ticketPriority !== "all") {
        params.set("ticketPriority", currentFilters.ticketPriority);
      }
      if (currentFilters.officeInteraction && currentFilters.officeInteraction !== "all") {
        if (currentFilters.officeInteraction === "follow_up") params.set("followUp", "true");
        else params.set(
          "officeVisited",
          currentFilters.officeInteraction === "never" ? "NEVER" : "VISITED"
        );
      }
      if (currentFilters.officeFollowUpDate) {
        params.set("officeFollowUpDate", currentFilters.officeFollowUpDate);
      }
      if (currentFilters.votedStatus === "voted") params.set("isVoted", "true");
      if (currentFilters.votedStatus === "non_voted") params.set("isVoted", "false");
      if (currentFilters.slipDeliveryStatus && currentFilters.slipDeliveryStatus !== "all") {
        params.set("slipDeliveryStatus", ({ delivered_whatsapp: "WHATSAPP_DELIVERED", pending: "NOT_DELIVERED", printed: "PRINTED" })[currentFilters.slipDeliveryStatus]);
      }
      if ((currentFilters.historicalElections?.length || 0) > 0) {
        params.set("historicalElections", currentFilters.historicalElections!.join(","));
      }
      if (currentFilters.minPastElectionsVoted) {
        params.set("minPastElectionsVoted", currentFilters.minPastElectionsVoted);
      }

      const res = await apiFetch<{ voters: any[] }>(`/voters?${params}`, { signal });
      if (signal.aborted) return;
      setMatches(res.meta?.totalRecords ?? 0);
      if (res.meta && page > Math.max(1, res.meta.totalPages)) setPage(Math.max(1, res.meta.totalPages));
      setAllVoterRecords(res.data.voters.map(mapDbVoterToRecord));
      setSearchStatus("");
    } catch (error) {
      if (signal.aborted) return;
      setMatches(0);
      setAllVoterRecords([]);
      setSearchStatus(error instanceof Error ? error.message : "Unable to load voters.");
    }
  }, [limit, page, sort]);

  useEffect(() => { setPage(1); }, [settledFilters, limit, sort]);

  useEffect(() => {
    if (IS_DEV_PREVIEW) return;
    const controller = new AbortController();
    void syncVotersFromBackend(settledFilters, controller.signal);
    return () => controller.abort();
  }, [settledFilters, syncVotersFromBackend]);

  useEffect(() => {
    if (IS_DEV_PREVIEW) return;
    const controller = new AbortController();
    const { signal } = controller;

    void apiFetch<any>("/tickets?limit=100", { signal })
      .then(({ data }) => { if (!signal.aborted) setLiveIssues(data.tickets ?? data); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const issuesByVoterId = useMemo(() => {
    const map = new Map<string, typeof MOCK_ISSUES>();
    liveIssues.forEach((iss) => {
      if (!iss.voterId) return;
      const list = map.get(iss.voterId) || [];
      list.push(iss);
      map.set(iss.voterId, list);
    });
    return map;
  }, [liveIssues]);

  // Scoped base voters
  const scopedBaseVoters = useMemo(() => {
    if (!assignedBooths || assignedBooths.length === 0) return allVoterRecords;
    const normalized = new Set(assignedBooths.map((b) => String(b).replace(/^#/, "").trim()));
    return allVoterRecords.filter((v) =>
      normalized.has(String(v.boothNumber).replace(/^#/, "").trim())
    );
  }, [assignedBooths, allVoterRecords]);

  // Scoped booths
  const scopedBooths = useMemo(() => {
    if (!assignedBooths || assignedBooths.length === 0) return liveBooths;
    const normalized = new Set(assignedBooths.map((b) => String(b).replace(/^#/, "").trim()));
    return liveBooths.filter((b) =>
      normalized.has(String(b.boothNumber).replace(/^#/, "").trim())
    );
  }, [assignedBooths, liveBooths]);

  // 7-Group client-side filtering (matches all fields uniformly)
  const filteredVoters = useMemo(() => {
    if (!IS_DEV_PREVIEW) return scopedBaseVoters;
    return scopedBaseVoters.filter((voter) => {
      // GROUP 1: Electoral Roll & Booth Identification
      if (IS_DEV_PREVIEW && settledFilters.searchQuery.trim()) {
        const q = settledFilters.searchQuery.toLowerCase().trim();
        const mName = voter.name.toLowerCase().includes(q);
        const mMr = voter.marathiName.toLowerCase().includes(q);
        const mRel = voter.relativeName.toLowerCase().includes(q);
        const mEpic = voter.epicId.toLowerCase().includes(q);
        const mPhone = voter.phone ? voter.phone.includes(q) : false;
        const mHouse = voter.houseNo.toLowerCase().includes(q);
        if (!mName && !mMr && !mRel && !mEpic && !mPhone && !mHouse) return false;
      }
      if ((filters.prabhaags?.length || 0) > 0) {
        const matchPrabhaag = filters.prabhaags!.some((p) =>
          voter.prabhaag.toLowerCase().includes(p.toLowerCase()) ||
          voter.ward.toLowerCase().includes(p.toLowerCase())
        );
        if (!matchPrabhaag) return false;
      }
      if ((filters.boothNumbers?.length || 0) > 0) {
        const cleanSet = new Set(filters.boothNumbers!.map((b) => b.replace(/^#/, "").trim()));
        if (!cleanSet.has(voter.boothNumber.replace(/^#/, "").trim())) return false;
      } else if (filters.boothNumber !== "all" && voter.boothNumber !== filters.boothNumber) {
        return false;
      }
      if (filters.serialFrom && (!voter.serialNumber || voter.serialNumber < Number(filters.serialFrom))) {
        return false;
      }
      if (filters.serialTo && (!voter.serialNumber || voter.serialNumber > Number(filters.serialTo))) {
        return false;
      }
      if (filters.serialNo && filters.serialNo.trim()) {
        const srStr = voter.serialNumber ? String(voter.serialNumber) : "";
        if (!srStr.includes(filters.serialNo.trim())) return false;
      }
      const addrQ = (filters.addressQuery ?? filters.houseNo ?? "").trim().toLowerCase();
      if (addrQ) {
        const matchAddr =
          voter.houseNo.toLowerCase().includes(addrQ) ||
          voter.address.toLowerCase().includes(addrQ);
        if (!matchAddr) return false;
      }
      if (
        filters.rollVerificationStatus &&
        filters.rollVerificationStatus !== "all" &&
        (voter.rollVerificationStatus || "FINAL_VERIFIED") !== filters.rollVerificationStatus
      ) {
        return false;
      }

      // GROUP 2: Political Sentiment & Priority Flags
      if ((filters.classifications?.length || 0) > 0) {
        const clsList = filters.classifications!;
        const matchesSpectrum = clsList.includes(voter.classification);
        const matchesUnclassified = clsList.includes("UNCLASSIFIED") && !voter.isVisited;
        if (!matchesSpectrum && !matchesUnclassified) return false;
      } else if (filters.classification !== "all" && voter.classification !== filters.classification) {
        return false;
      }
      if (filters.kutumbPramukhFilter === "only" && !voter.familyHead) return false;
      if (filters.kutumbPramukhFilter === "non_head" && voter.familyHead) return false;
      if (
        filters.minFamilyVotes &&
        voter.familyMembersCount < Number(filters.minFamilyVotes)
      ) {
        return false;
      }
      if (filters.isImportant !== null && voter.isImportant !== filters.isImportant) return false;
      if (filters.isFavourite !== null && voter.isFavourite !== filters.isFavourite) return false;
      if (filters.isVerifiedCheck === true && voter.rollVerificationStatus !== "FINAL_VERIFIED") {
        return false;
      }
      if (filters.visitedStatus === "visited" && !voter.isVisited) return false;
      if (filters.visitedStatus === "not_visited" && voter.isVisited) return false;
      if (filters.surveyorId && voter.assignedKaryakartaId !== filters.surveyorId) return false;
      if (
        (filters.minSupportScore && filters.minSupportScore > 1) ||
        (filters.maxSupportScore && filters.maxSupportScore < 10)
      ) {
        const score =
          voter.supportScore ??
          (voter.classification === "STRONG_SUPPORTER"
            ? 9
            : voter.classification === "LEANING_SUPPORTER"
            ? 7
            : voter.classification === "NEUTRAL"
            ? 5
            : voter.classification === "LEANING_OPPOSITION"
            ? 3
            : 2);
        if (filters.minSupportScore && score < filters.minSupportScore) return false;
        if (filters.maxSupportScore && score > filters.maxSupportScore) return false;
      }

      // GROUP 3: Demographics & Personal Profile
      if (filters.gender !== "all" && voter.gender !== filters.gender) return false;
      if (filters.minAge && voter.age < Number(filters.minAge)) return false;
      if (filters.maxAge && voter.age > Number(filters.maxAge)) return false;
      if ((filters.bloodGroups?.length || 0) > 0) {
        if (!voter.bloodGroup || !filters.bloodGroups!.includes(voter.bloodGroup)) return false;
      }
      if ((filters.qualifications?.length || 0) > 0) {
        if (!filters.qualifications!.some((q) => voter.qualification.toLowerCase().includes(q.toLowerCase()))) {
          return false;
        }
      }
      if (filters.deceasedStatus === "living" && voter.isDeceased) return false;
      if (filters.deceasedStatus === "deceased" && !voter.isDeceased) return false;

      // GROUP 4: Contact Reachability & Outstation Status
      if (filters.mobileStatus === "available" && !normalizeIndianMobile10(voter.phone)) return false;
      if (filters.mobileStatus === "unavailable" && Boolean(normalizeIndianMobile10(voter.phone))) return false;
      if (filters.mobileStatus === "alternate" && !voter.alternatePhone) return false;
      if (filters.emailStatus === "has_email" && !voter.email) return false;
      if (filters.emailStatus === "no_email" && Boolean(voter.email)) return false;
      if (filters.migrationStatus === "local" && voter.isOutside) return false;
      if (filters.migrationStatus === "outstation" && !voter.isOutside) return false;

      // GROUP 5: Socio-Economic, Welfare Schemes & Stakeholder Groups
      if ((filters.employmentStatuses?.length || 0) > 0) {
        if (!voter.employmentStatus || !filters.employmentStatuses!.includes(voter.employmentStatus)) {
          return false;
        }
      }
      if (filters.occupation && voter.occupation !== filters.occupation) return false;
      if (
        filters.incomeTier &&
        filters.incomeTier !== "all" &&
        voter.incomeTier !== filters.incomeTier
      ) {
        return false;
      }
      if ((filters.schemes?.length || 0) > 0) {
        if (!filters.schemes!.some((s) => voter.scheme.toLowerCase().includes(s.toLowerCase()))) {
          return false;
        }
      } else if (filters.scheme && !voter.scheme.toLowerCase().includes(filters.scheme.toLowerCase())) {
        return false;
      }
      if (filters.communityAssociation === "associated" && !voter.communityGroup) return false;
      if (filters.communityAssociation === "not_associated" && Boolean(voter.communityGroup)) return false;
      if (filters.communityGroup && voter.communityGroup !== filters.communityGroup) return false;

      // GROUP 6: Grievances, Tickets & Office Interactions
      const voterIssues = issuesByVoterId.get(voter.id) || [];
      if (filters.ticketStatus === "open") {
        const hasOpen = voterIssues.some(
          (i) => i.status !== "RESOLVED" && i.status !== "CLOSED"
        );
        if (!hasOpen) return false;
      } else if (filters.ticketStatus === "resolved") {
        const hasResolved = voterIssues.some(
          (i) => i.status === "RESOLVED" || i.status === "CLOSED"
        );
        if (!hasResolved) return false;
      } else if (filters.ticketStatus === "none" && voterIssues.length > 0) {
        return false;
      }
      if ((filters.grievanceCategories?.length || 0) > 0) {
        const catSet = new Set(filters.grievanceCategories);
        const matchesCat = voterIssues.some((i) =>
          catSet.has(normalizeIssueCategory(i.category))
        );
        if (!matchesCat) return false;
      }
      if (filters.ticketPriority && filters.ticketPriority !== "all") {
        if (!voterIssues.some((i) => i.priority === filters.ticketPriority)) return false;
      }
      if (filters.officeInteraction === "visited" && (voter.officeInteractionCount ?? 0) === 0 && !voter.lastOfficeVisitAt) {
        return false;
      }
      if (filters.officeInteraction === "never" && ((voter.officeInteractionCount ?? 0) > 0 || Boolean(voter.lastOfficeVisitAt))) {
        return false;
      }
      if (filters.officeInteraction === "follow_up") {
        if (!voter.nextOfficeFollowUpAt) return false;
        if (
          filters.officeFollowUpDate &&
          !voter.nextOfficeFollowUpAt.startsWith(filters.officeFollowUpDate)
        ) {
          return false;
        }
      }

      // GROUP 7: Polling Day Turnout, Slips & Voting History
      const hasVoted = Boolean(voter.hasVoted ?? voter.isVoted);
      if (filters.votedStatus === "voted" && !hasVoted) return false;
      if (filters.votedStatus === "non_voted" && hasVoted) return false;

      if (
        (filters.historicalElections?.length || 0) > 0 ||
        Boolean(filters.minPastElectionsVoted)
      ) {
        let histMap: Record<string, boolean> = {};
        if (voter.historicalTurnoutJson) {
          try {
            histMap = JSON.parse(voter.historicalTurnoutJson);
          } catch {
            histMap = {};
          }
        }
        if ((filters.historicalElections?.length || 0) > 0) {
          const matchedEl = filters.historicalElections!.some((el) => Boolean(histMap[el]));
          if (!matchedEl) return false;
        }
        if (filters.minPastElectionsVoted) {
          const count = Object.values(histMap).filter(Boolean).length;
          if (count < Number(filters.minPastElectionsVoted)) return false;
        }
      }

      return true;
    });
  }, [scopedBaseVoters, filters, issuesByVoterId, settledFilters.searchQuery]);

  const handleUpdateVoter = (updated: VoterRecord) => {
    setAllVoterRecords((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    if (activeProfileVoter && activeProfileVoter.id === updated.id) {
      setActiveProfileVoter(updated);
    }
  };

  const handleBulkUpdate = (updatedList: VoterRecord[]) => {
    const map = new Map(updatedList.map((u) => [u.id, u]));
    setAllVoterRecords((prev) => prev.map((v) => (map.has(v.id) ? map.get(v.id)! : v)));
  };

  const handleToggleImportant = (voterId: string) => {
    setAllVoterRecords((prev) =>
      prev.map((v) => (v.id === voterId ? { ...v, isImportant: !v.isImportant } : v))
    );
  };

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (filters.searchQuery.trim()) parts.push(`Search: "${filters.searchQuery}"`);
    if ((filters.boothNumbers?.length || 0) > 0) parts.push(`Booths: ${filters.boothNumbers!.join(", ")}`);
    if ((filters.classifications?.length || 0) > 0) {
      parts.push(`Sentiment: ${filters.classifications!.join(", ")}`);
    }
    if (filters.kutumbPramukhFilter && filters.kutumbPramukhFilter !== "all") {
      parts.push(`Kutumb Pramukh: ${filters.kutumbPramukhFilter}`);
    }
    if (filters.gender !== "all") parts.push(`Gender: ${filters.gender}`);
    if (filters.minAge || filters.maxAge) {
      parts.push(`Age: ${filters.minAge || "18"}-${filters.maxAge || "110"}`);
    }
    if (filters.votedStatus !== "all") parts.push(`Turnout: ${filters.votedStatus}`);
    return parts.length > 0 ? parts.join(" | ") : "All Assigned Booths";
  }, [filters]);

  const handleExportFormat = (format: "CSV" | "EXCEL" | "PDF") => {
    const dataset = selectedRows.length > 0 ? selectedRows : filteredVoters;
    const filename = exportKaryakartaVotersReport(
      dataset,
      format,
      `Advanced_Filtered_Voters_${user?.id || "Karyakarta"}`,
      activeFilterSummary,
      { allowCaste: false }
    );
    setIsExportMenuOpen(false);
    showToast(
      "success",
      ui("Export Downloaded"),
      ui("Exported") + " " + String(dataset.length) + " " + ui("voter(s) to") + " " + String(filename) + " " + ui("(Caste field omitted per RBAC).")
    );
  };

  // Bulk Action: Low Crowd Alert (Flow A vs Flow B)
  const handleBulkLowCrowdAlert = async (targets: VoterRecord[]) => {
    if (targets.length === 0) return;
    if (targets.length === 1) {
      setIsSendingAlert(true);
      const res = await dispatchLowCrowdAlert(targets, "ONE_ON_ONE");
      setIsSendingAlert(false);
      setAlertBanner(res);
      if (res.skippedMissingMobile > 0) {
        showToast("warning", ui("Missing Mobile"), ui("1 voter skipped due to missing mobile number."));
      } else {
        showToast(
          "success",
          ui("WhatsApp Redirect Opened"),
          ui("Opened 1-on-1 WhatsApp alert for") + " " + String(targets[0]!.name) + "."
        );
      }
      return;
    }
    setBulkLowCrowdTargets(targets);
  };

  const confirmBulkLowCrowdDispatch = async () => {
    if (bulkLowCrowdTargets.length === 0) return;
    setIsSendingAlert(true);
    const res = await dispatchLowCrowdAlert(bulkLowCrowdTargets, "BULK_API");
    setIsSendingAlert(false);
    setBulkLowCrowdTargets([]);
    setAlertBanner(res);

    if (res.confirmed && res.sentCount > 0) {
      showToast(
        "success",
        ui("Low Crowd Alerts Sent"),
        ui("Confirmed delivery to") + " " + String(res.sentCount) + " " + ui("voter(s).") + String(res.skippedMissingMobile > 0
            ? ` ${res.skippedMissingMobile} voter(s) skipped due to missing mobile number.`
            : "")
      );
    } else {
      showToast(
        "error",
        ui("WhatsApp Business API Not Confirmed"),
        res.errors[0] || "Delivery failed or provider unconfigured."
      );
    }
  };

  // Bulk Action: Send Digital Voter Slips via WhatsApp
  const handleBulkSendSlipsWhatsApp = (targets: VoterRecord[]) => {
    if (targets.length === 0) return;
    const { eligible, skipped } = partitionVotersByMobile(targets);
    if (eligible.length === 0) {
      showToast(
        "warning",
        ui("Missing Mobile Numbers"),
        String(skipped.length) + " " + ui("voter(s) skipped due to missing mobile number.")
      );
      return;
    }

    if (targets.length === 1 && eligible[0]) {
      const v = eligible[0].voter;
      const d10 = normalizeIndianMobile10(v.phone);
      if (d10) {
        const msg = `Namaskar ${v.name} ji, your Digital Voter Slip: EPIC ${v.epicId}, Booth ${v.boothNumber} (${v.boothName}).`;
        window.open(buildWhatsAppRedirectUrl(d10, msg), "_blank", "noopener,noreferrer");
      }
      showToast("success", ui("Digital Slip WhatsApp Opened"), ui("Prepared slip for") + " " + String(v.name) + ".");
      return;
    }

    showToast(
      "warning",
      ui("WhatsApp Business API Required for Bulk Slips"),
      String(eligible.length) + " " + ui("voter(s) queued; connect Meta WhatsApp Business API credentials for confirmed multi-voter slip dispatch.") + String(skipped.length > 0 ? ` ${skipped.length} voter(s) skipped due to missing mobile number.` : "")
    );
  };

  // Build active filter badges list across all 7 groups
  const activeChips = useMemo(() => {
    const list: { id: string; label: string; onRemove: () => void }[] = [];
    if (filters.gender !== "all") {
      list.push({
        id: "gender",
        label: `Gender: ${filters.gender}`,
        onRemove: () => setFilters((f) => ({ ...f, gender: "all" })),
      });
    }
    if (filters.minAge || filters.maxAge) {
      list.push({
        id: "age",
        label: `Age: ${filters.minAge || "18"}–${filters.maxAge || "110"}`,
        onRemove: () => setFilters((f) => ({ ...f, minAge: "", maxAge: "" })),
      });
    }
    (filters.boothNumbers || []).forEach((b) => {
      list.push({
        id: `booth_${b}`,
        label: `Booth ${b}`,
        onRemove: () =>
          setFilters((f) => ({
            ...f,
            boothNumbers: (f.boothNumbers || []).filter((x) => x !== b),
          })),
      });
    });
    (filters.prabhaags || []).forEach((p) => {
      list.push({
        id: `prabhaag_${p}`,
        label: p,
        onRemove: () =>
          setFilters((f) => ({
            ...f,
            prabhaags: (f.prabhaags || []).filter((x) => x !== p),
          })),
      });
    });
    (filters.classifications || []).forEach((cls) => {
      const label =
        cls === "UNCLASSIFIED"
          ? "Unclassified"
          : VOTER_CLASSIFICATION_META[cls as keyof typeof VOTER_CLASSIFICATION_META]?.label || cls;
      list.push({
        id: `cls_${cls}`,
        label: `Sentiment: ${label}`,
        onRemove: () =>
          setFilters((f) => ({
            ...f,
            classifications: (f.classifications || []).filter((x) => x !== cls),
          })),
      });
    });
    if (filters.kutumbPramukhFilter && filters.kutumbPramukhFilter !== "all") {
      list.push({
        id: "kutumb",
        label:
          filters.kutumbPramukhFilter === "only" ? "★ Kutumb Pramukh Only" : "Non-Head Members",
        onRemove: () => setFilters((f) => ({ ...f, kutumbPramukhFilter: "all" })),
      });
    }
    if (filters.visitedStatus !== "all") {
      list.push({
        id: "visited",
        label: filters.visitedStatus === "visited" ? "Survey Completed" : "Survey Pending",
        onRemove: () => setFilters((f) => ({ ...f, visitedStatus: "all", surveyStatus: "all" })),
      });
    }
    if (filters.mobileStatus !== "all") {
      list.push({
        id: "mobile",
        label: `Mobile: ${filters.mobileStatus}`,
        onRemove: () => setFilters((f) => ({ ...f, mobileStatus: "all" })),
      });
    }
    if (filters.votedStatus !== "all") {
      list.push({
        id: "voted",
        label: filters.votedStatus === "voted" ? "Voted" : "Remaining Unvoted",
        onRemove: () => setFilters((f) => ({ ...f, votedStatus: "all" })),
      });
    }
    if (filters.ticketStatus && filters.ticketStatus !== "all") {
      list.push({
        id: "ticket",
        label: `Ticket: ${filters.ticketStatus}`,
        onRemove: () => setFilters((f) => ({ ...f, ticketStatus: "all" })),
      });
    }
    if (filters.isImportant !== null) {
      list.push({
        id: "important",
        label: filters.isImportant ? "★ Starred" : "Unstarred",
        onRemove: () => setFilters((f) => ({ ...f, isImportant: null })),
      });
    }
    return list;
  }, [filters]);

  return (
    <div className="space-y-5">
      {searchStatus && <p role="status" className="text-sm">{searchStatus}</p>}
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <SlidersHorizontal className="w-6 h-6 text-[#2087FE]" />
            <span>{ui("Advanced Search & 7-Group Filter")}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {ui("Combine roll identity, 5-point sentiment, Kutumb Pramukh, demographics, schemes, grievances, and polling history.")}
          </p>
        </div>

        <div className="flex items-center gap-2 relative">
          {/* Export Filtered List Dropdown (CSV / Excel / PDF) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              disabled={filteredVoters.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {ui("Export")} {selectedRows.length > 0 ? `(${selectedRows.length})` : ui("Filtered List")}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {isExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-30 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleExportFormat("CSV")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span>{ui("Download CSV (.csv)")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportFormat("EXCEL")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{ui("Download Excel (.xls)")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportFormat("PDF")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  <span>{ui("Download PDF (.pdf)")}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold text-xs shadow-md shadow-blue-600/20 cursor-pointer transition-all"
          >
            <Filter className="w-4 h-4" />
            <span>{ui("Open 7-Group Filters")}</span>
            {activeChips.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-mono">
                {activeChips.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* LOW CROWD ALERT / PROVIDER FEEDBACK BANNER */}
      {alertBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
            alertBanner.confirmed || alertBanner.status === "REDIRECTED"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {alertBanner.confirmed || alertBanner.status === "REDIRECTED" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div className="font-bold">
                {alertBanner.status === "REDIRECTED"
                  ? ui("1-on-1 WhatsApp Alert Redirected")
                  : alertBanner.confirmed
                  ? `Bulk WhatsApp Alert Sent (${alertBanner.sentCount}/${alertBanner.eligibleCount})`
                  : ui("Bulk WhatsApp Business API Not Confirmed")}
              </div>
              {alertBanner.errors.map((err, idx) => (
                <div key={idx} className="text-[11px]">
                  {err}
                </div>
              ))}
              {alertBanner.skippedMissingMobile > 0 && (
                <div className="text-[11px] font-semibold">
                  {alertBanner.skippedMissingMobile} {ui("voter(s) skipped due to missing mobile number.")}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAlertBanner(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SEARCH BAR & ACTIVE FILTER CHIPS */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={filters.searchQuery}
            onChange={(e) => setFilters((f) => ({ ...f, searchQuery: e.target.value }))}
            placeholder={ui("Search by Name (English/Marathi), Father/Husband Name, EPIC ID, House No., or Phone...")}
            className="w-full pl-10 pr-9 py-2.5 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
          {filters.searchQuery && (
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, searchQuery: "" }))}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              {ui("Active Filters:")}
            </span>
            {activeChips.length === 0 ? (
              <span className="text-xs text-slate-500 italic">
                {ui("No custom filters active (showing all scoped voters)")}
              </span>
            ) : (
              activeChips.map((chip) => (
                <span
                  key={chip.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-semibold"
                >
                  <span>{chip.label}</span>
                  <button
                    type="button"
                    onClick={chip.onRemove}
                    className="hover:text-rose-600 cursor-pointer ml-0.5"
                    title={ui("Remove filter")}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}

            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilters(INITIAL_FILTERS);

                }}
                className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer ml-1"
              >
                {ui("Clear All")}
              </button>
            )}
          </div>

          <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
            {(IS_DEV_PREVIEW ? filteredVoters.length : matches).toLocaleString()} {ui("Voters Matching")}
          </span>
        </div>
      </div>

      {/* RESULTANT VOTER LIST WITH BULK ACTIONS */}
      <ResultantVoterList
        voters={filteredVoters}
        onSelectVoter={(v) => setActiveProfileVoter(v)}
        onConductSurvey={(v) => setSurveyVoter(v)}
        onPrintSlip={(v) => setActiveProfileVoter(v)}
        onRaiseIssue={(v) => setActiveProfileVoter(v)}
        onToggleImportant={handleToggleImportant}
        onBulkSurvey={(selected) => setBulkSurveyVoters(selected)}
        onSelectionChange={setSelectedRows}
        extraBatchActions={(selected) => (
          <>
            <button
              type="button"
              disabled={isSendingAlert}
              onClick={() => handleBulkLowCrowdAlert(selected)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-60"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>
                {ui("Send Low Crowd Alert (")}{selected.length === 1 ? ui("1-on-1") : `${selected.length}`})
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleBulkSendSlipsWhatsApp(selected)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-blue-900 font-bold hover:bg-blue-50 shadow-xs cursor-pointer transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-blue-600" />
              <span>{ui("WhatsApp Voter Slips")}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportFormat("PDF")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 font-bold hover:bg-slate-100 shadow-xs cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              <span>{ui("Export PDF")}</span>
            </button>
          </>
        )}
        pageSizeDefault={10}
        server={IS_DEV_PREVIEW ? undefined : { page, limit, matches, setPage, setLimit,
          sort: (field, order) => setSort({ field: field === "epic" ? "epicId" : field === "booth" ? "boothNumber" : field, order }),
        }}
        showBatchActions={true}
      />

      {/* BULK WHATSAPP LOW CROWD CONFIRMATION MODAL (>= 2 VOTERS) */}
      {bulkLowCrowdTargets.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-emerald-600" />
              <span>{ui("Confirm Bulk Low Crowd Alert")}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {ui("Send Low Crowd Alert via WhatsApp to")}{" "}
              <strong>{bulkLowCrowdTargets.length}</strong> {ui("selected voters?")}
            </p>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {ui("Template: \"Booth {{booth_no}} crowd is low, come and vote!\"")}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkLowCrowdTargets([])}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                disabled={isSendingAlert}
                onClick={confirmBulkLowCrowdDispatch}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isSendingAlert ? ui("Dispatching...") : ui("Confirm & Dispatch")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7-Group Advanced Filter Slide-over Drawer */}
      <AdvancedFilterDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onApply={() => {

          setIsDrawerOpen(false);
        }}
        filters={filters}
        onFiltersChange={setFilters}
        onResetFilters={() => {
          setFilters(INITIAL_FILTERS);

        }}
        booths={scopedBooths}
        facets={IS_DEV_PREVIEW ? undefined : facets}
        matchingCount={filteredVoters.length}
        allowCasteFilter={false}
      />

      {/* Central Voter Profile Modal */}
      <CentralVoterProfile
        voter={activeProfileVoter}
        isOpen={!!activeProfileVoter}
        onClose={() => setActiveProfileVoter(null)}
        allVoters={allVoterRecords}
        allBooths={scopedBooths}
        allActivities={activities}
        allIssues={liveIssues}
        onOpenSurvey={(v) => setSurveyVoter(v)}
        onToggleImportant={handleToggleImportant}
        onSelectFamilyMember={(m) => setActiveProfileVoter(m)}
      />

      {/* Individual Survey Modal */}
      <IndividualSurveyModal
        voter={surveyVoter}
        isOpen={!!surveyVoter}
        onClose={() => setSurveyVoter(null)}
        onSave={handleUpdateVoter}
      />

      {/* Bulk Survey Stepper Modal */}
      <BulkSurveyModal
        selectedVoters={bulkSurveyVoters}
        isOpen={bulkSurveyVoters.length > 0}
        onClose={() => setBulkSurveyVoters([])}
        onComplete={handleBulkUpdate}
      />

      {/* Family Tree Modal */}
      <FamilyTreeModal
        familyId={familyTreeId}
        isOpen={!!familyTreeId}
        onClose={() => setFamilyTreeId(null)}
        allVoters={allVoterRecords}
        onSelectVoter={(v) => setActiveProfileVoter(v)}
        onOpenSurvey={(v) => setSurveyVoter(v)}
      />

      {/* Quarantine Update Request Modal */}
      <VoterUpdateRequestModal
        key={updateRequestVoter?.id}
        voter={updateRequestVoter}
        isOpen={!!updateRequestVoter}
        onClose={() => setUpdateRequestVoter(null)}

      />
    </div>
  );
}
