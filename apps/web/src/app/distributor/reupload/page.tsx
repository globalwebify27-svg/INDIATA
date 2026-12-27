"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, UploadCloud, CheckCircle2, LogOut, AlertCircle } from "lucide-react";
import { apiFetch, getApiBaseUrl } from "@/lib/api-client";
import { DISTRIBUTOR_KYC_FLAGGABLE_FIELDS } from "@rajtantra/common-types";

const API_BASE_URL = getApiBaseUrl();

interface OnboardingStatusPayload {
  applicationId: string | null;
  displayName: string;
  status: string;
  flaggedFields: string[];
  adminRemarks: string | null;
}

export default function DistributorReuploadPage() {
  const ui = useUiText("distributor");
  const router = useRouter();
  const [statusData, setStatusData] = useState<OnboardingStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dynamic values for only flagged fields
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [aadhaarFrontUrl, setAadhaarFrontUrl] = useState("");
  const [aadhaarBackUrl, setAadhaarBackUrl] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [panCardUrl, setPanCardUrl] = useState("");
  const [cancelledChequeUrl, setCancelledChequeUrl] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [uploadedNames, setUploadedNames] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<OnboardingStatusPayload>("/distributor/onboarding/status")
      .then((res) => {
        if (res.success && res.data) {
          setStatusData(res.data);
        }
      })
      .catch(() => {
        if (typeof window !== "undefined") {
          try {
            const raw = sessionStorage.getItem("distributor_gate_info");
            if (raw) {
              const parsed = JSON.parse(raw);
              setStatusData({
                applicationId: parsed.applicationId || null,
                displayName: parsed.displayName || "Applicant",
                status: parsed.status || "MORE_INFO_REQUIRED",
                flaggedFields: Array.isArray(parsed.flaggedFields) ? parsed.flaggedFields : [],
                adminRemarks: parsed.adminRemarks || null,
              });
            }
          } catch {
            // ignore
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleFileUpload = async (fieldKey: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError(ui("File exceeds 5 MB maximum upload limit."));
      return;
    }

    setUploadingKey(fieldKey);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const token =
        typeof window !== "undefined" ? localStorage.getItem("rajtantra_access_token") : "";
      const res = await fetch(`${API_BASE_URL}/distributor/onboarding/upload-kyc`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.message || "Upload failed.");
        return;
      }
      const data = json?.data || json;
      setUploadedNames((prev) => ({ ...prev, [fieldKey]: data.fileName || file.name }));
      if (fieldKey === "AADHAAR_FRONT") setAadhaarFrontUrl(data.fileKey);
      if (fieldKey === "AADHAAR_BACK") setAadhaarBackUrl(data.fileKey);
      if (fieldKey === "PAN_CARD") setPanCardUrl(data.fileKey);
      if (fieldKey === "BANK_CHEQUE") setCancelledChequeUrl(data.fileKey);
    } catch {
      setError(ui("Could not upload replacement file."));
    } finally {
      setUploadingKey(null);
    }
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<any>("/distributor/onboarding/resubmit", {
        method: "PATCH",
        body: JSON.stringify({
          ...(aadhaarNumber ? { aadhaarNumber: aadhaarNumber.replace(/\D/g, "") } : {}),
          ...(aadhaarFrontUrl ? { aadhaarFrontUrl } : {}),
          ...(aadhaarBackUrl ? { aadhaarBackUrl } : {}),
          ...(panNumber ? { panNumber: panNumber.trim().toUpperCase() } : {}),
          ...(panCardUrl ? { panCardUrl } : {}),
          ...(cancelledChequeUrl ? { cancelledChequeUrl } : {}),
          ...(fullAddress ? { fullAddress: fullAddress.trim() } : {}),
          ...(pinCode ? { pinCode: pinCode.trim() } : {}),
        }),
      });
      if (res.success) {
        if (typeof window !== "undefined") {
          localStorage.removeItem("rajtantra_access_token");
          sessionStorage.setItem(
            "distributor_gate_info",
            JSON.stringify({
              status: "UNDER_REVIEW",
              applicationId: statusData?.applicationId,
              displayName: statusData?.displayName,
              message: "Your updated eKYC documents have been resubmitted and are under review by the Super Admin.",
            }),
          );
        }
        router.replace("/distributor/pending-approval");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Resubmission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs font-semibold text-slate-500">
        {ui("Loading Super Admin review remarks...")}
      </div>
    );
  }

  const flagged = statusData?.flaggedFields || [];
  const labelFor = (key: string) =>
    DISTRIBUTOR_KYC_FLAGGABLE_FIELDS.find((f) => f.key === key)?.label || key;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4">
      <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
            {ui("MORE_INFO_REQUIRED •")} {statusData?.applicationId || ui("Application")}
          </span>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            {ui("Action Required: Update Flagged Items")}
          </h1>
          <p className="text-xs text-slate-500">
            {ui("Super Admin reviewed your application (")}{statusData?.displayName}{ui(") and requested updates only for the flagged items below.")}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs space-y-1">
          <div className="font-bold text-amber-900">{ui("Super Admin Remarks:")}</div>
          <p className="text-amber-800 leading-relaxed">
            {statusData?.adminRemarks || ui("Please upload clearer documents for the flagged items.")}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleResubmit} className="space-y-4">
          {flagged.length === 0 ? (
            <p className="text-xs text-slate-500">
              {ui("No specific document fields are currently flagged. Contact Super Admin support.")}
            </p>
          ) : (
            flagged.map((key) => {
              if (key === "AADHAAR_NUMBER") {
                return (
                  <div key={key} className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">{labelFor(key)} *</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={aadhaarNumber}
                      onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, ""))}
                      placeholder={ui("Re-enter 12-digit Aadhaar number")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                      required
                    />
                  </div>
                );
              }
              if (key === "PAN_NUMBER") {
                return (
                  <div key={key} className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700">{labelFor(key)} *</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={panNumber}
                      onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                      placeholder={ui("ABCDE1234F")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
                      required
                    />
                  </div>
                );
              }
              if (key === "ADDRESS") {
                return (
                  <div key={key} className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <label className="block text-xs font-bold text-slate-700">{labelFor(key)} *</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ""))}
                      placeholder={ui("6-digit PIN Code")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      required
                    />
                    <textarea
                      rows={2}
                      value={fullAddress}
                      onChange={(e) => setFullAddress(e.target.value)}
                      placeholder={ui("Updated complete address")}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      required
                    />
                  </div>
                );
              }
              return (
                <label
                  key={key}
                  className="p-4 rounded-xl border border-dashed border-amber-300 bg-amber-50/30 hover:border-[#2087FE] flex items-center justify-between gap-3 cursor-pointer transition"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800">{labelFor(key)} *</div>
                    <div className="text-[11px] text-slate-500">
                      {uploadingKey === key
                        ? ui("Uploading replacement...")
                        : uploadedNames[key]
                        ? `Uploaded: ${uploadedNames[key]}`
                        : ui("Upload JPG, PNG, or PDF (max 5 MB)")}
                    </div>
                  </div>
                  <UploadCloud className="w-5 h-5 text-[#2087FE] shrink-0" />
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    className="hidden"
                    onChange={(e) => handleFileUpload(key, e.target.files?.[0])}
                  />
                </label>
              );
            })
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Link
              href="/distributor/login"
              onClick={() => {
                if (typeof window !== "undefined") {
                  localStorage.removeItem("rajtantra_access_token");
                  sessionStorage.removeItem("distributor_gate_info");
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{ui("Sign Out")}</span>
            </Link>

            {flagged.length > 0 && (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? ui("Submitting Updates...") : ui("Resubmit Flagged Documents")}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
