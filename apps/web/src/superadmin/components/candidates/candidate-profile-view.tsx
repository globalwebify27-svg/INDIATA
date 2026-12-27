"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Key,
  Sparkles,
  Send,
  Mail,
  Lock,
  Unlock,
  Save,
  Users,
  Search,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  Plus,
  Bot,
  ShieldCheck,
} from "lucide-react";
import { CandidateRecord } from "../../types/superadmin.types";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { CredentialDeliveryModal } from "./credential-delivery-modal";
import { useToast } from "../../context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { superAdminApi } from "../../services/superadmin-api";
import {
  CandidateEntitlementsEditor,
  type ScopedKaryakartaSummary,
} from "@/distributor/components/candidate-entitlements-editor";
import {
  DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
  KARYAKARTA_ACCESS_MODULES,
  OrganizationPlanType,
  type CandidateFeatureEntitlements,
} from "@rajtantra/common-types";
import {
  INDIA_STATES_AND_UTS,
  INDIAN_NATIVE_LANGUAGES,
  getLanguageOptionByCode,
  getStateInfo,
} from "../../data/india-geography";

export interface CandidateProfileViewProps {
  candidate: CandidateRecord;
  onBack: () => void;
  onUpdateCandidate: (updated: CandidateRecord) => void;
}

type TabKey =
  | "overview"
  | "account"
  | "party"
  | "election"
  | "subscription"
  | "branding"
  | "access"
  | "karyakartas"
  | "campaign"
  | "ai"
  | "enquiries"
  | "security";

interface KaryakartaRow extends ScopedKaryakartaSummary {
  activationKey?: string | null;
  lastLoginAt?: string | null;
}

interface CandidateSubEnquiry {
  id: string;
  referenceId: string;
  planName: string;
  durationLabel: string;
  status: string;
  createdAt: string;
}

