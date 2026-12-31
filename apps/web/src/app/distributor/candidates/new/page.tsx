"use client";

import { useUiText } from "@/context/app-language";
import { useImageUpload, imageSource } from "@/hooks/use-image-upload";
import { INDIA_STATES_AND_UTS } from "@/superadmin/data/india-geography";
import { getElectionTypes, getGeoNodes, legacyElections, type ElectionConfig, type LocationNode } from "@/lib/geography-api";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  ChevronLeft,
  Check,
  CheckCircle2,
  ShieldCheck,
  User,
  Flag,
  Vote,
  MapPin,
  Smartphone,
  CreditCard,
  KeyRound,
  FileCheck2,
  AlertCircle,
  Database,
  Building2,
  Calendar,
  X,
  Loader2,
} from "lucide-react";
import { DistributorLayout } from "../../../../distributor/components/distributor-layout";
import { useDistributorAuth } from "../../../../distributor/context/distributor-auth-context";
import { CandidateEntitlementsEditor } from "../../../../distributor/components/candidate-entitlements-editor";
import {
  DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
  type CandidateFeatureEntitlements,
} from "@rajtantra/common-types";
import { ApiError, apiFetch } from "@/lib/api-client";

interface FormData {
  // Step 1: Account
  username: string;
  password: string;
  mobile: string;
  email: string;
  accountType: "SALE" | "DEMO";

  // Step 2: Candidate
  candidateName: string;
  candidateMarathiName: string;
  candidateType: "MAIN" | "ALLIANCE" | "INDEPENDENT" | "DUMMY";

  // Step 3: Party
  partyName: string;
  partyMarathiName: string;
  partyAcronym: string;
  partyLogoUrl: string;
  partySymbolUrl: string;

  // Step 4: Election
  electionType: string;
  electionName: string;
  electionYear: string;
  pollingDate: string;

  // Step 5: Geography & Structured Data Segregation
  state: string;
  district: string;
  acNumber: string;
  acName: string;
  pcNumber: string;
  pcName: string;
  corporationName: string;
  wardNumber: string;
  zpName: string;
  gatName: string;

  // Election Data Segregation
  constituencyPartitionKey: string;
  boothStart: number;
  boothEnd: number;
  partitionStrategy: "CLUSTERED_BY_WARD" | "PRABHAAG_SEGMENTED" | "FULL_CONSTITUENCY";
  campaignCriteria: string[];
  isolationBoundaryStatus: "ENFORCED" | "FLEXIBLE";
  electoralRollCap: number;

  // Step 6: White-label Application Setup
  appName: string;
  facebookUrl: string;
  instagramUrl: string;
  candidateSupportNo: string;
  splashScreenUrl: string;
  appIconUrl: string;
  whatsappSplashUrl: string;
  printerSplashBwUrl: string;
  pdfExcelImport: boolean;
  allowImage: boolean;
  buildApk: boolean;

  // Step 7: Subscription Request
  requestedPlan: "ELECTION_AI" | "ELECTION_NO_AI" | "OFFICE_12M_AI" | "OFFICE_12M_NO_AI" | "OFFICE_6M_AI" | "OFFICE_6M_NO_AI" | "TRIAL_5D";
  requestedPlanTier: string;
  requestedDuration: string;
  estimatedPrice: string;

  // Step 8: Feature Entitlements & Permissions
  featureEntitlements: CandidateFeatureEntitlements;
  defaultKaryakartaPermissions: string[];

  // Step 9: Review & Affirmation
  agreedToTerms: boolean;
}

type BrandingImageField =
  | "splashScreenUrl"
  | "appIconUrl"
  | "whatsappSplashUrl"
  | "printerSplashBwUrl";

const BRANDING_IMAGE_SLOTS: {
  key: BrandingImageField;
  label: string;
  dimensionHint: string;
}[] = [
  {
    key: "splashScreenUrl",
    label: "Splash Screen Image",
    dimensionHint: "Best size: 700px × 1280px",
  },
  {
    key: "appIconUrl",
    label: "App Icon Image",
    dimensionHint: "Best size: 512px × 512px",
  },
  {
    key: "whatsappSplashUrl",
    label: "WhatsApp Splash",
    dimensionHint: "Best size: 700px × 1280px",
  },
  {
    key: "printerSplashBwUrl",
    label: "Printer Splash (B&W)",
    dimensionHint: "Image should be black & white",
  },
];

