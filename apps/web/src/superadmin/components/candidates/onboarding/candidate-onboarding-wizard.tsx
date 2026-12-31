"use client";

import { useUiText } from "@/context/app-language";
import { useImageUpload, imageSource } from "@/hooks/use-image-upload";
import React, { useState, useMemo, useEffect } from "react";
import {
  User,
  Building,
  MapPin,
  Smartphone,
  CreditCard,
  KeyRound,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles,
  Send,
  FileCheck,
  Shield,
  Upload,
  Loader2,
  Info,
} from "lucide-react";
import {
  CandidateRecord,
  ElectionType,
  AccountType,
  DistributorRecord,
} from "../../../types/superadmin.types";
import {
  OrganizationPlanType,
  DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
  type CandidateFeatureEntitlements,
} from "@rajtantra/common-types";
import { CandidateEntitlementsEditor } from "@/distributor/components/candidate-entitlements-editor";
import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Select } from "../../ui/select";
import { Badge } from "../../ui/badge";
import { useToast } from "../../../context/toast-context";
import { superAdminApi } from "../../../services/superadmin-api";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import {
  INDIA_STATES_AND_UTS,
  INDIAN_NATIVE_LANGUAGES,
  PARLIAMENTARY_CONSTITUENCIES_BY_STATE,
  ELECTION_SCHEMA_MATRIX,
  getLanguageOptionByCode,
  getStateInfo,
} from "../../../data/india-geography";

export interface CandidateOnboardingWizardProps {
  distributors: DistributorRecord[];
  onCandidateCreated: (candidate: CandidateRecord) => void | Promise<void>;
  onCancel: () => void;
}

const WIZARD_STEPS = [
  { id: 1, title: "Account & Candidate Credentials", short: "Account" },
  { id: 2, title: "Party & Voting Symbol", short: "Party" },
  { id: 3, title: "Election Project & Geography", short: "Election" },
  { id: 4, title: "White-label Application Setup", short: "App" },
  { id: 5, title: "Subscription Plan Selection", short: "Plan" },
  { id: 6, title: "Access & Rights", short: "Access" },
  { id: 7, title: "Review Summary", short: "Review" },
  { id: 8, title: "Activation & Launch", short: "Activate" },
];

const ELECTION_CATEGORIES: { value: ElectionType; label: string }[] = [
  { value: "Lok Sabha", label: "Lok Sabha (Parliamentary)" },
  { value: "Vidhan Sabha", label: "Vidhan Sabha (Legislative Assembly)" },
  { value: "Municipal Corporation", label: "Municipal Corporation (Civic Body)" },
  { value: "Zilla Parishad", label: "Zilla Parishad" },
  { value: "Panchayat Samiti", label: "Panchayat Samiti" },
  { value: "Gram Panchayat", label: "Gram Panchayat" },
  { value: "Legislative Council (MLC)", label: "Legislative Council (MLC)" },
];

export interface OnboardingPlanOption {
  id: string;
  group: "ELECTION" | "OFFICE" | "SANDBOX";
  title: string;
  price: string;
  duration: string;
  description: string;
  badge?: string;
  hasAi: boolean;
  planType: OrganizationPlanType;
  aiSeats: number;
  usersAllowed: number;
}

const ONBOARDING_PLANS: OnboardingPlanOption[] = [
  {
    id: "ELECTION_AI",
    group: "ELECTION",
    title: "Election Module with AI Mode",
    price: "₹1,50,000",
    duration: "Election End Date + 15 Days Grace Period",
    description:
      "Full AI Voice Calling Suite (15,000 mins), WhatsApp Bot, AI Family Clustering, Turnout Guard.",
    badge: "Full AI Suite",
    hasAi: true,
    planType: OrganizationPlanType.ELECTION_MODULE,
    aiSeats: 10,
    usersAllowed: 250,
  },
  {
    id: "ELECTION_NO_AI",
    group: "ELECTION",
    title: "Election Module without AI Mode",
    price: "₹95,000",
    duration: "Election End Date + 15 Days Grace Period",
    description:
      "Standard WhatsApp broadcast, full voter directory, slip printing, and data segregation.",
    badge: "Standard Roll",
    hasAi: false,
    planType: OrganizationPlanType.ELECTION_MODULE,
    aiSeats: 0,
    usersAllowed: 250,
  },
  {
    id: "OFFICE_12M_AI",
    group: "OFFICE",
    title: "Office – 12 Months with AI Mode",
    price: "₹1,20,000",
    duration: "12 Months Continuous",
    description: "Year-round constituency office CRM, grievance portal, and full AI intelligence.",
    badge: "AI",
    hasAi: true,
    planType: OrganizationPlanType.OFFICE_12M,
    aiSeats: 8,
    usersAllowed: 150,
  },
  {
    id: "OFFICE_12M_NO_AI",
    group: "OFFICE",
    title: "Office – 12 Months without AI",
    price: "₹75,000",
    duration: "12 Months Continuous",
    description: "Continuous office governance, voter grievances, and welfare scheme matching.",
    hasAi: false,
    planType: OrganizationPlanType.OFFICE_12M,
    aiSeats: 0,
    usersAllowed: 150,
  },
  {
    id: "OFFICE_6M_AI",
    group: "OFFICE",
    title: "Office – 6 Months with AI Mode",
    price: "₹65,000",
    duration: "6 Months Continuous",
    description: "Semi-annual office operations suite with AI voice autofill and insights.",
    badge: "AI",
    hasAi: true,
    planType: OrganizationPlanType.OFFICE_6M,
    aiSeats: 5,
    usersAllowed: 100,
  },
  {
    id: "OFFICE_6M_NO_AI",
    group: "OFFICE",
    title: "Office – 6 Months without AI",
    price: "₹40,000",
    duration: "6 Months Continuous",
    description: "Semi-annual voter CRM and office helpdesk without AI add-ons.",
    hasAi: false,
    planType: OrganizationPlanType.OFFICE_6M,
    aiSeats: 0,
    usersAllowed: 100,
  },
  {
    id: "TRIAL_5D",
    group: "SANDBOX",
    title: "Trial Demo (5-14 Days Pilot)",
    price: "₹0",
    duration: "Free Pilot Sandbox",
    description:
      "Evaluation sandbox with sample verified voter records, watermarked slips, and up to 10 team workers.",
    badge: "Pilot Sandbox",
    hasAi: false,
    planType: OrganizationPlanType.TRIAL_5D,
    aiSeats: 0,
    usersAllowed: 10,
  },
];

type BrandingImageField =
  | "splashScreenUrl"
  | "appIconUrl"
  | "whatsappSplashUrl"
  | "printerSplashBwUrl";

