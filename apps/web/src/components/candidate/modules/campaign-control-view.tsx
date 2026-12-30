"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Megaphone,
  CreditCard,
  MessageSquare,
  Mail,
  Headphones,
  Plus,
  Search,
  Pause,
  Play,
  X,
  ChevronRight,
  TrendingUp,
  Layers,
  User,
  ShieldCheck,
  MapPin,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import {
  ChannelWorkspacePanel,
  type ChannelSubView,
  type WorkspaceChannel,
} from "./campaigns/channel-workspace-panel";
import {
  COMBO_PLANS,
  TOPUP_SLABS,
  QUOTA_UPDATED_EVENT,
  formatQuotaBreakdown,
  loadChannelRates,
  loadQuotaBalances,
  loadQuotaRequests,
  submitCandidateQuotaRequest,
  type ConfigurableChannelRates,
  type QuotaRequestRecord,
} from "@/lib/quota-requests";

export type CampaignChannel = "WHATSAPP" | "SMS" | "AI_VOICE" | "BULK";
export type CampaignStatus = "RUNNING" | "SCHEDULED" | "COMPLETED" | "PAUSED" | "DRAFT";

export interface CampaignRecord {
  id: string;
  name: string;
  channel: CampaignChannel;
  campaignType: string;
  targetAudience: string;
  recipientCount: number;
  deliveredCount?: number;
  readCount?: number;
  answeredCount?: number;
  failedCount?: number;
  callDurationSeconds?: number;
  status: CampaignStatus;
  scheduledTime: string;
  createdDate: string;
  messageTemplate: string;
  estimatedCostCredits: number;
  booths?: number[];
  language?: string;
  voiceModel?: string;
}

export interface ChannelCredits {
  whatsapp: number;
  sms: number;
  voice: number;
  totalBalanceInr: number;
}

export interface AutomationTrigger {
  id: string;
  name: string;
  campaignType: string;
  channel: CampaignChannel;
  trigger: string;
  audience: string;
  lastExecution: string;
  nextExecution: string;
  status: "ACTIVE" | "PAUSED";
  sentToday: number;
  failedCount: number;
  templateSnippet: string;
}

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  channel: CampaignChannel;
  status: "APPROVED" | "PENDING";
  content: string;
  variables: string[];
}

export interface VoterResponseItem {
  id: string;
  voterName: string;
  mobile: string;
  campaign: string;
  channel: CampaignChannel;
  messageReceived: string;
  receivedDate: string;
  responseStatus: "NEW" | "ACTIONED";
  callDuration?: string;
  summary?: string;
}

export const SEED_CAMPAIGNS: CampaignRecord[] = [
  {
    id: "cmp-01",
    name: "Voter Slip Broadcast - Booths 101 to 105",
    channel: "WHATSAPP",
    campaignType: "Voter Slip Sharing",
    targetAudience: "Verified Supporters & Neutrals in Kothrud (Booths 101-105)",
    recipientCount: 4500,
    deliveredCount: 4320,
    readCount: 3890,
    failedCount: 180,
    status: "RUNNING",
    scheduledTime: "2024-04-18 09:00 AM",
    createdDate: "2024-04-17",
    messageTemplate:
      "Namaskar {Name} ji! Here is your official voter slip for Booth #{Booth}. Vote for change and development on Election Day!",
    estimatedCostCredits: 4500,
    booths: [101, 102, 103, 104, 105],
  },
  {
    id: "cmp-02",
    name: "Youth First-Time Voter Drive",
    channel: "SMS",
    campaignType: "Voting Information",
    targetAudience: "Voters aged 18-24 across all Prabhaags",
    recipientCount: 8200,
    deliveredCount: 7950,
    readCount: 7100,
    failedCount: 250,
    status: "COMPLETED",
    scheduledTime: "2024-04-16 06:00 PM",
    createdDate: "2024-04-15",
    messageTemplate:
      "Your vote shapes Pune's future! Check your polling center online at INDIATA Portal or contact our helpline at 1800-INDIATA.",
    estimatedCostCredits: 8200,
  },
  {
    id: "cmp-03",
    name: "Candidate Audio Message by Adv. Vikram Patil",
    channel: "AI_VOICE",
    campaignType: "General Announcement",
    targetAudience: "Senior Citizens & Women Beneficiaries",
    recipientCount: 12000,
    deliveredCount: 10450,
    readCount: 8900,
    answeredCount: 9680,
    callDurationSeconds: 42,
    failedCount: 1550,
    status: "SCHEDULED",
    scheduledTime: "2024-04-20 10:00 AM",
    createdDate: "2024-04-18",
    messageTemplate:
      "Personal voice message highlighting Ladki Bahin assistance, healthcare expansion, and metro line extensions in Pune.",
    estimatedCostCredits: 24000,
    language: "Marathi (Pune dialect)",
    voiceModel: "Adv. Vikram Patil (AI Cloned HD)",
  },
  {
    id: "cmp-04",
    name: "Booth Turnout Surge Reminder",
    channel: "BULK",
    campaignType: "Election Day Reminder",
    targetAudience: "Booths 103, 105, 108 (Identified Swing Zones)",
    recipientCount: 3500,
    deliveredCount: 0,
    readCount: 0,
    failedCount: 0,
    status: "DRAFT",
    scheduledTime: "2024-04-22 07:00 AM",
    createdDate: "2024-04-18",
    messageTemplate:
      "Voting has begun! Polls close at 6 PM. Transport assistance available from booth karyakartas.",
    estimatedCostCredits: 3500,
    booths: [103, 105, 108],
  },
  {
    id: "cmp-05",
    name: "Shiv Jayanti Greetings Broadcast",
    channel: "WHATSAPP",
    campaignType: "Festival / Holiday Greetings",
    targetAudience: "All Verified WhatsApp Contacts (Prabhaag 12)",
    recipientCount: 15400,
    deliveredCount: 15120,
    readCount: 14200,
    failedCount: 280,
    status: "COMPLETED",
    scheduledTime: "2024-02-19 08:00 AM",
    createdDate: "2024-02-18",
    messageTemplate:
      "Jai Bhavani, Jai Shivaji! Heartiest wishes on Chhatrapati Shivaji Maharaj Jayanti from Adv. Vikram Patil & Family.",
    estimatedCostCredits: 15400,
  },
  {
    id: "cmp-06",
    name: "Senior Citizen Wheelchair Van Coordination",
    channel: "AI_VOICE",
    campaignType: "Volunteer / Worker Communication",
    targetAudience: "Voters 65+ with Wheelchair Assistance Flag",
    recipientCount: 1420,
    deliveredCount: 1380,
    readCount: 1300,
    answeredCount: 1310,
    callDurationSeconds: 35,
    failedCount: 40,
    status: "SCHEDULED",
    scheduledTime: "2024-04-21 04:00 PM",
    createdDate: "2024-04-18",
    messageTemplate:
      "Namaskar! Wheelchair transport van has been scheduled for your household tomorrow at 9 AM for Booth 101.",
    estimatedCostCredits: 2840,
    language: "Marathi",
    voiceModel: "Karyakarta Voice Agent",
  },
];

