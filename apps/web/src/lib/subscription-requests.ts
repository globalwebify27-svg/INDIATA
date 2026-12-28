"use client";

export type SubscriptionRequestStatus = "PENDING" | "ACTIVE" | "DECLINED";
export type SubscriptionModuleChoice = "ELECTION" | "OFFICE";

export const ELECTION_TYPE_OPTIONS = [
  "Lok Sabha General Elections",
  "Vidhan Sabha Assembly Elections",
  "Municipal Corporation / Civic Elections",
  "Zilla Parishad / Panchayat Samiti",
] as const;

export const STATE_UT_OPTIONS = [
  "Maharashtra",
  "Gujarat",
  "Karnataka",
  "Uttar Pradesh",
  "Madhya Pradesh",
  "Rajasthan",
] as const;

export const CONSTITUENCY_BY_STATE_AND_ELECTION: Record<
  string,
  Record<string, string[]>
> = {
  Maharashtra: {
    "Lok Sabha General Elections": [
      "34 - Pune Parliamentary Constituency",
      "33 - Maval Parliamentary Constituency",
      "35 - Baramati Parliamentary Constituency",
      "31 - Mumbai North Central Parliamentary",
      "10 - Nagpur Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "215 - Kasba Peth Assembly",
      "210 - Kothrud Assembly",
      "212 - Parvati Assembly",
      "208 - Vadgaon Sheri Assembly",
      "214 - Pune Cantonment Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "PMC Ward 14 - Deccan / Erandwane",
      "PMC Ward 15 - Kasba Peth / Somwar Peth",
      "PMC Ward 24 - Kothrud Depot",
      "PCMC Ward 08 - Nigdi Pradhikaran",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Pune ZP - Haveli East Circle",
      "Pune ZP - Mulshi Valley Circle",
      "Satara ZP - Koregaon Circle",
    ],
  },
  Gujarat: {
    "Lok Sabha General Elections": [
      "06 - Gandhinagar Parliamentary Constituency",
      "07 - Ahmedabad East Parliamentary",
      "24 - Surat Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "45 - Ghatlodia Assembly",
      "41 - Ellisbridge Assembly",
      "165 - Majura Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "AMC Ward 12 - Navrangpura",
      "SMC Ward 05 - Athwa",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Ahmedabad ZP - Sanand Circle",
      "Surat ZP - Olpad Circle",
    ],
  },
  Karnataka: {
    "Lok Sabha General Elections": [
      "26 - Bengaluru South Parliamentary",
      "24 - Bengaluru North Parliamentary",
      "21 - Mysuru Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "173 - Jayanagar Assembly",
      "172 - B.T.M. Layout Assembly",
      "160 - Sarvagnanagar Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "BBMP Ward 153 - Jayanagar",
      "BBMP Ward 142 - Malleswaram",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Bengaluru Rural ZP - Devanahalli Circle",
    ],
  },
  "Uttar Pradesh": {
    "Lok Sabha General Elections": [
      "35 - Lucknow Parliamentary Constituency",
      "77 - Varanasi Parliamentary Constituency",
      "11 - Ghaziabad Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "171 - Lucknow West Assembly",
      "174 - Lucknow Central Assembly",
      "390 - Varanasi Cantt Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "LMC Ward 18 - Gomti Nagar",
      "VMC Ward 04 - Dashashwamedh",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Lucknow ZP - Malihabad Circle",
    ],
  },
  "Madhya Pradesh": {
    "Lok Sabha General Elections": [
      "19 - Bhopal Parliamentary Constituency",
      "26 - Indore Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "152 - Bhopal Madhya Assembly",
      "206 - Indore-3 Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "BMC Ward 22 - Arera Colony",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Bhopal ZP - Berasia Circle",
    ],
  },
  Rajasthan: {
    "Lok Sabha General Elections": [
      "07 - Jaipur Parliamentary Constituency",
      "16 - Jodhpur Parliamentary Constituency",
    ],
    "Vidhan Sabha Assembly Elections": [
      "52 - Hawa Mahal Assembly",
      "53 - Vidyadhar Nagar Assembly",
    ],
    "Municipal Corporation / Civic Elections": [
      "JMC Heritage Ward 10 - Johari Bazar",
    ],
    "Zilla Parishad / Panchayat Samiti": [
      "Jaipur ZP - Amer Circle",
    ],
  },
};