export default function NewCandidateWizardPage() {
  const ui = useUiText("distributor");
  const { distributor } = useDistributorAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [stepError, setStepError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdCandidate, setCreatedCandidate] = useState<{ organizationId: string; code: string } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [brandingFileNames, setBrandingFileNames] = useState<Partial<Record<BrandingImageField, string>>>({});
  const images = useImageUpload();
  const [brandingUploadErrors, setBrandingUploadErrors] = useState<Partial<Record<BrandingImageField, string>>>({});
  const [brandingUploading, setBrandingUploading] = useState<Partial<Record<BrandingImageField, boolean>>>({});

  const [formData, setFormData] = useState<FormData>({
    username: "",
    password: "",
    mobile: "",
    email: "",
    accountType: "SALE",

    candidateName: "",
    candidateMarathiName: "",
    candidateType: "MAIN",

    partyName: "",
    partyMarathiName: "",
    partyAcronym: "",
    partyLogoUrl: "",
    partySymbolUrl: "",

    electionType: "VIDHAN_SABHA",
    electionName: "Maharashtra Legislative Assembly 2026",
    electionYear: "2026",
    pollingDate: "2026-11-20",

    state: "Maharashtra",
    district: "Pune",
    acNumber: "214",
    acName: "Pune Cantonment",
    pcNumber: "34",
    pcName: "Pune",
    corporationName: "PMC",
    wardNumber: "12",
    zpName: "Pune Zilla Parishad",
    gatName: "Haveli",

    constituencyPartitionKey: "MH-AC214-KOTHRUD",
    boothStart: 1,
    boothEnd: 284,
    partitionStrategy: "FULL_CONSTITUENCY",
    campaignCriteria: ["Main Candidate War Room", "Booth Coordinators Only"],
    isolationBoundaryStatus: "ENFORCED",
    electoralRollCap: 342150,

    appName: "r Connect",
    facebookUrl: "",
    instagramUrl: "",
    candidateSupportNo: "+91 98765 43210",
    splashScreenUrl: "",
    appIconUrl: "",
    whatsappSplashUrl: "",
    printerSplashBwUrl: "",
    pdfExcelImport: false,
    allowImage: false,
    buildApk: false,

    requestedPlan: "ELECTION_AI",
    requestedPlanTier: "Election Module with AI Mode",
    requestedDuration: "Election End Date + 15 Days Grace Period",
    estimatedPrice: "₹1,50,000",

    featureEntitlements: DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
    defaultKaryakartaPermissions: [],

    agreedToTerms: false,
  });

  const [elections, setElections] = useState<ElectionConfig[]>(legacyElections);
  const [manualLocation, setManualLocation] = useState(false);
  const [selectedPath, setSelectedPath] = useState<LocationNode[]>([]);
  const [choices, setChoices] = useState<LocationNode[][]>([]);
  const election = elections.find(item => item.code === formData.electionType);
  const levels = election?.levelSchemaJson ?? [];
  const nextLevel = levels[selectedPath.length];
  const last = selectedPath.at(-1);
  const geoNodeId = !manualLocation ? last?.id || undefined : undefined;
  const keyedName = !manualLocation ? selectedPath.slice(2).filter(node => node.levelType !== "BOOTH").at(-1)?.name : undefined;
  const constituencyName = keyedName || ({
    VIDHAN_SABHA: formData.acName,
    LOK_SABHA: formData.pcName,
    MUNICIPAL_CORP: formData.wardNumber,
    ZILLA_PARISHAD: formData.gatName,
  }[formData.electionType] ?? formData.acName);

  useEffect(() => {
    const controller = new AbortController();
    getElectionTypes(controller.signal).then(types => {
      if (controller.signal.aborted) return;
      setElections(types);
      setManualLocation(types === legacyElections);
      if (types[0]) setFormData(prev => types.some(t => t.code === prev.electionType)
        ? prev : { ...prev, electionType: types[0]!.code });
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (manualLocation || currentStep < 4 || currentStep > 5) return;
    // Each response belongs to exactly one parent. Switching parents aborts the previous request.
    if (!selectedPath.length && choices[0]?.length && formData.state) {
      const state = choices[0].find(node => node.name === formData.state);
      if (state) setSelectedPath([state]);
      return;
    }
    const depth = selectedPath.length;
    if (depth === 1 && choices[1]?.length && formData.district) {
      const district = choices[1].find(node => node.name === formData.district);
      if (district) setSelectedPath([...selectedPath, district]);
      return;
    }
    if (choices[depth]?.length === 0 && nextLevel !== "BOOTH") {
      return;
    }
    if (choices[depth] !== undefined) return;
    if (!nextLevel || !election) return;
    const controller = new AbortController();
    getGeoNodes(election.code, nextLevel, selectedPath.at(-1), controller.signal).then(nodes => {
      if (!controller.signal.aborted) setChoices(prev => [...prev.slice(0, depth), nodes]);
    }).catch(() => {});
    return () => controller.abort();
  }, [currentStep, election, nextLevel, selectedPath, choices, manualLocation, formData.state, formData.district]);

  const EMPTY_SUBDISTRICT_GEO = {
    acNumber: "",
    acName: "",
    pcNumber: "",
    pcName: "",
    wardNumber: "",
    gatName: "",
    corporationName: "",
    zpName: "",
  };

  function resetGeographyFromLevel(
    level: "electionType" | "state" | "district" | "subdistrict",
    value = "",
  ) {
    setStepError("");
    if (level === "electionType") {
      setManualLocation(elections === legacyElections);
      setSelectedPath([]);
      setChoices([]);
      setFormData((prev) => ({
        ...prev,
        electionType: value || prev.electionType,
        ...EMPTY_SUBDISTRICT_GEO,
      }));
      return;
    }
    if (level === "state") {
      setSelectedPath([]);
      setChoices((prev) => prev.slice(0, 1));
      setFormData((prev) => ({
        ...prev,
        state: value,
        district: "",
        ...EMPTY_SUBDISTRICT_GEO,
      }));
      return;
    }
    if (level === "district") {
      setSelectedPath((prev) => prev.slice(0, 1));
      setChoices((prev) => prev.slice(0, 2));
      setFormData((prev) => ({
        ...prev,
        district: value,
        ...EMPTY_SUBDISTRICT_GEO,
      }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      ...EMPTY_SUBDISTRICT_GEO,
    }));
  }

  function selectLocation(depth: number, node?: LocationNode) {
    const path = selectedPath.slice(0, depth);
    if (node) path.push(node);
    setSelectedPath(path);
    setChoices(prev => prev.slice(0, depth + 1));
    setStepError("");
    setFormData(prev => ({
      ...prev,
      state: path[0]?.name ?? "",
      district: depth === 0 ? "" : (path[1]?.name ?? ""),
      acName: depth <= 1 ? "" : (path.find(n => n.levelType === "ASSEMBLY_CONSTITUENCY")?.name ?? ""),
      pcName: depth <= 1 ? "" : (path.find(n => n.levelType === "PARLIAMENTARY_CONSTITUENCY")?.name ?? ""),
      wardNumber: depth <= 1 ? "" : (path.find(n => n.levelType === "WARD")?.name ?? ""),
      gatName: depth <= 1 ? "" : (path.find(n => n.levelType === "GAT")?.name ?? ""),
      corporationName: depth <= 1 ? "" : (path.find(n => n.levelType === "CORPORATION")?.name ?? ""),
      zpName: depth <= 1 ? "" : (path.find(n => n.levelType === "ZILLA_PARISHAD")?.name ?? ""),
      acNumber: depth <= 1 ? "" : (path.find(n => n.levelType === "ASSEMBLY_CONSTITUENCY")?.code.split("-").pop() ?? ""),
      pcNumber: depth <= 1 ? "" : (path.find(n => n.levelType === "PARLIAMENTARY_CONSTITUENCY")?.code.split("-").pop() ?? ""),
    }));
  }

  function renderLocation(level: string, depth: number) {
    const locationKey = (node: LocationNode) => node.id || "local:" + node.name;
    const options = choices[depth];
    if (!options?.length) return null;
    return (
      <div key={level}>
        <label htmlFor={"location-" + level} className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
          {ui(level === "STATE" ? "State / Union Territory" : level === "DISTRICT" ? "Administrative District" : level.replaceAll("_", " "))}
          {level !== "BOOTH" && " *"}
        </label>
        <select
          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
          id={"location-" + level}
          value={selectedPath[depth] ? locationKey(selectedPath[depth]) : ""}
          onChange={e => {
            if (e.target.value === "__manual") setManualLocation(true);
            else selectLocation(depth, options.find(n => locationKey(n) === e.target.value));
          }}
        >
          <option value="">{ui("Select")}</option>
          {options.map(node => <option key={locationKey(node)} value={locationKey(node)}>{node.name}</option>)}
          <option value="__manual">{ui("Enter manually")}</option>
        </select>
      </div>
    );
  }

  const steps = [
    { id: 1, title: "Account Details", icon: User },
    { id: 2, title: "Candidate Details", icon: User },
    { id: 3, title: "Party Details", icon: Flag },
    { id: 4, title: "Election Details", icon: Vote },
    { id: 5, title: "Geography & Segregation", icon: MapPin },
    { id: 6, title: "White-label App", icon: Smartphone },
    { id: 7, title: "Subscription Request", icon: CreditCard },
    { id: 8, title: "Access & Rights", icon: KeyRound },
    { id: 9, title: "Review & Submit", icon: FileCheck2 },
  ];
  const totalSteps = steps.length;
  const activeStepMeta = steps.find((s) => s.id === currentStep) || steps[0];
  const completionPct = Math.round((currentStep / totalSteps) * 100);

  const updateField = (field: keyof FormData, value: any) => {
    setStepError("");
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleBrandingImageSelect = async (field: BrandingImageField, file: File | undefined) => {
    if (!file) return;
    const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setBrandingUploadErrors((prev) => ({
        ...prev,
        [field]: "Please upload a valid PNG, JPG, or WEBP image.",
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setBrandingUploadErrors((prev) => ({
        ...prev,
        [field]: "File size must be 5 MB or less.",
      }));
      return;
    }

    setBrandingUploadErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setBrandingFileNames((prev) => ({ ...prev, [field]: file.name }));

    setBrandingUploading(prev => ({ ...prev, [field]: true }));
    try {
      const url = await images.upload(field, file, "branding", "/distributor/uploads/branding");
      if (url) updateField(field, url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed.";
      setBrandingUploadErrors(prev => ({ ...prev, [field]: message }));
    } finally {
      setBrandingUploading(prev => ({ ...prev, [field]: false }));
    }
  };

  const handleClearBrandingImage = (field: BrandingImageField) => {
    updateField(field, "");
    setBrandingFileNames((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setBrandingUploadErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      if (formData.password.trim().length < 8) {
        return "Temporary access password must be at least 8 characters.";
      }
      const cleanMobile = formData.mobile.replace(/[\s-]/g, "");
      if (!/^\+?[1-9]\d{9,14}$/.test(cleanMobile)) {
        return "Enter a valid candidate mobile number (e.g. +91 98765 43210).";
      }
      if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        return "Enter a valid official contact email address.";
      }
    }
    if (step === 2 && formData.candidateName.trim().length < 3) {
      return "Candidate English name must be at least 3 characters.";
    }
    if (step === 3 && formData.partyName.trim().length < 2) {
      return "Party full name is required (at least 2 characters).";
    }
    if (step === 5) {
      if (!formData.state.trim()) return "State / Union Territory is required.";
      if (!formData.district.trim()) return "Administrative district is required.";
      if (!manualLocation && choices[0]?.length && nextLevel && nextLevel !== "BOOTH") {
        const pendingChoices = choices[selectedPath.length];
        if (pendingChoices === undefined) {
          return "Please wait for locations to load.";
        }
        if (pendingChoices.length > 0) {
          return "Select a location or enter it manually.";
        }
      }
      const locus = constituencyName.trim();
      if (locus.length < 2) return "Constituency / Ward name is required.";
    }
    if (step === 6) {
      if (formData.appName.trim() && formData.appName.trim().length < 2) {
        return "Branded application title must be at least 2 characters.";
      }
      if (formData.facebookUrl.trim() && !/^https?:\/\/.+/i.test(formData.facebookUrl.trim())) {
        return "Facebook link must start with http:// or https://.";
      }
      if (formData.instagramUrl.trim() && !/^https?:\/\/.+/i.test(formData.instagramUrl.trim())) {
        return "Instagram link must start with http:// or https://.";
      }
    }
    return null;
  };

  const handleGoToStep = (targetStep: number) => {
    if (targetStep <= currentStep) {
      setStepError("");
      setCurrentStep(targetStep);
      return;
    }
    const err = validateStep(currentStep);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError("");
    setCurrentStep(targetStep);
  };

  const handleNext = () => {
    const err = validateStep(currentStep);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError("");
    if (currentStep < totalSteps) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    setStepError("");
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const handleSubmit = async () => {
    setSubmitError("");
    for (const s of [1, 2, 3, 5, 6]) {
      const err = validateStep(s);
      if (err) {
        setSubmitError(err);
        setCurrentStep(s);
        return;
      }
    }
    setIsSubmitting(true);
    const planMap: Record<string, string> = {
      TRIAL_5D: "TRIAL_5D",
      OFFICE_6M_AI: "OFFICE_6M",
      OFFICE_6M_NO_AI: "OFFICE_6M",
      OFFICE_12M_AI: "OFFICE_12M",
      OFFICE_12M_NO_AI: "OFFICE_12M",
      ELECTION_AI: "ELECTION_MODULE",
      ELECTION_NO_AI: "ELECTION_MODULE",
    };

    try {
        const result = await apiFetch<never>("/distributor/candidates", {
          method: "POST",
          idempotencyKey: `onboard-${formData.mobile}-${Date.now()}`,
          body: JSON.stringify({
            candidateName: formData.candidateName.trim(),
            mobile: formData.mobile.trim(),
            email: formData.email.trim() || undefined,
            password: formData.password,
            partyName: formData.partyName.trim() || "Independent",
            electionType: formData.electionType,
            geoNodeId: keyedName ? geoNodeId : undefined,
            state: formData.state,
            constituencyName,
            district: formData.district,
            planType: planMap[formData.requestedPlan] || "ELECTION_MODULE",
            grossAmount: Number(String(formData.estimatedPrice).replace(/[^\d]/g, "")) || 150000,
            whiteLabel: {
              appTitle: formData.appName.trim() || undefined,
              facebookUrl: formData.facebookUrl.trim(),
              instagramUrl: formData.instagramUrl.trim(),
              supportNumber: formData.candidateSupportNo.trim(),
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
          }),
        });
      const response = result as typeof result & {
        candidate?: { organizationId: string; code: string };
      };
      if (!response.success || !response.candidate?.organizationId) {
        throw new Error("The server did not confirm candidate onboarding.");
      }
      setCreatedCandidate(response.candidate);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 408) {
        setSubmitError(error.message);
      } else {
        setSubmitError(ui("Candidate request could not be confirmed. Check your candidate list before trying again."));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdCandidate) {
    return (
      <DistributorLayout title={ui("Candidate Request Submitted")}>
        <div className="max-w-xl mx-auto py-12 text-center bg-white dark:bg-[#151E2D] rounded-3xl p-8 border border-slate-200 dark:border-[#29364A] shadow-premium">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">
            {ui("Candidate Request Submitted")}
          </h2>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-2">
            {ui("Candidate")} <span className="font-bold text-slate-800 dark:text-slate-200">{formData.candidateName}</span> {ui("was submitted for Super Admin review.")}
          </p>
          <p className="text-xs text-slate-600 dark:text-[#94A3B8] mt-2">{ui("Login and commission settlement begin after Super Admin approval.")}</p>
          <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0B101A] text-xs text-left text-slate-700 dark:text-[#94A3B8] space-y-1">
            <div className="flex justify-between">
              <span>{ui("Candidate ID:")}</span>
              <Link className="font-mono font-bold underline" href={`/distributor/candidates/${createdCandidate.organizationId}`}>
                {createdCandidate.code}
              </Link>
            </div>
            <div className="flex justify-between">
              <span>{ui("Status:")}</span>
              <span className="font-bold text-emerald-700">{ui("Pending Super Admin Approval")}</span>
            </div>
            <div className="flex justify-between">
              <span>{ui("Franchise Binding:")}</span>
              <span className="text-[#1D61E0] font-bold">{distributor?.name}</span>
            </div>
          </div>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              href="/distributor/candidates"
              className="px-4 py-2 text-xs font-bold bg-[#1D61E0] hover:bg-blue-600 text-white rounded-xl shadow-premium-xs transition"
            >
              {ui("Return to Candidates")}
            </Link>
            <Link
              href="/distributor/dashboard"
              className="px-4 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-[#0B101A] dark:text-slate-200 rounded-xl transition"
            >
              {ui("Dashboard")}
            </Link>
          </div>
        </div>
      </DistributorLayout>
    );
  }

  return (
    <DistributorLayout
      title={ui("9-Step Candidate Creation Wizard")}
      subtitle={ui("Complete official candidate onboarding securely bound to your authenticated distributor account")}
    >
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Step Progress Header & Stepper */}
        <div className="bg-white dark:bg-[#151E2D] rounded-2xl p-4 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-800 dark:text-[#F8FAFC]">
              {ui("Step")} {currentStep} {ui("of")} {totalSteps}: <span className="text-[#1D61E0]">{activeStepMeta?.title ?? ui("Account Details")}</span>
            </span>
            <span className="font-semibold text-slate-600 dark:text-[#94A3B8]">
              {completionPct}{ui("% Complete")}
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#0B101A] overflow-hidden">
            <div
              className="h-full bg-[#1D61E0] rounded-full transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>

          <div className="overflow-x-auto pt-1">
            <div className="flex items-center min-w-max gap-2">
              {steps.map((st) => {
                const isPast = currentStep > st.id;
                const isCurr = currentStep === st.id;

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleGoToStep(st.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isCurr
                        ? "bg-[#1D61E0] text-white shadow-premium-xs"
                        : isPast
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "text-slate-600 dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isCurr
                          ? "bg-white text-[#1D61E0]"
                          : isPast
                          ? "bg-emerald-500 text-white"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-[#94A3B8]"
                      }`}
                    >
                      {isPast ? <Check className="w-3 h-3" /> : st.id}
                    </span>
                    <span className="whitespace-nowrap">{ui(st.title)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Current Step Form Body */}
        <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-[#29364A] shadow-premium-sm min-h-[420px] flex flex-col justify-between">
          <div>
            {/* Step 1: Account Details */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 1: Account Login & Initial Provisioning")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Establish credential baseline and trial/sale designation for the candidate war room.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Account Username / User ID *")}
                    </label>
                    <input
                      type="text"
                      value={formData.username}
                      onChange={(e) => updateField("username", e.target.value)}
                      placeholder={ui("e.g. rajesh.patil")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Temporary Access Password *")}
                    </label>
                    <input
                      type="password"
                      value={formData.password}
                      onChange={(e) => updateField("password", e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Primary Candidate Mobile *")}
                    </label>
                    <input
                      type="tel"
                      value={formData.mobile}
                      onChange={(e) => updateField("mobile", e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Official Contact Email")}
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      placeholder={ui("candidate@elections.in")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1.5">
                      {ui("Provisioning Account Type *")}
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => updateField("accountType", "SALE")}
                        className={`p-3 rounded-xl border text-left text-xs font-semibold transition ${
                          formData.accountType === "SALE"
                            ? "border-[#1D61E0] bg-blue-50/60 dark:bg-blue-950/40 text-[#1D61E0]"
                            : "border-slate-200 dark:border-[#29364A] hover:border-slate-300"
                        }`}
                      >
                        <div className="font-bold">{ui("Commercial Sale")}</div>
                        <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                          {ui("Full campaign license requiring commercial payment verification")}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateField("accountType", "DEMO")}
                        className={`p-3 rounded-xl border text-left text-xs font-semibold transition ${
                          formData.accountType === "DEMO"
                            ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                            : "border-slate-200 dark:border-[#29364A] hover:border-slate-300"
                        }`}
                      >
                        <div className="font-bold">{ui("Trial / Demo")}</div>
                        <div className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                          {ui("Time-restricted trial account for preliminary candidate presentation")}
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Candidate Details */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 2: Candidate Name & Designation")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Bilingual name records required for voter slips, EVM ballots, and reports.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Candidate Name (English) *")}
                    </label>
                    <input
                      type="text"
                      value={formData.candidateName}
                      onChange={(e) => updateField("candidateName", e.target.value)}
                      placeholder={ui("e.g. Adv. Rajesh Mohan Patil")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Candidate Name (Marathi / Devnagari) *")}
                    </label>
                    <input
                      type="text"
                      value={formData.candidateMarathiName}
                      onChange={(e) => updateField("candidateMarathiName", e.target.value)}
                      placeholder="à¤‰à¤¦à¤¾. à¤…à¥…à¤¡. à¤°à¤¾à¤œà¥‡à¤¶ à¤®à¥‹à¤¹à¤¨ à¤ªà¤¾à¤Ÿà¥€à¤²"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Candidate Role Classification *")}
                    </label>
                    <select
                      value={formData.candidateType}
                      onChange={(e) => updateField("candidateType", e.target.value)}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    >
                      <option value="MAIN">{ui("Lead Principal Candidate")}</option>
                      <option value="ALLIANCE">{ui("Alliance Supported Candidate")}</option>
                      <option value="INDEPENDENT">{ui("Independent Candidate")}</option>
                      <option value="DUMMY">{ui("Covering / Dummy Candidate")}</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Party Details */}
            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 3: Political Party Affiliation & Symbols")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Party branding for voter slips, posters, and booth worker mobile views.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Party Full Name (English) *")}
                    </label>
                    <input
                      type="text"
                      value={formData.partyName}
                      onChange={(e) => updateField("partyName", e.target.value)}
                      placeholder={ui("e.g. Rashtriya Janata Party")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Party Name (Marathi) *")}
                    </label>
                    <input
                      type="text"
                      value={formData.partyMarathiName}
                      onChange={(e) => updateField("partyMarathiName", e.target.value)}
                      placeholder="à¤‰à¤¦à¤¾. à¤°à¤¾à¤·à¥à¤Ÿà¥à¤°à¥€à¤¯ à¤œà¤¨à¤¤à¤¾ à¤ªà¤¾à¤°à¥à¤Ÿà¥€"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Party Acronym (e.g. RJP, INC, BJP)")}
                    </label>
                    <input
                      type="text"
                      value={formData.partyAcronym}
                      onChange={(e) => updateField("partyAcronym", e.target.value)}
                      placeholder={ui("RJP")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Election Symbol Name / URL")}
                    </label>
                    <input
                      type="text"
                      value={formData.partySymbolUrl}
                      onChange={(e) => updateField("partySymbolUrl", e.target.value)}
                      placeholder={ui("e.g. Lotus / Clock / Bow & Arrow")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Election Details */}
            {currentStep === 4 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 4: Election Type & Schedule")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Determines the dynamic electoral geography inputs in Step 5.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Election Category *")}
                    </label>
                    <select
                      value={formData.electionType}
                      onChange={(e) => {
                        resetGeographyFromLevel("electionType", e.target.value);
                      }}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    >
                      {elections.map(item => (
                        <option key={item.code} value={item.code}>
                          {ui(legacyElections.find(e => e.code === item.code)?.name ?? item.name)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Official Election Name *")}
                    </label>
                    <input
                      type="text"
                      value={formData.electionName}
                      onChange={(e) => updateField("electionName", e.target.value)}
                      placeholder={ui("Maharashtra Assembly General 2026")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                      {ui("Election Year *")}
                    </label>
                    <input
                      type="text"
                      value={formData.electionYear}
                      onChange={(e) => updateField("electionYear", e.target.value)}
                      placeholder="2026"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: Dynamic Geography */}
            {currentStep === 5 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {ui("Step 5: Dynamic Electoral Locus & Geography")}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-[#1D61E0]">
                      {formData.electionType.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Fields dynamically adapt to the selected election level.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {!manualLocation && choices[0]?.length && election ? (
                    <>
                      {levels.slice(0, 2).map(renderLocation)}
                      {formData.electionType === "VIDHAN_SABHA" && (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                            {ui("AC Number (Assembly Constituency) *")}
                          </label>
                          <input
                            type="text"
                            value={formData.acNumber}
                            onChange={(e) => updateField("acNumber", e.target.value)}
                            placeholder="e.g. 214"
                            className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                          />
                        </div>
                      )}
                      {formData.electionType === "LOK_SABHA" && (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                            {ui("PC Number (Parliamentary Constituency) *")}
                          </label>
                          <input
                            type="text"
                            value={formData.pcNumber}
                            onChange={(e) => updateField("pcNumber", e.target.value)}
                            placeholder="e.g. 34"
                            className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                          />
                        </div>
                      )}
                      {levels.slice(2).map((level, index) => renderLocation(level, index + 2))}
                      {selectedPath.length >= 2 && nextLevel && nextLevel !== "BOOTH" && choices[selectedPath.length]?.length === 0 && (
                        <>
                          {!["LOK_SABHA", "MUNICIPAL_CORP", "ZILLA_PARISHAD"].includes(formData.electionType) && (
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                {ui("AC Name (English & Marathi) *")}
                              </label>
                              <input
                                type="text"
                                value={formData.acName}
                                onChange={(e) => updateField("acName", e.target.value)}
                                placeholder={ui("Pune Cantonment")}
                                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                              />
                            </div>
                          )}
                          {formData.electionType === "LOK_SABHA" && (
                            <div>
                              <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                {ui("PC Name *")}
                              </label>
                              <input
                                type="text"
                                value={formData.pcName}
                                onChange={(e) => updateField("pcName", e.target.value)}
                                placeholder={ui("Pune")}
                                className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                              />
                            </div>
                          )}
                          {formData.electionType === "MUNICIPAL_CORP" && (
                            <>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                  {ui("Municipal Corporation Name *")}
                                </label>
                                <input
                                  type="text"
                                  value={formData.corporationName}
                                  onChange={(e) => updateField("corporationName", e.target.value)}
                                  placeholder={ui("Pune Municipal Corporation (PMC)")}
                                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                  {ui("Ward / Prabhag Number & Name *")}
                                </label>
                                <input
                                  type="text"
                                  value={formData.wardNumber}
                                  onChange={(e) => updateField("wardNumber", e.target.value)}
                                  placeholder={ui("Ward No. 12")}
                                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                                />
                              </div>
                            </>
                          )}
                          {formData.electionType === "ZILLA_PARISHAD" && (
                            <>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                  {ui("Zilla Parishad Body *")}
                                </label>
                                <input
                                  type="text"
                                  value={formData.zpName}
                                  onChange={(e) => updateField("zpName", e.target.value)}
                                  placeholder={ui("Pune ZP")}
                                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                                  {ui("Gat / Gan Electoral Circle *")}
                                </label>
                                <input
                                  type="text"
                                  value={formData.gatName}
                                  onChange={(e) => updateField("gatName", e.target.value)}
                                  placeholder={ui("Haveli Gan")}
                                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                                />
                              </div>
                            </>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      {elections !== legacyElections && (
                        <div className="md:col-span-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setManualLocation(false);
                              setSelectedPath([]);
                              setChoices([]);
                              setStepError("");
                            }}
                            className="text-xs font-bold text-[#1D61E0] hover:underline cursor-pointer"
                          >
                            {ui("Use location dropdowns")}
                          </button>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("State / Union Territory *")}
                        </label>
                        <input
                          list="state-options"
                          type="text"
                          value={formData.state}
                          onChange={(e) => resetGeographyFromLevel("state", e.target.value)}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                        <datalist id="state-options">{INDIA_STATES_AND_UTS.map(n => <option key={n.name} value={n.name} />)}</datalist>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("Administrative District *")}
                        </label>
                        <input
                          list="district-options"
                          type="text"
                          value={formData.district}
                          onChange={(e) => resetGeographyFromLevel("district", e.target.value)}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                        <datalist id="district-options">{INDIA_STATES_AND_UTS.find(state => state.name === formData.state)?.districts.map(name => <option key={name} value={name} />)}</datalist>
                      </div>

                      {/* Morphing according to Election Type */}
                      {!["LOK_SABHA", "MUNICIPAL_CORP", "ZILLA_PARISHAD"].includes(formData.electionType) && (
                        <>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                              {ui("AC Number (Assembly Constituency) *")}
                            </label>
                            <input
                              type="text"
                              value={formData.acNumber}
                              onChange={(e) => updateField("acNumber", e.target.value)}
                              placeholder="e.g. 214"
                              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                              {ui("AC Name (English & Marathi) *")}
                            </label>
                            <input
                              type="text"
                              value={formData.acName}
                              onChange={(e) => updateField("acName", e.target.value)}
                              placeholder={ui("Pune Cantonment (à¤ªà¥à¤£à¥‡ à¤›à¤¾à¤µà¤£à¥€)")}
                              className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                            />
                          </div>
                    </>
                  )}

                  {formData.electionType === "LOK_SABHA" && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("PC Number (Parliamentary Constituency) *")}
                        </label>
                        <input
                          type="text"
                          value={formData.pcNumber}
                          onChange={(e) => updateField("pcNumber", e.target.value)}
                          placeholder="e.g. 34"
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("PC Name *")}
                        </label>
                        <input
                          type="text"
                          value={formData.pcName}
                          onChange={(e) => updateField("pcName", e.target.value)}
                          placeholder={ui("Pune")}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                    </>
                  )}

                  {formData.electionType === "MUNICIPAL_CORP" && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("Municipal Corporation Name *")}
                        </label>
                        <input
                          type="text"
                          value={formData.corporationName}
                          onChange={(e) => updateField("corporationName", e.target.value)}
                          placeholder={ui("Pune Municipal Corporation (PMC)")}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("Ward / Prabhag Number & Name *")}
                        </label>
                        <input
                          type="text"
                          value={formData.wardNumber}
                          onChange={(e) => updateField("wardNumber", e.target.value)}
                          placeholder={ui("Ward No. 12 (Kothrud Depot)")}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                    </>
                  )}

                  {formData.electionType === "ZILLA_PARISHAD" && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("Zilla Parishad Body *")}
                        </label>
                        <input
                          type="text"
                          value={formData.zpName}
                          onChange={(e) => updateField("zpName", e.target.value)}
                          placeholder={ui("Pune ZP")}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                          {ui("Gat / Gan Electoral Circle *")}
                        </label>
                        <input
                          type="text"
                          value={formData.gatName}
                          onChange={(e) => updateField("gatName", e.target.value)}
                          placeholder={ui("Haveli Gan")}
                          className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                        />
                      </div>
                    </>
                  )}
                    </>
                  )}
                </div>

                {/* Structured Election Data Segregation & Partitioning Boundary */}
                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-[#29364A] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-[#1D61E0] text-white flex items-center justify-center shrink-0">
                        <Database className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
                          {ui("Structured Election Data Segregation")}
                        </h4>
                        <p className="text-[11px] text-slate-600 dark:text-[#94A3B8]">
                          {ui("Enforce strict data isolation boundaries to partition voter rolls by booth number, constituency, and campaign roles.")}
                        </p>
                      </div>
                    </div>
                    <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shrink-0">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      {ui("ENFORCED (Zero Cross-Leakage)")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                        {ui("Constituency Data Partition Key *")}
                      </label>
                      <input
                        type="text"
                        value={formData.constituencyPartitionKey}
                        onChange={(e) => updateField("constituencyPartitionKey", e.target.value)}
                        placeholder={ui("e.g. MH-AC214-KOTHRUD")}
                        className="w-full px-3.5 py-2 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-[#1D61E0] dark:text-blue-400 uppercase"
                      />
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        {ui("Unique database partition key mapping this candidate's voter records.")}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-white mb-1">
                        {ui("Data Partitioning Strategy *")}
                      </label>
                      <select
                        value={formData.partitionStrategy}
                        onChange={(e) => updateField("partitionStrategy", e.target.value)}
                        className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC]"
                      >
                        <option value="FULL_CONSTITUENCY">{ui("Full Assembly / Constituency Electoral Roll")}</option>
                        <option value="CLUSTERED_BY_WARD">{ui("Clustered by Ward / Prabhag Boundaries")}</option>
                        <option value="PRABHAAG_SEGMENTED">{ui("Prabhaag Segmented Micro-Boundaries")}</option>
                      </select>
                      <span className="text-[10px] text-slate-500 mt-1 block">
                        {ui("Controls how voter clusters and polling booths are segmented across teams.")}
                      </span>
                    </div>

                    {/* Booth Number Partitioning Range */}
                    <div className="md:col-span-2 p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/50 dark:bg-[#0B101A] space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-800 dark:text-white">
                          {ui("Polling Booth Number Partitioning Range")}
                        </label>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-[#1D61E0]">
                          {Math.max(1, formData.boothEnd - formData.boothStart + 1)} {ui("Booths Assigned")}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <span className="text-[11px] text-slate-600 dark:text-[#94A3B8] block mb-1">
                            {ui("Start Booth #")}
                          </span>
                          <input
                            type="number"
                            min={1}
                            value={formData.boothStart}
                            onChange={(e) => updateField("boothStart", Math.max(1, parseInt(e.target.value) || 1))}
                            className="w-full px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D]"
                          />
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-600 dark:text-[#94A3B8] block mb-1">
                            {ui("End Booth #")}
                          </span>
                          <input
                            type="number"
                            min={formData.boothStart}
                            value={formData.boothEnd}
                            onChange={(e) => updateField("boothEnd", Math.max(formData.boothStart, parseInt(e.target.value) || formData.boothStart))}
                            className="w-full px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D]"
                          />
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-600 dark:text-[#94A3B8] block mb-1">
                            {ui("Maximum Voter Roll Cap")}
                          </span>
                          <input
                            type="number"
                            step={1000}
                            value={formData.electoralRollCap}
                            onChange={(e) => updateField("electoralRollCap", Math.max(1000, parseInt(e.target.value) || 1000))}
                            className="w-full px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Specific Campaign Data Criteria Tags */}
                    <div className="md:col-span-2 space-y-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-white">
                        {ui("Campaign Data Partitioning Criteria (Select Applied Segments)")}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          "Main Candidate War Room",
                          "Alliance Partner Bloc",
                          "Youth Wing Desk",
                          "Women Front (Mahila Aghadi)",
                          "Booth Coordinators Only",
                          "Independent Campaign Desk",
                          "Prabhaag Incharge Access Only",
                        ].map((criterion) => {
                          const isSelected = formData.campaignCriteria.includes(criterion);
                          return (
                            <button
                              key={criterion}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  updateField(
                                    "campaignCriteria",
                                    formData.campaignCriteria.filter((c) => c !== criterion)
                                  );
                                } else {
                                  updateField("campaignCriteria", [...formData.campaignCriteria, criterion]);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                                isSelected
                                  ? "bg-[#1D61E0] text-white shadow-premium-xs"
                                  : "bg-slate-100 dark:bg-[#0B101A] text-slate-600 dark:text-[#94A3B8] hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              {isSelected ? <Check className="w-3.5 h-3.5" /> : null}
                              <span>{ui(criterion)}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {ui("Segmented campaign access ensures karyakartas only see voter chits and phone directories within their designated wing.")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: White-label Application Setup */}
            {currentStep === 6 && (
              <div className="space-y-6">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1D61E0] flex items-center justify-center shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {ui("Step 6: White-label Application Setup")}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                      {ui("Configure candidate branding, communication endpoints, official imagery, and APK compilation settings.")}
                    </p>
                  </div>
                </div>

                {/* Brand & Communication Inputs (Top Section) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                      {ui("Branded Application Title")}
                    </label>
                    <input
                      type="text"
                      value={formData.appName}
                      onChange={(e) => updateField("appName", e.target.value)}
                      placeholder={ui("r Connect")}
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                    <span className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] mt-1 block">
                      {ui("Displayed in mobile app header and APK manifest.")}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                      {ui("Facebook Link")}
                    </label>
                    <input
                      type="url"
                      value={formData.facebookUrl}
                      onChange={(e) => updateField("facebookUrl", e.target.value)}
                      placeholder="https://facebook.com/..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                      {ui("Instagram Link")}
                    </label>
                    <input
                      type="url"
                      value={formData.instagramUrl}
                      onChange={(e) => updateField("instagramUrl", e.target.value)}
                      placeholder="https://instagram.com/..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                  </div>

                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-1.5">
                      {ui("Candidate Support No.")}
                    </label>
                    <input
                      type="tel"
                      value={formData.candidateSupportNo}
                      onChange={(e) => updateField("candidateSupportNo", e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-[#1D61E0]"
                    />
                    <span className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] mt-1 block">
                      {ui("Helpline number for voter support and candidate inquiries.")}
                    </span>
                  </div>
                </div>

                {/* Branded Media Assets (4-Slot Upload Section) */}
                <div className="pt-2 border-t border-slate-100 dark:border-[#29364A] space-y-3">
                  <div className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">
                    {ui("Upload Images")}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {BRANDING_IMAGE_SLOTS.map((slot) => {
                      const fileName = brandingFileNames[slot.key];
                      const previewUrl = images.previews[slot.key] || imageSource(formData[slot.key] || "");
                      const uploadErr = brandingUploadErrors[slot.key];
                      const isUploading = Boolean(brandingUploading[slot.key]);

                      return (
                        <div
                          key={slot.key}
                          className="p-3 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] space-y-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                              {ui(slot.label)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8]">
                              {ui(slot.dimensionHint)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition shrink-0">
                              {isUploading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : null}
                              <span>{ui("Choose File")}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => {
                                  void handleBrandingImageSelect(slot.key, e.target.files?.[0]);
                                  e.target.value = "";
                                }}
                                className="hidden"
                              />
                            </label>
                            <span
                              className="text-[11px] text-slate-600 dark:text-[#94A3B8] truncate flex-1"
                              title={fileName || ui("No file chosen")}
                            >
                              {fileName || (previewUrl ? "Uploaded" : "No file chosen")}
                            </span>
                            {previewUrl && (
                              <button
                                type="button"
                                onClick={() => handleClearBrandingImage(slot.key)}
                                aria-label={`Remove ${slot.label}`}
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {previewUrl && (
                            <div className="h-20 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] flex items-center justify-center p-1">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={previewUrl}
                                alt={slot.label}
                                className={`max-h-full max-w-full object-contain ${
                                  slot.key === "printerSplashBwUrl" ? "grayscale contrast-125" : ""
                                }`}
                              />
                            </div>
                          )}

                          {uploadErr && (
                            <p className="text-[10.5px] text-rose-600 dark:text-rose-400 font-medium">
                              {uploadErr}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Additional Application Capabilities (Bottom Section) */}
                <div className="pt-3 border-t border-slate-100 dark:border-[#29364A]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto">
                    {[
                      { key: "pdfExcelImport" as const, label: "PDF/Excel Import" },
                      { key: "allowImage" as const, label: "Allow Image" },
                      { key: "buildApk" as const, label: "Build APK" },
                    ].map((cap) => (
                      <label
                        key={cap.key}
                        className="flex items-center justify-center gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-[#29364A] bg-slate-50/50 dark:bg-[#0B101A] hover:bg-slate-100/70 dark:hover:bg-[#1B2638] cursor-pointer transition"
                      >
                        <input
                          type="checkbox"
                          checked={formData[cap.key]}
                          onChange={(e) => updateField(cap.key, e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-[#F8FAFC]">
                          {ui(cap.label)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 7: Subscription Request (Official Catalog from Super Admin) */}
            {currentStep === 7 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {ui("Step 7: Subscription Package Request")}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {ui("Request Mode Only")}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Select official subscription tier according to central price book. Super Admin verifies and activates.")}
                  </p>
                </div>

                {/* Module Group 1: Election Module */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Vote className="w-4 h-4 text-[#1D61E0]" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      {ui("1. Election Module Plans (Validity: Election End Date + 15 Days Grace Period)")}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      {
                        id: "ELECTION_AI",
                        name: "Election Module with AI Mode",
                        price: "₹1,50,000",
                        tag: "Full AI Suite",
                        hasAi: true,
                        validity: "Election End Date + 15 Days Grace Period",
                        desc: "Full AI Voice Calling Suite (15,000 mins), WhatsApp Bot, AI Family Clustering, Turnout Guard.",
                      },
                      {
                        id: "ELECTION_NO_AI",
                        name: "Election Module without AI Mode",
                        price: "₹95,000",
                        tag: "Standard Roll",
                        hasAi: false,
                        validity: "Election End Date + 15 Days Grace Period",
                        desc: "Standard WhatsApp broadcast, full voter directory, slip printing, and data segregation.",
                      },
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          updateField("requestedPlan", tier.id);
                          updateField("requestedPlanTier", tier.name);
                          updateField("estimatedPrice", tier.price);
                          updateField("requestedDuration", tier.validity);
                        }}
                        className={`p-4 rounded-2xl border text-left transition ${
                          formData.requestedPlan === tier.id
                            ? "border-[#1D61E0] bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-[#F8FAFC] ring-2 ring-[#1D61E0]/20"
                            : "border-slate-200 dark:border-[#29364A] hover:border-slate-300 bg-white dark:bg-[#151E2D]"
                        }`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-xs font-bold">{ui(tier.name)}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-[#1D61E0]">
                            {ui(tier.tag)}
                          </span>
                        </div>
                        <div className="text-xl font-extrabold tracking-tight text-blue-600 dark:text-[#38BDF8]">{tier.price}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#1D61E0]" />
                          <span>{ui(tier.validity)}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-2">
                          {ui(tier.desc)}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Module Group 2: Office Module */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      {ui("2. Office Module Plans (Continuous Office & Grievance Governance)")}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      {
                        id: "OFFICE_12M_AI",
                        name: "Office – 12 Months with AI Mode",
                        price: "₹1,20,000",
                        validity: "12 Months Continuous",
                        hasAi: true,
                        tag: "12M + AI",
                      },
                      {
                        id: "OFFICE_12M_NO_AI",
                        name: "Office – 12 Months without AI",
                        price: "₹75,000",
                        validity: "12 Months Continuous",
                        hasAi: false,
                        tag: "12M Standard",
                      },
                      {
                        id: "OFFICE_6M_AI",
                        name: "Office – 6 Months with AI Mode",
                        price: "₹65,000",
                        validity: "6 Months Continuous",
                        hasAi: true,
                        tag: "6M + AI",
                      },
                      {
                        id: "OFFICE_6M_NO_AI",
                        name: "Office – 6 Months without AI",
                        price: "₹40,000",
                        validity: "6 Months Continuous",
                        hasAi: false,
                        tag: "6M Standard",
                      },
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          updateField("requestedPlan", tier.id);
                          updateField("requestedPlanTier", tier.name);
                          updateField("estimatedPrice", tier.price);
                          updateField("requestedDuration", tier.validity);
                        }}
                        className={`p-3.5 rounded-2xl border text-left transition ${
                          formData.requestedPlan === tier.id
                            ? "border-purple-500 bg-purple-50/70 dark:bg-purple-950/40 text-slate-900 dark:text-[#F8FAFC] ring-2 ring-purple-500/20"
                            : "border-slate-200 dark:border-[#29364A] hover:border-slate-300 bg-white dark:bg-[#151E2D]"
                        }`}
                      >
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[11px] font-bold truncate">{ui(tier.name)}</span>
                          {tier.hasAi && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                              {ui("AI")}
                            </span>
                          )}
                        </div>
                        <div className="text-lg font-extrabold tracking-tight text-purple-600 dark:text-purple-400">
                          {tier.price}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{ui(tier.validity)}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Module Group 3: Trial / Demo */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      {ui("3. Evaluation Sandbox")}
                    </span>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        updateField("requestedPlan", "TRIAL_5D");
                        updateField("requestedPlanTier", "Trial Demo (5 Days)");
                        updateField("estimatedPrice", "₹0 (Free Trial)");
                        updateField("requestedDuration", "Strict 5-Day Evaluation Window");
                      }}
                      className={`w-full p-3.5 rounded-2xl border text-left transition flex items-center justify-between ${
                        formData.requestedPlan === "TRIAL_5D"
                          ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 text-slate-900 dark:text-[#F8FAFC] ring-2 ring-amber-500/20"
                          : "border-slate-200 dark:border-[#29364A] hover:border-slate-300 bg-white dark:bg-[#151E2D]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold">{ui("Trial Demo (5 Days)")}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            {ui("Pitch Sandbox")}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-[#94A3B8] mt-0.5">
                          {ui("5-day evaluation sandbox with sample 1,000 verified voter records and watermarked slips.")}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-extrabold tracking-tight text-amber-600 dark:text-amber-400">₹0</div>
                        <div className="text-[10px] text-slate-500">{ui("Free 5 Days")}</div>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">{ui("Distributor Access Restriction:")}</span> {ui("Distributors cannot directly activate commercial paid plans or issue receipts. This request is transmitted to Super Admin billing for verification.")}
                  </div>
                </div>
              </div>
            )}

            {/* Step 8: Access & Permissions */}
            {currentStep === 8 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 8: Feature Entitlements & Permissions")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Configure candidate feature entitlements (AI Mode, Strategy, Field Map, Office & Reports) and Karyakarta-specific portal access.")}
                  </p>
                </div>

                <CandidateEntitlementsEditor
                  mode="onboarding"
                  featureEntitlements={formData.featureEntitlements}
                  onChangeEntitlements={(next) => updateField("featureEntitlements", next)}
                  defaultKaryakartaPermissions={formData.defaultKaryakartaPermissions}
                  onChangeDefaultKaryakartaPermissions={(next) =>
                    updateField("defaultKaryakartaPermissions", next)
                  }
                  candidateName={formData.candidateName.trim() || "this candidate"}
                />
              </div>
            )}

            {/* Step 9: Review & Submit */}
            {currentStep === 9 && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {ui("Step 9: Comprehensive Review & Confirmation")}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8]">
                    {ui("Verify all candidate parameters before generating the official onboarding record.")}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] space-y-2">
                    <div className="flex justify-between items-center font-bold text-slate-900 dark:text-[#F8FAFC] pb-1 border-b border-slate-100 dark:border-[#29364A]">
                      <span>{ui("Candidate Identity")}</span>
                      <button
                        onClick={() => setCurrentStep(2)}
                        className="text-[10px] text-[#1D61E0] hover:underline"
                      >
                        {ui("Edit")}
                      </button>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Name:")}</span>
                      <span className="font-bold">{formData.candidateName || ui("Not specified")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Marathi:")}</span>
                      <span>{formData.candidateMarathiName || ui("Not specified")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Mobile:")}</span>
                      <span className="font-mono">{formData.mobile || ui("Not specified")}</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] space-y-2">
                    <div className="flex justify-between items-center font-bold text-slate-900 dark:text-[#F8FAFC] pb-1 border-b border-slate-100 dark:border-[#29364A]">
                      <span>{ui("Electoral Geography")}</span>
                      <button
                        onClick={() => setCurrentStep(5)}
                        className="text-[10px] text-[#1D61E0] hover:underline"
                      >
                        {ui("Edit")}
                      </button>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Election:")}</span>
                      <span className="font-bold">{formData.electionType}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Constituency:")}</span>
                      <span>{constituencyName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("District:")}</span>
                      <span>{formData.district}</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] space-y-2">
                    <div className="flex justify-between items-center font-bold text-slate-900 dark:text-[#F8FAFC] pb-1 border-b border-slate-100 dark:border-[#29364A]">
                      <span>{ui("Subscription & Plan")}</span>
                      <button
                        type="button"
                        onClick={() => handleGoToStep(7)}
                        className="text-[10px] text-[#1D61E0] hover:underline"
                      >
                        {ui("Edit")}
                      </button>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Package:")}</span>
                      <span className="font-bold text-[#1D61E0]">{formData.requestedPlanTier || formData.requestedPlan}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Validity:")}</span>
                      <span className="font-medium text-slate-700 dark:text-[#94A3B8]">{formData.requestedDuration}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Est. Super Admin Quote:")}</span>
                      <span className="font-bold">{formData.estimatedPrice}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Account Type:")}</span>
                      <span className="font-bold">{formData.accountType}</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] space-y-2">
                    <div className="flex justify-between items-center font-bold text-slate-900 dark:text-[#F8FAFC] pb-1 border-b border-slate-100 dark:border-[#29364A]">
                      <span>{ui("White-label Application")}</span>
                      <button
                        type="button"
                        onClick={() => handleGoToStep(6)}
                        className="text-[10px] text-[#1D61E0] hover:underline"
                      >
                        {ui("Edit")}
                      </button>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("App Title:")}</span>
                      <span className="font-bold">{formData.appName || ui("Default")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Support No.:")}</span>
                      <span className="font-mono">{formData.candidateSupportNo || ui("Not specified")}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-[#94A3B8]">{ui("Assets Uploaded:")}</span>
                      <span className="font-semibold">
                        {[
                          formData.splashScreenUrl,
                          formData.appIconUrl,
                          formData.whatsappSplashUrl,
                          formData.printerSplashBwUrl,
                        ].filter(Boolean).length}{" "}
                        {ui("of 4")}
                      </span>
                    </div>
                  </div>

                  {/* Electoral Data Segregation Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] space-y-2 md:col-span-2 bg-blue-50/40 dark:bg-blue-950/20">
                    <div className="flex justify-between items-center font-bold text-slate-900 dark:text-[#F8FAFC] pb-1 border-b border-slate-100 dark:border-[#29364A]">
                      <span className="flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-[#1D61E0]" />
                        <span>{ui("Election Data Segregation & Boundaries")}</span>
                      </span>
                      <button
                        onClick={() => setCurrentStep(5)}
                        className="text-[10px] text-[#1D61E0] hover:underline"
                      >
                        {ui("Edit")}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-slate-600 dark:text-[#94A3B8] block">{ui("Partition Key:")}</span>
                        <span className="font-mono font-bold text-[#1D61E0]">{formData.constituencyPartitionKey}</span>
                      </div>
                      <div>
                        <span className="text-slate-600 dark:text-[#94A3B8] block">{ui("Assigned Booth Range:")}</span>
                        <span className="font-bold">
                          {ui("Booth #")}{formData.boothStart} – #{formData.boothEnd} ({formData.boothEnd - formData.boothStart + 1} {ui("Booths)")}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-600 dark:text-[#94A3B8] block">{ui("Isolation Status:")}</span>
                        <span className="font-bold text-emerald-600 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {ui("ENFORCED")}
                        </span>
                      </div>
                    </div>
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      <span className="text-[10px] text-slate-500 font-medium">{ui("Applied Wings:")}</span>
                      {formData.campaignCriteria.map((c, i) => (
                        <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-[#1D61E0] font-medium">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.agreedToTerms}
                    onChange={(e) => updateField("agreedToTerms", e.target.checked)}
                    className="w-4 h-4 rounded text-[#1D61E0] focus:ring-[#1D61E0] mt-0.5"
                  />
                  <div className="text-xs text-slate-700 dark:text-[#94A3B8]">
                    <span className="font-bold">{ui("Distributor Compliance Affirmation:")}</span> {ui("I certify that all candidate data provided adheres to election commission regulations and platform guidelines.")}
                  </div>
                </label>
              </div>
            )}
          </div>

          {stepError && (
            <div role="alert" className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{stepError}</span>
            </div>
          )}

          {/* Stepper Navigation Footer Buttons */}
          <div className="mt-8 pt-4 border-t border-slate-100 dark:border-[#29364A] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentStep === 1}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                currentStep === 1
                  ? "opacity-40 cursor-not-allowed border-slate-200 dark:border-[#29364A]"
                  : "border-slate-200 dark:border-[#29364A] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{ui("Previous Step")}</span>
            </button>

            <div className="text-xs text-slate-600 dark:text-[#94A3B8] font-medium">
              {ui("Step")} {currentStep} {ui("of")} {totalSteps}
            </div>

            {submitError && <p role="alert" className="text-xs text-red-600">{submitError}</p>}
            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-[#1D61E0] hover:bg-blue-600 text-white shadow-premium-xs transition cursor-pointer"
              >
                <span>{ui("Continue to Next Step")}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting || !formData.agreedToTerms}
                onClick={handleSubmit}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold transition shadow-premium-sm ${
                  formData.agreedToTerms && !isSubmitting
                    ? "bg-[#1D61E0] hover:bg-blue-600 text-white"
                    : "bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed"
                }`}
              >
                {isSubmitting ? (
                  <span>{ui("Generating Onboarding Request...")}</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{ui("Generate Candidate Request")}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </DistributorLayout>
  );
}
