"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useState } from "react";
import {
  X,
  Upload,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  FileText,
  Trash2,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  type Form6RegistrationRecord,
  calculateAgeYears,
  resolveUploadUrl,
} from "./types";

export interface Form6WizardPayload {
  id?: string;
  status: "DRAFT" | "SUBMITTED";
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
  aadhaarMasked: string;
  hasDisability: boolean;
  disabilityCategory: string;
  disabilityPercentage: number;
  familyMemberName: string;
  familyMemberEpic: string;
  photoFileName: string;
  photoUrl: string;
  ageProofType: string;
  ageProofFileName: string;
  ageProofUrl: string;
  addressProofType: string;
  addressProofFileName: string;
  addressProofUrl: string;
}

interface Form6WizardModalProps {
  isOpen: boolean;
  embedded?: boolean;
  allowDraft?: boolean;
  uploadEndpoint?: string;
  initialDraft?: Form6RegistrationRecord | null;
  onClose?: () => void;
  onSubmit: (payload: Form6WizardPayload) => Promise<void> | void;
}

const AGE_PROOF_TYPES = [
  "Birth Certificate",
  "Aadhaar Card",
  "PAN Card",
  "Driving License",
  "Class 10/12 Certificate",
  "Indian Passport",
];

const ADDRESS_PROOF_TYPES = [
  "Water/Electricity/Gas Bill (at least 1 year old)",
  "Aadhaar Card",
  "Bank/Post Office Passbook",
  "Indian Passport",
  "Revenue Land Record (Kisan Bahi)",
  "Registered Rent/Lease Deed",
  "Registered Sale Deed",
];

const DISABILITY_CATEGORIES = [
  "Locomotor Disability",
  "Visual Impairment",
  "Hearing Impairment",
  "Speech & Language Disability",
  "Intellectual / Developmental",
  "Multiple Disabilities",
];

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const YEARS = Array.from({ length: 45 }, (_, i) => String(new Date().getFullYear() - i));

// Lightweight phonetic helper for Indian names to Devanagari
const COMMON_NAME_MAP: Record<string, string> = {
  rahul: "राहुल",
  kumar: "कुमार",
  sharma: "शर्मा",
  priya: "प्रिया",
  manoj: "मनोज",
  patel: "पटेल",
  patil: "पाटील",
  suresh: "सुरेश",
  ramesh: "रमेश",
  anjali: "अंजली",
  gupta: "गुप्ता",
  aarav: "आरव",
  singh: "सिंग",
  mohammed: "मोहम्मद",
  farooq: "फारूक",
  shinde: "शिंदे",
  joshi: "जोशी",
  kulkarni: "कुलकर्णी",
  deshmukh: "देशमुख",
  anand: "आनंद",
  vikram: "विक्रम",
};

function quickTransliterate(word: string): string {
  const clean = word.trim();
  if (!clean) return "";
  const exact = COMMON_NAME_MAP[clean.toLowerCase()];
  if (exact) return exact;

  const cons: Record<string, string> = {
    kh: "ख",
    gh: "घ",
    ch: "च",
    jh: "झ",
    th: "थ",
    dh: "ध",
    ph: "फ",
    bh: "भ",
    sh: "श",
    k: "क",
    g: "ग",
    c: "क",
    j: "ज",
    t: "त",
    d: "द",
    n: "न",
    p: "प",
    f: "फ",
    b: "ब",
    m: "म",
    y: "य",
    r: "र",
    l: "ल",
    v: "व",
    w: "व",
    s: "स",
    h: "ह",
  };
  const vowels: Record<string, string> = {
    aa: "ा",
    ee: "ी",
    oo: "ू",
    ai: "ै",
    au: "ौ",
    a: "",
    i: "ि",
    u: "ु",
    e: "े",
    o: "ो",
  };

  let out = "";
  let i = 0;
  const s = clean.toLowerCase();
  while (i < s.length) {
    const twoC = s.slice(i, i + 2);
    const oneC = s[i] || "";
    if (cons[twoC]) {
      out += cons[twoC];
      i += 2;
      const twoV = s.slice(i, i + 2);
      const oneV = s[i] || "";
      if (vowels[twoV] !== undefined) {
        out += vowels[twoV];
        i += 2;
      } else if (vowels[oneV] !== undefined) {
        out += vowels[oneV];
        i += 1;
      }
    } else if (cons[oneC]) {
      out += cons[oneC];
      i += 1;
      const twoV = s.slice(i, i + 2);
      const oneV = s[i] || "";
      if (vowels[twoV] !== undefined) {
        out += vowels[twoV];
        i += 2;
      } else if (vowels[oneV] !== undefined) {
        out += vowels[oneV];
        i += 1;
      }
    } else {
      const standalone: Record<string, string> = {
        a: "अ",
        i: "इ",
        u: "उ",
        e: "ए",
        o: "ओ",
      };
      out += standalone[oneC] || oneC;
      i += 1;
    }
  }
  return out;
}

