"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Users,
  UserCheck,
  Sparkles,
  Search,
  RefreshCw,
  Plus,
  Phone,
  MessageSquare,
  Calendar,
  Award,
  Crown,
  X,
  History,
  Building2,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface HouseholdMember {
  id: string;
  name: string;
  marathiName?: string | null;
  epicId?: string | null;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  serialNumber?: number | null;
  classification: string;
  familyHead: boolean;
  isKeyInfluencer: boolean;
}

interface HouseholdCard {
  familyId: string;
  boothNumber: string | null;
  ward: string | null;
  houseNo: string | null;
  address: string | null;
  membersCount: number;
  supportersCount: number;
  opponentsCount: number;
  doubtfulCount: number;
  headVoter: HouseholdMember | null;
  members: HouseholdMember[];
}

interface InfluencerItem {
  id: string;
  name: string;
  marathiName?: string | null;
  phone?: string | null;
  category: string;
  organizationName?: string | null;
  ward?: string | null;
  boothNumber?: string | null;
  estimatedReach: number;
  supportLeaning: string;
  outreachCount: number;
  lastContactedAt?: string | null;
  notes?: string | null;
}

interface InfluencerStats {
  totalInfluencers: number;
  uncontactedCount: number;
  contactedCount: number;
  totalEstimatedReach: number;
  totalOutreachTouchpoints: number;
}

interface OutreachLogItem {
  id: string;
  contactedByName: string;
  channel: string;
  sentiment: string;
  summary: string;
  contactedAt: string;
  nextFollowUpAt?: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  COMMUNITY_LEADER: "Community Leader",
  SHG_HEAD: "Women's SHG (Bachat Gat)",
  SOCIETY_SECRETARY: "Society Secretary",
  YOUTH_CLUB: "Youth Club / Mandal",
  RELIGIOUS_ELDER: "Religious / Samaj Elder",
  EDUCATOR: "Educator / Principal",
  BUSINESS_LEADER: "Local Business Leader",
  OTHER: "Other Influencer",
};

