"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import {
  ADDRESS_PROOF_TYPES,
  AGE_PROOF_TYPES,
  DISABILITY_CATEGORIES,
  FORM6_GENDERS,
  FORM6_MONTHS,
  FORM6_YEARS,
  RELATIVE_TYPES,
  calculateAgeYears,
  formatAadhaar12,
  isImageFileNameOrUrl,
  isValidEmailOptional,
  isValidMobile10,
  isValidOptionalAadhaar12,
  normalizeMobile10,
  quickTransliterateToDevanagari,
  resolveForm6UploadUrl,
} from "@/components/shared/form6-helpers";
import { apiFetch, getApiBaseUrl } from "@/lib/api-client";

export interface KaryakartaForm6State {
  firstNameEn: string;
  middleNameEn: string;
  lastNameEn: string;
  firstNameLocal: string;
  middleNameLocal: string;
  lastNameLocal: string;
  relativeType: string;
  relativeName: string;
  dob: string;
  birthVillage: string;
  birthDistrict: string;
  birthState: string;
  gender: string;
  mobile: string;
  email: string;
  contactBelongsTo: string;
  houseNo: string;
  streetLocality: string;
  townVillage: string;
  pincode: string;
  addressDistrict: string;
  addressState: string;
  residingSinceMonth: string;
  residingSinceYear: string;
  hasAadhaar: boolean;
  aadhaarNumber: string;
  hasDisability: boolean;
  disabilityCategory: string;
  disabilityPercentage: number;
  familyMemberName: string;
  familyMemberEpic: string;
  photoFileName: string;
  photoUrl: string;
  photoPreviewUrl: string;
  ageProofType: string;
  ageProofFileName: string;
  ageProofUrl: string;
  ageProofPreviewUrl: string;
  addressProofType: string;
  addressProofFileName: string;
  addressProofUrl: string;
  addressProofPreviewUrl: string;
}

function createInitialFormState(): KaryakartaForm6State {
  return {
    firstNameEn: "",
    middleNameEn: "",
    lastNameEn: "",
    firstNameLocal: "",
    middleNameLocal: "",
    lastNameLocal: "",
    relativeType: "Father",
    relativeName: "",
    dob: "",
    birthVillage: "",
    birthDistrict: "",
    birthState: "Maharashtra",
    gender: "Male",
    mobile: "",
    email: "",
    contactBelongsTo: "Self",
    houseNo: "",
    streetLocality: "",
    townVillage: "",
    pincode: "",
    addressDistrict: "",
    addressState: "Maharashtra",
    residingSinceMonth: "Aug",
    residingSinceYear: String(new Date().getFullYear() - 2),
    hasAadhaar: true,
    aadhaarNumber: "",
    hasDisability: false,
    disabilityCategory: DISABILITY_CATEGORIES[0],
    disabilityPercentage: 40,
    familyMemberName: "",
    familyMemberEpic: "",
    photoFileName: "",
    photoUrl: "",
    photoPreviewUrl: "",
    ageProofType: AGE_PROOF_TYPES[1],
    ageProofFileName: "",
    ageProofUrl: "",
    ageProofPreviewUrl: "",
    addressProofType: ADDRESS_PROOF_TYPES[0],
    addressProofFileName: "",
    addressProofUrl: "",
    addressProofPreviewUrl: "",
  };
}

