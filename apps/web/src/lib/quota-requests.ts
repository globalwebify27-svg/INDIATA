"use client";

export type QuotaRequestStatus =
  | "PENDING_SUPER_ADMIN"
  | "APPROVED_CREDITED"
  | "REJECTED";

export interface ConfigurableChannelRates {
  whatsappPerMessageInr: number;
  smsPerMessageInr: number;
  voicePerCallInr: number;
}

export const DEFAULT_CHANNEL_RATES: ConfigurableChannelRates = {
  whatsappPerMessageInr: 0.65,
  smsPerMessageInr: 0.15,
  voicePerCallInr: 0.85,
};

export interface ComboPlanConfig {
  id: string;
  name: string;
  whatsapp: number;
  sms: number;
  voice: number;
  priceInr: number;
  popular?: boolean;
}

export const COMBO_PLANS: ComboPlanConfig[] = [
  {
    id: "combo-starter",
    name: "Starter Ward Combo",
    whatsapp: 25000,
    sms: 25000,
    voice: 5000,
    priceInr: 18500,
  },
  {
    id: "combo-booster",
    name: "Constituency Booster Combo",
    whatsapp: 50000,
    sms: 50000,
    voice: 15000,
    priceInr: 35000,
    popular: true,
  },
  {
    id: "combo-blitz",
    name: "Mega Election Blitz Combo",
    whatsapp: 200000,
    sms: 200000,
    voice: 50000,
    priceInr: 115000,
  },
];

export const TOPUP_SLABS = [5000, 10000, 100000, 500000] as const;

export interface QuotaBalances {
  whatsapp: number;
  sms: number;
  voice: number;
}

export interface QuotaRequestRecord {
  id: string;
  candidateName: string;
  constituencyName: string;
  requestType: "COMBO" | "WHATSAPP" | "SMS" | "AI_VOICE";
  planOrChannelLabel: string;
  whatsappCredits: number;
  smsCredits: number;
  voiceCredits: number;
  estimatedAmountInr: number;
  remarks?: string;
  submittedAt: string;
  status: QuotaRequestStatus;
  approvedBy?: string;
  decisionAt?: string;
  rejectionReason?: string;
}

export const QUOTA_REQUESTS_STORAGE_KEY = "rajtantra_quota_requests_v1";
export const QUOTA_BALANCES_STORAGE_KEY = "rajtantra_quota_balances_v1";
export const QUOTA_RATES_STORAGE_KEY = "rajtantra_quota_rates_v1";
export const QUOTA_UPDATED_EVENT = "rajtantra:quota-updated";

export const INITIAL_QUOTA_BALANCES: QuotaBalances = {
  whatsapp: 142500,
  sms: 88200,
  voice: 24000,
};

export const SEED_QUOTA_REQUESTS: QuotaRequestRecord[] = [
  {
    id: "REQ-103",
    candidateName: "Anand Shinde (Candidate)",
    constituencyName: "215 - Kasba Peth, Pune",
    requestType: "COMBO",
    planOrChannelLabel: "Constituency Booster Combo",
    whatsappCredits: 50000,
    smsCredits: 50000,
    voiceCredits: 15000,
    estimatedAmountInr: 35000,
    remarks: "PO #KAS-2024-09 for polling week outreach",
    submittedAt: "2024-04-16 11:20 AM",
    status: "APPROVED_CREDITED",
    approvedBy: "Rajeev Deshmukh (Super Admin)",
    decisionAt: "2024-04-16 12:05 PM",
  },
  {
    id: "REQ-102",
    candidateName: "Anand Shinde (Candidate)",
    constituencyName: "215 - Kasba Peth, Pune",
    requestType: "SMS",
    planOrChannelLabel: "DLT SMS Top-Up",
    whatsappCredits: 0,
    smsCredits: 100000,
    voiceCredits: 0,
    estimatedAmountInr: 15000,
    remarks: "Ward-level DLT polling booth reminder quota",
    submittedAt: "2024-04-14 04:10 PM",
    status: "PENDING_SUPER_ADMIN",
  },
  {
    id: "REQ-101",
    candidateName: "Anand Shinde (Candidate)",
    constituencyName: "215 - Kasba Peth, Pune",
    requestType: "AI_VOICE",
    planOrChannelLabel: "AI Voice Calling Top-Up",
    whatsappCredits: 0,
    smsCredits: 0,
    voiceCredits: 10000,
    estimatedAmountInr: 8500,
    remarks: "Initial voice test budget",
    submittedAt: "2024-04-10 02:00 PM",
    status: "REJECTED",
    approvedBy: "Rajeev Deshmukh (Super Admin)",
    decisionAt: "2024-04-10 03:45 PM",
    rejectionReason: "Duplicate voice allocation already active on Starter Combo.",
  },
];

export function formatQuotaBreakdown(req: QuotaRequestRecord): string {
  const parts: string[] = [];
  if (req.whatsappCredits > 0) parts.push(`${req.whatsappCredits.toLocaleString()} WA`);
  if (req.smsCredits > 0) parts.push(`${req.smsCredits.toLocaleString()} SMS`);
  if (req.voiceCredits > 0) parts.push(`${req.voiceCredits.toLocaleString()} Voice`);
  return parts.join(" + ") || "0";
}

