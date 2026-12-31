"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  Search,
  CheckCircle2,
  XCircle,
  Briefcase,
  Megaphone,
  MessageSquare,
  Send,
  PhoneCall,
  Bot,
  Sparkles,
  FileText,
  Download,
  RefreshCw,
  X,
  Plus,
  ExternalLink,
} from "lucide-react";
import { DashboardHeader } from "./dashboard-header";
import {
  PlatformCommandSummary,
  PlatformCommandSummaryData,
} from "./platform-command-summary";
import { superAdminApi } from "../../services/superadmin-api";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import {
  CandidateRecord,
  DistributorRecord,
  EnquiryRecord,
  AuditRecord,
  NavKey,
} from "../../types/superadmin.types";

export interface DashboardViewProps {
  candidates: CandidateRecord[];
  distributors: DistributorRecord[];
  enquiries: EnquiryRecord[];
  audits: AuditRecord[];
  pricingVisible: boolean;
  onTogglePricingVisibility: (visible: boolean) => void;
  onNavigate: (key: NavKey) => void;
  onReviewed?: () => Promise<void>;
  onOpenAddCandidate: () => void;
  onOpenCandidateProfile?: (candidate: CandidateRecord) => void;
}

interface CommandOverviewCandidate {
  id: string;
  name: string;
  party: string;
  electionType: string;
  constituency: string;
  karykartaCount: number;
  accountType: string;
  status: string;
  aiAccess: boolean;
  allocatedCredits: number;
  usedCredits: number;
  remainingCredits: number;
  activeAiUsers: number;
  allowedAiUsers: number;
  activeCampaigns: number;
}

interface CommandOverviewEnquiry {
  id: string;
  source: "SUBSCRIPTION" | "REGISTRATION" | "DISTRIBUTOR";
  referenceId: string;
  candidateName: string;
  constituency: string;
  enquiryType: string;
  summary: string;
  status: string;
  submittedAt: string;
}

interface CommandOverviewDistributor {
  id: string;
  name: string;
  region: string;
  mappedCandidates: number;
  tier: string;
  marginPct: number;
  status: string;
}

interface CommandOverviewDistRequest {
  id: string;
  applicationId: string;
  name: string;
  requestType: string;
  region: string;
  status: string;
  submittedAt: string;
}

interface CommandOverviewCampaignRow {
  candidateId: string;
  candidateName: string;
  party: string;
  activeCampaigns: number;
  whatsappSent: number;
  smsSent: number;
  voiceMinutes: number;
  status: string;
}

interface CommandOverviewAiRow {
  id: string;
  name: string;
  party: string;
  aiAccess: boolean;
  allocatedCredits: number;
  usedCredits: number;
  remainingCredits: number;
  activeAiUsers: number;
  allowedAiUsers: number;
}

interface CommandOverviewAuditRow {
  id: string;
  title: string;
  summary: string;
  section: string;
  actor: string;
  actorRole: string;
  timestamp: string;
  nodeId: string;
  severity: "success" | "warning" | "info";
}

interface CommandOverviewData {
  candidateOverview: {
    totalCandidates: number;
    totalEnquiries: number;
    candidates: CommandOverviewCandidate[];
    enquiries: CommandOverviewEnquiry[];
  };
  distributorOverview: {
    total: number;
    active: number;
    pendingRequests: number;
    distributors: CommandOverviewDistributor[];
    requests: CommandOverviewDistRequest[];
  };
  campaignOverview: {
    kpis: {
      totalCampaignsRunning: number;
      whatsappSent: number;
      whatsappDeliveryRate: number;
      smsSent: number;
      smsDeliveryRate: number;
      voiceCallsConnected: number;
      voiceMinutesUsed: number;
    };
    rows: CommandOverviewCampaignRow[];
  };
  aiOverview: {
    totalCreditsAllocated: number;
    creditsUsed: number;
    remainingBalance: number;
    rows: CommandOverviewAiRow[];
  };
  auditLogs: CommandOverviewAuditRow[];
}

interface KaryakartaDrawerItem {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  status: string;
  hasAiSeat: boolean;
  assignedBooths: string[];
}

const EMPTY_OVERVIEW: CommandOverviewData = {
  candidateOverview: { totalCandidates: 0, totalEnquiries: 0, candidates: [], enquiries: [] },
  distributorOverview: { total: 0, active: 0, pendingRequests: 0, distributors: [], requests: [] },
  campaignOverview: {
    kpis: {
      totalCampaignsRunning: 0, whatsappSent: 0, whatsappDeliveryRate: 0,
      smsSent: 0, smsDeliveryRate: 0, voiceCallsConnected: 0, voiceMinutesUsed: 0,
    },
    rows: [],
  },
  aiOverview: { totalCreditsAllocated: 0, creditsUsed: 0, remainingBalance: 0, rows: [] },
  auditLogs: [],
};

interface DashboardCampaignRecord {
  organizationId: string;
  candidateName: string;
  channel: "WHATSAPP" | "SMS" | "AI_VOICE";
  status: string;
  audienceCount: number;
  deliveredCount: number;
  answeredCount: number;
  callDurationSeconds: number;
}

interface DashboardAiPlan {
  id: string;
  candidateName: string;
  party: string;
  hasAiMode: boolean;
  aiCreditsPool: number;
  aiCreditsUsed: number;
  remainingPool: number;
  aiSeatsUsed: number;
  aiSeatsLimit: number;
}

