"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Phone,
  Play,
  PlayCircle,
  Vote,
  Check,
  Building2,
  BarChart2,
  Info,
  Sparkles,
  ArrowRight,
  X,
  ShoppingBag,
  Smartphone,
  Award,
  Printer,
  ExternalLink,
  Lock,
  Search,
  ChevronDown,
  Copy,
  Tag,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { useAuth } from "@/context/auth-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { apiFetch } from "@/lib/api-client";
import {
  ELECTION_TYPE_OPTIONS,
  STATE_UT_OPTIONS,
  getConstituenciesForSelection,
  loadSubscriptionRequests,
  submitCandidateSubscriptionRequest,
  loadPartnerStoreConfig,
  SUBSCRIPTION_UPDATED_EVENT,
  type SubscriptionRequestRecord,
  type PartnerStoreConfig,
  DEFAULT_PARTNER_STORE_CONFIG,
} from "@/lib/subscription-requests";

interface PlanItem {
  id: string;
  planType?: string;
  module: "ELECTION" | "OFFICE";
  name: string;
  durationLabel: string;
  durationMonths?: number;
  hasAiMode: boolean;
  tagline: string;
  popular: boolean;
  pricingStatus: "CUSTOM_QUOTE" | "CONFIGURED_TERMS";
  features: string[];
}

interface CatalogPlan {
  id: string;
  category: string;
  planType: string;
  name: string;
  durationDays: number;
  aiIncluded: boolean;
  isPopular: boolean;
  isActive: boolean;
  features: string[];
}

type LiveRequest = Omit<SubscriptionRequestRecord, "submittedAt"> & {
  organizationId: string;
  createdAt: string;
};

function displayRequest(request: LiveRequest): SubscriptionRequestRecord {
  return {
    ...request,
    submittedAt: new Date(request.createdAt).toLocaleString("en-IN"),
  };
}

interface TutorialItem {
  id: string;
  category: "DEMO" | "WAR_ROOM" | "VOTERS" | "FIELD" | "AI_MODE";
  title: string;
  duration: string;
  description: string;
  aiExclusive: boolean;
  isIntroDemo?: boolean;
}

interface ProductItem {
  id: string;
  name: string;
  category: string;
  description: string;
  imagePlaceholder: "EVM_DEMO" | "VOTER_SEARCH" | "MERCHANDISE" | "PRINTER";
  storeKey: "evmDemoUrl" | "voterKioskUrl" | "merchandiseUrl" | "PHONE_ONLY";
}

interface SearchableDropdownProps {
  value: string;
  placeholder: string;
  searchPlaceholder: string;
  options: readonly string[];
  disabled?: boolean;
  disabledHint?: string;
  onChange: (val: string) => void;
}

