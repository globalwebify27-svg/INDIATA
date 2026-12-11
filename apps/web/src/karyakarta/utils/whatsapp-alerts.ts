"use client";

import { apiFetch } from "@/lib/api-client";
import { downloadFormattedReport, ExportFormatOption } from "@/lib/report-exporter";
import { VOTER_CLASSIFICATION_META, VoterRecord } from "../types/karyakarta.types";

export interface LowCrowdRedirectItem {
  voterId: string;
  voterName: string;
  boothNumber: string;
  mobile: string;
  message: string;
  waMeUrl: string;
}

export interface LowCrowdAlertResult {
  batchId?: string;
  flowType: "ONE_ON_ONE" | "BULK_API";
  status: "REDIRECTED" | "SENT" | "PARTIAL" | "FAILED" | "SKIPPED_NO_MOBILE";
  providerConfigured: boolean;
  confirmed: boolean;
  totalTargeted: number;
  eligibleCount: number;
  sentCount: number;
  failedCount: number;
  skippedMissingMobile: number;
  redirects: LowCrowdRedirectItem[];
  errors: string[];
  eligibleVoterIds: string[];
  skippedVoterIds: string[];
}

export function normalizeIndianMobile10(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return null;
}

export function buildLowCrowdAlertMessage(boothNumber: string): string {
  const cleanBooth = String(boothNumber || "").replace(/^#/, "").trim() || "101";
  return `Booth ${cleanBooth} crowd is low, come and vote!`;
}

export function buildWhatsAppRedirectUrl(digits10: string, message: string): string {
  return `https://wa.me/91${digits10}?text=${encodeURIComponent(message)}`;
}

export function partitionVotersByMobile(voters: VoterRecord[]) {
  const eligible: { voter: VoterRecord; digits10: string }[] = [];
  const skipped: VoterRecord[] = [];
  for (const v of voters) {
    const digits10 = normalizeIndianMobile10(v.phone);
    if (digits10) {
      eligible.push({ voter: v, digits10 });
    } else {
      skipped.push(v);
    }
  }
  return { eligible, skipped };
}

export async function dispatchLowCrowdAlert(
  voters: VoterRecord[],
  flowType: "ONE_ON_ONE" | "BULK_API"
): Promise<LowCrowdAlertResult> {
  const { eligible, skipped } = partitionVotersByMobile(voters);
  const eligibleVoterIds = eligible.map((e) => e.voter.id);
  const skippedVoterIds = skipped.map((s) => s.id);

  if (eligible.length === 0) {
    return {
      flowType,
      status: "SKIPPED_NO_MOBILE",
      providerConfigured: false,
      confirmed: false,
      totalTargeted: voters.length,
      eligibleCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedMissingMobile: skipped.length,
      redirects: [],
      errors: [`${skipped.length} voter${skipped.length === 1 ? "" : "s"} skipped due to missing mobile number.`],
      eligibleVoterIds,
      skippedVoterIds,
    };
  }

  if (flowType === "ONE_ON_ONE") {
    const first = eligible[0]!;
    const fallbackMessage = buildLowCrowdAlertMessage(first.voter.boothNumber);
    const fallbackUrl = buildWhatsAppRedirectUrl(first.digits10, fallbackMessage);
    let serverData: any = null;

    try {
      const res = await apiFetch<any>("/polling/low-crowd-alert", {
        method: "POST",
        body: JSON.stringify({
          voterIds: voters.map((v) => v.id),
          flowType: "ONE_ON_ONE",
        }),
      });
      serverData = res?.data ?? res;
    } catch {
      // Offline / local seed IDs still allow client-side wa.me redirect
    }

    const redirects: LowCrowdRedirectItem[] =
      Array.isArray(serverData?.redirects) && serverData.redirects.length > 0
        ? serverData.redirects
        : [
            {
              voterId: first.voter.id,
              voterName: first.voter.name,
              boothNumber: first.voter.boothNumber,
              mobile: `+91${first.digits10}`,
              message: fallbackMessage,
              waMeUrl: fallbackUrl,
            },
          ];

    if (typeof window !== "undefined" && redirects[0]?.waMeUrl) {
      window.open(redirects[0].waMeUrl, "_blank", "noopener,noreferrer");
    }

    return {
      batchId: serverData?.batchId,
      flowType: "ONE_ON_ONE",
      status: "REDIRECTED",
      providerConfigured: Boolean(serverData?.providerConfigured),
      confirmed: false,
      totalTargeted: voters.length,
      eligibleCount: eligible.length,
      sentCount: 0,
      failedCount: 0,
      skippedMissingMobile: skipped.length,
      redirects,
      errors: [],
      eligibleVoterIds,
      skippedVoterIds,
    };
  }

  // Flow B: Bulk WhatsApp Business API — NEVER fabricate Sent status
  try {
    const res = await apiFetch<any>("/polling/low-crowd-alert", {
      method: "POST",
      body: JSON.stringify({
        voterIds: voters.map((v) => v.id),
        flowType: "BULK_API",
      }),
    });
    const data = res?.data ?? res;
    const confirmed = Boolean(data?.confirmed) && Number(data?.sentCount || 0) > 0;
    const skippedCount =
      typeof data?.skippedMissingMobile === "number"
        ? data.skippedMissingMobile
        : skipped.length;

    return {
      batchId: data?.batchId,
      flowType: "BULK_API",
      status: confirmed
        ? Number(data?.failedCount || 0) > 0
          ? "PARTIAL"
          : "SENT"
        : "FAILED",
      providerConfigured: Boolean(data?.providerConfigured),
      confirmed,
      totalTargeted: voters.length,
      eligibleCount: Number(data?.eligibleCount ?? eligible.length),
      sentCount: Number(data?.sentCount || 0),
      failedCount: Number(data?.failedCount ?? (confirmed ? 0 : eligible.length)),
      skippedMissingMobile: skippedCount,
      redirects: Array.isArray(data?.redirects) ? data.redirects : [],
      errors: Array.isArray(data?.errors) && data.errors.length > 0
        ? data.errors
        : confirmed
        ? []
        : [
            "WhatsApp Business API provider is not configured. Delivery was not confirmed (no Sent status faked).",
          ],
      eligibleVoterIds,
      skippedVoterIds,
    };
  } catch (err: any) {
    return {
      flowType: "BULK_API",
      status: "FAILED",
      providerConfigured: false,
      confirmed: false,
      totalTargeted: voters.length,
      eligibleCount: eligible.length,
      sentCount: 0,
      failedCount: eligible.length,
      skippedMissingMobile: skipped.length,
      redirects: [],
      errors: [
        err?.message ||
          "Failed to reach WhatsApp Business API dispatch endpoint (/polling/low-crowd-alert). Delivery not confirmed.",
      ],
      eligibleVoterIds,
      skippedVoterIds,
    };
  }
}

export function exportKaryakartaVotersReport(
  voters: VoterRecord[],
  format: ExportFormatOption,
  reportTitle: string,
  filterSummary: string,
  options?: { allowCaste?: boolean }
): string {
  const allowCaste = Boolean(options?.allowCaste);
  const headers = [
    "EPIC ID",
    "Sr No",
    "Voter Name",
    "Marathi Name",
    "Age",
    "Gender",
    "Booth",
    "House No",
    "Mobile",
    "Sentiment",
    "Kutumb Pramukh",
    "Visited",
    "Voted",
    ...(allowCaste ? ["Caste"] : []),
    "Occupation",
    "Schemes",
  ];

  const rows = voters.map((v) => {
    const sentiment = VOTER_CLASSIFICATION_META[v.classification]?.label || v.classification;
    return [
      v.epicId,
      v.serialNumber ? String(v.serialNumber) : "-",
      v.name,
      v.marathiName || "-",
      String(v.age),
      v.gender === "M" ? "Male" : v.gender === "F" ? "Female" : "Other",
      v.boothNumber,
      v.houseNo || "-",
      v.phone || "No Mobile",
      sentiment,
      v.familyHead ? "Yes" : "No",
      v.isVisited ? "Yes" : "No",
      Boolean(v.hasVoted ?? v.isVoted) ? "Voted" : "Unvoted",
      ...(allowCaste ? [v.caste || "-"] : []),
      v.occupation || "-",
      v.scheme || "-",
    ];
  });

  return downloadFormattedReport(
    {
      reportTitle,
      subtitle: `Booth-scoped field outreach list (${voters.length} records)`,
      generatedAt: new Date().toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      filterSummary,
      headers,
      rows,
    },
    format
  );
}