export const SEED_TEMPLATES: TemplateItem[] = [
  {
    id: "tpl-wa-01",
    name: "Voter Information Slip with QR & Map Link",
    category: "Election Communication",
    channel: "WHATSAPP",
    status: "APPROVED",
    content:
      "Namaskar {Voter Name} ji, your voting booth is {Booth Number} at {Polling Station}. Tap here to download digital voter slip.",
    variables: ["{Voter Name}", "{Booth Number}", "{Polling Station}"],
  },
  {
    id: "tpl-wa-02",
    name: "Official Birthday Greetings & Good Health Wishes",
    category: "Birthday",
    channel: "WHATSAPP",
    status: "APPROVED",
    content:
      "Happy Birthday, {Voter Name} ji! Wishing you health, peace and happiness ahead. Warm regards, Adv. Vikram Patil & Family.",
    variables: ["{Voter Name}"],
  },
  {
    id: "tpl-sms-01",
    name: "Election Day Morning Turnout Push",
    category: "Reminder",
    channel: "SMS",
    status: "APPROVED",
    content:
      "Voting has begun! Cast your vote at Booth #{Booth Number}. Free transport helpline: 1800-INDIATA.",
    variables: ["{Booth Number}"],
  },
  {
    id: "tpl-voice-01",
    name: "Candidate Audio Broadcast - Healthcare & Metro",
    category: "Announcement",
    channel: "AI_VOICE",
    status: "APPROVED",
    content:
      "Namaskar, mi Adv. Vikram Patil bolat ahe. Kasba Peth chya sarvangin vikasasathi aple aashirwad dya.",
    variables: ["{Candidate Name}"],
  },
];