function SearchableDropdown({
  value,
  placeholder,
  searchPlaceholder,
  options,
  disabled = false,
  disabledHint,
  onChange,
}: SearchableDropdownProps) {
  const ui = useUiText("candidateDashboard");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
  }, [options, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setQuery("");
            setOpen((prev) => !prev);
          }
        }}
        className={`w-full mt-1 px-2.5 py-1.5 rounded-lg border text-left text-xs font-bold flex items-center justify-between gap-1.5 transition-colors ${
          disabled
            ? "bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 cursor-not-allowed"
            : "bg-white dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white hover:border-blue-400 cursor-pointer"
        }`}
      >
        <span className="truncate">
          {disabled && disabledHint ? disabledHint : value || placeholder}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute z-40 left-0 right-0 mt-1.5 bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] rounded-xl shadow-xl overflow-hidden min-w-[220px]">
          <div className="p-2 border-b border-slate-100 dark:border-[#29364A] relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-7 pr-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div className="max-h-48 overflow-y-auto py-1">
            {filtered.length > 0 ? (
              filtered.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    value === opt
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {value === opt && <Check className="w-3.5 h-3.5 shrink-0 text-blue-600" />}
                </button>
              ))
            ) : (
              <div className="px-3 py-2 text-[11px] text-slate-400 text-center">
                {ui("No matching options")}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SubscriptionPlansView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const supportPhone = "+91 98220 99000";

  // Editable 5-Field Cascading Context Bar State
  const [candidateName, setCandidateName] = useState(IS_DEV_PREVIEW ? "Adv. Vikram Patil" : "");
  const [partyName, setPartyName] = useState(IS_DEV_PREVIEW ? "Rashtriya Vikas Morcha" : "");
  const [selectedState, setSelectedState] = useState<string>(IS_DEV_PREVIEW ? "Maharashtra" : "");
  const [selectedElection, setSelectedElection] = useState<string>(IS_DEV_PREVIEW ? "Lok Sabha General Elections" : "");
  const [selectedConstituency, setSelectedConstituency] = useState<string>(
    IS_DEV_PREVIEW ? "34 - Pune Parliamentary Constituency" : ""
  );

  // Optional referral tag (pre-populated if candidate signed up via distributor)
  const previewReferral = {
    distributorId: "DIS-101",
    distributorName: "MahaMedia Political Solutions Pvt Ltd",
    referralCode: "DIST-MH-101",
  };

  // Partner Store Config synced from Super Admin
  const [storeConfig, setStoreConfig] = useState<PartnerStoreConfig>(
    IS_DEV_PREVIEW ? DEFAULT_PARTNER_STORE_CONFIG : {
      storeBaseUrl: "", evmDemoUrl: "", voterKioskUrl: "", merchandiseUrl: "", printerOrderPhone: "",
    }
  );

  // Subscription State synced across portals
  const [subscriptionStatus, setSubscriptionStatus] = useState<
    "PENDING" | "ACTIVE" | "DECLINED" | "EXPIRED" | "NO_REQUEST" | "UNAVAILABLE" | "LOADING"
  >(IS_DEV_PREVIEW ? "NO_REQUEST" : "LOADING");
  const [currentRequest, setCurrentRequest] = useState<SubscriptionRequestRecord | null>(null);

  const [catalog, setCatalog] = useState<CatalogPlan[] | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(!IS_DEV_PREVIEW);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const linkedReferral = IS_DEV_PREVIEW ? previewReferral : currentRequest;

  const [selectedModule, setSelectedModule] = useState<"ELECTION" | "OFFICE">("ELECTION");
  const [selectedPlanForReview, setSelectedPlanForReview] = useState<PlanItem | null>(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [activeVideoTitle, setActiveVideoTitle] = useState("INDIATA Platform Intro & War Room Demo");
  const [tutorialCategory, setTutorialCategory] = useState<
    "ALL" | "WAR_ROOM" | "VOTERS" | "FIELD" | "AI_MODE"
  >("ALL");
  const [showComparisonMatrix, setShowComparisonMatrix] = useState(false);

  useEffect(() => {
    if (!IS_DEV_PREVIEW) return;
    const syncState = () => {
      const own = loadSubscriptionRequests().find(
        (request) => request.candidateName.toLowerCase() === candidateName.toLowerCase(),
      );
      setCurrentRequest(own ?? null);
      setSubscriptionStatus(own?.status ?? "NO_REQUEST");
      setStoreConfig(loadPartnerStoreConfig());
    };
    syncState();
    window.addEventListener(SUBSCRIPTION_UPDATED_EVENT, syncState);
    window.addEventListener("storage", syncState);
    return () => {
      window.removeEventListener(SUBSCRIPTION_UPDATED_EVENT, syncState);
      window.removeEventListener("storage", syncState);
    };
  }, [candidateName]);

  useEffect(() => {
    if (IS_DEV_PREVIEW || !organizationId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setCurrentRequest(null);
    setSubscriptionStatus("LOADING");
    setCatalog(null);
    setCatalogLoading(true);
    void Promise.allSettled([
      apiFetch<{ currentRequest: LiveRequest | null }>("/subscriptions/requests/current", { signal }),
      apiFetch<CatalogPlan[]>("/subscriptions/plans", { signal }),
      apiFetch<PartnerStoreConfig>("/subscriptions/store-config", { signal }),
    ]).then(([requestResult, planResult, storeResult]) => {
      if (signal.aborted) return;

      const request = requestResult.status === "fulfilled" && requestResult.value.success
        ? requestResult.value.data?.currentRequest
        : undefined;
      if (request === null) {
        setSubscriptionStatus("NO_REQUEST");
      } else if (request?.organizationId === organizationId) {
        setCurrentRequest(displayRequest(request));
        setSubscriptionStatus(request.status);
      } else {
        setSubscriptionStatus("UNAVAILABLE");
      }

      if (planResult.status === "fulfilled" && planResult.value.success && Array.isArray(planResult.value.data)) {
        setCatalog(planResult.value.data.filter((plan) => plan.isActive && !plan.id.startsWith("default-")));
      }
      setCatalogLoading(false);

      if (storeResult.status === "fulfilled" && storeResult.value.success && storeResult.value.data) {
        setStoreConfig(storeResult.value.data);
      }
    });
    return () => controller.abort();
  }, [organizationId]);

  useEffect(() => {
    if (!IS_DEV_PREVIEW && user?.name) setCandidateName((value) => value || user.name);
  }, [user?.name]);

  const availableConstituencies = useMemo(
    () => getConstituenciesForSelection(selectedState, selectedElection),
    [selectedState, selectedElection]
  );

  const handleStateChange = (nextState: string) => {
    setSelectedState(nextState);
    setSelectedConstituency("");
  };

  const handleElectionChange = (nextElection: string) => {
    setSelectedElection(nextElection);
    setSelectedConstituency("");
  };

  // Available plans by module (Office Module updated to 1 Month and 12 Months)
  const previewPlans: PlanItem[] =
    selectedModule === "ELECTION"
      ? [
          {
            id: "plan-election-ai",
            module: "ELECTION",
            name: "Election Module with AI Mode",
            durationLabel: "Active until Election End Date + 15 Days",
            hasAiMode: true,
            tagline:
              "Complete war room intelligence with multimodal AI Strategy Bot, AI Calling & live voice agent outreach.",
            popular: true,
            pricingStatus: "CUSTOM_QUOTE",
            features: [
              "Complete War Room Dashboard & Real-Time Telemetry",
              "Global AI Mode & Strategy Advisor Bot (Unlimited Prompts)",
              "AI Voice Calling Outreach & Multi-Lingual Automated Campaigns",
              "Live Field Operations GPS Map & Turnout Projection",
              "Booth Intelligence Matrix & Swing Voter Identification",
              "Voter 360° Profile, Household Hierarchy & Roll Analytics",
              "Karyakarta Workforce & Task Management Dispatch",
              "Voter Slip Generator (Barcode & Family Bundling)",
              "Validity: Activation Date up to Election End Date + 15 Days Grace Period",
            ],
          },
          {
            id: "plan-election-no-ai",
            module: "ELECTION",
            name: "Election Module without AI Mode",
            durationLabel: "Active until Election End Date + 15 Days",
            hasAiMode: false,
            tagline:
              "Standard election campaign management, voter directory, slip printing and karyakarta tracking.",
            popular: false,
            pricingStatus: "CUSTOM_QUOTE",
            features: [
              "Complete War Room Dashboard & Standard Analytics",
              "AI Mode Not Included (AI Bot & AI Calling disabled)",
              "Live Field Operations GPS Map & Worker Check-ins",
              "Booth Matrix with Grade Ratings & BLO Coordination",
              "Voter Master Directory & Advanced Filter Segmentation",
              "Karyakarta Cadre Tracking & Survey Collection",
              "Voter Slip Printing & Distribution Accounting",
              "SMS & WhatsApp Manual Message Gateway Link",
              "Validity: Activation Date up to Election End Date + 15 Days Grace Period",
            ],
          },
        ]
      : [
          {
            id: "plan-office-1m-ai",
            module: "OFFICE",
            name: "Office – 1 Month with AI Mode",
            durationLabel: "1 Month Access",
            durationMonths: 1,
            hasAiMode: true,
            tagline:
              "Monthly public office desk, grievance resolution, and constituent engagement with AI Copilot.",
            popular: false,
            pricingStatus: "CONFIGURED_TERMS",
            features: [
              "Office & Public Grievance Ticketing System",
              "Global AI Mode & Citizen Issue Summarizer",
              "Constituent Master Phone Book & Follow-up Logs",
              "Ward & Local Development Project Tracker",
              "Letter & Recommendation Certificate Generator",
              "Karyakarta & Data Operator Roles Management",
              "1 Month Duration from Confirmed Activation Date",
            ],
          },
          {
            id: "plan-office-1m-no-ai",
            module: "OFFICE",
            name: "Office – 1 Month without AI Mode",
            durationLabel: "1 Month Access",
            durationMonths: 1,
            hasAiMode: false,
            tagline:
              "Core 1-month public office management and grievance tracker without automated AI features.",
            popular: false,
            pricingStatus: "CONFIGURED_TERMS",
            features: [
              "Public Grievance Ticketing Desk",
              "AI Mode Not Included",
              "Constituent Contact Book & Visitor Register",
              "Letter Drafts & Official Recommendation Records",
              "Standard Role Permissions",
              "1 Month Duration from Confirmed Activation Date",
            ],
          },
          {
            id: "plan-office-12m-ai",
            module: "OFFICE",
            name: "Office – 12 Months with AI Mode",
            durationLabel: "12 Months Annual Access",
            durationMonths: 12,
            hasAiMode: true,
            tagline:
              "Full year enterprise constituency office automation with predictive AI grievance workflows.",
            popular: true,
            pricingStatus: "CONFIGURED_TERMS",
            features: [
              "Full 12 Months Annual Office Management Suite",
              "Global AI Mode Included (Continuous Constituency Intelligence)",
              "Unlimited Grievance Tickets & Automated Citizen Follow-ups",
              "Local Scheme Beneficiary & Government Fund Utilization Tracker",
              "Priority Phone Support & Dedicated Account Manager",
              "12 Months Duration from Confirmed Activation Date",
            ],
          },
          {
            id: "plan-office-12m-no-ai",
            module: "OFFICE",
            name: "Office – 12 Months without AI Mode",
            durationLabel: "12 Months Annual Access",
            durationMonths: 12,
            hasAiMode: false,
            tagline: "Year-round constituent CRM, office documentation and complaint registers.",
            popular: false,
            pricingStatus: "CONFIGURED_TERMS",
            features: [
              "Full 12 Months Annual Office Management Suite",
              "AI Mode Not Included",
              "Grievance Ticketing & Status Resolution Log",
              "Constituent Records & Letter History",
              "Standard Technical Support",
              "12 Months Duration from Confirmed Activation Date",
            ],
          },
        ];

  const currentPlans: PlanItem[] = IS_DEV_PREVIEW
    ? previewPlans
    : (catalog ?? [])
        .filter((plan) => plan.category === selectedModule)
        .map((plan) => ({
          id: plan.id,
          module: selectedModule,
          planType: plan.planType,
          name: plan.name,
          durationLabel: `${plan.durationDays} days`,
          hasAiMode: plan.aiIncluded,
          tagline: plan.aiIncluded ? "AI Mode included" : "Without AI Mode",
          popular: plan.isPopular,
          pricingStatus: selectedModule === "ELECTION" ? "CUSTOM_QUOTE" : "CONFIGURED_TERMS",
          features: plan.features,
        }));

  // Tutorials data (1 intro demo + 5 module walkthroughs)
  const tutorials: TutorialItem[] = [
    {
      id: "tut-demo",
      category: "DEMO",
      title: "Platform Intro Demo — How INDIATA Works",
      duration: "2m 45s",
      description:
        "Quick introductory overview of the Candidate Portal, live telemetry, voter slip workflow, and mobile app.",
      aiExclusive: false,
      isIntroDemo: true,
    },
    {
      id: "tut-1",
      category: "WAR_ROOM",
      title: "War Room Command Dashboard Overview",
      duration: "4m 20s",
      description: "Understanding real-time voter turnout, swing booth indicators, and telemetry.",
      aiExclusive: false,
    },
    {
      id: "tut-2",
      category: "VOTERS",
      title: "Master Electoral Roll & 360° Voter Profile",
      duration: "6m 15s",
      description: "How to use quick filter cards, find family heads, and export booth-wise rolls.",
      aiExclusive: false,
    },
    {
      id: "tut-3",
      category: "FIELD",
      title: "Karyakarta Staffing & Voter Slip Distribution",
      duration: "5m 45s",
      description: "Assigning karyakartas to polling stations and tracking voter slip delivery.",
      aiExclusive: false,
    },
    {
      id: "tut-4",
      category: "AI_MODE",
      title: "Using the AI Strategy Advisor & Booth Predictor",
      duration: "8m 30s",
      description:
        "Leveraging AI strategy prompts to analyze demographic trends and speech talking points.",
      aiExclusive: true,
    },
    {
      id: "tut-5",
      category: "AI_MODE",
      title: "Setting up Automated AI Voice Calling Campaigns",
      duration: "7m 10s",
      description: "Configuring candidate voice cloning and automated multi-lingual voter reach.",
      aiExclusive: true,
    },
  ];

  // Extra Products data
  const extraProducts: ProductItem[] = [
    {
      id: "prod-evm",
      name: "EVM Demo Machine",
      category: "Hardware & Training",
      description:
        "Hands-on electronic voting machine replica with customizable candidate buttons for mock polling and karyakarta booth training.",
      imagePlaceholder: "EVM_DEMO",
      storeKey: "evmDemoUrl",
    },
    {
      id: "prod-voter-search",
      name: "Voter Search Kiosk & Mobile App",
      category: "Software Tool",
      description:
        "Dedicated public search tablet kiosk and lightweight Android app for volunteers at voter assistance counters on polling day.",
      imagePlaceholder: "VOTER_SEARCH",
      storeKey: "voterKioskUrl",
    },
    {
      id: "prod-campaign",
      name: "Campaign Merchandise & Kits",
      category: "Merchandise",
      description:
        "Customized high-quality promotional caps, party scarves, rally flags, badges, and rally kit packs tailored to party symbols.",
      imagePlaceholder: "MERCHANDISE",
      storeKey: "merchandiseUrl",
    },
    {
      id: "prod-printer",
      name: "Bluetooth Thermal Printer & Rolls",
      category: "Field Hardware (Phone Order)",
      description:
        "Portable Bluetooth slip printer paired with 50 water-resistant thermal paper rolls for instant on-the-spot voter slip distribution.",
      imagePlaceholder: "PRINTER",
      storeKey: "PHONE_ONLY",
    },
  ];

  // Handlers
  const handleOpenReview = (plan: PlanItem) => {
    if (!candidateName.trim() || !partyName.trim()) {
      showToast(
        "warning",
        ui("Complete Candidate Details"),
        ui("Please enter Candidate Name and Party / Organization in the top bar.")
      );
      return;
    }
    if (!selectedState || !selectedElection || !selectedConstituency) {
      showToast(
        "warning",
        ui("Select Constituency Geography"),
        ui("Please choose State / UT, Selected Election, and Constituency Geography before requesting a plan.")
      );
      return;
    }
    setSelectedPlanForReview(plan);
    setShowReviewModal(true);
  };

  const handleConfirmSubmitRequest = async () => {
    if (!selectedPlanForReview || isSubmitting) return;
    const draft = {
      candidateName: candidateName.trim(),
      partyName: partyName.trim(),
      state: selectedState,
      electionType: selectedElection,
      constituency: selectedConstituency,
      module: selectedPlanForReview.module,
      planName: selectedPlanForReview.name,
      planType: selectedPlanForReview.planType,
      durationLabel: selectedPlanForReview.durationLabel,
      durationMonths: selectedPlanForReview.durationMonths,
      hasAiMode: selectedPlanForReview.hasAiMode,
    };
    let created: SubscriptionRequestRecord;
    if (IS_DEV_PREVIEW) {
      created = submitCandidateSubscriptionRequest({ ...draft, ...previewReferral });
    } else {
      if (!organizationId) return;
      setIsSubmitting(true);
      try {
        const result = await apiFetch<LiveRequest>("/subscriptions/requests", {
          method: "POST",
          body: JSON.stringify(draft),
        });
        if (!result.success || !result.data?.referenceId || result.data.organizationId !== organizationId) {
          throw new Error("The server did not confirm this subscription request.");
        }
        created = displayRequest(result.data);
      } catch (error) {
        showToast("error", ui("Request Submission Failed"), error instanceof Error ? error.message : "Unable to submit the request.");
        return;
      } finally {
        setIsSubmitting(false);
      }
    }

    appendCandidateAuditEvent({
      module: "Subscription Plans",
      action: "SUBMIT_SUBSCRIPTION_REQUEST",
      operationDescription: `Submitted ${draft.planName} request (${created.referenceId})`,
      relatedRecord: `${selectedConstituency} (${selectedState})`,
      auditType: "LOGIN_SECURITY",
      feedTag: "SYSTEM",
      details: `Election: ${selectedElection}`,
    });

    setCurrentRequest(created);
    setSubscriptionStatus(created.status);
    setShowReviewModal(false);
    showToast(
      "success",
      ui("Request Submitted to Super Admin"),
      ui("Subscription request (") + String(created.referenceId) + ui(") for \"") + String(draft.planName) + ui("\" is now awaiting Super Admin approval.")
    );
  };

  const handleCallPhone = (phone: string) => {
    window.location.href = `tel:${phone.replace(/\s+/g, "")}`;
  };

  const handleCopyPhone = (phone: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(phone).then(() => {
        showToast("success", ui("Phone Number Copied"), ui("Copied") + " " + String(phone) + " " + ui("to clipboard."));
      });
    }
  };

  const isLocked = subscriptionStatus !== "ACTIVE";
  const activePlanHasAi = currentRequest?.hasAiMode ?? true;

  // Filter tutorials cleanly (hide AI guides when active plan excludes AI Mode)
  const visibleTutorials = tutorials.filter((tut) => {
    if (subscriptionStatus === "ACTIVE" && !activePlanHasAi && tut.aiExclusive) {
      return false;
    }
    if (tutorialCategory === "ALL") return true;
    return tut.isIntroDemo || tut.category === tutorialCategory;
  });

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* 1. PAGE HEADER & EDITABLE 5-FIELD CASCADING CONTEXT BAR */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                {ui("INDIATA Portal")}
              </span>
              <span className="text-slate-400 dark:text-slate-500 text-xs">/</span>
              <span className="text-xs font-semibold text-slate-600 dark:text-[#94A3B8]">
                {ui("Subscription Plans")}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {ui("Subscription Plans")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {ui("Configure your election jurisdiction below and submit your module request for Super Admin activation.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#1B2638] text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8] font-medium">{ui("Status:")}</span>
              {(subscriptionStatus === "LOADING" || subscriptionStatus === "UNAVAILABLE") && (
                <span role="status">{subscriptionStatus === "LOADING" ? ui("Loading request status") : ui("Request status unavailable")}</span>
              )}
              {subscriptionStatus === "ACTIVE" && (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {ui("Active Subscription")}
                </span>
              )}
              {subscriptionStatus === "PENDING" && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/80 px-2 py-0.5 rounded-md">
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  {ui("Subscription Pending")}
                </span>
              )}
              {subscriptionStatus === "DECLINED" && (
                <span className="inline-flex items-center gap-1 font-bold text-rose-800 dark:text-rose-300 bg-rose-100/80 dark:bg-rose-950/80 px-2 py-0.5 rounded-md">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  {ui("Request Declined")}
                </span>
              )}
              {(subscriptionStatus === "EXPIRED" || subscriptionStatus === "NO_REQUEST") && (
                <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                  {subscriptionStatus === "EXPIRED" ? ui("Subscription Expired") : ui("No Active Plan")}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleCallPhone(supportPhone)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-600 dark:hover:bg-blue-500 text-blue-700 dark:text-white border border-blue-200 dark:border-blue-500 rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-white" />
              <span>{ui("Call INDIATA:")} {supportPhone}</span>
            </button>
          </div>
        </div>

        {/* Editable 5-Card Cascading Context Row */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#29364A] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* 1. Candidate Name (Inline Editable) */}
          <div className="p-2.5 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
            <label className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider block">
              {ui("Candidate Name")}
            </label>
            <input
              type="text"
              value={candidateName}
              onChange={(e) => setCandidateName(e.target.value)}
              placeholder={ui("Enter Candidate Name...")}
              className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] font-bold text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* 2. Party / Organization (Inline Editable) */}
          <div className="p-2.5 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
            <label className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider block">
              {ui("Party / Organization")}
            </label>
            <input
              type="text"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder={ui("Enter Party / Organization...")}
              className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] font-bold text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* 3. State / UT (Searchable Single-Select) */}
          <div className="p-2.5 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
            <label className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider block">
              {ui("State / UT")}
            </label>
            <SearchableDropdown
              value={selectedState}
              placeholder={ui("Select State...")}
              searchPlaceholder={ui("Search state...")}
              options={STATE_UT_OPTIONS}
              onChange={handleStateChange}
            />
          </div>

          {/* 4. Selected Election (Dropdown List) */}
          <div className="p-2.5 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
            <label className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider block">
              {ui("Selected Election")}
            </label>
            <select
              value={selectedElection}
              onChange={(e) => handleElectionChange(e.target.value)}
              className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] font-bold text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">{ui("Select Election Type...")}</option>
              {ELECTION_TYPE_OPTIONS.map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
          </div>

          {/* 5. Constituency Geography (Cascading Searchable Dropdown) */}
          <div className="p-2.5 bg-slate-50/80 dark:bg-[#1B2638] rounded-xl border border-slate-200/80 dark:border-[#29364A]">
            <label className="text-[10px] font-bold text-slate-400 dark:text-[#94A3B8] uppercase tracking-wider block">
              {ui("Constituency Geography")}
            </label>
            <SearchableDropdown
              value={selectedConstituency}
              placeholder={ui("Select Constituency...")}
              searchPlaceholder={ui("Search constituency...")}
              options={availableConstituencies}
              disabled={!selectedState || !selectedElection}
              disabledHint="Select State & Election Type first"
              onChange={setSelectedConstituency}
            />
          </div>
        </div>
      </div>

      {/* 2. SUBSCRIPTION STATUS / INFO BANNER */}
      {subscriptionStatus === "PENDING" && currentRequest && (
        <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-200 dark:bg-amber-900/80 text-amber-900 dark:text-amber-200">
                    {ui("Subscription Pending")}
                  </span>
                  <span className="text-xs font-mono font-bold text-amber-900 dark:text-amber-300">
                    {ui("Ref:")} {currentRequest.referenceId}
                  </span>
                </div>
                <p className="text-xs text-amber-950 dark:text-amber-100 font-medium leading-relaxed max-w-3xl">
                  {ui("Your subscription request for")} <strong>{currentRequest.planName}</strong> (
                  <strong>{currentRequest.constituency}</strong>{ui(") is awaiting Super Admin verification. Full module walkthroughs remain locked until Super Admin approval activates your dataset.")}
                </p>
                <div className="text-[11px] text-amber-800 dark:text-amber-300/80 flex flex-wrap gap-x-4 gap-y-1 pt-1">
                  <span>
                    {ui("Module:")} <strong className="text-amber-950 dark:text-amber-200">{currentRequest.module === "ELECTION" ? ui("Election Module") : ui("Office Module")}</strong>
                  </span>
                  <span>
                    {ui("AI Mode:")} <strong className="text-amber-950 dark:text-amber-200">{currentRequest.hasAiMode ? ui("Included") : ui("Not Included")}</strong>
                  </span>
                  <span>
                    {ui("Submitted:")} <strong className="text-amber-950 dark:text-amber-200">{currentRequest.submittedAt}</strong>
                  </span>
                  <span>
                    {ui("Validity:")} <strong className="text-amber-950 dark:text-amber-200">{currentRequest.durationLabel}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveVideoTitle("Platform Intro Demo — How INDIATA Works");
                  setShowDemoModal(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-[#1E293B] hover:bg-amber-100 dark:hover:bg-[#2A374A] text-amber-900 dark:text-white border border-amber-300 dark:border-[#29364A] rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 fill-amber-700 dark:fill-amber-400" />
                <span>{ui("Watch Demo")}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCallPhone(supportPhone)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{ui("Call INDIATA")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {subscriptionStatus === "DECLINED" && currentRequest && (
        <div className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-200 text-rose-900">
                  {ui("Request Declined")}
                </span>
                <span className="font-mono font-bold text-rose-800 dark:text-rose-300">
                  {ui("Ref:")} {currentRequest.referenceId}
                </span>
              </div>
              <p className="text-rose-900 dark:text-rose-200 font-medium">
                {currentRequest.decisionReason ||
                  ui("Your previous subscription request was declined by Super Admin. Please update your selection and submit a new request.")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleCallPhone(supportPhone)}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
          >
            {ui("Contact Support")}
          </button>
        </div>
      )}

      {subscriptionStatus === "ACTIVE" && currentRequest && (
        <div className="bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-200 dark:bg-blue-900/80 text-blue-900 dark:text-blue-200">
                    {ui("Active Subscription")}
                  </span>
                  <span className="text-xs font-mono font-bold text-blue-950 dark:text-blue-200">
                    {currentRequest.planName} ({currentRequest.referenceId})
                  </span>
                </div>
                <p className="text-xs text-blue-950 dark:text-blue-100 leading-relaxed">
                  {ui("Activated by")} <strong>{currentRequest.reviewedBy || ui("Super Admin")}</strong> {ui("for")}{" "}
                  <strong>{currentRequest.constituency}</strong> ({currentRequest.state}).{" "}
                  {ui("Validity:")} <strong>{currentRequest.durationLabel}</strong>.
                </p>
                <div className="text-[11px] text-blue-800 dark:text-blue-300/80 flex flex-wrap gap-x-4 pt-1">
                  <span>
                    {ui("AI Mode:")} <strong className="text-blue-950 dark:text-blue-200">{currentRequest.hasAiMode ? ui("Active") : ui("Not Included")}</strong>
                  </span>
                  <span>
                    {ui("Electoral Roll Dataset:")} <strong className="text-blue-950 dark:text-blue-200">{ui("Provisioned")}</strong>
                  </span>
                  <span>
                    {ui("Tutorials:")} <strong className="text-blue-950 dark:text-blue-200">{ui("Unlocked")}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  document.getElementById("tutorials-section")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>{ui("View Tutorials")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. ALL SUBSCRIPTION PLANS (ELECTION MODULE & OFFICE MODULE) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
              {ui("Select Subscription Module")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {ui("Select whether you need election campaign management or permanent office administration.")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card A: Election Module */}
          <div
            onClick={() => setSelectedModule("ELECTION")}
            className={`cursor-pointer rounded-2xl p-5 border transition-all ${
              selectedModule === "ELECTION"
                ? "border-blue-600 dark:border-blue-500 bg-blue-50/30 dark:bg-[#1B2638] ring-2 ring-blue-500/20 shadow-xs"
                : "border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] hover:border-slate-300 dark:hover:border-slate-500"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Vote className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {ui("Election Module")}
                  </h3>
                  <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold block">
                    {ui("Election Campaign Lifecycle")}
                  </span>
                </div>
              </div>

              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedModule === "ELECTION"
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 dark:border-slate-600"
                }`}
              >
                {selectedModule === "ELECTION" && <Check className="w-2.5 h-2.5" />}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-3 leading-relaxed">
              {ui("War room command centre, live turnout telemetry, booth intelligence matrix, karyakarta field tracking, and voter slip generation.")}
            </p>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Validity:")}</span>
              <span className="font-bold text-slate-800 dark:text-white">
                {ui("Election End Date + 15 Days")}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("AI Mode:")}</span>
              <span className="font-bold text-blue-700 dark:text-blue-400">
                {ui("Available with AI & without AI")}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedModule("ELECTION");
              }}
              className={`mt-4 w-full py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectedModule === "ELECTION"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-white hover:bg-slate-200 dark:hover:bg-[#2A374A]"
              }`}
            >
              {selectedModule === "ELECTION" ? ui("Viewing Election Plans ↓") : ui("View Election Plans")}
            </button>
          </div>

          {/* Card B: Office Module (1 Month or 12 Months) */}
          <div
            onClick={() => setSelectedModule("OFFICE")}
            className={`cursor-pointer rounded-2xl p-5 border transition-all ${
              selectedModule === "OFFICE"
                ? "border-blue-600 dark:border-blue-500 bg-blue-50/30 dark:bg-[#1B2638] ring-2 ring-blue-500/20 shadow-xs"
                : "border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] hover:border-slate-300 dark:hover:border-slate-500"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {ui("Office Module")}
                  </h3>
                  <span className="text-[11px] text-purple-600 dark:text-purple-400 font-semibold block">
                    {ui("Permanent Constituency Office")}
                  </span>
                </div>
              </div>

              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  selectedModule === "OFFICE"
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 dark:border-slate-600"
                }`}
              >
                {selectedModule === "OFFICE" && <Check className="w-2.5 h-2.5" />}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-3 leading-relaxed">
              {ui("Public grievance desk, citizen appointment scheduler, official letter dispatches, ward development logs, and constituent CRM.")}
            </p>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Duration Options:")}</span>
              <span className="font-bold text-slate-800 dark:text-white">
                {ui("1 Month or 12 Months")}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("AI Mode:")}</span>
              <span className="font-bold text-purple-700 dark:text-purple-400">
                {ui("Available with AI & without AI")}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedModule("OFFICE");
              }}
              className={`mt-4 w-full py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectedModule === "OFFICE"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-[#1E293B] text-slate-700 dark:text-white hover:bg-slate-200 dark:hover:bg-[#2A374A]"
              }`}
            >
              {selectedModule === "OFFICE" ? ui("Viewing Office Plans ↓") : ui("View Office Plans")}
            </button>
          </div>
        </div>
      </div>

      {/* PLANS LIST & COMPARISON */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
              {selectedModule === "ELECTION" ? ui("Election Module Plans") : ui("Office Module Plans")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {selectedModule === "ELECTION"
                ? ui("Choose a plan for your election jurisdiction.")
                : ui("Choose an office subscription from the available plans.")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowComparisonMatrix(!showComparisonMatrix)}
            className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <BarChart2 className="w-3.5 h-3.5 text-blue-600" />
            <span>{showComparisonMatrix ? ui("Hide Comparison Matrix") : ui("Compare Plans in Detail")}</span>
          </button>
        </div>

        {selectedModule === "ELECTION" && (
          <div className="mb-4 p-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <strong>{ui("Election Module Pricing: Custom Quote")}</strong>
              <p className="text-blue-800 dark:text-blue-300 text-[11px] mt-0.5 leading-relaxed">
                {ui("Final pricing will be confirmed by the Super Admin / INDIATA team after reviewing your election details and selected constituency.")}
              </p>
            </div>
          </div>
        )}

        {/* Plan Cards Grid */}
        <div
          className={`grid grid-cols-1 ${
            selectedModule === "ELECTION" ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-4"
          } gap-4`}
        >
          {!IS_DEV_PREVIEW && currentPlans.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-[#94A3B8]" role="status">
              {catalogLoading ? ui("Loading plans…") : catalog ? ui("No active plans in this module.") : ui("The plan catalog could not be loaded.")}
            </p>
          )}
          {currentPlans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white dark:bg-[#151E2D] rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition-all relative ${
                plan.popular
                  ? "border-blue-500 ring-1 ring-blue-500/20"
                  : "border-slate-200 dark:border-[#29364A]"
              }`}
            >
              {plan.popular && (
                <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-xs">
                  {ui("Recommended")}
                </span>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {plan.durationLabel}
                  </span>
                  {plan.hasAiMode ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                      {ui("AI Mode Included")}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {ui("Without AI Mode")}
                    </span>
                  )}
                </div>

                <h3 className="font-extrabold text-slate-900 dark:text-white text-base mb-1">
                  {plan.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] leading-relaxed min-h-[36px]">
                  {plan.tagline}
                </p>

                <div className="my-4 p-3 bg-slate-50 dark:bg-[#0B101A] rounded-xl border border-slate-100 dark:border-[#29364A]">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    {ui("Pricing Terms")}
                  </span>
                  <span className="text-base font-black text-slate-900 dark:text-white font-mono mt-0.5 block">
                    {plan.pricingStatus === "CUSTOM_QUOTE" ? ui("Custom Quote") : ui("Configured Terms")}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-[#94A3B8] block mt-0.5">
                    {ui("Activated upon Super Admin Approval")}
                  </span>
                </div>

                <div className="space-y-2 mb-4">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                    {ui("Included Capabilities:")}
                  </span>
                  {plan.features.slice(0, 5).map((feature, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-slate-600 dark:text-[#94A3B8]">
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span className="leading-tight">{feature}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-[#29364A]">
                <button
                  type="button"
                  onClick={() => handleOpenReview(plan)}
                  className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>{ui("Submit Request")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCallPhone(supportPhone)}
                  className="w-full py-2 px-3 bg-white dark:bg-[#0B101A] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border border-slate-200 dark:border-[#29364A] rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  <span>{ui("Call INDIATA Desk")}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* DETAILED COMPARISON MATRIX */}
      {showComparisonMatrix && (
        <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs animate-fadeIn space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#29364A] pb-3">
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white text-sm">
                {ui("Comprehensive Feature Comparison")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                {ui("Cross-module comparison of available Election and Office plans.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowComparisonMatrix(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              {ui("Close Comparison")}
            </button>
          </div>

          {IS_DEV_PREVIEW ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200 dark:border-[#29364A]">
                  <th className="py-2.5 px-3">{ui("Module Feature")}</th>
                  <th className="py-2.5 px-3 text-center">{ui("Election (AI Mode)")}</th>
                  <th className="py-2.5 px-3 text-center">{ui("Election (Standard)")}</th>
                  <th className="py-2.5 px-3 text-center">{ui("Office (1 / 12M AI)")}</th>
                  <th className="py-2.5 px-3 text-center">{ui("Office (Standard)")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#29364A] font-medium">
                {[
                  { name: "War Room Live Turnout Dashboard", eAi: true, eStd: true, oAi: false, oStd: false },
                  { name: "Global AI Mode & Strategy Bot", eAi: true, eStd: false, oAi: true, oStd: false },
                  { name: "Automated AI Voice Calling Outreach", eAi: true, eStd: false, oAi: false, oStd: false },
                  { name: "Live Field Map & Karyakarta GPS", eAi: true, eStd: true, oAi: false, oStd: false },
                  { name: "Voter Slips Generation & Printing", eAi: true, eStd: true, oAi: false, oStd: false },
                  { name: "Public Grievances & Complaint Tickets", eAi: "Basic", eStd: "Basic", oAi: true, oStd: true },
                  { name: "Official Recommendation Letters CRM", eAi: false, eStd: false, oAi: true, oStd: true },
                ].map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                      {ui(row.name)}
                    </td>
                    {[row.eAi, row.eStd, row.oAi, row.oStd].map((val, i) => (
                      <td key={i} className="py-2.5 px-3 text-center">
                        {val === true ? (
                          <Check className="w-4 h-4 text-blue-600 mx-auto" />
                        ) : val === false ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span className="text-slate-400">{val}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#1B2638]">
                    <th className="px-4 py-2.5">{ui("Plan")}</th>
                    <th className="px-4 py-2.5">{ui("Module")}</th>
                    <th className="px-4 py-2.5">{ui("Duration")}</th>
                    <th className="px-4 py-2.5">{ui("AI Mode")}</th>
                    <th className="px-4 py-2.5">{ui("Included Features")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#29364A]">
                  {(catalog ?? []).filter((plan) => plan.category === "ELECTION" || plan.category === "OFFICE").map((plan) => (
                    <tr key={plan.id}>
                      <td className="px-4 py-2.5 font-semibold">{plan.name}</td>
                      <td className="px-4 py-2.5">{plan.category}</td>
                      <td className="px-4 py-2.5">{plan.durationDays} {ui("days")}</td>
                      <td className="px-4 py-2.5">{plan.aiIncluded ? ui("Included") : "—"}</td>
                      <td className="px-4 py-2.5">{plan.features.join(" • ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. EXTRA PRODUCTS & SERVICES (PROMOTIONAL / PARTNER STORE BLOCK — ABOVE TUTORIALS) */}
      <div className="rounded-2xl border-2 border-[#FDE68A] dark:border-amber-700/60 bg-[#FFFBEB] dark:bg-amber-950/20 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-800/50 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                {ui("Extra Products & Services")}
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-amber-100/80 mt-0.5">
              {ui("Official hardware kits, polling booth search kiosks, and promotional election campaign collateral.")}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-200 bg-amber-200/80 dark:bg-amber-900/70 px-3 py-1 rounded-full border border-amber-300 dark:border-amber-700 shrink-0">
            <Tag className="w-3 h-3" />
            {ui("Partner Store / Promotional")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {extraProducts.map((prod) => {
            const isPhoneOnly = prod.storeKey === "PHONE_ONLY";
            const targetUrl =
              prod.storeKey === "PHONE_ONLY"
                ? ""
                : storeConfig[prod.storeKey] || storeConfig.storeBaseUrl;

            return (
              <div
                key={prod.id}
                onClick={() => {
                  if (!isPhoneOnly && targetUrl) {
                    window.open(targetUrl, "_blank", "noopener,noreferrer");
                  }
                }}
                className={`rounded-2xl border border-amber-200/90 dark:border-amber-800/50 bg-white dark:bg-[#151E2D] p-4 flex flex-col justify-between transition-all shadow-xs ${
                  !isPhoneOnly
                    ? "cursor-pointer hover:border-amber-400 hover:shadow-md"
                    : "hover:border-amber-300"
                }`}
              >
                <div>
                  <div className="aspect-4/3 rounded-xl bg-amber-50/70 dark:bg-[#0B101A] border border-amber-100 dark:border-[#29364A] flex flex-col items-center justify-center p-4 mb-3">
                    {prod.imagePlaceholder === "EVM_DEMO" && (
                      <Vote className="w-10 h-10 text-blue-600 mb-1" />
                    )}
                    {prod.imagePlaceholder === "VOTER_SEARCH" && (
                      <Smartphone className="w-10 h-10 text-cyan-600 mb-1" />
                    )}
                    {prod.imagePlaceholder === "MERCHANDISE" && (
                      <Award className="w-10 h-10 text-amber-600 mb-1" />
                    )}
                    {prod.imagePlaceholder === "PRINTER" && (
                      <Printer className="w-10 h-10 text-purple-600 mb-1" />
                    )}
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center mt-1">
                      {ui(prod.category)}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    {ui(prod.name)}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1 leading-relaxed">
                    {ui(prod.description)}
                  </p>
                </div>

                <div
                  className="mt-4 pt-3 border-t border-amber-100 dark:border-[#29364A]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isPhoneOnly ? (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={storeConfig.printerOrderPhone ? `tel:${storeConfig.printerOrderPhone.replace(/\s+/g, "")}` : undefined}
                        className="flex-1 py-2 px-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {ui("Order:")} {storeConfig.printerOrderPhone}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(storeConfig.printerOrderPhone)}
                        disabled={!storeConfig.printerOrderPhone}
                        title={ui("Copy Order Phone Number")}
                        className="p-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <a
                      href={targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <span>{ui("Buy on Store")}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Store Callout Banner */}
        <div className="mt-4 pt-4 border-t border-amber-200/80 dark:border-amber-800/40 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white/80 dark:bg-[#151E2D] p-4 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
            {ui("Looking for bulk campaign kits, volunteer caps, badges, or custom collateral?")}
          </div>
          <a
            href={storeConfig.storeBaseUrl || undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors shadow-xs shrink-0"
          >
            <span>{ui("View All Products in E-Commerce Store")}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* 5. TUTORIALS & LEARNING CENTRE (BOTTOM SECTION — DYNAMICALLY LOCKED WHEN PENDING) */}
      <div
        id="tutorials-section"
        className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <PlayCircle className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                {ui("Tutorials & Learning Centre")}
              </h2>
              {isLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  <Lock className="w-3 h-3" />
                  {ui("Platform Intro Open • Full Guides Locked Until Activation")}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {isLocked
                ? ui("Watch the introductory INDIATA platform demo below while awaiting Super Admin subscription approval.")
                : ui("Step-by-step guides, walkthroughs, and video manuals for your subscribed modules.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: "ALL", label: "All Guides" },
                { id: "WAR_ROOM", label: "War Room" },
                { id: "VOTERS", label: "Voter Directory" },
                { id: "FIELD", label: "Field Operations" },
                ...(subscriptionStatus !== "ACTIVE" || activePlanHasAi
                  ? [{ id: "AI_MODE" as const, label: "AI Mode Guides" }]
                  : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTutorialCategory(tab.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  tutorialCategory === tab.id
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTutorials.map((tut) => {
            const cardLocked = isLocked && !tut.isIntroDemo;
            return (
              <div
                key={tut.id}
                onClick={() => {
                  if (cardLocked) {
                    showToast(
                      "warning",
                      ui("Subscription Activation Required"),
                      ui("Full module tutorials unlock automatically once Super Admin approves your subscription.")
                    );
                    return;
                  }
                  setActiveVideoTitle(tut.title);
                  setShowDemoModal(true);
                }}
                className={`group rounded-xl border p-3.5 transition-all shadow-xs flex flex-col justify-between relative ${
                  cardLocked
                    ? "border-slate-200 dark:border-[#29364A] bg-slate-50/80 dark:bg-slate-900/50 cursor-not-allowed opacity-85"
                    : "border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] hover:border-blue-400 cursor-pointer"
                }`}
              >
                <div>
                  <div className="relative aspect-video rounded-lg bg-slate-900 flex items-center justify-center overflow-hidden mb-2.5">
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />

                    {cardLocked ? (
                      <div className="relative z-10 flex flex-col items-center justify-center px-3 text-center">
                        <div className="w-10 h-10 rounded-full bg-slate-800/90 border border-slate-600 text-amber-400 flex items-center justify-center mb-1.5">
                          <Lock className="w-4 h-4" />
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-950/90 border border-slate-700 text-[10px] font-bold text-slate-200">
                          {ui("Locked — Activate Subscription to Unlock")}
                        </span>
                      </div>
                    ) : (
                      <div className="relative z-10 w-10 h-10 rounded-full bg-white/95 text-blue-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-4 h-4 ml-0.5 fill-blue-600 text-blue-600" />
                      </div>
                    )}

                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/90 text-white font-mono text-[10px]">
                      {tut.duration}
                    </span>
                    {tut.isIntroDemo && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold">
                        {ui("Free Preview Demo")}
                      </span>
                    )}
                    {tut.aiExclusive && !tut.isIntroDemo && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-purple-600 text-white text-[9px] font-bold">
                        {ui("AI Mode Exclusive")}
                      </span>
                    )}
                  </div>

                  <h4
                    className={`font-bold text-xs transition-colors ${
                      cardLocked
                        ? "text-slate-600 dark:text-slate-400"
                        : "text-slate-900 dark:text-white group-hover:text-blue-600"
                    }`}
                  >
                    {tut.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1 line-clamp-2 leading-tight">
                    {tut.description}
                  </p>
                </div>

                <div
                  className={`mt-3 pt-2 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between text-[11px] font-semibold ${
                    cardLocked ? "text-slate-400" : "text-blue-600 dark:text-blue-400"
                  }`}
                >
                  <span>{cardLocked ? ui("Locked Until Approval") : tut.isIntroDemo ? ui("Watch Intro Demo") : ui("Watch Walkthrough")}</span>
                  {cardLocked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PLAN & ELECTION SUMMARY CONFIRMATION MODAL */}
      {showReviewModal && selectedPlanForReview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] max-w-lg w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#29364A] pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                  {ui("Review Subscription & Jurisdiction Summary")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                  {ui("Confirm details before routing this request to Super Admin for approval.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-slate-50 dark:bg-[#0B101A] rounded-xl border border-slate-100 dark:border-[#29364A] space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("Selected Plan:")}</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400 text-right">
                    {selectedPlanForReview.name}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("Duration & AI Mode:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {selectedPlanForReview.durationLabel} {ui("•")}{" "}
                    {selectedPlanForReview.hasAiMode ? ui("AI Included") : ui("Without AI")}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("Candidate Name:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {candidateName}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("Party / Organization:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {partyName}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("State / Election Type:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {selectedState} {ui("•")} {selectedElection}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">{ui("Constituency Dataset:")}</span>
                  <span className="font-bold text-slate-900 dark:text-white text-right">
                    {selectedConstituency}
                  </span>
                </div>
                {linkedReferral?.referralCode && (
                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-slate-200 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Referral Tag:")}</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-[11px]">
                      {linkedReferral?.distributorName} ({linkedReferral?.referralCode})
                    </span>
                  </div>
                )}
              </div>

              <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-xl border border-blue-100 dark:border-blue-900/50 text-[11px] text-blue-900 dark:text-blue-200 leading-relaxed">
                <strong>{ui("Multi-Portal Routing:")}</strong> {ui("Submitting sends this request directly to the")}{" "}
                <strong>{ui("Super Admin Queue")}</strong> {ui("for activation")}{linkedReferral?.referralCode ? ui(" and updates your linked Distributor's read-only tracker") : ""}.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#29364A]">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-800 cursor-pointer"
                >
                  {ui("Change Selection")}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmitRequest}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
                >
                  {isSubmitting ? ui("Submitting…") : ui("Confirm & Submit Request")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIDEO PREVIEW / DEMO TRAILER MODAL */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-800 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-blue-400 fill-blue-400" />
                <h3 className="font-extrabold text-sm text-white">{activeVideoTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-video bg-black rounded-xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center">
              <div className="w-14 h-14 rounded-full bg-blue-600/90 text-white flex items-center justify-center shadow-xl mb-3">
                <Play className="w-6 h-6 ml-1 fill-white" />
              </div>
              <h4 className="font-bold text-base text-white">{activeVideoTitle}</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md">
                {ui("Interactive INDIATA preview walkthrough. Full module training videos unlock automatically upon Super Admin subscription approval.")}
              </p>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
              <span>{ui("Preview Mode")}</span>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg cursor-pointer"
              >
                {ui("Close Preview")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