export function getConstituenciesForSelection(
  state: string,
  electionType: string,
): string[] {
  if (!state || !electionType) return [];
  return CONSTITUENCY_BY_STATE_AND_ELECTION[state]?.[electionType] ?? [];
}

export interface SubscriptionRequestRecord {
  id: string;
  referenceId: string;
  candidateName: string;
  partyName: string;
  state: string;
  electionType: string;
  constituency: string;
  module: SubscriptionModuleChoice;
  planName: string;
  durationLabel: string;
  durationMonths?: number;
  hasAiMode: boolean;
  distributorId?: string;
  distributorName?: string;
  referralCode?: string;
  status: SubscriptionRequestStatus;
  submittedAt: string;
  reviewedBy?: string;
  decisionAt?: string;
  decisionReason?: string;
}

export interface PartnerStoreConfig {
  storeBaseUrl: string;
  evmDemoUrl: string;
  voterKioskUrl: string;
  merchandiseUrl: string;
  printerOrderPhone: string;
  updatedBy?: string;
  updatedAt?: string;
}

export const SUBSCRIPTION_REQUESTS_KEY = "rajtantra_subscription_requests_v1";
export const PARTNER_STORE_CONFIG_KEY = "rajtantra_partner_store_config_v1";
export const SUBSCRIPTION_UPDATED_EVENT = "rajtantra:subscription-updated";

export const DEFAULT_PARTNER_STORE_CONFIG: PartnerStoreConfig = {
  storeBaseUrl: "https://store.indiata.app",
  evmDemoUrl: "https://store.indiata.app/products/evm-demo-machine",
  voterKioskUrl: "https://store.indiata.app/products/voter-search-kiosk",
  merchandiseUrl: "https://store.indiata.app/products/campaign-merchandise-kits",
  printerOrderPhone: "+91 98220 99000",
  updatedBy: "Super Admin System Default",
  updatedAt: "2026-12-08",
};

export const SEED_SUBSCRIPTION_REQUESTS: SubscriptionRequestRecord[] = [
  {
    id: "subreq-1",
    referenceId: "REQ-IND-2026-884",
    candidateName: "Adv. Vikram Patil",
    partyName: "Rashtriya Vikas Morcha",
    state: "Maharashtra",
    electionType: "Lok Sabha General Elections",
    constituency: "34 - Pune Parliamentary Constituency",
    module: "ELECTION",
    planName: "Election Module with AI Mode",
    durationLabel: "Active until Election End Date + 15 Days",
    hasAiMode: true,
    distributorId: "DIS-101",
    distributorName: "MahaMedia Political Solutions Pvt Ltd",
    referralCode: "DIST-MH-101",
    status: "PENDING",
    submittedAt: "08 Dec 2026, 04:30 PM",
  },
  {
    id: "subreq-2",
    referenceId: "REQ-IND-2026-879",
    candidateName: "Sunita R. Deshmukh",
    partyName: "Lokseva Aghadi",
    state: "Maharashtra",
    electionType: "Vidhan Sabha Assembly Elections",
    constituency: "215 - Kasba Peth Assembly",
    module: "OFFICE",
    planName: "Office – 12 Months with AI Mode",
    durationLabel: "12 Months Annual Access",
    durationMonths: 12,
    hasAiMode: true,
    distributorId: "DIS-101",
    distributorName: "MahaMedia Political Solutions Pvt Ltd",
    referralCode: "DIST-MH-101",
    status: "ACTIVE",
    submittedAt: "05 Dec 2026, 11:15 AM",
    reviewedBy: "Rajeev Deshmukh (Super Admin)",
    decisionAt: "05 Dec 2026, 01:40 PM",
  },
  {
    id: "subreq-3",
    referenceId: "REQ-IND-2026-871",
    candidateName: "Mahesh K. Sharma",
    partyName: "Independent Forum",
    state: "Uttar Pradesh",
    electionType: "Vidhan Sabha Assembly Elections",
    constituency: "171 - Lucknow West Assembly",
    module: "OFFICE",
    planName: "Office – 1 Month without AI Mode",
    durationLabel: "1 Month Access",
    durationMonths: 1,
    hasAiMode: false,
    status: "PENDING",
    submittedAt: "04 Dec 2026, 06:05 PM",
  },
];