export function CandidateProfileView({
  candidate: initialCandidate,
  onBack,
  onUpdateCandidate,
}: CandidateProfileViewProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const pathname = usePathname();
  const router = useRouter();

  const initialTabFromPath = useMemo<TabKey>(() => {
    if (pathname.endsWith("/campaign")) return "campaign";
    if (pathname.endsWith("/ai")) return "ai";
    return "overview";
  }, [pathname]);

  const [activeTab, setActiveTab] = useState<TabKey>(initialTabFromPath);
  const [candidate, setCandidate] = useState<CandidateRecord>(initialCandidate);
  const [karyakartas, setKaryakartas] = useState<KaryakartaRow[]>([]);
  const [subRequests, setSubRequests] = useState<CandidateSubEnquiry[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingSection, setSavingSection] = useState(false);
  const [isCredentialModalOpen, setIsCredentialModalOpen] = useState(false);

  // Editable Form States
  const [accountForm, setAccountForm] = useState({
    name: initialCandidate.name,
    marathiName: initialCandidate.marathiName,
    nativeLanguage: initialCandidate.nativeLanguage || "mr",
    email: initialCandidate.email,
    phone: initialCandidate.phone,
  });
  const [partyForm, setPartyForm] = useState({
    party: initialCandidate.party,
    partyMarathi: initialCandidate.partyMarathi,
    symbol: initialCandidate.symbol,
    candidateType: initialCandidate.candidateType || "Single Contestant",
  });
  const [electionForm, setElectionForm] = useState({
    electionType: initialCandidate.electionType,
    electionYear: initialCandidate.electionYear,
    electionProject: initialCandidate.electionProject || initialCandidate.electionName,
    state: initialCandidate.state || "Maharashtra",
    district: initialCandidate.district || "Pune",
    constituencyName: initialCandidate.geography,
  });
  const [subForm, setSubForm] = useState({
    planType: initialCandidate.planType,
    aiAccess: initialCandidate.aiAccess,
    aiSeats: initialCandidate.aiSeats || 5,
  });
  const [brandingForm, setBrandingForm] = useState({
    appName: initialCandidate.appName,
    facebookUrl: initialCandidate.facebookUrl || "",
    instagramUrl: initialCandidate.instagramUrl || "",
    supportNumber: initialCandidate.supportNumber || "+91 98765 43210",
    pdfAccess: initialCandidate.pdfAccess,
    excelAccess: initialCandidate.excelAccess,
    imageAccess: initialCandidate.imageAccess,
    apkAccess: initialCandidate.apkAccess,
  });

  // Feature Entitlements & Karyakarta Access State
  const [featureEntitlements, setFeatureEntitlements] =
    useState<CandidateFeatureEntitlements>(
      initialCandidate.featureEntitlements || DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
    );
  const [defaultKaryakartaPerms, setDefaultKaryakartaPerms] = useState<string[]>(
    initialCandidate.defaultKaryakartaPermissions || [],
  );
  const [karyakartaModuleAccess, setKaryakartaModuleAccess] = useState<Record<string, string[]>>({});

  // Karyakarta Roster Search / Booth Editing
  const [karSearch, setKarSearch] = useState("");
  const [editingBoothKarId, setEditingBoothKarId] = useState<string | null>(null);
  const [boothInput, setBoothInput] = useState("");

  // Campaign Tab Local Telemetry & Filter (synced with Super Admin Telemetry)
  const [campChannels, setCampChannels] = useState({
    whatsapp: { enabled: true, sent: 0, balance: 142500, active: 0 },
    sms: { enabled: true, sent: 0, balance: 88200, active: 0 },
    voice: { enabled: true, sent: 0, balance: 24000, active: 0 },
  });
  const [campEnquiries, setCampEnquiries] = useState<any[]>([]);
  const [campEnquiryFilter, setCampEnquiryFilter] = useState<"ALL" | "WhatsApp" | "SMS" | "AI Voice">("ALL");

  // AI Tab Local Search
  const [aiUserSearch, setAiUserSearch] = useState("");

  useEffect(() => {
    setActiveTab(initialTabFromPath);
  }, [initialTabFromPath]);

  const buildModuleMapFromKaryakartas = (list: KaryakartaRow[]) => {
    const map: Record<string, string[]> = {};
    for (const mod of KARYAKARTA_ACCESS_MODULES) {
      map[mod.code] = list
        .filter((k) => k.extraPermissions.includes(mod.code) || (mod.code === "AI_MODE" && k.hasAiSeat))
        .map((k) => k.id);
    }
    return map;
  };

  const syncFormsFromRecord = useCallback((rec: CandidateRecord) => {
    setAccountForm({
      name: rec.name,
      marathiName: rec.marathiName,
      nativeLanguage: rec.nativeLanguage || "mr",
      email: rec.email,
      phone: rec.phone,
    });
    setPartyForm({
      party: rec.party,
      partyMarathi: rec.partyMarathi,
      symbol: rec.symbol,
      candidateType: rec.candidateType || "Single Contestant",
    });
    setElectionForm({
      electionType: rec.electionType,
      electionYear: rec.electionYear,
      electionProject: rec.electionProject || rec.electionName,
      state: rec.state || "Maharashtra",
      district: rec.district || "Pune",
      constituencyName: rec.geography,
    });
    setSubForm({
      planType: rec.planType,
      aiAccess: rec.aiAccess,
      aiSeats: rec.aiSeats || 5,
    });
    setBrandingForm({
      appName: rec.appName,
      facebookUrl: rec.facebookUrl || "",
      instagramUrl: rec.instagramUrl || "",
      supportNumber: rec.supportNumber || "+91 98765 43210",
      pdfAccess: rec.pdfAccess,
      excelAccess: rec.excelAccess,
      imageAccess: rec.imageAccess,
      apkAccess: rec.apkAccess,
    });
    if (rec.featureEntitlements) {
      setFeatureEntitlements(rec.featureEntitlements);
    }
    if (rec.defaultKaryakartaPermissions) {
      setDefaultKaryakartaPerms(rec.defaultKaryakartaPermissions);
    }
  }, []);

  const loadFullProfile = useCallback(async () => {
    if (IS_DEV_PREVIEW) {
      const mockKar: KaryakartaRow[] = [
        {
          id: "kar-1",
          name: "Rohan Deshmukh",
          phone: "+91 98450 11223",
          status: "ACTIVE",
          hasAiSeat: true,
          assignedBooths: ["42", "43"],
          extraPermissions: ["AI_MODE", "LIVE_POLLING"],
        },
        {
          id: "kar-2",
          name: "Snehal Patil",
          phone: "+91 98221 44556",
          status: "ACTIVE",
          hasAiSeat: true,
          assignedBooths: ["45"],
          extraPermissions: ["AI_MODE", "HARKAT_OBJECTIONS", "OFFICE_ISSUES"],
        },
        {
          id: "kar-3",
          name: "Priya Kulkarni",
          phone: "+91 97654 88990",
          status: "ACTIVE",
          hasAiSeat: false,
          assignedBooths: ["51"],
          extraPermissions: ["SLIP_ANALYTICS"],
        },
      ];
      setKaryakartas(mockKar);
      setKaryakartaModuleAccess(buildModuleMapFromKaryakartas(mockKar));
      return;
    }

    setLoadingProfile(true);
    try {
      const res = await superAdminApi.getCandidateProfile(initialCandidate.id);
      if (res.success && res.data?.candidate) {
        const c = res.data.candidate as CandidateRecord;
        setCandidate(c);
        syncFormsFromRecord(c);
        const list = (res.data.karyakartas || []) as KaryakartaRow[];
        setKaryakartas(list);
        setKaryakartaModuleAccess(buildModuleMapFromKaryakartas(list));
        setFeatureEntitlements(
          res.data.featureEntitlements || DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
        );
        setDefaultKaryakartaPerms(res.data.defaultKaryakartaPermissions || []);
        setSubRequests(res.data.subscriptionRequests || []);
      }
      const campRes = await superAdminApi.getCampaignTelemetry({
        candidateId: initialCandidate.id,
      });
      if (campRes.success && campRes.data) {
        const sum = (campRes.data.candidateSummaries || []).find(
          (s: any) => s.id === initialCandidate.id,
        );
        if (sum) {
          setCampChannels({
            whatsapp: {
              enabled: Boolean(sum.whatsappEnabled),
              sent: Number(sum.whatsappUsed || 0),
              balance: Number(sum.whatsappBalance || 0),
              active: Number(sum.whatsappActiveCampaigns || 0),
            },
            sms: {
              enabled: Boolean(sum.smsEnabled),
              sent: Number(sum.smsUsed || 0),
              balance: Number(sum.smsBalance || 0),
              active: Number(sum.smsActiveCampaigns || 0),
            },
            voice: {
              enabled: Boolean(sum.voiceEnabled),
              sent: Number(sum.voiceCallsTotal || 0),
              balance: Number(sum.voiceBalanceMins || 0),
              active: Number(sum.voiceActiveCampaigns || 0),
            },
          });
        }
        const candReqs = (campRes.data.quotaRequests || []).filter(
          (q: any) => q.organizationId === initialCandidate.id,
        );
        setCampEnquiries(candReqs);
      }
    } catch {
      // Keep initialCandidate if profile fetch fails
    } finally {
      setLoadingProfile(false);
    }
  }, [initialCandidate.id, syncFormsFromRecord]);

  useEffect(() => {
    loadFullProfile();
  }, [loadFullProfile]);

  const handleSaveSection = async (payload: Record<string, any>, successMsg: string) => {
    setSavingSection(true);
    try {
      if (IS_DEV_PREVIEW) {
        const next = { ...candidate, ...payload } as CandidateRecord;
        setCandidate(next);
        onUpdateCandidate(next);
        toast(successMsg, "success");
        return;
      }
      const res = await superAdminApi.updateCandidateProfile(candidate.id, payload);
      if (res.success && res.data?.candidate) {
        const updated = res.data.candidate as CandidateRecord;
        setCandidate(updated);
        syncFormsFromRecord(updated);
        if (res.data.karyakartas) {
          setKaryakartas(res.data.karyakartas);
          setKaryakartaModuleAccess(buildModuleMapFromKaryakartas(res.data.karyakartas));
        }
        onUpdateCandidate(updated);
        toast(successMsg, "success");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save changes.", "error");
    } finally {
      setSavingSection(false);
    }
  };

  const handleUpdateKaryakarta = async (
    karyakartaId: string,
    payload: {
      status?: "ACTIVE" | "SUSPENDED" | "BLOCKED";
      hasAiSeat?: boolean;
      assignedBooths?: string[];
      resetActivationKey?: boolean;
    },
    msg: string,
  ) => {
    try {
      if (IS_DEV_PREVIEW) {
        setKaryakartas((prev) =>
          prev.map((k) => (k.id === karyakartaId ? { ...k, ...payload } : k)),
        );
        toast(msg, "success");
        return;
      }
      const res = await superAdminApi.updateCandidateKaryakarta(
        candidate.id,
        karyakartaId,
        payload,
      );
      if (res.success && res.data) {
        setKaryakartas((prev) =>
          prev.map((k) => (k.id === karyakartaId ? { ...k, ...res.data } : k)),
        );
        toast(msg, "success");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update Karyakarta.", "error");
    }
  };

  const handleToggleStatus = async () => {
    const nextStatus = candidate.status === "Active" ? "Inactive" : "Active";
    if (!IS_DEV_PREVIEW) {
      await superAdminApi.toggleCandidateStatus(candidate.id);
    }
    const updated = { ...candidate, status: nextStatus } as CandidateRecord;
    setCandidate(updated);
    onUpdateCandidate(updated);
    toast(ui("Candidate account is now marked as") + " " + String(nextStatus) + ".", "info");
  };

  const handleResetPassword = async (channel: "whatsapp" | "email") => {
    if (IS_DEV_PREVIEW) {
      toast(
        ui("Password reset instructions dispatched to") + " " + String(channel === "whatsapp" ? candidate.phone : candidate.email) + " " + ui("via") + " " + String(channel.toUpperCase()) + ".",
        "info",
      );
      return;
    }
    try {
      const targetId = candidate.adminUserId || candidate.id;
      const resData = await apiFetch<{ message?: string; devOtp?: string }>(
        `/auth/users/${targetId}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({
            deliveryChannel: channel === "email" ? "EMAIL" : "WHATSAPP",
            requirePasswordChangeOnLogin: true,
          }),
        },
      );
      const devNotice = resData?.data?.devOtp ? ` (Dev OTP: ${resData.data.devOtp})` : "";
      toast(
        ui("Password reset dispatched via") + " " + String(channel.toUpperCase()) + "." + String(devNotice),
        "info",
      );
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Failed to dispatch password reset.",
        "error",
      );
    }
  };

  const selectTab = (tab: TabKey) => {
    setActiveTab(tab);
    if (tab === "campaign") {
      router.replace(`/super-admin/candidates/${encodeURIComponent(candidate.id)}/campaign`);
    } else if (tab === "ai") {
      router.replace(`/super-admin/candidates/${encodeURIComponent(candidate.id)}/ai`);
    } else if (pathname.endsWith("/campaign") || pathname.endsWith("/ai")) {
      router.replace(`/super-admin/candidates/${encodeURIComponent(candidate.id)}`);
    }
  };

  const isDemo = candidate.accountType === "Demo";
  const userUsagePercent = Math.min(
    Math.round(((karyakartas.length || candidate.usersUsed) / (candidate.usersAllowed || 1)) * 100),
    100,
  );
  const nativeLangMeta = getLanguageOptionByCode(accountForm.nativeLanguage);

  const TABS: { key: TabKey; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "account", label: "Account" },
    { key: "party", label: "Party & Symbol" },
    { key: "election", label: "Election & Geography" },
    { key: "subscription", label: "Subscription & Quotas" },
    { key: "branding", label: "Branding & App" },
    { key: "access", label: "Access Control" },
    { key: "karyakartas", label: `Karyakartas (${karyakartas.length})` },
    { key: "campaign", label: "Campaign" },
    { key: "ai", label: "AI" },
    { key: "enquiries", label: `Enquiries (${subRequests.length})` },
    { key: "security", label: "Credentials & Actions" },
  ];

  const filteredKaryakartas = karyakartas.filter((k) => {
    const q = karSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      k.name.toLowerCase().includes(q) ||
      k.phone.toLowerCase().includes(q) ||
      (k.assignedBooths || []).some((b) => b.toLowerCase().includes(q))
    );
  });

  const aiEnabledKaryakartas = karyakartas.filter((k) => k.hasAiSeat).length;
  const aiSlotLimit = candidate.aiSeats || 15;
  const aiAllocatedCredits = candidate.aiAccess ? aiSlotLimit * 100000 : 0;
  const aiUsedCredits = candidate.aiAccess ? aiEnabledKaryakartas * 45000 : 0;
  const aiPct =
    aiAllocatedCredits > 0 ? Math.min(100, Math.round((aiUsedCredits / aiAllocatedCredits) * 100)) : 0;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={onBack}
          leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
        >
          {ui("Back to Candidate Directory")}
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadFullProfile}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loadingProfile ? "animate-spin" : ""}`} />}
          >
            {ui("Refresh Telemetry")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCredentialModalOpen(true)}
            leftIcon={<Key className="w-3.5 h-3.5" />}
          >
            {ui("Dispatch Credentials")}
          </Button>
          <Button
            variant={candidate.status === "Active" ? "outline" : "primary"}
            size="sm"
            onClick={handleToggleStatus}
            leftIcon={
              candidate.status === "Active" ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )
            }
          >
            {candidate.status === "Active" ? ui("Deactivate Account") : ui("Reactivate Account")}
          </Button>
        </div>
      </div>

      {/* Header Profile Banner */}
      <div className="p-5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-xl bg-[#2087FE] text-white font-bold text-xl flex items-center justify-center flex-shrink-0 shadow-sm">
            {candidate.name.charAt(0)}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-[#010627] dark:text-[#F5F6F6]">
                {candidate.name}
              </h1>
              <span className="text-sm font-medium text-[#717785] dark:text-[#94A3B8]">
                ({candidate.marathiName})
              </span>
              <span className="text-xs font-mono px-2 py-0.5 rounded font-semibold bg-[#E0EDFE] dark:bg-[#072439] text-[#010627] dark:text-[#F5F6F6]">
                {candidate.id}
              </span>
              <Badge variant={candidate.status === "Active" ? "success" : "neutral"} withDot>
                {candidate.status}
              </Badge>
              <Badge variant={isDemo ? "warning" : "purple"}>
                {isDemo ? ui("14-Day Pilot Demo") : ui("Commercial Permanent")}
              </Badge>
            </div>
            <div className="text-xs text-[#717785] dark:text-[#94A3B8]">
              {candidate.party} • {candidate.electionType} • {candidate.geography} {ui("• Distributor:")}{" "}
              <strong className="text-[#010627] dark:text-[#F5F6F6]">
                {candidate.acquisitionDistributor}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Vitals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("Karyakartas")}</div>
          <div className="text-base font-bold mt-0.5">
            {karyakartas.length || candidate.usersUsed} / {candidate.usersAllowed}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("Plan Tier")}</div>
          <div className="text-xs font-bold mt-1 truncate">{candidate.planName}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("AI Intelligence")}</div>
          <div className="text-xs font-bold mt-1 flex items-center gap-1">
            <Sparkles
              className={`w-3 h-3 ${candidate.aiAccess ? "text-[#FC7C36]" : "text-[#717785]"}`}
            />
            {candidate.aiAccess ? `${candidate.aiSeats || 5} Seats Active` : ui("Disabled")}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("Campaign Status")}</div>
          <div className="text-xs font-bold mt-1 text-[#12CF94]">{candidate.campaignStatus}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("Native Language")}</div>
          <div className="text-xs font-bold mt-1 text-[#2087FE]">{nativeLangMeta.label}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237]">
          <div className="text-[10px] uppercase font-semibold text-[#717785]">{ui("Pending Enquiries")}</div>
          <div className="text-xs font-bold mt-1">
            {subRequests.filter((s) => s.status === "PENDING").length} {ui("Open")}
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="border-b border-[#ACB9D1] dark:border-[#0e3554] flex items-center gap-1.5 overflow-x-auto text-xs font-medium pb-px">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => selectTab(tab.key)}
            className={`px-3 py-2.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.key
                ? "border-[#2087FE] text-[#2087FE] font-semibold"
                : "border-transparent text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="p-5 sm:p-6 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs">
        {/* 1. OVERVIEW */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-2.5">
              <span className="font-semibold uppercase tracking-wider text-[11px] block">
                {ui("Candidate & Contact")}
              </span>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Full Name (English)")}</span>
                <span className="font-medium">{candidate.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Full Name (")}{nativeLangMeta.label})</span>
                <span className="font-medium">{candidate.marathiName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Phone / WhatsApp")}</span>
                <span className="font-mono">{candidate.phone}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#717785]">{ui("Email Address")}</span>
                <span className="font-mono">{candidate.email}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-2.5">
              <span className="font-semibold uppercase tracking-wider text-[11px] block">
                {ui("Electoral Scope & App")}
              </span>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Election Tier")}</span>
                <span className="font-medium">{candidate.electionType}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Jurisdiction")}</span>
                <span className="font-medium">{candidate.geography}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#ACB9D1]/30">
                <span className="text-[#717785]">{ui("Party & Symbol")}</span>
                <span className="font-medium">
                  {candidate.party} ({candidate.symbol})
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#717785]">{ui("Branded App")}</span>
                <span className="font-medium">{candidate.appName}</span>
              </div>
            </div>
          </div>
        )}

        {/* 2. ACCOUNT (Editable) */}
        {activeTab === "account" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveSection(accountForm, "Candidate account details updated.");
            }}
            className="space-y-4 max-w-2xl text-xs"
          >
            <h3 className="text-sm font-semibold">{ui("Personal & Account Details")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Full Name (English)")}</label>
                <input
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">
                  {ui("Native Language")}
                </label>
                <select
                  value={accountForm.nativeLanguage}
                  onChange={(e) =>
                    setAccountForm({ ...accountForm, nativeLanguage: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                >
                  {INDIAN_NATIVE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">
                  {ui("Full Name (")}{nativeLangMeta.label})
                </label>
                <input
                  value={accountForm.marathiName}
                  onChange={(e) =>
                    setAccountForm({ ...accountForm, marathiName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Email")}</label>
                <input
                  type="email"
                  value={accountForm.email}
                  onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Phone / WhatsApp")}</label>
                <input
                  value={accountForm.phone}
                  onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] font-mono"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Username (Read-only)")}</label>
                <input
                  readOnly
                  value={candidate.username}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-slate-100 dark:bg-[#072439]/60 font-mono"
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingSection}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {ui("Save Account Changes")}
            </Button>
          </form>
        )}

        {/* 3. PARTY & SYMBOL (Editable) */}
        {activeTab === "party" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveSection(partyForm, "Party & symbol updated.");
            }}
            className="space-y-4 max-w-2xl text-xs"
          >
            <h3 className="text-sm font-semibold">{ui("Party Affiliation & Voting Symbol")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Party Name (English)")}</label>
                <input
                  value={partyForm.party}
                  onChange={(e) => setPartyForm({ ...partyForm, party: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">
                  {ui("Party Name (")}{nativeLangMeta.label})
                </label>
                <input
                  value={partyForm.partyMarathi}
                  onChange={(e) => setPartyForm({ ...partyForm, partyMarathi: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Official Voting Symbol")}</label>
                <input
                  value={partyForm.symbol}
                  onChange={(e) => setPartyForm({ ...partyForm, symbol: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Contestant Type")}</label>
                <select
                  value={partyForm.candidateType}
                  onChange={(e) => setPartyForm({ ...partyForm, candidateType: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                >
                  <option value="Single Contestant">{ui("Single Contestant")}</option>
                  <option value="Independent">{ui("Independent")}</option>
                  <option value="Panel / Alliance">{ui("Panel / Alliance")}</option>
                </select>
              </div>
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingSection}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {ui("Save Party & Symbol")}
            </Button>
          </form>
        )}

        {/* 4. ELECTION & GEOGRAPHY (Editable) */}
        {activeTab === "election" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveSection(electionForm, "Election & geographic jurisdiction updated.");
            }}
            className="space-y-4 max-w-2xl text-xs"
          >
            <h3 className="text-sm font-semibold">{ui("Election Jurisdiction & Booth Allocation")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Election Category")}</label>
                <select
                  value={electionForm.electionType}
                  onChange={(e) =>
                    setElectionForm({ ...electionForm, electionType: e.target.value as any })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                >
                  {[
                    "Lok Sabha",
                    "Vidhan Sabha",
                    "Municipal Corporation",
                    "Zilla Parishad",
                    "Panchayat Samiti",
                    "Nagar Parishad",
                    "Gram Panchayat",
                    "Legislative Council (MLC)",
                  ].map((t) => (
                    <option key={t} value={t}>
                      {ui(t)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Election Year")}</label>
                <input
                  value={electionForm.electionYear}
                  onChange={(e) =>
                    setElectionForm({ ...electionForm, electionYear: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("State / UT")}</label>
                <select
                  value={electionForm.state}
                  onChange={(e) => {
                    const st = getStateInfo(e.target.value);
                    setElectionForm({
                      ...electionForm,
                      state: e.target.value,
                      district: st?.districts[0] || electionForm.district,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                >
                  {INDIA_STATES_AND_UTS.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("District / City")}</label>
                <input
                  value={electionForm.district}
                  onChange={(e) => setElectionForm({ ...electionForm, district: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
            </div>
            <div>
              <label className="text-[#717785] block mb-1 font-semibold">
                {ui("Constituency / Jurisdiction Segment")}
              </label>
              <input
                value={electionForm.constituencyName}
                onChange={(e) =>
                  setElectionForm({ ...electionForm, constituencyName: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingSection}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {ui("Save Election & Geography")}
            </Button>
          </form>
        )}

        {/* 5. SUBSCRIPTION & QUOTAS (Editable) */}
        {activeTab === "subscription" && (
          <div className="space-y-4 max-w-xl text-xs">
            <h3 className="text-sm font-semibold">{ui("Subscription Plan & Field Cadre Quota")}</h3>
            <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-[#717785]">{ui("Active Field Workers")}</span>
                <span className="font-bold">
                  {karyakartas.length || candidate.usersUsed} / {candidate.usersAllowed}
                </span>
              </div>
              <div className="w-full bg-[#ACB9D1]/30 h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    userUsagePercent > 90 ? "bg-[#FC7C36]" : "bg-[#2087FE]"
                  }`}
                  style={{ width: `${userUsagePercent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Subscription Plan")}</label>
                <select
                  value={subForm.planType}
                  onChange={(e) =>
                    setSubForm({ ...subForm, planType: e.target.value as OrganizationPlanType })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                >
                  <option value={OrganizationPlanType.ELECTION_MODULE}>{ui("Election Module")}</option>
                  <option value={OrganizationPlanType.OFFICE_12M}>{ui("Office 12 Months")}</option>
                  <option value={OrganizationPlanType.OFFICE_6M}>{ui("Office 6 Months")}</option>
                  <option value={OrganizationPlanType.OFFICE_1M}>{ui("Office 1 Month")}</option>
                  <option value={OrganizationPlanType.TRIAL_5D}>{ui("Trial Demo Sandbox")}</option>
                </select>
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Authorized AI Seats")}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={subForm.aiSeats}
                  onChange={(e) => setSubForm({ ...subForm, aiSeats: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] cursor-pointer">
              <div>
                <div className="font-semibold">{ui("INDIATA AI Intelligence Mode")}</div>
                <div className="text-[11px] text-[#717785]">
                  {ui("Included in plan? Toggle AI entitlement for this candidate.")}
                </div>
              </div>
              <input
                type="checkbox"
                checked={subForm.aiAccess}
                onChange={(e) => setSubForm({ ...subForm, aiAccess: e.target.checked })}
                className="w-4 h-4 rounded text-[#2087FE]"
              />
            </label>

            <Button
              variant="primary"
              size="sm"
              isLoading={savingSection}
              onClick={() => handleSaveSection(subForm, "Subscription & AI quotas updated.")}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {ui("Save Subscription & Quotas")}
            </Button>
          </div>
        )}

        {/* 6. BRANDING & APP (Editable) */}
        {activeTab === "branding" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveSection(brandingForm, "White-label branding & app settings updated.");
            }}
            className="space-y-4 max-w-2xl text-xs"
          >
            <h3 className="text-sm font-semibold">{ui("White-label Application & Support Settings")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Branded App Title")}</label>
                <input
                  value={brandingForm.appName}
                  onChange={(e) => setBrandingForm({ ...brandingForm, appName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Candidate Support No.")}</label>
                <input
                  value={brandingForm.supportNumber}
                  onChange={(e) =>
                    setBrandingForm({ ...brandingForm, supportNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Facebook Link")}</label>
                <input
                  value={brandingForm.facebookUrl}
                  onChange={(e) => setBrandingForm({ ...brandingForm, facebookUrl: e.target.value })}
                  placeholder="https://facebook.com/..."
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
              <div>
                <label className="text-[#717785] block mb-1 font-semibold">{ui("Instagram Link")}</label>
                <input
                  value={brandingForm.instagramUrl}
                  onChange={(e) =>
                    setBrandingForm({ ...brandingForm, instagramUrl: e.target.value })
                  }
                  placeholder="https://instagram.com/..."
                  className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { key: "pdfAccess", label: "PDF Export" },
                { key: "excelAccess", label: "Excel Export" },
                { key: "imageAccess", label: "Allow Image" },
                { key: "apkAccess", label: "Build APK" },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center gap-2 p-2.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] cursor-pointer font-semibold"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(brandingForm[toggle.key as keyof typeof brandingForm])}
                    onChange={(e) =>
                      setBrandingForm({ ...brandingForm, [toggle.key]: e.target.checked })
                    }
                  />
                  <span>{ui(toggle.label)}</span>
                </label>
              ))}
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={savingSection}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              {ui("Save Branding & App")}
            </Button>
          </form>
        )}

        {/* 7. ACCESS CONTROL (Candidate + Scoped Karyakarta Delegation) */}
        {activeTab === "access" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">
                  {ui("Candidate Feature Entitlements & Karyakarta Portal Access")}
                </h3>
                <p className="text-xs text-[#717785]">
                  {ui("Changes sync immediately across Candidate War Room and Karyakarta Mobile/Web portals.")}
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                isLoading={savingSection}
                onClick={() =>
                  handleSaveSection(
                    {
                      featureEntitlements,
                      karyakartaModuleAccess,
                      defaultKaryakartaPermissions: defaultKaryakartaPerms,
                    },
                    "Candidate & Karyakarta feature access saved.",
                  )
                }
                leftIcon={<Save className="w-3.5 h-3.5" />}
              >
                {ui("Save Access Control")}
              </Button>
            </div>

            <CandidateEntitlementsEditor
              mode="control-panel"
              candidateName={candidate.name}
              featureEntitlements={featureEntitlements}
              onChangeEntitlements={setFeatureEntitlements}
              karyakartas={karyakartas}
              karyakartaModuleAccess={karyakartaModuleAccess}
              onChangeKaryakartaAccess={setKaryakartaModuleAccess}
              defaultKaryakartaPermissions={defaultKaryakartaPerms}
              onChangeDefaultKaryakartaPermissions={setDefaultKaryakartaPerms}
            />
          </div>
        )}

        {/* 8. KARYAKARTAS (View & Control all Karyakartas under this Candidate) */}
        {activeTab === "karyakartas" && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#2087FE]" />
                  <span>{ui("All Karyakartas under")} {candidate.name}</span>
                </h3>
                <p className="text-[#717785]">
                  {ui("Manage active status, AI seats, booth assignments, and activation keys.")}
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#717785] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={karSearch}
                  onChange={(e) => setKarSearch(e.target.value)}
                  placeholder={ui("Search Karyakarta or booth...")}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#0e3554] rounded-xl">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                    <th className="py-3 px-4">{ui("Karyakarta")}</th>
                    <th className="py-3 px-3">{ui("Assigned Booths")}</th>
                    <th className="py-3 px-3">{ui("AI Seat")}</th>
                    <th className="py-3 px-3">{ui("Status")}</th>
                    <th className="py-3 px-4 text-right">{ui("Controls")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
                  {filteredKaryakartas.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#717785]">
                        {ui("No Karyakartas registered under this candidate.")}
                      </td>
                    </tr>
                  ) : (
                    filteredKaryakartas.map((k) => (
                      <tr key={k.id} className="hover:bg-[#F3F8FD]/50 dark:hover:bg-[#072439]/50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#010627] dark:text-[#F5F6F6]">{k.name}</div>
                          <div className="text-[11px] text-[#717785] font-mono">{k.phone}</div>
                        </td>
                        <td className="py-3 px-3">
                          {editingBoothKarId === k.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                value={boothInput}
                                onChange={(e) => setBoothInput(e.target.value)}
                                placeholder="e.g. 101, 102"
                                className="w-28 px-2 py-1 rounded border border-[#2087FE] text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const booths = boothInput
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  handleUpdateKaryakarta(
                                    k.id,
                                    { assignedBooths: booths },
                                    `Updated booth assignment for ${k.name}.`,
                                  );
                                  setEditingBoothKarId(null);
                                }}
                                className="px-2 py-1 rounded bg-[#2087FE] text-white text-[10.5px] font-bold cursor-pointer"
                              >
                                {ui("Save")}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBoothKarId(k.id);
                                setBoothInput((k.assignedBooths || []).join(", "));
                              }}
                              className="text-[#2087FE] hover:underline font-mono cursor-pointer"
                            >
                              {k.assignedBooths && k.assignedBooths.length > 0
                                ? `Booths: ${k.assignedBooths.join(", ")}`
                                : ui("Assign Booths")}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateKaryakarta(
                                k.id,
                                { hasAiSeat: !k.hasAiSeat },
                                `AI Seat ${!k.hasAiSeat ? "granted" : "revoked"} for ${k.name}.`,
                              )
                            }
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${
                              k.hasAiSeat
                                ? "bg-purple-100 text-purple-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {k.hasAiSeat ? ui("AI Enabled") : ui("No AI")}
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              k.status === "ACTIVE"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-100 text-rose-700"
                            }`}
                          >
                            {k.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateKaryakarta(
                                k.id,
                                {
                                  status: k.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                                },
                                `${k.name} is now ${k.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"}.`,
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              k.status === "ACTIVE"
                                ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                                : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                            }`}
                          >
                            {k.status === "ACTIVE" ? ui("Suspend") : ui("Activate")}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateKaryakarta(
                                k.id,
                                { resetActivationKey: true },
                                `New activation key generated for ${k.name}.`,
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] text-[11px] font-semibold hover:bg-[#F3F8FD] cursor-pointer"
                          >
                            {ui("Reset Key")}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 9. CAMPAIGN TAB (/super-admin/candidates/:id/campaign) */}
        {activeTab === "campaign" && (
          <div className="space-y-6 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    key: "whatsapp" as const,
                    title: "WhatsApp",
                    icon: <MessageSquare className="w-4 h-4 text-emerald-600" />,
                    unit: "Credits",
                    sub: "Meta WhatsApp Cloud API Connected",
                  },
                  {
                    key: "sms" as const,
                    title: "SMS",
                    icon: <Send className="w-4 h-4 text-blue-600" />,
                    unit: "Credits",
                    sub: "TRAI DLT Template Approved",
                  },
                  {
                    key: "voice" as const,
                    title: "AI Voice Calling",
                    icon: <PhoneCall className="w-4 h-4 text-purple-600" />,
                    unit: "mins",
                    sub: "AI Voice Gateway Active",
                  },
                ] as const
              ).map((ch) => {
                const st = campChannels[ch.key];
                return (
                  <div
                    key={ch.key}
                    className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#072439] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {ch.icon}
                        <span>{ch.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const chEnum =
                            ch.key === "sms"
                              ? "SMS"
                              : ch.key === "voice"
                                ? "AI_VOICE"
                                : "WHATSAPP";
                          const nextEnabled = !st.enabled;
                          setCampChannels((prev) => ({
                            ...prev,
                            [ch.key]: { ...prev[ch.key], enabled: nextEnabled },
                          }));
                          try {
                            if (!IS_DEV_PREVIEW) {
                              await superAdminApi.toggleCandidateChannelAccess(
                                candidate.id,
                                chEnum,
                                nextEnabled,
                              );
                            }
                            toast(
                              String(ch.title) + " " + String(nextEnabled ? "enabled" : "disabled") + " " + ui("for") + " " + String(candidate.name) + ".",
                              "info",
                            );
                          } catch {
                            toast(ui("Failed to update") + " " + String(ch.title) + " " + ui("status."), "error");
                          }
                        }}
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${
                          st.enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {st.enabled ? ui("Enabled") : ui("Disabled")}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div>
                        <div className="text-[10.5px] text-[#717785]">{ui("Usage")}</div>
                        <div className="font-bold text-sm">{st.sent.toLocaleString("en-IN")}</div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#717785]">{ui("Balance")}</div>
                        <div className="font-bold text-sm">
                          {st.balance.toLocaleString("en-IN")} {ch.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#717785]">{ui("Campaigns")}</div>
                        <div className="font-bold text-sm">{st.active} {ui("Active")}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-[#0e3554]">
                      <span className="text-[10.5px] text-emerald-600 font-semibold">{ch.sub}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const amount = ch.key === "voice" ? 5000 : 10000;
                          setCampChannels((prev) => ({
                            ...prev,
                            [ch.key]: { ...prev[ch.key], balance: st.balance + amount },
                          }));
                          try {
                            if (!IS_DEV_PREVIEW) {
                              await superAdminApi.rechargeCandidateChannel(candidate.id, {
                                channel:
                                  ch.key === "sms"
                                    ? "SMS"
                                    : ch.key === "voice"
                                      ? "AI_VOICE"
                                      : "WHATSAPP",
                                ...(ch.key === "whatsapp" ? { whatsappCredits: amount } : {}),
                                ...(ch.key === "sms" ? { smsCredits: amount } : {}),
                                ...(ch.key === "voice" ? { voiceMinutes: amount } : {}),
                              });
                            }
                            toast(
                              ui("Recharged +") + String(amount.toLocaleString("en-IN")) + " " + String(ch.unit) + " " + ui("for") + " " + String(ch.title) + ".",
                              "success",
                            );
                          } catch {
                            toast(ui("Recharge failed for") + " " + String(ch.title) + ".", "error");
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2087FE] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {ui("Recharge")}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Candidate Campaign Enquiries */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">{ui("Candidate Campaign Enquiries")}</h3>
                <div className="flex items-center gap-1.5">
                  {(["ALL", "WhatsApp", "SMS", "AI Voice"] as const).map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => setCampEnquiryFilter(pill)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                        campEnquiryFilter === pill
                          ? "bg-[#2087FE] text-white"
                          : "bg-[#F3F8FD] dark:bg-[#072439] text-[#717785]"
                      }`}
                    >
                      {pill === "ALL" ? ui("All") : pill}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const filtered = campEnquiries.filter((q) => {
                  if (campEnquiryFilter === "ALL") return true;
                  return q.channelLabel === campEnquiryFilter || q.requestType === "COMBO";
                });
                if (filtered.length === 0) {
                  return (
                    <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554] text-center text-[#717785]">
                      {ui("No pending or past")} {campEnquiryFilter === "ALL" ? "" : campEnquiryFilter + " "}{ui("enquiries for")} {candidate.name}.
                    </div>
                  );
                }
                return (
                  <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#0e3554] rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] uppercase text-[10.5px] font-bold">
                        <tr>
                          <th className="py-2.5 px-3">{ui("Request ID")}</th>
                          <th className="py-2.5 px-3">{ui("Channel")}</th>
                          <th className="py-2.5 px-3">{ui("Allocation")}</th>
                          <th className="py-2.5 px-3">{ui("Status")}</th>
                          <th className="py-2.5 px-3 text-right">{ui("Actions")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554]">
                        {filtered.map((q) => (
                          <tr key={q.id}>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#2087FE]">{q.id}</td>
                            <td className="py-2.5 px-3 font-semibold">{q.channelLabel}</td>
                            <td className="py-2.5 px-3">
                              {q.whatsappCredits > 0 ? `WA ${q.whatsappCredits} ` : ""}
                              {q.smsCredits > 0 ? `SMS ${q.smsCredits} ` : ""}
                              {q.voiceCredits > 0 ? `Voice ${q.voiceCredits}m` : ""}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                {q.status.replace(/_/g, " ")}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right space-x-1.5">
                              {q.status === "PENDING_SUPER_ADMIN" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await superAdminApi.approveCampaignQuotaRequest(q.id);
                                      toast(ui("Approved") + " " + String(q.id) + " " + ui("and credited balance."), "success");
                                      void loadFullProfile();
                                    }}
                                    className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10.5px]"
                                  >
                                    {ui("Approve")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await superAdminApi.rejectCampaignQuotaRequest(q.id, "Declined from Candidate Profile");
                                      toast(ui("Rejected") + " " + String(q.id) + ".", "info");
                                      void loadFullProfile();
                                    }}
                                    className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10.5px]"
                                  >
                                    {ui("Reject")}
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* 10. AI TAB (/super-admin/candidates/:id/ai — Plan-Driven, NO AI Enquiries Table) */}
        {activeTab === "ai" && (
          <div className="space-y-6 text-xs">
            {/* Active AI Plan & Credits Card */}
            <div className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#072439] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Bot className="w-5 h-5 text-[#2087FE]" />
                  <div>
                    <h3 className="text-sm font-bold">{ui("Active AI Plan & Credits")}</h3>
                    <p className="text-[11px] text-[#717785]">
                      {ui("Plan-driven AI Governance synced with Subscriptions & AI Access Control")}
                    </p>
                  </div>
                </div>

                {candidate.aiAccess ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        handleSaveSection(
                          { aiAccess: true, aiSeats: (candidate.aiSeats || 5) + 5 },
                          "Topped up AI credit pool (+5 seats / 500K credits).",
                        )
                      }
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                    >
                      {ui("Top-up Credits")}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() =>
                        handleSaveSection(
                          { aiAccess: false },
                          `AI access revoked for ${candidate.name}.`,
                        )
                      }
                    >
                      {ui("Revoke AI Access")}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => selectTab("subscription")}
                  >
                    {ui("Upgrade Plan for AI")}
                  </Button>
                )}
              </div>

              {candidate.aiAccess ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-bold">
                      {candidate.planName} {ui("(AI Included)")}
                    </span>
                    <span className="font-mono">
                      {aiUsedCredits.toLocaleString("en-IN")} {ui("Used /")}{" "}
                      {aiAllocatedCredits.toLocaleString("en-IN")} {ui("Allocated (")}{aiPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-[#011A2D] overflow-hidden">
                    <div
                      className="h-full bg-[#2087FE] rounded-full"
                      style={{ width: `${aiPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 flex items-center justify-between">
                  <span>
                    <strong>{ui("AI not included in current plan.")}</strong> {ui("Upgrade the candidate's subscription plan to unlock AI credits and Karyakarta AI seats.")}
                  </span>
                </div>
              )}
            </div>

            {/* Embedded Candidate & Karyakarta AI Access Control Table */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold">{ui("Candidate & Karyakarta Access Control")}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-[#2087FE]">
                    {aiEnabledKaryakartas} / {aiSlotLimit} {ui("AI Slots Used")}
                  </span>
                </div>
                <input
                  value={aiUserSearch}
                  onChange={(e) => setAiUserSearch(e.target.value)}
                  placeholder={ui("Search users...")}
                  className="px-3 py-1.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] text-xs"
                />
              </div>

              <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#0e3554] rounded-xl">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] uppercase text-[10.5px] font-bold border-b border-[#E2E8F0] dark:border-[#0e3554]">
                      <th className="py-3 px-4">{ui("User & Role")}</th>
                      <th className="py-3 px-3">{ui("Assigned Area / Booth")}</th>
                      <th className="py-3 px-3">{ui("Daily Limit")}</th>
                      <th className="py-3 px-3">{ui("AI Access Status")}</th>
                      <th className="py-3 px-4 text-right">{ui("Action")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554]">
                    <tr className="bg-blue-50/40 dark:bg-[#072439]/40">
                      <td className="py-3 px-4 font-bold">
                        {candidate.name}{" "}
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-blue-100 text-[#2087FE] text-[10px]">
                          {ui("Candidate")}
                        </span>
                      </td>
                      <td className="py-3 px-3">{candidate.geography}</td>
                      <td className="py-3 px-3">{ui("Unlimited")}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-700">
                          {candidate.aiAccess ? ui("Enabled") : ui("Disabled")}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-[11px] font-semibold text-[#717785]">
                        {ui("Master Access")}
                      </td>
                    </tr>
                    {karyakartas
                      .filter((k) => k.name.toLowerCase().includes(aiUserSearch.trim().toLowerCase()))
                      .map((k) => (
                        <tr key={k.id}>
                          <td className="py-3 px-4 font-bold">
                            {k.name}{" "}
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                              {ui("Karyakarta")}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {(k.assignedBooths || []).length > 0
                              ? `Booths: ${k.assignedBooths!.join(", ")}`
                              : ui("All Assigned Booths")}
                          </td>
                          <td className="py-3 px-3">{ui("5,000 / day")}</td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                k.hasAiSeat
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {k.hasAiSeat ? ui("Enabled") : ui("Disabled")}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateKaryakarta(
                                  k.id,
                                  { hasAiSeat: !k.hasAiSeat },
                                  `AI access ${!k.hasAiSeat ? "granted" : "revoked"} for ${k.name}.`,
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                k.hasAiSeat
                                  ? "bg-rose-50 text-rose-600 hover:bg-rose-100"
                                  : "bg-[#2087FE] text-white hover:bg-[#1A77E8]"
                              }`}
                            >
                              {k.hasAiSeat ? ui("Revoke") : ui("Grant")}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 11. ENQUIRIES */}
        {activeTab === "enquiries" && (
          <div className="space-y-3 text-xs">
            <h3 className="text-sm font-semibold">{ui("Candidate Subscription & Service Enquiries")}</h3>
            {subRequests.length === 0 ? (
              <div className="p-6 text-center text-[#717785] border border-dashed border-[#ACB9D1] rounded-xl">
                <ShieldCheck className="w-5 h-5 mx-auto mb-1 text-[#717785]" />
                {ui("No subscription enquiries logged for this candidate.")}
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9] dark:divide-[#0e3554] border border-[#E2E8F0] rounded-xl">
                {subRequests.map((req) => (
                  <div key={req.id} className="p-3 flex items-center justify-between">
                    <div>
                      <div className="font-bold">{req.planName}</div>
                      <div className="text-[11px] text-[#717785] font-mono">
                        {req.referenceId} • {req.durationLabel}
                      </div>
                    </div>
                    <Badge variant={req.status === "ACTIVE" ? "success" : "warning"}>
                      {req.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 12. CREDENTIALS & ACTIONS */}
        {activeTab === "security" && (
          <div className="space-y-4 max-w-xl text-xs">
            <h3 className="text-sm font-semibold">{ui("Credential Management & Security Guards")}</h3>
            <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-3">
              <span className="font-semibold block">{ui("Dispatched Administrative Recovery Links")}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleResetPassword("whatsapp")}
                  leftIcon={<Send className="w-3.5 h-3.5" />}
                >
                  {ui("Reset via WhatsApp")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleResetPassword("email")}
                  leftIcon={<Mail className="w-3.5 h-3.5" />}
                >
                  {ui("Reset via Email")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Credential Delivery Modal */}
      <CredentialDeliveryModal
        isOpen={isCredentialModalOpen}
        onClose={() => setIsCredentialModalOpen(false)}
        candidate={candidate}
      />
    </div>
  );
}
