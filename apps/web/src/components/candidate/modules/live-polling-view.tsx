"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect } from "react";
import {
  Radio,
  Clock,
  Calendar,
  Building2,
  Users,
  ArrowRight,
  Search,
  Bell,
  History,
  TrendingUp,
  FileSpreadsheet,
  X,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { VirtualRows, useInfiniteCursorTable } from "@/components/infinite-cursor-table";
import { useAuth } from "@/context/auth-context";
import styles from "./turnout-table.module.css";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";

// ============================================================================
// DATA MODELS & TELEMETRY DEFINITIONS
// ============================================================================

interface TimeCheckpoint {
  time: string;
  percentage: number;
  votes: number;
  delta: string;
  surge: string;
}

interface BoothTurnoutRecord {
  boothNumber: string | number;
  name: string;
  locality: string;
  totalVoters: number;
  bloName: string;
  bloPhone: string;
  karyakartaCount: number;
  slipDeliveryPct: number;
  projectedTurnout: number;
  lastTurnout: number;
  votesCast: number;
  remainingVoters: number;
  liveTurnoutPct: number;
  grade: "A" | "B" | "C" | "D";
}

interface BoothQueueMeta {
  queueLevel: "NO_QUEUE" | "LOW" | "MODERATE" | "HIGH";
  estimatedWaitMins: number;
  unvotedCount: number;
  unvotedSupportersCount: number;
  notifiedSupportersCount: number;
  reportedByName?: string | null;
}

interface HistoricalElection {
  id: string;
  title: string;
  date: string;
  type: string;
  registeredVoters: number;
  votesCast: number;
  finalPercentage: number;
  totalBooths: number;
  winnerMargin: string;
  notificationLogsCount: number;
}

// ============================================================================
// INITIAL STATIC REFERENCE DATA
// ============================================================================

const TIME_CHECKPOINTS: TimeCheckpoint[] = [
  { time: "07:00 AM", percentage: 4.6, votes: 433, delta: "+4.6%", surge: "+4.6%" },
  { time: "09:00 AM", percentage: 12.6, votes: 1191, delta: "+8.0%", surge: "+8%" },
  { time: "11:00 AM", percentage: 23.5, votes: 2219, delta: "+10.9%", surge: "+10.9%" },
  { time: "01:00 PM", percentage: 34.3, votes: 3247, delta: "+10.8%", surge: "+10.8%" },
  { time: "03:00 PM", percentage: 44.1, votes: 4167, delta: "+9.8%", surge: "+9.8%" },
  { time: "05:00 PM", percentage: 53.8, votes: 5087, delta: "+9.7%", surge: "+9.7%" },
  { time: "06:00 PM", percentage: 57.2, votes: 5412, delta: "+3.4%", surge: "+3.4%" },
];

const INITIAL_BOOTHS: BoothTurnoutRecord[] = [
  {
    boothNumber: 101,
    name: "Navbharat High School, Room 1",
    locality: "Kothrud Depot Road",
    totalVoters: 1142,
    bloName: "Sanjay K. Kulkarni",
    bloPhone: "+91 98220 11234",
    karyakartaCount: 5,
    slipDeliveryPct: 92,
    projectedTurnout: 74.0,
    lastTurnout: 68.4,
    votesCast: 783,
    remainingVoters: 359,
    liveTurnoutPct: 68.5,
    grade: "A",
  },
  {
    boothNumber: 102,
    name: "Navbharat High School, Room 2",
    locality: "Kothrud Depot Road",
    totalVoters: 1205,
    bloName: "Asha V. More",
    bloPhone: "+91 98220 54321",
    karyakartaCount: 4,
    slipDeliveryPct: 88,
    projectedTurnout: 71.5,
    lastTurnout: 65.2,
    votesCast: 786,
    remainingVoters: 419,
    liveTurnoutPct: 65.2,
    grade: "A",
  },
  {
    boothNumber: 103,
    name: "Dr. Babasaheb Ambedkar Samaj Mandir",
    locality: "Paud Phata",
    totalVoters: 980,
    bloName: "Rameshwar P. Mane",
    bloPhone: "+91 94220 98765",
    karyakartaCount: 3,
    slipDeliveryPct: 74,
    projectedTurnout: 66.0,
    lastTurnout: 54.1,
    votesCast: 530,
    remainingVoters: 450,
    liveTurnoutPct: 54.1,
    grade: "B",
  },
  {
    boothNumber: 104,
    name: "Pune Municipal Primary School No. 18",
    locality: "Erandwane",
    totalVoters: 1350,
    bloName: "Geeta N. Salunkhe",
    bloPhone: "+91 98901 23456",
    karyakartaCount: 6,
    slipDeliveryPct: 68,
    projectedTurnout: 63.8,
    lastTurnout: 51.3,
    votesCast: 693,
    remainingVoters: 657,
    liveTurnoutPct: 51.3,
    grade: "B",
  },
  {
    boothNumber: 105,
    name: "Abasaheb Garware College, Hall B",
    locality: "Karve Road",
    totalVoters: 1480,
    bloName: "Dattatraya Shinde",
    bloPhone: "+91 97632 11098",
    karyakartaCount: 3,
    slipDeliveryPct: 58,
    projectedTurnout: 58.2,
    lastTurnout: 48.9,
    votesCast: 724,
    remainingVoters: 756,
    liveTurnoutPct: 48.9,
    grade: "C",
  },
  {
    boothNumber: 106,
    name: "Modern High School, Wing A",
    locality: "Shivajinagar Gaothan",
    totalVoters: 1120,
    bloName: "Nitin B. Jagtap",
    bloPhone: "+91 98505 44321",
    karyakartaCount: 4,
    slipDeliveryPct: 85,
    projectedTurnout: 73.4,
    lastTurnout: 69.1,
    votesCast: 774,
    remainingVoters: 346,
    liveTurnoutPct: 69.1,
    grade: "A",
  },
  {
    boothNumber: 107,
    name: "Ferguson Junior College Library",
    locality: "FC Road",
    totalVoters: 1290,
    bloName: "Madhavi R. Joshi",
    bloPhone: "+91 98231 77654",
    karyakartaCount: 5,
    slipDeliveryPct: 90,
    projectedTurnout: 75.8,
    lastTurnout: 62.4,
    votesCast: 802,
    remainingVoters: 488,
    liveTurnoutPct: 62.2,
    grade: "A",
  },
  {
    boothNumber: 108,
    name: "Deccan Education Society School",
    locality: "Deccan Gymkhana",
    totalVoters: 890,
    bloName: "Pravin S. Gaikwad",
    bloPhone: "+91 99221 00987",
    karyakartaCount: 2,
    slipDeliveryPct: 45,
    projectedTurnout: 48.0,
    lastTurnout: 49.5,
    votesCast: 320,
    remainingVoters: 570,
    liveTurnoutPct: 36.0,
    grade: "D",
  },
];

const HISTORICAL_ELECTIONS: HistoricalElection[] = [
  {
    id: "HIST-2024-LS",
    title: "18th Lok Sabha General Parliamentary Elections 2024",
    date: "13 May 2024",
    type: "Lok Sabha (Parliamentary)",
    registeredVoters: 2045000,
    votesCast: 1398780,
    finalPercentage: 68.4,
    totalBooths: 1982,
    winnerMargin: "+48,290 votes (Won)",
    notificationLogsCount: 48,
  },
  {
    id: "HIST-2019-VS",
    title: "Maharashtra Legislative Assembly General Election 2019",
    date: "21 October 2019",
    type: "Vidhan Sabha (Assembly)",
    registeredVoters: 278000,
    votesCast: 178476,
    finalPercentage: 64.2,
    totalBooths: 245,
    winnerMargin: "+12,410 votes (Won)",
    notificationLogsCount: 36,
  },
  {
    id: "HIST-2019-LS",
    title: "17th Lok Sabha General Parliamentary Elections 2019",
    date: "23 April 2019",
    type: "Lok Sabha (Parliamentary)",
    registeredVoters: 1950000,
    votesCast: 1271400,
    finalPercentage: 65.2,
    totalBooths: 1890,
    winnerMargin: "+96,500 votes (Won)",
    notificationLogsCount: 42,
  },
];

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function LivePollingView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();

  // Navigation: LIVE | NOTIFICATIONS | HISTORY
  const [activeTab, setActiveTab] = useState<"LIVE" | "NOTIFICATIONS" | "HISTORY">("LIVE");

  // State Management
  const [lifecycleState, setLifecycleState] = useState<string>("Active: Day 1 (28h left)");
  const [perspective, setPerspective] = useState<string>("Entire Constituency (Consolidated)");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const delayedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [turnoutRangeFilter, setTurnoutRangeFilter] = useState<string>("ALL");
  const [bloFilter, setBloFilter] = useState<string>("ALL");

  // Notifications State
  const [inAppFrequency, setInAppFrequency] = useState<"15_MIN" | "30_MIN" | "60_MIN" | "2_HOURS">("30_MIN");
  const [emailFrequency, setEmailFrequency] = useState<"15_MIN" | "30_MIN" | "60_MIN" | "2_HOURS">("60_MIN");
  const [inAppEnabled, setInAppEnabled] = useState<boolean>(true);
  const [emailEnabled, setEmailEnabled] = useState<boolean>(true);
  const [notifyCandidateAdmin, setNotifyCandidateAdmin] = useState<boolean>(true);

  interface KaryakartaRecipient {
    id: string;
    name: string;
    boothNumber: number;
    isOnline: boolean;
  }

  const SEED_RECIPIENTS: KaryakartaRecipient[] = [
    { id: "kar-101", name: "Pooja Jadhav", boothNumber: 101, isOnline: true },
    { id: "kar-102", name: "Ganesh Patil", boothNumber: 102, isOnline: true },
    { id: "kar-103", name: "Vikas More", boothNumber: 104, isOnline: false },
    { id: "kar-104", name: "Supriya Salve", boothNumber: 106, isOnline: true },
    { id: "kar-105", name: "Amol Chordia", boothNumber: 103, isOnline: false },
    { id: "kar-106", name: "Ramesh Mane", boothNumber: 105, isOnline: true },
    { id: "kar-107", name: "Sneha Deshmukh", boothNumber: 107, isOnline: true },
    { id: "kar-108", name: "Sachin Babar", boothNumber: 108, isOnline: true },
    { id: "kar-109", name: "Nitin Jagtap", boothNumber: 101, isOnline: true },
    { id: "kar-110", name: "Pravin Gaikwad", boothNumber: 102, isOnline: false },
    { id: "kar-111", name: "Sanjay Shinde", boothNumber: 103, isOnline: true },
    { id: "kar-112", name: "Madhavi Joshi", boothNumber: 107, isOnline: true },
  ];

  const [karyakartaRecipients, setKaryakartaRecipients] = useState<KaryakartaRecipient[]>(
    IS_DEV_PREVIEW ? SEED_RECIPIENTS : [],
  );
  const [selectedKaryakartaIds, setSelectedKaryakartaIds] = useState<string[]>(
    IS_DEV_PREVIEW ? ["kar-101", "kar-102"] : [],
  );
  const [allKaryakartasSelected, setAllKaryakartasSelected] = useState<boolean>(false);
  const [recipientSearch, setRecipientSearch] = useState<string>("");
  const delayedRecipientSearch = useDebouncedValue(recipientSearch, 300);
  const [recipientTab, setRecipientTab] = useState<"ALL" | "ACTIVE" | "SELECTED">("ALL");

  const [categoryOverallTurnout, setCategoryOverallTurnout] = useState<boolean>(true);
  const [categoryBoothWise, setCategoryBoothWise] = useState<boolean>(true);
  const [categoryLowTurnoutAlerts, setCategoryLowTurnoutAlerts] = useState<boolean>(true);
  const [categoryCriticalGrievances, setCategoryCriticalGrievances] = useState<boolean>(true);
  const [categoryFinalReport, setCategoryFinalReport] = useState<boolean>(true);

  // Selected Historical Election
  const [selectedHistoricalElection, setSelectedHistoricalElection] = useState<HistoricalElection | null>(null);

  // Dynamic Telemetry & Booth Data (strict zero-fallback in live mode)
  const { user } = useAuth();
  const [booths, setBooths] = useState<BoothTurnoutRecord[]>(IS_DEV_PREVIEW ? INITIAL_BOOTHS : []);
  const [revision, setRevision] = useState(0);
  const [agents, setAgents] = useState<string[]>([]);
  const [stationCount, setStationCount] = useState(0);

  const [checkpoints, setCheckpoints] = useState<TimeCheckpoint[]>(IS_DEV_PREVIEW ? TIME_CHECKPOINTS : []);
  const [liveTelemetry, setLiveTelemetry] = useState<{
    turnoutPercentage: number;
    verifiedTurnoutPercentage?: number;
    totalRegistered: number;
    votesCast: number;
    remainingVoters: number;
    reporting: number;
    totalBooths: number;
  } | null>(null);
  const [isLoadingTelemetry, setIsLoadingTelemetry] = useState<boolean>(!IS_DEV_PREVIEW);
  const [telemetryError, setTelemetryError] = useState<string>("");
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Embedded Live Queue Status & Mobilization State
  const [queueMap, setQueueMap] = useState<Record<string, BoothQueueMeta>>({});
  const [showLowCrowdOnly, setShowLowCrowdOnly] = useState<boolean>(false);
  const [mobilizeBooth, setMobilizeBooth] = useState<{
    boothNumber: string;
    boothName: string;
    unvotedCount: number;
    unvotedSupportersCount: number;
    waitMins: number;
  } | null>(null);
  const [mobilizeSegment, setMobilizeSegment] = useState<"ALL_UNVOTED" | "SUPPORTERS_ONLY">("ALL_UNVOTED");
  const [mobilizeChannel, setMobilizeChannel] = useState<"WHATSAPP" | "SMS">("WHATSAPP");
  const [mobilizeMessage, setMobilizeMessage] = useState<string>("");
  const [isSendingMobilization, setIsSendingMobilization] = useState<boolean>(false);

  const loadTelemetry = React.useCallback(async (signal?: AbortSignal) => {
    if (IS_DEV_PREVIEW) {
      setIsLoadingTelemetry(false);
      return true;
    }
    setIsLoadingTelemetry(true);
    setTelemetryError("");
    try {
      const [telRes, workforceRes, queueRes] = await Promise.allSettled([
        apiFetch<any>("/polling/live", { signal }),

        apiFetch<any>("/booths/workforce", { signal }),
        apiFetch<any>("/polling/queue-status", { signal }),
      ]);
      if (signal?.aborted) return false;

      if (queueRes.status === "fulfilled") {
        const qData = queueRes.value?.data ?? queueRes.value;
        const statuses = Array.isArray(qData?.boothStatuses) ? qData.boothStatuses : [];
        const nextMap: Record<string, BoothQueueMeta> = {};
        setStationCount(statuses.length);
        setAgents(Array.from(new Set<string>(statuses.map((s: any) => s.bloName || "Unassigned"))).sort());

        statuses.forEach((s: any) => {
          nextMap[String(s.boothNumber)] = {
            queueLevel: s.queueLevel || "LOW",
            estimatedWaitMins: Number(s.estimatedWaitMins ?? 5),
            unvotedCount: Number(s.unvotedCount ?? 0),
            unvotedSupportersCount: Number(s.unvotedSupportersCount ?? 0),
            notifiedSupportersCount: Number(s.notifiedSupportersCount ?? 0),
            reportedByName: s.reportedByName ?? null,
          };
        });
        setQueueMap(nextMap);
      }

      if (workforceRes.status === "fulfilled") {
        const wList = workforceRes.value?.data ?? workforceRes.value;
        setKaryakartaRecipients(
          Array.isArray(wList)
            ? wList.map((item: any, idx: number) => ({
                id: item.id || `live-kar-${idx}`,
                name: item.name || "Karyakarta",
                boothNumber: Number(item.assignedBooths?.[0]) || 0,
                isOnline: item.status === "ACTIVE" || Boolean(item.isOnline),
              }))
            : [],
        );
      }

      if (telRes.status === "fulfilled" && telRes.value?.data) {
        const data = telRes.value.data;
        setLiveTelemetry({
          turnoutPercentage: Number(data.turnoutPercentage ?? 0),
          verifiedTurnoutPercentage: Number(data.verifiedTurnoutPercentage ?? data.turnoutPercentage ?? 0),
          totalRegistered: Number(data.totalRegistered ?? 0),
          votesCast: Number(data.votesCast ?? 0),
          remainingVoters: Number(data.remainingVoters ?? 0),
          reporting: Number(data.paceSummary?.reporting ?? 0),
          totalBooths: Number(data.paceSummary?.totalBooths ?? 0),
        });
        if (Array.isArray(data.timeSlots)) {
          setCheckpoints(
            data.timeSlots.map((ts: any) => {
              const pct = Number(ts.percentage ?? 0);
              return {
                time: ts.time,
                percentage: pct,
                votes: Number(ts.cumulativeVotes ?? ts.votes ?? 0),
                delta: ts.delta || `+${pct.toFixed(1)}%`,
                surge: ts.delta || `+${pct.toFixed(1)}%`,
              };
            }),
          );
        }
      }

      const bothFailed = telRes.status === "rejected" && queueRes.status === "rejected";
      if (bothFailed) {
        setTelemetryError("Unable to load live polling telemetry.");
        return false;
      }
      return true;
    } catch (error) {
      if (!signal?.aborted) {
        setTelemetryError(error instanceof Error ? error.message : "Unable to load live polling telemetry.");
      }
      return false;
    } finally {
      if (!signal?.aborted) setIsLoadingTelemetry(false);
    }
  }, []);

  // Sync Telemetry from backend
  useEffect(() => {
    const controller = new AbortController();
    void loadTelemetry(controller.signal);
    return () => controller.abort();
  }, [loadTelemetry]);

  // Filtered Booths
  const previewRows = useMemo(() => {
    return booths.filter((booth) => {
      const q = delayedSearchQuery.toLowerCase().trim();
      const matchSearch =
        q === "" ||
        booth.name.toLowerCase().includes(q) ||
        booth.locality.toLowerCase().includes(q) ||
        booth.bloName.toLowerCase().includes(q) ||
        booth.boothNumber.toString().includes(q) ||
        `#${booth.boothNumber}`.includes(q);

      let matchTurnout = true;
      if (turnoutRangeFilter === "HIGH") {
        matchTurnout = booth.liveTurnoutPct >= 60;
      } else if (turnoutRangeFilter === "MID") {
        matchTurnout = booth.liveTurnoutPct >= 45 && booth.liveTurnoutPct < 60;
      } else if (turnoutRangeFilter === "LOW") {
        matchTurnout = booth.liveTurnoutPct < 45;
      }

      const matchBlo = bloFilter === "ALL" || booth.bloName === bloFilter;
      const qMeta = queueMap[String(booth.boothNumber)];
      const qLevel = qMeta?.queueLevel || (booth.liveTurnoutPct < 60 ? "LOW" : "MODERATE");
      const matchLowCrowd =
        !showLowCrowdOnly || qLevel === "NO_QUEUE" || qLevel === "LOW";

      return matchSearch && matchTurnout && matchBlo && matchLowCrowd;
    });
  }, [booths, delayedSearchQuery, turnoutRangeFilter, bloFilter, showLowCrowdOnly, queueMap]);
  const turnout = useInfiniteCursorTable<BoothTurnoutRecord>({
    scope: JSON.stringify([user?.id, user?.organizationId, user?.role, delayedSearchQuery, turnoutRangeFilter, bloFilter, showLowCrowdOnly, revision]),
    preview: IS_DEV_PREVIEW ? previewRows : undefined, delay: 0,
    identify: row => String(row.boothNumber),
    load: async (params, signal) => {
      params.set("limit", "16");
      if (delayedSearchQuery.trim()) params.set("search", delayedSearchQuery.trim());
      if (turnoutRangeFilter !== "ALL") params.set("range", turnoutRangeFilter);
      if (bloFilter !== "ALL") params.set("blo", bloFilter);
      if (showLowCrowdOnly) params.set("lowCrowd", "true");
      const { data, meta } = await apiFetch<any[]>(`/polling/booths?${params}`, { signal });
      const rows = data.map((b): BoothTurnoutRecord => {
        const pct = Number(b.turnoutPercentage ?? 0);
        const totalVoters = Number(b.registeredVoters ?? 0);
        const votesCast = Number(b.votesCast ?? 0);
        const remainingVoters = Number(b.remainingVoters ?? Math.max(0, totalVoters - votesCast));
        return {
          boothNumber: b.boothNumber,
          name: b.name || "Polling Station",
          locality: b.locality || "—",
          totalVoters,
          bloName: b.assignedAgent || "Unassigned",
          bloPhone: b.agentPhone || "—",
          karyakartaCount: Number(b.karyakartasCount ?? 0),
          slipDeliveryPct: Number(b.slipsPercent ?? b.slipDeliveryPct ?? 0),
          projectedTurnout: Number(b.projectedTurnout ?? 0),
          lastTurnout: Number(b.historical2024Turnout ?? 0),
          votesCast,
          remainingVoters,
          liveTurnoutPct: pct,
          grade: b.grade || (pct >= 60 ? "A" : pct >= 50 ? "B" : pct > 0 ? "C" : "D"),
        };
      });
      return { rows, meta };
    },
  });
  const filteredBooths = IS_DEV_PREVIEW ? previewRows : turnout.rows;
  const totalStations = IS_DEV_PREVIEW ? booths.length : liveTelemetry?.totalBooths ?? stationCount;
  const matchedStations = turnout.meta?.totalRecords ?? filteredBooths.length;


  const lowCrowdSummary = useMemo(() => {
    if (!IS_DEV_PREVIEW) {
      const low = Object.values(queueMap).filter(q => q.queueLevel === "NO_QUEUE" || q.queueLevel === "LOW");
      return { count: low.length, totalUnvoted: low.reduce((sum, q) => sum + q.unvotedCount, 0) };
    }
    let count = 0;
    let totalUnvoted = 0;
    booths.forEach((b) => {
      const qMeta = queueMap[String(b.boothNumber)];
      const qLevel = qMeta?.queueLevel || (b.liveTurnoutPct < 60 ? "LOW" : "MODERATE");
      if (qLevel === "NO_QUEUE" || qLevel === "LOW") {
        count += 1;
        totalUnvoted += qMeta?.unvotedCount || b.remainingVoters;
      }
    });
    return { count, totalUnvoted };
  }, [booths, queueMap]);

  const openMobilizeModal = (booth: BoothTurnoutRecord) => {
    const qMeta = queueMap[String(booth.boothNumber)];
    const waitMins = qMeta?.estimatedWaitMins ?? 5;
    const unvotedCount = qMeta?.unvotedCount ?? booth.remainingVoters;
    const unvotedSupportersCount =
      qMeta?.unvotedSupportersCount || Math.round(booth.remainingVoters * 0.45);
    setMobilizeBooth({
      boothNumber: String(booth.boothNumber),
      boothName: booth.name,
      unvotedCount,
      unvotedSupportersCount,
      waitMins,
    });
    setMobilizeSegment("ALL_UNVOTED");
    setMobilizeChannel("WHATSAPP");
    setMobilizeMessage(
      `Live Booth Update: Zero/minimal queue (~${waitMins} min wait) at Booth #${booth.boothNumber} (${booth.name}). Cast your vote hassle-free right now!`
    );
  };

  const handleSendMobilizationAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobilizeBooth) return;
    setIsSendingMobilization(true);
    try {
      const res = await apiFetch<any>("/polling/queue-status/mobilize", {
        method: "POST",
        body: JSON.stringify({
          boothNumber: mobilizeBooth.boothNumber,
          channel: mobilizeChannel,
          targetSegment: mobilizeSegment,
          messageText: mobilizeMessage.trim(),
        }),
      });
      const count =
        res?.data?.recipientCount ??
        (mobilizeSegment === "SUPPORTERS_ONLY"
          ? mobilizeBooth.unvotedSupportersCount
          : mobilizeBooth.unvotedCount);
      setQueueMap((prev) => {
        const cur = prev[mobilizeBooth.boothNumber] || {
          queueLevel: "LOW" as const,
          estimatedWaitMins: mobilizeBooth.waitMins,
          unvotedCount: mobilizeBooth.unvotedCount,
          unvotedSupportersCount: mobilizeBooth.unvotedSupportersCount,
          notifiedSupportersCount: 0,
        };
        return {
          ...prev,
          [mobilizeBooth.boothNumber]: {
            ...cur,
            notifiedSupportersCount: cur.notifiedSupportersCount + count,
          },
        };
      });
      showToast(
        "success",
        ui("Low-Crowd Mobilization Alert Dispatched"),
        ui("Triggered") + " " + String(mobilizeChannel) + " " + ui("push to") + " " + String(count) + " " + ui("unvoted electors for Booth #") + String(mobilizeBooth.boothNumber) + "."
      );
      setMobilizeBooth(null);
    } catch (err) {
      showToast(
        "error",
        ui("Alert Dispatch Failed"),
        err instanceof Error ? err.message : "Could not send mobilization alert"
      );
    } finally {
      setIsSendingMobilization(false);
    }
  };

  // Aggregate Key Metrics (calculated dynamically from current booth/telemetry records)
  const boothTotalRegistered = useMemo(() => booths.reduce((acc, b) => acc + b.totalVoters, 0), [booths]);
  const boothTotalVotesCast = useMemo(() => booths.reduce((acc, b) => acc + b.votesCast, 0), [booths]);
  const totalRegistered = liveTelemetry ? liveTelemetry.totalRegistered : boothTotalRegistered;
  const totalVotesCast = liveTelemetry ? liveTelemetry.votesCast : boothTotalVotesCast;
  const totalRemaining = liveTelemetry ? liveTelemetry.remainingVoters : Math.max(0, totalRegistered - totalVotesCast);
  const overallVotingPct = totalRegistered > 0 ? ((totalVotesCast / totalRegistered) * 100).toFixed(1) : "0.0";
  const verifiedTurnoutPct = IS_DEV_PREVIEW
    ? "56.3%"
    : liveTelemetry
      ? `${Number(liveTelemetry.verifiedTurnoutPercentage ?? overallVotingPct).toFixed(1)}%`
      : `${overallVotingPct}%`;
  const boothsReportingCount = liveTelemetry?.reporting ?? 0;

  const chartNodes = useMemo(() => {
    const source = checkpoints.length > 0
      ? checkpoints
      : [
          { time: "07:00 AM", percentage: 0 },
          { time: "09:00 AM", percentage: 0 },
          { time: "11:00 AM", percentage: 0 },
          { time: "01:00 PM", percentage: 0 },
          { time: "03:00 PM", percentage: 0 },
          { time: "05:00 PM", percentage: 0 },
          { time: "06:00 PM", percentage: 0 },
        ];
    const span = source.length > 1 ? 900 / (source.length - 1) : 0;
    return source.map((cp, idx) => {
      const pctNum = Math.min(100, Math.max(0, Number(cp.percentage) || 0));
      const x = Math.round(60 + idx * span);
      const y = Math.round(185 - (pctNum / 100) * 160);
      return { x, y, pct: `${pctNum.toFixed(1)}%`, time: cp.time };
    });
  }, [checkpoints]);

  const chartLinePath = useMemo(() => {
    if (chartNodes.length === 0) return "";
    if (chartNodes.length === 1) return `M ${chartNodes[0]!.x} ${chartNodes[0]!.y}`;
    let d = `M ${chartNodes[0]!.x} ${chartNodes[0]!.y}`;
    for (let i = 1; i < chartNodes.length; i++) {
      const prev = chartNodes[i - 1]!;
      const cur = chartNodes[i]!;
      const cx = Math.round((prev.x + cur.x) / 2);
      d += ` C ${cx} ${prev.y}, ${cx} ${cur.y}, ${cur.x} ${cur.y}`;
    }
    return d;
  }, [chartNodes]);

  const chartAreaPath = useMemo(() => {
    if (!chartLinePath || chartNodes.length === 0) return "";
    const first = chartNodes[0]!;
    const last = chartNodes[chartNodes.length - 1]!;
    return `${chartLinePath} L ${last.x} 185 L ${first.x} 185 Z`;
  }, [chartLinePath, chartNodes]);

  // Reset Filters Handler
  const handleResetFilters = () => {
    setSearchQuery("");
    setTurnoutRangeFilter("ALL");
    setBloFilter("ALL");
    showToast("info", ui("Filters Cleared"), ui("Table restored to default view displaying all polling stations."));
  };

  // Notification Recipients Helpers
  const totalKaryakartaPoolCount = IS_DEV_PREVIEW
    ? Math.max(4850, karyakartaRecipients.length)
    : karyakartaRecipients.length;
  const activeFieldPoolCount = IS_DEV_PREVIEW
    ? (karyakartaRecipients.length > 12 ? karyakartaRecipients.filter((k) => k.isOnline).length : 3120)
    : karyakartaRecipients.filter((k) => k.isOnline).length;
  const totalUsersPoolCount = totalKaryakartaPoolCount + 1;

  const isSelectAllUsersChecked = notifyCandidateAdmin && allKaryakartasSelected;

  const handleToggleSelectAllUsers = (checked: boolean) => {
    setNotifyCandidateAdmin(checked);
    setAllKaryakartasSelected(checked);
    setSelectedKaryakartaIds(checked ? karyakartaRecipients.map((k) => k.id) : []);
  };

  const handleToggleAllKaryakartas = (checked: boolean) => {
    setAllKaryakartasSelected(checked);
    setSelectedKaryakartaIds(checked ? karyakartaRecipients.map((k) => k.id) : []);
  };

  const handleToggleSingleKaryakarta = (id: string) => {
    setSelectedKaryakartaIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      setAllKaryakartasSelected(next.length === karyakartaRecipients.length && karyakartaRecipients.length > 0);
      return next;
    });
  };

  const filteredRecipients = useMemo(() => {
    const q = delayedRecipientSearch.trim().toLowerCase();
    return karyakartaRecipients.filter((k) => {
      if (recipientTab === "ACTIVE" && !k.isOnline) return false;
      if (recipientTab === "SELECTED" && !selectedKaryakartaIds.includes(k.id)) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        k.boothNumber.toString().includes(q) ||
        `booth #${k.boothNumber}`.includes(q)
      );
    });
  }, [karyakartaRecipients, delayedRecipientSearch, recipientTab, selectedKaryakartaIds]);

  const selectedRecipientCountDisplay = allKaryakartasSelected
    ? totalKaryakartaPoolCount
    : selectedKaryakartaIds.length;

  // Sync Action Handler
  const handleSyncTelemetry = async () => {
    setIsSyncing(true);
    const ok = await loadTelemetry();
    setRevision(n => n + 1);
    setIsSyncing(false);
    if (ok) {
      showToast("success", ui("ECI Cadre Live Sync"), ui("Polling station counts, BLO stamps, and voter turnout records refreshed."));
    } else {
      showToast("error", ui("Sync Failed"), ui("Unable to refresh live polling telemetry."));
    }
  };

  // Reset Demo Data
  const handleResetDemo = () => {
    if (!IS_DEV_PREVIEW) {
      void handleSyncTelemetry();
      return;
    }
    setBooths(INITIAL_BOOTHS);
    setCheckpoints(TIME_CHECKPOINTS);
    setLifecycleState("Active: Day 1 (28h left)");
    handleResetFilters();
    showToast("info", ui("Demo Restored"), ui("Telemetry and checkpoint figures reset to baseline simulation."));
  };

  // Save Notifications Handler
  const handleSaveNotificationSettings = () => {
    const recipientSummary = [
      notifyCandidateAdmin ? "Candidate Account (1)" : null,
      selectedRecipientCountDisplay > 0 ? `${selectedRecipientCountDisplay.toLocaleString()} Karyakarta(s)` : null,
    ]
      .filter(Boolean)
      .join(" + ");

    appendCandidateAuditEvent({
      module: "Live Polling",
      action: "UPDATE_LIVE_POLLING_NOTIFICATIONS",
      operationDescription: `Updated Live Polling notification dispatch (${recipientSummary || "None"})`,
      relatedRecord: `In-App: ${inAppFrequency} • Email: ${emailFrequency}`,
      auditType: "ELECTION_LIVE_POLLING",
      sourceCategory: "CAMPAIGN_SETTINGS",
      details: `Recipients: ${recipientSummary || "None"} • In-App: ${inAppFrequency}, Email: ${emailFrequency}.`,
      feedTag: "SYSTEM",
    });

    showToast(
      "success",
      ui("Notification Dispatch Synced"),
      ui("Recipients:") + " " + String(recipientSummary || "None selected") + " " + ui("• In-App:") + " " + String(inAppFrequency.replace("_", " ")) + ui(", Email:") + " " + String(emailFrequency.replace("_", " ")) + "."
    );
  };

  const handleExportData = (type: "PDF" | "EXCEL") => {
    appendCandidateAuditEvent({
      module: "Analytical Reports",
      action: `EXPORT_LIVE_POLLING_${type}`,
      operationDescription: `Exported Live Polling ECI Turnout Summary (${type})`,
      relatedRecord: `Turnout ${type} Report`,
      auditType: "DATA_EXPORT_REPORT",
      sourceCategory: "CANDIDATE_PORTAL",
      details: `Generated ${type} turnout summary export from Live Polling Console.`,
      feedTag: "SYSTEM",
    });
    showToast("info", ui("Exporting") + " " + String(type) + " " + ui("Report"), ui("ECI Turnout summary prepared for download."));
  };

  return (
    <div className="space-y-5 animate-fade-in pb-16">
      {/* ===================================================================== */}
      {/* 1. TOP STATUS BAR & HEADER SECTION                                    */}
      {/* ===================================================================== */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
        {/* Top Badges & Right Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{ui("LIVE POLLING ACTIVE (2-DAY WINDOW)")}</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] font-medium">
              {ui("• 34 - Pune Parliamentary Constituency")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncTelemetry}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-[#202D40] text-slate-700 dark:text-[#F8FAFC] text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8] ${isSyncing ? "animate-spin" : ""}`} />
              <span>{ui("Sync")}</span>
            </button>
            <button
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-[#202D40] text-slate-700 dark:text-[#F8FAFC] text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" />
              <span>{ui("Reset Demo")}</span>
            </button>
          </div>
        </div>

        {/* Title and Subtitle */}
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">
              {ui("Live Polling & Turnout Intelligence")}
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 dark:bg-[#2A1B4E] text-purple-700 dark:text-[#B892FF] border border-purple-200 dark:border-[#49307E]">
              {ui("ECI Cadre Sync Active")}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
            {ui("Real-time polling station turnout, time-wise voting progression, BLO reporting verification, and post-poll historical archives.")}
          </p>
        </div>

        {/* Nested Availability & Countdown Card */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-start sm:items-center gap-2.5 text-xs">
              <Calendar className="w-4 h-4 text-purple-500 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="text-[10px] font-bold text-slate-400 dark:text-[#64748B] uppercase tracking-wider block">
                  {ui("ELECTION DATE & AVAILABILITY PERIOD")}
                </span>
                <span className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                  {ui("19 Nov 2024, 07:00 AM – 21 Nov 2024, 07:00 AM (48 Hours Max)")}
                </span>
              </div>
            </div>

            <div className="flex items-start sm:items-center gap-2.5 text-xs">
              <Clock className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <span className="text-[10px] font-bold text-slate-400 dark:text-[#64748B] uppercase tracking-wider block">
                  {ui("LIVE POLLING WINDOW COUNTDOWN")}
                </span>
                <span className="font-semibold text-slate-800 dark:text-[#F8FAFC]">
                  {ui("28 hours, 15 minutes remaining (Day 1 of 2 (Polling Day Active))")}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
            <span className="text-xs text-slate-500 dark:text-[#94A3B8] font-medium">{ui("Lifecycle State:")}</span>
            <div className="relative">
              <select
                value={lifecycleState}
                onChange={(e) => setLifecycleState(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] text-slate-800 dark:text-[#F8FAFC] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#635BFF] cursor-pointer"
              >
                <option value="Active: Day 1 (28h left)">{ui("Active: Day 1 (28h left)")}</option>
                <option value="Active: Day 2 (Final Hours)">{ui("Active: Day 2 (Final Hours)")}</option>
                <option value="Concluded (Archive Mode)">{ui("Concluded (Archive Mode)")}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. PRIMARY NAVIGATION TABS (Strict Requirement: 3 Tabs)              */}
      {/* ===================================================================== */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#29364A] pb-2">
        <button
          onClick={() => setActiveTab("LIVE")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "LIVE"
              ? "bg-[#635BFF] text-white shadow-xs"
              : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B2638]"
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>{ui("Live Dashboard")}</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping ml-0.5" />
        </button>

        <button
          onClick={() => setActiveTab("NOTIFICATIONS")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "NOTIFICATIONS"
              ? "bg-[#635BFF] text-white shadow-xs"
              : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B2638]"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>{ui("Notification Settings")}</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
            {ui("In-App & Email")}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("HISTORY")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === "HISTORY"
              ? "bg-[#635BFF] text-white shadow-xs"
              : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B2638]"
          }`}
        >
          <History className="w-4 h-4" />
          <span>{ui("Election History")}</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-[#94A3B8]">
            {ui("3 Records")}
          </span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: LIVE DASHBOARD VIEW                                            */}
      {/* ===================================================================== */}
      {activeTab === "LIVE" && (
        <div className="space-y-5">
          {telemetryError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
              <span className="font-semibold">{telemetryError}</span>
              <button
                type="button"
                onClick={() => void handleSyncTelemetry()}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                {ui("Retry")}
              </button>
            </div>
          )}
          {/* 7 KPI SUMMARY METRIC CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {/* 1. TOTAL REGISTERED */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("TOTAL REGISTERED")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-[#2A1B4E] flex items-center justify-center text-purple-600 dark:text-[#B892FF]">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-[#F8FAFC]">
                {isLoadingTelemetry ? "—" : totalRegistered.toLocaleString()}
              </div>
              <span className="text-[10px] text-slate-400 dark:text-[#64748B] mt-1">{ui("100% Electoral Roll")}</span>
            </div>

            {/* 2. VOTES CAST */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("VOTES CAST")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {isLoadingTelemetry ? "—" : totalVotesCast.toLocaleString()}
              </div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400/80 font-medium mt-1">
                {isLoadingTelemetry ? "—" : `${overallVotingPct}${ui("% Cast so far")}`}
              </span>
            </div>

            {/* 3. PENDING VOTERS */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("PENDING VOTERS")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-amber-500 dark:text-amber-400">
                {isLoadingTelemetry ? "—" : totalRemaining.toLocaleString()}
              </div>
              <span className="text-[10px] text-amber-600 dark:text-amber-400/80 font-medium mt-1">
                {isLoadingTelemetry
                  ? "—"
                  : `${totalRegistered > 0 ? Math.max(0, 100 - parseFloat(overallVotingPct)).toFixed(1) : "0.0"}${ui("% Yet to Vote")}`}
              </span>
            </div>

            {/* 4. VOTING % */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("VOTING %")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-indigo-600 dark:text-[#818CF8]">
                {isLoadingTelemetry ? "—" : `${overallVotingPct}%`}
              </div>
              <span className="text-[10px] text-slate-400 dark:text-[#64748B] mt-1">{ui("(Cast / Total) × 100")}</span>
            </div>

            {/* 5. TOTAL BOOTHS */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("TOTAL BOOTHS")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#1E293B] flex items-center justify-center text-slate-600 dark:text-[#94A3B8]">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-slate-900 dark:text-[#F8FAFC]">
                {isLoadingTelemetry ? "—" : totalStations}
              </div>
              <span className="text-[10px] text-slate-400 dark:text-[#64748B] mt-1">{ui("Constituency Matrix")}</span>
            </div>

            {/* 6. BOOTHS LIVE */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("BOOTHS LIVE")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Radio className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {isLoadingTelemetry ? "—" : `${IS_DEV_PREVIEW ? totalStations : boothsReportingCount} / ${totalStations}`}
              </div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                {totalStations > 0
                  ? `${Math.round(((IS_DEV_PREVIEW ? totalStations : boothsReportingCount) / totalStations) * 100)}% ${ui("Online")}`
                  : ui("0% Online")}
              </span>
            </div>

            {/* 7. VERIFIED TURNOUT */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                  {ui("VERIFIED TURNOUT")}
                </span>
                <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-[#2A1B4E] flex items-center justify-center text-purple-600 dark:text-[#B892FF]">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-black text-purple-600 dark:text-[#C084FC]">
                {isLoadingTelemetry ? "—" : verifiedTurnoutPct}
              </div>
              <span className="text-[10px] text-slate-400 dark:text-[#64748B] mt-1">{ui("ECI Serial Audited")}</span>
            </div>
          </div>

          {/* ================================================================= */}
          {/* TIME-WISE VOTING PROGRESSION & TURNOUT VELOCITY AREA CHART        */}
          {/* ================================================================= */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#29364A] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-purple-500" />
                  <h3 className="font-extrabold text-slate-900 dark:text-[#F8FAFC] text-sm sm:text-base">
                    {ui("Time-wise Voting Progression & Turnout Velocity")}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 dark:bg-[#2A1B4E] text-purple-700 dark:text-[#B892FF] border border-purple-200 dark:border-[#49307E]">
                    {ui("ECI Checkpoints")}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  {ui("Cumulative turnout curve across standard reporting checkpoints with incremental surge velocity.")}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                <span className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("Perspective:")}</span>
                <div className="relative">
                  <select
                    value={perspective}
                    onChange={(e) => setPerspective(e.target.value)}
                    className="appearance-none pl-3 pr-8 py-1 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#1B2638] text-slate-800 dark:text-[#F8FAFC] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#635BFF] cursor-pointer"
                  >
                    <option value="Entire Constituency (Consolidated)">{ui("Entire Constituency (Consolidated)")}</option>
                    <option value="Urban Cluster Only">{ui("Urban Cluster Only")}</option>
                    <option value="Peri-Urban &amp; Semi-Rural">{ui("Peri-Urban & Semi-Rural")}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* High-Fidelity SVG Area Curve Chart */}
            <div className="w-full overflow-x-auto pt-2 pb-1">
              <div className="min-w-[680px] h-[220px] relative select-none">
                <svg className="w-full h-full" viewBox="0 0 1000 220" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="turnoutAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.45" />
                      <stop offset="60%" stopColor="#3B82F6" stopOpacity="0.12" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
                    </linearGradient>
                    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#3B82F6" floodOpacity="0.6" />
                    </filter>
                  </defs>

                  {/* Horizontal Grid lines */}
                  {[
                    { label: "100%", y: 25 },
                    { label: "75%", y: 65 },
                    { label: "50%", y: 105 },
                    { label: "25%", y: 145 },
                    { label: "0%", y: 185 },
                  ].map((grid, idx) => (
                    <g key={idx}>
                      <text
                        x="35"
                        y={grid.y + 3}
                        className="text-[10px] fill-slate-400 dark:fill-[#64748B] font-mono text-right"
                        textAnchor="end"
                      >
                        {grid.label}
                      </text>
                      <line
                        x1="45"
                        y1={grid.y}
                        x2="980"
                        y2={grid.y}
                        stroke="currentColor"
                        strokeDasharray="3 3"
                        className="text-slate-200 dark:text-[#1E293B]"
                        strokeWidth="1"
                      />
                    </g>
                  ))}

                  {/* Area Fill */}
                  {chartAreaPath && (
                    <path
                      d={chartAreaPath}
                      fill="url(#turnoutAreaGradient)"
                    />
                  )}

                  {/* Smooth Curved Line */}
                  {chartLinePath && (
                    <path
                      d={chartLinePath}
                      fill="none"
                      stroke="#3B82F6"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      filter="url(#glow)"
                    />
                  )}

                  {/* Checkpoint Nodes & Floating Tags */}
                  {chartNodes.map((node, i) => (
                    <g key={i}>
                      {/* Floating percentage label directly above point */}
                      <text
                        x={node.x}
                        y={node.y - 10}
                        textAnchor="middle"
                        className="text-[11px] font-black fill-slate-800 dark:fill-white font-mono"
                      >
                        {node.pct}
                      </text>
                      {/* Node Circle Outer Glow */}
                      <circle cx={node.x} cy={node.y} r="6" fill="#3B82F6" fillOpacity="0.4" />
                      {/* Node Circle Outer Ring */}
                      <circle cx={node.x} cy={node.y} r="4.5" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="2" />
                      {/* X-axis time label below */}
                      <text
                        x={node.x}
                        y="204"
                        textAnchor="middle"
                        className="text-[10px] font-bold fill-slate-400 dark:fill-[#94A3B8]"
                      >
                        {ui(node.time)}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </div>

            {/* 7 Checkpoint Metric Boxes (Below Chart) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-1">
              {checkpoints.map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] transition-all hover:border-blue-500/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8]">{slot.time}</span>
                    <span className="text-sm font-black text-slate-900 dark:text-[#F8FAFC]">{slot.percentage}%</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-200/60 dark:border-[#1E293B]">
                    <span className="text-[10px] text-slate-400 dark:text-[#64748B]">
                      {slot.votes.toLocaleString()} {ui("votes")}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400">
                      {slot.surge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ================================================================= */}
          {/* POLLING STATION TURNOUT INTELLIGENCE + EMBEDDED LIVE QUEUE TABLE  */}
          {/* ================================================================= */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
            {/* Top Low-Crowd Alert Strip */}
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse mt-1 sm:mt-0 shrink-0" />
                <div>
                  <span className="font-extrabold text-emerald-900 dark:text-emerald-200">
                    {ui("Election Day Live Queue Monitor:")} {lowCrowdSummary.count} {ui("Booth(s) with No/Low Crowd")}
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-300/90 block sm:inline sm:ml-2">
                    ({lowCrowdSummary.totalUnvoted.toLocaleString()} {ui("unvoted electors ready to mobilize)")}
                  </span>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={showLowCrowdOnly}
                  onChange={(e) => setShowLowCrowdOnly(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <span>{ui("Show Low Crowd Booths Only")}</span>
              </label>
            </div>

            {/* Table Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold text-slate-900 dark:text-[#F8FAFC] text-sm sm:text-base">
                    {ui("Polling Station Turnout Intelligence Table")}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-[#94A3B8] border border-slate-200 dark:border-[#29364A]">
                    {matchedStations} {ui("Stations Found")}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  {ui("Complete 13-metric audit including BLO phone, karyakartas, slip delivery, projected vs live turnout, and elector inspection.")}
                </p>
              </div>

              <button
                onClick={handleResetFilters}
                className="text-xs font-bold text-indigo-600 dark:text-[#818CF8] hover:underline self-start sm:self-center cursor-pointer"
              >
                {ui("Reset Filters")}
              </button>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
                {/* Search Input */}
                <div className="relative min-w-[240px] sm:w-80">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={ui("Search booth #, station, locality...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-800 dark:text-[#F8FAFC] text-xs placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:ring-1 focus:ring-[#635BFF]"
                  />
                </div>
              </div>

              {/* Dropdowns */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Turnout Range Dropdown */}
                <div className="relative">
                  <select
                    value={turnoutRangeFilter}
                    onChange={(e) => setTurnoutRangeFilter(e.target.value)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-800 dark:text-[#F8FAFC] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#635BFF] cursor-pointer"
                  >
                    <option value="ALL">{ui("Turnout: All Ranges")}</option>
                    <option value="HIGH">{ui("High (>= 60%)")}</option>
                    <option value="MID">{ui("Moderate (45-60%)")}</option>
                    <option value="LOW">{ui("Lagging (< 45%)")}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* BLO Officer Dropdown */}
                <div className="relative">
                  <select
                    value={bloFilter}
                    onChange={(e) => setBloFilter(e.target.value)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-slate-800 dark:text-[#F8FAFC] text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#635BFF] cursor-pointer"
                  >
                    <option value="ALL">{ui("All Assigned BLO Officers")}</option>
                    {(IS_DEV_PREVIEW ? booths.map(b => b.bloName) : agents).map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            <div ref={turnout.scroll} className={`${styles.wrapper} rounded-xl border border-slate-200 dark:border-[#29364A]`}>
              <table className="w-full text-left text-xs border-collapse">
                <colgroup>
                  {[5, 13, 7, 12, 7, 8, 8, 6, 7, 8, 9, 10].map((width, index) =>
                    <col key={index} style={{ width: width + "%" }} />)}
                </colgroup>
                <thead className="bg-slate-50 dark:bg-[#101827] text-slate-500 dark:text-[#94A3B8] text-[10px] uppercase font-bold tracking-wider border-b border-slate-200 dark:border-[#29364A]">
                  <tr>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("BOOTH #")}</th>
                    <th className="py-3 px-3.5 min-w-[200px]">{ui("POLLING STATION & LOCALITY")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("TOTAL")}</th>
                    <th className="py-3 px-3.5 min-w-[170px]">{ui("BLO INCHARGE")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("KARYAKARTAS")}</th>
                    <th className="py-3 px-3.5 min-w-[130px]">{ui("SLIP DELIVERY")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("PROJECTED")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("VOTES CAST")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("REMAINING")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap text-right">{ui("LIVE TURNOUT")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">{ui("QUEUE STATUS")}</th>
                    <th className="py-3 px-3.5 whitespace-nowrap text-right">{ui("ACTION")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#29364A]">
                  {telemetryError && filteredBooths.length === 0 && !turnout.loading ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-rose-600 dark:text-rose-400 font-medium">
                        {telemetryError}
                      </td>
                    </tr>
                  ) : !filteredBooths.length && !turnout.error && !turnout.loading ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-500 dark:text-[#94A3B8] font-medium">
                        {ui("No polling stations or turnout records found.")}
                      </td>
                    </tr>
                  ) : <VirtualRows table={turnout} columns={12} rows={filteredBooths}>{(booth) => {
                    const isSlipHigh = booth.slipDeliveryPct >= 80;
                    const isTurnoutHigh = booth.liveTurnoutPct >= 60;
                    const isTurnoutMid = booth.liveTurnoutPct >= 45 && booth.liveTurnoutPct < 60;
                    const qMeta = queueMap[String(booth.boothNumber)];
                    const qLevel = qMeta?.queueLevel ?? (IS_DEV_PREVIEW ? (booth.liveTurnoutPct < 60 ? "LOW" : "MODERATE") : "UNKNOWN");
                    const waitMins = qMeta?.estimatedWaitMins ?? (IS_DEV_PREVIEW ? (qLevel === "LOW" ? 5 : 14) : 0);
                    const unvotedCount = qMeta?.unvotedCount ?? booth.remainingVoters;

                    return (
                      <tr
                        key={booth.boothNumber}
                        className="border-b border-slate-200 dark:border-[#29364A] hover:bg-slate-50 dark:hover:bg-[#1E293B]/70 transition-colors"
                      >
                        {/* 1. Booth Number */}
                        <td className="py-3.5 px-3.5 font-mono font-bold text-slate-900 dark:text-white">
                          #{booth.boothNumber}
                        </td>

                        {/* 2. Station & Locality */}
                        <td className="py-3.5 px-3.5">
                          <span className="font-bold text-slate-900 dark:text-white block">{booth.name}</span>
                          <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] mt-0.5 block">
                            {booth.locality}
                          </span>
                        </td>

                        {/* 3. Total */}
                        <td className="py-3.5 px-3.5 font-semibold text-slate-800 dark:text-[#F8FAFC]">
                          {booth.totalVoters.toLocaleString()}
                        </td>

                        {/* 4. BLO Incharge */}
                        <td className="py-3.5 px-3.5">
                          <span className="font-bold text-slate-900 dark:text-white block">{booth.bloName}</span>
                          <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] font-mono mt-0.5 block">
                            {booth.bloPhone}
                          </span>
                        </td>

                        {/* 5. Karyakartas */}
                        <td className="py-3.5 px-3.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 dark:bg-[#2A1B4E] text-purple-700 dark:text-[#B892FF] border border-purple-200 dark:border-[#49307E]">
                            {booth.karyakartaCount} {ui("Cadre")}
                          </span>
                        </td>

                        {/* 6. Slip Delivery */}
                        <td className="py-3.5 px-3.5">
                          <div className="flex items-center gap-2">
                            <div className="w-16 bg-slate-100 dark:bg-[#1E293B] rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-1.5 rounded-full ${
                                  isSlipHigh ? "bg-[#8B5CF6]" : "bg-amber-500"
                                }`}
                                style={{ width: `${booth.slipDeliveryPct}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-800 dark:text-white text-[11px]">
                              {booth.slipDeliveryPct}%
                            </span>
                          </div>
                        </td>

                        {/* 7. Projected */}
                        <td className="py-3.5 px-3.5">
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {booth.projectedTurnout}%
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] mt-0.5 block">
                            {ui("Last:")} {booth.lastTurnout}%
                          </span>
                        </td>

                        {/* 8. Votes Cast */}
                        <td className="py-3.5 px-3.5 font-bold text-emerald-600 dark:text-emerald-400">
                          {booth.votesCast.toLocaleString()}
                        </td>

                        {/* 9. Remaining */}
                        <td className="py-3.5 px-3.5 font-bold text-amber-500 dark:text-amber-400">
                          {booth.remainingVoters.toLocaleString()}
                        </td>

                        {/* 10. Live Turnout Badge */}
                        <td className="py-3.5 px-3.5 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded text-xs font-black ${
                              isTurnoutHigh
                                ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60"
                                : isTurnoutMid
                                ? "bg-purple-100 dark:bg-[#2A1B4E] text-purple-800 dark:text-[#C084FC] border border-purple-300 dark:border-[#49307E]"
                                : "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60"
                            }`}
                          >
                            {booth.liveTurnoutPct}%
                          </span>
                        </td>

                        {/* 11. Embedded Live Queue Status */}
                        <td className="py-3.5 px-3.5 whitespace-nowrap">
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                qLevel === "NO_QUEUE" || qLevel === "LOW"
                                  ? "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60"
                                  : qLevel === "MODERATE"
                                  ? "bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/60"
                                  : "bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/60"
                              }`}
                            >
                              {qLevel === "UNKNOWN" ? ui("Unknown") : `${qLevel.replace("_", " ")} (~${waitMins}m)`}
                            </span>
                            {qMeta?.notifiedSupportersCount ? (
                              <span className="block text-[10px] text-slate-400">
                                {qMeta.notifiedSupportersCount} {ui("alerted")}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* 12. Low Crowd Mobilization Action */}
                        <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openMobilizeModal(booth)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors cursor-pointer"
                          >
                            <Bell className="w-3 h-3" />
                            <span>{ui("Send Low Crowd Alert (")}{unvotedCount})</span>
                          </button>
                        </td>
                      </tr>
                    );
                  }}</VirtualRows>}
                </tbody>
              </table>
            </div>

            {/* Table Footer with Pagination Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#29364A] text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">
                {ui("Showing")} {filteredBooths.length} {ui("of")} {matchedStations} {ui("Polling Stations")}
              </span>


            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: NOTIFICATION SETTINGS                                          */}
      {/* ===================================================================== */}
      {activeTab === "NOTIFICATIONS" && (
        <div className="p-6 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-6">
          <div className="border-b border-slate-100 dark:border-[#29364A] pb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#635BFF]" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {ui("Live Polling Notification Dispatch Settings")}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
              {ui("Configure real-time push and email broadcast frequencies, designated recipient roles, and alert thresholds.")}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            {/* Delivery Channels */}
            <div className="space-y-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B]">
              <h3 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-500" />
                <span>{ui("Delivery Channels & Frequency")}</span>
              </h3>

              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">{ui("In-App Mobile Push Notifications")}</span>
                    <span className="text-[11px] text-slate-400 dark:text-[#94A3B8]">{ui("Delivered directly to Booth Agents and Coordinators")}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={inAppEnabled}
                    onChange={(e) => setInAppEnabled(e.target.checked)}
                    className="w-4 h-4 text-[#635BFF] rounded"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">{ui("In-App Notification Frequency")}</label>
                  <select
                    value={inAppFrequency}
                    disabled={!inAppEnabled}
                    onChange={(e) => setInAppFrequency(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] text-slate-800 dark:text-white font-semibold"
                  >
                    <option value="15_MIN">{ui("Every 15 Minutes")}</option>
                    <option value="30_MIN">{ui("Every 30 Minutes (Recommended)")}</option>
                    <option value="60_MIN">{ui("Every 60 Minutes (Hourly)")}</option>
                    <option value="2_HOURS">{ui("Every 2 Hours")}</option>
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] flex items-center justify-between mt-4">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">{ui("Email Intelligence Briefs")}</span>
                    <span className="text-[11px] text-slate-400 dark:text-[#94A3B8]">{ui("Consolidated analytical reports to campaign leadership")}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={emailEnabled}
                    onChange={(e) => setEmailEnabled(e.target.checked)}
                    className="w-4 h-4 text-[#635BFF] rounded"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">{ui("Email Broadcast Frequency")}</label>
                  <select
                    value={emailFrequency}
                    disabled={!emailEnabled}
                    onChange={(e) => setEmailFrequency(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] text-slate-800 dark:text-white font-semibold"
                  >
                    <option value="15_MIN">{ui("Every 15 Minutes")}</option>
                    <option value="30_MIN">{ui("Every 30 Minutes")}</option>
                    <option value="60_MIN">{ui("Every 60 Minutes (Recommended)")}</option>
                    <option value="2_HOURS">{ui("Every 2 Hours")}</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Notification Recipients & User Selection */}
            <div className="space-y-3.5 p-4 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-500" />
                  <span>{ui("Notification Recipients & User Selection")}</span>
                </h3>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isSelectAllUsersChecked}
                    onChange={(e) => handleToggleSelectAllUsers(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-[#635BFF] cursor-pointer"
                  />
                  <span>{ui("Select All Users (")}{totalUsersPoolCount.toLocaleString()})</span>
                </label>
              </div>

              {/* Candidate Account Card */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyCandidateAdmin}
                  onChange={(e) => setNotifyCandidateAdmin(e.target.checked)}
                  className="mt-0.5 w-3.5 h-3.5 rounded text-[#635BFF] cursor-pointer"
                />
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">{ui("Candidate Account (1)")}</span>
                  <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                    {ui("Candidate Portal Admin — Receives overall constituency summary, alerts & closing reports")}
                  </span>
                </div>
              </label>

              {/* Karyakarta Users Under Candidate Card */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allKaryakartasSelected}
                    onChange={(e) => handleToggleAllKaryakartas(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-[#635BFF] cursor-pointer"
                  />
                  <span className="font-bold text-slate-900 dark:text-white">
                    {ui("Karyakarta Users Under Candidate (")}{totalKaryakartaPoolCount.toLocaleString()} {ui("Total)")}
                  </span>
                </label>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={ui("Search karyakarta by name or booth #...")}
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-800 dark:text-white text-xs placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#635BFF]"
                  />
                </div>

                {/* Quick Filter Tabs */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setRecipientTab("ALL")}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                      recipientTab === "ALL"
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                        : "bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#29364A] hover:text-slate-900"
                    }`}
                  >
                    {ui("All Karyakartas (")}{totalKaryakartaPoolCount.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecipientTab("ACTIVE")}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                      recipientTab === "ACTIVE"
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                        : "bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#29364A] hover:text-slate-900"
                    }`}
                  >
                    {ui("Active on Field (")}{activeFieldPoolCount.toLocaleString()})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecipientTab("SELECTED")}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                      recipientTab === "SELECTED"
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                        : "bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#29364A] hover:text-slate-900"
                    }`}
                  >
                    {ui("Selected (")}{selectedRecipientCountDisplay.toLocaleString()})
                  </button>
                </div>

                {/* Scrollable Karyakarta User Checkbox List */}
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1 custom-scroll">
                  {filteredRecipients.map((k) => {
                    const checked = selectedKaryakartaIds.includes(k.id);
                    return (
                      <label
                        key={k.id}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2638] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleSingleKaryakarta(k.id)}
                            className="w-3.5 h-3.5 rounded text-[#635BFF] cursor-pointer shrink-0"
                          />
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {k.name} {ui("— Booth #")}{k.boothNumber}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            k.isOnline
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {k.isOnline ? ui("Active") : ui("Offline")}
                        </span>
                      </label>
                    );
                  })}

                  {filteredRecipients.length === 0 && (
                    <p className="text-center text-[11px] text-slate-400 py-4">
                      {ui("No karyakarta users match the current filter.")}
                    </p>
                  )}
                </div>
              </div>

              {/* Category Checkboxes */}
              <div className="pt-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 block mb-2">{ui("Subscribed Event Categories")}</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={categoryOverallTurnout}
                      onChange={(e) => setCategoryOverallTurnout(e.target.checked)}
                      className="rounded text-[#635BFF]"
                    />
                    <span>{ui("Overall Turnout")}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={categoryBoothWise}
                      onChange={(e) => setCategoryBoothWise(e.target.checked)}
                      className="rounded text-[#635BFF]"
                    />
                    <span>{ui("Booth Updates")}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={categoryLowTurnoutAlerts}
                      onChange={(e) => setCategoryLowTurnoutAlerts(e.target.checked)}
                      className="rounded text-[#635BFF]"
                    />
                    <span>{ui("Low Turnout Alerts")}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={categoryCriticalGrievances}
                      onChange={(e) => setCategoryCriticalGrievances(e.target.checked)}
                      className="rounded text-[#635BFF]"
                    />
                    <span>{ui("Critical Incidents")}</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={categoryFinalReport}
                      onChange={(e) => setCategoryFinalReport(e.target.checked)}
                      className="rounded text-[#635BFF]"
                    />
                    <span>{ui("Final Closing Report")}</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-[#29364A]">
            <button
              onClick={handleSaveNotificationSettings}
              className="px-5 py-2.5 bg-[#635BFF] hover:bg-[#5249EC] text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
            >
              {ui("Save Notification Configuration")}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ELECTION HISTORY ARCHIVE                                       */}
      {/* ===================================================================== */}
      {activeTab === "HISTORY" && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-purple-600 dark:text-[#B892FF]" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {ui("Statutory Election History Archive")}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                {ui("Completed election live polling sessions are preserved in read-only audit mode with immutable turnout records.")}
              </p>
            </div>

            <button
              onClick={() => handleExportData("EXCEL")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{ui("Export Historical Dataset (XLSX)")}</span>
            </button>
          </div>

          {/* Historical Elections Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HISTORICAL_ELECTIONS.map((hist) => (
              <div
                key={hist.id}
                className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 dark:bg-[#2A1B4E] text-purple-700 dark:text-[#B892FF] border border-purple-200 dark:border-[#49307E]">
                    {ui(hist.type)}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-400 dark:text-[#94A3B8]">{ui(hist.date)}</span>
                </div>

                <h3 className="font-bold text-slate-900 dark:text-white text-sm">{ui(hist.title)}</h3>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/70 dark:border-[#1E293B] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Final Turnout:")}</span>
                    <strong className="text-indigo-600 dark:text-[#818CF8]">{hist.finalPercentage}%</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Votes Cast:")}</span>
                    <strong className="text-slate-800 dark:text-white">
                      {hist.votesCast.toLocaleString()} / {hist.registeredVoters.toLocaleString()}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Total Booths:")}</span>
                    <strong className="text-slate-800 dark:text-white">{hist.totalBooths} {ui("Polling Stations")}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Outcome Margin:")}</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">{ui(hist.winnerMargin)}</strong>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400 dark:text-[#64748B]">
                    {hist.notificationLogsCount} {ui("Dispatch Logs")}
                  </span>
                  <button
                    onClick={() => setSelectedHistoricalElection(hist)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-[#818CF8] hover:underline cursor-pointer"
                  >
                    <span>{ui("View Dossier")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Drilldown Modal for Selected Historical Election */}
          {selectedHistoricalElection && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-base">
                      {selectedHistoricalElection.title}
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-[#94A3B8]">
                      {ui("Concluded:")} {selectedHistoricalElection.date} {ui("• Read-Only Preserved Archive")}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedHistoricalElection(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B] text-center">
                    <span className="text-slate-400 dark:text-[#94A3B8] block text-[10px]">{ui("Turnout")}</span>
                    <span className="text-lg font-black text-indigo-600 dark:text-[#818CF8]">
                      {selectedHistoricalElection.finalPercentage}%
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B] text-center">
                    <span className="text-slate-400 dark:text-[#94A3B8] block text-[10px]">{ui("Votes Cast")}</span>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      {selectedHistoricalElection.votesCast.toLocaleString()}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B] text-center">
                    <span className="text-slate-400 dark:text-[#94A3B8] block text-[10px]">{ui("Total Booths")}</span>
                    <span className="text-lg font-black text-purple-600 dark:text-[#B892FF]">
                      {selectedHistoricalElection.totalBooths}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#1E293B] text-center">
                    <span className="text-slate-400 dark:text-[#94A3B8] block text-[10px]">{ui("Margin")}</span>
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {selectedHistoricalElection.winnerMargin}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-[#0B101A] border border-blue-200 dark:border-[#1E293B] text-xs text-slate-700 dark:text-[#94A3B8]">
                  {ui("Historical turnout records are locked for statutory ECI compliance. All individual voter stamps and notification logs remain preserved.")}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => handleExportData("PDF")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] text-xs font-bold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#1B2638] cursor-pointer"
                  >
                    {ui("Download Dossier (PDF)")}
                  </button>
                  <button
                    onClick={() => setSelectedHistoricalElection(null)}
                    className="px-4 py-1.5 rounded-xl bg-[#635BFF] text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    {ui("Close")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* EMBEDDED BULK LOW-CROWD MOBILIZATION MODAL */}
      {mobilizeBooth && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendMobilizationAlert}
            className="bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#29364A] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {ui("Send Low Crowd Mobilization Alert — Booth #")}{mobilizeBooth.boothNumber}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  {mobilizeBooth.boothName} {ui("• Est. wait ~")}{mobilizeBooth.waitMins} {ui("mins")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobilizeBooth(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {ui("Target Audience")}
                </label>
                <select
                  value={mobilizeSegment}
                  onChange={(e) => setMobilizeSegment(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
                >
                  <option value="ALL_UNVOTED">
                    {ui("All Unvoted Voters (")}{mobilizeBooth.unvotedCount})
                  </option>
                  <option value="SUPPORTERS_ONLY">
                    {ui("Supporters Only (")}{mobilizeBooth.unvotedSupportersCount})
                  </option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {ui("Dispatch Channel")}
                </label>
                <select
                  value={mobilizeChannel}
                  onChange={(e) => setMobilizeChannel(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
                >
                  <option value="WHATSAPP">{ui("WhatsApp Broadcast")}</option>
                  <option value="SMS">{ui("SMS Alert Gateway")}</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Customizable Alert Message")}
              </label>
              <textarea
                required
                rows={3}
                value={mobilizeMessage}
                onChange={(e) => setMobilizeMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMobilizeBooth(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] text-xs font-bold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={isSendingMobilization}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{isSendingMobilization ? ui("Dispatching...") : ui("Confirm & Dispatch Alert")}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