function summarizeCampaigns(
  campaigns: DashboardCampaignRecord[],
  candidates: CommandOverviewCandidate[],
): CommandOverviewData["campaignOverview"] {
  const kpis = { ...EMPTY_OVERVIEW.campaignOverview.kpis };
  const rows = new Map<string, CommandOverviewCampaignRow>();
  const parties = new Map(candidates.map((candidate) => [candidate.id, candidate.party]));
  let whatsappDelivered = 0;
  let smsDelivered = 0;
  let voiceSeconds = 0;
  for (const campaign of campaigns) {
    const row = rows.get(campaign.organizationId) ?? {
      candidateId: campaign.organizationId,
      candidateName: campaign.candidateName,
      party: parties.get(campaign.organizationId) ?? "—",
      activeCampaigns: 0,
      whatsappSent: 0,
      smsSent: 0,
      voiceMinutes: 0,
      status: "—",
    };
    rows.set(campaign.organizationId, row);
    if (campaign.status === "Active") {
      row.activeCampaigns += 1;
      row.status = "Running";
      kpis.totalCampaignsRunning += 1;
    } else if (row.status === "—") {
      row.status = campaign.status;
    }
    if (campaign.channel === "WHATSAPP") {
      row.whatsappSent += campaign.audienceCount;
      kpis.whatsappSent += campaign.audienceCount;
      whatsappDelivered += campaign.deliveredCount;
    } else if (campaign.channel === "SMS") {
      row.smsSent += campaign.audienceCount;
      kpis.smsSent += campaign.audienceCount;
      smsDelivered += campaign.deliveredCount;
    } else {
      const seconds = campaign.answeredCount * campaign.callDurationSeconds;
      row.voiceMinutes += seconds / 60;
      kpis.voiceCallsConnected += campaign.answeredCount;
      voiceSeconds += seconds;
    }
  }
  kpis.whatsappDeliveryRate = kpis.whatsappSent ? Number((100 * whatsappDelivered / kpis.whatsappSent).toFixed(1)) : 0;
  kpis.smsDeliveryRate = kpis.smsSent ? Number((100 * smsDelivered / kpis.smsSent).toFixed(1)) : 0;
  kpis.voiceMinutesUsed = Math.round(voiceSeconds / 60);
  return { kpis, rows: Array.from(rows.values(), (row) => ({ ...row, voiceMinutes: Math.round(row.voiceMinutes) })) };
}

const AUDIT_SECTIONS = [
  "All",
  "Candidates",
  "Enquiries",
  "Distributors",
  "Campaigns",
  "AI",
  "Subscriptions",
  "Security",
] as const;