export function HouseholdInfluencersView({
  portalMode = "CANDIDATE",
  onHouseholdChanged,
}: {
  onHouseholdChanged?: () => void;
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"HOUSEHOLDS" | "INFLUENCERS">("HOUSEHOLDS");

  // Household state
  const [households, setHouseholds] = useState<HouseholdCard[]>([]);
  const [householdsLoading, setHouseholdsLoading] = useState(true);
  const [householdPage, setHouseholdPage] = useState(1);
  const [householdPages, setHouseholdPages] = useState(1);
  const householdRequest = useRef<AbortController | null>(null);
  const [householdSearch, setHouseholdSearch] = useState("");
  const [householdBooth, setHouseholdBooth] = useState("");
  const [expandedFamilyId, setExpandedFamilyId] = useState<string | null>(null);
  const [isGrouping, setIsGrouping] = useState(false);
  const [scanned, setScanned] = useState(0);
  const [savingHead, setSavingHead] = useState(false);

  // Influencer state
  const [influencers, setInfluencers] = useState<InfluencerItem[]>([]);
  const [influencerStats, setInfluencerStats] = useState<InfluencerStats | null>(null);
  const [influencersLoading, setInfluencersLoading] = useState(true);
  const [influencerSearch, setInfluencerSearch] = useState("");
  const [influencerCategory, setInfluencerCategory] = useState("");
  const [uncontactedOnly, setUncontactedOnly] = useState(false);

  // Add Influencer modal
  const [showAddInfluencer, setShowAddInfluencer] = useState(false);
  const [newInfName, setNewInfName] = useState("");
  const [newInfPhone, setNewInfPhone] = useState("");
  const [newInfCategory, setNewInfCategory] = useState("SHG_HEAD");
  const [newInfOrgName, setNewInfOrgName] = useState("");
  const [newInfBooth, setNewInfBooth] = useState("");
  const [newInfWard, setNewInfWard] = useState("");
  const [newInfReach, setNewInfReach] = useState("100");
  const [newInfLeaning, setNewInfLeaning] = useState("NEUTRAL");
  const [newInfNotes, setNewInfNotes] = useState("");

  // Log Outreach modal & History drawer
  const [outreachTarget, setOutreachTarget] = useState<InfluencerItem | null>(null);
  const [outreachChannel, setOutreachChannel] = useState("IN_PERSON_VISIT");
  const [outreachSentiment, setOutreachSentiment] = useState("POSITIVE");
  const [outreachSummary, setOutreachSummary] = useState("");
  const [historyTarget, setHistoryTarget] = useState<InfluencerItem | null>(null);
  const [historyLogs, setHistoryLogs] = useState<OutreachLogItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHouseholds = useCallback(async () => {
    householdRequest.current?.abort();
    const controller = new AbortController();
    householdRequest.current = controller;
    setHouseholdsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(householdPage), limit: "30" });
      if (householdSearch.trim()) params.set("q", householdSearch.trim());
      if (householdBooth.trim()) params.set("boothNumber", householdBooth.trim());

      const { data } = await apiFetch<{ households: HouseholdCard[]; meta: { totalPages: number } }>(
        `/households?${params}`, { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const pages = Math.max(1, data.meta.totalPages);
      setHouseholds(data.households);
      setHouseholdPages(pages);
      if (householdPage > pages) setHouseholdPage(pages);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Failed to load households";
      showToast("error", ui("Households Error"), msg);
    } finally {
      if (!controller.signal.aborted) setHouseholdsLoading(false);
    }
  }, [householdSearch, householdBooth, householdPage, showToast, ui]);

  const loadInfluencers = useCallback(async () => {
    setInfluencersLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (influencerSearch.trim()) params.set("q", influencerSearch.trim());
      if (influencerCategory) params.set("category", influencerCategory);
      if (uncontactedOnly) params.set("uncontactedOnly", "true");

      const [listRes, statsRes] = await Promise.all([
        apiFetch<{ influencers: InfluencerItem[] }>(
          `/households/influencers?${params.toString()}`,
        ),
        apiFetch<InfluencerStats>("/households/influencers/stats"),
      ]);
      setInfluencers(listRes.data?.influencers || []);
      setInfluencerStats(statsRes.data || null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load local influencers";
      showToast("error", ui("Influencers Error"), msg);
    } finally {
      setInfluencersLoading(false);
    }
  }, [influencerSearch, influencerCategory, uncontactedOnly, showToast, ui]);

  useEffect(() => {
    const timer = setTimeout(() => void loadHouseholds(), 200);
    return () => {
      clearTimeout(timer);
      householdRequest.current?.abort();
    };
  }, [loadHouseholds]);

  useEffect(() => {
    loadInfluencers();
  }, [loadInfluencers]);

  const handleAutoGroup = async () => {
    setIsGrouping(true);
    setScanned(0);
    const boothNumber = householdBooth.trim();
    let boothCursor: string | null = "";
    let scannedVoters = 0;
    let familiesFormed = 0;
    try {
      do {
        const { data }: { data: { scannedVoters: number; familiesFormed: number; nextBoothCursor: string | null } } =
          await apiFetch("/households/auto-group", {
            method: "POST",
            body: JSON.stringify(boothNumber ? { boothNumber, dryRun: false } : { boothCursor, dryRun: false }),
          });
        scannedVoters += data.scannedVoters;
        familiesFormed += data.familiesFormed;
        setScanned(scannedVoters);
        if (data.nextBoothCursor === boothCursor) throw new Error("Grouping cursor did not advance.");
        boothCursor = data.nextBoothCursor;
      } while (boothCursor);
      setExpandedFamilyId(null);
      showToast("success", ui("Households regrouped"),
        ui("Scanned") + " " + String(scannedVoters.toLocaleString()) + " " + ui("voters and found") + " " + String(familiesFormed.toLocaleString()) + " " + ui("households."));
    } catch (err) {
      showToast("error", ui("Auto-Group Failed"), err instanceof Error ? err.message : "Error");
    } finally {
      setIsGrouping(false);
      if (scannedVoters) {
        onHouseholdChanged?.();
        await loadHouseholds();
      }
    }
  };

  const handleSetHead = async (familyId: string, voterId: string) => {
    try {
      setSavingHead(true);
      const { data } = await apiFetch<{ familyId: string; headVoterId: string }>("/households/set-head", {
        method: "PATCH",
        body: JSON.stringify({ familyId, voterId }),
      });
      if (data.familyId !== familyId || data.headVoterId !== voterId) {
        throw new Error("The server did not confirm the new household head.");
      }
      onHouseholdChanged?.();
      showToast("success", ui("Head of Household Updated"), ui("Primary decision-maker updated."));
      await loadHouseholds();
    } catch (err) {
      showToast("error", ui("Update Failed"), err instanceof Error ? err.message : "Error");
    } finally {
      setSavingHead(false);
    }
  };

  const handleCreateInfluencer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInfName.trim()) return;
    try {
      await apiFetch("/households/influencers", {
        method: "POST",
        body: JSON.stringify({
          name: newInfName.trim(),
          phone: newInfPhone.trim() || null,
          category: newInfCategory,
          organizationName: newInfOrgName.trim() || null,
          boothNumber: newInfBooth.trim() || null,
          ward: newInfWard.trim() || null,
          estimatedReach: Number(newInfReach) || 50,
          supportLeaning: newInfLeaning,
          notes: newInfNotes.trim() || null,
        }),
      });
      showToast("success", ui("Influencer Added"), String(newInfName.trim()) + " " + ui("added to outreach map."));
      setShowAddInfluencer(false);
      setNewInfName("");
      setNewInfPhone("");
      setNewInfOrgName("");
      setNewInfNotes("");
      await loadInfluencers();
    } catch (err) {
      showToast("error", ui("Failed to Add Influencer"), err instanceof Error ? err.message : "Error");
    }
  };

  const handleLogOutreach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outreachTarget || !outreachSummary.trim()) return;
    try {
      await apiFetch(`/households/influencers/${outreachTarget.id}/outreach`, {
        method: "POST",
        body: JSON.stringify({
          channel: outreachChannel,
          sentiment: outreachSentiment,
          summary: outreachSummary.trim(),
        }),
      });
      showToast(
        "success",
        ui("Outreach Logged"),
        ui("Recorded touchpoint for") + " " + String(outreachTarget.name) + ".",
      );
      setOutreachTarget(null);
      setOutreachSummary("");
      await loadInfluencers();
    } catch (err) {
      showToast("error", ui("Failed to Log Outreach"), err instanceof Error ? err.message : "Error");
    }
  };

  const handleOpenHistory = async (inf: InfluencerItem) => {
    setHistoryTarget(inf);
    setHistoryLoading(true);
    try {
      const res = await apiFetch<OutreachLogItem[]>(
        `/households/influencers/${inf.id}/outreach`,
      );
      setHistoryLogs(Array.isArray(res.data) ? res.data : []);
    } catch {
      setHistoryLogs([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {ui("Household Graph & Local Influencer Map")}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Auto-group family voting units, highlight household decision-makers, and track community influencer outreach frequency.")}
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab("HOUSEHOLDS")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === "HOUSEHOLDS"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            {ui("Family Cards (")}{households.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("INFLUENCERS")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === "INFLUENCERS"
                ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            {ui("Local Influencers (")}{influencerStats?.totalInfluencers ?? influencers.length})
          </button>
        </div>
      </div>

      {/* TAB 1: HOUSEHOLD GRAPH */}
      {activeTab === "HOUSEHOLDS" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={householdSearch}
                  onChange={(e) => { setHouseholdPage(1); setHouseholdSearch(e.target.value); }}
                  placeholder={ui("Search surname, house no, family ID...")}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <input
                value={householdBooth}
                disabled={isGrouping}
                onChange={(e) => { setHouseholdPage(1); setHouseholdBooth(e.target.value); }}
                placeholder={ui("Booth # (e.g. 101)")}
                className="w-36 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={loadHouseholds}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {ui("Refresh")}
              </button>
            </div>

            {portalMode === "CANDIDATE" && (
              <button
                type="button"
                disabled={isGrouping || savingHead}
                onClick={handleAutoGroup}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {isGrouping ? `Grouping… ${scanned.toLocaleString()} scanned` : ui("Auto-Group Households")}
              </button>
            )}
          </div>

          {householdPages > 1 && (
            <nav aria-label={ui("Household pages")} className="flex items-center justify-end gap-3 text-xs">
              <button type="button" disabled={householdPage <= 1 || householdsLoading}
                className="font-semibold disabled:opacity-40" onClick={() => setHouseholdPage((page) => page - 1)}>
                {ui("Previous")}
              </button>
              <span>{ui("Page")} {householdPage.toLocaleString()} {ui("of")} {householdPages.toLocaleString()}</span>
              <button type="button" disabled={householdPage >= householdPages || householdsLoading}
                className="font-semibold disabled:opacity-40" onClick={() => setHouseholdPage((page) => page + 1)}>
                {ui("Next")}
              </button>
            </nav>
          )}

          {householdsLoading ? (
            <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              {ui("Loading household graph cards...")}
            </div>
          ) : households.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              {ui("No grouped households found yet.")}{" "}
              {portalMode === "CANDIDATE"
                ? ui("Click \"Auto-Group Households\" to match booth, address, surname and available house number.")
                : ui("Ask your Candidate War Room to run Auto-Group Households.")}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {households.map((card) => {
                const isExpanded = expandedFamilyId === card.familyId;
                return (
                  <div
                    key={card.familyId}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                          {card.familyId}
                        </span>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">
                          {ui("House")} {card.houseNo || "N/A"} {ui("• Booth #")}{card.boothNumber || "-"}
                        </h3>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {card.ward ? `${card.ward} • ` : ""}
                          {card.address || ui("Address pending")}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold shrink-0">
                        {card.membersCount} {ui("Votes")}
                      </span>
                    </div>

                    {card.headVoter && (
                      <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                              {ui("Head of Household (Decision Maker)")}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {card.headVoter.name} ({card.headVoter.age || "?"}y)
                            </div>
                          </div>
                        </div>
                        {card.headVoter.phone && (
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-300 shrink-0">
                            {card.headVoter.phone}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {ui("Supporters:")} {card.supportersCount}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        {ui("Doubtful:")} {card.doubtfulCount}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                        {ui("Opp:")} {card.opponentsCount}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedFamilyId(isExpanded ? null : card.familyId)
                      }
                      className="w-full py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50/60 dark:bg-indigo-950/30 rounded-xl hover:bg-indigo-100/70 cursor-pointer"
                    >
                      {isExpanded ? ui("Hide Family Members") : `View All ${card.membersCount} Members`}
                    </button>

                    {isExpanded && (
                      <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {card.members.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {m.name}{" "}
                                {m.familyHead && (
                                  <span className="text-[10px] text-amber-600 font-extrabold">
                                    {ui("★ Head")}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {m.age || "?"}y • {m.gender || "-"} • {m.epicId || ui("No EPIC")} •{" "}
                                {m.classification}
                              </div>
                            </div>
                            {!m.familyHead && (
                              <button
                                type="button"
                                disabled={savingHead || isGrouping}
                                onClick={() => handleSetHead(card.familyId, m.id)}
                                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer shrink-0"
                              >
                                {ui("Set Head")}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LOCAL INFLUENCERS & OUTREACH FREQUENCY */}
      {activeTab === "INFLUENCERS" && (
        <div className="space-y-4">
          {influencerStats && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-slate-500 uppercase">{ui("Total Influencers")}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                  {influencerStats.totalInfluencers}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-rose-500 uppercase">{ui("Uncontacted (0 Visits)")}</div>
                <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
                  {influencerStats.uncontactedCount}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-emerald-500 uppercase">{ui("Estimated Vote Reach")}</div>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {influencerStats.totalEstimatedReach.toLocaleString()}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-indigo-500 uppercase">{ui("Total Touchpoints")}</div>
                <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                  {influencerStats.totalOutreachTouchpoints}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={influencerSearch}
                  onChange={(e) => setInfluencerSearch(e.target.value)}
                  placeholder={ui("Search name, SHG, society, phone...")}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={influencerCategory}
                onChange={(e) => setInfluencerCategory(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">{ui("All Categories")}</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uncontactedOnly}
                  onChange={(e) => setUncontactedOnly(e.target.checked)}
                />
                {ui("Uncontacted Only")}
              </label>
            </div>

            <button
              type="button"
              onClick={() => setShowAddInfluencer(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {ui("Map Local Influencer")}
            </button>
          </div>

          {influencersLoading ? (
            <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              {ui("Loading local influencers...")}
            </div>
          ) : influencers.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              {ui("No local influencers mapped matching current filters.")}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {influencers.map((inf) => (
                <div
                  key={inf.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                        {CATEGORY_LABELS[inf.category] || inf.category}
                      </span>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">
                        {inf.name}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <Building2 className="w-3.5 h-3.5" />
                        {inf.organizationName || ui("Independent Leader")} {ui("• Booth #")}{inf.boothNumber || "-"}
                        {inf.ward ? ` • ${inf.ward}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-black px-2.5 py-1 rounded-lg ${
                          inf.outreachCount === 0
                            ? "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}
                      >
                        {inf.outreachCount} {inf.outreachCount === 1 ? ui("Contact") : ui("Contacts")}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {ui("Reach: ~")}{inf.estimatedReach} {ui("voters")}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-3 text-slate-500">
                      {inf.phone && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="w-3 h-3" /> {inf.phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Calendar className="w-3 h-3" />
                        {inf.lastContactedAt
                          ? `Last: ${new Date(inf.lastContactedAt).toLocaleDateString()}`
                          : ui("Never contacted")}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(inf)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        {ui("History")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutreachTarget(inf)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        {ui("Log Outreach")}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD INFLUENCER */}
      {showAddInfluencer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateInfluencer}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-500" />
                {ui("Map Local Community Influencer")}
              </h3>
              <button type="button" onClick={() => setShowAddInfluencer(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                required
                value={newInfName}
                onChange={(e) => setNewInfName(e.target.value)}
                placeholder={ui("Full Name *")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                value={newInfPhone}
                onChange={(e) => setNewInfPhone(e.target.value)}
                placeholder={ui("Phone (+91...)")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={newInfCategory}
                onChange={(e) => setNewInfCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                value={newInfOrgName}
                onChange={(e) => setNewInfOrgName(e.target.value)}
                placeholder={ui("Group / SHG / Society Name")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                value={newInfBooth}
                onChange={(e) => setNewInfBooth(e.target.value)}
                placeholder={ui("Booth # (e.g. 101)")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                value={newInfWard}
                onChange={(e) => setNewInfWard(e.target.value)}
                placeholder={ui("Ward / Area")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="number"
                min={1}
                value={newInfReach}
                onChange={(e) => setNewInfReach(e.target.value)}
                placeholder={ui("Estimated Voter Reach")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={newInfLeaning}
                onChange={(e) => setNewInfLeaning(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="SUPPORTER">{ui("Supporter")}</option>
                <option value="NEUTRAL">{ui("Neutral")}</option>
                <option value="DOUBTFUL">{ui("Doubtful")}</option>
                <option value="OPPONENT">{ui("Opponent")}</option>
              </select>
            </div>
            <textarea
              value={newInfNotes}
              onChange={(e) => setNewInfNotes(e.target.value)}
              rows={2}
              placeholder={ui("Community influence notes...")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddInfluencer(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {ui("Save Influencer")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: LOG OUTREACH */}
      {outreachTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleLogOutreach}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-500" />
                {ui("Log Outreach:")} {outreachTarget.name}
              </h3>
              <button type="button" onClick={() => setOutreachTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <select
                value={outreachChannel}
                onChange={(e) => setOutreachChannel(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="IN_PERSON_VISIT">{ui("In-Person Visit")}</option>
                <option value="PHONE_CALL">{ui("Phone Call")}</option>
                <option value="WHATSAPP">{ui("WhatsApp")}</option>
                <option value="MEETING">{ui("Group Meeting")}</option>
                <option value="EVENT_INVITE">{ui("Event Invite")}</option>
              </select>
              <select
                value={outreachSentiment}
                onChange={(e) => setOutreachSentiment(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="POSITIVE">{ui("Positive")}</option>
                <option value="NEUTRAL">{ui("Neutral")}</option>
                <option value="CAUTIOUS">{ui("Cautious")}</option>
                <option value="UNRESPONSIVE">{ui("Unresponsive")}</option>
              </select>
            </div>
            <textarea
              required
              value={outreachSummary}
              onChange={(e) => setOutreachSummary(e.target.value)}
              rows={3}
              placeholder={ui("Meeting / call summary & commitments...")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOutreachTarget(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {ui("Save Outreach")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: OUTREACH HISTORY */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {ui("Outreach Timeline —")} {historyTarget.name}
              </h3>
              <button type="button" onClick={() => setHistoryTarget(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2 pr-1">
              {historyLoading ? (
                <p className="text-xs text-slate-500 py-6 text-center">{ui("Loading history...")}</p>
              ) : historyLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {ui("No outreach touchpoints logged yet.")}
                </p>
              ) : (
                historyLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        {log.channel} • {log.sentiment}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(log.contactedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{log.summary}</p>
                    <div className="text-[10px] text-slate-500">{ui("By:")} {log.contactedByName}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