function emptyPayload(draft?: Form6RegistrationRecord | null): Form6WizardPayload {
  return {
    id: draft?.id,
    status: "SUBMITTED",
    firstNameEn: draft?.firstNameEn || "",
    middleNameEn: draft?.middleNameEn || "",
    lastNameEn: draft?.lastNameEn || "",
    firstNameLocal: draft?.firstNameLocal || "",
    middleNameLocal: draft?.middleNameLocal || "",
    lastNameLocal: draft?.lastNameLocal || "",
    relativeType: draft?.relativeType || "Father",
    relativeName: draft?.relativeName || "",
    dob: draft?.dob || "",
    birthVillage: draft?.birthVillage || "",
    birthDistrict: draft?.birthDistrict || "",
    birthState: draft?.birthState || "Maharashtra",
    gender: draft?.gender || "Male",
    mobile: draft?.mobile || "",
    email: draft?.email || "",
    contactBelongsTo: draft?.contactBelongsTo || "Self",
    houseNo: draft?.houseNo || "",
    streetLocality: draft?.streetLocality || "",
    townVillage: draft?.townVillage || "",
    pincode: draft?.pincode || "",
    addressDistrict: draft?.addressDistrict || "",
    addressState: draft?.addressState || "Maharashtra",
    residingSinceMonth: draft?.residingSinceMonth || "Aug",
    residingSinceYear: draft?.residingSinceYear || "2022",
    hasAadhaar: draft?.hasAadhaar ?? true,
    aadhaarMasked: draft?.aadhaarMasked || "",
    hasDisability: draft?.hasDisability ?? false,
    disabilityCategory: draft?.disabilityCategory || DISABILITY_CATEGORIES[0]!,
    disabilityPercentage: draft?.disabilityPercentage ?? 40,
    familyMemberName: draft?.familyMemberName || "",
    familyMemberEpic: draft?.familyMemberEpic || "",
    photoFileName: draft?.photoFileName || "",
    photoUrl: draft?.photoUrl || "",
    ageProofType: draft?.ageProofType || AGE_PROOF_TYPES[1]!,
    ageProofFileName: draft?.ageProofFileName || "",
    ageProofUrl: draft?.ageProofUrl || "",
    addressProofType: draft?.addressProofType || ADDRESS_PROOF_TYPES[0]!,
    addressProofFileName: draft?.addressProofFileName || "",
    addressProofUrl: draft?.addressProofUrl || "",
  };
}