export function DashboardView({
  candidates,
  distributors,
  enquiries,
  audits,
  onNavigate,
  onReviewed,
  onOpenAddCandidate,
  onOpenCandidateProfile,
}: DashboardViewProps) {
  const ui = useUiText("superadmin");
  const router = useRouter();
  const { toast } = useToast();

  const [overview, setOverview] = useState<CommandOverviewData | null>(null);
  const [loading, setLoading] = useState(!IS_DEV_PREVIEW);
  const [loadError, setLoadError] = useState("");

  // Section 1: Candidate Overview State
  const [candTab, setCandTab] = useState<"candidates" | "enquiries">("candidates");
  const [candSearch, setCandSearch] = useState("");
  const [selectedEnquiryDetail, setSelectedEnquiryDetail] =
    useState<CommandOverviewEnquiry | null>(null);
  const [karyakartaDrawer, setKaryakartaDrawer] = useState<{
    candidateId: string;
    candidateName: string;
    loading: boolean;
    items: KaryakartaDrawerItem[];
  } | null>(null);

  // Section 3: Campaign Channel Filter
  const [campaignChannel, setCampaignChannel] = useState<
    "All" | "WhatsApp" | "SMS" | "Voice"
  >("All");
  const [campaignSearch, setCampaignSearch] = useState("");

  // Section 4: AI Top-up Pool Modal
  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupCreditsInput, setTopupCreditsInput] = useState("500000");

  // Section 5: Audit Log Filters
  const [auditSection, setAuditSection] = useState<string>("All");
  const [auditActor, setAuditActor] = useState<string>("ALL");
  const [auditDateRange, setAuditDateRange] = useState<"TODAY" | "7D" | "ALL" | "CUSTOM">("ALL");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");

  // Fallback builder for IS_DEV_PREVIEW or initial paint
  const fallbackOverview = useMemo<CommandOverviewData>(() => {
    const mappedCands: CommandOverviewCandidate[] = candidates.map((c) => ({
      id: c.id,
      name: c.name,
      party: c.party,
      electionType: c.electionType,
      constituency: c.geography,
      karykartaCount: c.usersUsed,
      accountType: c.accountType,
      status: c.status,
      aiAccess: c.aiAccess,
      allocatedCredits: c.aiAccess ? (c.aiSeats || 5) * 100000 : 0,
      usedCredits: c.aiAccess ? Math.round((c.aiSeats || 5) * 64000) : 0,
      remainingCredits: c.aiAccess ? Math.round((c.aiSeats || 5) * 36000) : 0,
      activeAiUsers: c.aiAccess ? Math.min(c.usersUsed, c.aiSeats || 5) : 0,
      allowedAiUsers: c.aiAccess ? c.aiSeats || 5 : 0,
      activeCampaigns: c.campaignStatus === "Active" ? 3 : 0,
    }));

    const mappedEnq: CommandOverviewEnquiry[] = enquiries.map((e) => ({
      id: e.id,
      source: "REGISTRATION",
      referenceId: e.id,
      candidateName: e.candidateName,
      constituency: e.requestedQuantity,
      enquiryType: e.type,
      summary: e.remarks || e.category,
      status: e.status,
      submittedAt: e.submissionDate,
    }));

    const mappedDist: CommandOverviewDistributor[] = distributors.map((d) => ({
      id: d.id,
      name: d.name,
      region: `${d.city}, ${d.state}`,
      mappedCandidates: d.candidateCount,
      tier: "Gold",
      marginPct: 18,
      status: String(d.status).toUpperCase().includes("ACTIVE") ? "Active" : "Suspended",
    }));

    const totalAlloc = mappedCands.reduce((s, c) => s + c.allocatedCredits, 0);
    const totalUsed = mappedCands.reduce((s, c) => s + c.usedCredits, 0);

    return {
      candidateOverview: {
        totalCandidates: mappedCands.length,
        totalEnquiries: mappedEnq.length,
        candidates: mappedCands,
        enquiries: mappedEnq,
      },
      distributorOverview: {
        total: mappedDist.length,
        active: mappedDist.filter((d) => d.status === "Active").length,
        pendingRequests: 0,
        distributors: mappedDist,
        requests: [],
      },
      campaignOverview: {
        kpis: {
          totalCampaignsRunning: mappedCands.reduce((s, c) => s + c.activeCampaigns, 0),
          whatsappSent: mappedCands.length * 12500,
          whatsappDeliveryRate: 94.2,
          smsSent: mappedCands.length * 5000,
          smsDeliveryRate: 97.1,
          voiceCallsConnected: mappedCands.length * 410,
          voiceMinutesUsed: mappedCands.length * 620,
        },
        rows: mappedCands.map((c) => ({
          candidateId: c.id,
          candidateName: c.name,
          party: c.party,
          activeCampaigns: c.activeCampaigns,
          whatsappSent: 12500,
          smsSent: 5000,
          voiceMinutes: 620,
          status: c.status === "Active" ? "Running" : "Paused",
        })),
      },
      aiOverview: {
        totalCreditsAllocated: totalAlloc,
        creditsUsed: totalUsed,
        remainingBalance: Math.max(0, totalAlloc - totalUsed),
        rows: mappedCands.map((c) => ({
          id: c.id,
          name: c.name,
          party: c.party,
          aiAccess: c.aiAccess,
          allocatedCredits: c.allocatedCredits,
          usedCredits: c.usedCredits,
          remainingCredits: c.remainingCredits,
          activeAiUsers: c.activeAiUsers,
          allowedAiUsers: c.allowedAiUsers,
        })),
      },
      auditLogs: audits.map((a) => ({
        id: a.id,
        title: a.action,
        summary: `${a.module} • ${a.affectedEntity}`,
        section: "Candidates",
        actor: a.actor,
        actorRole: a.role,
        timestamp: a.timestamp,
        nodeId: a.reference,
        severity: a.result === "Failed" ? "warning" : "success",
      })),
    };
  }, [candidates, distributors, enquiries, audits]);

  const loadCommandOverview = useCallback(async () => {
    if (IS_DEV_PREVIEW) {
      setOverview(null);
      setLoadError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const [core, telemetry, ai] = await Promise.allSettled([
        superAdminApi.getCommandOverview(),
        superAdminApi.getCampaignTelemetry(),
        superAdminApi.getAiDashboard(),
      ]);
      const next: CommandOverviewData = { ...EMPTY_OVERVIEW };
      let incomplete = false;
      if (core.status === "fulfilled" && core.value.success && core.value.data?.candidateOverview) {
        next.candidateOverview = core.value.data.candidateOverview;
        next.distributorOverview = core.value.data.distributorOverview;
        next.auditLogs = core.value.data.auditLogs;
        if (core.value.data.commandSummary) {
          Object.assign(next, { commandSummary: core.value.data.commandSummary });
        }
      } else {
        incomplete = true;
      }
      if (telemetry.status === "fulfilled" && telemetry.value.success && Array.isArray(telemetry.value.data?.campaigns)) {
        next.campaignOverview = summarizeCampaigns(telemetry.value.data.campaigns, next.candidateOverview.candidates);
      } else {
        incomplete = true;
      }
      if (ai.status === "fulfilled" && ai.value.success && ai.value.data?.kpis && Array.isArray(ai.value.data?.activePlans)) {
        const { kpis, activePlans } = ai.value.data;
        next.aiOverview = {
          totalCreditsAllocated: kpis.totalCreditsAllocated,
          creditsUsed: kpis.creditsUsed,
          remainingBalance: kpis.remainingPool,
          rows: (activePlans as DashboardAiPlan[]).map((plan) => ({
            id: plan.id,
            name: plan.candidateName,
            party: plan.party,
            aiAccess: plan.hasAiMode,
            allocatedCredits: plan.aiCreditsPool,
            usedCredits: plan.aiCreditsUsed,
            remainingCredits: plan.remainingPool,
            activeAiUsers: plan.aiSeatsUsed,
            allowedAiUsers: plan.aiSeatsLimit,
          })),
        };
      } else {
        incomplete = true;
      }
      setOverview(next);
      if (incomplete) {
        const msg = ui("Some platform overview records could not be loaded.");
        setLoadError(msg);
        toast(msg, "error");
      }
    } catch {
      setOverview(EMPTY_OVERVIEW);
      const msg = ui("Platform overview records could not be loaded.");
      setLoadError(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  useEffect(() => {
    loadCommandOverview();
  }, [loadCommandOverview]);

  const data = IS_DEV_PREVIEW ? fallbackOverview : overview ?? EMPTY_OVERVIEW;

  // Handlers
  const handleManageCandidate = (candidateId: string) => {
    const matched = candidates.find((c) => c.id === candidateId);
    if (matched && onOpenCandidateProfile) {
      onOpenCandidateProfile(matched);
      return;
    }
    router.push(`/super-admin/candidates/${encodeURIComponent(candidateId)}`);
  };

  const handleOpenKaryakartaList = async (candidateId: string, candidateName: string) => {
    setKaryakartaDrawer({
      candidateId,
      candidateName,
      loading: !IS_DEV_PREVIEW,
      items: [],
    });
    if (IS_DEV_PREVIEW) {
      setKaryakartaDrawer({
        candidateId,
        candidateName,
        loading: false,
        items: [
          {
            id: "kar-1",
            name: "Ramesh Patil",
            phone: "+91 98450 12345",
            status: "ACTIVE",
            hasAiSeat: true,
            assignedBooths: ["101", "102"],
          },
          {
            id: "kar-2",
            name: "Sunita Deshmukh",
            phone: "+91 98221 44556",
            status: "ACTIVE",
            hasAiSeat: false,
            assignedBooths: ["103"],
          },
        ],
      });
      return;
    }
    try {
      const res = await superAdminApi.getCandidateKaryakartas(candidateId);
      if (res.success && res.data) {
        setKaryakartaDrawer({
          candidateId,
          candidateName,
          loading: false,
          items: res.data.karyakartas,
        });
      } else {
        setKaryakartaDrawer((prev) => (prev ? { ...prev, loading: false } : null));
      }
    } catch {
      toast(ui("Failed to load Karyakarta roster."), "error");
      setKaryakartaDrawer((prev) => (prev ? { ...prev, loading: false } : null));
    }
  };

  const handleEnquiryDecision = async (
    enq: CommandOverviewEnquiry,
    decision: "approve" | "reject",
  ) => {
    try {
      if (!IS_DEV_PREVIEW) {
        if (enq.source === "SUBSCRIPTION") {
          await apiFetch(`/subscriptions/admin/requests/${enq.id}/decision`, {
            method: "PATCH",
            body: JSON.stringify({
              decision: decision === "approve" ? "APPROVE" : "DECLINE",
              reason: decision === "reject" ? "Declined from Dashboard Overview" : undefined,
            }),
          });
        } else {
          const review = await superAdminApi.handlePendingApproval(enq.id, decision);
          if (!review.success) throw new Error("Unable to confirm approval decision.");
          await onReviewed?.();
        }
      }
      toast(
        ui("Enquiry") + " " + String(enq.referenceId) + " " + String(decision === "approve" ? "approved" : "rejected") + ".",
        decision === "approve" ? "success" : "info",
      );
      loadCommandOverview();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update enquiry.", "error");
    }
  };

  const handleDistributorDecision = async (
    reqItem: CommandOverviewDistRequest,
    action: "APPROVE" | "REJECT",
  ) => {
    try {
      if (!IS_DEV_PREVIEW) {
        await superAdminApi.reviewDistributorApplication(reqItem.id, {
          action,
          reason: action === "REJECT" ? "Rejected during dashboard triage" : undefined,
        });
      }
      toast(
        ui("Distributor application") + " " + String(reqItem.applicationId) + " " + String(action === "APPROVE" ? "approved" : "rejected") + ".",
        action === "APPROVE" ? "success" : "info",
      );
      loadCommandOverview();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Distributor review failed.", "error");
    }
  };

  const handleToggleAiAccess = async (row: CommandOverviewAiRow) => {
    const next = !row.aiAccess;
    try {
      if (!IS_DEV_PREVIEW) {
        await superAdminApi.toggleCandidateAiAccess(row.id, next);
      }
      toast(ui("AI Access") + " " + String(next ? "enabled" : "disabled") + " " + ui("for") + " " + String(row.name) + ".", "success");
      loadCommandOverview();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update AI access.", "error");
    }
  };

  // Filtered Datasets
  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    if (!q) return data.candidateOverview.candidates;
    return data.candidateOverview.candidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.constituency.toLowerCase().includes(q) ||
        c.party.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q),
    );
  }, [data.candidateOverview.candidates, candSearch]);

  const filteredEnquiries = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    if (!q) return data.candidateOverview.enquiries;
    return data.candidateOverview.enquiries.filter(
      (e) =>
        e.candidateName.toLowerCase().includes(q) ||
        e.enquiryType.toLowerCase().includes(q) ||
        e.referenceId.toLowerCase().includes(q),
    );
  }, [data.candidateOverview.enquiries, candSearch]);

  const filteredCampaignRows = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    return data.campaignOverview.rows.filter((r) => {
      const matchesQ =
        !q || r.candidateName.toLowerCase().includes(q) || r.party.toLowerCase().includes(q);
      const matchesChannel =
        campaignChannel === "All" ||
        (campaignChannel === "WhatsApp" && r.whatsappSent >= 0) ||
        (campaignChannel === "SMS" && r.smsSent >= 0) ||
        (campaignChannel === "Voice" && r.voiceMinutes >= 0);
      return matchesQ && matchesChannel;
    });
  }, [data.campaignOverview.rows, campaignSearch, campaignChannel]);

  const uniqueAuditActors = useMemo(() => {
    const actors = new Set<string>();
    data.auditLogs.forEach((l) => {
      if (l.actor) actors.add(l.actor);
    });
    return Array.from(actors);
  }, [data.auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const now = Date.now();
    return data.auditLogs.filter((log) => {
      if (auditSection !== "All" && log.section !== auditSection) return false;
      if (auditActor !== "ALL" && log.actor !== auditActor) return false;
      const logTime = Date.parse(log.timestamp);
      if (!Number.isNaN(logTime)) {
        if (auditDateRange === "TODAY") {
          const todayStr = new Date().toISOString().slice(0, 10);
          if (!log.timestamp.startsWith(todayStr)) return false;
        } else if (auditDateRange === "7D") {
          if (now - logTime > 7 * 86400000) return false;
        } else if (auditDateRange === "CUSTOM") {
          if (customStartDate && log.timestamp.slice(0, 10) < customStartDate) return false;
          if (customEndDate && log.timestamp.slice(0, 10) > customEndDate) return false;
        }
      }
      return true;
    });
  }, [data.auditLogs, auditSection, auditActor, auditDateRange, customStartDate, customEndDate]);

  const handleExportAuditCsv = () => {
    const header = ["Timestamp", "Section", "Event", "Summary", "Operator", "Role", "Node"];
    const rows = filteredAuditLogs.map((l) => [
      l.timestamp,
      l.section,
      l.title,
      l.summary.replace(/"/g, '""'),
      l.actor,
      l.actorRole,
      l.nodeId,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell)}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `indiata-superadmin-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(ui("Exported") + " " + String(filteredAuditLogs.length) + " " + ui("audit entries to CSV."), "success");
  };

  const aiUsedPct =
    data.aiOverview.totalCreditsAllocated > 0
      ? Math.min(
          100,
          Math.round(
            (data.aiOverview.creditsUsed / data.aiOverview.totalCreditsAllocated) * 100,
          ),
        )
      : 0;

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Header */}
      <DashboardHeader
        onOpenAddCandidate={onOpenAddCandidate}
        onNavigateToCandidates={() => onNavigate("all-candidates")}
        onExportSummary={handleExportAuditCsv}
      />

      {loadError && !loading && (
        <div role="alert" className="px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadCommandOverview()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
          >
            {ui("Retry")}
          </button>
        </div>
      )}

      {/* Page 1: Platform Command Dashboard (Candidate Footprint + Distributors/Subscriptions/Enquiries Pipeline) */}
      <PlatformCommandSummary
        commandSummary={
          (data as CommandOverviewData & { commandSummary?: PlatformCommandSummaryData })
            .commandSummary
        }
        candidateOverview={data.candidateOverview}
        distributorOverview={data.distributorOverview}
        candidates={candidates}
        distributors={distributors}
        enquiries={enquiries}
        loading={loading}
        onOpenAddCandidate={onOpenAddCandidate}
        onNavigate={onNavigate}
      />

      {/* ================================================================
          SECTION 1: CANDIDATE OVERVIEW (Tabbed Card)
          ================================================================ */}
      <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#2087FE] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
              <Users className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("Candidate Overview")}
              </h2>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                {ui("Active roster, karykarta counts, and pending enquiries")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center bg-[#F3F8FD] dark:bg-[#072439] p-1 rounded-xl border border-[#ACB9D1]/60 dark:border-[#0e3554]">
              <button
                type="button"
                onClick={() => setCandTab("candidates")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  candTab === "candidates"
                    ? "bg-[#2087FE] text-white shadow-xs"
                    : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                {ui("All Candidates (")}{data.candidateOverview.totalCandidates})
              </button>
              <button
                type="button"
                onClick={() => setCandTab("enquiries")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  candTab === "enquiries"
                    ? "bg-[#2087FE] text-white shadow-xs"
                    : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                {ui("All Enquiries (")}{data.candidateOverview.totalEnquiries})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#717785] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={candSearch}
                onChange={(e) => setCandSearch(e.target.value)}
                placeholder={ui("Search candidate name, constituency, or ID...")}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] text-xs text-[#010627] dark:text-[#F5F6F6] focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
              />
            </div>

            <button
              type="button"
              onClick={loadCommandOverview}
              disabled={loading}
              className="p-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] text-[#717785] hover:text-[#2087FE] hover:bg-[#F3F8FD] dark:hover:bg-[#072439] transition cursor-pointer"
              title={ui("Refresh overview")}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {candTab === "candidates" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                  <th className="py-3 px-4">{ui("Candidate")}</th>
                  <th className="py-3 px-3">{ui("Constituency / Area")}</th>
                  <th className="py-3 px-3">{ui("Karykarta Count")}</th>
                  <th className="py-3 px-3">{ui("Account Type / Status")}</th>
                  <th className="py-3 px-4 text-right">{ui("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
                {filteredCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#717785] dark:text-[#94A3B8]">
                      {ui("No candidates match your search.")}
                    </td>
                  </tr>
                ) : (
                  filteredCandidates.slice(0, 8).map((c) => (
                    <tr
                      key={c.id}
                      className="hover:bg-[#F3F8FD]/60 dark:hover:bg-[#072439]/60 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#010627] dark:text-[#F5F6F6] text-[13px]">
                          {c.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-[11px] text-[#717785] dark:text-[#94A3B8]">
                            {c.party}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-[#38BDF8] border border-blue-200/80 dark:border-blue-800/60">
                            {c.electionType}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#010627] dark:text-[#F5F6F6] font-medium">
                        {c.constituency}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleOpenKaryakartaList(c.id, c.name)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#E0EDFE] dark:bg-[#0D79FD]/20 text-[#1D4ED8] dark:text-[#38BDF8] hover:bg-[#2087FE] hover:text-white transition cursor-pointer"
                        >
                          <Users className="w-3 h-3" />
                          <span>{c.karykartaCount} {ui("Karykartas")}</span>
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                              c.accountType === "Sale"
                                ? "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60"
                                : "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                            }`}
                          >
                            {c.accountType}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                c.status === "Active" ? "bg-[#12CF94]" : "bg-slate-400"
                              }`}
                            />
                            <span
                              className={
                                c.status === "Active"
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-slate-500 dark:text-slate-400"
                              }
                            >
                              {c.status}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleManageCandidate(c.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#2087FE] hover:bg-[#1A77E8] text-white text-xs font-bold shadow-2xs transition cursor-pointer"
                        >
                          {ui("Manage")}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="px-4 py-2.5 border-t border-[#F1F5F9] dark:border-[#0e3554] flex items-center justify-between text-[11.5px] text-[#717785] dark:text-[#94A3B8]">
              <span>
                {ui("Showing")} {Math.min(filteredCandidates.length, 8)} {ui("of")} {filteredCandidates.length} {ui("candidates")}
              </span>
              <button
                type="button"
                onClick={() => onNavigate("all-candidates")}
                className="font-bold text-[#2087FE] hover:underline cursor-pointer"
              >
                {ui("View All Candidates →")}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                  <th className="py-3 px-4">{ui("Reference / Candidate")}</th>
                  <th className="py-3 px-3">{ui("Enquiry Type")}</th>
                  <th className="py-3 px-3">{ui("Summary")}</th>
                  <th className="py-3 px-3">{ui("Status")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
                {filteredEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#717785]">
                      {ui("No pending candidate enquiries found.")}
                    </td>
                  </tr>
                ) : (
                  filteredEnquiries.slice(0, 8).map((enq) => (
                    <tr
                      key={enq.id}
                      className="hover:bg-[#F3F8FD]/60 dark:hover:bg-[#072439]/60 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#010627] dark:text-[#F5F6F6]">
                          {enq.candidateName}
                        </div>
                        <div className="text-[11px] font-mono text-[#2087FE]">
                          {enq.referenceId} • {enq.constituency}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#010627] dark:text-[#F5F6F6]">
                        {enq.enquiryType}
                      </td>
                      <td className="py-3 px-3 text-[#717785] dark:text-[#94A3B8] max-w-xs truncate">
                        {enq.summary}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                            enq.status === "Approved"
                              ? "bg-emerald-100 text-emerald-700"
                              : enq.status === "Rejected"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {enq.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedEnquiryDetail(enq)}
                          className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[11px] font-semibold hover:bg-[#F3F8FD] dark:hover:bg-[#072439] cursor-pointer"
                        >
                          {ui("View Details")}
                        </button>
                        {enq.status === "Pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEnquiryDecision(enq, "approve")}
                              className="px-2.5 py-1 rounded-lg bg-[#12CF94] hover:bg-[#0FB883] text-white text-[11px] font-bold cursor-pointer"
                            >
                              {ui("Approve")}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEnquiryDecision(enq, "reject")}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold cursor-pointer"
                            >
                              {ui("Reject")}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ================================================================
          SECTION 2: DISTRIBUTOR OVERVIEW (Two-Column Split Card)
          ================================================================ */}
      <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Briefcase className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("Distributor Overview")}
              </h2>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                {ui("Regional partner network and incoming KYC approval requests")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#072439] text-[#010627] dark:text-[#F5F6F6]">
              {ui("Total:")} {data.distributorOverview.total}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
              {ui("Active:")} {data.distributorOverview.active}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
              {ui("Pending Requests:")} {data.distributorOverview.pendingRequests}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#F1F5F9] dark:divide-[#0e3554]">
          {/* Left Panel: All Distributors */}
          <div className="lg:col-span-7 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#717785] dark:text-[#94A3B8]">
                {ui("All Distributors")}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("all-distributors")}
                className="text-xs font-bold text-[#2087FE] hover:underline cursor-pointer"
              >
                {ui("Directory →")}
              </button>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10.5px] uppercase text-[#717785] dark:text-[#94A3B8] border-b border-[#E2E8F0] dark:border-[#0e3554]">
                    <th className="py-2 pr-3">{ui("Distributor Name")}</th>
                    <th className="py-2 px-2">{ui("Region")}</th>
                    <th className="py-2 px-2">{ui("Mapped Candidates")}</th>
                    <th className="py-2 px-2">{ui("Tier / Margin")}</th>
                    <th className="py-2 pl-2 text-right">{ui("Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
                  {data.distributorOverview.distributors.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#717785]">
                        {ui("No active distributors registered yet.")}
                      </td>
                    </tr>
                  ) : (
                    data.distributorOverview.distributors.map((d) => (
                      <tr key={d.id} className="hover:bg-[#F3F8FD]/50 dark:hover:bg-[#072439]/50">
                        <td className="py-2.5 pr-3 font-bold text-[#010627] dark:text-[#F5F6F6]">
                          {d.name}
                        </td>
                        <td className="py-2.5 px-2 text-[#717785] dark:text-[#94A3B8]">
                          {d.region}
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-[#010627] dark:text-[#F5F6F6]">
                          {d.mappedCandidates} {ui("Candidates")}
                        </td>
                        <td className="py-2.5 px-2 text-[#010627] dark:text-[#F5F6F6]">
                          {d.tier} • {d.marginPct}%
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              d.status === "Active"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {d.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Panel: Distributor Approval Requests */}
          <div className="lg:col-span-5 p-4 space-y-3 bg-[#F8FAFC]/60 dark:bg-[#072439]/30">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#717785] dark:text-[#94A3B8]">
                {ui("Distributor Approval Requests")}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("distributor-requests")}
                className="text-xs font-bold text-[#2087FE] hover:underline cursor-pointer"
              >
                {ui("Open Queue →")}
              </button>
            </div>
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {data.distributorOverview.requests.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#717785] dark:text-[#94A3B8] border border-dashed border-[#ACB9D1] dark:border-[#0e3554] rounded-xl">
                  {ui("All distributor KYC applications have been reviewed.")}
                </div>
              ) : (
                data.distributorOverview.requests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs text-[#010627] dark:text-[#F5F6F6]">
                          {req.name}
                        </div>
                        <div className="text-[11px] text-[#717785] dark:text-[#94A3B8]">
                          {req.requestType} • {req.region}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                        {req.applicationId}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate("distributor-requests")}
                        className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[11px] font-semibold hover:bg-[#F3F8FD] dark:hover:bg-[#072439] cursor-pointer"
                      >
                        {ui("Review KYC")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDistributorDecision(req, "APPROVE")}
                        className="px-2.5 py-1 rounded-lg bg-[#2087FE] hover:bg-[#1A77E8] text-white text-[11px] font-bold cursor-pointer"
                      >
                        {ui("Approve")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDistributorDecision(req, "REJECT")}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold cursor-pointer"
                      >
                        {ui("Reject")}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 3: ALL CAMPAIGN DASHBOARD (System-Wide)
          ================================================================ */}
      <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Megaphone className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("All Campaign Dashboard")}
              </h2>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                {ui("System-wide outreach telemetry across WhatsApp, SMS, and AI Voice Calling")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("campaigns-overview")}
            className="text-xs font-bold text-[#2087FE] hover:underline self-start lg:self-center cursor-pointer"
          >
            {ui("View Full Campaign Telemetry →")}
          </button>
        </div>

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-[#F8FAFC]/80 dark:bg-[#072439]/40 border-b border-[#F1F5F9] dark:border-[#0e3554]">
          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554]">
            <div className="text-[11px] font-semibold text-[#717785] dark:text-[#94A3B8]">
              {ui("Total Campaigns Running")}
            </div>
            <div className="text-xl font-extrabold text-[#010627] dark:text-[#F5F6F6] mt-1">
              {data.campaignOverview.kpis.totalCampaignsRunning}
            </div>
            <div className="text-[11px] text-[#2087FE] font-semibold mt-0.5">
              {ui("Active across all candidates")}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#717785] dark:text-[#94A3B8]">
              <span>{ui("WhatsApp")}</span>
              <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="text-xl font-extrabold text-[#010627] dark:text-[#F5F6F6] mt-1">
              {data.campaignOverview.kpis.whatsappSent.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              {data.campaignOverview.kpis.whatsappDeliveryRate}{ui("% delivered rate")}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#717785] dark:text-[#94A3B8]">
              <span>{ui("SMS")}</span>
              <Send className="w-3.5 h-3.5 text-blue-500" />
            </div>
            <div className="text-xl font-extrabold text-[#010627] dark:text-[#F5F6F6] mt-1">
              {data.campaignOverview.kpis.smsSent.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-blue-600 font-semibold mt-0.5">
              {data.campaignOverview.kpis.smsDeliveryRate}{ui("% delivered rate")}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554]">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#717785] dark:text-[#94A3B8]">
              <span>{ui("Voice Calls")}</span>
              <PhoneCall className="w-3.5 h-3.5 text-purple-500" />
            </div>
            <div className="text-xl font-extrabold text-[#010627] dark:text-[#F5F6F6] mt-1">
              {data.campaignOverview.kpis.voiceMinutesUsed.toLocaleString("en-IN")} {ui("mins")}
            </div>
            <div className="text-[11px] text-purple-600 font-semibold mt-0.5">
              {data.campaignOverview.kpis.voiceCallsConnected.toLocaleString("en-IN")} {ui("calls connected")}
            </div>
          </div>
        </div>

        {/* Channel Filter & Search */}
        <div className="p-4 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(["All", "WhatsApp", "SMS", "Voice"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setCampaignChannel(ch)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  campaignChannel === ch
                    ? "bg-[#2087FE] text-white"
                    : "bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                {ch}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#717785] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={campaignSearch}
              onChange={(e) => setCampaignSearch(e.target.value)}
              placeholder={ui("Filter candidate campaigns...")}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                <th className="py-3 px-4">{ui("Candidate")}</th>
                <th className="py-3 px-3">{ui("Active Campaigns")}</th>
                {(campaignChannel === "All" || campaignChannel === "WhatsApp") && (
                  <th className="py-3 px-3">{ui("WhatsApp (Sent)")}</th>
                )}
                {(campaignChannel === "All" || campaignChannel === "SMS") && (
                  <th className="py-3 px-3">{ui("SMS (Sent)")}</th>
                )}
                {(campaignChannel === "All" || campaignChannel === "Voice") && (
                  <th className="py-3 px-3">{ui("Voice Calls (Minutes)")}</th>
                )}
                <th className="py-3 px-4 text-right">{ui("Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
              {filteredCampaignRows.slice(0, 6).map((row) => (
                <tr key={row.candidateId} className="hover:bg-[#F3F8FD]/60 dark:hover:bg-[#072439]/60">
                  <td className="py-3 px-4 font-bold text-[#010627] dark:text-[#F5F6F6]">
                    {row.candidateName}
                    <div className="text-[11px] font-normal text-[#717785]">{row.party}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold">{row.activeCampaigns}</td>
                  {(campaignChannel === "All" || campaignChannel === "WhatsApp") && (
                    <td className="py-3 px-3 font-mono">{row.whatsappSent.toLocaleString("en-IN")}</td>
                  )}
                  {(campaignChannel === "All" || campaignChannel === "SMS") && (
                    <td className="py-3 px-3 font-mono">{row.smsSent.toLocaleString("en-IN")}</td>
                  )}
                  {(campaignChannel === "All" || campaignChannel === "Voice") && (
                    <td className="py-3 px-3 font-mono">{row.voiceMinutes.toLocaleString("en-IN")} {ui("min")}</td>
                  )}
                  <td className="py-3 px-4 text-right">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                        row.status === "Running"
                          ? "bg-emerald-100 text-emerald-700"
                          : row.status === "Ready"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================================================================
          SECTION 4: AI OVERVIEW (Credits & Usage)
          ================================================================ */}
      <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Bot className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("AI Overview (Credits & Usage)")}
              </h2>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                {ui("System-wide AI credit allocation, utilization, and per-candidate access control")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTopupModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2087FE] hover:bg-[#1A77E8] text-white text-xs font-bold shadow-xs transition cursor-pointer self-start sm:self-center"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Top-up Pool")}</span>
          </button>
        </div>

        {/* 3 Compact Meters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-[#F8FAFC]/80 dark:bg-[#072439]/40 border-b border-[#F1F5F9] dark:border-[#0e3554]">
          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#717785]">{ui("Total Credits Allocated")}</span>
              <Sparkles className="w-3.5 h-3.5 text-purple-500" />
            </div>
            <div className="text-lg font-extrabold text-[#010627] dark:text-[#F5F6F6]">
              {data.aiOverview.totalCreditsAllocated.toLocaleString("en-IN")} {ui("Cr")}
            </div>
            <div className="h-1.5 rounded-full bg-purple-100 dark:bg-purple-950 overflow-hidden">
              <div className="h-full bg-purple-600 rounded-full w-full" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#717785]">{ui("Credits Used")}</span>
              <span className="font-bold text-[#2087FE]">{aiUsedPct}{ui("% consumed")}</span>
            </div>
            <div className="text-lg font-extrabold text-[#010627] dark:text-[#F5F6F6]">
              {data.aiOverview.creditsUsed.toLocaleString("en-IN")} {ui("Cr")}
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#011A2D] overflow-hidden">
              <div
                className="h-full bg-[#2087FE] rounded-full transition-all"
                style={{ width: `${aiUsedPct}%` }}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#717785]">{ui("Remaining Balance")}</span>
              <span className="font-bold text-emerald-600">{ui("Available")}</span>
            </div>
            <div className="text-lg font-extrabold text-emerald-600">
              {data.aiOverview.remainingBalance.toLocaleString("en-IN")} {ui("Cr")}
            </div>
            <div className="h-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950 overflow-hidden">
              <div
                className="h-full bg-[#12CF94] rounded-full transition-all"
                style={{ width: `${Math.max(0, 100 - aiUsedPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Candidate-Wise AI Usage Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                <th className="py-3 px-4">{ui("Candidate")}</th>
                <th className="py-3 px-3">{ui("AI Access")}</th>
                <th className="py-3 px-3">{ui("Allocated Credits")}</th>
                <th className="py-3 px-3">{ui("Used Credits")}</th>
                <th className="py-3 px-3">{ui("Remaining")}</th>
                <th className="py-3 px-4 text-right">{ui("Active AI Users")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
              {data.aiOverview.rows.slice(0, 6).map((row) => {
                const pct =
                  row.allocatedCredits > 0
                    ? Math.min(100, Math.round((row.usedCredits / row.allocatedCredits) * 100))
                    : 0;
                return (
                  <tr key={row.id} className="hover:bg-[#F3F8FD]/60 dark:hover:bg-[#072439]/60">
                    <td className="py-3 px-4 font-bold text-[#010627] dark:text-[#F5F6F6]">
                      {row.name}
                      <div className="text-[11px] font-normal text-[#717785]">{row.party}</div>
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleAiAccess(row)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                          row.aiAccess
                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {row.aiAccess ? ui("Enabled") : ui("Disabled")}
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {row.allocatedCredits.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-1.5 rounded-full bg-slate-100 dark:bg-[#011A2D] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct > 85 ? "bg-amber-500" : "bg-[#2087FE]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px]">
                          {row.usedCredits.toLocaleString("en-IN")} ({pct}%)
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.remainingCredits.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 px-4 text-right font-bold">
                      {row.activeAiUsers} / {row.allowedAiUsers}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ================================================================
          SECTION 5: FULL AUDIT LOG OVERVIEW (Clickable Filters)
          ================================================================ */}
      <section className="bg-white dark:bg-[#062237] rounded-2xl border border-[#E2E8F0] dark:border-[#0e3554] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] dark:border-[#0e3554] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#072439] text-[#010627] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
              <FileText className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#010627] dark:text-[#F5F6F6]">
                  {ui("Full Audit Log")}
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {ui("Live Sync")}
                </span>
              </div>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                {ui("Click any section tag or operator name to filter the system-wide audit trail")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] text-xs font-bold text-[#010627] dark:text-[#F5F6F6] hover:bg-[#F3F8FD] dark:hover:bg-[#072439] transition cursor-pointer self-start sm:self-center"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{ui("Export Log (CSV)")}</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="p-4 border-b border-[#F1F5F9] dark:border-[#0e3554] bg-[#F8FAFC]/80 dark:bg-[#072439]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {AUDIT_SECTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setAuditSection(sec)}
                className={`px-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  auditSection === sec
                    ? "bg-[#2087FE] text-white shadow-2xs"
                    : "bg-white dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0e3554] text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                {sec}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={auditActor}
              onChange={(e) => setAuditActor(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs font-medium"
            >
              <option value="ALL">{ui("All Users")}</option>
              {uniqueAuditActors.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>

            <select
              value={auditDateRange}
              onChange={(e) =>
                setAuditDateRange(e.target.value as "TODAY" | "7D" | "ALL" | "CUSTOM")
              }
              className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs font-medium"
            >
              <option value="ALL">{ui("All Dates")}</option>
              <option value="TODAY">{ui("Today")}</option>
              <option value="7D">{ui("Last 7 Days")}</option>
              <option value="CUSTOM">{ui("Custom Range")}</option>
            </select>

            {auditDateRange === "CUSTOM" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs"
                />
                <span>{ui("to")}</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Log Rows */}
        <div className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554] max-h-80 overflow-y-auto">
          {filteredAuditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#717785] dark:text-[#94A3B8]">
              {ui("No audit log entries match the selected filters.")}
            </div>
          ) : (
            filteredAuditLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F3F8FD]/50 dark:hover:bg-[#072439]/50 transition-colors text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                      log.severity === "warning"
                        ? "bg-[#FC7C36]"
                        : log.severity === "success"
                        ? "bg-[#12CF94]"
                        : "bg-[#2087FE]"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setAuditSection(log.section)}
                        className="px-2 py-0.5 rounded-md text-[10.5px] font-bold bg-[#E0EDFE] dark:bg-[#0D79FD]/20 text-[#2087FE] dark:text-[#38BDF8] hover:bg-[#2087FE] hover:text-white transition cursor-pointer"
                        title={`Filter logs by ${log.section}`}
                      >
                        {log.section}
                      </button>
                      <span className="font-bold text-[#010627] dark:text-[#F5F6F6]">
                        {log.title}
                      </span>
                      <span className="text-[#717785] dark:text-[#94A3B8] truncate">
                        {log.summary}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-[#717785] dark:text-[#94A3B8] shrink-0 font-mono">
                  <button
                    type="button"
                    onClick={() => setAuditActor(log.actor)}
                    className="font-sans font-semibold text-[#2087FE] hover:underline cursor-pointer"
                    title={`Filter logs by ${log.actor}`}
                  >
                    {log.actor}
                  </button>
                  <span>•</span>
                  <span>{log.timestamp.slice(0, 16).replace("T", " ")}</span>
                  <span>•</span>
                  <span>{log.nodeId}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ================================================================
          KARYAKARTA ROSTER DRAWER (Triggered from Candidate Overview)
          ================================================================ */}
      {karyakartaDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-lg bg-white dark:bg-[#062237] h-full shadow-2xl border-l border-[#ACB9D1] dark:border-[#0e3554] flex flex-col">
            <div className="p-5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#010627] dark:text-[#F5F6F6]">
                  {ui("Karyakarta Roster —")} {karyakartaDrawer.candidateName}
                </h3>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8]">
                  {ui("Field workers mapped under this candidate workspace")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKaryakartaDrawer(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#072439] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {karyakartaDrawer.loading ? (
                <div className="py-12 text-center text-xs text-[#717785]">
                  {ui("Loading candidate Karyakartas...")}
                </div>
              ) : karyakartaDrawer.items.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#717785]">
                  {ui("No Karyakartas added under this candidate yet.")}
                </div>
              ) : (
                karyakartaDrawer.items.map((k) => (
                  <div
                    key={k.id}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#072439] flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-xs text-[#010627] dark:text-[#F5F6F6]">
                        {k.name}
                      </div>
                      <div className="text-[11px] text-[#717785] font-mono mt-0.5">
                        {k.phone}
                        {k.assignedBooths.length > 0
                          ? ` • Booths: ${k.assignedBooths.join(", ")}`
                          : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {k.hasAiSeat && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
                          {ui("AI Seat")}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          k.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {k.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-[#E2E8F0] dark:border-[#0e3554] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const cid = karyakartaDrawer.candidateId;
                  setKaryakartaDrawer(null);
                  handleManageCandidate(cid);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-[#1A77E8] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{ui("Open Full Candidate Control Panel")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          ENQUIRY DETAILS MODAL
          ================================================================ */}
      {selectedEnquiryDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("Enquiry Details (")}{selectedEnquiryDetail.referenceId})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedEnquiryDetail(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#072439] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#F1F5F9] dark:border-[#0e3554]">
                <span className="text-[#717785]">{ui("Candidate")}</span>
                <span className="font-bold">{selectedEnquiryDetail.candidateName}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#F1F5F9] dark:border-[#0e3554]">
                <span className="text-[#717785]">{ui("Constituency")}</span>
                <span className="font-semibold">{selectedEnquiryDetail.constituency}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#F1F5F9] dark:border-[#0e3554]">
                <span className="text-[#717785]">{ui("Type")}</span>
                <span className="font-semibold">{selectedEnquiryDetail.enquiryType}</span>
              </div>
              <div className="py-1.5">
                <span className="text-[#717785] block mb-1">{ui("Summary")}</span>
                <p className="p-2.5 rounded-lg bg-[#F3F8FD] dark:bg-[#072439] text-[#010627] dark:text-[#F5F6F6]">
                  {selectedEnquiryDetail.summary}
                </p>
              </div>
            </div>
            {selectedEnquiryDetail.status === "Pending" && (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEnquiryDetail;
                    setSelectedEnquiryDetail(null);
                    handleEnquiryDecision(target, "reject");
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" /> {ui("Reject")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEnquiryDetail;
                    setSelectedEnquiryDetail(null);
                    handleEnquiryDecision(target, "approve");
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#12CF94] text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> {ui("Approve")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          AI TOP-UP POOL MODAL
          ================================================================ */}
      {topupModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("Top-up System AI Credit Pool")}
              </h3>
              <button
                type="button"
                onClick={() => setTopupModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#072439] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="font-semibold text-[#010627] dark:text-[#F5F6F6] block">
                {ui("Additional Credits to Allocate")}
              </label>
              <input
                type="number"
                min={10000}
                step={50000}
                value={topupCreditsInput}
                onChange={(e) => setTopupCreditsInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopupModalOpen(false)}
                className="px-3 py-1.5 rounded-xl border border-[#ACB9D1] text-xs font-bold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  toast(
                    ui("Pool top-up of") + " " + String(Number(topupCreditsInput || 0).toLocaleString("en-IN")) + " " + ui("credits queued. Open AI Governance to assign to candidates."),
                    "success",
                  );
                  setTopupModalOpen(false);
                  onNavigate("ai-dashboard");
                }}
                className="px-4 py-1.5 rounded-xl bg-[#2087FE] text-white text-xs font-bold cursor-pointer"
              >
                {ui("Proceed to AI Pool")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