interface KaryakartaForm6WizardProps {
  onSubmitted?: (applicationNo: string) => void;
  onShareFormLink?: () => void;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `nvr-${crypto.randomUUID()}`;
  }
  return `nvr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function KaryakartaForm6Wizard({
  onSubmitted,
  onShareFormLink,
}: KaryakartaForm6WizardProps) {
  const ui = useUiText("karyakarta");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<KaryakartaForm6State>(() =>
    createInitialFormState()
  );
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedAppNo, setSubmittedAppNo] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    makeIdempotencyKey()
  );
  const [lightboxImage, setLightboxImage] = useState<{
    title: string;
    src: string;
  } | null>(null);

  const updateField = <K extends keyof KaryakartaForm6State>(
    key: K,
    val: KaryakartaForm6State[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrorMsg(null);
  };

  const handleAutoTransliterate = () => {
    setForm((prev) => ({
      ...prev,
      firstNameLocal: quickTransliterateToDevanagari(prev.firstNameEn),
      middleNameLocal: quickTransliterateToDevanagari(prev.middleNameEn),
      lastNameLocal: quickTransliterateToDevanagari(prev.lastNameEn),
    }));
  };

  const handleEnglishNameChange = (
    enKey: "firstNameEn" | "middleNameEn" | "lastNameEn",
    localKey: "firstNameLocal" | "middleNameLocal" | "lastNameLocal",
    value: string
  ) => {
    setForm((prev) => {
      const prevAuto = quickTransliterateToDevanagari(prev[enKey]);
      const shouldSyncLocal = !prev[localKey] || prev[localKey] === prevAuto;
      return {
        ...prev,
        [enKey]: value,
        [localKey]: shouldSyncLocal
          ? quickTransliterateToDevanagari(value)
          : prev[localKey],
      };
    });
    setErrorMsg(null);
  };

  const handleClearForm = () => {
    setForm(createInitialFormState());
    setOptionalOpen(false);
    setErrorMsg(null);
    setStep(1);
    setSubmittedAppNo(null);
    setCopiedRef(false);
    setIdempotencyKey(makeIdempotencyKey());
  };

  const handleFileSelect = async (
    file: File | undefined,
    slot: "photo" | "ageProof" | "addressProof"
  ) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("File exceeds maximum 5 MB size limit.");
      return;
    }

    const isPhoto = slot === "photo";
    if (isPhoto && !["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMsg("Passport-size photograph must be a JPG, PNG or WebP image.");
      return;
    }
    if (
      !isPhoto &&
      !["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"].includes(
        file.type
      )
    ) {
      setErrorMsg("Proof documents must be JPG, PNG, WebP, or PDF files.");
      return;
    }

    const localPreview = file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : "";

    setUploadingSlot(slot);
    setErrorMsg(null);

    try {
      const apiBase = getApiBaseUrl();
      const formData = new FormData();
      formData.append("file", file);

      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("rajtantra_access_token")
          : null;

      const endpoint = isPhoto
        ? `${apiBase}/new-voter-registrations/upload?docType=photo`
        : `${apiBase}/new-voter-registrations/upload`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });

      const json = await res.json().catch(() => ({}));
      const uploadedUrl = json?.data?.url || json?.url;
      if (!res.ok || !uploadedUrl) {
        throw new Error(json?.message || "Failed to upload file.");
      }

      if (slot === "photo") {
        setForm((prev) => ({
          ...prev,
          photoFileName: file.name,
          photoUrl: uploadedUrl,
          photoPreviewUrl: localPreview || resolveForm6UploadUrl(uploadedUrl),
        }));
      } else if (slot === "ageProof") {
        setForm((prev) => ({
          ...prev,
          ageProofFileName: file.name,
          ageProofUrl: uploadedUrl,
          ageProofPreviewUrl: localPreview || resolveForm6UploadUrl(uploadedUrl),
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          addressProofFileName: file.name,
          addressProofUrl: uploadedUrl,
          addressProofPreviewUrl:
            localPreview || resolveForm6UploadUrl(uploadedUrl),
        }));
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "File upload failed. Please ensure the API server is running."
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  const validateStep = (targetStep: 1 | 2 | 3): boolean => {
    if (targetStep === 1) {
      if (!form.firstNameEn.trim() || !form.lastNameEn.trim()) {
        setErrorMsg("Applicant First Name and Surname (English) are required.");
        return false;
      }
      if (!form.relativeName.trim()) {
        setErrorMsg("Relative's full name is required.");
        return false;
      }
      if (!form.dob) {
        setErrorMsg("Date of Birth is required.");
        return false;
      }
      if (calculateAgeYears(form.dob) < 18) {
        setErrorMsg(
          "Applicant must be at least 18 years old as per Form 6 rules."
        );
        return false;
      }
      if (!isValidMobile10(form.mobile)) {
        setErrorMsg("Please enter a valid 10-digit mobile number.");
        return false;
      }
      if (!isValidEmailOptional(form.email)) {
        setErrorMsg("Please enter a valid email address.");
        return false;
      }
    }

    if (targetStep === 2) {
      if (!form.houseNo.trim() || !form.townVillage.trim()) {
        setErrorMsg("House/Flat No. and Town/Village are required.");
        return false;
      }
      if (!/^\d{6}$/.test(form.pincode.trim())) {
        setErrorMsg("Please enter a valid 6-digit PIN Code.");
        return false;
      }
      if (!isValidOptionalAadhaar12(form.aadhaarNumber, form.hasAadhaar)) {
        setErrorMsg(
          "Please enter a valid 12-digit Aadhaar number or check 'Applicant does not have Aadhaar'."
        );
        return false;
      }
      if (
        form.hasDisability &&
        (Number.isNaN(form.disabilityPercentage) ||
          form.disabilityPercentage < 0 ||
          form.disabilityPercentage > 100)
      ) {
        setErrorMsg("Disability percentage must be between 0 and 100.");
        return false;
      }
    }

    if (targetStep === 3) {
      if (!form.photoUrl || !form.photoFileName) {
        setErrorMsg("Passport-size photograph is mandatory before submitting.");
        return false;
      }
      if (!form.ageProofUrl || !form.ageProofFileName) {
        setErrorMsg("Proof of Age document is mandatory before submitting.");
        return false;
      }
      if (!form.addressProofUrl || !form.addressProofFileName) {
        setErrorMsg("Proof of Address document is mandatory before submitting.");
        return false;
      }
    }

    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    if (step < 3) {
      setStep((s) => (s + 1) as 1 | 2 | 3);
    }
  };

  const handleSubmit = async () => {
    if (!validateStep(1)) {
      setStep(1);
      return;
    }
    if (!validateStep(2)) {
      setStep(2);
      return;
    }
    if (!validateStep(3)) {
      setStep(3);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const aadhaarDigits = form.hasAadhaar
        ? form.aadhaarNumber.replace(/\D/g, "")
        : "";
      const payload = {
        status: "SUBMITTED",
        firstNameEn: form.firstNameEn.trim(),
        middleNameEn: form.middleNameEn.trim() || undefined,
        lastNameEn: form.lastNameEn.trim(),
        firstNameLocal: form.firstNameLocal.trim() || undefined,
        middleNameLocal: form.middleNameLocal.trim() || undefined,
        lastNameLocal: form.lastNameLocal.trim() || undefined,
        relativeType: form.relativeType,
        relativeName: form.relativeName.trim(),
        dob: form.dob,
        birthVillage: form.birthVillage.trim() || undefined,
        birthDistrict: form.birthDistrict.trim() || undefined,
        birthState: form.birthState.trim() || undefined,
        gender: form.gender,
        mobile: normalizeMobile10(form.mobile),
        email: form.email.trim() || undefined,
        contactBelongsTo: form.contactBelongsTo,
        houseNo: form.houseNo.trim(),
        streetLocality: form.streetLocality.trim() || undefined,
        townVillage: form.townVillage.trim(),
        pincode: form.pincode.trim(),
        addressDistrict: form.addressDistrict.trim() || undefined,
        addressState: form.addressState.trim() || undefined,
        residingSinceMonth: form.residingSinceMonth,
        residingSinceYear: form.residingSinceYear,
        hasAadhaar: form.hasAadhaar,
        aadhaarMasked: aadhaarDigits || undefined,
        hasDisability: form.hasDisability,
        disabilityCategory: form.hasDisability
          ? form.disabilityCategory
          : undefined,
        disabilityPercentage: form.hasDisability
          ? form.disabilityPercentage
          : undefined,
        familyMemberName: form.familyMemberName.trim() || undefined,
        familyMemberEpic: form.familyMemberEpic.trim().toUpperCase() || undefined,
        photoFileName: form.photoFileName,
        photoUrl: form.photoUrl,
        ageProofType: form.ageProofType,
        ageProofFileName: form.ageProofFileName,
        ageProofUrl: form.ageProofUrl,
        addressProofType: form.addressProofType,
        addressProofFileName: form.addressProofFileName,
        addressProofUrl: form.addressProofUrl,
      };

      const res = await apiFetch<{ applicationNo?: string }>(
        "/new-voter-registrations",
        {
          method: "POST",
          body: JSON.stringify(payload),
          idempotencyKey,
        }
      );

      const appNo = res?.data?.applicationNo;
      if (!appNo) {
        throw new Error("Registration saved without a Reference ID. Please verify connection.");
      }
      setSubmittedAppNo(appNo);
      onSubmitted?.(appNo);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to submit Form 6 registration. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const ageYears = calculateAgeYears(form.dob);

  const handleCopyRefId = async () => {
    if (!submittedAppNo) return;
    try {
      await navigator.clipboard.writeText(submittedAppNo);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (submittedAppNo) {
    return (
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 sm:p-10 shadow-premium-xs">
        <div className="max-w-md mx-auto text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              {ui("New Voter Registration Submitted Successfully")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ui("Form 6 application has been securely recorded for Candidate War Room review.")}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <div className="text-left">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                {ui("Reference ID")}
              </span>
              <span className="font-mono text-sm font-black text-[#2087FE]">
                {submittedAppNo}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyRefId()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRef ? ui("Copied") : ui("Copy")}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleClearForm}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{ui("Register Another Voter")}</span>
            </button>

            <button
              type="button"
              onClick={() => onShareFormLink?.()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#2087FE]" />
              <span>{ui("Share Form Link")}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-premium-xs overflow-hidden">
      {/* Card Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            {ui("Add New Voter — Form 6 Registration")}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {ui("Enter citizen details for new voter ID registration (Form 6)")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleClearForm}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ui("Clear Form")}</span>
        </button>
      </div>

      {/* 3-Step Progress Bar */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between text-xs font-bold mb-2.5">
          <span className="text-[#2087FE]">
            {ui("Step")} {step} {ui("of 3:")}{" "}
            {step === 1
              ? ui("Personal & Contact Details")
              : step === 2
              ? ui("Residential Address & Additional Info")
              : ui("Document Uploads (Mandatory)")}
          </span>
          <span className="text-[11px] text-slate-400">
            {Math.round((step / 3) * 100)}{ui("% complete")}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { num: 1, label: "Step 1: Personal Details" },
            { num: 2, label: "Step 2: Address & Aadhaar" },
            { num: 3, label: "Step 3: Document Uploads" },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num < step || validateStep(step)) {
                  setStep(item.num as 1 | 2 | 3);
                }
              }}
              className="text-left space-y-1.5 cursor-pointer"
            >
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  step >= item.num
                    ? "bg-[#2087FE]"
                    : "bg-slate-200 dark:bg-slate-700"
                }`}
              />
              <span
                className={`text-[11px] font-bold block truncate ${
                  step === item.num
                    ? "text-[#2087FE]"
                    : step > item.num
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400"
                }`}
              >
                {ui(item.label)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Form Content */}
      <div className="p-6 space-y-5 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            {/* Full Name (English) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  {ui("Full Name (English) *")}
                </label>
                <button
                  type="button"
                  onClick={handleAutoTransliterate}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{ui("Auto-Transliterate")}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder={ui("First Name *")}
                  value={form.firstNameEn}
                  onChange={(e) =>
                    handleEnglishNameChange(
                      "firstNameEn",
                      "firstNameLocal",
                      e.target.value
                    )
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder={ui("Middle Name")}
                  value={form.middleNameEn}
                  onChange={(e) =>
                    handleEnglishNameChange(
                      "middleNameEn",
                      "middleNameLocal",
                      e.target.value
                    )
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder={ui("Surname *")}
                  value={form.lastNameEn}
                  onChange={(e) =>
                    handleEnglishNameChange(
                      "lastNameEn",
                      "lastNameLocal",
                      e.target.value
                    )
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>

            {/* Full Name (State Official Language) */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Full Name (State Official Language — मराठी / हिन्दी)")}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="पहिले नाव"
                  value={form.firstNameLocal}
                  onChange={(e) => updateField("firstNameLocal", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder="मधले नाव"
                  value={form.middleNameLocal}
                  onChange={(e) =>
                    updateField("middleNameLocal", e.target.value)
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder="आडनाव"
                  value={form.lastNameLocal}
                  onChange={(e) => updateField("lastNameLocal", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>

            {/* Relative's Details */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Relative's Details *")}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={form.relativeType}
                  onChange={(e) => updateField("relativeType", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  {RELATIVE_TYPES.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder={ui("Relative's Full Name *")}
                  value={form.relativeName}
                  onChange={(e) => updateField("relativeName", e.target.value)}
                  className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>
            </div>

            {/* Date & Place of Birth */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    {ui("Date of Birth *")}
                  </label>
                  {form.dob && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        ageYears >= 18
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {ageYears} {ui("yrs")}
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  value={form.dob}
                  onChange={(e) => updateField("dob", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Birth Village / Town")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g., Pune")}
                  value={form.birthVillage}
                  onChange={(e) => updateField("birthVillage", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Birth District")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g., Pune")}
                  value={form.birthDistrict}
                  onChange={(e) => updateField("birthDistrict", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Birth State")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g., Maharashtra")}
                  value={form.birthState}
                  onChange={(e) => updateField("birthState", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Gender */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Gender *")}
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {FORM6_GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => updateField("gender", g)}
                    className={`py-2.5 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      form.gender === g
                        ? "border-[#2087FE] bg-blue-50 dark:bg-blue-950/50 text-[#2087FE] dark:text-blue-300"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Mobile Number (10 digits) *")}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="9876543210"
                  value={form.mobile}
                  onChange={(e) => updateField("mobile", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Email ID")}
                </label>
                <input
                  type="email"
                  placeholder={ui("applicant@email.com")}
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Contact Belongs To")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {["Self", "Relative"].map((who) => (
                    <button
                      key={who}
                      type="button"
                      onClick={() => updateField("contactBelongsTo", who)}
                      className={`py-2.5 rounded-xl border font-bold cursor-pointer ${
                        form.contactBelongsTo === who
                          ? "border-[#2087FE] bg-blue-50 dark:bg-blue-950/50 text-[#2087FE] dark:text-blue-300"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {ui(who)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {/* Present Residential Address */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Present Residential Address *")}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder={ui("House / Flat No. *")}
                  value={form.houseNo}
                  onChange={(e) => updateField("houseNo", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("Street / Locality")}
                  value={form.streetLocality}
                  onChange={(e) => updateField("streetLocality", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("Town / Village *")}
                  value={form.townVillage}
                  onChange={(e) => updateField("townVillage", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder={ui("PIN Code (6 digits) *")}
                  value={form.pincode}
                  onChange={(e) =>
                    updateField("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder={ui("District")}
                  value={form.addressDistrict}
                  onChange={(e) =>
                    updateField("addressDistrict", e.target.value)
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("State")}
                  value={form.addressState}
                  onChange={(e) => updateField("addressState", e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Residing Since & Aadhaar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Residing Since (Month & Year)")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={form.residingSinceMonth}
                    onChange={(e) =>
                      updateField("residingSinceMonth", e.target.value)
                    }
                    className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    {FORM6_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.residingSinceYear}
                    onChange={(e) =>
                      updateField("residingSinceYear", e.target.value)
                    }
                    className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    {FORM6_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Aadhaar Number (Optional — Masked on Save)")}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  disabled={!form.hasAadhaar}
                  maxLength={14}
                  placeholder="4321-5678-9012"
                  value={form.hasAadhaar ? form.aadhaarNumber : ""}
                  onChange={(e) =>
                    updateField("aadhaarNumber", formatAadhaar12(e.target.value))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono disabled:opacity-50"
                />
                <label className="inline-flex items-center gap-2 mt-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!form.hasAadhaar}
                    onChange={(e) => {
                      const doesNotHave = e.target.checked;
                      setForm((prev) => ({
                        ...prev,
                        hasAadhaar: !doesNotHave,
                        aadhaarNumber: doesNotHave ? "" : prev.aadhaarNumber,
                      }));
                      setErrorMsg(null);
                    }}
                    className="rounded accent-[#2087FE]"
                  />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {ui("Does not have Aadhaar")}
                  </span>
                </label>
              </div>
            </div>

            {/* Optional Details (Collapsed by Default) */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setOptionalOpen((p) => !p)}
                className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <span>{ui("Optional Details (Disability & Family EPIC)")}</span>
                {optionalOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {optionalOpen && (
                <div className="p-4 space-y-4 bg-white dark:bg-slate-900">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        {ui("Disability Details")}
                      </span>
                      <div className="flex gap-2">
                        {[
                          { label: "No", val: false },
                          { label: "Yes", val: true },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => updateField("hasDisability", opt.val)}
                            className={`px-3 py-1 rounded-lg border font-bold cursor-pointer ${
                              form.hasDisability === opt.val
                                ? "border-[#2087FE] bg-blue-50 text-[#2087FE]"
                                : "border-slate-200 text-slate-500"
                            }`}
                          >
                            {ui(opt.label)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {form.hasDisability && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <select
                          value={form.disabilityCategory}
                          onChange={(e) =>
                            updateField("disabilityCategory", e.target.value)
                          }
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          {DISABILITY_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder={ui("Percentage (%)")}
                          value={form.disabilityPercentage}
                          onChange={(e) =>
                            updateField(
                              "disabilityPercentage",
                              Number(e.target.value)
                            )
                          }
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <span className="font-bold text-slate-700 dark:text-slate-300 block">
                      {ui("Enrolled Family Member Details")}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder={ui("Family Member's Name")}
                        value={form.familyMemberName}
                        onChange={(e) =>
                          updateField("familyMemberName", e.target.value)
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <input
                        type="text"
                        placeholder={ui("Family Member EPIC Number")}
                        value={form.familyMemberEpic}
                        onChange={(e) =>
                          updateField(
                            "familyMemberEpic",
                            e.target.value.toUpperCase()
                          )
                        }
                        className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            {/* 1. Passport-Size Photograph */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {ui("1. Passport-Size Photograph *")}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {ui("4.5 cm × 3.5 cm color photo (JPG/PNG/WebP, max 5 MB)")}
                  </span>
                </div>
                {form.photoFileName && (
                  <button
                    type="button"
                    onClick={() => {
                      updateField("photoFileName", "");
                      updateField("photoUrl", "");
                      updateField("photoPreviewUrl", "");
                    }}
                    className="text-rose-600 hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {ui("Remove")}
                  </button>
                )}
              </div>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelect(e.dataTransfer.files?.[0], "photo");
                }}
                className="flex items-center justify-center gap-3 p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#2087FE] cursor-pointer transition"
              >
                {uploadingSlot === "photo" ? (
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[#2087FE]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{ui("Uploading photo...")}</span>
                  </div>
                ) : form.photoUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.photoPreviewUrl || resolveForm6UploadUrl(form.photoUrl)}
                      alt="Passport preview"
                      onClick={(e) => {
                        e.preventDefault();
                        setLightboxImage({
                          title: "Passport-Size Photograph",
                          src: form.photoPreviewUrl || resolveForm6UploadUrl(form.photoUrl),
                        });
                      }}
                      className="w-14 h-16 object-cover rounded-lg border border-slate-200 hover:opacity-90"
                    />
                    <div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{form.photoFileName}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {ui("Click or drag to replace photo")}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center space-y-1">
                    <Upload className="w-5 h-5 text-[#2087FE] mx-auto" />
                    <div className="font-bold text-slate-700 dark:text-slate-200">
                      {ui("Drag & drop passport photo or click to browse")}
                    </div>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={(e) =>
                    void handleFileSelect(e.target.files?.[0], "photo")
                  }
                  className="hidden"
                />
              </label>
            </div>

            {/* 2. Proof of Age / DOB */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {ui("2. Proof of Age / Date of Birth *")}
                </span>
                <select
                  value={form.ageProofType}
                  onChange={(e) => updateField("ageProofType", e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  {AGE_PROOF_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelect(e.dataTransfer.files?.[0], "ageProof");
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#2087FE] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {form.ageProofUrl &&
                  isImageFileNameOrUrl(form.ageProofFileName, form.ageProofUrl) ? (
                    <img
                      src={
                        form.ageProofPreviewUrl ||
                        resolveForm6UploadUrl(form.ageProofUrl)
                      }
                      alt="Age proof preview"
                      onClick={(e) => {
                        e.preventDefault();
                        setLightboxImage({
                          title: `Proof of Age (${form.ageProofType})`,
                          src:
                            form.ageProofPreviewUrl ||
                            resolveForm6UploadUrl(form.ageProofUrl),
                        });
                      }}
                      className="w-12 h-12 object-cover rounded-lg border border-slate-200 shrink-0 hover:opacity-90"
                    />
                  ) : (
                    <FileText className="w-5 h-5 text-[#2087FE] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-slate-700 dark:text-slate-200 truncate">
                      {uploadingSlot === "ageProof"
                        ? ui("Uploading Age Proof...")
                        : form.ageProofFileName ||
                          ui("Drag & drop or browse Age Proof (JPG, PNG, WebP, PDF • max 5 MB)")}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {ui("Selected Type:")} {form.ageProofType}
                    </div>
                  </div>
                </div>
                {form.ageProofFileName ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      updateField("ageProofFileName", "");
                      updateField("ageProofUrl", "");
                      updateField("ageProofPreviewUrl", "");
                    }}
                    className="text-rose-600 font-bold text-[11px] hover:underline shrink-0 ml-2"
                  >
                    {ui("Remove")}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-[#2087FE] font-bold text-[11px] shrink-0 ml-2">
                    {ui("Choose File")}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,.pdf"
                  onChange={(e) =>
                    void handleFileSelect(e.target.files?.[0], "ageProof")
                  }
                  className="hidden"
                />
              </label>
            </div>

            {/* 3. Proof of Address */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {ui("3. Proof of Address / Ordinary Residence *")}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {ui("May be in applicant, parent, spouse, or adult child's name at the same address.")}
                  </span>
                </div>
                <select
                  value={form.addressProofType}
                  onChange={(e) =>
                    updateField("addressProofType", e.target.value)
                  }
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold max-w-xs"
                >
                  {ADDRESS_PROOF_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelect(
                    e.dataTransfer.files?.[0],
                    "addressProof"
                  );
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#2087FE] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {form.addressProofUrl &&
                  isImageFileNameOrUrl(
                    form.addressProofFileName,
                    form.addressProofUrl
                  ) ? (
                    <img
                      src={
                        form.addressProofPreviewUrl ||
                        resolveForm6UploadUrl(form.addressProofUrl)
                      }
                      alt="Address proof preview"
                      onClick={(e) => {
                        e.preventDefault();
                        setLightboxImage({
                          title: `Proof of Address (${form.addressProofType})`,
                          src:
                            form.addressProofPreviewUrl ||
                            resolveForm6UploadUrl(form.addressProofUrl),
                        });
                      }}
                      className="w-12 h-12 object-cover rounded-lg border border-slate-200 shrink-0 hover:opacity-90"
                    />
                  ) : (
                    <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-slate-700 dark:text-slate-200 truncate">
                      {uploadingSlot === "addressProof"
                        ? ui("Uploading Address Proof...")
                        : form.addressProofFileName ||
                          ui("Drag & drop or browse Address Proof (JPG, PNG, WebP, PDF • max 5 MB)")}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {ui("Selected Type:")} {form.addressProofType}
                    </div>
                  </div>
                </div>
                {form.addressProofFileName ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      updateField("addressProofFileName", "");
                      updateField("addressProofUrl", "");
                      updateField("addressProofPreviewUrl", "");
                    }}
                    className="text-rose-600 font-bold text-[11px] hover:underline shrink-0 ml-2"
                  >
                    {ui("Remove")}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px] shrink-0 ml-2">
                    {ui("Choose File")}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp,.pdf"
                  onChange={(e) =>
                    void handleFileSelect(e.target.files?.[0], "addressProof")
                  }
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Web Footer: Back & Next / Submit aligned at bottom right */}
      <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2.5 text-xs">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
          >
            {ui("Back")}
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            className="px-5 py-2.5 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold shadow-xs cursor-pointer"
          >
            {ui("Next")}
          </button>
        ) : (
          <button
            type="button"
            disabled={isSubmitting || Boolean(uploadingSlot)}
            onClick={() => void handleSubmit()}
            className="px-5 py-2.5 rounded-xl bg-[#2087FE] hover:bg-blue-600 disabled:opacity-60 text-white font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
            <span>
              {isSubmitting ? ui("Submitting...") : ui("Submit Form 6 Registration")}
            </span>
          </button>
        )}
      </div>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