export function Form6WizardModal({
  isOpen,
  embedded = false,
  allowDraft = true,
  uploadEndpoint = "/new-voter-registrations/upload",
  initialDraft = null,
  onClose,
  onSubmit,
}: Form6WizardModalProps) {
  const ui = useUiText("voters");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<Form6WizardPayload>(() =>
    emptyPayload(initialDraft)
  );
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setForm(emptyPayload(initialDraft));
      setErrorMsg(null);
      setOptionalOpen(
        Boolean(initialDraft?.hasDisability || initialDraft?.familyMemberEpic)
      );
    }
  }, [isOpen, initialDraft]);

  if (!isOpen) return null;

  const updateField = <K extends keyof Form6WizardPayload>(
    key: K,
    val: Form6WizardPayload[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setErrorMsg(null);
  };

  const handleAutoTransliterate = () => {
    setForm((prev) => ({
      ...prev,
      firstNameLocal: quickTransliterate(prev.firstNameEn),
      middleNameLocal: quickTransliterate(prev.middleNameEn),
      lastNameLocal: quickTransliterate(prev.lastNameEn),
    }));
  };

  const handleFileSelect = async (
    file: File | undefined,
    nameKey: "photoFileName" | "ageProofFileName" | "addressProofFileName",
    urlKey: "photoUrl" | "ageProofUrl" | "addressProofUrl",
    imageOnly = false
  ) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("File exceeds maximum 5 MB size limit.");
      return;
    }
    if (imageOnly && !file.type.startsWith("image/")) {
      setErrorMsg("Passport-size photograph must be a JPG, PNG or WebP image.");
      return;
    }

    setUploadingSlot(urlKey);
    setErrorMsg(null);
    try {
      const apiBase =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
      const formData = new FormData();
      formData.append("file", file);

      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("rajtantra_access_token")
          : null;

      const res = await fetch(`${apiBase}${uploadEndpoint}`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });

      const json = await res.json();
      const uploadedUrl = json?.data?.url || json?.url;
      if (!res.ok || !uploadedUrl) {
        throw new Error(json?.message || "Failed to upload file.");
      }

      setForm((prev) => ({
        ...prev,
        [nameKey]: file.name,
        [urlKey]: uploadedUrl,
      }));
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
        setErrorMsg("Applicant must be at least 18 years old as per Form 6 rules.");
        return false;
      }
      const digits = form.mobile.replace(/\D/g, "");
      if (digits.length < 10) {
        setErrorMsg("Please enter a valid 10-digit mobile number.");
        return false;
      }
    }
    if (targetStep === 2) {
      if (!form.houseNo.trim() || !form.townVillage.trim()) {
        setErrorMsg("House/Flat No. and Town/Village are required.");
        return false;
      }
      if (form.pincode && !/^\d{6}$/.test(form.pincode.trim())) {
        setErrorMsg("PIN Code must be 6 digits.");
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

  const handleSubmitAction = async (status: "DRAFT" | "SUBMITTED") => {
    if (status === "SUBMITTED") {
      if (!validateStep(1)) {
        setStep(1);
        return;
      }
      if (!validateStep(2)) {
        setStep(2);
        return;
      }
    }
    setIsSubmitting(true);
    try {
      await onSubmit({ ...form, status });
    } finally {
      setIsSubmitting(false);
    }
  };

  const wizardBody = (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden ${
        embedded
          ? "rounded-3xl shadow-xl w-full max-w-4xl mx-auto"
          : "rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh]"
      }`}
    >
      {/* Modal Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
            {ui("Add New Voter — Form 6")}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {ui("Complete Indian Voter Registration Form 6")}
          </p>
        </div>
        {!embedded && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* 3-Step Progress Header */}
      <div className="px-6 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between text-xs font-bold mb-2">
          <span className="text-blue-600">
            {ui("Step")} {step} {ui("of 3:")}{" "}
            {step === 1
              ? ui("Personal & Contact Information")
              : step === 2
              ? ui("Residential Address & Additional Details")
              : ui("Document Uploads")}
          </span>
          <span className="text-[11px] text-slate-400">
            {Math.round((step / 3) * 100)}{ui("% complete")}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { num: 1, label: "Step 1: Personal" },
            { num: 2, label: "Step 2: Address" },
            { num: 3, label: "Step 3: Documents" },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step || validateStep(step)) {
                  setStep(s.num as 1 | 2 | 3);
                }
              }}
              className={`text-left space-y-1 cursor-pointer`}
            >
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  step >= s.num
                    ? "bg-blue-600"
                    : "bg-slate-200 dark:bg-slate-700"
                }`}
              />
              <span
                className={`text-[10px] font-bold block ${
                  step === s.num
                    ? "text-blue-600"
                    : "text-slate-400"
                }`}
              >
                {ui(s.label)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Form Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            {/* Full Name English */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  {ui("Full Name (English) *")}
                </label>
                <button
                  type="button"
                  onClick={handleAutoTransliterate}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-600 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{ui("Auto-Transliterate to Official Language")}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder={ui("First Name *")}
                  value={form.firstNameEn}
                  onChange={(e) => updateField("firstNameEn", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder={ui("Middle Name")}
                  value={form.middleNameEn}
                  onChange={(e) => updateField("middleNameEn", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder={ui("Surname *")}
                  value={form.lastNameEn}
                  onChange={(e) => updateField("lastNameEn", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>

            {/* Full Name State Official Language */}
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
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder="मधले नाव"
                  value={form.middleNameLocal}
                  onChange={(e) => updateField("middleNameLocal", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
                <input
                  type="text"
                  placeholder="आडनाव"
                  value={form.lastNameLocal}
                  onChange={(e) => updateField("lastNameLocal", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                />
              </div>
            </div>

            {/* Relative's Details */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Relative's Details *")}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={form.relativeType}
                  onChange={(e) => updateField("relativeType", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  <option value="Father">{ui("Father")}</option>
                  <option value="Mother">{ui("Mother")}</option>
                  <option value="Husband">{ui("Husband")}</option>
                  <option value="Legal Guardian">{ui("Legal Guardian")}</option>
                </select>
                <input
                  type="text"
                  placeholder={ui("Relative's Full Name *")}
                  value={form.relativeName}
                  onChange={(e) => updateField("relativeName", e.target.value)}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {ui("Husband's name preferred for married female applicants.")}
              </p>
            </div>

            {/* Date & Place of Birth */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Date of Birth (Age ≥ 18) *")}
                </label>
                <input
                  type="date"
                  value={form.dob}
                  onChange={(e) => updateField("dob", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Gender */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Gender *")}
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {["Male", "Female", "Third Gender"].map((g) => (
                  <label
                    key={g}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border font-bold cursor-pointer transition ${
                      form.gender === g
                        ? "border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="form6-gender"
                      checked={form.gender === g}
                      onChange={() => updateField("gender", g)}
                      className="accent-blue-600"
                    />
                    <span>{ui(g)}</span>
                  </label>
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
                  placeholder="+91 98765 43210"
                  value={form.mobile}
                  onChange={(e) => updateField("mobile", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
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
                      className={`py-2 rounded-xl border font-bold cursor-pointer ${
                        form.contactBelongsTo === who
                          ? "border-blue-600 bg-blue-50 text-blue-700"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600"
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
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("Street / Locality")}
                  value={form.streetLocality}
                  onChange={(e) => updateField("streetLocality", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("Town / Village *")}
                  value={form.townVillage}
                  onChange={(e) => updateField("townVillage", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("PIN Code (6 digits)")}
                  maxLength={6}
                  value={form.pincode}
                  onChange={(e) => updateField("pincode", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder={ui("District")}
                  value={form.addressDistrict}
                  onChange={(e) => updateField("addressDistrict", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder={ui("State")}
                  value={form.addressState}
                  onChange={(e) => updateField("addressState", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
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
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {ui(m)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.residingSinceYear}
                    onChange={(e) =>
                      updateField("residingSinceYear", e.target.value)
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Aadhaar Number (Optional)")}
                </label>
                <input
                  type="text"
                  disabled={!form.hasAadhaar}
                  maxLength={14}
                  placeholder={ui("XXXX-XXXX-9012")}
                  value={form.hasAadhaar ? form.aadhaarMasked : ""}
                  onChange={(e) => updateField("aadhaarMasked", e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono disabled:opacity-50"
                />
                <label className="inline-flex items-center gap-2 mt-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!form.hasAadhaar}
                    onChange={(e) => updateField("hasAadhaar", !e.target.checked)}
                    className="rounded accent-blue-600"
                  />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {ui("Applicant does not have an Aadhaar card")}
                  </span>
                </label>
              </div>
            </div>

            {/* Collapsible Optional Details Accordion */}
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
                                ? "border-blue-600 bg-blue-50 text-blue-700"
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
                              {ui(c)}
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
                      {ui("Family Member Already Enrolled")}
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
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    {ui("1. Passport-Size Photograph")}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {ui("4.5 cm × 3.5 cm, recent color photo, white background (JPG/PNG/WebP, max 5 MB)")}
                  </span>
                </div>
                {form.photoFileName && (
                  <button
                    type="button"
                    onClick={() => {
                      updateField("photoFileName", "");
                      updateField("photoUrl", "");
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
                  void handleFileSelect(
                    e.dataTransfer.files?.[0],
                    "photoFileName",
                    "photoUrl",
                    true
                  );
                }}
                className="flex items-center justify-center gap-3 p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-blue-400 cursor-pointer transition"
              >
                {uploadingSlot === "photoUrl" ? (
                  <div className="text-xs font-bold text-blue-600">
                    {ui("Uploading photo...")}
                  </div>
                ) : form.photoUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={resolveUploadUrl(form.photoUrl)}
                      alt="Passport preview"
                      className="w-14 h-16 object-cover rounded-lg border border-slate-200"
                    />
                    <div>
                      <div className="font-bold text-emerald-700 flex items-center gap-1">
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
                    <Upload className="w-5 h-5 text-blue-600 mx-auto" />
                    <div className="font-bold text-slate-700 dark:text-slate-200">
                      {ui("Drag & drop passport photo or click to browse")}
                    </div>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={(e) =>
                    void handleFileSelect(
                      e.target.files?.[0],
                      "photoFileName",
                      "photoUrl",
                      true
                    )
                  }
                  className="hidden"
                />
              </label>
            </div>

            {/* 2. Proof of Age */}
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {ui("2. Proof of Age / Date of Birth")}
                </span>
                <select
                  value={form.ageProofType}
                  onChange={(e) => updateField("ageProofType", e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  {AGE_PROOF_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ui(t)}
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
                    "ageProofFileName",
                    "ageProofUrl"
                  );
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-blue-400 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-700 dark:text-slate-200">
                      {uploadingSlot === "ageProofUrl"
                        ? ui("Uploading Age Proof...")
                        : form.ageProofFileName ||
                          ui("Upload Age Proof (JPG, PNG, WebP, PDF • max 5 MB)")}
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
                    }}
                    className="text-rose-600 font-bold text-[11px] hover:underline"
                  >
                    {ui("Remove")}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-[11px]">
                    {ui("Choose File")}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) =>
                    void handleFileSelect(
                      e.target.files?.[0],
                      "ageProofFileName",
                      "ageProofUrl"
                    )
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
                    {ui("3. Proof of Address / Ordinary Residence")}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {ui("May be in the name of the applicant, parent, spouse, or adult child enrolled at the same address.")}
                  </span>
                </div>
                <select
                  value={form.addressProofType}
                  onChange={(e) => updateField("addressProofType", e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold max-w-xs"
                >
                  {ADDRESS_PROOF_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ui(t)}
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
                    "addressProofFileName",
                    "addressProofUrl"
                  );
                }}
                className="flex items-center justify-between p-3.5 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-blue-400 cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-700 dark:text-slate-200">
                      {uploadingSlot === "addressProofUrl"
                        ? ui("Uploading Address Proof...")
                        : form.addressProofFileName ||
                          ui("Upload Address Proof (JPG, PNG, WebP, PDF • max 5 MB)")}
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
                    }}
                    className="text-rose-600 font-bold text-[11px] hover:underline"
                  >
                    {ui("Remove")}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px]">
                    {ui("Choose File")}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) =>
                    void handleFileSelect(
                      e.target.files?.[0],
                      "addressProofFileName",
                      "addressProofUrl"
                    )
                  }
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Form Footer: Back, Save as Draft (secondary), Next / Submit Registration (primary) */}
      <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
            >
              {ui("Back")}
            </button>
          ) : !embedded && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 font-bold hover:bg-slate-100 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
          ) : (
            <div />
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {allowDraft && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmitAction("DRAFT")}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 cursor-pointer"
            >
              {ui("Save as Draft")}
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
            >
              {ui("Next")}
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmitAction("SUBMITTED")}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{ui("Submit Registration")}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (embedded) return wizardBody;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      {wizardBody}
    </div>
  );
}
