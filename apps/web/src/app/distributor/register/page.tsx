"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import Link from "next/link";
import {
  User,
  Phone,
  Mail,
  Lock,
  MapPin,
  Navigation,
  ShieldCheck,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Check,
} from "lucide-react";
import { getApiBaseUrl } from "@/lib/api-client";

const API_BASE_URL = getApiBaseUrl();
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface UploadedDoc {
  fileKey: string;
  fileName: string;
}

export default function DistributorRegisterPage() {
  const ui = useUiText("distributor");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Personal Details & Location
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [mobileOtp, setMobileOtp] = useState("");
  const [mobileOtpSent, setMobileOtpSent] = useState(false);
  const [mobileDevOtp, setMobileDevOtp] = useState<string | null>(null);
  const [mobileVerificationToken, setMobileVerificationToken] = useState<string | null>(null);
  const [mobileOtpBusy, setMobileOtpBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailDevOtp, setEmailDevOtp] = useState<string | null>(null);
  const [emailVerificationToken, setEmailVerificationToken] = useState<string | null>(null);
  const [emailOtpBusy, setEmailOtpBusy] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [locationCapturedAt, setLocationCapturedAt] = useState<string | undefined>(undefined);
  const [isLocating, setIsLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);

  const [stateName, setStateName] = useState("");
  const [district, setDistrict] = useState("");
  const [cityTaluka, setCityTaluka] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [fullAddress, setFullAddress] = useState("");

  // Step 2: eKYC & Optional Bank Details
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [maskAadhaarInput, setMaskAadhaarInput] = useState(false);
  const [aadhaarFront, setAadhaarFront] = useState<UploadedDoc | null>(null);
  const [aadhaarBack, setAadhaarBack] = useState<UploadedDoc | null>(null);

  const [panNumber, setPanNumber] = useState("");
  const [panCard, setPanCard] = useState<UploadedDoc | null>(null);

  const [showBankSection, setShowBankSection] = useState(false);
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [cancelledCheque, setCancelledCheque] = useState<UploadedDoc | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Step 3: Declaration & Result
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    applicationId: string;
    maskedAadhaar: string;
    message: string;
  } | null>(null);

  const maskedAadhaarDisplay =
    aadhaarNumber.replace(/\D/g, "").length === 12
      ? `XXXX-XXXX-${aadhaarNumber.replace(/\D/g, "").slice(-4)}`
      : aadhaarNumber;

  const handleSendOtp = async (channel: "MOBILE" | "EMAIL") => {
    setError(null);
    const target = channel === "MOBILE" ? mobile.trim() : email.trim();

    if (channel === "MOBILE" && !/^(\+91)?[6-9]\d{9}$/.test(target)) {
      setError(ui("Please enter a valid 10-digit Indian mobile number."));
      return;
    }
    if (channel === "EMAIL" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError(ui("Please enter a valid email address."));
      return;
    }

    if (channel === "MOBILE") setMobileOtpBusy(true);
    else setEmailOtpBusy(true);

    try {
      const res = await fetch(`${API_BASE_URL}/auth/distributor/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, target }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || `Failed to send ${channel.toLowerCase()} OTP.`);
        return;
      }
      const data = json?.data || json;
      if (channel === "MOBILE") {
        setMobileOtpSent(true);
        setMobileVerificationToken(null);
        if (data.devOtp) {
          setMobileDevOtp(data.devOtp);
          setMobileOtp(data.devOtp);
        }
      } else {
        setEmailOtpSent(true);
        setEmailVerificationToken(null);
        if (data.devOtp) {
          setEmailDevOtp(data.devOtp);
          setEmailOtp(data.devOtp);
        }
      }
    } catch {
      setError(ui("Unable to reach verification service."));
    } finally {
      if (channel === "MOBILE") setMobileOtpBusy(false);
      else setEmailOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (channel: "MOBILE" | "EMAIL") => {
    setError(null);
    const target = channel === "MOBILE" ? mobile.trim() : email.trim();
    const otp = (channel === "MOBILE" ? mobileOtp : emailOtp).trim();

    if (!/^\d{6}$/.test(otp)) {
      setError(ui("Please enter the 6-digit verification OTP."));
      return;
    }

    if (channel === "MOBILE") setMobileOtpBusy(true);
    else setEmailOtpBusy(true);

    try {
      const res = await fetch(`${API_BASE_URL}/auth/distributor/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, target, otp }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Invalid or expired OTP.");
        return;
      }
      const data = json?.data || json;
      if (channel === "MOBILE") {
        setMobileVerificationToken(data.verificationToken);
      } else {
        setEmailVerificationToken(data.verificationToken);
      }
    } catch {
      setError(ui("OTP verification failed."));
    } finally {
      if (channel === "MOBILE") setMobileOtpBusy(false);
      else setEmailOtpBusy(false);
    }
  };

  const handleUseCurrentLocation = () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationNote("Device GPS is not supported by your browser. Please enter address manually.");
      return;
    }

    setIsLocating(true);
    setLocationNote("Fetching GPS coordinates...");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const captured = new Date().toISOString();
        setLatitude(lat);
        setLongitude(lng);
        setLocationCapturedAt(captured);

        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
          );
          if (geoRes.ok) {
            const geoJson = await geoRes.json();
            const addr = geoJson?.address || {};
            if (addr.state) setStateName(addr.state);
            if (addr.state_district || addr.county) setDistrict(addr.state_district || addr.county);
            if (addr.city || addr.town || addr.village || addr.suburb) {
              setCityTaluka(addr.city || addr.town || addr.village || addr.suburb);
            }
            if (addr.postcode && /^\d{6}$/.test(String(addr.postcode))) {
              setPinCode(String(addr.postcode));
            }
            if (geoJson.display_name) setFullAddress(geoJson.display_name);
            setLocationNote(`GPS coordinates captured (${lat}, ${lng}). You may review and adjust address fields below.`);
          } else {
            setLocationNote(`GPS coordinates captured (${lat}, ${lng}). Please complete any missing address fields below.`);
          }
        } catch {
          setLocationNote(`GPS coordinates captured (${lat}, ${lng}). Reverse-geocoding unavailable offline; enter address manually below.`);
        } finally {
          setIsLocating(false);
        }
      },
      (geoErr) => {
        setIsLocating(false);
        setLocationNote(
          geoErr.code === 1
            ? "Location permission denied. Please type your address details manually below."
            : "Could not detect GPS location. You can enter address details manually below.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleKycUpload = async (
    field: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
    file: File | undefined,
  ) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError(ui("Selected file exceeds the 5 MB maximum upload limit."));
      return;
    }
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"].includes(file.type)) {
      setError(ui("Only JPG, PNG, WebP, or PDF files are accepted."));
      return;
    }

    setUploadingField(field);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${API_BASE_URL}/auth/distributor/upload-kyc`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Failed to upload KYC document.");
        return;
      }
      const data = json?.data || json;
      const doc: UploadedDoc = { fileKey: data.fileKey, fileName: data.fileName || file.name };
      if (field === "aadhaarFront") setAadhaarFront(doc);
      else if (field === "aadhaarBack") setAadhaarBack(doc);
      else if (field === "panCard") setPanCard(doc);
      else setCancelledCheque(doc);
    } catch {
      setError(ui("Document upload failed. Please retry."));
    } finally {
      setUploadingField(null);
    }
  };

  const handleNextFromStep1 = () => {
    setError(null);
    if (fullName.trim().length < 3) {
      setError(ui("Please enter your full name in English."));
      return;
    }
    if (!mobileVerificationToken) {
      setError(ui("Please verify your mobile number using OTP before continuing."));
      return;
    }
    if (!emailVerificationToken) {
      setError(ui("Please verify your email address using OTP before continuing."));
      return;
    }
    if (password.length < 8) {
      setError(ui("Password must be at least 8 characters long."));
      return;
    }
    if (password !== confirmPassword) {
      setError(ui("Password and Confirm Password do not match."));
      return;
    }
    if (!stateName.trim() || !district.trim() || !cityTaluka.trim() || !/^\d{6}$/.test(pinCode.trim()) || fullAddress.trim().length < 10) {
      setError(ui("Please complete all editable location fields including a 6-digit PIN Code and full address."));
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setError(null);
    const cleanAadhaar = aadhaarNumber.replace(/\D/g, "");
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      setError(ui("Please enter a valid 12-digit Aadhaar number."));
      return;
    }
    if (!aadhaarFront || !aadhaarBack) {
      setError(ui("Both Aadhaar Front and Back documents (JPG/PNG/WebP/PDF, max 5 MB) are mandatory."));
      return;
    }
    const cleanPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
      setError(ui("Please enter a valid PAN number in format ABCDE1234F."));
      return;
    }
    if (!panCard) {
      setError(ui("Scanned PAN Card upload is mandatory."));
      return;
    }

    const hasAnyBankInput =
      bankAccountName.trim() || bankName.trim() || bankAccountNumber.trim() || bankIfsc.trim();
    if (hasAnyBankInput) {
      if (bankAccountName.trim().length < 3 || bankName.trim().length < 2 || bankAccountNumber.trim().length < 6) {
        setError(ui("Complete all required bank account fields or clear them to skip optional bank details."));
        return;
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc.trim().toUpperCase())) {
        setError(ui("Valid IFSC code is required (e.g. HDFC0000123)."));
        return;
      }
    }

    setMaskAadhaarInput(true);
    setStep(3);
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!declarationAccepted) {
      setError(ui("Please accept the declaration checkbox to submit registration."));
      return;
    }

    setIsSubmitting(true);
    try {
      const hasBank =
        bankAccountName.trim() && bankName.trim() && bankAccountNumber.trim() && bankIfsc.trim();

      const res = await fetch(`${API_BASE_URL}/auth/distributor/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobile: mobile.trim(),
          email: email.trim(),
          mobileVerificationToken,
          emailVerificationToken,
          password,
          confirmPassword,
          state: stateName.trim(),
          district: district.trim(),
          cityTaluka: cityTaluka.trim(),
          pinCode: pinCode.trim(),
          fullAddress: fullAddress.trim(),
          latitude,
          longitude,
          locationCapturedAt,
          aadhaarNumber: aadhaarNumber.replace(/\D/g, ""),
          aadhaarFrontUrl: aadhaarFront?.fileKey,
          aadhaarBackUrl: aadhaarBack?.fileKey,
          panNumber: panNumber.trim().toUpperCase(),
          panCardUrl: panCard?.fileKey,
          ...(hasBank
            ? {
                bankDetails: {
                  accountHolderName: bankAccountName.trim(),
                  bankName: bankName.trim(),
                  accountNumber: bankAccountNumber.trim(),
                  ifscCode: bankIfsc.trim().toUpperCase(),
                  ...(cancelledCheque ? { cancelledChequeUrl: cancelledCheque.fileKey } : {}),
                },
              }
            : {}),
          declarationAccepted: true,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Could not submit distributor registration.");
        return;
      }

      const data = json?.data || json;
      if (typeof window !== "undefined") {
        sessionStorage.setItem(
          "distributor_gate_info",
          JSON.stringify({
            status: "PENDING_VERIFICATION",
            applicationId: data.applicationId,
            displayName: fullName.trim(),
            email: email.trim(),
            phone: mobile.trim(),
            maskedAadhaar: data.maskedAadhaar,
            message: "Your application and eKYC documents are under review by the Super Admin.",
          }),
        );
      }
      setSubmittedResult({
        applicationId: data.applicationId,
        maskedAadhaar: data.maskedAadhaar,
        message: data.message,
      });
    } catch {
      setError(ui("Network error while submitting registration."));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-12 px-4">
        <div className="max-w-lg w-full mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
              PENDING_VERIFICATION
            </span>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">
              {ui("Registration Submitted")}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {ui("Your application and eKYC documents are under review by the Super Admin.")}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">{ui("Application ID")}</span>
              <span className="font-mono font-bold text-[#2087FE]">{submittedResult.applicationId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{ui("Applicant")}</span>
              <span className="font-bold text-slate-900 dark:text-white">{fullName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{ui("Masked Aadhaar")}</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{submittedResult.maskedAadhaar}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">{ui("Portal Access")}</span>
              <span className="font-semibold text-amber-700">{ui("Locked until Admin Approval")}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link
              href="/distributor/pending-approval"
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 transition"
            >
              {ui("View Review Status")}
            </Link>
            <Link
              href="/distributor/login"
              className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 transition"
            >
              {ui("Go to Distributor Login")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#010627] to-[#2087FE] text-white flex items-center justify-center mx-auto font-black text-xl shadow-md">
            I
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">
            {ui("Individual Distributor Self-Registration")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {ui("Complete identity, location, and eKYC verification to apply for the INDIATA Distributor Network")}
          </p>
        </div>

        {/* 3-Step Indicator */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="grid grid-cols-3 gap-2 text-xs">
            {[
              { id: 1, label: "1. Personal & Location" },
              { id: 2, label: "2. eKYC & Bank" },
              { id: 3, label: "3. Review & Submit" },
            ].map((item) => (
              <div
                key={item.id}
                className={`px-3 py-2 rounded-xl font-bold text-center transition ${
                  step === item.id
                    ? "bg-[#2087FE] text-white shadow-xs"
                    : step > item.id
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-50 text-slate-500"
                }`}
              >
                {ui(item.label)}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                {ui("Step 1: Personal Details & Location")}
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Full Name (English) *")}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={ui("e.g., Ramesh Shankar Kulkarni")}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              {/* Mobile + OTP */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {ui("Mobile Number (10-digit validation + OTP) *")}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={mobile}
                      disabled={Boolean(mobileVerificationToken)}
                      onChange={(e) => {
                        setMobile(e.target.value);
                        setMobileVerificationToken(null);
                      }}
                      placeholder={ui("10-digit mobile e.g. 9822011223")}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-60"
                    />
                  </div>
                  {mobileVerificationToken ? (
                    <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" /> {ui("Verified")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={mobileOtpBusy}
                      onClick={() => handleSendOtp("MOBILE")}
                      className="px-3.5 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 shrink-0 cursor-pointer"
                    >
                      {mobileOtpSent ? ui("Resend OTP") : ui("Send OTP")}
                    </button>
                  )}
                </div>
                {mobileOtpSent && !mobileVerificationToken && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={mobileOtp}
                      onChange={(e) => setMobileOtp(e.target.value)}
                      placeholder={ui("6-digit Mobile OTP")}
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={mobileOtpBusy}
                      onClick={() => handleVerifyOtp("MOBILE")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {ui("Verify Mobile")}
                    </button>
                    {mobileDevOtp && (
                      <span className="text-[11px] font-mono text-amber-700">
                        {ui("Dev OTP:")} {mobileDevOtp}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Email + OTP */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {ui("Email ID (Email Verification OTP) *")}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      disabled={Boolean(emailVerificationToken)}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailVerificationToken(null);
                      }}
                      placeholder={ui("you@domain.com")}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-60"
                    />
                  </div>
                  {emailVerificationToken ? (
                    <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" /> {ui("Verified")}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={emailOtpBusy}
                      onClick={() => handleSendOtp("EMAIL")}
                      className="px-3.5 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 shrink-0 cursor-pointer"
                    >
                      {emailOtpSent ? ui("Resend OTP") : ui("Send OTP")}
                    </button>
                  )}
                </div>
                {emailOtpSent && !emailVerificationToken && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={emailOtp}
                      onChange={(e) => setEmailOtp(e.target.value)}
                      placeholder={ui("6-digit Email OTP")}
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={emailOtpBusy}
                      onClick={() => handleVerifyOtp("EMAIL")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {ui("Verify Email")}
                    </button>
                    {emailDevOtp && (
                      <span className="text-[11px] font-mono text-amber-700">
                        {ui("Dev OTP:")} {emailDevOtp}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {ui("Password *")}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={ui("Min 8 characters")}
                      className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {ui("Confirm Password *")}
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={ui("Re-enter password")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              {/* GPS Location Fetch */}
              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#2087FE]" />
                      <span>{ui("Current Location Verification")}</span>
                    </div>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300">
                      {ui("Capture raw GPS coordinates and auto-fill editable address fields")}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLocating}
                    onClick={handleUseCurrentLocation}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{isLocating ? ui("Locating...") : ui("Use My Current Location")}</span>
                  </button>
                </div>

                {locationNote && (
                  <div className="text-[11px] text-blue-800 dark:text-blue-200 font-medium">
                    {locationNote}
                  </div>
                )}

                {latitude !== undefined && longitude !== undefined && (
                  <div className="text-[11px] font-mono bg-white/80 dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-blue-200 text-slate-700 dark:text-slate-300 inline-block">
                    {ui("Lat:")} {latitude}{ui(", Lng:")} {longitude} • {locationCapturedAt?.slice(0, 19).replace("T", " ")}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("State / UT *")}
                    </label>
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder={ui("Maharashtra")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("District *")}
                    </label>
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder={ui("Pune")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("City / Taluka *")}
                    </label>
                    <input
                      type="text"
                      value={cityTaluka}
                      onChange={(e) => setCityTaluka(e.target.value)}
                      placeholder={ui("Haveli")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("PIN Code *")}
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="411004"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("Full Address *")}
                    </label>
                    <textarea
                      rows={2}
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder={ui("House/Flat No, Street, Landmark...")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link href="/distributor/login" className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                  {ui("Already registered? Sign In")}
                </Link>
                <button
                  type="button"
                  onClick={handleNextFromStep1}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                >
                  <span>{ui("Continue to eKYC")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                {ui("Step 2: eKYC Verification & Optional Bank Details")}
              </h2>

              {/* Aadhaar Verification */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2087FE]" />
                    <span>{ui("Aadhaar Verification (Mandatory)")}</span>
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                    {ui("Encrypted & Masked Storage")}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600">{ui("12-Digit Aadhaar Number *")}</label>
                    <button
                      type="button"
                      onClick={() => setMaskAadhaarInput((p) => !p)}
                      className="text-[11px] text-[#2087FE] font-semibold cursor-pointer"
                    >
                      {maskAadhaarInput ? ui("Edit Number") : ui("Preview Masked")}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={maskAadhaarInput ? maskedAadhaarDisplay : aadhaarNumber}
                    readOnly={maskAadhaarInput}
                    maxLength={14}
                    onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, "").slice(0, 12))}
                    placeholder={ui("Enter 12-digit Aadhaar number")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: "aadhaarFront" as const, label: "Aadhaar Front (JPG/PNG/WebP/PDF, max 5 MB) *", value: aadhaarFront },
                    { key: "aadhaarBack" as const, label: "Aadhaar Back (JPG/PNG/WebP/PDF, max 5 MB) *", value: aadhaarBack },
                  ].map((slot) => (
                    <label
                      key={slot.key}
                      className="p-3 rounded-xl border border-dashed border-slate-300 hover:border-[#2087FE] bg-slate-50/70 flex flex-col items-center justify-center text-center cursor-pointer transition"
                    >
                      <UploadCloud className="w-5 h-5 text-[#2087FE] mb-1" />
                      <span className="text-[11px] font-bold text-slate-700">{ui(slot.label)}</span>
                      <span className="text-[10px] text-slate-500 mt-0.5 truncate max-w-full">
                        {uploadingField === slot.key
                          ? ui("Uploading...")
                          : slot.value
                          ? `Uploaded: ${slot.value.fileName}`
                          : ui("Choose File")}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        className="hidden"
                        onChange={(e) => handleKycUpload(slot.key, e.target.files?.[0])}
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* PAN Verification */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#2087FE]" />
                  <span>{ui("PAN Verification (Mandatory)")}</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {ui("PAN Number (Format: ABCDE1234F) *")}
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={panNumber}
                      onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                      placeholder={ui("ABCDE1234F")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                    />
                  </div>
                  <label className="p-3 rounded-xl border border-dashed border-slate-300 hover:border-[#2087FE] bg-slate-50/70 flex items-center justify-center gap-2 cursor-pointer transition">
                    <UploadCloud className="w-4 h-4 text-[#2087FE] shrink-0" />
                    <span className="text-[11px] font-bold text-slate-700 truncate">
                      {uploadingField === "panCard"
                        ? ui("Uploading PAN...")
                        : panCard
                        ? `Uploaded: ${panCard.fileName}`
                        : ui("Upload Scanned PAN (JPG/PNG/WebP/PDF) *")}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      className="hidden"
                      onChange={(e) => handleKycUpload("panCard", e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {/* Optional Collapsible Bank Details */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowBankSection((prev) => !prev)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-slate-500" />
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        {ui("Add Bank Details for Payouts (Optional)")}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {ui("You may skip this section and add payout bank details later from Profile Settings")}
                      </span>
                    </div>
                  </div>
                  {showBankSection ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {showBankSection && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {ui("Account Holder Name")}
                      </label>
                      <input
                        type="text"
                        value={bankAccountName}
                        onChange={(e) => setBankAccountName(e.target.value)}
                        placeholder={ui("As printed on bank passbook")}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">{ui("Bank Name")}</label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder={ui("e.g., HDFC Bank")}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">{ui("Account Number")}</label>
                      <input
                        type="text"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        placeholder={ui("Account Number")}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">{ui("IFSC Code")}</label>
                      <input
                        type="text"
                        value={bankIfsc}
                        onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                        placeholder={ui("HDFC0000123")}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="p-2.5 rounded-xl border border-dashed border-slate-300 flex items-center justify-center gap-2 cursor-pointer text-xs text-slate-600">
                        <UploadCloud className="w-4 h-4 text-[#2087FE]" />
                        <span>
                          {uploadingField === "cancelledCheque"
                            ? ui("Uploading...")
                            : cancelledCheque
                            ? `Uploaded: ${cancelledCheque.fileName}`
                            : ui("Upload Optional Cancelled Cheque / Passbook (JPG/PNG/WebP/PDF, max 5 MB)")}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          className="hidden"
                          onChange={(e) => handleKycUpload("cancelledCheque", e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{ui("Previous")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                >
                  <span>{ui("Review & Submit")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <form onSubmit={handleSubmitRegistration} className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                {ui("Step 3: Review & Submit")}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">{ui("Personal Info")}</div>
                  <div className="font-bold text-slate-900">{fullName}</div>
                  <div className="text-slate-600">{mobile} {ui("(OTP Verified)")}</div>
                  <div className="text-slate-600">{email} {ui("(OTP Verified)")}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">{ui("Location & GPS")}</div>
                  <div className="font-bold text-slate-900">
                    {cityTaluka}, {district}, {stateName} - {pinCode}
                  </div>
                  <div className="text-slate-600">{fullAddress}</div>
                  {latitude !== undefined && longitude !== undefined && (
                    <div className="font-mono text-[11px] text-[#2087FE]">
                      {ui("Pin:")} {latitude}, {longitude}
                    </div>
                  )}
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">{ui("eKYC Verification")}</div>
                  <div className="font-mono font-bold text-slate-900">{ui("Aadhaar:")} {maskedAadhaarDisplay}</div>
                  <div className="text-emerald-700 font-semibold">
                    {ui("Front:")} {aadhaarFront?.fileName} {ui("• Back:")} {aadhaarBack?.fileName}
                  </div>
                  <div className="font-mono font-bold text-slate-900">{ui("PAN:")} {panNumber}</div>
                  <div className="text-emerald-700 font-semibold">{ui("PAN Scan:")} {panCard?.fileName}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">{ui("Payout Bank Details")}</div>
                  {bankAccountNumber.trim() ? (
                    <>
                      <div className="font-bold text-slate-900">{bankAccountName}</div>
                      <div className="text-slate-600">{bankName} ({bankIfsc})</div>
                      <div className="font-mono text-slate-600">
                        A/C: ••••{bankAccountNumber.slice(-4)}
                      </div>
                    </>
                  ) : (
                    <div className="text-slate-500 italic">{ui("Skipped (can be added later in Profile Settings)")}</div>
                  )}
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={declarationAccepted}
                  onChange={(e) => setDeclarationAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded text-[#2087FE]"
                />
                <span>
                  {ui("I solemnly declare that all personal, location, and eKYC details submitted above belong to me and are accurate. I understand that portal access remains locked until verified and approved by the Super Admin.")}
                </span>
              </label>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{ui("Previous")}</span>
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? ui("Submitting Registration...") : ui("Submit Registration")}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