export function loadChannelRates(): ConfigurableChannelRates {
  if (typeof window === "undefined") return DEFAULT_CHANNEL_RATES;
  try {
    const raw = window.localStorage.getItem(QUOTA_RATES_STORAGE_KEY);
    if (!raw) return DEFAULT_CHANNEL_RATES;
    const parsed = JSON.parse(raw);
    return {
      whatsappPerMessageInr: Number(parsed?.whatsappPerMessageInr) || DEFAULT_CHANNEL_RATES.whatsappPerMessageInr,
      smsPerMessageInr: Number(parsed?.smsPerMessageInr) || DEFAULT_CHANNEL_RATES.smsPerMessageInr,
      voicePerCallInr: Number(parsed?.voicePerCallInr) || DEFAULT_CHANNEL_RATES.voicePerCallInr,
    };
  } catch {
    return DEFAULT_CHANNEL_RATES;
  }
}

export function loadQuotaBalances(): QuotaBalances {
  if (typeof window === "undefined") return INITIAL_QUOTA_BALANCES;
  try {
    const raw = window.localStorage.getItem(QUOTA_BALANCES_STORAGE_KEY);
    if (!raw) return INITIAL_QUOTA_BALANCES;
    const parsed = JSON.parse(raw);
    return {
      whatsapp: Number(parsed?.whatsapp ?? INITIAL_QUOTA_BALANCES.whatsapp),
      sms: Number(parsed?.sms ?? INITIAL_QUOTA_BALANCES.sms),
      voice: Number(parsed?.voice ?? INITIAL_QUOTA_BALANCES.voice),
    };
  } catch {
    return INITIAL_QUOTA_BALANCES;
  }
}

export function saveQuotaBalances(balances: QuotaBalances): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTA_BALANCES_STORAGE_KEY, JSON.stringify(balances));
    window.dispatchEvent(new CustomEvent(QUOTA_UPDATED_EVENT));
  } catch {}
}

export function loadQuotaRequests(): QuotaRequestRecord[] {
  if (typeof window === "undefined") return SEED_QUOTA_REQUESTS;
  try {
    const raw = window.localStorage.getItem(QUOTA_REQUESTS_STORAGE_KEY);
    if (!raw) return SEED_QUOTA_REQUESTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_QUOTA_REQUESTS;
  } catch {
    return SEED_QUOTA_REQUESTS;
  }
}

export function saveQuotaRequests(list: QuotaRequestRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTA_REQUESTS_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(QUOTA_UPDATED_EVENT));
  } catch {}
}

export function submitCandidateQuotaRequest(params: {
  requestType: QuotaRequestRecord["requestType"];
  planOrChannelLabel: string;
  whatsappCredits: number;
  smsCredits: number;
  voiceCredits: number;
  estimatedAmountInr: number;
  remarks?: string;
  candidateName?: string;
  constituencyName?: string;
}): QuotaRequestRecord {
  const current = loadQuotaRequests();
  const nextNum = 104 + current.length;
  const created: QuotaRequestRecord = {
    id: `REQ-${nextNum}`,
    candidateName: params.candidateName || "Anand Shinde (Candidate)",
    constituencyName: params.constituencyName || "215 - Kasba Peth, Pune",
    requestType: params.requestType,
    planOrChannelLabel: params.planOrChannelLabel,
    whatsappCredits: params.whatsappCredits,
    smsCredits: params.smsCredits,
    voiceCredits: params.voiceCredits,
    estimatedAmountInr: params.estimatedAmountInr,
    remarks: params.remarks?.trim() || undefined,
    submittedAt: new Date().toLocaleString("en-IN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }),
    status: "PENDING_SUPER_ADMIN",
  };
  saveQuotaRequests([created, ...current]);
  return created;
}

export function approveQuotaRequestAsSuperAdmin(
  requestId: string,
  adminName = "Rajeev Deshmukh (Super Admin)"
): { request: QuotaRequestRecord; balances: QuotaBalances } | null {
  const list = loadQuotaRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target || target.status !== "PENDING_SUPER_ADMIN") return null;

  const nowStr = new Date().toLocaleString("en-IN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const updatedReq: QuotaRequestRecord = {
    ...target,
    status: "APPROVED_CREDITED",
    approvedBy: adminName,
    decisionAt: nowStr,
  };

  const curBalances = loadQuotaBalances();
  const nextBalances: QuotaBalances = {
    whatsapp: curBalances.whatsapp + target.whatsappCredits,
    sms: curBalances.sms + target.smsCredits,
    voice: curBalances.voice + target.voiceCredits,
  };

  // Atomic update of both status and balances
  saveQuotaBalances(nextBalances);
  saveQuotaRequests(list.map((r) => (r.id === requestId ? updatedReq : r)));
  return { request: updatedReq, balances: nextBalances };
}

export function rejectQuotaRequestAsSuperAdmin(
  requestId: string,
  reason: string,
  adminName = "Rajeev Deshmukh (Super Admin)"
): QuotaRequestRecord | null {
  const list = loadQuotaRequests();
  const target = list.find((r) => r.id === requestId);
  if (!target || target.status !== "PENDING_SUPER_ADMIN") return null;

  const nowStr = new Date().toLocaleString("en-IN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const updatedReq: QuotaRequestRecord = {
    ...target,
    status: "REJECTED",
    approvedBy: adminName,
    decisionAt: nowStr,
    rejectionReason: reason.trim() || "Rejected by Super Admin",
  };

  saveQuotaRequests(list.map((r) => (r.id === requestId ? updatedReq : r)));
  return updatedReq;
}