export function CampaignControlView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();

  // Navigation Tabs (preserve sub-view state independently per channel)
  const [activeTab, setActiveTab] = useState<"OVERVIEW" | "WHATSAPP" | "SMS" | "AI_VOICE" | "BILLING">("OVERVIEW");
  const [channelSubViewMap, setChannelSubViewMap] = useState<
    Record<WorkspaceChannel, ChannelSubView>
  >({
    WHATSAPP: "DASHBOARD",
    SMS: "DASHBOARD",
    AI_VOICE: "DASHBOARD",
  });

  // Balances & Quota Request Workflow State
  const [credits, setCredits] = useState<ChannelCredits>({
    whatsapp: 142500,
    sms: 88200,
    voice: 24000,
    totalBalanceInr: 42500,
  });
  const [channelRates, setChannelRates] = useState<ConfigurableChannelRates>(loadChannelRates);
  const [quotaRequests, setQuotaRequests] = useState<QuotaRequestRecord[]>([]);

  // Individual channel slab selections
  const [waTopUpSlab, setWaTopUpSlab] = useState<number>(10000);
  const [smsTopUpSlab, setSmsTopUpSlab] = useState<number>(10000);
  const [voiceTopUpSlab, setVoiceTopUpSlab] = useState<number>(10000);

  // Pending Quota Request Confirmation Modal
  const [pendingQuotaDraft, setPendingQuotaDraft] = useState<{
    requestType: QuotaRequestRecord["requestType"];
    planOrChannelLabel: string;
    whatsappCredits: number;
    smsCredits: number;
    voiceCredits: number;
    estimatedAmountInr: number;
  } | null>(null);
  const [quotaRemarks, setQuotaRemarks] = useState("");

  // Campaigns Data
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>(SEED_CAMPAIGNS);

  // Sync campaigns and credits from backend API
  useEffect(() => {
    let isMounted = true;
    const readLocalCampaignLogs = (): CampaignRecord[] => {
      if (typeof window === "undefined") return [];
      try {
        const raw = window.localStorage.getItem("rajtantra_campaign_logs");
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const mergeLocalCampaignLogs = (baseList: CampaignRecord[]): CampaignRecord[] => {
      const localLogs = readLocalCampaignLogs();
      if (localLogs.length === 0) return baseList;
      const seen = new Set(baseList.map((c) => c.id));
      const uniqueLocal = localLogs.filter((c) => c && c.id && !seen.has(c.id));
      return [...uniqueLocal, ...baseList];
    };

    async function loadCampaignData() {
      const localLogs = readLocalCampaignLogs();
      if (localLogs.length > 0 && isMounted) {
        setCampaigns((prev) => mergeLocalCampaignLogs(prev));
      }

      try {
        const [cRes, credRes] = await Promise.allSettled([
          apiFetch<any>("/campaigns"),
          apiFetch<any>("/campaigns/credits"),
        ]);

        if (cRes.status === "fulfilled" && Array.isArray(cRes.value?.data?.campaigns) && isMounted) {
          if (cRes.value.data.campaigns.length > 0) {
            setCampaigns(mergeLocalCampaignLogs(cRes.value.data.campaigns));
          }
        }

        if (credRes.status === "fulfilled" && credRes.value?.data && isMounted) {
          const cred = credRes.value.data;
          const localBal = loadQuotaBalances();
          setCredits({
            whatsapp: Math.max(cred.whatsapp ?? 142500, localBal.whatsapp),
            sms: Math.max(cred.sms ?? 88200, localBal.sms),
            voice: Math.max(cred.voice ?? 24000, localBal.voice),
            totalBalanceInr: cred.totalBalanceInr ?? 42500,
          });
        }
      } catch {
        // Fallback seamlessly to seed data
      }
    }
    loadCampaignData();

    const syncQuotaStore = () => {
      const bal = loadQuotaBalances();
      setCredits((prev) => ({
        ...prev,
        whatsapp: bal.whatsapp,
        sms: bal.sms,
        voice: bal.voice,
      }));
      setQuotaRequests(loadQuotaRequests());
      setChannelRates(loadChannelRates());
    };
    syncQuotaStore();
    window.addEventListener(QUOTA_UPDATED_EVENT, syncQuotaStore);
    window.addEventListener("storage", syncQuotaStore);

    return () => {
      isMounted = false;
      window.removeEventListener(QUOTA_UPDATED_EVENT, syncQuotaStore);
      window.removeEventListener("storage", syncQuotaStore);
    };
  }, []);

  // Filters
  const [channelFilter, setChannelFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const delayedSearchQuery = useDebouncedValue(searchQuery, 300);

  // Modals
  const [showGenerateModal, setShowGenerateModal] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [selectedCampaign, setSelectedCampaign] = useState<CampaignRecord | null>(null);

  // Wizard state
  const [wizardMode, setWizardMode] = useState<"BULK" | "INDIVIDUAL">("BULK");
  const [wizardChannel, setWizardChannel] = useState<CampaignChannel>("WHATSAPP");
  const [wizardType, setWizardType] = useState<string>("Election Day Reminder");
  const [wizardName, setWizardName] = useState<string>("Polling Day Turnout Push");
  const [wizardAudience, setWizardAudience] = useState<"CONSTITUENCY" | "BOOTHS" | "SEGMENT">("CONSTITUENCY");
  const [wizardMessage, setWizardMessage] = useState<string>(
    "Namaskar {Voter Name} ji! Here is your official voter slip for Booth #{Booth Number}. Vote for change and development on Election Day!"
  );
  const [wizardSchedule, setWizardSchedule] = useState<"NOW" | "SCHEDULED">("NOW");

  // Calculations
  const stats = useMemo(() => {
    return {
      total: campaigns.length,
      active: campaigns.filter((c) => c.status === "RUNNING").length,
      scheduled: campaigns.filter((c) => c.status === "SCHEDULED").length,
      completed: campaigns.filter((c) => c.status === "COMPLETED").length,
      totalSent: 41520,
      callsMade: 13420,
      failedComms: 2300,
      availCredits: "1.72L",
    };
  }, [campaigns]);

  const channelStats = useMemo(() => {
    return {
      whatsapp: {
        sent: 19900,
        delivered: 19440,
        read: 18090,
        failed: 460,
      },
      sms: {
        sent: 8200,
        delivered: 7950,
        segments: "1.0 avg",
        failed: 250,
      },
      voice: {
        sent: 13420,
        answered: 10990,
        avgDur: "40s",
        failed: 1590,
      },
    };
  }, []);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      const matchChannel =
        activeTab === "OVERVIEW"
          ? channelFilter === "ALL" || c.channel === channelFilter
          : c.channel === activeTab;

      const matchStatus = statusFilter === "ALL" || c.status === statusFilter;
      const matchSearch =
        !delayedSearchQuery.trim() ||
        c.name.toLowerCase().includes(delayedSearchQuery.toLowerCase()) ||
        c.targetAudience.toLowerCase().includes(delayedSearchQuery.toLowerCase()) ||
        c.channel.toLowerCase().includes(delayedSearchQuery.toLowerCase());

      return matchChannel && matchStatus && matchSearch;
    });
  }, [campaigns, activeTab, channelFilter, statusFilter, delayedSearchQuery]);

  const toggleCampaignStatus = async (id: string, currentStatus: CampaignStatus) => {
    const nextStatus: CampaignStatus = currentStatus === "RUNNING" ? "PAUSED" : "RUNNING";
    setCampaigns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c))
    );
    try {
      await apiFetch(`/campaigns/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
    } catch {
      // Keep optimistic update
    }
    showToast(
      "info",
      ui("Campaign Updated"),
      ui("Campaign") + " " + String(nextStatus === "RUNNING" ? "resumed" : "paused") + " " + ui("successfully.")
    );
  };

  const handleLaunchCampaign = async () => {
    const newCamp: CampaignRecord = {
      id: `cmp-0${campaigns.length + 1}`,
      name: wizardName.trim() || "Multi-Channel Voter Broadcast",
      channel: wizardChannel,
      campaignType: wizardType,
      targetAudience:
        wizardAudience === "CONSTITUENCY"
          ? "All Verified Electors (Assembly 215)"
          : "Targeted Booths Segment",
      recipientCount: 5000,
      deliveredCount: 0,
      readCount: 0,
      failedCount: 0,
      status: wizardSchedule === "NOW" ? "RUNNING" : "SCHEDULED",
      scheduledTime: wizardSchedule === "NOW" ? "Just now" : "2024-04-20 10:00 AM",
      createdDate: "2024-04-18",
      messageTemplate: wizardMessage,
      estimatedCostCredits: 5000,
    };

    setCampaigns([newCamp, ...campaigns]);
    setShowGenerateModal(false);

    try {
      const createdRes = await apiFetch<any>("/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: newCamp.name,
          channel: newCamp.channel,
          campaignType: newCamp.campaignType,
          targetAudience: newCamp.targetAudience,
          messageTemplate: newCamp.messageTemplate,
          scheduledTime: newCamp.scheduledTime,
        }),
      });

      if (wizardSchedule === "NOW" && createdRes?.data?.id) {
        await apiFetch(`/campaigns/${createdRes.data.id}/launch`, { method: "POST" });
      }
    } catch {
      // Local state is already updated optimistically
    }

    showToast(
      "success",
      ui("Campaign Launched"),
      ui("Campaign \"") + String(newCamp.name) + ui("\" queued for multi-channel dispatch.")
    );
  };

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800 select-none">
      {/* 1. TOP HEADER & ACTION BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {ui("Outreach & Communication")}
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-bold text-blue-600">{ui("Campaign Control Centre")}</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 ml-1">
              {ui("215 - Kasba Peth")}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            {ui("Multi-Channel Communication Management")}
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
            {ui("Execute and monitor WhatsApp blasts, SMS broadcasts, AI Voice outbound calls, and automated trigger sequences with end-to-end delivery verification.")}
          </p>
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Request Quota Button (navigates smoothly to Quota Plans) */}
            <button
              type="button"
              onClick={() => {
                setActiveTab("BILLING");
                setTimeout(() => {
                  document.getElementById("quota-packages-section")?.scrollIntoView({ behavior: "smooth" });
                }, 80);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-blue-600" />
              <span>{ui("+ Request Quota")}</span>
            </button>

            {/* Generate Campaign Primary Button */}
            <button
              type="button"
              onClick={() => {
                setShowGenerateModal(true);
                setWizardStep(1);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{ui("+ Generate Campaign")}</span>
            </button>
          </div>

          {/* Geo Fencing Campaign Button (directly below + Generate Campaign) */}
          <Link
            href="/candidate/campaigns/geo-fencing"
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 shadow-2xs transition cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-indigo-600" />
            <span>{ui("Geo Fencing campaign")}</span>
          </Link>
        </div>
      </div>

      {/* 2. TOP WORKSPACE TABS (EQUAL 100% WIDTH DISTRIBUTION ACROSS ALL 5 TABS) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 bg-white p-1.5 rounded-2xl border border-slate-200 text-xs font-bold shadow-xs gap-1.5 w-full">
        <button
          type="button"
          onClick={() => setActiveTab("OVERVIEW")}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
            activeTab === "OVERVIEW"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <TrendingUp className="w-4 h-4 shrink-0" />
          <span className="truncate">{ui("Campaign Dashboard")}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("WHATSAPP")}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
            activeTab === "WHATSAPP"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {ui("WhatsApp –")} {credits.whatsapp.toLocaleString()} {ui("Credits")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("SMS")}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
            activeTab === "SMS"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {ui("SMS –")} {credits.sms.toLocaleString()} {ui("Credits")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("AI_VOICE")}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
            activeTab === "AI_VOICE"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <Headphones className="w-4 h-4 shrink-0 text-purple-500" />
          <span className="truncate">
            {ui("AI Voice –")} {credits.voice.toLocaleString()} {ui("Credits")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("BILLING")}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl transition cursor-pointer ${
            activeTab === "BILLING"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0 text-amber-500" />
          <span className="truncate">{ui("Recharge & Billing")}</span>
        </button>
      </div>

      {/* 3. CAMPAIGN DASHBOARD TAB (OVERVIEW) */}
      {activeTab === "OVERVIEW" && (
        <div className="space-y-6 animate-fade-in">
          {/* 8 KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                {ui("Total Campaigns")}
              </span>
              <div className="text-xl font-black text-slate-900 mt-1">{stats.total}</div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                {ui("Active Live")}
              </span>
              <div className="text-xl font-black text-blue-600 mt-1">{stats.active}</div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 block">
                {ui("Scheduled")}
              </span>
              <div className="text-xl font-black text-purple-600 mt-1">{stats.scheduled}</div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                {ui("Completed")}
              </span>
              <div className="text-xl font-black text-blue-700 mt-1">{stats.completed}</div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                {ui("Total Sent")}
              </span>
              <div className="text-xl font-black text-slate-900 mt-1">
                {stats.totalSent.toLocaleString()}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                {ui("Calls Made")}
              </span>
              <div className="text-xl font-black text-blue-600 mt-1">
                {stats.callsMade.toLocaleString()}
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                {ui("Failed Comms")}
              </span>
              <div className="text-xl font-black text-rose-600 mt-1">{stats.failedComms}</div>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
                {ui("Avail Credits")}
              </span>
              <div className="text-xl font-black text-amber-600 mt-1">{stats.availCredits}</div>
            </div>
          </div>

          {/* 3 CHANNEL OVERVIEW CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* WhatsApp Card */}
            <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{ui("WhatsApp Business API")}</h3>
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">{ui("Meta Cloud Verified")}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    {credits.whatsapp.toLocaleString()} {ui("Credits")}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs py-2 bg-slate-50 dark:bg-[#0B101A] rounded-xl my-3 border border-slate-100 dark:border-[#29364A]">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#94A3B8] block">{ui("Sent")}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {channelStats.whatsapp.sent.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 block">{ui("Delivered")}</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {channelStats.whatsapp.delivered.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-blue-700 dark:text-blue-300 block">{ui("Read")}</span>
                    <span className="font-bold text-blue-700 dark:text-blue-300">
                      {channelStats.whatsapp.read.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400 block">{ui("Failed")}</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">{channelStats.whatsapp.failed}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("WHATSAPP");
                  setChannelSubViewMap((prev) => ({ ...prev, WHATSAPP: "DASHBOARD" }));
                }}
                className="w-full mt-2 py-2 rounded-xl text-xs font-bold text-blue-700 dark:text-white bg-blue-50 dark:bg-blue-600 hover:bg-blue-100 dark:hover:bg-blue-500 border border-blue-200 dark:border-blue-500 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>{ui("Open WhatsApp Dashboard")}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* SMS Card */}
            <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{ui("DLT Transactional SMS")}</h3>
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">{ui("TRAI DLT Registered Header")}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    {credits.sms.toLocaleString()} {ui("Credits")}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs py-2 bg-slate-50 dark:bg-[#0B101A] rounded-xl my-3 border border-slate-100 dark:border-[#29364A]">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#94A3B8] block">{ui("Sent")}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {channelStats.sms.sent.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 block">{ui("Delivered")}</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {channelStats.sms.delivered.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#94A3B8] block">{ui("Segments")}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{channelStats.sms.segments}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400 block">{ui("Failed")}</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">{channelStats.sms.failed}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("SMS");
                  setChannelSubViewMap((prev) => ({ ...prev, SMS: "DASHBOARD" }));
                }}
                className="w-full mt-2 py-2 rounded-xl text-xs font-bold text-blue-700 dark:text-white bg-blue-50 dark:bg-blue-600 hover:bg-blue-100 dark:hover:bg-blue-500 border border-blue-200 dark:border-blue-500 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>{ui("Open SMS Dashboard")}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* AI Voice Card */}
            <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                      <Headphones className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{ui("AI Voice Outbound Engine")}</h3>
                      <span className="text-[10px] text-purple-600 dark:text-purple-400 font-bold">{ui("Marathi Cloned Speech")}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    {credits.voice.toLocaleString()} {ui("Credits")}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs py-2 bg-slate-50 dark:bg-[#0B101A] rounded-xl my-3 border border-slate-100 dark:border-[#29364A]">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#94A3B8] block">{ui("Calls Made")}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {channelStats.voice.sent.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-purple-600 dark:text-purple-400 block">{ui("Answered")}</span>
                    <span className="font-bold text-purple-600 dark:text-purple-400">
                      {channelStats.voice.answered.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-[#94A3B8] block">{ui("Avg Dur.")}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{channelStats.voice.avgDur}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-rose-600 dark:text-rose-400 block">{ui("Failed")}</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400">{channelStats.voice.failed}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("AI_VOICE");
                  setChannelSubViewMap((prev) => ({ ...prev, AI_VOICE: "DASHBOARD" }));
                }}
                className="w-full mt-2 py-2 rounded-xl text-xs font-bold text-purple-700 dark:text-white bg-purple-50 dark:bg-[#7C3AED] hover:bg-purple-100 dark:hover:bg-[#6D28D9] border border-purple-200 dark:border-purple-500 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>{ui("Open AI Voice Dashboard")}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* BROADCAST ACTIVITY TABLE SECTION */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-blue-600" />
                  <span>{ui("Recent Multi-Channel Broadcast Activity")}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ui("Real-time broadcast execution pipeline across WhatsApp, SMS, and Outbound Voice Agents.")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={ui("Search campaign name or audience...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <select
                  value={channelFilter}
                  onChange={(e) => setChannelFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                >
                  <option value="ALL">{ui("All Channels")}</option>
                  <option value="WHATSAPP">{ui("WhatsApp")}</option>
                  <option value="SMS">{ui("SMS")}</option>
                  <option value="AI_VOICE">{ui("AI Voice")}</option>
                  <option value="BULK">{ui("Bulk")}</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 font-semibold text-slate-700 cursor-pointer"
                >
                  <option value="ALL">{ui("All Statuses")}</option>
                  <option value="RUNNING">{ui("Running")}</option>
                  <option value="SCHEDULED">{ui("Scheduled")}</option>
                  <option value="COMPLETED">{ui("Completed")}</option>
                  <option value="PAUSED">{ui("Paused")}</option>
                  <option value="DRAFT">{ui("Draft")}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">{ui("Campaign Name")}</th>
                    <th className="py-2.5 px-3">{ui("Channel")}</th>
                    <th className="py-2.5 px-3">{ui("Campaign Type")}</th>
                    <th className="py-2.5 px-3">{ui("Audience & Reach")}</th>
                    <th className="py-2.5 px-3">{ui("Scheduled / Sent Date")}</th>
                    <th className="py-2.5 px-3">{ui("Status")}</th>
                    <th className="py-2.5 px-3 text-right">{ui("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {filteredCampaigns.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCampaign(c)}
                      className="cursor-pointer hover:bg-slate-50 transition"
                    >
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{c.id}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                            c.channel === "WHATSAPP"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : c.channel === "SMS"
                              ? "bg-sky-50 text-sky-700 border border-sky-200"
                              : c.channel === "AI_VOICE"
                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {c.channel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {c.campaignType || ui("General Announcement")}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 truncate max-w-xs">
                          {c.targetAudience}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {c.recipientCount.toLocaleString()} {ui("Contacts")}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                        {c.scheduledTime}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            c.status === "RUNNING"
                              ? "bg-blue-50 text-blue-700 border border-blue-200"
                              : c.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : c.status === "SCHEDULED"
                              ? "bg-purple-50 text-purple-700 border border-purple-200"
                              : c.status === "PAUSED"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-slate-100 text-slate-700 border border-slate-200"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td
                        className="py-3 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          {c.status === "RUNNING" || c.status === "PAUSED" ? (
                            <button
                              type="button"
                              onClick={() => toggleCampaignStatus(c.id, c.status)}
                              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                              title={c.status === "RUNNING" ? ui("Pause Campaign") : ui("Resume Campaign")}
                            >
                              {c.status === "RUNNING" ? (
                                <Pause className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-blue-600" />
                              )}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setSelectedCampaign(c)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                          >
                            {ui("Details")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCampaigns.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {ui("No broadcast campaigns match your current filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. CHANNEL WORKSPACE TABS (WHATSAPP, SMS, AI_VOICE - ALL 8 COMPLETE SCREENS) */}
      {(activeTab === "WHATSAPP" || activeTab === "SMS" || activeTab === "AI_VOICE") && (
        <ChannelWorkspacePanel
          channel={activeTab}
          subView={channelSubViewMap[activeTab]}
          onChangeSubView={(nextSub) =>
            setChannelSubViewMap((prev) => ({ ...prev, [activeTab]: nextSub }))
          }
          availableCredits={
            activeTab === "WHATSAPP"
              ? credits.whatsapp
              : activeTab === "SMS"
              ? credits.sms
              : credits.voice
          }
          campaigns={campaigns}
          onCreateCampaign={(newCamp) => setCampaigns((prev) => [newCamp, ...prev])}
          onToggleCampaignStatus={(id, nextStatus) => {
            setCampaigns((prev) =>
              prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c))
            );
            showToast("info", ui("Campaign Status Updated"), ui("Campaign") + " " + String(id) + " " + ui("marked") + " " + String(nextStatus) + ".");
          }}
          onSelectCampaign={(camp) => setSelectedCampaign(camp)}
          onOpenQuickWizard={() => {
            setWizardChannel(activeTab);
            setShowGenerateModal(true);
            setWizardStep(1);
          }}
        />
      )}

      {/* 5. RECHARGE & BILLING TAB — QUOTA REQUEST & SUPER ADMIN APPROVAL */}
      {activeTab === "BILLING" && (
        <div className="space-y-6 animate-fade-in">
          {/* Header + + Request Quota CTA */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900">
                  {ui("Communication Quotas & Super Admin Approval Requests")}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  <ShieldCheck className="w-3 h-3" /> {ui("Super Admin Controlled Allocation")}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {ui("Request multi-channel Combo Plans or individual top-ups. Credits are added automatically only after Super Admin approval.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                document.getElementById("quota-packages-section")?.scrollIntoView({ behavior: "smooth" })
              }
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm cursor-pointer shrink-0"
            >
              {ui("+ Request Quota")}
            </button>
          </div>

          {/* 4 Balance Summary Cards (Wallet Reserve Card Removed) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                {ui("WhatsApp Balance")}
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {credits.whatsapp.toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {ui("Available message credits (Rate: ₹")}{channelRates.whatsappPerMessageInr.toFixed(2)})
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                {ui("DLT SMS Balance")}
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {credits.sms.toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {ui("Available SMS credits (Rate: ₹")}{channelRates.smsPerMessageInr.toFixed(2)})
              </span>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 block">
                {ui("AI Voice Balance")}
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {credits.voice.toLocaleString()}
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {ui("Available calling mins (Rate: ₹")}{channelRates.voicePerCallInr.toFixed(2)})
              </span>
            </div>

            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
                {ui("Pending Quota Requests")}
              </span>
              <div className="text-2xl font-black text-amber-900 mt-1">
                {quotaRequests.filter((r) => r.status === "PENDING_SUPER_ADMIN").length}
              </div>
              <span className="text-[11px] text-amber-800 block mt-0.5">
                {ui("Awaiting Super Admin approval")}
              </span>
            </div>
          </div>

          {/* 2. ALL-THREE COMBO PLANS */}
          <div
            id="quota-packages-section"
            className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
          >
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {ui("All-Three Channel Combo Plans (WhatsApp + DLT SMS + AI Voice)")}
              </h3>
              <p className="text-xs text-slate-500">
                {ui("Select a fixed multi-channel quota package and submit to Super Admin for approval.")}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {COMBO_PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={`p-5 rounded-2xl border flex flex-col justify-between ${
                    plan.popular
                      ? "border-blue-500 bg-blue-50/30 ring-2 ring-blue-500/15"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-blue-700">{plan.name}</span>
                      {plan.popular && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-600 text-white">
                          {ui("POPULAR")}
                        </span>
                      )}
                    </div>
                    <div className="text-2xl font-black text-slate-900 mt-1">
                      ₹{plan.priceInr.toLocaleString("en-IN")}
                    </div>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-700 font-semibold">
                      <li>{ui("•")} {plan.whatsapp.toLocaleString("en-IN")} {ui("WhatsApp Credits")}</li>
                      <li>{ui("•")} {plan.sms.toLocaleString("en-IN")} {ui("DLT SMS Credits")}</li>
                      <li>{ui("•")} {plan.voice.toLocaleString("en-IN")} {ui("AI Voice Calls")}</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuotaRemarks("");
                      setPendingQuotaDraft({
                        requestType: "COMBO",
                        planOrChannelLabel: plan.name,
                        whatsappCredits: plan.whatsapp,
                        smsCredits: plan.sms,
                        voiceCredits: plan.voice,
                        estimatedAmountInr: plan.priceInr,
                      });
                    }}
                    className="mt-4 w-full py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer transition"
                  >
                    {ui("Make Request")}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 3. INDIVIDUAL CHANNEL TOP-UPS */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {ui("Individual Channel Quota Top-Ups (Configurable Rate Calculator)")}
              </h3>
              <p className="text-xs text-slate-500">
                {ui("Choose a single channel slab below to preview estimated cost and submit a request.")}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {[
                {
                  key: "WHATSAPP" as const,
                  title: "A. WhatsApp Message Top-Up",
                  unitLabel: "Messages",
                  rate: channelRates.whatsappPerMessageInr,
                  selectedSlab: waTopUpSlab,
                  onSelectSlab: setWaTopUpSlab,
                  accent: "text-emerald-700 bg-emerald-50 border-emerald-200",
                },
                {
                  key: "SMS" as const,
                  title: "B. DLT SMS Top-Up",
                  unitLabel: "SMS",
                  rate: channelRates.smsPerMessageInr,
                  selectedSlab: smsTopUpSlab,
                  onSelectSlab: setSmsTopUpSlab,
                  accent: "text-blue-700 bg-blue-50 border-blue-200",
                },
                {
                  key: "AI_VOICE" as const,
                  title: "C. AI Voice Calling Top-Up",
                  unitLabel: "Calls / Mins",
                  rate: channelRates.voicePerCallInr,
                  selectedSlab: voiceTopUpSlab,
                  onSelectSlab: setVoiceTopUpSlab,
                  accent: "text-purple-700 bg-purple-50 border-purple-200",
                },
              ].map((ch) => {
                const estTotal = Math.round(ch.selectedSlab * ch.rate);
                return (
                  <div
                    key={ch.key}
                    className="p-5 rounded-2xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div>
                        <h4 className="font-black text-sm text-slate-900">{ui(ch.title)}</h4>
                        <span className="text-[11px] text-slate-500">
                          {ui("Configured Rate: ₹")}{ch.rate.toFixed(2)} {ui("per unit")}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {TOPUP_SLABS.map((slab) => {
                          const isSelected = ch.selectedSlab === slab;
                          return (
                            <button
                              key={slab}
                              type="button"
                              onClick={() => ch.onSelectSlab(slab)}
                              className={`p-2 rounded-xl border font-bold text-center cursor-pointer transition ${
                                isSelected
                                  ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              {slab.toLocaleString("en-IN")} {ui(ch.unitLabel)}
                            </button>
                          );
                        })}
                      </div>

                      <div className={`p-3 rounded-xl border ${ch.accent}`}>
                        <div className="flex justify-between">
                          <span>{ui("Selected Quota:")}</span>
                          <span className="font-bold">
                            {ch.selectedSlab.toLocaleString("en-IN")} {ui(ch.unitLabel)}
                          </span>
                        </div>
                        <div className="flex justify-between mt-1">
                          <span>{ui("Estimated Amount:")}</span>
                          <span className="font-black text-sm">
                            ₹{estTotal.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setQuotaRemarks("");
                        setPendingQuotaDraft({
                          requestType: ch.key,
                          planOrChannelLabel: `${ch.title.replace(/^[A-C]\.\s*/, "")}`,
                          whatsappCredits: ch.key === "WHATSAPP" ? ch.selectedSlab : 0,
                          smsCredits: ch.key === "SMS" ? ch.selectedSlab : 0,
                          voiceCredits: ch.key === "AI_VOICE" ? ch.selectedSlab : 0,
                          estimatedAmountInr: estTotal,
                        });
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      {ui("Make Request")}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. QUOTA REQUEST HISTORY TABLE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {ui("Quota Request History (")}{quotaRequests.length})
              </h3>
              <p className="text-xs text-slate-500">
                {ui("Live approval audit ledger tracking Super Admin quota decisions and credit allocations.")}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px]">
                    <th className="py-2.5 px-3">{ui("Request ID")}</th>
                    <th className="py-2.5 px-3">{ui("Date & Time")}</th>
                    <th className="py-2.5 px-3">{ui("Channel / Plan")}</th>
                    <th className="py-2.5 px-3">{ui("Quota")}</th>
                    <th className="py-2.5 px-3">{ui("Estimated Amount")}</th>
                    <th className="py-2.5 px-3">{ui("Status")}</th>
                    <th className="py-2.5 px-3">{ui("Approved By")}</th>
                    <th className="py-2.5 px-3">{ui("Approval Timestamp")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quotaRequests.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-mono font-bold text-blue-700">{req.id}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        {req.submittedAt}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900">
                        {req.planOrChannelLabel}
                        {req.remarks && (
                          <span className="block text-[10px] font-normal text-slate-400">
                            {req.remarks}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800">
                        {formatQuotaBreakdown(req)}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        ₹{req.estimatedAmountInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                            req.status === "APPROVED_CREDITED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : req.status === "REJECTED"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {req.status === "APPROVED_CREDITED"
                            ? ui("APPROVED & CREDITED")
                            : req.status === "REJECTED"
                            ? ui("REJECTED")
                            : ui("PENDING APPROVAL")}
                        </span>
                        {req.rejectionReason && (
                          <span className="block text-[10px] text-rose-600 mt-0.5">
                            {req.rejectionReason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700">{req.approvedBy || "—"}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500">
                        {req.decisionAt || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. GUIDED CAMPAIGN GENERATOR MODAL (7 STEPS) */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                  {ui("Step")} {wizardStep} {ui("of 4 • Guided Campaign Engine")}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">
                  {wizardStep === 1 && "Step 1: Select Channel & Mode"}
                  {wizardStep === 2 && "Step 2: Campaign Type & Objective"}
                  {wizardStep === 3 && "Step 3: Audience & Message Script"}
                  {wizardStep === 4 && "Step 4: Review Cost & Launch"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500">
                    {ui("Select communication pipeline and batch targeting mode:")}
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div
                      onClick={() => setWizardMode("BULK")}
                      className={`cursor-pointer p-4 rounded-xl border transition ${
                        wizardMode === "BULK"
                          ? "bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <Layers className="w-5 h-5 text-blue-600 mb-2" />
                      <h4 className="font-bold text-sm text-slate-900">{ui("A. Bulk Campaign")}</h4>
                      <p className="text-xs text-slate-500 mt-1">
                        {ui("Broadcast to thousands of verified electors, entire booths, or segmented lists.")}
                      </p>
                    </div>

                    <div
                      onClick={() => setWizardMode("INDIVIDUAL")}
                      className={`cursor-pointer p-4 rounded-xl border transition ${
                        wizardMode === "INDIVIDUAL"
                          ? "bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <User className="w-5 h-5 text-purple-600 mb-2" />
                      <h4 className="font-bold text-sm text-slate-900">{ui("B. Individual Communication")}</h4>
                      <p className="text-xs text-slate-500 mt-1">
                        {ui("Send a 1-to-1 message or audio call to a single voter with CRM history tracking.")}
                      </p>
                    </div>
                  </div>

                  <h4 className="font-bold text-xs text-slate-700 mt-4 mb-2">{ui("Select Pipeline:")}</h4>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      {
                        id: "WHATSAPP",
                        label: "WhatsApp API",
                        icon: MessageSquare,
                        bal: credits.whatsapp,
                      },
                      { id: "SMS", label: "DLT SMS", icon: Mail, bal: credits.sms },
                      {
                        id: "AI_VOICE",
                        label: "AI Voice Call",
                        icon: Headphones,
                        bal: credits.voice,
                      },
                    ].map((ch) => (
                      <div
                        key={ch.id}
                        onClick={() => setWizardChannel(ch.id as CampaignChannel)}
                        className={`cursor-pointer p-3.5 rounded-xl border transition ${
                          wizardChannel === ch.id
                            ? "bg-blue-50 border-blue-500 ring-2 ring-blue-500/20"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <ch.icon className="w-4 h-4 text-blue-600 mb-1" />
                        <span className="font-bold text-xs block text-slate-900">{ui(ch.label)}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {ch.bal.toLocaleString()} {ui("credits")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-500">
                    {ui("Choose campaign intent to load pre-cleared templates and compliance headers:")}
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {ui("Campaign Name *")}
                    </label>
                    <input
                      type="text"
                      value={wizardName}
                      onChange={(e) => setWizardName(e.target.value)}
                      placeholder={ui("e.g. Polling Day Turnout Push")}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      {ui("Campaign Type & Goal *")}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[
                        "Election Day Reminder",
                        "Voter Slip Sharing",
                        "Polling Booth Information",
                        "Birthday Messages",
                        "Festival / Holiday Greetings",
                        "General Announcement",
                        "Volunteer / Worker Communication",
                      ].map((t) => (
                        <div
                          key={t}
                          onClick={() => setWizardType(t)}
                          className={`cursor-pointer p-3 rounded-xl border text-xs font-semibold transition ${
                            wizardType === t
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {ui(t)}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: "CONSTITUENCY", label: "Full Assembly (215)" },
                      { id: "BOOTHS", label: "Specific Booths" },
                      { id: "SEGMENT", label: "Custom Filter Segment" },
                    ].map((aud) => (
                      <button
                        key={aud.id}
                        type="button"
                        onClick={() => setWizardAudience(aud.id as typeof wizardAudience)}
                        className={`p-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          wizardAudience === aud.id
                            ? "bg-blue-50 border-blue-500 text-blue-700"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                        }`}
                      >
                        {ui(aud.label)}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {ui("Message Content / Voice Script *")}
                    </label>
                    <textarea
                      rows={4}
                      value={wizardMessage}
                      onChange={(e) => setWizardMessage(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="flex gap-2 mt-2">
                      <span className="text-[10px] text-slate-400">{ui("Insert tag:")}</span>
                      {["{Voter Name}", "{Booth Number}", "{Polling Station}"].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setWizardMessage((prev) => prev + " " + tag)}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-mono cursor-pointer"
                        >
                          {ui(tag)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{ui("Campaign Name:")}</span>
                      <span className="font-bold text-slate-900">{wizardName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{ui("Pipeline Channel:")}</span>
                      <span className="font-bold text-blue-600 font-mono">{wizardChannel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{ui("Target Reach:")}</span>
                      <span className="font-bold text-slate-900">{ui("5,000 Verified Electors")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{ui("Estimated Cost:")}</span>
                      <span className="font-bold text-amber-600 font-mono">{ui("5,000 Credits")}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-slate-700">{ui("Dispatch Time:")}</label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setWizardSchedule("NOW")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          wizardSchedule === "NOW"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ui("Dispatch Immediately")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWizardSchedule("SCHEDULED")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          wizardSchedule === "SCHEDULED"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ui("Schedule for Later")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((prev) => prev - 1)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  {ui("Back")}
                </button>
              ) : (
                <div />
              )}

              {wizardStep < 4 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((prev) => prev + 1)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 cursor-pointer"
                >
                  {ui("Next Step")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLaunchCampaign}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer shadow-sm"
                >
                  {ui("Confirm & Launch Campaign")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. QUOTA REQUEST CONFIRMATION MODAL (No instant recharge / payment gateway) */}
      {pendingQuotaDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-6 animate-scale-up space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-black text-slate-900 text-base">{ui("Confirm Quota Request")}</h3>
                <p className="text-[11px] text-slate-500">
                  {ui("Submitted directly to Super Admin for approval")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingQuotaDraft(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">{ui("Selected Package / Channel:")}</span>
                  <span className="font-black text-slate-900">
                    {pendingQuotaDraft.planOrChannelLabel}
                  </span>
                </div>
                {pendingQuotaDraft.whatsappCredits > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">{ui("WhatsApp Credits:")}</span>
                    <span className="font-bold text-emerald-700">
                      +{pendingQuotaDraft.whatsappCredits.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {pendingQuotaDraft.smsCredits > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">{ui("DLT SMS Credits:")}</span>
                    <span className="font-bold text-blue-700">
                      +{pendingQuotaDraft.smsCredits.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {pendingQuotaDraft.voiceCredits > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">{ui("AI Voice Credits:")}</span>
                    <span className="font-bold text-purple-700">
                      +{pendingQuotaDraft.voiceCredits.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="font-bold text-slate-700">{ui("Estimated Cost:")}</span>
                  <span className="font-black text-sm text-slate-900">
                    ₹{pendingQuotaDraft.estimatedAmountInr.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {ui("Optional Remarks / PO Note")}
                </label>
                <textarea
                  rows={2}
                  value={quotaRemarks}
                  onChange={(e) => setQuotaRemarks(e.target.value)}
                  placeholder={ui("Enter approval remarks, PO reference, or urgent campaign notes...")}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingQuotaDraft(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const created = submitCandidateQuotaRequest({
                      ...pendingQuotaDraft,
                      remarks: quotaRemarks,
                    });
                    apiFetch("/campaigns/quota-requests", {
                      method: "POST",
                      body: JSON.stringify({
                        requestType: pendingQuotaDraft.requestType,
                        planName: pendingQuotaDraft.planOrChannelLabel,
                        whatsappCredits: pendingQuotaDraft.whatsappCredits,
                        smsCredits: pendingQuotaDraft.smsCredits,
                        voiceCredits: pendingQuotaDraft.voiceCredits,
                        estimatedAmountInr: pendingQuotaDraft.estimatedAmountInr,
                        remarks: quotaRemarks,
                      }),
                    }).catch(() => undefined);

                    appendCandidateAuditEvent({
                      module: "Campaign Control",
                      action: "SUBMIT_QUOTA_REQUEST",
                      operationDescription: `Submitted quota request #${created.id} (${created.planOrChannelLabel})`,
                      relatedRecord: `#${created.id} • ₹${created.estimatedAmountInr.toLocaleString("en-IN")}`,
                      auditType: "CAMPAIGN_BROADCAST",
                      sourceCategory: "CAMPAIGN_SETTINGS",
                      details: `Status: PENDING_SUPER_ADMIN • Quota: ${formatQuotaBreakdown(created)}`,
                      feedTag: "CAMPAIGN",
                    });

                    setQuotaRequests(loadQuotaRequests());
                    setPendingQuotaDraft(null);
                    showToast(
                      "success",
                      ui("Quota Request Submitted"),
                      ui("Quota request (#") + String(created.id) + ui(") sent to Super Admin for approval.")
                    );
                  }}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
                >
                  {ui("Submit Quota Request")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. CAMPAIGN DETAILS MODAL */}
      {selectedCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-6 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div>
                <span className="text-[10px] font-mono text-slate-400 block">
                  {selectedCampaign.id}
                </span>
                <h3 className="font-bold text-slate-900 text-base">{selectedCampaign.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Channel:")}</span>
                  <span className="font-mono font-bold text-blue-600">
                    {selectedCampaign.channel}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Status:")}</span>
                  <span className="font-bold text-slate-900">{selectedCampaign.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Type:")}</span>
                  <span className="font-semibold text-slate-800">
                    {selectedCampaign.campaignType}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">{ui("Schedule:")}</span>
                  <span className="font-mono text-slate-800">{selectedCampaign.scheduledTime}</span>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-800 block mb-1">{ui("Target Audience:")}</span>
                <p className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-slate-700">
                  {selectedCampaign.targetAudience} ({selectedCampaign.recipientCount.toLocaleString()}{" "}
                  {ui("voters)")}
                </p>
              </div>

              <div>
                <span className="font-bold text-slate-800 block mb-1">{ui("Message Template:")}</span>
                <p className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 font-mono text-[11px] leading-relaxed">
                  {selectedCampaign.messageTemplate}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center py-2 bg-slate-50 rounded-xl">
                <div>
                  <span className="text-[10px] text-slate-400 block">{ui("Delivered")}</span>
                  <span className="font-bold text-blue-600">
                    {selectedCampaign.deliveredCount?.toLocaleString() || 0}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{ui("Read / Answered")}</span>
                  <span className="font-bold text-purple-600">
                    {selectedCampaign.readCount?.toLocaleString() ||
                      selectedCampaign.answeredCount?.toLocaleString() ||
                      0}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{ui("Failed")}</span>
                  <span className="font-bold text-rose-600">
                    {selectedCampaign.failedCount || 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4 mt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedCampaign(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                {ui("Close Details")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