function emitSubscriptionUpdate(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SUBSCRIPTION_UPDATED_EVENT));
  }
}

export function loadSubscriptionRequests(): SubscriptionRequestRecord[] {
  if (typeof window === "undefined") return SEED_SUBSCRIPTION_REQUESTS;
  try {
    const raw = window.localStorage.getItem(SUBSCRIPTION_REQUESTS_KEY);
    if (!raw) return SEED_SUBSCRIPTION_REQUESTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return SEED_SUBSCRIPTION_REQUESTS;
  } catch {
    return SEED_SUBSCRIPTION_REQUESTS;
  }
}

export function saveSubscriptionRequests(list: SubscriptionRequestRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SUBSCRIPTION_REQUESTS_KEY, JSON.stringify(list));
    emitSubscriptionUpdate();
  } catch {
    // ignore storage quota errors
  }
}

export function submitCandidateSubscriptionRequest(input: {
  candidateName: string;
  partyName: string;
  state: string;
  electionType: string;
  constituency: string;
  module: SubscriptionModuleChoice;
  planName: string;
  durationLabel: string;
  durationMonths?: number;
  hasAiMode: boolean;
  distributorId?: string;
  distributorName?: string;
  referralCode?: string;
}): SubscriptionRequestRecord {
  const existing = loadSubscriptionRequests();
  const year = new Date().getFullYear();
  const referenceId = `REQ-IND-${year}-${Math.floor(100 + Math.random() * 900)}`;
  const nowStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const record: SubscriptionRequestRecord = {
    id: `subreq-${Date.now()}`,
    referenceId,
    candidateName: input.candidateName.trim(),
    partyName: input.partyName.trim(),
    state: input.state,
    electionType: input.electionType,
    constituency: input.constituency,
    module: input.module,
    planName: input.planName,
    durationLabel: input.durationLabel,
    durationMonths: input.durationMonths,
    hasAiMode: input.hasAiMode,
    distributorId: input.distributorId,
    distributorName: input.distributorName,
    referralCode: input.referralCode,
    status: "PENDING",
    submittedAt: nowStr,
  };

  saveSubscriptionRequests([record, ...existing]);
  return record;
}

export function decideSubscriptionRequestAsSuperAdmin(
  requestId: string,
  decision: "APPROVE" | "DECLINE",
  adminName = "Rajeev Deshmukh (Super Admin)",
  reason?: string,
): SubscriptionRequestRecord | null {
  const list = loadSubscriptionRequests();
  const target = list.find((r) => r.id === requestId || r.referenceId === requestId);
  if (!target) return null;

  const nowStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const updated: SubscriptionRequestRecord = {
    ...target,
    status: decision === "APPROVE" ? "ACTIVE" : "DECLINED",
    reviewedBy: adminName,
    decisionAt: nowStr,
    decisionReason:
      decision === "DECLINE"
        ? reason?.trim() || "Declined by Super Admin Desk"
        : undefined,
  };

  saveSubscriptionRequests(
    list.map((r) => (r.id === target.id ? updated : r)),
  );
  return updated;
}

export function loadPartnerStoreConfig(): PartnerStoreConfig {
  if (typeof window === "undefined") return DEFAULT_PARTNER_STORE_CONFIG;
  try {
    const raw = window.localStorage.getItem(PARTNER_STORE_CONFIG_KEY);
    if (!raw) return DEFAULT_PARTNER_STORE_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PARTNER_STORE_CONFIG,
      ...(parsed && typeof parsed === "object" ? parsed : {}),
    };
  } catch {
    return DEFAULT_PARTNER_STORE_CONFIG;
  }
}

export function savePartnerStoreConfig(config: PartnerStoreConfig): PartnerStoreConfig {
  const next: PartnerStoreConfig = {
    ...DEFAULT_PARTNER_STORE_CONFIG,
    ...config,
    updatedAt: new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PARTNER_STORE_CONFIG_KEY, JSON.stringify(next));
      emitSubscriptionUpdate();
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}
