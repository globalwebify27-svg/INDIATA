"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  Vote,
  AlertCircle,
  MapPin,
  Sparkles,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Search,
  CheckCircle2,
  UserPlus,
  SlidersHorizontal,
  Building2,
  MessageSquare,
  Printer,
  ShieldCheck,
  Activity,
  Layers,
  PieChart,
  Radio,
  Clock,
  TrendingUp,
  Award,
  ChevronDown,
  HelpCircle,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import {
  AuditEventRecord,
  SEED_SYNCED_AUDIT_LOGS,
  isVisibleToCandidateAudit,
  loadSyncedCandidateAuditLogs,
} from "@/lib/audit-sync";

// ============================================================================
// TOOLTIP HELPER (LOCAL TO WAR ROOM DASHBOARD)
// ============================================================================

function InfoTooltip({ text, align = "center" }: { text: string; align?: "center" | "right" | "left" }) {
  const posClass =
    align === "right"
      ? "right-0"
      : align === "left"
      ? "left-0"
      : "left-1/2 -translate-x-1/2";

  return (
    <span className="relative inline-flex items-center group/tip shrink-0">
      <button
        type="button"
        aria-label={text}
        className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-800/80 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:border-slate-400 flex items-center justify-center transition-colors cursor-help focus:outline-none"
      >
        <HelpCircle className="w-3 h-3" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute bottom-full mb-2 ${posClass} z-50 w-60 p-2.5 rounded-xl bg-slate-900 text-white text-[11px] font-medium leading-relaxed shadow-xl border border-slate-700/80 text-left whitespace-normal`}
      >
        {text}
      </span>
    </span>
  );
}

// ============================================================================
// DATA MODELS & REPOSITORIES (MATCHING CANDIDATE WAR ROOM REPO)
// ============================================================================

interface ElectionContext {
  electionName: string;
  state: string;
  constituency: string;
  candidateName: string;
  partyName: string;
  totalVoters: number;
  coveredVoters: number;
  totalBooths: number;
  activeKaryakartas: number;
  liveSurveyProgressPercent: number;
  voterSlipsGeneratedPercent: number;
  turnoutTargetPercent: number;
}

const ELECTION_META: ElectionContext = {
  electionName: "Lok Sabha General Elections 2024",
  state: "Maharashtra",
  constituency: "34 - Pune Parliamentary Constituency",
  candidateName: "Adv. Vikram Patil",
  partyName: "Rashtriya Vikas Morcha",
  totalVoters: 2154200,
  coveredVoters: 1682300,
  totalBooths: 2045,
  activeKaryakartas: 4850,
  liveSurveyProgressPercent: 78.2,
  voterSlipsGeneratedPercent: 84.6,
  turnoutTargetPercent: 72,
};

interface PollingStationRecord {
  boothNumber: number;
  name: string;
  locality: string;
  prabhaag: string;
  totalVoters: number;
  grade: "Grade A" | "Grade B • Swing" | "Grade C • Swing" | "Grade D • Swing";
  bloName: string;
  bloPhone: string;
  karyakartas: number;
  slipsPercent: number;
  slipsDelivered: number;
  slipsRemaining: number;
  projectedTurnout: number;
  lastTurnout: number;
}

const BOOTH_RECORDS: PollingStationRecord[] = [
  {
    boothNumber: 101,
    name: "Navbharat High School, Room 1",
    locality: "Kothrud Depot Road",
    prabhaag: "Prabhaag 12 - Kothrud West",
    totalVoters: 1142,
    grade: "Grade A",
    bloName: "Sanjay K. Kulkarni",
    bloPhone: "+91 98220 11234",
    karyakartas: 5,
    slipsPercent: 92,
    slipsDelivered: 1051,
    slipsRemaining: 91,
    projectedTurnout: 74.0,
    lastTurnout: 68.4,
  },
  {
    boothNumber: 102,
    name: "Navbharat High School, Room 2",
    locality: "Kothrud Depot Road",
    prabhaag: "Prabhaag 12 - Kothrud West",
    totalVoters: 1205,
    grade: "Grade A",
    bloName: "Asha V. More",
    bloPhone: "+91 98220 54321",
    karyakartas: 4,
    slipsPercent: 88,
    slipsDelivered: 1060,
    slipsRemaining: 145,
    projectedTurnout: 71.5,
    lastTurnout: 65.2,
  },
  {
    boothNumber: 103,
    name: "Dr. Babasaheb Ambedkar Samaj Mandir",
    locality: "Paud Phata",
    prabhaag: "Prabhaag 12 - Kothrud West",
    totalVoters: 980,
    grade: "Grade B • Swing",
    bloName: "Rameshwar P. Mane",
    bloPhone: "+91 94220 98765",
    karyakartas: 3,
    slipsPercent: 74,
    slipsDelivered: 725,
    slipsRemaining: 255,
    projectedTurnout: 66.0,
    lastTurnout: 54.1,
  },
  {
    boothNumber: 104,
    name: "Pune Municipal Primary School No. 18",
    locality: "Erandwane",
    prabhaag: "Prabhaag 13 - Erandwane",
    totalVoters: 1350,
    grade: "Grade B • Swing",
    bloName: "Geeta N. Salunkhe",
    bloPhone: "+91 98901 23456",
    karyakartas: 6,
    slipsPercent: 68,
    slipsDelivered: 918,
    slipsRemaining: 432,
    projectedTurnout: 63.8,
    lastTurnout: 51.3,
  },
  {
    boothNumber: 105,
    name: "Abasaheb Garware College, Hall B",
    locality: "Karve Road",
    prabhaag: "Prabhaag 13 - Erandwane",
    totalVoters: 1480,
    grade: "Grade C • Swing",
    bloName: "Dattatraya Shinde",
    bloPhone: "+91 97632 11098",
    karyakartas: 3,
    slipsPercent: 58,
    slipsDelivered: 858,
    slipsRemaining: 622,
    projectedTurnout: 58.2,
    lastTurnout: 48.9,
  },
  {
    boothNumber: 106,
    name: "Modern High School, Wing A",
    locality: "Shivajinagar Gaothan",
    prabhaag: "Prabhaag 14 - Shivajinagar",
    totalVoters: 1120,
    grade: "Grade A",
    bloName: "Nitin B. Jagtap",
    bloPhone: "+91 98505 44321",
    karyakartas: 4,
    slipsPercent: 85,
    slipsDelivered: 952,
    slipsRemaining: 168,
    projectedTurnout: 73.4,
    lastTurnout: 69.1,
  },
  {
    boothNumber: 107,
    name: "Ferguson Junior College Library",
    locality: "FC Road",
    prabhaag: "Prabhaag 14 - Shivajinagar",
    totalVoters: 1290,
    grade: "Grade B • Swing",
    bloName: "Madhavi R. Joshi",
    bloPhone: "+91 98231 77654",
    karyakartas: 4,
    slipsPercent: 71,
    slipsDelivered: 916,
    slipsRemaining: 374,
    projectedTurnout: 68.0,
    lastTurnout: 62.4,
  },
  {
    boothNumber: 108,
    name: "Gokhale Memorial Community Hall",
    locality: "Deccan Gymkhana",
    prabhaag: "Prabhaag 14 - Shivajinagar",
    totalVoters: 890,
    grade: "Grade D • Swing",
    bloName: "Pravin S. Gaikwad",
    bloPhone: "+91 99224 88321",
    karyakartas: 2,
    slipsPercent: 44,
    slipsDelivered: 392,
    slipsRemaining: 498,
    projectedTurnout: 51.0,
    lastTurnout: 41.5,
  },
];

interface DirectiveTask {
  id: string;
  title: string;
  assignedTo: string;
  assignedRole: string;
  boothNumber: number;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  deadline: string;
  status: "OVERDUE" | "IN PROGRESS" | "PENDING" | "COMPLETED";
}

const WAR_ROOM_TASKS: DirectiveTask[] = [
  {
    id: "TSK-101",
    title: "Distribute remaining 120 voter slips in Paud Phata swing cluster",
    assignedTo: "Vikas Mane",
    assignedRole: "Karyakarta",
    boothNumber: 103,
    priority: "CRITICAL",
    deadline: "Today, 5:00 PM",
    status: "OVERDUE",
  },
  {
    id: "TSK-102",
    title: "Verify 18 unmapped senior citizens for home voting assistance",
    assignedTo: "Pooja Jadhav",
    assignedRole: "Karyakarta Lead",
    boothNumber: 101,
    priority: "HIGH",
    deadline: "Tomorrow, 12:00 PM",
    status: "IN PROGRESS",
  },
  {
    id: "TSK-103",
    title: "Escalate low water pressure grievance TKT-9210 to PMC Ward Officer",
    assignedTo: "Ramesh Shinde",
    assignedRole: "War Room Operator",
    boothNumber: 105,
    priority: "HIGH",
    deadline: "Today, 6:30 PM",
    status: "IN PROGRESS",
  },
  {
    id: "TSK-104",
    title: "Set up Bluetooth slip printer desks at Navbharat School gate",
    assignedTo: "Ganesh Patil",
    assignedRole: "Booth Adhyaksh",
    boothNumber: 102,
    priority: "MEDIUM",
    deadline: "In 2 days",
    status: "PENDING",
  },
  {
    id: "TSK-105",
    title: "Cross-check ECI roll additions with BLO Sanjay Kulkarni",
    assignedTo: "Amit Deshmukh",
    assignedRole: "Prabhaag Incharge",
    boothNumber: 101,
    priority: "LOW",
    deadline: "Completed 2h ago",
    status: "COMPLETED",
  },
  {
    id: "TSK-106",
    title: "AI Voice broadcast follow-up for 420 undecided youth electors",
    assignedTo: "Sneha Joshi",
    assignedRole: "Campaign Manager",
    boothNumber: 104,
    priority: "MEDIUM",
    deadline: "Today, 8:00 PM",
    status: "IN PROGRESS",
  },
];

interface CriticalAlert {
  id: string;
  severity: "CRITICAL" | "HIGH" | "WARNING";
  category: string;
  title: string;
  description: string;
  affectedArea: string;
  timestamp: string;
  actionLabel: string;
  actionHref: string;
}

const CRITICAL_ALERTS: CriticalAlert[] = [
  {
    id: "alt-01",
    severity: "CRITICAL",
    category: "VOTER SLIP LAG",
    title: "3 High-Priority Swing Booths Under 50% Slip Distribution",
    description:
      "Booth #103 (Paud Phata, 48% slips), Booth #108 (Deccan, 44%), and Booth #112 (Karve Nagar, 46%) require urgent mobilizer surge before tomorrow evening.",
    affectedArea: "Prabhaag 12 & 14 (3 Polling Stations, 3,420 Electors)",
    timestamp: "12m ago",
    actionLabel: "Dispatch Surge Squad ->",
    actionHref: "/candidate/field-map",
  },
  {
    id: "alt-02",
    severity: "HIGH",
    category: "PUBLIC GRIEVANCE",
    title: "Critical Water Supply Disruption in Dahanukar Colony",
    description:
      "Ticket #TKT-9210 escalated: Low municipal water pressure reported by 45 resident households in swing sector. Immediate water tanker dispatch coordinated.",
    affectedArea: "Dahanukar Colony, Kothrud (Booth #102 & #103)",
    timestamp: "24m ago",
    actionLabel: "Open Ticket Desk ->",
    actionHref: "/candidate/office/tickets",
  },
  {
    id: "alt-03",
    severity: "HIGH",
    category: "CADRE INACTIVITY",
    title: "5 Assigned Karyakartas Inactive on Field for > 48 Hours",
    description:
      "Mobilizers in Ward 14 have not checked in or synced survey app packets. Substitute reserve table agents ready for immediate deployment.",
    affectedArea: "Ward 14 - Shivajinagar Gaothan",
    timestamp: "1h ago",
    actionLabel: "Reassign Cadre ->",
    actionHref: "/candidate/users",
  },
];

function fmtDashCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 100000) return `${(n / 100000).toFixed(2)} L`;
  return n.toLocaleString("en-IN");
}

export default function CandidateWarRoomDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  // Dynamic subscription-aware heading (Office Use vs Election Use)
  const [subscriptionPlanType, setSubscriptionPlanType] = useState<string>("ELECTION_MODULE");
  const [orgDisplayName, setOrgDisplayName] = useState<string>(IS_DEV_PREVIEW ? ELECTION_META.electionName : "War Room");
  const [orgConstituencyName, setOrgConstituencyName] = useState<string>(IS_DEV_PREVIEW ? ELECTION_META.constituency : "—");

  // Live database metrics (defaults to preview values ONLY in IS_DEV_PREVIEW mode; 0 for real empty orgs)
  const [liveVoterStats, setLiveVoterStats] = useState<any>(null);
  const [liveBoothList, setLiveBoothList] = useState<PollingStationRecord[] | null>(null);
  const [liveBoothStats, setLiveBoothStats] = useState<any>(null);
  const [liveWorkforce, setLiveWorkforce] = useState<any[] | null>(null);
  const [liveTicketStats, setLiveTicketStats] = useState<any>(null);
  const [pendingCorrections, setPendingCorrections] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();

    async function loadOrganizationContext() {
      if (typeof window !== "undefined" && !localStorage.getItem("rajtantra_access_token")) {
        return;
      }
      const [orgRes, voterStatsRes, boothsRes, boothStatsRes, workforceRes, ticketStatsRes, correctionRes] =
        await Promise.allSettled([
          apiFetch<any>("/organizations/current", { signal: ctrl.signal }),
          apiFetch<any>("/voters/stats", { signal: ctrl.signal }),
          apiFetch<any>("/booths?limit=50", { signal: ctrl.signal }),
          apiFetch<any>("/booths/stats", { signal: ctrl.signal }),
          apiFetch<any>("/booths/workforce", { signal: ctrl.signal }),
          apiFetch<any>("/tickets/stats", { signal: ctrl.signal }),
          apiFetch<{ meta: { total: number } }>("/surveys/corrections/list?status=PENDING_WAR_ROOM&limit=1", {
            signal: ctrl.signal,
          }),
        ]);

      if (!active || ctrl.signal.aborted) return;

      if (orgRes.status === "fulfilled" && orgRes.value?.data) {
        const org = orgRes.value.data;
        const plan = String(org.planType || "ELECTION_MODULE").toUpperCase();
        setSubscriptionPlanType(plan);
        if (org.constituencyName) {
          setOrgConstituencyName(org.constituencyName);
        }
        if (plan.startsWith("OFFICE")) {
          setOrgDisplayName(org.name || "Constituency Office Management");
        } else if (org.electionType) {
          const et = String(org.electionType).toUpperCase();
          if (et.includes("VIDHAN")) {
            setOrgDisplayName(`${org.constituencyName || ""} • Vidhan Sabha War Room`.trim());
          } else if (et.includes("LOK")) {
            setOrgDisplayName(`${org.constituencyName || ""} • Lok Sabha War Room`.trim());
          } else {
            setOrgDisplayName(org.name || "War Room");
          }
        }
      }

      if (voterStatsRes.status === "fulfilled" && voterStatsRes.value?.data) {
        setLiveVoterStats(voterStatsRes.value.data);
      }

      if (boothsRes.status === "fulfilled" && boothsRes.value?.data) {
        const rawBooths = Array.isArray(boothsRes.value.data?.booths)
          ? boothsRes.value.data.booths
          : Array.isArray(boothsRes.value.data)
            ? boothsRes.value.data
            : [];
        setLiveBoothList(
          rawBooths.map((b: any) => ({
            boothNumber: Number(b.boothNumber) || 0,
            name: b.boothName || `Polling Booth ${b.boothNumber}`,
            locality: b.locality || b.pollingAddress || "—",
            prabhaag: b.partNumber || "—",
            totalVoters: Number(b.totalVoters || 0),
            grade: (b.grade === "A"
              ? "Grade A"
              : b.grade === "C"
                ? "Grade C • Swing"
                : b.grade === "D"
                  ? "Grade D • Swing"
                  : "Grade B • Swing") as PollingStationRecord["grade"],
            bloName: b.bloName || "Unassigned",
            bloPhone: b.bloPhone || "—",
            karyakartas: Number(b.karyakartasCount || 0),
            slipsPercent: Number(b.slipsPercent || 0),
            slipsDelivered: Math.round((Number(b.totalVoters || 0) * Number(b.slipsPercent || 0)) / 100),
            slipsRemaining: Math.max(
              0,
              Number(b.totalVoters || 0) -
                Math.round((Number(b.totalVoters || 0) * Number(b.slipsPercent || 0)) / 100),
            ),
            projectedTurnout: Number(b.projectedTurnout || 0),
            lastTurnout: Number(b.lastTurnout || 0),
          })),
        );
      }

      if (boothStatsRes.status === "fulfilled" && boothStatsRes.value?.data) {
        setLiveBoothStats(boothStatsRes.value.data);
      }

      if (workforceRes.status === "fulfilled" && workforceRes.value?.data) {
        const rawCadre = Array.isArray(workforceRes.value.data) ? workforceRes.value.data : [];
        setLiveWorkforce(rawCadre);
      }

      if (correctionRes.status === "fulfilled" && correctionRes.value.success) {
        setPendingCorrections(correctionRes.value.data?.meta?.total ?? null);
      }

      if (ticketStatsRes.status === "fulfilled" && ticketStatsRes.value?.data) {
        setLiveTicketStats(ticketStatsRes.value.data);
      }
    }

    if (!IS_DEV_PREVIEW) {
      void loadOrganizationContext();
    }
    return () => {
      active = false;
      ctrl.abort();
    };
  }, []);

  // Computed live KPI numbers (preserve IS_DEV_PREVIEW values only when IS_DEV_PREVIEW is true)
  const kpi = useMemo(() => {
    const useDemo = IS_DEV_PREVIEW;
    const totalVoters = liveVoterStats
      ? Number(liveVoterStats.totalElectors || 0)
      : useDemo
        ? ELECTION_META.totalVoters
        : 0;
    const visitedCount = liveVoterStats
      ? Number(liveVoterStats.visitedCount || 0)
      : useDemo
        ? ELECTION_META.coveredVoters
        : 0;
    const reachPct = liveVoterStats
      ? Number(liveVoterStats.reachPercentage || 0)
      : useDemo
        ? ELECTION_META.liveSurveyProgressPercent
        : 0;
    const totalBooths = liveBoothStats
      ? Number(liveBoothStats.totalBooths || 0)
      : liveBoothList
        ? liveBoothList.length
        : useDemo
          ? ELECTION_META.totalBooths
          : 0;
    const assignedBooths = liveWorkforce
      ? new Set(liveWorkforce
          .filter((worker) => worker.status === "ACTIVE")
          .flatMap((worker) => Array.isArray(worker.assignedBooths) ? worker.assignedBooths.map(String) : [])
        ).size
      : useDemo ? 2038 : 0;
    const unassignedBooths = Math.max(0, totalBooths - assignedBooths);
    const totalKaryakartas = liveWorkforce
      ? liveWorkforce.length
      : useDemo
        ? ELECTION_META.activeKaryakartas
        : 0;
    const activeKaryakartas = liveWorkforce
      ? liveWorkforce.filter((k: any) => k.status === "ACTIVE").length
      : useDemo
        ? 3120
        : 0;
    const inactiveKaryakartas = Math.max(0, totalKaryakartas - activeKaryakartas);
    const totalSlipsDelivered = liveWorkforce
      ? liveWorkforce.reduce((s: number, k: any) => s + Number(k.slipsDispatchedCount || 0), 0)
      : useDemo
        ? 1823000
        : 0;
    const slipsPct =
      totalVoters > 0
        ? Math.min(100, Math.round((totalSlipsDelivered / totalVoters) * 1000) / 10)
        : useDemo
          ? ELECTION_META.voterSlipsGeneratedPercent
          : 0;
    const openIssues = liveTicketStats
      ? Number(liveTicketStats.openCount ?? liveTicketStats.open ?? 0)
      : useDemo
        ? 14
        : 0;
    const inProgressIssues = liveTicketStats
      ? Number(liveTicketStats.inProgressCount ?? liveTicketStats.inProgress ?? 0)
      : useDemo
        ? 18
        : 0;
    const resolvedIssues = liveTicketStats
      ? Number(liveTicketStats.resolvedCount ?? liveTicketStats.resolved ?? 0)
      : useDemo
        ? 10
        : 0;
    const totalIssues = liveTicketStats
      ? Number(liveTicketStats.totalCount ?? liveTicketStats.total ?? openIssues + inProgressIssues + resolvedIssues)
      : useDemo
        ? 42
        : 0;
    const resolvedPct =
      totalIssues > 0 ? Math.round((resolvedIssues / totalIssues) * 100) : useDemo ? 89 : 0;
    const boothCoveragePct =
      totalBooths > 0 ? Math.min(100, Math.round((assignedBooths / totalBooths) * 1000) / 10) : useDemo ? 99.6 : 0;

    return {
      totalVoters,
      visitedCount,
      reachPct,
      totalBooths,
      assignedBooths,
      unassignedBooths,
      totalKaryakartas,
      activeKaryakartas,
      inactiveKaryakartas,
      totalSlipsDelivered,
      slipsPct,
      totalIssues,
      openIssues,
      inProgressIssues,
      resolvedIssues,
      resolvedPct,
      boothCoveragePct,
      strongSupporters: liveVoterStats
        ? Number(liveVoterStats.strongSupportersCount || 0)
        : useDemo
          ? 787000
          : 0,
      leaningSupporters: liveVoterStats
        ? Number(liveVoterStats.leaningSupportersCount || 0)
        : useDemo
          ? 235000
          : 0,
      neutralCount: liveVoterStats
        ? Number(liveVoterStats.neutralCount || 0)
        : useDemo
          ? 269000
          : 0,
      leaningOpp: liveVoterStats
        ? Number(liveVoterStats.leaningOppositionCount || 0)
        : useDemo
          ? 311000
          : 0,
      strongOpp: liveVoterStats
        ? Number(liveVoterStats.strongOppositionCount || 0)
        : useDemo
          ? 80000
          : 0,
    };
  }, [liveVoterStats, liveBoothStats, liveBoothList, liveWorkforce, liveTicketStats]);

  // Sync-Gated Recent Activity Feed (Karyakarta entries shown ONLY after DB sync & merge)
  const [recentAuditFeed, setRecentAuditFeed] = useState<AuditEventRecord[]>(() =>
    IS_DEV_PREVIEW ? SEED_SYNCED_AUDIT_LOGS.filter(isVisibleToCandidateAudit).slice(0, 6) : []
  );

  useEffect(() => {
    if (!IS_DEV_PREVIEW) return;
    const refreshFeed = () => {
      setRecentAuditFeed(loadSyncedCandidateAuditLogs().slice(0, 6));
    };
    refreshFeed();
    window.addEventListener("storage", refreshFeed);
    return () => window.removeEventListener("storage", refreshFeed);
  }, []);

  // Filters state (Member Status, Area / Ward, Polling Booth only)
  const [filterMember, setFilterMember] = useState("all");
  const [filterWard, setFilterWard] = useState("all");
  const [filterBooth, setFilterBooth] = useState("all");

  // Voter Classification interactive filter state
  type LeaningKey = "ALL" | "SUPPORTERS" | "FAVORABLE" | "NEUTRAL" | "SWING" | "OPPOSITION";
  const [selectedLeaning, setSelectedLeaning] = useState<LeaningKey>("ALL");

  // Community Group search & expand state
  const [communitySearch, setCommunitySearch] = useState("");
  const [showAllCommunities, setShowAllCommunities] = useState(false);

  // Booth table filter
  const [boothSearch, setBoothSearch] = useState("");

  // Ranked booths search
  const [rankedSearch, setRankedSearch] = useState("");
  const [rankedPrabhaag, setRankedPrabhaag] = useState("all");

  // Task filter
  const [taskFilter, setTaskFilter] = useState<"ALL" | "OVERDUE" | "IN PROGRESS" | "PENDING" | "COMPLETED">("ALL");

  // Alerts filter
  const [alertFilter, setAlertFilter] = useState<"ALL" | "CRITICAL" | "HIGH" | "WARNING">("ALL");

  // Carousel State
  const [carouselIndex, setCarouselIndex] = useState(0);

  const CAROUSEL_ITEMS = useMemo(
    () => [
      {
        id: "sug-1",
        category: "ATTENTION REQUIRED",
        badgeColor: "bg-amber-500/20 text-amber-300 border-amber-400/30",
        title: "Pending Voter Update Requests",
        description: "New information collected on-ground by field workers is waiting for candidate admin review.",
        target: `Target Indicator: ${IS_DEV_PREVIEW ? "1,240" : pendingCorrections?.toLocaleString("en-IN") ?? "—"} records pending review`,
        classification: "Classification: Awaiting sync approval",
        actionText: "Review Update Requests ->",
        actionHref: "/candidate/voters",
      },
      {
        id: "sug-2",
        category: "HISTORICAL STRATEGY INSIGHT",
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-400/30",
        title: "Previous Campaign Coverage",
        description: "Review historical campaign activities and booth coverage recorded in the selected constituency.",
        target: IS_DEV_PREVIEW ? "Target Indicator: 18 booths covered in records" : "Historical coverage unavailable",
        classification: "Classification: Prior election blueprint",
        actionText: "View Historical Strategy ->",
        actionHref: "/candidate/strategy",
      },
      {
        id: "sug-3",
        category: "VOTER DATA INSIGHT",
        badgeColor: "bg-purple-500/20 text-purple-300 border-purple-400/30",
        title: "Voters Without Mobile Numbers",
        description: "Identify voter records where mobile contact information is missing across priority booths.",
        target: IS_DEV_PREVIEW ? "Target Indicator: 2,450 matching records" : "Matching record count unavailable",
        classification: "Classification: Incomplete contact roll",
        actionText: "View Filtered Voters ->",
        actionHref: "/candidate/voters",
      },
    ],
    [pendingCorrections]
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [CAROUSEL_ITEMS.length]);

  const handleApplyFilters = () => {
    setShowFilterDrawer(false);
    showToast("info", "Filters Applied", "War room metrics refreshed with selected filter taxonomy.");
  };

  const handleResetFilters = () => {
    setFilterMember("all");
    setFilterWard("all");
    setFilterBooth("all");
    setShowFilterDrawer(false);
    showToast("info", "Filters Reset", "Showing complete constituency dataset.");
  };

  // Voter Classification dynamic demographic breakdown
  const LEANING_PROFILES: Record<
    "ALL" | "SUPPORTERS" | "FAVORABLE" | "NEUTRAL" | "SWING" | "OPPOSITION",
    {
      label: string;
      totalLabel: string;
      age: { youth: string; youthPct: number; working: string; workingPct: number; family: string; familyPct: number; senior: string; seniorPct: number };
      genderRatio: string;
      maleCount: string;
      maleSub: string;
      femaleCount: string;
      femaleSub: string;
      signalTitle: string;
      signalText: string;
      clusters: { name: string; color: string; pct: string }[];
    }
  > = {
    ALL: {
      label: "All Surveyed Voters",
      totalLabel: "Total: 21.54 L",
      age: { youth: "3.98 L (18.5%)", youthPct: 18.5, working: "8.23 L (38.2%)", workingPct: 38.2, family: "5.84 L (27.1%)", familyPct: 27.1, senior: "3.49 L (16.2%)", seniorPct: 16.2 },
      genderRatio: "944 F/1000 M",
      maleCount: "11.07 L",
      maleSub: "51.4% (67% Projected Turnout)",
      femaleCount: "10.45 L",
      femaleSub: "48.5% (71% Projected Turnout)",
      signalTitle: "Women Mobilization Signal:",
      signalText: "Ladki Bahin scheme recipients in Wards 12 & 13 show 74% strong turnout intent.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "22.4%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "14.5%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "10.4%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "9.2%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "6.6%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "36.9%" },
      ],
    },
    SUPPORTERS: {
      label: "Supporters",
      totalLabel: "Total: 7.87 L",
      age: { youth: "1.42 L (18.0%)", youthPct: 18.0, working: "3.07 L (39.0%)", workingPct: 39.0, family: "2.16 L (27.4%)", familyPct: 27.4, senior: "1.22 L (15.6%)", seniorPct: 15.6 },
      genderRatio: "982 F/1000 M",
      maleCount: "3.97 L",
      maleSub: "50.4% (81% Projected Turnout)",
      femaleCount: "3.90 L",
      femaleSub: "49.6% (84% Projected Turnout)",
      signalTitle: "Core Supporter Signal:",
      signalText: "High booth-level commitment in Kothrud & Kasba Peth; 84% female supporter turnout intent.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "26.8%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "15.2%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "13.1%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "8.4%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "3.5%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "33.0%" },
      ],
    },
    FAVORABLE: {
      label: "Leaning Favorable",
      totalLabel: "Total: 2.35 L",
      age: { youth: "0.52 L (22.1%)", youthPct: 22.1, working: "0.95 L (40.4%)", workingPct: 40.4, family: "0.58 L (24.7%)", familyPct: 24.7, senior: "0.30 L (12.8%)", seniorPct: 12.8 },
      genderRatio: "958 F/1000 M",
      maleCount: "1.20 L",
      maleSub: "51.1% (72% Projected Turnout)",
      femaleCount: "1.15 L",
      femaleSub: "48.9% (75% Projected Turnout)",
      signalTitle: "Favorable Conversion Signal:",
      signalText: "Youth & working professionals respond positively to metro & civic infrastructure outreach.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "21.5%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "16.8%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "11.2%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "9.8%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "5.2%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "35.5%" },
      ],
    },
    NEUTRAL: {
      label: "Neutral",
      totalLabel: "Total: 2.69 L",
      age: { youth: "0.59 L (21.9%)", youthPct: 21.9, working: "1.08 L (40.1%)", workingPct: 40.1, family: "0.66 L (24.5%)", familyPct: 24.5, senior: "0.36 L (13.5%)", seniorPct: 13.5 },
      genderRatio: "921 F/1000 M",
      maleCount: "1.40 L",
      maleSub: "52.0% (58% Projected Turnout)",
      femaleCount: "1.29 L",
      femaleSub: "48.0% (61% Projected Turnout)",
      signalTitle: "Neutral Engagement Signal:",
      signalText: "Targeted issue-resolution follow-ups can convert 38% of neutral households before polling.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "19.0%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "14.1%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "9.5%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "10.6%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "7.8%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "39.0%" },
      ],
    },
    SWING: {
      label: "Undecided / Swing",
      totalLabel: "Total: 3.11 L",
      age: { youth: "0.78 L (25.1%)", youthPct: 25.1, working: "1.24 L (39.9%)", workingPct: 39.9, family: "0.71 L (22.8%)", familyPct: 22.8, senior: "0.38 L (12.2%)", seniorPct: 12.2 },
      genderRatio: "910 F/1000 M",
      maleCount: "1.63 L",
      maleSub: "52.4% (62% Projected Turnout)",
      femaleCount: "1.48 L",
      femaleSub: "47.6% (65% Projected Turnout)",
      signalTitle: "Swing Priority Signal:",
      signalText: "First-time voters (18–25) in Erandwane & Deccan are decisive; prioritize door-to-door slips.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "18.2%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "13.9%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "8.1%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "11.4%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "9.4%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "39.0%" },
      ],
    },
    OPPOSITION: {
      label: "Opposition",
      totalLabel: "Total: 0.80 L",
      age: { youth: "0.14 L (17.5%)", youthPct: 17.5, working: "0.30 L (37.5%)", workingPct: 37.5, family: "0.22 L (27.5%)", familyPct: 27.5, senior: "0.14 L (17.5%)", seniorPct: 17.5 },
      genderRatio: "860 F/1000 M",
      maleCount: "0.43 L",
      maleSub: "53.8% (70% Projected Turnout)",
      femaleCount: "0.37 L",
      femaleSub: "46.2% (66% Projected Turnout)",
      signalTitle: "Opposition Cluster Signal:",
      signalText: "Concentrated in 4 high-density pockets; focus on civic grievance outreach & booth monitoring.",
      clusters: [
        { name: "Maratha Community", color: "bg-blue-600", pct: "14.0%" },
        { name: "OBC Clusters (Mali, Vanjari, Dhangar)", color: "bg-cyan-600", pct: "10.5%" },
        { name: "Brahmin Demographic", color: "bg-indigo-600", pct: "4.2%" },
        { name: "SC (Neo-Buddhist & Matang)", color: "bg-purple-600", pct: "12.8%" },
        { name: "Muslim Community", color: "bg-pink-600", pct: "21.5%" },
        { name: "Other Mixed Classifications", color: "bg-amber-500", pct: "37.0%" },
      ],
    },
  };

  const showConstituencyDemographics = selectedLeaning === "ALL" && Boolean(liveVoterStats);
  const demographicCount = (value: number | undefined) =>
    showConstituencyDemographics && typeof value === "number" ? value.toLocaleString("en-IN") : "—";
  const activeDemographicProfile = IS_DEV_PREVIEW ? LEANING_PROFILES[selectedLeaning] : {
    label: LEANING_PROFILES[selectedLeaning].label,
    totalLabel: `Total: ${demographicCount(liveVoterStats?.totalElectors)}`,
    age: { youth: "—", youthPct: 0, working: "—", workingPct: 0, family: "—", familyPct: 0, senior: "—", seniorPct: 0 },
    genderRatio: showConstituencyDemographics && liveVoterStats.maleCount > 0
      ? `${Math.round(liveVoterStats.femaleCount / liveVoterStats.maleCount * 1000)} F/1000 M`
      : "—",
    maleCount: demographicCount(liveVoterStats?.maleCount),
    maleSub: "—",
    femaleCount: demographicCount(liveVoterStats?.femaleCount),
    femaleSub: "—",
    signalTitle: "Field insights",
    signalText: "No verified demographic insights available.",
    clusters: [],
  };

  // Community Distribution categories (12 categories total; top 8 shown initially)
  const COMMUNITY_DISTRIBUTION_LIST = useMemo(
    () => IS_DEV_PREVIEW ? [
      { id: "shg", name: "SHG Members (Bachat Gat)", count: 3, pct: 25, barColor: "bg-teal-500" },
      { id: "coop", name: "Cooperative Societies", count: 2, pct: 17, barColor: "bg-indigo-500" },
      { id: "local", name: "Local Stakeholders", count: 2, pct: 17, barColor: "bg-purple-500" },
      { id: "agri", name: "Farmers & Agriculture", count: 1, pct: 8, barColor: "bg-emerald-500" },
      { id: "sugar", name: "Sugar Factory Workers", count: 1, pct: 8, barColor: "bg-amber-500" },
      { id: "anganwadi", name: "Anganwadi / Balwadi", count: 1, pct: 8, barColor: "bg-pink-500" },
      { id: "village", name: "Village Community", count: 1, pct: 8, barColor: "bg-blue-500" },
      { id: "other", name: "Other Community Groups", count: 1, pct: 8, barColor: "bg-cyan-500" },
      { id: "trade", name: "Vyapar Mandal & Merchants", count: 0, pct: 0, barColor: "bg-violet-500" },
      { id: "rwa", name: "Housing Society / RWA Guilds", count: 0, pct: 0, barColor: "bg-sky-500" },
      { id: "youth", name: "Youth & Sports Mandals", count: 0, pct: 0, barColor: "bg-rose-500" },
      { id: "senior", name: "Senior Citizen Forums", count: 0, pct: 0, barColor: "bg-orange-500" },
    ] : [],
    []
  );

  const filteredCommunityBars = useMemo(() => {
    const q = communitySearch.trim().toLowerCase();
    const matched = q
      ? COMMUNITY_DISTRIBUTION_LIST.filter((c) => c.name.toLowerCase().includes(q))
      : COMMUNITY_DISTRIBUTION_LIST;
    return q || showAllCommunities ? matched : matched.slice(0, 8);
  }, [communitySearch, showAllCommunities, COMMUNITY_DISTRIBUTION_LIST]);

  // Filtered booth matrix (live booths when connected, BOOTH_RECORDS only in preview)
  const activeBoothSource = liveBoothList ?? (IS_DEV_PREVIEW ? BOOTH_RECORDS : []);

  const filteredBooths = useMemo(() => {
    return activeBoothSource.filter((b) => {
      const matchSearch =
        boothSearch.trim() === "" ||
        b.name.toLowerCase().includes(boothSearch.toLowerCase()) ||
        b.locality.toLowerCase().includes(boothSearch.toLowerCase()) ||
        b.boothNumber.toString().includes(boothSearch);
      return matchSearch;
    });
  }, [activeBoothSource, boothSearch]);

  // Filtered ranked booths
  const rankedBooths = useMemo(() => {
    return [...activeBoothSource]
      .sort((a, b) => b.totalVoters - a.totalVoters)
      .filter((b) => {
        const matchSearch =
          b.name.toLowerCase().includes(rankedSearch.toLowerCase()) ||
          b.locality.toLowerCase().includes(rankedSearch.toLowerCase()) ||
          b.boothNumber.toString().includes(rankedSearch);
        const matchPrabhaag = rankedPrabhaag === "all" || b.prabhaag.toLowerCase().includes(rankedPrabhaag.toLowerCase());
        return matchSearch && matchPrabhaag;
      });
  }, [activeBoothSource, rankedSearch, rankedPrabhaag]);

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    if (!IS_DEV_PREVIEW) return [];
    if (taskFilter === "ALL") return WAR_ROOM_TASKS;
    return WAR_ROOM_TASKS.filter((t) => t.status === taskFilter);
  }, [taskFilter]);

  // Filtered alerts
  const filteredAlerts = useMemo(() => {
    if (!IS_DEV_PREVIEW) return [];
    if (alertFilter === "ALL") return CRITICAL_ALERTS;
    return CRITICAL_ALERTS.filter((a) => a.severity === alertFilter);
  }, [alertFilter]);

  return (
    <div className="space-y-6 pb-16 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* SECTION 0: CENTRAL WAR ROOM COMMAND HEADER CARD                           */}
      {/* ========================================================================= */}
      <section className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200/90 dark:border-[#29364A] shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
              <span className="text-[11px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                Central War Room Command
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800/60">
                Verified Official Roll
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="text-[11px] text-slate-400 dark:text-[#64748B] font-mono">Updated: Just now</span>
            </div>

            <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-[#F8FAFC] mt-1 tracking-tight">
              {orgDisplayName}
            </h1>

            <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-[#94A3B8] flex-wrap">
              <span className="text-blue-700 dark:text-blue-400 font-semibold">
                User: {user?.name || "—"} ({user?.role ? user.role.toUpperCase() : "CANDIDATE_ADMIN"})
              </span>
              {subscriptionPlanType.startsWith("OFFICE") && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60">
                  Office Subscription
                </span>
              )}
            </div>
          </div>

          {/* Right Controls: Constituency, Assembly Segment, Filters, + Add Voter */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <select className="pl-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-[#1B2638] dark:hover:bg-[#1B2638]/80 border border-slate-200 dark:border-[#29364A] rounded-xl text-xs font-bold text-slate-800 dark:text-[#F8FAFC] appearance-none shadow-xs cursor-pointer">
                <option value="pc-34">{orgConstituencyName}</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative">
              <select className="pl-3 pr-8 py-2 bg-blue-50/80 hover:bg-blue-100/80 dark:bg-blue-950/40 dark:hover:bg-blue-950/60 border border-blue-200 dark:border-blue-900/50 rounded-xl text-xs font-bold text-blue-800 dark:text-blue-200 appearance-none shadow-xs cursor-pointer">
                <option value="all">All Vidhan Sabha Segments</option>
                <option value="214">214 - Kothrud Assembly Segment</option>
                <option value="215">215 - Kasba Peth Assembly Segment</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Filter Toggle */}
            <button
              type="button"
              onClick={() => setShowFilterDrawer(!showFilterDrawer)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shadow-xs cursor-pointer ${
                showFilterDrawer
                  ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700"
                  : "bg-white dark:bg-[#243247] text-slate-700 dark:text-white border-slate-200 dark:border-[#3E4F68] hover:bg-slate-50 dark:hover:bg-[#2E3E58]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>

            {/* Add Voter CTA */}
            <Link
              href="/candidate/voters"
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/30 cursor-pointer transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add Voter</span>
            </Link>
          </div>
        </div>

        {/* EXPANDABLE FILTER DRAWER (Member Status, Area / Ward, Polling Booth + Actions) */}
        {showFilterDrawer && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-[#29364A] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-fade-in">
            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Member Status</label>
              <select
                value={filterMember}
                onChange={(e) => setFilterMember(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#1B2638] text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Member Types</option>
                <option value="active">Active Cadre (28,450)</option>
                <option value="new">Newly Registered (+1,630)</option>
                <option value="standby">Standby / Inactive (4,120)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Area / Ward</label>
              <select
                value={filterWard}
                onChange={(e) => setFilterWard(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#1B2638] text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Wards</option>
                <option value="ward-12">Prabhaag 12 - Kothrud West</option>
                <option value="ward-13">Prabhaag 13 - Erandwane</option>
                <option value="ward-14">Prabhaag 14 - Shivajinagar</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Polling Booth</label>
              <select
                value={filterBooth}
                onChange={(e) => setFilterBooth(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#1B2638] text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                <option value="all">All Polling Stations (8)</option>
                <option value="101">Booth #101 - Navbharat High School</option>
                <option value="102">Booth #102 - Saraswati Vidyalaya</option>
                <option value="103">Booth #103 - Saint Mary Convent</option>
                <option value="104">Booth #104 - ZP Primary School</option>
                <option value="105">Booth #105 - Municipal Community Hall</option>
                <option value="106">Booth #106 - Modern Education Trust</option>
                <option value="107">Booth #107 - Abhinav Kala Kendra</option>
                <option value="108">Booth #108 - Pune Gymkhana Pavilion</option>
              </select>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={handleApplyFilters}
                className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
              >
                Apply Filters
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="py-1.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-[#243247] dark:hover:bg-[#2E3E58] text-slate-600 dark:text-white dark:border dark:border-[#3E4F68] rounded-lg text-xs font-semibold cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* SECTION 1: 3 HIGH-PRIORITY FOCUS BOOTHS ALERT BANNER (SCREENSHOT 1)       */}
      {/* ========================================================================= */}
      <section className="bg-amber-50 border border-amber-200 dark:bg-[#2A1D0B] dark:border-[#B45309]/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-amber-900 dark:text-[#FDE68A]">
              3 High-Priority Swing Booths Require Slip Distribution Surge
            </h4>
            <p className="text-xs text-amber-700 dark:text-amber-200/90 mt-0.5">
              Booth #103 (Paud Phata) &amp; Booth #108 (Deccan) are currently under 50% voter slip distribution threshold.
            </p>
          </div>
        </div>

        <Link
          href="/candidate/field-map"
          className="px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-white rounded-xl text-xs font-bold shadow-sm shadow-amber-500/20 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>Dispatch on Live Map</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 2: 8 TOP KPI METRIC CARDS (SCREENSHOT 1)                          */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {/* Card 1: TOTAL VOTERS */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-blue-200/70 dark:border-[#29364A] shadow-xs hover:border-blue-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">TOTAL VOTERS</span>
            <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
              <Vote className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{fmtDashCount(kpi.totalVoters)}</span>
          </div>
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3 h-3" />
            <span>ECI Verified</span>
          </div>
        </div>

        {/* Card 2: TOTAL MEMBERS */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-indigo-200/70 dark:border-[#29364A] shadow-xs hover:border-indigo-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 to-purple-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">TOTAL MEMBERS</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 flex items-center justify-center">
              <Award className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{fmtDashCount(kpi.totalKaryakartas)}</span>
          </div>
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-indigo-600 dark:text-indigo-400">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
            <span>{kpi.activeKaryakartas.toLocaleString("en-IN")} Active Mem</span>
          </div>
        </div>

        {/* Card 3: TOTAL BOOTHS */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-purple-200/70 dark:border-[#29364A] shadow-xs hover:border-purple-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-pink-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">TOTAL BOOTHS</span>
            <div className="w-6 h-6 rounded-lg bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400 flex items-center justify-center">
              <MapPin className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.totalBooths.toLocaleString("en-IN")}</span>
          </div>
          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-[#94A3B8]">{kpi.assignedBooths.toLocaleString("en-IN")} Active Stations</div>
        </div>

        {/* Card 4: BLO OFFICERS */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-cyan-200/70 dark:border-[#29364A] shadow-xs hover:border-cyan-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-500 to-teal-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">BLO OFFICERS</span>
            <div className="w-6 h-6 rounded-lg bg-cyan-50 text-cyan-600 dark:bg-cyan-950/60 dark:text-cyan-400 flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.totalBooths.toLocaleString("en-IN")}</span>
          </div>
          <div className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">{kpi.boothCoveragePct}% Verified Assign</div>
        </div>

        {/* Card 5: KARYAKARTAS */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-emerald-200/70 dark:border-[#29364A] shadow-xs hover:border-emerald-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 to-emerald-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">KARYAKARTAS</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.totalKaryakartas.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            <span>{kpi.activeKaryakartas.toLocaleString("en-IN")} On Field</span>
          </div>
        </div>

        {/* Card 6: COVERAGE */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-amber-200/70 dark:border-[#29364A] shadow-xs hover:border-amber-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">COVERAGE</span>
            <div className="w-6 h-6 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.reachPct}%</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
            <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${kpi.reachPct}%` }} />
          </div>
        </div>

        {/* Card 7: SLIPS DELIV. */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-violet-200/70 dark:border-[#29364A] shadow-xs hover:border-violet-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 to-purple-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">SLIPS DELIV.</span>
            <div className="w-6 h-6 rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400 flex items-center justify-center">
              <Printer className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.slipsPct}%</span>
          </div>
          <div className="text-[10.5px] font-semibold text-violet-700 dark:text-violet-400">{fmtDashCount(kpi.totalSlipsDelivered)} Handed</div>
        </div>

        {/* Card 8: OPEN ISSUES */}
        <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-rose-200/70 dark:border-[#29364A] shadow-xs hover:border-rose-400 transition-all relative overflow-hidden flex flex-col justify-between min-h-[110px]">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-red-600" />
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">OPEN ISSUES</span>
            <div className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 flex items-center justify-center">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="my-1">
            <span className="text-lg lg:text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight">{kpi.totalIssues.toLocaleString("en-IN")}</span>
          </div>
          <div className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400">{kpi.resolvedPct}% Resolved</div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 3: LIVE FIELD OPS MAP PREVIEW + ATTENTION CAROUSEL (SCREENSHOT 2)  */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Live Field Operations Preview */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Live Field Operations Preview</h3>
              </div>
              <p className="text-xs text-slate-500">
                Visualizing active Karyakarta survey tracks across Kothrud, Erandwane, and Shivajinagar.
              </p>
            </div>

            <Link
              href="/candidate/field-map"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 self-start sm:self-auto cursor-pointer"
            >
              <span>Expand Interactive Full Map</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* SVG Preview Canvas */}
          <div className="relative w-full h-64 rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden flex items-center justify-center">
            {/* Grid background dots */}
            <svg className="absolute inset-0 w-full h-full text-slate-200/80" width="100%" height="100%">
              <defs>
                <pattern id="grid-dots" width="20" height="20" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="currentColor" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#grid-dots)" />
            </svg>

            {/* Geometric Polygons & Trajectories */}
            <svg viewBox="0 0 600 240" className="w-full h-full relative z-10">
              {/* Sine Wave Curve */}
              <path
                d="M 20 180 C 140 30, 240 240, 360 120 S 480 40, 580 160"
                fill="none"
                stroke="#3B82F6"
                strokeWidth="2.5"
                strokeDasharray="6 4"
                className="opacity-70"
              />

              {/* Polygon 1: Blue (Booth 101) */}
              <polygon
                points="120,70 200,90 170,180 90,150"
                fill="#3B82F6"
                fillOpacity="0.08"
                stroke="#2563EB"
                strokeWidth="2"
              />
              <g transform="translate(135, 125)">
                <rect x="-6" y="-12" width="100" height="22" rx="6" fill="white" stroke="#E2E8F0" />
                <circle cx="2" cy="-1" r="3" fill="#2563EB" />
                <text x="10" y="2" fontSize="9" fontWeight="bold" fill="#1E293B">Pooja J. (Booth 101)</text>
              </g>

              {/* Polygon 2: Green (Booth 102) */}
              <polygon
                points="230,80 320,70 340,160 250,170"
                fill="#10B981"
                fillOpacity="0.08"
                stroke="#059669"
                strokeWidth="2"
              />
              <g transform="translate(265, 125)">
                <rect x="-6" y="-12" width="105" height="22" rx="6" fill="white" stroke="#E2E8F0" />
                <circle cx="2" cy="-1" r="3" fill="#059669" />
                <text x="10" y="2" fontSize="9" fontWeight="bold" fill="#1E293B">Ganesh P. (Booth 102)</text>
              </g>

              {/* Polygon 3: Amber (Booth 104) */}
              <polygon
                points="360,90 470,95 440,190 350,180"
                fill="#F59E0B"
                fillOpacity="0.08"
                stroke="#D97706"
                strokeWidth="2"
              />
              <g transform="translate(385, 145)">
                <rect x="-6" y="-12" width="100" height="22" rx="6" fill="white" stroke="#E2E8F0" />
                <circle cx="2" cy="-1" r="3" fill="#D97706" />
                <text x="10" y="2" fontSize="9" fontWeight="bold" fill="#1E293B">Vikas M. (Booth 104)</text>
              </g>
            </svg>

            {/* Bottom Legend */}
            <div className="absolute bottom-3 left-4 flex items-center gap-4 text-xs font-semibold bg-white/95 px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-xs z-20">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                <span>Active Karyakarta</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                <span>Field Squad</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Swing Zone</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Attention Required Carousel (Dark Card) */}
        {(() => {
          const currentCarousel = CAROUSEL_ITEMS[carouselIndex] || CAROUSEL_ITEMS[0]!;
          return (
            <div className="bg-[#0B1527] text-white p-5 rounded-2xl border border-slate-800 shadow-md flex flex-col justify-between relative overflow-hidden">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    <Sparkles className="w-3 h-3" />
                    <span>{currentCarousel.category}</span>
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCarouselIndex((prev) => (prev - 1 + CAROUSEL_ITEMS.length) % CAROUSEL_ITEMS.length)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarouselIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="text-[10px] font-semibold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full ml-1">
                      Auto
                    </span>
                  </div>
                </div>

                <h3 className="font-bold text-base text-white tracking-tight">
                  {currentCarousel.title}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {currentCarousel.description}
                </p>

                <div className="mt-4 p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 text-xs space-y-1">
                  <p className="font-semibold text-slate-200">{currentCarousel.target}</p>
                  <p className="text-slate-400 text-[11px]">{currentCarousel.classification}</p>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                <Link
                  href={currentCarousel.actionHref}
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-1.5 shadow-sm transition-all"
                >
                  <span>{currentCarousel.actionText}</span>
                </Link>

                {/* Pagination Dots */}
                <div className="flex items-center justify-center gap-1.5">
                  {CAROUSEL_ITEMS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCarouselIndex(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        carouselIndex === idx ? "w-6 bg-amber-400" : "w-1.5 bg-slate-700"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* ========================================================================= */}
      {/* SECTION 4: ORGANISATION SCORE + GENDER + MEMBER SUMMARY                   */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Organisation Score */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Organisation Score</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
                ECI Roll Match: High
              </span>
            </div>

            {/* Horizontal Split: Circular Ring + Metrics Stack */}
            <div className="flex items-center gap-5 my-2">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    className="stroke-slate-100 dark:stroke-slate-800"
                    strokeWidth="3.6"
                  />
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="3.6"
                    strokeDasharray="82, 100"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-xl font-black text-slate-900 dark:text-white block leading-none tracking-tight">82%</span>
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mt-0.5">HEALTH</span>
                </div>
              </div>

              <div className="flex-1 space-y-2.5 min-w-0">
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Booth Coverage</span>
                    <span className="font-bold text-slate-900 dark:text-white">{kpi.boothCoveragePct}%</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${kpi.boothCoveragePct}%` }} />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">{kpi.assignedBooths.toLocaleString("en-IN")} / {kpi.totalBooths.toLocaleString("en-IN")} booths active</p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">Booths w/o Data:</span>
                  </span>
                  <Link
                    href="/candidate/blo"
                    className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-md font-bold text-[11px] transition-colors whitespace-nowrap shrink-0"
                  >
                    {kpi.unassignedBooths} Booths
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-[#29364A]">
            <Link
              href="/candidate/voters"
              className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 dark:bg-[#1D61E0] dark:hover:bg-[#2563EB] text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add / Import Voters</span>
            </Link>
          </div>
        </div>

        {/* Card 2: Gender Distribution */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Gender Distribution</h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">21,54,320 total</span>
            </div>

            {/* Horizontal Split: Dual-Segment Donut + Stacked Tinted Pills */}
            <div className="flex items-center gap-5 my-2">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="4"
                    strokeDasharray="48.5, 51.5"
                    strokeDashoffset="0"
                  />
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="4"
                    strokeDasharray="51.4, 48.6"
                    strokeDashoffset="-48.5"
                  />
                </svg>
                <div className="absolute text-center">
                  <span className="text-xs font-black text-slate-900 dark:text-white block leading-tight">100%</span>
                  <span className="text-[8px] font-bold text-slate-400 uppercase block">CLASSIFIED</span>
                </div>
              </div>

              <div className="flex-1 space-y-2 min-w-0">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-800/50">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
                    <span>Male</span>
                  </span>
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-900 dark:text-white font-mono block leading-tight">11,07,320</span>
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 block">51.4%</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-xl bg-purple-50/80 dark:bg-purple-950/40 border border-purple-200/60 dark:border-purple-800/50">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0" />
                    <span>Female</span>
                  </span>
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-900 dark:text-white font-mono block leading-tight">10,45,280</span>
                    <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 block">48.5%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Third Gender / Others:</span>
            <span className="font-bold text-slate-700 dark:text-slate-200 font-mono">1,720 (0.1%)</span>
          </div>
        </div>

        {/* Card 3: Member Summary */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Member Summary</h3>
              </div>
              <Link href="/candidate/members" className="text-[11px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
                View Roster &rarr;
              </Link>
            </div>

            <div className="space-y-2.5 my-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Members</span>
                  <span className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5 block">34,200</span>
                  <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 block">Across all booths</span>
                </div>
                <div className="p-2.5 bg-blue-50/80 dark:bg-blue-950/40 rounded-xl border border-blue-200/70 dark:border-blue-800/50">
                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block">Active Members</span>
                  <span className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5 block">28,450</span>
                  <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 block">83.2% active</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2 bg-amber-50/70 dark:bg-amber-950/40 rounded-xl border border-amber-200/70 dark:border-amber-800/50">
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider block">Standby / Inactive</span>
                  <span className="text-sm font-bold text-amber-900 dark:text-amber-200 font-mono mt-0.5 block">4,120</span>
                  <span className="text-[10px] text-amber-700 dark:text-amber-300 block">Needs activation</span>
                </div>
                <div className="p-2 bg-purple-50/70 dark:bg-purple-950/40 rounded-xl border border-purple-200/70 dark:border-purple-800/50">
                  <span className="text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">Newly Enrolled</span>
                  <span className="text-sm font-bold text-purple-900 dark:text-purple-200 font-mono mt-0.5 block">+1,630</span>
                  <span className="text-[10px] text-purple-700 dark:text-purple-300 block">Past 14 days</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Cadre Readiness Rate:</span>
            <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">83.2% Verified</span>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 5: CASTE CATEGORIES & CASTE DISTRIBUTION (SCREENSHOT 3)           */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left Card: Caste Categories */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Caste Categories</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Broad social classifications across 21.54 L electorate</p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              6 Categories
            </span>
          </div>

          <div className="space-y-3 pt-2 text-xs">
            {/* General */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
                  <span>General / Open Category</span>
                </span>
                <span className="font-mono text-slate-900">712,000 &bull; <strong>33.1%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-blue-600 h-2 rounded-full" style={{ width: "33.1%" }} />
              </div>
            </div>

            {/* OBC */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500" />
                  <span>OBC (Other Backward Classes)</span>
                </span>
                <span className="font-mono text-slate-900">624,000 &bull; <strong>29%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-cyan-500 h-2 rounded-full" style={{ width: "29%" }} />
              </div>
            </div>

            {/* SC */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-purple-600" />
                  <span>SC (Scheduled Castes)</span>
                </span>
                <span className="font-mono text-slate-900">298,000 &bull; <strong>13.8%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-purple-600 h-2 rounded-full" style={{ width: "13.8%" }} />
              </div>
            </div>

            {/* Religious Minorities */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
                  <span>Religious Minorities</span>
                </span>
                <span className="font-mono text-slate-900">184,000 &bull; <strong>8.5%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-indigo-600 h-2 rounded-full" style={{ width: "8.5%" }} />
              </div>
            </div>

            {/* ST / NT */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                  <span>ST / NT (Nomadic Tribes)</span>
                </span>
                <span className="font-mono text-slate-900">142,000 &bull; <strong>6.6%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-amber-500 h-2 rounded-full" style={{ width: "6.6%" }} />
              </div>
            </div>

            {/* Other */}
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-slate-800 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-400" />
                  <span>Other / Unclassified</span>
                </span>
                <span className="font-mono text-slate-900">194,200 &bull; <strong>9%</strong></span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-slate-400 h-2 rounded-full" style={{ width: "9%" }} />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Primary Demographic: <strong>General + OBC (62.1%)</strong></span>
            <Link href="/candidate/voters" className="font-bold text-blue-600 hover:text-blue-700">
              Filter Roll by Caste &rarr;
            </Link>
          </div>
        </div>

        {/* Right Card: Caste Distribution */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 text-sm">Caste Distribution</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Specific community clusters &amp; demographic density</p>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
              Community Breakdown
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-2 text-xs">
            {/* Col 1 */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <span>Maratha</span>
                  </span>
                  <span className="font-bold text-slate-900">22.4%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: "22.4%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">General / Open Category • 482,100</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-indigo-600" />
                    <span>Brahmin</span>
                  </span>
                  <span className="font-bold text-slate-900">10.4%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-indigo-600 h-1.5 rounded-full" style={{ width: "10.4%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">General / Open Category • 224,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-cyan-600" />
                    <span>Vanjari (OBC/NT)</span>
                  </span>
                  <span className="font-bold text-slate-900">5.3%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-cyan-600 h-1.5 rounded-full" style={{ width: "5.3%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">OBC • 114,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-purple-600" />
                    <span>Matang (SC)</span>
                  </span>
                  <span className="font-bold text-slate-900">4.6%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-purple-600 h-1.5 rounded-full" style={{ width: "4.6%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">SC • 100,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                    <span>Jain / Marwari</span>
                  </span>
                  <span className="font-bold text-slate-900">3.2%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-blue-400 h-1.5 rounded-full" style={{ width: "3.2%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">General / Open Category</span>
              </div>
            </div>

            {/* Col 2 */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    <span>Mali (OBC)</span>
                  </span>
                  <span className="font-bold text-slate-900">9.2%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: "9.2%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">OBC • 198,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-indigo-500" />
                    <span>Neo-Buddhist (SC)</span>
                  </span>
                  <span className="font-bold text-slate-900">9.2%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-indigo-500 h-1.5 rounded-full" style={{ width: "9.2%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">SC • 198,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-purple-500" />
                    <span>Muslim</span>
                  </span>
                  <span className="font-bold text-slate-900">6.6%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: "6.6%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">Religious Minorities • 142,000</span>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span className="flex items-center gap-1 text-slate-800">
                    <span className="w-2 h-2 rounded-full bg-teal-500" />
                    <span>Dhangar (OBC/NT)</span>
                  </span>
                  <span className="font-bold text-slate-900">4.1%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-teal-500 h-1.5 rounded-full" style={{ width: "4.1%" }} />
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">OBC • 88,000</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-400">Aggregated from verified booth surveys and electoral records</span>
            <span className="font-bold text-slate-700">10 Key Segments</span>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 6: BOOTH INTELLIGENCE & READINESS MATRIX (SCREENSHOT 4)           */}
      {/* ========================================================================= */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-slate-900 text-sm">Booth Intelligence &amp; Readiness Matrix</h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status, BLO verification, karyakarta staffing, and slip delivery per polling station.
            </p>
          </div>

          {/* Table Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search booth name, locality, #..."
                value={boothSearch}
                onChange={(e) => setBoothSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-48 sm:w-64 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <Link
              href="/candidate/live-polling"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs border border-blue-200 transition-colors shadow-2xs"
            >
              <span>View More Turnout</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Matrix Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-3">BOOTH #</th>
                <th className="py-3 px-3">POLLING STATION NAME &amp; LOCALITY</th>
                <th className="py-3 px-3">VOTERS</th>
                <th className="py-3 px-3">BLO INCHARGE</th>
                <th className="py-3 px-3">KARYAKARTAS</th>
                <th className="py-3 px-3">SLIP DELIVERY</th>
                <th className="py-3 px-3">PROJECTED TURNOUT</th>
                <th className="py-3 px-3 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBooths.map((booth) => (
                <tr key={booth.boothNumber} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-3 font-mono font-bold text-blue-600">#{booth.boothNumber}</td>
                  <td className="py-3 px-3">
                    <p className="font-bold text-slate-900">{booth.name}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{booth.locality}</p>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{booth.totalVoters.toLocaleString()}</td>
                  <td className="py-3 px-3">
                    <p className="font-semibold text-slate-800">{booth.bloName}</p>
                    <p className="text-[11px] text-slate-400">{booth.bloPhone}</p>
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-700">{booth.karyakartas} Assigned</td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full ${
                            booth.slipsPercent >= 80 ? "bg-blue-600" : booth.slipsPercent >= 50 ? "bg-amber-500" : "bg-rose-500"
                          }`}
                          style={{ width: `${booth.slipsPercent}%` }}
                        />
                      </div>
                      <span className="font-bold text-slate-800 text-[11px]">{booth.slipsPercent}%</span>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-bold text-slate-900">{booth.projectedTurnout}%</span>
                    <span className="text-[10px] text-slate-400 block">Last: {booth.lastTurnout}%</span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Link
                      href={`/candidate/voters?booth=${booth.boothNumber}`}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] shadow-2xs"
                    >
                      Inspect Roll
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* View More Voter Turnout Callout (Client Specification Requirement) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 px-1 text-xs text-slate-500 border-t border-slate-100">
          <span>Showing 8 polling stations in Kasba Peth constituency</span>
          <Link
            href="/candidate/live-polling"
            className="inline-flex items-center gap-1.5 font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
          >
            <span>View More — Open Detailed Voter Turnout Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 7: TOP BOOTHS BY TOTAL VOTER COUNT (SCREENSHOT 5)                 */}
      {/* ========================================================================= */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-slate-900 text-sm">Top Booths by Total Voter Count</h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranked descending order of registered voters to focus high-density mobilizations and voter slip delivery.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search ranked booths..."
                value={rankedSearch}
                onChange={(e) => setRankedSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-xs text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] w-40 sm:w-48 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <select
              value={rankedPrabhaag}
              onChange={(e) => setRankedPrabhaag(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#1E293B] text-xs font-semibold text-slate-700 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="all">All Prabhaags</option>
              <option value="12">Prabhaag 12</option>
              <option value="13">Prabhaag 13</option>
              <option value="14">Prabhaag 14</option>
            </select>

            <span className="text-xs font-semibold text-slate-400 dark:text-white bg-slate-100 dark:bg-[#1E293B] border border-transparent dark:border-[#29364A] px-2.5 py-1.5 rounded-xl hidden sm:inline-block">
              Showing {rankedBooths.length} Ranked Booths
            </span>
          </div>
        </div>

        {/* Ranked Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-3">RANK</th>
                <th className="py-3 px-3">POLLING LOCATION &amp; BUILDING</th>
                <th className="py-3 px-3">BOOTH NUMBER</th>
                <th className="py-3 px-3">AREA / PRABHAAG</th>
                <th className="py-3 px-3">TOTAL VOTERS</th>
                <th className="py-3 px-3">COVERAGE &amp; SLIPS</th>
                <th className="py-3 px-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rankedBooths.map((booth, idx) => {
                const rankNum = idx + 1;
                return (
                  <tr key={booth.boothNumber} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-black text-xs font-mono shadow-2xs ${
                          rankNum === 1
                            ? "bg-amber-100 text-amber-900 border border-amber-300"
                            : rankNum === 2
                            ? "bg-slate-200 text-slate-800 border border-slate-300"
                            : rankNum === 3
                            ? "bg-orange-100 text-orange-900 border border-orange-300"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{rankNum}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900">{booth.name}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{booth.locality}</p>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">Booth #{booth.boothNumber}</td>
                    <td className="py-3 px-3 text-slate-600 font-medium">{booth.prabhaag}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {booth.totalVoters.toLocaleString()}{" "}
                      <span className="text-[11px] font-normal text-slate-400">registered</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900">{booth.slipsPercent}%</span>{" "}
                      <span className="text-[11px] text-slate-400">({booth.slipsDelivered.toLocaleString()} slips)</span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Link
                        href={`/candidate/voters?booth=${booth.boothNumber}`}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px]"
                      >
                        Inspect Roll
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 8: CAMPAIGN CHANNELS & OFFICE TICKETS (SCREENSHOT 6)              */}
      {/* ========================================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Campaign Communication Channels */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Campaign Communication Channels</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">Live delivery throughput across automated voter broadcasts.</p>
            </div>
            <Link href="/candidate/campaigns" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              Manage Campaigns &rarr;
            </Link>
          </div>

          <div className="space-y-4 pt-1 text-xs">
            {/* Channel 1: WhatsApp (WhatsApp Green) */}
            <div className="p-3.5 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl border border-emerald-200/70 dark:border-emerald-800/40 space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#25D366]" />
                  <span>WhatsApp Voter Slip Broadcast</span>
                </span>
                <span className="text-[#128C7E] dark:text-emerald-400">96% Delivered (4,320 / 4,500)</span>
              </div>
              <div className="w-full bg-emerald-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div className="bg-[#25D366] h-2 rounded-full" style={{ width: "96%" }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <span>Delivered: <strong className="text-slate-800 dark:text-slate-200">4,320</strong></span>
                <span>Failed: <strong className="text-rose-600 dark:text-rose-400">180 (4%)</strong></span>
                <span>Responses: <strong className="text-emerald-600 dark:text-emerald-400">614 (14.2%)</strong></span>
              </div>
            </div>

            {/* Channel 2: Youth SMS (SMS Blue) */}
            <div className="p-3.5 bg-blue-50/40 dark:bg-blue-950/20 rounded-xl border border-blue-200/70 dark:border-blue-800/40 space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  <span>Youth First-Time Voter SMS</span>
                </span>
                <span className="text-blue-600 dark:text-blue-400">97% Delivered (7,950 / 8,200)</span>
              </div>
              <div className="w-full bg-blue-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div className="bg-blue-600 h-2 rounded-full" style={{ width: "97%" }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <span>Delivered: <strong className="text-slate-800 dark:text-slate-200">7,950</strong></span>
                <span>Failed: <strong className="text-rose-600 dark:text-rose-400">250 (3%)</strong></span>
                <span>Click-through: <strong className="text-blue-600 dark:text-blue-400">1,550 (19.5%)</strong></span>
              </div>
            </div>

            {/* Channel 3: AI Voice (Purple) */}
            <div className="p-3.5 bg-purple-50/40 dark:bg-purple-950/20 rounded-xl border border-purple-200/70 dark:border-purple-800/40 space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                  <span>AI Voice Outreach Calls</span>
                </span>
                <span className="text-purple-600 dark:text-purple-400">87% Connected (10,450 / 12,000)</span>
              </div>
              <div className="w-full bg-purple-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div className="bg-purple-600 h-2 rounded-full" style={{ width: "87%" }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <span>Connected: <strong className="text-slate-800 dark:text-slate-200">10,450</strong></span>
                <span>Failed: <strong className="text-rose-600 dark:text-rose-400">1,550 (13%)</strong></span>
                <span>Avg Duration: <strong className="text-slate-800 dark:text-slate-200">48 sec</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Top Public Demands & Office Tickets */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-slate-900 text-sm">Top Public Demands &amp; Office Tickets</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Constituency grievances logged via Candidate Office Helpdesk.</p>
            </div>
            <Link href="/candidate/office/tickets" className="text-xs font-bold text-blue-600 hover:text-blue-700">
              Open Ticket Desk &rarr;
            </Link>
          </div>

          {/* 4 Mini Stat Boxes */}
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">TOTAL</span>
              <span className="text-base font-black text-slate-900 mt-0.5 block">{kpi.totalIssues}</span>
            </div>
            <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200/80">
              <span className="text-[10px] font-bold text-amber-700 uppercase block">OPEN</span>
              <span className="text-base font-black text-amber-900 mt-0.5 block">{kpi.openIssues}</span>
            </div>
            <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200/80">
              <span className="text-[10px] font-bold text-blue-700 uppercase block">IN PROGRESS</span>
              <span className="text-base font-black text-blue-900 mt-0.5 block">{kpi.inProgressIssues}</span>
            </div>
            <div className="p-2.5 bg-purple-50 rounded-xl border border-purple-200/80">
              <span className="text-[10px] font-bold text-purple-700 uppercase block">RESOLVED</span>
              <span className="text-base font-black text-purple-900 mt-0.5 block">{kpi.resolvedIssues}</span>
            </div>
          </div>

          {/* 3 Sample Tickets */}
          <div className="space-y-2.5 text-xs">
            {/* TKT-9210 */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  <span className="text-blue-600 font-mono">TKT-9210</span> Water Supply
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">HIGH</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">OPEN</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Entire Dahanukar Colony Lane 3 has faced low municipal pressure for 5 straight days...
              </p>
              <p className="text-[10px] text-slate-400">
                Visitor: Narayan Govind Joshi • Assigned: Sachin Babar (Prabhaag Incharge)
              </p>
            </div>

            {/* TKT-9208 */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  <span className="text-blue-600 font-mono">TKT-9208</span> Pension
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">MEDIUM</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">IN PROGRESS</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Sanjay Gandhi Niradhar Yojana monthly pension not credited into bank for 3...
              </p>
              <p className="text-[10px] text-slate-400">
                Visitor: Shabana Begum Mansuri • Assigned: Office Helpdesk (Sanjay Shinde)
              </p>
            </div>

            {/* TKT-9195 */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  <span className="text-blue-600 font-mono">TKT-9195</span> Roads &amp; Infrastructure
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">CRITICAL</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">RESOLVED</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Deep pothole causing accidents near Erandwane fire station crossing.
              </p>
              <p className="text-[10px] text-slate-400">
                Visitor: Mahesh Balkrishna Kadam • Assigned: Sachin Babar
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 9: VOTER INTELLIGENCE & POLITICAL LEANING                         */}
      {/* ========================================================================= */}
      <section className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <PieChart className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Voter Intelligence &amp; Demographic Distribution</h3>
              {selectedLeaning !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedLeaning("ALL")}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer transition-colors"
                  title="Click to reset demographic filter"
                >
                  Filtered: {activeDemographicProfile.label} ×
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Constituency voter segmentation across age cohorts, gender ratio, and social clusters.
            </p>
          </div>
          <Link href="/candidate/voters" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
            Explore Full Board &rarr;
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1 text-xs">
          {/* Col 1: Age Demographics */}
          <div className="p-4 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A] space-y-3">
            <div className="flex justify-between font-bold text-slate-900 dark:text-white">
              <span>Age Demographics</span>
              <span className="text-slate-500 dark:text-slate-400 font-mono">{activeDemographicProfile.totalLabel}</span>
            </div>
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-medium mb-1">
                  <span>18 - 25 Yrs (Youth First-Time)</span>
                  <span className="font-bold">{activeDemographicProfile.age.youth}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-blue-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${activeDemographicProfile.age.youthPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-medium mb-1">
                  <span>26 - 40 Yrs (Working Core)</span>
                  <span className="font-bold">{activeDemographicProfile.age.working}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-cyan-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${activeDemographicProfile.age.workingPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-medium mb-1">
                  <span>41 - 60 Yrs (Family Heads)</span>
                  <span className="font-bold">{activeDemographicProfile.age.family}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-indigo-600 h-1.5 rounded-full transition-all duration-300" style={{ width: `${activeDemographicProfile.age.familyPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-700 dark:text-slate-200 font-medium mb-1">
                  <span>60+ Yrs (Senior Citizens)</span>
                  <span className="font-bold">{activeDemographicProfile.age.senior}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-amber-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${activeDemographicProfile.age.seniorPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Col 2: Gender Ratio & Turnout */}
          <div className="p-4 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A] space-y-3">
            <div className="flex justify-between font-bold text-slate-900 dark:text-white">
              <span>Gender Ratio &amp; Turnout Inclination</span>
              <span className="px-2 py-0.5 rounded-md text-[10px] bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
                {activeDemographicProfile.genderRatio}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center pt-1">
              <div className="p-2.5 bg-white dark:bg-[#151E2D] rounded-lg border border-slate-200 dark:border-[#29364A]">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">MALE VOTERS</span>
                <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5">{activeDemographicProfile.maleCount}</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">{activeDemographicProfile.maleSub}</span>
              </div>
              <div className="p-2.5 bg-white dark:bg-[#151E2D] rounded-lg border border-slate-200 dark:border-[#29364A]">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">FEMALE VOTERS</span>
                <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5">{activeDemographicProfile.femaleCount}</span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">{activeDemographicProfile.femaleSub}</span>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-pink-50 dark:bg-pink-950/30 border border-pink-200/80 dark:border-pink-800/50 text-[11px] text-pink-900 dark:text-pink-200">
              <strong className="block mb-0.5">{activeDemographicProfile.signalTitle}</strong>
              {activeDemographicProfile.signalText}
            </div>
          </div>

          {/* Col 3: Social & Demographic Clusters */}
          <div className="p-4 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A] space-y-3">
            <div className="flex justify-between font-bold text-slate-900 dark:text-white">
              <span>Social &amp; Demographic Clusters</span>
              <span className="text-slate-400 text-[11px]">{IS_DEV_PREVIEW && selectedLeaning === "ALL" ? "Sample Model" : activeDemographicProfile.label}</span>
            </div>

            <div className="space-y-2 font-medium text-slate-700 dark:text-slate-200">
              {activeDemographicProfile.clusters.map((cluster) => (
                <div key={cluster.name} className="flex justify-between">
                  <span className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${cluster.color}`} />
                    {cluster.name}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">{cluster.pct}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Voter Classification & Political Leaning Intelligence (Interactive Filter Cards, Unclassified Removed) */}
        <div className="pt-4 border-t border-slate-100 dark:border-[#29364A] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">Voter Classification &amp; Political Leaning Intelligence</h4>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Electoral sentiment segmentation derived from verified field surveys and household interactions. Click a card to filter demographics above.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800">
              {fmtDashCount(kpi.visitedCount)} SAMPLED ({kpi.reachPct}% SURVEYED)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-center text-xs">
            {(
              [
                {
                  key: "SUPPORTERS",
                  title: "SUPPORTERS",
                  value: fmtDashCount(kpi.strongSupporters),
                  sub: "Strong supporters",
                  base: "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300",
                  valueCls: "text-blue-900 dark:text-blue-100",
                  subCls: "text-blue-600 dark:text-blue-400",
                  activeRing: "ring-2 ring-blue-600 border-blue-600 shadow-md scale-[1.01]",
                },
                {
                  key: "FAVORABLE",
                  title: "LEANING FAVORABLE",
                  value: fmtDashCount(kpi.leaningSupporters),
                  sub: "Leaning favorable",
                  base: "bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800/60 text-cyan-700 dark:text-cyan-300",
                  valueCls: "text-cyan-900 dark:text-cyan-100",
                  subCls: "text-cyan-600 dark:text-cyan-400",
                  activeRing: "ring-2 ring-cyan-600 border-cyan-600 shadow-md scale-[1.01]",
                },
                {
                  key: "NEUTRAL",
                  title: "NEUTRAL",
                  value: fmtDashCount(kpi.neutralCount),
                  sub: "Neutral electors",
                  base: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300",
                  valueCls: "text-amber-900 dark:text-amber-100",
                  subCls: "text-amber-600 dark:text-amber-400",
                  activeRing: "ring-2 ring-amber-500 border-amber-500 shadow-md scale-[1.01]",
                },
                {
                  key: "SWING",
                  title: "UNDECIDED / SWING",
                  value: fmtDashCount(kpi.leaningOpp),
                  sub: "Leaning / swing",
                  base: "bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300",
                  valueCls: "text-purple-900 dark:text-purple-100",
                  subCls: "text-purple-600 dark:text-purple-400",
                  activeRing: "ring-2 ring-purple-600 border-purple-600 shadow-md scale-[1.01]",
                },
                {
                  key: "OPPOSITION",
                  title: "OPPOSITION",
                  value: fmtDashCount(kpi.strongOpp),
                  sub: "Opponent base",
                  base: "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300",
                  valueCls: "text-rose-900 dark:text-rose-100",
                  subCls: "text-rose-600 dark:text-rose-400",
                  activeRing: "ring-2 ring-rose-600 border-rose-600 shadow-md scale-[1.01]",
                },
              ] as const
            ).map((item) => {
              const isSelected = selectedLeaning === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelectedLeaning((prev) => (prev === item.key ? "ALL" : item.key))
                  }
                  className={`p-3 rounded-xl border transition-all cursor-pointer relative text-center ${item.base} ${
                    isSelected ? item.activeRing : "hover:shadow-sm hover:-translate-y-0.5"
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                      Active
                    </span>
                  )}
                  <span className="text-[10px] font-bold uppercase block">{item.title}</span>
                  <span className={`text-base font-black block mt-0.5 ${item.valueCls}`}>{item.value}</span>
                  <span className={`text-[10px] mt-0.5 block ${item.subCls}`}>{item.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Net Leaning Bar */}
          <div className="pt-2">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">Constituency Field Leaning Balance</span>
            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden flex">
              <div className="bg-blue-600 h-3" style={{ width: "46.8%" }} title="Supporters: 46.8%" />
              <div className="bg-cyan-500 h-3" style={{ width: "14.0%" }} title="Leaning Favorable: 14.0%" />
              <div className="bg-amber-400 h-3" style={{ width: "16.0%" }} title="Neutral: 16.0%" />
              <div className="bg-purple-500 h-3" style={{ width: "18.5%" }} title="Swing: 18.5%" />
              <div className="bg-rose-500 h-3" style={{ width: "4.8%" }} title="Opposition: 4.8%" />
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 10: COMMUNITY & LOCAL STAKEHOLDER STATISTICS                      */}
      {/* ========================================================================= */}
      <section className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Community &amp; Local Stakeholder Statistics</h3>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60">
                LIVE CENTRALIZED RECORDS
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              Aggregate real-time intelligence on voluntary farmer, worker, cooperative, and grassroots associations across authorized elector rolls.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto text-xs">
            <span className="text-slate-400 font-mono flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Last Refreshed: 22:50</span>
            </span>
            <Link href="/candidate/voters" className="font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap">
              Filter Voters &rarr;
            </Link>
          </div>
        </div>

        {/* Top 4 Vibrant Summary Cards with ? Tooltips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-center text-xs">
          <div className="relative p-3.5 bg-emerald-50/80 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
            <div className="absolute top-2.5 right-2.5">
              <InfoTooltip
                align="right"
                text="Total unique registered voters in the system, regardless of group membership."
              />
            </div>
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase block pr-5">TOTAL VOTERS</span>
            <span className="text-xl font-black text-emerald-900 dark:text-emerald-200 mt-1 block">10</span>
            <span className="text-[10px] text-emerald-700/80 dark:text-slate-400 block mt-0.5">All Registered Voters</span>
          </div>

          <div className="relative p-3.5 bg-blue-50/80 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800/60">
            <div className="absolute top-2.5 right-2.5">
              <InfoTooltip
                align="right"
                text="Total group memberships recorded across all voters (one voter can belong to multiple groups)."
              />
            </div>
            <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase block pr-5">TOTAL COMMUNITIES</span>
            <span className="text-xl font-black text-blue-900 dark:text-blue-200 mt-1 block">12</span>
            <span className="text-[10px] text-blue-700/80 dark:text-slate-400 block mt-0.5">Active Community Groups</span>
          </div>

          <div className="relative p-3.5 bg-amber-50/80 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800/60">
            <div className="absolute top-2.5 right-2.5">
              <InfoTooltip
                align="right"
                text="Voters who opted out of sharing their community group details."
              />
            </div>
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase block pr-5">NOT DISCLOSED</span>
            <span className="text-xl font-black text-amber-900 dark:text-amber-200 mt-1 block">1</span>
            <span className="text-[10px] text-amber-700/80 dark:text-slate-400 block mt-0.5">Declaration Opt-out</span>
          </div>

          <div className="relative p-3.5 bg-purple-50/80 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-800/60">
            <div className="absolute top-2.5 right-2.5">
              <InfoTooltip
                align="right"
                text="Voters confirmed to be independent with no group memberships."
              />
            </div>
            <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase block pr-5">NOT ASSOCIATED</span>
            <span className="text-xl font-black text-purple-900 dark:text-purple-200 mt-1 block">1</span>
            <span className="text-[10px] text-purple-700/80 dark:text-slate-400 block mt-0.5">Confirmed Independent</span>
          </div>
        </div>

        {/* Bottom 2-Panel Distribution Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-1 text-xs">
          {/* Panel 1: Community Group Distribution */}
          <div className="lg:col-span-2 p-4 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white">1. Community Group Distribution</span>
              <InfoTooltip
                align="right"
                text="Ranked count and percentage share of each community category across all recorded group memberships."
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search categories..."
                  value={communitySearch}
                  onChange={(e) => setCommunitySearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {COMMUNITY_DISTRIBUTION_LIST.length} Categories
              </span>
            </div>

            <div className="space-y-2.5 pt-1">
              {filteredCommunityBars.map((cat) => {
                const barWidth = cat.count > 0 ? Math.max(cat.pct * 3, 18) : 0;
                return (
                  <div key={cat.id} className="grid grid-cols-12 items-center gap-3">
                    <span className="col-span-5 sm:col-span-4 font-semibold text-slate-700 dark:text-slate-200 truncate" title={cat.name}>
                      {cat.name}
                    </span>
                    <div className="col-span-5 sm:col-span-6 bg-slate-200/80 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                      {barWidth > 0 && (
                        <div
                          className={`${cat.barColor} h-2.5 rounded-full transition-all duration-300`}
                          style={{ width: `${Math.min(barWidth, 100)}%` }}
                        />
                      )}
                    </div>
                    <span className="col-span-2 text-right font-mono font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {cat.count} <span className="text-slate-500 font-normal">({cat.pct}%)</span>
                    </span>
                  </div>
                );
              })}

              {filteredCommunityBars.length === 0 && (
                <p className="text-center text-slate-400 py-3">No community categories match &ldquo;{communitySearch}&rdquo;.</p>
              )}
            </div>

            {!communitySearch.trim() && COMMUNITY_DISTRIBUTION_LIST.length > 8 && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-[#29364A] text-center">
                <button
                  type="button"
                  onClick={() => setShowAllCommunities((prev) => !prev)}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 cursor-pointer"
                >
                  {showAllCommunities
                    ? "− Show Fewer Categories"
                    : `+ See ${COMMUNITY_DISTRIBUTION_LIST.length - 8} More Categories`}
                </button>
              </div>
            )}
          </div>

          {/* Panel 2: Constituency-wise Distribution */}
          <div className="p-4 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A] space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">2. Constituency-wise Distribution</span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block mt-1">Segment</span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-slate-400 text-[10px] font-semibold whitespace-nowrap">By Assembly Segment</span>
                  <InfoTooltip
                    align="right"
                    text="Geographic split of recorded community group memberships across assembly segments."
                  />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-100">
                    <span>215 - Kasba Peth</span>
                    <span className="font-bold font-mono">7 (58%)</span>
                  </div>
                  <div className="w-full bg-slate-200/80 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div className="bg-blue-600 h-2 rounded-full" style={{ width: "58%" }} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-100">
                    <span>214 - Kothrud</span>
                    <span className="font-bold font-mono">5 (42%)</span>
                  </div>
                  <div className="w-full bg-slate-200/80 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                    <div className="bg-indigo-500 h-2 rounded-full" style={{ width: "42%" }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-[#29364A] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Total Recorded Memberships</span>
              <span className="font-bold text-slate-800 dark:text-white font-mono">12</span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 11: WORKFORCE MOBILIZATION & TASK MANAGEMENT                      */}
      {/* ========================================================================= */}
      <section className="space-y-5">
        {/* Top: Field Operations & Workforce Intelligence */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#29364A] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-500" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                  Field Operations &amp; Workforce Intelligence
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Real-time tracking of karyakarta deployments, surveys executed, voter slip delivery, and live field status.
              </p>
            </div>

            <Link
              href="/candidate/users"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap self-start sm:self-center"
            >
              Manage Karyakartas &rarr;
            </Link>
          </div>

          {/* Updated 7-Card KPI Row with ? Info Icons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center text-xs">
            <div className="relative p-3 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
              <div className="absolute top-2 right-2">
                <InfoTooltip align="left" text="Total field workers registered in the system across all prabhaags and booths." />
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase block pr-4">TOTAL KARYAKARTA</span>
              <span className="text-lg font-black text-slate-900 dark:text-white mt-0.5 block">{kpi.totalKaryakartas.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] block">Registered Karyakartas</span>
            </div>

            <div className="relative p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200/80 dark:border-blue-800/60">
              <div className="absolute top-2 right-2">
                <InfoTooltip text="Karyakartas currently logged in with active GPS tracking on the field." />
              </div>
              <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase block pr-4">ACTIVE ON FIELD</span>
              <span className="text-lg font-black text-blue-900 dark:text-blue-300 mt-0.5 block">{kpi.activeKaryakartas.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-blue-600 dark:text-blue-400 block">Real-time deployed</span>
            </div>

            <div className="relative p-3 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
              <div className="absolute top-2 right-2">
                <InfoTooltip text="Registered karyakartas currently offline or on reserve duty." />
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-[#94A3B8] uppercase block pr-4">INACTIVE / STANDBY</span>
              <span className="text-lg font-black text-slate-700 dark:text-slate-300 mt-0.5 block">{kpi.inactiveKaryakartas.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] block">Available for reserve</span>
            </div>

            <div className="relative p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60">
              <div className="absolute top-2 right-2">
                <InfoTooltip text="Total voter household surveys submitted by field karyakartas against the target." />
              </div>
              <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase block pr-4">SURVEYS DONE</span>
              <span className="text-lg font-black text-indigo-900 dark:text-indigo-300 mt-0.5 block">{fmtDashCount(kpi.visitedCount)}</span>
              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 block">{kpi.reachPct}% Completion</span>
            </div>

            <div className="relative p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60">
              <div className="absolute top-2 right-2">
                <InfoTooltip text="Total physical or digital voter slips delivered to voters by karyakartas so far." />
              </div>
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase block pr-4">VOTER SLIPS HANDED</span>
              <span className="text-lg font-black text-emerald-900 dark:text-emerald-300 mt-0.5 block">{fmtDashCount(kpi.totalSlipsDelivered)}</span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block">{kpi.slipsPct}% Distributed</span>
            </div>

            <div className="relative p-3 bg-purple-50 dark:bg-purple-950/40 rounded-xl border border-purple-200/80 dark:border-purple-800/60">
              <div className="absolute top-2 right-2">
                <InfoTooltip text="Polling booths that have at least one active karyakarta or table agent assigned." />
              </div>
              <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase block pr-4">ASSIGNED BOOTHS</span>
              <span className="text-lg font-black text-purple-900 dark:text-purple-300 mt-0.5 block">{kpi.assignedBooths.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-purple-600 dark:text-purple-400 block">{kpi.boothCoveragePct}% Booth coverage</span>
            </div>

            <div className="relative p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/80 dark:border-amber-800/60">
              <div className="absolute top-2 right-2">
                <InfoTooltip align="right" text="Polling booths currently without an assigned karyakarta that need immediate coverage." />
              </div>
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase block pr-4">UNASSIGNED BOOTHS</span>
              <span className="text-lg font-black text-amber-900 dark:text-amber-300 mt-0.5 block">{kpi.unassignedBooths.toLocaleString("en-IN")}</span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 block">Requires table agents</span>
            </div>
          </div>

          {/* Table Section Header & Tooltip */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">Live Karyakarta Activity</h4>
              <InfoTooltip
                align="left"
                text="Real-time log of individual karyakartas showing their assigned booth, completed surveys, voter slips distributed, and live GPS status."
              />
            </div>
            <Link
              href="/candidate/users"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
            >
              View All {kpi.totalKaryakartas.toLocaleString("en-IN")} Karyakartas &rarr;
            </Link>
          </div>

          {/* Scrollable Workforce Mobilization Table */}
          <div className="max-h-[340px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-[#29364A] custom-scroll">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#1B2638] border-b border-slate-200 dark:border-[#29364A] text-slate-500 dark:text-[#94A3B8] font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3">KARYAKARTA NAME</th>
                  <th className="py-3 px-3">PRABHAAG &amp; ASSIGNED BOOTH</th>
                  <th className="py-3 px-3">SURVEYS COMPLETED</th>
                  <th className="py-3 px-3">VOTER SLIPS HANDED</th>
                  <th className="py-3 px-3">FIELD STATUS</th>
                  <th className="py-3 px-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#29364A] font-medium">
                {(liveWorkforce !== null
                  ? liveWorkforce.map((k: any) => ({
                      initials: String(k.name || "K")
                        .split(" ")
                        .map((w: string) => w[0] || "")
                        .join("")
                        .slice(0, 2)
                        .toUpperCase(),
                      name: k.name || "Karyakarta",
                      booth: Array.isArray(k.assignedBooths) && k.assignedBooths.length > 0
                        ? `Booth #${k.assignedBooths.join(", #")}`
                        : "Unassigned",
                      prabhaag: k.prabhaag || orgConstituencyName,
                      surveys: Number(k.surveysCompletedCount || 0),
                      slips: Number(k.slipsDispatchedCount || 0),
                      online: k.status === "ACTIVE",
                      ping: `Pinging ${k.name || "Karyakarta"} (${k.phone || ""})`,
                    }))
                  : IS_DEV_PREVIEW
                    ? [
                        { initials: "Po", name: "Pooja Jadhav", booth: "Booth #101", prabhaag: "Prabhaag 12 - Kothrud West", surveys: 184, slips: 420, online: true, ping: "Pinging Pooja Jadhav: Navbharat School corridor" },
                        { initials: "Ga", name: "Ganesh Patil", booth: "Booth #102", prabhaag: "Prabhaag 12 - Kothrud West", surveys: 210, slips: 512, online: true, ping: "Pinging Ganesh Patil: Saraswati Vidyalaya Gate" },
                        { initials: "Vi", name: "Vikas More", booth: "Booth #104", prabhaag: "Prabhaag 13 - Erandwane", surveys: 95, slips: 230, online: false, ping: "Vikas More terminal last reported 2 hours ago" },
                        { initials: "Su", name: "Supriya Salve", booth: "Booth #106", prabhaag: "Prabhaag 14 - Shivajinagar", surveys: 142, slips: 310, online: true, ping: "Pinging Supriya Salve: Modern High School Desk" },
                        { initials: "Am", name: "Amol Chordia", booth: "Booth #103", prabhaag: "Prabhaag 12 - Kothrud West", surveys: 0, slips: 0, online: false, ping: "Amol Chordia terminal currently offline" },
                        { initials: "Ra", name: "Ramesh Mane", booth: "Booth #105", prabhaag: "Prabhaag 13 - Erandwane", surveys: 168, slips: 390, online: true, ping: "Pinging Ramesh Mane: Garware College Gate" },
                        { initials: "Sn", name: "Sneha Deshmukh", booth: "Booth #107", prabhaag: "Prabhaag 14 - Shivajinagar", surveys: 156, slips: 345, online: true, ping: "Pinging Sneha Deshmukh: Ferguson Library Desk" },
                      ]
                    : []
                ).map((k) => (
                  <tr key={k.name} className="hover:bg-slate-50/80 dark:hover:bg-[#1B2638]/60 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {k.initials}
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white whitespace-nowrap">{k.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <strong className="text-slate-900 dark:text-white block">{k.booth}</strong>
                      <span className="text-[11px] text-slate-400 dark:text-[#94A3B8]">{k.prabhaag}</span>
                    </td>
                    <td className={`py-3 px-3 font-bold ${k.surveys > 0 ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-[#94A3B8]"}`}>
                      {k.surveys}
                    </td>
                    <td className={`py-3 px-3 font-bold ${k.slips > 0 ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-[#94A3B8]"}`}>
                      {k.slips}
                    </td>
                    <td className="py-3 px-3">
                      {k.online ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 whitespace-nowrap">
                          Active on Field
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          Offline
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => showToast(k.online ? "info" : "warning", k.online ? "GPS Locator" : "GPS Offline", k.ping)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#1E293B] hover:bg-slate-50 dark:hover:bg-[#2A374A] text-slate-700 dark:text-white font-bold text-[11px] whitespace-nowrap cursor-pointer"
                      >
                        Locate GPS
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom: War Room Task Management (Screenshot 9 & 10) */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">War Room Task Management</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Operational directives assigned to booth adhyaksh, karyakartas, and war room coordinators.
              </p>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#101827] p-1 rounded-xl text-xs font-semibold border border-slate-200/80 dark:border-[#29364A]">
              {(["ALL", "OVERDUE", "IN PROGRESS", "PENDING", "COMPLETED"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTaskFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    taskFilter === tab
                      ? "bg-white dark:bg-[#243247] text-slate-900 dark:text-white shadow-xs font-bold dark:border dark:border-[#3E4F68]"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {/* 6 Summary Boxes (Screenshot 10) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center text-xs">
            <div className="p-2.5 bg-slate-50 dark:bg-[#1B2638] rounded-xl border border-slate-200 dark:border-[#29364A]">
              <span className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase block">TOTAL TASKS</span>
              <span className="text-base font-black text-slate-900 dark:text-white block mt-0.5">{IS_DEV_PREVIEW ? 6 : "—"}</span>
            </div>
            <div className="p-2.5 bg-blue-50/60 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-800/60">
              <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 uppercase block">ASSIGNED</span>
              <span className="text-base font-black text-blue-900 dark:text-blue-300 block mt-0.5">{IS_DEV_PREVIEW ? 6 : "—"}</span>
            </div>
            <div className="p-2.5 bg-cyan-50/60 dark:bg-cyan-950/40 rounded-xl border border-cyan-200 dark:border-cyan-800/60">
              <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 uppercase block">IN PROGRESS</span>
              <span className="text-base font-black text-cyan-900 dark:text-cyan-300 block mt-0.5">{IS_DEV_PREVIEW ? 3 : "—"}</span>
            </div>
            <div className="p-2.5 bg-yellow-50/60 dark:bg-yellow-950/40 rounded-xl border border-yellow-200 dark:border-yellow-800/60">
              <span className="text-[10px] font-bold text-yellow-700 dark:text-yellow-400 uppercase block">PENDING</span>
              <span className="text-base font-black text-yellow-900 dark:text-yellow-300 block mt-0.5">{IS_DEV_PREVIEW ? 1 : "—"}</span>
            </div>
            <div className="p-2.5 bg-rose-50/60 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-800/60">
              <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 uppercase block">OVERDUE</span>
              <span className="text-base font-black text-rose-900 dark:text-rose-300 block mt-0.5">{IS_DEV_PREVIEW ? 1 : "—"}</span>
            </div>
            <div className="p-2.5 bg-purple-50/60 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-800/60">
              <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase block">COMPLETED</span>
              <span className="text-base font-black text-purple-900 dark:text-purple-300 block mt-0.5">{IS_DEV_PREVIEW ? 1 : "—"}</span>
            </div>
          </div>

          {/* Task Management Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#29364A]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#1B2638] border-b border-slate-200 dark:border-[#29364A] text-slate-500 dark:text-[#94A3B8] font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3">TASK ID &amp; DIRECTIVE</th>
                  <th className="py-3 px-3">ASSIGNED PERSON &amp; ROLE</th>
                  <th className="py-3 px-3">BOOTH</th>
                  <th className="py-3 px-3">PRIORITY</th>
                  <th className="py-3 px-3">DEADLINE</th>
                  <th className="py-3 px-3">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#29364A] font-medium">
                {!IS_DEV_PREVIEW && (
                  <tr><td colSpan={6} className="px-4 py-3 text-xs">Task history is unavailable.</td></tr>
                )}
                {filteredTasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-[#1B2638]/60 transition-colors">
                    <td className="py-3 px-3">
                      <span className="font-mono font-bold text-blue-600 dark:text-blue-400 block">{t.id}</span>
                      <span className="text-slate-800 dark:text-white font-semibold">{t.title}</span>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{t.assignedTo}</p>
                      <p className="text-[11px] text-slate-400 dark:text-[#94A3B8]">{t.assignedRole}</p>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700 dark:text-slate-200">Booth #{t.boothNumber}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.priority === "CRITICAL"
                            ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                            : t.priority === "HIGH"
                            ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60"
                            : t.priority === "MEDIUM"
                            ? "bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-medium">{t.deadline}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.status === "OVERDUE"
                            ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60"
                            : t.status === "IN PROGRESS"
                            ? "bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60"
                            : t.status === "PENDING"
                            ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60"
                            : "bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-400 border border-purple-200 dark:border-purple-800/60"
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 12: LIVE MONITORING & CRITICAL ALERTS STACK (SCREENSHOT 11)       */}
      {/* ========================================================================= */}
      <section className="space-y-5">
        {/* Top: Live War Room Monitoring */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Live War Room Monitoring</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                Live telemetry aggregated from active Android terminals, web kiosks, and field dispatchers.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
              Real-Time Sync
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="relative p-3.5 bg-blue-50/50 dark:bg-[#1B2638] rounded-xl border border-blue-100 dark:border-[#29364A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-400 flex items-center justify-center font-bold shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">Active Polling Stations</h4>
                    <InfoTooltip align="left" text="Percentage and count of polling booths currently active with an assigned karyakarta or booth agent logged in." />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">{kpi.assignedBooths.toLocaleString("en-IN")} of {kpi.totalBooths.toLocaleString("en-IN")} operational</p>
                </div>
              </div>
              <span className="font-black text-sm text-blue-700 dark:text-blue-400 shrink-0">{kpi.boothCoveragePct}%</span>
            </div>

            <div className="relative p-3.5 bg-emerald-50/50 dark:bg-[#1B2638] rounded-xl border border-emerald-100 dark:border-[#29364A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">Active Karyakartas</h4>
                    <InfoTooltip text="Number of karyakartas currently active on the ground whose mobile app updated their GPS location in the last 15 minutes." />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">GPS pinging within 15 mins</p>
                </div>
              </div>
              <span className="font-black text-sm text-emerald-700 dark:text-emerald-400 shrink-0">3,120</span>
            </div>

            <div className="relative p-3.5 bg-amber-50/50 dark:bg-[#1B2638] rounded-xl border border-amber-100 dark:border-[#29364A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400 flex items-center justify-center font-bold shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">Critical Flagged Issues</h4>
                    <InfoTooltip text="Urgent alerts triggered automatically when a booth has no active karyakartas/agents assigned, or reported manually from the field, requiring the candidate or war-room team to deploy reserve karyakartas." />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">Action required by candidate / war room</p>
                </div>
              </div>
              <span className="font-black text-sm text-amber-700 dark:text-amber-400 shrink-0">4</span>
            </div>

            <div className="relative p-3.5 bg-purple-50/50 dark:bg-[#1B2638] rounded-xl border border-purple-100 dark:border-[#29364A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-400 flex items-center justify-center font-bold shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">Last Global Telemetry Sync</h4>
                    <InfoTooltip align="right" text="Timestamp of the most recent live data update synced across all karyakarta mobile apps, booth desks, and voter records." />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">ECI server connection verified</p>
                </div>
              </div>
              <span className="font-black text-sm text-purple-700 dark:text-purple-400 shrink-0">Just now</span>
            </div>
          </div>
        </div>

        {/* Bottom: Alerts & Attention Required (Screenshot 11) */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Alerts &amp; Attention Required</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                Actionable operational bottlenecks, lagging booth coverage, and overdue assignments requiring intervention.
              </p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#101827] p-1 rounded-xl text-xs font-semibold border border-slate-200/80 dark:border-[#29364A]">
              {(["ALL", "CRITICAL", "HIGH", "WARNING"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setAlertFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    alertFilter === tab
                      ? "bg-white dark:bg-[#243247] text-slate-900 dark:text-white shadow-xs font-bold dark:border dark:border-[#3E4F68]"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab === "ALL" ? "All Alerts" : tab}
                </button>
              ))}
            </div>
          </div>

          {/* Stack of Alert Cards */}
          <div className="space-y-3">
            {!IS_DEV_PREVIEW && <p className="text-xs">Dashboard alert history is unavailable.</p>}
            {filteredAlerts.map((alt) => (
              <div
                key={alt.id}
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                  alt.severity === "CRITICAL"
                    ? "bg-rose-50/50 border-rose-200 dark:bg-[#221318] dark:border-[#881337]/60"
                    : alt.severity === "HIGH"
                    ? "bg-amber-50/50 border-amber-200 dark:bg-[#22170D] dark:border-[#78350F]/60"
                    : "bg-slate-50 border-slate-200 dark:bg-[#1B2638] dark:border-[#29364A]"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        alt.severity === "CRITICAL"
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 dark:border dark:border-rose-800/50"
                          : alt.severity === "HIGH"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 dark:border dark:border-amber-800/50"
                          : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:border dark:border-slate-700"
                      }`}
                    >
                      {alt.severity}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                      {alt.category}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-300 font-mono">{alt.timestamp}</span>
                  </div>

                  <h4 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">{alt.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-200 leading-relaxed font-normal">{alt.description}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-300 font-medium">
                    <span className="text-slate-400 dark:text-slate-400">Affected Area:</span> {alt.affectedArea}
                  </p>
                </div>

                <Link
                  href={alt.actionHref}
                  className={`px-4 py-2 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                    alt.severity === "CRITICAL"
                      ? "bg-[#E11D48] hover:bg-[#BE123C]"
                      : "bg-[#F59E0B] hover:bg-[#D97706]"
                  }`}
                >
                  {alt.actionLabel}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 13: DATA QUALITY & RECENT ACTIVITY FEED (SCREENSHOT 12)           */}
      {/* ========================================================================= */}
      <section className="space-y-5">
        {/* Data Quality & Integrity (3-Column Row with ? Tooltips) */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Data Quality &amp; Electoral Roll Integrity Metrics</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Audit status of voter contacts, geospatial booth coordinates, and duplicate indices.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60">
                ROLL HEALTH: 96.2% OPTIMAL
              </span>
              <InfoTooltip
                align="right"
                text="Combined database health score across mobile seeding, booth geotagging, and duplicate cleanup. The remaining 3.8% indicates records needing review or mapping."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {/* Dark Card 1: Mobile Contact Seeding */}
            <div className="relative p-4 rounded-xl bg-[#0B1527] border border-slate-800 text-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 font-medium">Mobile Contact Seeding:</span>
                <InfoTooltip
                  align="left"
                  text="Voters with a valid mobile number linked for digital WhatsApp slips, SMS, or calls. The remaining 10.6% have no phone number and require door-to-door physical visits."
                />
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xl font-black text-white">89.4%</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: "89.4%" }} />
              </div>
              <span className="text-[10px] text-slate-400 block">19.25 L reachable phones</span>
            </div>

            {/* Dark Card 2: Geotagged Booth Mapping */}
            <div className="relative p-4 rounded-xl bg-[#0B1527] border border-slate-800 text-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 font-medium">Geotagged Booth Mapping:</span>
                <InfoTooltip
                  text="Polling booth locations mapped with verified GPS coordinates inside the correct Prabhaag / Ward boundary so karyakartas and voters can locate the exact polling station. The remaining 5.3% still need GPS pinning."
                />
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xl font-black text-white">94.7%</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: "94.7%" }} />
              </div>
              <span className="text-[10px] text-slate-400 block">Booth locations mapped to Prabhaag</span>
            </div>

            {/* Dark Card 3: Duplicate Detection Index */}
            <div className="relative p-4 rounded-xl bg-[#0B1527] border border-slate-800 text-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 font-medium">Duplicate Detection Index:</span>
                <InfoTooltip
                  align="right"
                  text="Potential duplicate voter entries flagged across booths for merging or removal—meaning 99.7% of your voter records are confirmed unique."
                />
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-xl font-black text-white">0.3% (Low Risk)</span>
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-slate-600 h-1.5 rounded-full" style={{ width: "0.3%" }} />
              </div>
              <span className="text-[10px] text-slate-400 block">Cross-booth deduplicated</span>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">Recent Activity Feed</h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                Chronological operational log across voter registrations, surveys, tasks, and grievances.
              </p>
            </div>
            <Link href="/candidate/audit-log" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              View Full Audit Trail &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {recentAuditFeed.map((entry) => {
              const tag = entry.feedTag || (entry.sourceCategory === "KARYAKARTA_APP" ? "CADRE" : entry.sourceCategory === "CAMPAIGN_SETTINGS" ? "CAMPAIGN" : entry.sourceCategory === "DATA_ROLL_SYNC" ? "BLO" : "OFFICE");
              const tagBadgeClass =
                tag === "SLIP"
                  ? "bg-blue-100 text-blue-800"
                  : tag === "OFFICE"
                  ? "bg-amber-100 text-amber-800"
                  : tag === "SURVEY"
                  ? "bg-purple-100 text-purple-800"
                  : tag === "CAMPAIGN"
                  ? "bg-cyan-100 text-cyan-800"
                  : tag === "BLO"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800";

              return (
                <div
                  key={entry.id}
                  className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${tagBadgeClass}`}>
                      {tag}
                    </span>
                    <span className="text-slate-400 text-[10px] font-mono truncate">
                      {entry.sourceCategory === "KARYAKARTA_APP" && entry.syncedAt
                        ? `Synced ${entry.syncedAt.slice(11, 16)}`
                        : entry.timestamp.slice(11, 16) || entry.timestamp}
                    </span>
                  </div>
                  <h5 className="font-bold text-slate-900 dark:text-white mt-1 truncate">
                    {entry.actor}
                  </h5>
                  <p className="text-slate-600 dark:text-slate-300 line-clamp-2">
                    {entry.operationDescription}
                  </p>
                  <p className="text-slate-400 text-[11px] truncate">
                    {entry.feedLocation || entry.relatedRecord}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Feedback & Voter Sentiment Card */}
        <div className="bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-slate-900 dark:!text-white text-sm">Live Feedback &amp; Citizen Reactions</h3>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  Live Stream
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:!text-slate-300 mt-0.5">
                Real-time feedback collected by booth karyakartas, WhatsApp citizen lines, and outbound IVR calls.
              </p>
            </div>
            <Link href="/candidate/feedback" className="text-xs font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300">
              Open Live Feedback Hub &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-emerald-50/50 dark:bg-[#13231D] rounded-xl border border-emerald-100 dark:border-emerald-800/50 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/50">POSITIVE</span>
                <span className="text-slate-400 dark:!text-slate-300 text-[10px] font-medium">4m ago</span>
              </div>
              <h5 className="font-bold text-slate-900 dark:!text-white mt-1">Ramesh N. Joshi (Booth #101)</h5>
              <p className="text-slate-600 dark:!text-slate-200 text-xs leading-relaxed font-normal">Voter slip delivered at home. Entire 5-member family confirmed support for our candidate.</p>
              <p className="text-slate-400 dark:!text-slate-400 text-[11px] font-medium">Reported by: <span className="text-slate-500 dark:!text-slate-200 font-semibold">Pooja Jadhav (Karyakarta)</span></p>
            </div>

            <div className="p-3 bg-rose-50/50 dark:bg-[#221318] rounded-xl border border-rose-100 dark:border-rose-900/50 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 dark:border dark:border-rose-800/50">URGENT</span>
                <span className="text-slate-400 dark:!text-slate-300 text-[10px] font-medium">12m ago</span>
              </div>
              <h5 className="font-bold text-slate-900 dark:!text-white mt-1">Sunita A. Deshmukh (Booth #102)</h5>
              <p className="text-slate-600 dark:!text-slate-200 text-xs leading-relaxed font-normal">Drinking water low pressure in Dahanukar Colony Lane 3. Tanker requested urgently.</p>
              <p className="text-slate-400 dark:!text-slate-400 text-[11px] font-medium">Via: <span className="text-slate-500 dark:!text-slate-200 font-semibold">Citizen WhatsApp Line</span></p>
            </div>

            <div className="p-3 bg-amber-50/50 dark:bg-[#22170D] rounded-xl border border-amber-100 dark:border-amber-900/50 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 dark:border dark:border-amber-800/50">SWING</span>
                <span className="text-slate-400 dark:!text-slate-300 text-[10px] font-medium">28m ago</span>
              </div>
              <h5 className="font-bold text-slate-900 dark:!text-white mt-1">Amit S. Kulkarni (Booth #103)</h5>
              <p className="text-slate-600 dark:!text-slate-200 text-xs leading-relaxed font-normal">Answered AI voice call. Expressed satisfaction with candidate, asked for Paud Phata traffic solution.</p>
              <p className="text-slate-400 dark:!text-slate-400 text-[11px] font-medium">Via: <span className="text-slate-500 dark:!text-slate-200 font-semibold">AI Outbound Call Survey</span></p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 14: VOTER SLIPS & WORKFORCE DISPATCH STREAM (SCREENSHOT 13 & 14)  */}
      {/* ========================================================================= */}
      <section className="space-y-5">
        {/* Top: Voter Slip Generation & Distribution Analytics (Screenshot 13) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">Voter Slip Generation &amp; Distribution Analytics</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Constituency-wide throughput of printed, digital WhatsApp slips, and door-to-door handovers.
              </p>
            </div>
            <Link href="/candidate/voters" className="text-xs font-bold text-blue-600 hover:text-blue-700">
              Launch Slip Batch Generator &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">TOTAL SLIPS NEEDED</span>
              <span className="text-base font-black text-slate-900 block mt-0.5">{fmtDashCount(kpi.totalVoters)}</span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">100% Electors</span>
            </div>
            <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200">
              <span className="text-[10px] font-bold text-blue-700 uppercase block">SLIPS GENERATED</span>
              <span className="text-base font-black text-blue-900 block mt-0.5">{fmtDashCount(kpi.totalSlipsDelivered)}</span>
              <span className="text-[10px] text-blue-600 mt-0.5 block">{kpi.slipsPct}% Prepared</span>
            </div>
            <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-200">
              <span className="text-[10px] font-bold text-purple-700 uppercase block">DELIVERED TO ELECTORS</span>
              <span className="text-base font-black text-purple-900 block mt-0.5">{fmtDashCount(kpi.totalSlipsDelivered)}</span>
              <span className="text-[10px] text-purple-600 mt-0.5 block">{kpi.slipsPct}% Handed Over</span>
            </div>
            <div className="p-3 bg-teal-50/70 rounded-xl border border-teal-200">
              <span className="text-[10px] font-bold text-teal-700 uppercase block">DIGITAL WHATSAPP SLIPS</span>
              <span className="text-base font-black text-teal-900 block mt-0.5">{fmtDashCount(kpi.totalSlipsDelivered)}</span>
              <span className="text-[10px] text-teal-600 mt-0.5 block">Delivered on mobile</span>
            </div>
            <div className="p-3 bg-indigo-50/70 rounded-xl border border-indigo-200">
              <span className="text-[10px] font-bold text-indigo-700 uppercase block">THERMAL PRINTED SLIPS</span>
              <span className="text-base font-black text-indigo-900 block mt-0.5">{IS_DEV_PREVIEW ? "5.78 L" : "0"}</span>
              <span className="text-[10px] text-indigo-600 mt-0.5 block">Field printer dispatched</span>
            </div>
            <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200">
              <span className="text-[10px] font-bold text-amber-700 uppercase block">PENDING SLIPS</span>
              <span className="text-base font-black text-amber-900 block mt-0.5">{fmtDashCount(Math.max(0, kpi.totalVoters - kpi.totalSlipsDelivered))}</span>
              <span className="text-[10px] text-amber-600 mt-0.5 block">Target for remaining days</span>
            </div>
          </div>

          {/* Booth-Wise Slip Distribution Performance Sample */}
          <div className="pt-2">
            <div className="flex justify-between items-center mb-2 text-xs">
              <span className="font-bold text-slate-800">Booth-Wise Slip Distribution Performance Sample</span>
              <span className="text-slate-400 text-[11px]">Showing representative sample of polling stations</span>
            </div>

            <div className="space-y-3">
              {/* Booth 101 */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-800">Booth #101: Kothrud Depot Road</span>
                  <span className="text-blue-600 font-bold">92%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-blue-600 h-2 rounded-full" style={{ width: "92%" }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                  <span>1,051 delivered</span>
                  <span>91 remaining</span>
                </div>
              </div>

              {/* Booth 102 */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-800">Booth #102: Kothrud Depot Road</span>
                  <span className="text-blue-600 font-bold">88%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-blue-600 h-2 rounded-full" style={{ width: "88%" }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                  <span>1,060 delivered</span>
                  <span>145 remaining</span>
                </div>
              </div>

              {/* Booth 103 */}
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span className="text-slate-800">Booth #103: Paud Phata</span>
                  <span className="text-amber-600 font-bold">74%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-amber-500 h-2 rounded-full" style={{ width: "74%" }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 mt-0.5">
                  <span>725 delivered</span>
                  <span>255 remaining</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