const BRANDING_SLOTS: {
  key: BrandingImageField;
  label: string;
  hint: string;
  hintDanger?: boolean;
}[] = [
  { key: "splashScreenUrl", label: "Splash Screen Image", hint: "Best size: 700px × 1280px" },
  { key: "appIconUrl", label: "App Icon Image", hint: "Best size: 512px × 512px" },
  { key: "whatsappSplashUrl", label: "WhatsApp Splash", hint: "Best size: 700px × 1280px" },
  {
    key: "printerSplashBwUrl",
    label: "Printer Splash (B&W)",
    hint: "Image should be black & white",
    hintDanger: true,
  },
];

export function CandidateOnboardingWizard({
  onCandidateCreated,
  onCancel,
}: CandidateOnboardingWizardProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = WIZARD_STEPS.length;

  const [formData, setFormData] = useState({
    // Step 1: Account & Credentials
    accountType: "Sale" as AccountType,
    nameEnglish: "",
    nativeLanguage: "mr",
    nameNative: "",
    username: "",
    phone: "",
    email: "",
    // Location quick link in Step 1 (syncs with Step 3)
    state: "Maharashtra",
    district: "Pune",
    // Step 2: Party & Symbol
    partyEnglish: "Bharatiya Janata Party",
    partyNative: "भारतीय जनता पक्ष",
    votingSymbol: "Lotus",
    candidateType: "Single Contestant",
    // Step 3: Election & Dynamic Geography
    electionType: "Lok Sabha" as ElectionType,
    electionYear: "2024",
    electionProject: "Lok Sabha General Election 2024 - Pune Segment",
    parliamentaryConstituency: "PC-34 Pune",
    assemblySegments: [
      "AC-208 Vadgaon Sheri",
      "AC-209 Shivajinagar",
      "AC-210 Kothrud",
      "AC-212 Parvati",
      "AC-214 Pune Cantonment",
      "AC-215 Kasba Peth",
    ] as string[],
    assemblyConstituency: "AC-210 Kothrud",
    ward: "Ward 14",
    electoralCircle: "Circle 04",
    gat: "Gat 01",
    taluka: "Haveli",
    gramPanchayat: "Khed Shivapur",
    mlcCategory: "Graduate Constituency",
    mlcSegment: "Pune Division Graduates",
    boothRange: "All Polling Booths (100% Coverage)",
    voterDatasetScope: "Full Voter Roll Data (2024 Final Electoral Draft)",
    // Step 4: White-Label App Setup
    appName: "r Connect",
    facebookUrl: "",
    instagramUrl: "",
    supportNumber: "+91 98765 43210",
    splashScreenUrl: "",
    appIconUrl: "",
    whatsappSplashUrl: "",
    printerSplashBwUrl: "",
    pdfExcelImport: false,
    allowImage: false,
    buildApk: false,
    // Step 5: Subscription Plan
    selectedPlanId: "ELECTION_AI",
    // Step 6: Access & Rights
    featureEntitlements: DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS as CandidateFeatureEntitlements,
    defaultKaryakartaPermissions: [] as string[],
    // Step 8: Activation Dispatch
    deliveryChannel: "both" as "whatsapp" | "email" | "both",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [acDropdownOpen, setAcDropdownOpen] = useState(false);
  const [acSearch, setAcSearch] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<Partial<Record<BrandingImageField, boolean>>>({});
  const images = useImageUpload();
  const [uploadNames, setUploadNames] = useState<Partial<Record<BrandingImageField, string>>>({});
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [plans, setPlans] = useState<OnboardingPlanOption[]>(IS_DEV_PREVIEW ? ONBOARDING_PLANS : []);

  useEffect(() => {
    let active = true;
    superAdminApi
      .getSubscriptionPlans()
      .then((res) => {
        if (!active) return;
        if (!res.success || !Array.isArray(res.data)) throw new Error("Subscription plans could not be loaded.");
        const activeRows = res.data.filter((r: any) => r.isActive !== false);
        const mapped: OnboardingPlanOption[] = activeRows.map((p: any) => ({
          id: p.code || p.id,
          group:
            p.category === "TRIAL"
              ? "SANDBOX"
              : p.category === "OFFICE"
                ? "OFFICE"
                : "ELECTION",
          title: p.name,
          price: `₹${Number(p.priceInr || 0).toLocaleString("en-IN")}`,
          duration: `${p.durationDays} Days Validity`,
          description: Array.isArray(p.features)
            ? p.features.join(" • ")
            : "Platform subscription plan",
          badge: p.aiIncluded ? "AI Included" : p.isPopular ? "Popular" : undefined,
          hasAi: Boolean(p.aiIncluded),
          planType: p.planType as OrganizationPlanType,
          aiSeats: Number(p.aiSeatsLimit || 0),
          usersAllowed: Number(p.maxKaryakartas),
        }));
        setPlans(mapped);
      })
      .catch(() => {
        if (active && !IS_DEV_PREVIEW) toast(ui("Subscription plans could not be loaded."), "error");
      });
    return () => {
      active = false;
    };
  }, [toast, ui]);

  const selectedLanguageMeta = useMemo(
    () => getLanguageOptionByCode(formData.nativeLanguage),
    [formData.nativeLanguage],
  );

  const selectedStateInfo = useMemo(
    () => getStateInfo(formData.state) || INDIA_STATES_AND_UTS[0]!,
    [formData.state],
  );

  const availableDistricts = useMemo(
    () => selectedStateInfo?.districts || ["Central District"],
    [selectedStateInfo],
  );

  const availablePCs = useMemo(
    () => PARLIAMENTARY_CONSTITUENCIES_BY_STATE[formData.state] || [],
    [formData.state],
  );

  const activePC = useMemo(
    () =>
      availablePCs.find((pc) => pc.label === formData.parliamentaryConstituency) ||
      availablePCs[0],
    [availablePCs, formData.parliamentaryConstituency],
  );

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === formData.selectedPlanId) ?? plans[0],
    [plans, formData.selectedPlanId],
  );

  const updateField = (field: string, value: unknown) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === "nameEnglish" && !prev.appName) {
        updated.appName = `${value} Connect`;
      }
      return updated;
    });
  };

  const resetGeographyFromLevel = (
    level: "electionType" | "state" | "district" | "pc",
    value: string,
  ) => {
    setAcDropdownOpen(false);
    setAcSearch("");

    if (level === "state") {
      const info = getStateInfo(value);
      const pcs = PARLIAMENTARY_CONSTITUENCIES_BY_STATE[value] || [];
      const firstPc = pcs[0];
      setFormData((prev) => ({
        ...prev,
        state: value,
        district: info?.districts[0] || "",
        nativeLanguage: info?.defaultLanguage || prev.nativeLanguage,
        parliamentaryConstituency: firstPc ? firstPc.label : `${value} PC-01`,
        assemblySegments: firstPc ? firstPc.assemblies.map((a) => a.name) : [],
        assemblyConstituency: firstPc?.assemblies[0]?.name || `${info?.districts[0] || value} AC-01`,
        ward: "",
        electoralCircle: "",
        gat: "",
        taluka: "",
        gramPanchayat: "",
        mlcSegment: "",
      }));
      return;
    }

    if (level === "district") {
      setFormData((prev) => ({
        ...prev,
        district: value,
        assemblyConstituency: "",
        ward: "",
        electoralCircle: "",
        gat: "",
        taluka: "",
        gramPanchayat: "",
        mlcSegment: "",
      }));
      return;
    }

    if (level === "pc") {
      const nextPc = availablePCs.find((p) => p.label === value);
      setFormData((prev) => ({
        ...prev,
        parliamentaryConstituency: value,
        assemblySegments: nextPc ? nextPc.assemblies.map((a) => a.name) : [],
        assemblyConstituency: nextPc?.assemblies[0]?.name || "",
      }));
      return;
    }

    const firstPc = availablePCs[0];
    setFormData((prev) => ({
      ...prev,
      electionType: value as ElectionType,
      assemblySegments: value === "Lok Sabha" && firstPc ? firstPc.assemblies.map((a) => a.name) : [],
      assemblyConstituency: value === "Vidhan Sabha" ? (firstPc?.assemblies[0]?.name || "") : prev.assemblyConstituency,
      ward: "",
      electoralCircle: "",
      gat: "",
      taluka: "",
      gramPanchayat: "",
      mlcSegment: "",
    }));
  };

  const handleStateChange = (nextState: string) => {
    resetGeographyFromLevel("state", nextState);
  };

  const handleAutoGenerateUsername = () => {
    const base = (formData.nameEnglish || "candidate")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/(^_|_$)+/g, "");
    const suffix = Math.floor(100 + Math.random() * 900);
    updateField("username", `${base || "cand"}_${suffix}`);
  };

  const handlePlanSelect = (plan: OnboardingPlanOption) => {
    setFormData((prev) => ({
      ...prev,
      selectedPlanId: plan.id,
      accountType: plan.planType === OrganizationPlanType.TRIAL_5D ? "Demo" : "Sale",
      featureEntitlements: {
        ...prev.featureEntitlements,
        aiMode: {
          ...prev.featureEntitlements.aiMode,
          enabled: plan.hasAi,
        },
      },
    }));
  };

  const handleBrandingUpload = async (field: BrandingImageField, file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(file.type)) {
      toast(ui("Only PNG, JPG, or WEBP images are allowed."), "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast(ui("Image size must be 5 MB or less."), "error");
      return;
    }
    setUploadNames((prev) => ({ ...prev, [field]: file.name }));
    setUploadingSlot((prev) => ({ ...prev, [field]: true }));

    // Read local preview first
    try {
      const url = await images.upload(field, file, "branding", "/superadmin/uploads/branding");
      if (url) updateField(field, url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      toast(message, "error");
    } finally {
      setUploadingSlot(prev => ({ ...prev, [field]: false }));
    }
  };

  const validateStep = (step: number): boolean => {
    const errs: Record<string, string> = {};
    if (step === 1) {
      if (!formData.nameEnglish.trim()) errs.nameEnglish = "Candidate English name is required.";
      if (!formData.username.trim()) errs.username = "Unique username is required (use Auto Generate).";
      if (!formData.phone.trim() || !/^\+?[0-9\s-]{10,15}$/.test(formData.phone.trim())) {
        errs.phone = "Enter a valid 10-digit mobile number.";
      }
      if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        errs.email = "Enter a valid email address.";
      }
    }
    if (step === 2) {
      if (!formData.partyEnglish.trim()) errs.partyEnglish = "Party name (English) is required.";
      if (!formData.votingSymbol.trim()) errs.votingSymbol = "Official voting symbol is required.";
    }
    if (step === 3) {
      if (!formData.state.trim()) errs.state = "State / UT is required.";
      if (!formData.district.trim()) errs.district = "District / City is required.";
      if (!formData.electionYear.trim()) errs.electionYear = "Election year is required.";
    }
    if (step === 4) {
      if (formData.facebookUrl.trim() && !/^https?:\/\/.+/i.test(formData.facebookUrl.trim())) {
        errs.facebookUrl = "Facebook link must start with http:// or https://.";
      }
      if (formData.instagramUrl.trim() && !/^https?:\/\/.+/i.test(formData.instagramUrl.trim())) {
        errs.instagramUrl = "Instagram link must start with http:// or https://.";
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) return;
    if (currentStep < totalSteps) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleJumpToStep = (stepNumber: number) => {
    if (stepNumber < currentStep || validateStep(currentStep)) {
      setCurrentStep(stepNumber);
    }
  };

  const buildGeographySummary = () => {
    if (formData.electionType === "Lok Sabha") return formData.parliamentaryConstituency;
    if (formData.electionType === "Vidhan Sabha") return formData.assemblyConstituency;
    if (formData.electionType === "Municipal Corporation") return `${formData.district} (${formData.ward})`;
    if (formData.electionType === "Zilla Parishad") return `${formData.district} • ${formData.electoralCircle}`;
    if (formData.electionType === "Panchayat Samiti") return `${formData.taluka} • ${formData.electoralCircle}`;
    if (formData.electionType === "Gram Panchayat") return `${formData.taluka} • ${formData.gramPanchayat}`;
    return formData.mlcSegment;
  };

  const handleFinalActivation = async () => {
    if (!selectedPlan) {
      toast(ui("An active subscription plan is required to provision this account."), "error");
      return;
    }
    setIsProvisioning(true);
    try {
      const geographySummary = buildGeographySummary();
      const isDemo =
        formData.accountType === "Demo" || selectedPlan.planType === OrganizationPlanType.TRIAL_5D;

      const payload: CandidateRecord & Record<string, any> = {
        id: `CAN-${Math.floor(8100 + Math.random() * 900)}`,
        name: formData.nameEnglish.trim(),
        marathiName: formData.nameNative.trim() || formData.nameEnglish.trim(),
        nativeLanguage: formData.nativeLanguage,
        candidateType: formData.candidateType,
        username: formData.username.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        party: formData.partyEnglish.trim(),
        partyMarathi: formData.partyNative.trim(),
        symbol: formData.votingSymbol.trim(),
        electionType: formData.electionType,
        electionName: formData.electionProject.trim() || `${geographySummary} Election`,
        electionYear: formData.electionYear.trim(),
        electionProject: formData.electionProject.trim(),
        state: formData.state,
        district: formData.district,
        geography: geographySummary,
        geographyDetails: {
          parliamentaryConstituency: formData.parliamentaryConstituency,
          assemblySegments: formData.assemblySegments,
          assemblyConstituency: formData.assemblyConstituency,
          ward: formData.ward,
          electoralCircle: formData.electoralCircle,
          gat: formData.gat,
          taluka: formData.taluka,
          gramPanchayat: formData.gramPanchayat,
          mlcCategory: formData.mlcCategory,
          mlcSegment: formData.mlcSegment,
          boothRange: formData.boothRange,
          voterDatasetScope: formData.voterDatasetScope,
        },
        accountType: isDemo ? "Demo" : "Sale",
        status: "Active",
        subscriptionStatus: "Active",
        planName: selectedPlan.title,
        planType: selectedPlan.planType,
        usersUsed: 1,
        usersAllowed: selectedPlan.usersAllowed,
        aiAccess: selectedPlan.hasAi && formData.featureEntitlements.aiMode.enabled,
        aiSeats: selectedPlan.hasAi ? selectedPlan.aiSeats : 0,
        campaignStatus: "Active",
        acquisitionSource: "Direct",
        acquisitionDistributor: "Direct Platform",
        pendingEnquiries: 0,
        appName: formData.appName.trim() || `${formData.nameEnglish} Connect`,
        slipUrl: "",
        facebookUrl: formData.facebookUrl.trim(),
        instagramUrl: formData.instagramUrl.trim(),
        supportNumber: formData.supportNumber.trim(),
        splashScreenUrl: formData.splashScreenUrl,
        appIconUrl: formData.appIconUrl,
        whatsappSplashUrl: formData.whatsappSplashUrl,
        printerSplashBwUrl: formData.printerSplashBwUrl,
        pdfAccess: formData.pdfExcelImport,
        excelAccess: formData.pdfExcelImport,
        imageAccess: formData.allowImage,
        apkAccess: formData.buildApk,
        whiteLabel: {
          appTitle: formData.appName.trim() || "r Connect",
          facebookUrl: formData.facebookUrl.trim(),
          instagramUrl: formData.instagramUrl.trim(),
          supportNumber: formData.supportNumber.trim(),
          splashScreenUrl: formData.splashScreenUrl,
          appIconUrl: formData.appIconUrl,
          whatsappSplashUrl: formData.whatsappSplashUrl,
          printerSplashBwUrl: formData.printerSplashBwUrl,
          pdfExcelImport: formData.pdfExcelImport,
          allowImage: formData.allowImage,
          buildApk: formData.buildApk,
        },
        featureEntitlements: formData.featureEntitlements,
        defaultKaryakartaPermissions: formData.defaultKaryakartaPermissions,
        deliveryChannel: formData.deliveryChannel,
        createdAt: new Date().toISOString().split("T")[0]!,
        expiresAt: isDemo
          ? new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0]!
          : new Date(Date.now() + 365 * 86400000).toISOString().split("T")[0]!,
      };

      await Promise.resolve(onCandidateCreated(payload));
    } finally {
      setIsProvisioning(false);
    }
  };

  const progressPercentage = Math.round((currentStep / totalSteps) * 100);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ACB9D1] dark:border-[#0e3554]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#010627] dark:text-[#F5F6F6]">
            {ui("Candidate Onboarding Wizard")}
          </h1>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-0.5">
            {ui("Provision candidate accounts, all-India jurisdiction, white-label branding, plan, and access rights.")}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onCancel}
          leftIcon={<X className="w-3.5 h-3.5" />}
        >
          {ui("Cancel Onboarding")}
        </Button>
      </div>

      {/* Progress Stepper */}
      <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#010627] dark:text-[#F5F6F6]">
            {ui("Step")} {currentStep} {ui("of")} {totalSteps}:{" "}
            <span className="text-[#2087FE] dark:text-[#0D79FD]">
              {WIZARD_STEPS[currentStep - 1]?.title}
            </span>
          </span>
          <span className="text-[#717785] dark:text-[#94A3B8] font-mono text-[11px]">
            {progressPercentage}{ui("% Complete")}
          </span>
        </div>

        <div className="w-full bg-[#E0EDFE] dark:bg-[#011A2D] h-2 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#2087FE] dark:bg-[#0D79FD] rounded-full transition-all duration-300"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 no-scrollbar">
          {WIZARD_STEPS.map((s) => {
            const isCompleted = s.id < currentStep;
            const isCurrent = s.id === currentStep;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleJumpToStep(s.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors flex items-center gap-1 cursor-pointer ${
                  isCurrent
                    ? "bg-[#2087FE] text-white font-semibold shadow-xs"
                    : isCompleted
                    ? "bg-[#B3EDD7]/30 dark:bg-[#01C588]/15 text-[#12CF94] dark:text-[#01C588] border border-[#12CF94]/30"
                    : "bg-[#F3F8FD] dark:bg-[#072439] text-[#717785] dark:text-[#94A3B8]"
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-3 h-3 text-[#12CF94]" />
                ) : (
                  <span>{s.id}.</span>
                )}
                <span>{ui(s.short)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Card */}
      <div className="p-5 sm:p-6 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#FDFEFE] dark:bg-[#062237] shadow-xs min-h-[440px] flex flex-col justify-between">
        <div className="space-y-5">
          {/* ==============================================================
              STEP 1: Account Classification & Candidate Credentials
              ============================================================== */}
          {currentStep === 1 && (
            <div className="space-y-4 max-w-3xl">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <User className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 1: Account Classification & Candidate Credentials")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Configure candidate credentials, bilingual native naming, state/city context, and account type.")}
                </p>
              </div>

              {/* Account Classification */}
              <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-3">
                <label className="block text-xs font-semibold text-[#010627] dark:text-[#F5F6F6]">
                  {ui("Account Classification Type")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => updateField("accountType", "Sale")}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      formData.accountType === "Sale"
                        ? "border-[#2087FE] bg-[#E0EDFE] dark:bg-[#0D79FD]/15 text-[#010627] dark:text-[#F5F6F6]"
                        : "border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#717785]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{ui("Sale (Commercial Deployment)")}</span>
                      {formData.accountType === "Sale" && (
                        <CheckCircle2 className="w-4 h-4 text-[#2087FE]" />
                      )}
                    </div>
                    <span className="text-[11px]">
                      {ui("Standard annual/6M validity, 50+ workers capacity, unwatermarked exports, and full AI access.")}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateField("accountType", "Demo")}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      formData.accountType === "Demo"
                        ? "border-[#FC7C36] bg-[#FC7C36]/10 text-[#010627] dark:text-[#F5F6F6]"
                        : "border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#717785]"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold">{ui("Demo (14-Day Pilot)")}</span>
                      {formData.accountType === "Demo" && (
                        <CheckCircle2 className="w-4 h-4 text-[#FC7C36]" />
                      )}
                    </div>
                    <span className="text-[11px]">
                      {ui("Strict 14-day validity, capped at 10 team workers, demo watermark on slips, no paid AI quotas.")}
                    </span>
                  </button>
                </div>
              </div>

              {/* State/City + Native Language Selector (drives native language input) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label={ui("State / Union Territory")}
                  value={formData.state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  options={INDIA_STATES_AND_UTS.map((s) => ({
                    value: s.name,
                    label: `${s.name} (${s.type})`,
                  }))}
                />
                <Select
                  label={ui("City / District Hub")}
                  value={formData.district}
                  onChange={(e) => resetGeographyFromLevel("district", e.target.value)}
                  options={availableDistricts.map((d) => ({ value: d, label: d }))}
                />
                <Select
                  label={ui("Native Language (Auto / Select)")}
                  value={formData.nativeLanguage}
                  onChange={(e) => updateField("nativeLanguage", e.target.value)}
                  options={INDIAN_NATIVE_LANGUAGES.map((l) => ({
                    value: l.code,
                    label: l.label,
                  }))}
                />
              </div>

              {/* Bilingual Name Fields directly below Account Classification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={ui("Candidate Full Name (English)")}
                  required
                  value={formData.nameEnglish}
                  onChange={(e) => updateField("nameEnglish", e.target.value)}
                  placeholder={ui("e.g., Rameshwar Anand Patil")}
                  error={errors.nameEnglish}
                />
                <Input
                  label={`Candidate Full Name (${selectedLanguageMeta.label})`}
                  value={formData.nameNative}
                  onChange={(e) => updateField("nameNative", e.target.value)}
                  placeholder={selectedLanguageMeta.namePlaceholder}
                  helperText={ui("Rendered on voter slips and mobile app headers.")}
                />
              </div>

              {/* Candidate Unique Username + Auto Generate + Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#010627] dark:text-[#F5F6F6]">
                    {ui("Candidate Unique Username")} <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={formData.username}
                      onChange={(e) => updateField("username", e.target.value)}
                      placeholder={ui("e.g., rameshwar_patil")}
                      className="flex-1 px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAutoGenerateUsername}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#E0EDFE] dark:bg-[#0D79FD]/20 text-[#2087FE] dark:text-[#38BDF8] text-[11px] font-bold border border-[#2087FE]/30 hover:bg-[#2087FE] hover:text-white transition cursor-pointer shrink-0"
                    >
                      <Sparkles className="w-3 h-3" />
                      {ui("Auto Generate")}
                    </button>
                  </div>
                  {errors.username && (
                    <p className="text-[11px] text-rose-500">{errors.username}</p>
                  )}
                  <p className="text-[10.5px] text-[#717785]">
                    {ui("Unique login identifier for the candidate.")}
                  </p>
                </div>

                <Input
                  label={ui("Primary Contact Phone")}
                  required
                  value={formData.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="+91 98220 00000"
                  error={errors.phone}
                  helperText={ui("Used to dispatch one-time activation links.")}
                />
              </div>

              <Input
                label={ui("Primary Email Address")}
                type="email"
                required
                value={formData.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder={ui("candidate@campaign.in")}
                error={errors.email}
              />

              <div className="p-3 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] text-xs text-[#717785] dark:text-[#94A3B8] flex items-start gap-2">
                <Shield className="w-4 h-4 text-[#2087FE] flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#010627] dark:text-[#F5F6F6] block font-semibold">
                    {ui("Encrypted Activation Flow Enforced")}
                  </strong>
                  {ui("Plaintext passwords are never set manually. The candidate receives a time-limited one-time activation link upon creation.")}
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 2: Political Party & Voting Symbol Assets
              ============================================================== */}
          {currentStep === 2 && (
            <div className="space-y-4 max-w-2xl">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <Building className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 2: Political Party & Voting Symbol Assets")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Configure political affiliation in English &")} {selectedLanguageMeta.label} {ui("and official voting symbol.")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={ui("Party Name (English)")}
                  required
                  value={formData.partyEnglish}
                  onChange={(e) => updateField("partyEnglish", e.target.value)}
                  placeholder={ui("e.g., Bharatiya Janata Party")}
                  error={errors.partyEnglish}
                />
                <Input
                  label={`Party Name (Native Language — ${selectedLanguageMeta.label})`}
                  value={formData.partyNative}
                  onChange={(e) => updateField("partyNative", e.target.value)}
                  placeholder={selectedLanguageMeta.partyPlaceholder}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <Input
                  label={ui("Official Voting Symbol")}
                  required
                  value={formData.votingSymbol}
                  onChange={(e) => updateField("votingSymbol", e.target.value)}
                  placeholder={ui("e.g., Lotus / Clock / Bow")}
                  error={errors.votingSymbol}
                />
                <Select
                  label={ui("Candidate Contestant Type")}
                  value={formData.candidateType}
                  onChange={(e) => updateField("candidateType", e.target.value)}
                  options={[
                    { value: "Single Contestant", label: "Single Contestant (Official Party Nominee)" },
                    { value: "Independent", label: "Independent Candidate" },
                    { value: "Panel / Alliance", label: "Alliance / Coalition Panel Candidate" },
                  ]}
                />
              </div>

              <div className="p-3 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD] dark:bg-[#072439] flex items-center justify-between text-xs max-w-sm">
                <span className="font-medium text-[#010627] dark:text-[#F5F6F6]">
                  {ui("Standard_Symbol_SVG.svg")}
                </span>
                <Badge variant="success">{ui("Verified")}</Badge>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 3: Election Project & Dynamic Geographic Jurisdiction (Merged)
              ============================================================== */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 3: Election Project & Dynamic Geographic Jurisdiction")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Define the electoral tier and select dynamic cascading boundaries across all 28 States & 8 UTs.")}
                </p>
              </div>

              {/* Election Metadata */}
              <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label={ui("Election Category *")}
                    value={formData.electionType}
                    onChange={(e) => resetGeographyFromLevel("electionType", e.target.value)}
                    options={ELECTION_CATEGORIES}
                  />
                  <Input
                    label={ui("Election Year *")}
                    value={formData.electionYear}
                    onChange={(e) => updateField("electionYear", e.target.value)}
                    placeholder="2024"
                    error={errors.electionYear}
                  />
                </div>
                <Input
                  label={ui("Official Project Title / Code")}
                  value={formData.electionProject}
                  onChange={(e) => updateField("electionProject", e.target.value)}
                  placeholder={ui("e.g., Lok Sabha General Election 2024 - Pune Segment")}
                  helperText={ui("Internal code name used for Super Admin metrics and reporting.")}
                />
              </div>

              {/* Cascading Geographic Dropdowns */}
              <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439] space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                      {ui("Dynamic Electoral Jurisdiction & Target Voter Data Selection")}
                    </div>
                    <div className="text-[11px] text-[#717785]">
                      {ui("Cascading location dropdowns adapt dynamically across all 28 States & 8 UTs")}
                    </div>
                  </div>
                  <Badge variant="purple">{ui("Active Structure:")} {formData.electionType}</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label={ui("State / Union Territory *")}
                    value={formData.state}
                    onChange={(e) => handleStateChange(e.target.value)}
                    options={INDIA_STATES_AND_UTS.map((s) => ({
                      value: s.name,
                      label: `${s.name} (${s.type})`,
                    }))}
                  />
                  <Select
                    label={ui("District / Administrative Hub *")}
                    value={formData.district}
                    onChange={(e) => resetGeographyFromLevel("district", e.target.value)}
                    options={availableDistricts.map((d) => ({ value: d, label: d }))}
                  />
                </div>

                {formData.electionType === "Lok Sabha" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      {availablePCs.length > 0 ? (
                        <Select
                          label={ui("Parliamentary Constituency (PC) *")}
                          value={formData.parliamentaryConstituency}
                          onChange={(e) => resetGeographyFromLevel("pc", e.target.value)}
                          options={availablePCs.map((p) => ({ value: p.label, label: p.label }))}
                        />
                      ) : (
                        <Input
                          label={ui("Parliamentary Constituency (PC) *")}
                          value={formData.parliamentaryConstituency}
                          onChange={(e) => updateField("parliamentaryConstituency", e.target.value)}
                          placeholder={ui("e.g., PC-01 Constituency")}
                        />
                      )}
                      {activePC && (
                        <p className="text-[10.5px] text-[#717785] mt-1">
                          {ui("Total Voters:")} {activePC.totalVoters.toLocaleString("en-IN")} •{" "}
                          {activePC.assemblies.length} {ui("Assembly Segments")}
                        </p>
                      )}
                    </div>

                    {/* Searchable Multi-Select Dropdown for Assembly Segments */}
                    <div className="relative">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#010627] dark:text-[#F5F6F6] mb-1">
                        {ui("Assembly Constituencies (AC) / Segments *")}
                      </label>
                      <button
                        type="button"
                        onClick={() => setAcDropdownOpen(!acDropdownOpen)}
                        className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs text-left flex items-center justify-between cursor-pointer"
                      >
                        <span className="truncate font-medium">
                          {formData.assemblySegments.length > 0
                            ? `${formData.assemblySegments.length} Assembly Segments Selected`
                            : ui("Select Assembly Segments...")}
                        </span>
                        <span className="text-[10px] text-[#2087FE] font-bold">
                          {acDropdownOpen ? ui("Done") : ui("Select ▾")}
                        </span>
                      </button>

                      {acDropdownOpen && (
                        <div className="absolute z-20 mt-1 w-full rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] shadow-xl p-2 space-y-1.5 max-h-56 overflow-y-auto">
                          <input
                            type="text"
                            value={acSearch}
                            onChange={(e) => setAcSearch(e.target.value)}
                            placeholder={ui("Search assembly segment...")}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#072439] text-xs"
                          />
                          {(activePC?.assemblies || []).length === 0 ? (
                            <p className="text-[11px] text-[#717785] p-2">
                              {ui("Enter custom AC below or pick Maharashtra/Gujarat/UP/Karnataka PC.")}
                            </p>
                          ) : (
                            (activePC?.assemblies || [])
                              .filter((a) =>
                                a.name.toLowerCase().includes(acSearch.trim().toLowerCase()),
                              )
                              .map((ac) => {
                                const checked = formData.assemblySegments.includes(ac.name);
                                return (
                                  <label
                                    key={ac.code}
                                    className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-[#F3F8FD] dark:hover:bg-[#072439] text-xs cursor-pointer"
                                  >
                                    <div>
                                      <div className="font-semibold">{ac.name}</div>
                                      <div className="text-[10px] text-[#717785]">
                                        {ac.voters.toLocaleString("en-IN")} {ui("Voters •")} {ac.booths} {ui("Booths")}
                                      </div>
                                    </div>
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? [...formData.assemblySegments, ac.name]
                                          : formData.assemblySegments.filter((x) => x !== ac.name);
                                        updateField("assemblySegments", next);
                                      }}
                                    />
                                  </label>
                                );
                              })
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {formData.electionType === "Vidhan Sabha" && (
                  <Input
                    label={ui("Assembly Constituency (AC) *")}
                    value={formData.assemblyConstituency}
                    onChange={(e) => updateField("assemblyConstituency", e.target.value)}
                    placeholder={ui("e.g., AC-210 Kothrud")}
                  />
                )}

                {formData.electionType === "Municipal Corporation" && (
                  <Input
                    label={ui("Ward / Prabhag *")}
                    value={formData.ward}
                    onChange={(e) => updateField("ward", e.target.value)}
                    placeholder={ui("e.g., Ward 14 - Deccan")}
                  />
                )}

                {(formData.electionType === "Zilla Parishad" ||
                  formData.electionType === "Panchayat Samiti" ||
                  formData.electionType === "Nagar Parishad" ||
                  formData.electionType === "Gram Panchayat") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label={
                        formData.electionType === "Zilla Parishad"
                          ? ui("ZP Electoral Circle *")
                          : ui("Taluka / Block *")
                      }
                      value={
                        formData.electionType === "Zilla Parishad"
                          ? formData.electoralCircle
                          : formData.taluka
                      }
                      onChange={(e) =>
                        updateField(
                          formData.electionType === "Zilla Parishad" ? "electoralCircle" : "taluka",
                          e.target.value,
                        )
                      }
                    />
                    <Input
                      label={
                        formData.electionType === "Zilla Parishad"
                          ? ui("Gat / Sub-Division")
                          : formData.electionType === "Gram Panchayat"
                          ? ui("Gram Panchayat & Village Wards")
                          : ui("Electoral Circle / Wards")
                      }
                      value={
                        formData.electionType === "Zilla Parishad"
                          ? formData.gat
                          : formData.electionType === "Gram Panchayat"
                          ? formData.gramPanchayat
                          : formData.electoralCircle
                      }
                      onChange={(e) =>
                        updateField(
                          formData.electionType === "Zilla Parishad"
                            ? "gat"
                            : formData.electionType === "Gram Panchayat"
                            ? "gramPanchayat"
                            : "electoralCircle",
                          e.target.value,
                        )
                      }
                    />
                  </div>
                )}

                {formData.electionType === "Legislative Council (MLC)" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label={ui("Constituency Category")}
                      value={formData.mlcCategory}
                      onChange={(e) => updateField("mlcCategory", e.target.value)}
                      options={[
                        { value: "Graduate Constituency", label: "Graduate Constituency" },
                        { value: "Teachers Constituency", label: "Teachers Constituency" },
                        { value: "Local Authorities Constituency", label: "Local Authorities Constituency" },
                      ]}
                    />
                    <Input
                      label={ui("Constituency Segment")}
                      value={formData.mlcSegment}
                      onChange={(e) => updateField("mlcSegment", e.target.value)}
                    />
                  </div>
                )}

                {/* Booth Range & Voter Dataset Scope */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label={ui("Polling Booth Range / Coverage *")}
                    value={formData.boothRange}
                    onChange={(e) => updateField("boothRange", e.target.value)}
                    options={[
                      { value: "All Polling Booths (100% Coverage)", label: "All Polling Booths (100% Coverage)" },
                      { value: "Priority Swing Booths Only", label: "Priority Swing Booths Only" },
                      { value: "Custom Booth Range Selection", label: "Custom Booth Range Selection" },
                    ]}
                  />
                  <Select
                    label={ui("Voter Dataset Scope *")}
                    value={formData.voterDatasetScope}
                    onChange={(e) => updateField("voterDatasetScope", e.target.value)}
                    options={[
                      {
                        value: "Full Voter Roll Data (2024 Final Electoral Draft)",
                        label: "Full Voter Roll Data (2024 Final Electoral Draft)",
                      },
                      {
                        value: "2025 Supplementary Revision Draft",
                        label: "2025 Supplementary Revision Draft",
                      },
                      { value: "Custom Roll Upload", label: "Custom Roll Upload (Post-Onboarding)" },
                    ]}
                  />
                </div>
              </div>

              {/* India Election Category Schema Matrix */}
              <div className="p-3.5 rounded-xl bg-[#E0EDFE]/50 dark:bg-[#072439] border border-[#2087FE]/20 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                  <Info className="w-3.5 h-3.5 text-[#2087FE]" />
                  <span>{ui("India Election Category Schema Matrix (Dynamic Jurisdictional Adapters)")}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
                  {ELECTION_SCHEMA_MATRIX.map((row) => (
                    <div
                      key={row.category}
                      className={`px-2.5 py-1.5 rounded-lg border ${
                        formData.electionType === row.category
                          ? "bg-white dark:bg-[#062237] border-[#2087FE] text-[#010627] dark:text-white font-semibold"
                          : "bg-white/60 dark:bg-[#062237]/50 border-[#ACB9D1]/40 dark:border-[#0e3554] text-[#717785]"
                      }`}
                    >
                      <strong className="text-[#010627] dark:text-[#F5F6F6]">{row.category}:</strong>{" "}
                      {row.hierarchy}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 4: White-Label Application Setup (Consolidated)
              ============================================================== */}
          {currentStep === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 4: White-label Application Setup")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Configure candidate branding, social links, support helpline, official imagery, and APK compilation settings.")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label={ui("Branded Application Title")}
                  value={formData.appName}
                  onChange={(e) => updateField("appName", e.target.value)}
                  placeholder={ui("r Connect")}
                  helperText={ui("Displayed in mobile app header and APK manifest.")}
                />
                <Input
                  label={ui("Facebook Link")}
                  value={formData.facebookUrl}
                  onChange={(e) => updateField("facebookUrl", e.target.value)}
                  placeholder="https://facebook.com/..."
                  error={errors.facebookUrl}
                />
                <Input
                  label={ui("Instagram Link")}
                  value={formData.instagramUrl}
                  onChange={(e) => updateField("instagramUrl", e.target.value)}
                  placeholder="https://instagram.com/..."
                  error={errors.instagramUrl}
                />
              </div>

              <div className="max-w-xs">
                <Input
                  label={ui("Candidate Support No.")}
                  value={formData.supportNumber}
                  onChange={(e) => updateField("supportNumber", e.target.value)}
                  placeholder="+91 98765 43210"
                  helperText={ui("Helpline number for voter support and candidate inquiries.")}
                />
              </div>

              {/* 4 Image Upload Endpoints */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6] block">
                  {ui("Upload Images (Branded Media Assets)")}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {BRANDING_SLOTS.map((slot) => {
                    const currentVal = images.previews[slot.key] || imageSource(formData[slot.key] || "");
                    const busy = Boolean(uploadingSlot[slot.key]);
                    return (
                      <div
                        key={slot.key}
                        className="p-3 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] space-y-2"
                      >
                        <div className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                          {ui(slot.label)}
                        </div>
                        <div
                          className={`text-[10.5px] ${
                            slot.hintDanger ? "text-rose-500 font-semibold" : "text-[#FC7C36]"
                          }`}
                        >
                          {ui(slot.hint)}
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FC7C36] hover:bg-[#ea6a24] text-white text-[11px] font-bold cursor-pointer">
                          {busy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          <span>{ui("Choose File")}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => handleBrandingUpload(slot.key, e.target.files?.[0])}
                          />
                        </label>
                        <div className="text-[10.5px] text-[#717785] truncate">
                          {uploadNames[slot.key] || (currentVal ? "Uploaded" : "No file chosen")}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3 Capability Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#0e3554]">
                {[
                  { key: "pdfExcelImport", label: "PDF/Excel Import" },
                  { key: "allowImage", label: "Allow Image" },
                  { key: "buildApk", label: "Build APK" },
                ].map((cap) => (
                  <label
                    key={cap.key}
                    className="flex items-center gap-2.5 p-3 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] cursor-pointer text-xs font-semibold"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(formData[cap.key as keyof typeof formData])}
                      onChange={(e) => updateField(cap.key, e.target.checked)}
                      className="w-4 h-4 rounded text-[#2087FE]"
                    />
                    <span>{ui(cap.label)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 5: Subscription Plan Selection
              ============================================================== */}
          {currentStep === 5 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 5: Subscription Plan Selection")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Select the candidate's active subscription tier. AI Governance access and worker quotas sync automatically.")}
                </p>
              </div>

              {/* 1. Election Module Plans */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#717785]">
                  {ui("1. Election Module Plans (Validity: Election End Date + 15 Days Grace Period)")}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {plans.filter((p) => p.group === "ELECTION").map((plan) => {
                    const selected = formData.selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => handlePlanSelect(plan)}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? "border-[#2087FE] bg-[#E0EDFE]/60 dark:bg-[#0D79FD]/15 ring-2 ring-[#2087FE]/30"
                            : "border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                            {plan.title}
                          </span>
                          {plan.badge && <Badge variant="info">{plan.badge}</Badge>}
                        </div>
                        <div className="text-xl font-black text-[#2087FE] mt-1">{plan.price}</div>
                        <div className="text-[11px] text-[#717785] mt-0.5">{plan.duration}</div>
                        <p className="text-[11px] text-[#717785] dark:text-[#94A3B8] mt-2">
                          {plan.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Office Module Plans */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#717785]">
                  {ui("2. Office Module Plans (Continuous Office & Grievance Governance)")}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {plans.filter((p) => p.group === "OFFICE").map((plan) => {
                    const selected = formData.selectedPlanId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => handlePlanSelect(plan)}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                          selected
                            ? "border-[#6C43FC] bg-purple-50 dark:bg-purple-950/20 ring-2 ring-[#6C43FC]/30"
                            : "border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                            {plan.title}
                          </span>
                          {plan.badge && <Badge variant="purple">{plan.badge}</Badge>}
                        </div>
                        <div className="text-lg font-black text-[#6C43FC] mt-1">{plan.price}</div>
                        <div className="text-[11px] text-[#717785] mt-0.5">{plan.duration}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Evaluation Sandbox */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#717785]">
                  {ui("3. Evaluation Sandbox")}
                </div>
                {plans.filter((p) => p.group === "SANDBOX").map((plan) => {
                  const selected = formData.selectedPlanId === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => handlePlanSelect(plan)}
                      className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-4 transition cursor-pointer ${
                        selected
                          ? "border-[#FC7C36] bg-[#FC7C36]/10 ring-2 ring-[#FC7C36]/30"
                          : "border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#072439]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#010627] dark:text-[#F5F6F6]">
                            {plan.title}
                          </span>
                          <Badge variant="warning">{plan.badge}</Badge>
                        </div>
                        <p className="text-[11px] text-[#717785] mt-1">{plan.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xl font-black text-[#FC7C36]">{plan.price}</div>
                        <div className="text-[10.5px] text-[#717785]">{plan.duration}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 6: Access & Rights (Candidate + Karyakarta Delegation)
              ============================================================== */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 6: Access & Rights (Candidate & Karyakarta Permissions)")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Configure candidate portal modules and default Karyakarta permissions. Per-Karyakarta access can be customized in the Candidate Central Profile once Karyakartas are added.")}
                </p>
              </div>

              <CandidateEntitlementsEditor
                mode="onboarding"
                candidateName={formData.nameEnglish || "Candidate"}
                featureEntitlements={formData.featureEntitlements}
                onChangeEntitlements={(next) => updateField("featureEntitlements", next)}
                defaultKaryakartaPermissions={formData.defaultKaryakartaPermissions}
                onChangeDefaultKaryakartaPermissions={(next) =>
                  updateField("defaultKaryakartaPermissions", next)
                }
              />
            </div>
          )}

          {/* ==============================================================
              STEP 7: Review Summary
              ============================================================== */}
          {currentStep === 7 && (
            <div className="space-y-4 max-w-2xl">
              <div>
                <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6] flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[#2087FE]" />
                  {ui("Step 7: Review Before Account Creation")}
                </h2>
                <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                  {ui("Confirm candidate details, jurisdiction, branding, plan, and access rights before provisioning.")}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F3F8FD]/50 dark:bg-[#072439] text-xs space-y-2.5">
                <div className="flex justify-between pb-2 border-b border-[#ACB9D1]/30">
                  <span className="text-[#717785]">{ui("Candidate Name")}</span>
                  <div className="text-right">
                    <span className="font-bold block">{formData.nameEnglish}</span>
                    <span className="text-[#717785]">
                      {formData.nameNative} ({selectedLanguageMeta.label})
                    </span>
                  </div>
                </div>
                <div className="flex justify-between pb-2 border-b border-[#ACB9D1]/30">
                  <span className="text-[#717785]">{ui("Username & Contact")}</span>
                  <span className="font-mono">
                    @{formData.username} • {formData.phone} • {formData.email}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-[#ACB9D1]/30">
                  <span className="text-[#717785]">{ui("Party & Symbol")}</span>
                  <span className="font-semibold">
                    {formData.partyEnglish} ({formData.votingSymbol})
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-[#ACB9D1]/30">
                  <span className="text-[#717785]">{ui("Election & Jurisdiction")}</span>
                  <span className="font-semibold">
                    {formData.electionType} • {formData.state} → {formData.district} →{" "}
                    {buildGeographySummary()}
                  </span>
                </div>
                <div className="flex justify-between pb-2 border-b border-[#ACB9D1]/30">
                  <span className="text-[#717785]">{ui("Selected Plan")}</span>
                  <span className="font-bold text-[#2087FE]">
                    {selectedPlan ? `${selectedPlan.title} (${selectedPlan.price})` : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#717785]">{ui("White-Label App")}</span>
                  <span className="font-semibold">
                    {formData.appName} {ui("• Support:")} {formData.supportNumber}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              STEP 8: Activation & Launch
              ============================================================== */}
          {currentStep === 8 && (
            <div className="space-y-4 max-w-xl text-center py-4 mx-auto">
              <div className="w-14 h-14 rounded-full bg-[#B3EDD7] dark:bg-[#01C588]/20 text-[#12CF94] flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-[#010627] dark:text-[#F5F6F6]">
                {ui("Ready to Provision Candidate Account")}
              </h2>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8] max-w-md mx-auto">
                {ui("Confirming will provision the workspace, assign the")} {selectedPlan?.title ?? "—"} {ui("plan, and dispatch the activation link to:")}
              </p>

              <div className="p-3.5 rounded-lg bg-[#F3F8FD] dark:bg-[#072439] border border-[#ACB9D1] dark:border-[#0e3554] text-xs font-mono max-w-sm mx-auto">
                <div>{formData.nameEnglish}</div>
                <div className="text-[#717785] mt-1">
                  {formData.phone} • {formData.email}
                </div>
              </div>

              <div className="text-left space-y-1.5 max-w-sm mx-auto pt-2">
                <label className="block text-xs font-semibold text-[#010627] dark:text-[#F5F6F6]">
                  {ui("Select Dispatch Channel:")}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "whatsapp", label: "WhatsApp" },
                    { id: "email", label: "Email" },
                    { id: "both", label: "Both" },
                  ].map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => updateField("deliveryChannel", ch.id)}
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium border text-center cursor-pointer ${
                        formData.deliveryChannel === ch.id
                          ? "border-[#2087FE] bg-[#E0EDFE] text-[#2087FE] font-semibold"
                          : "border-[#ACB9D1] dark:border-[#0e3554] text-[#717785]"
                      }`}
                    >
                      {ui(ch.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4">
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleFinalActivation}
                  isLoading={isProvisioning}
                  leftIcon={<Send className="w-4 h-4" />}
                >
                  {ui("Confirm & Provision Account")}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Footer */}
        {currentStep < totalSteps && (
          <div className="mt-8 pt-4 border-t border-[#ACB9D1] dark:border-[#0e3554] flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={currentStep === 1}
              onClick={handleBack}
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
            >
              {ui("Previous Step")}
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={handleNext}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              {currentStep === totalSteps - 1
                ? ui("Proceed to Activation")
                : ui("Continue to Next Step")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
