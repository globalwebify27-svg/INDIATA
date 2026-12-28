"use client";

export type AuditSourceCategory =
  | "CANDIDATE_PORTAL"
  | "KARYAKARTA_APP"
  | "CAMPAIGN_SETTINGS"
  | "DATA_ROLL_SYNC";

export type AuditActionType =
  | "VOTER_PROFILE_SURVEY"
  | "VOTER_SLIP_WHATSAPP"
  | "KARYAKARTA_PROVISION_EDIT"
  | "MASTER_FILTER_CHANGE"
  | "CAMPAIGN_BROADCAST"
  | "DATA_EXPORT_REPORT"
  | "ELECTION_LIVE_POLLING"
  | "OFFICE_GRIEVANCE"
  | "LOGIN_SECURITY";

export type AuditFeedTag = "SLIP" | "OFFICE" | "SURVEY" | "CAMPAIGN" | "BLO" | "CADRE" | "SYSTEM";

export interface AuditEventRecord {
  id: string;
  timestamp: string; // Original action timestamp
  syncedAt?: string; // Successful DB sync & merge timestamp (mandatory for synced Karyakarta App ops)
  syncStatus: "SYNCED" | "PENDING_SYNC";
  dbMerged: boolean;
  sourceCategory: AuditSourceCategory;
  auditType?: AuditActionType;
  actor: string;
  role: string;
  module: string;
  action: string;
  operationDescription: string;
  relatedRecord: string;
  beforeAfter?: {
    field: string;
    before: string;
    after: string;
  }[];
  ipAddress: string;
  device: string;
  outcome: "SUCCESS" | "FAILED" | "WARNING";
  details: string;
  feedTag?: AuditFeedTag;
  feedLocation?: string;
}

export const AUDIT_LOGS_STORAGE_KEY = "rajtantra_audit_logs_v2";
export const LEGACY_AUDIT_LOGS_STORAGE_KEY = "rajtantra_audit_logs";

export const SEED_SYNCED_AUDIT_LOGS: AuditEventRecord[] = [
  {
    id: "aud-1095",
    timestamp: "2024-04-18 11:02:18",
    syncedAt: "2024-04-18 11:04:05",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "KARYAKARTA_APP",
    actor: "Pooja Jadhav",
    role: "KARYAKARTA",
    module: "Live Field Map",
    action: "DELIVER_VOTER_SLIPS",
    operationDescription: "Delivered 8 voter information slips and updated booth slip status",
    relatedRecord: "Booth #101 (Navbharat High School)",
    beforeAfter: [
      { field: "Voter Slip Status", before: "PRINTED (0 delivered)", after: "DELIVERED (8 households)" },
      { field: "Booth #101 Coverage", before: "71.4%", after: "72.8%" },
    ],
    ipAddress: "106.213.14.77 (Airtel 4G)",
    device: "INDIATA Karyakarta App v2.4",
    outcome: "SUCCESS",
    details:
      "Delivered 8 physical & digital voter slips across Lane 2 and merged field confirmation into master database.",
    feedTag: "SLIP",
    feedLocation: "Booth 101 Navbharat High School",
  },
  {
    id: "aud-1094",
    timestamp: "2024-04-18 10:55:40",
    syncedAt: "2024-04-18 10:55:40",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "CANDIDATE_PORTAL",
    actor: "Office Reception (Sanjay Shinde)",
    role: "CANDIDATE_OFFICE",
    module: "Office & Issues",
    action: "CREATE_OFFICE_TICKET",
    operationDescription: "Registered grievance #TKT-9210 (Water Supply)",
    relatedRecord: "Ticket #TKT-9210 (Narayan Govind Joshi)",
    beforeAfter: [
      { field: "Ticket Status", before: "NONE", after: "OPEN (Priority: HIGH)" },
      { field: "Recorded By", before: "Unassigned", after: "Sachin Babar (Prabhaag Incharge)" },
    ],
    ipAddress: "192.168.1.112 (Office Desk)",
    device: "Chrome / Windows 11",
    outcome: "SUCCESS",
    details:
      "Logged citizen water pipeline pressure grievance at Dahanukar Colony Lane 3 and linked Voter ID MH34091104.",
    feedTag: "OFFICE",
    feedLocation: "Dahanukar Colony Lane 3",
  },
  {
    id: "aud-1093",
    timestamp: "2024-04-18 10:48:11",
    syncedAt: "2024-04-18 10:50:22",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "KARYAKARTA_APP",
    actor: "Ganesh Patil",
    role: "KARYAKARTA",
    module: "Total Voters",
    action: "SYNC_HOUSEHOLD_SURVEY",
    operationDescription: "Logged new household survey (Supporter classified)",
    relatedRecord: "Voter #MH34089211 (Sunita Ramesh Deshmukh)",
    beforeAfter: [
      { field: "Classification", before: "LEANING_SUPPORTER", after: "STRONG_SUPPORTER" },
      { field: "Doorstep Visited", before: "false", after: "true" },
    ],
    ipAddress: "157.34.89.210 (Jio 5G)",
    device: "INDIATA Karyakarta App v2.4",
    outcome: "SUCCESS",
    details:
      "Household survey collected offline at 10:48:11 and merged into Candidate master database at 10:50:22.",
    feedTag: "SURVEY",
    feedLocation: "Booth 102 Kothrud Depot",
  },
  {
    id: "aud-1092",
    timestamp: "2024-04-18 10:42:15",
    syncedAt: "2024-04-18 10:42:15",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "DATA_ROLL_SYNC",
    actor: "Adv. Vikram Patil (Candidate)",
    role: "CANDIDATE_ADMIN",
    module: "Total Voters",
    action: "EXPORT_VOTER_LIST_CSV",
    operationDescription: "Exported verified voter roll CSV for Booth #101",
    relatedRecord: "Booth #101 (Navbharat High School)",
    beforeAfter: [
      { field: "Exported Records", before: "0", after: "1,142 verified electors" },
    ],
    ipAddress: "192.168.1.105 (Pune)",
    device: "Chrome / Windows 11",
    outcome: "SUCCESS",
    details: "Exported CSV containing 1,142 verified voter records for field printing.",
    feedTag: "BLO",
    feedLocation: "Booth 101 Electoral Table",
  },
  {
    id: "aud-1091",
    timestamp: "2024-04-18 09:30:00",
    syncedAt: "2024-04-18 09:30:00",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "CAMPAIGN_SETTINGS",
    actor: "Anand Shinde (Candidate)",
    role: "CANDIDATE_ADMIN",
    module: "Profile & Party Settings",
    action: "UPDATE_PORTAL_SETTINGS",
    operationDescription: "Updated Candidate Profile & Campaign Broadcast sender signature",
    relatedRecord: "Candidate Profile #ORG-PUNE-34",
    beforeAfter: [
      { field: "War Room Helpline", before: "+91 20 2544 1000", after: "+91 20 2544 1122" },
      { field: "DLT Sender Header", before: "INDIATA", after: "SHINDE" },
    ],
    ipAddress: "192.168.1.105 (Pune)",
    device: "Chrome / Windows 11",
    outcome: "SUCCESS",
    details: "Modified candidate office helpline and verified DLT WhatsApp/SMS header configuration.",
  },
  {
    id: "aud-1090",
    timestamp: "2024-04-18 09:12:44",
    syncedAt: "2024-04-18 09:12:44",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "CAMPAIGN_SETTINGS",
    actor: "Dr. Sameer Deshpande (War Room Head)",
    role: "WAR_ROOM_HEAD",
    module: "Campaign Control",
    action: "DISPATCH_CAMPAIGN_BROADCAST",
    operationDescription: "WhatsApp Campaign CMP-01 dispatched (4,500 voter slips)",
    relatedRecord: "CMP-01 (Voter Slip Broadcast)",
    beforeAfter: [
      { field: "Campaign Status", before: "SCHEDULED", after: "COMPLETED (96% delivered)" },
    ],
    ipAddress: "192.168.1.120 (War Room Server)",
    device: "Firefox / Ubuntu 22.04",
    outcome: "SUCCESS",
    details: "Initiated 4,500 WhatsApp message dispatches with dynamic voter slip payload.",
    feedTag: "CAMPAIGN",
    feedLocation: "Ward 12 Broadcast Node",
  },
  {
    id: "aud-1089",
    timestamp: "2024-04-18 08:35:10",
    syncedAt: "2024-04-18 08:38:02",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "KARYAKARTA_APP",
    actor: "Ramesh M. More",
    role: "KARYAKARTA",
    module: "Users & Karyakarta",
    action: "UPDATE_MOBILE_RECORD",
    operationDescription: "Updated voter mobile & marked doorstep visit complete",
    relatedRecord: "Voter #MH34015670 (Prashant Kamble)",
    beforeAfter: [
      { field: "Mobile Number", before: "Not Recorded", after: "+91 97645 22019" },
      { field: "Visited", before: "false", after: "true" },
    ],
    ipAddress: "157.34.89.210 (Jio 5G)",
    device: "INDIATA Karyakarta App v2.4",
    outcome: "SUCCESS",
    details: "Mobile contact updated on mobile app at 08:35:10 and successfully merged at 08:38:02.",
    feedTag: "CADRE",
    feedLocation: "Booth 103 Desk",
  },
  {
    id: "aud-1088",
    timestamp: "2024-04-17 19:40:02",
    syncedAt: "2024-04-17 19:40:02",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "DATA_ROLL_SYNC",
    actor: "Sanjay Kulkarni (BLO Coordinator)",
    role: "BLO_COORDINATOR",
    module: "BLO Information",
    action: "BULK_ROLL_IMPORT",
    operationDescription: "ECI electoral roll amendment imported & merged (14 additions)",
    relatedRecord: "Booth #101 Electoral Roll Merge",
    beforeAfter: [
      { field: "Booth #101 Total Electors", before: "1,128", after: "1,142 (+14 added)" },
    ],
    ipAddress: "192.168.1.140 (War Room Desk)",
    device: "Chrome / Windows 11",
    outcome: "SUCCESS",
    details: "Merged verified ECI supplementary additions list into Candidate master database.",
    feedTag: "BLO",
    feedLocation: "Booth 101 Electoral Table",
  },
  {
    id: "aud-1087",
    timestamp: "2024-04-17 17:15:33",
    syncedAt: "2024-04-17 17:15:33",
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "CANDIDATE_PORTAL",
    actor: "Mahesh Thorat",
    role: "DATA_OPERATOR",
    module: "Total Voters",
    action: "BULK_DELETE_ATTEMPT",
    operationDescription: "Blocked unauthorized bulk voter deletion attempt",
    relatedRecord: "Booth #108 Roll",
    beforeAfter: [
      { field: "Booth #108 Voter Count", before: "980", after: "980 (Unchanged - Blocked)" },
    ],
    ipAddress: "192.168.1.189",
    device: "Chrome / Windows 10",
    outcome: "FAILED",
    details: "Unauthorized bulk deletion rejected by role policy. Alert flagged to Candidate Admin.",
  },
];

// Unsynced offline Karyakarta App entries held strictly outside Candidate visibility until DB sync & merge completes
export const INITIAL_PENDING_KARYAKARTA_QUEUE: AuditEventRecord[] = [
  {
    id: "aud-pending-201",
    timestamp: "2024-04-18 11:18:09",
    syncStatus: "PENDING_SYNC",
    dbMerged: false,
    sourceCategory: "KARYAKARTA_APP",
    actor: "Vikas M. Patil",
    role: "KARYAKARTA",
    module: "Total Voters",
    action: "OFFLINE_VOTER_UPDATE",
    operationDescription: "Updated voter mobile & marked 3 households visited (offline mode)",
    relatedRecord: "Booth #101 Household Cluster #14",
    beforeAfter: [
      { field: "Booth #101 Visited Count", before: "412", after: "415 (+3)" },
      { field: "Sync State", before: "Local SQLite Queue", after: "Merged in Master DB" },
    ],
    ipAddress: "Mobile Offline Buffer",
    device: "INDIATA Karyakarta App v2.4",
    outcome: "SUCCESS",
    details:
      "Recorded offline on field device at 11:18:09; hidden from Candidate Audit Log & Recent Activity Feed until synced and merged with master database.",
    feedTag: "SURVEY",
    feedLocation: "Booth 101 Ideal Colony",
  },
  {
    id: "aud-pending-202",
    timestamp: "2024-04-18 11:22:41",
    syncStatus: "PENDING_SYNC",
    dbMerged: false,
    sourceCategory: "KARYAKARTA_APP",
    actor: "Sachin Babar",
    role: "KARYAKARTA",
    module: "Live Field Map",
    action: "OFFLINE_SLIP_DELIVERY",
    operationDescription: "Recorded 12 voter slip deliveries pending field DB upload",
    relatedRecord: "Booth #102 Dahanukar Colony",
    beforeAfter: [
      { field: "Slips Delivered (Booth #102)", before: "284", after: "296 (+12)" },
    ],
    ipAddress: "Mobile Offline Buffer",
    device: "INDIATA Karyakarta App v2.4",
    outcome: "SUCCESS",
    details:
      "Queued locally on Karyakarta app at 11:22:41; becomes visible to Candidate only after database sync & merge succeeds.",
    feedTag: "SLIP",
    feedLocation: "Booth 102 Dahanukar Colony",
  },
];

export const PENDING_SYNC_STORAGE_KEY = "rajtantra_pending_karyakarta_sync_v2";

function normalizeLegacyAuditEntry(raw: any): AuditEventRecord {
  const isKaryakarta =
    String(raw?.role || "").toUpperCase().includes("KARYAKARTA") ||
    String(raw?.sourceCategory || "") === "KARYAKARTA_APP";
  const category: AuditSourceCategory =
    raw?.sourceCategory ||
    (isKaryakarta
      ? "KARYAKARTA_APP"
      : raw?.module === "Campaign Control" || raw?.module === "Live Polling"
      ? "CAMPAIGN_SETTINGS"
      : "CANDIDATE_PORTAL");

  return {
    id: String(raw?.id || `aud-${Date.now()}`),
    timestamp: String(raw?.timestamp || ""),
    syncedAt: raw?.syncedAt || (!isKaryakarta ? String(raw?.timestamp || "") : undefined),
    syncStatus: raw?.syncStatus || (isKaryakarta && !raw?.syncedAt ? "PENDING_SYNC" : "SYNCED"),
    dbMerged: raw?.dbMerged !== undefined ? Boolean(raw.dbMerged) : !isKaryakarta || Boolean(raw?.syncedAt),
    sourceCategory: category,
    auditType: raw?.auditType || inferAuditType(raw?.action, raw?.module),
    actor: String(raw?.actor || "System"),
    role: String(raw?.role || "CANDIDATE_ADMIN"),
    module: String(raw?.module || "Candidate Portal"),
    action: String(raw?.action || "SYSTEM_EVENT"),
    operationDescription: String(raw?.operationDescription || raw?.details || raw?.action || "Operation logged"),
    relatedRecord: String(raw?.relatedRecord || "-"),
    beforeAfter: Array.isArray(raw?.beforeAfter) ? raw.beforeAfter : undefined,
    ipAddress: String(raw?.ipAddress || "Web Portal Session"),
    device: String(raw?.device || "Candidate Portal"),
    outcome: (raw?.outcome === "FAILED" || raw?.outcome === "WARNING" ? raw.outcome : "SUCCESS"),
    details: String(raw?.details || ""),
    feedTag: raw?.feedTag || (raw?.module === "Office & Issues" ? "OFFICE" : "SYSTEM"),
    feedLocation: raw?.feedLocation || raw?.relatedRecord,
  };
}

export function inferAuditType(action?: string, moduleName?: string): AuditActionType {
  const a = String(action || "").toUpperCase();
  const m = String(moduleName || "").toUpperCase();
  if (a.includes("SLIP") || a.includes("WHATSAPP_SLIP")) return "VOTER_SLIP_WHATSAPP";
  if (a.includes("FILTER") || m.includes("FILTER")) return "MASTER_FILTER_CHANGE";
  if (a.includes("KARYAKARTA") || a.includes("USER") || m.includes("KARYAKARTA") || m.includes("USER")) {
    return "KARYAKARTA_PROVISION_EDIT";
  }
  if (a.includes("EXPORT") || a.includes("ROLL") || a.includes("IMPORT") || m.includes("REPORT")) {
    return "DATA_EXPORT_REPORT";
  }
  if (a.includes("CAMPAIGN") || a.includes("QUOTA") || m.includes("CAMPAIGN")) return "CAMPAIGN_BROADCAST";
  if (a.includes("TURNOUT") || a.includes("VOTED") || m.includes("POLLING")) return "ELECTION_LIVE_POLLING";
  if (a.includes("TICKET") || m.includes("OFFICE")) return "OFFICE_GRIEVANCE";
  if (a.includes("DELETE_ATTEMPT") || a.includes("LOGIN") || a.includes("SECURITY") || a.includes("STATUS")) {
    return "LOGIN_SECURITY";
  }
  return "VOTER_PROFILE_SURVEY";
}

export function appendCandidateAuditEvent(params: {
  actor?: string;
  role?: string;
  module: string;
  action: string;
  operationDescription: string;
  relatedRecord: string;
  auditType: AuditActionType;
  sourceCategory?: AuditSourceCategory;
  beforeAfter?: { field: string; before: string; after: string }[];
  outcome?: "SUCCESS" | "FAILED" | "WARNING";
  details: string;
  feedTag?: AuditFeedTag;
  feedLocation?: string;
  isKaryakartaAppUnsynced?: boolean;
}): AuditEventRecord {
  const nowIso = new Date().toISOString().replace("T", " ").slice(0, 19);
  const unsyncedKaryakarta = Boolean(params.isKaryakartaAppUnsynced);

  const entry: AuditEventRecord = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: nowIso,
    syncedAt: unsyncedKaryakarta ? undefined : nowIso,
    syncStatus: unsyncedKaryakarta ? "PENDING_SYNC" : "SYNCED",
    dbMerged: !unsyncedKaryakarta,
    sourceCategory:
      params.sourceCategory || (unsyncedKaryakarta ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL"),
    auditType: params.auditType,
    actor: params.actor || "Anand Shinde (Candidate)",
    role: params.role || "CANDIDATE_ADMIN",
    module: params.module,
    action: params.action,
    operationDescription: params.operationDescription,
    relatedRecord: params.relatedRecord,
    beforeAfter: params.beforeAfter,
    ipAddress: unsyncedKaryakarta ? "Mobile Offline Buffer" : "192.168.1.105 (Pune)",
    device: unsyncedKaryakarta ? "INDIATA Karyakarta App v2.4" : "Candidate Web Portal",
    outcome: params.outcome || "SUCCESS",
    details: params.details,
    feedTag: params.feedTag || "SYSTEM",
    feedLocation: params.feedLocation || params.relatedRecord,
  };

  if (typeof window !== "undefined") {
    try {
      if (unsyncedKaryakarta) {
        const pendingRaw = window.localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
        const pending: AuditEventRecord[] = pendingRaw
          ? JSON.parse(pendingRaw)
          : INITIAL_PENDING_KARYAKARTA_QUEUE;
        window.localStorage.setItem(
          PENDING_SYNC_STORAGE_KEY,
          JSON.stringify([entry, ...(Array.isArray(pending) ? pending : [])])
        );
      } else {
        const curRaw = window.localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
        const cur: AuditEventRecord[] = curRaw ? JSON.parse(curRaw) : [];
        window.localStorage.setItem(
          AUDIT_LOGS_STORAGE_KEY,
          JSON.stringify([entry, ...(Array.isArray(cur) ? cur : [])])
        );
      }
      window.dispatchEvent(new CustomEvent("rajtantra:audit-updated"));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  return entry;
}

/**
 * Critical Visibility Gate:
 * Karyakarta App activities are visible to the Candidate ONLY after their updated
 * database has been successfully synced and merged with the Candidate's master DB.
 */
export function isVisibleToCandidateAudit(entry: AuditEventRecord): boolean {
  if (entry.sourceCategory === "KARYAKARTA_APP") {
    return entry.syncStatus === "SYNCED" && entry.dbMerged === true && Boolean(entry.syncedAt);
  }
  return entry.syncStatus === "SYNCED" && entry.dbMerged === true;
}

export function loadSyncedCandidateAuditLogs(): AuditEventRecord[] {
  if (typeof window === "undefined") {
    return SEED_SYNCED_AUDIT_LOGS.filter(isVisibleToCandidateAudit);
  }

  let storedV2: AuditEventRecord[] = [];
  let legacyOfficeLogs: AuditEventRecord[] = [];

  try {
    const rawV2 = window.localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) storedV2 = parsed.map(normalizeLegacyAuditEntry);
    }
  } catch {
    storedV2 = [];
  }

  try {
    const rawLegacy = window.localStorage.getItem(LEGACY_AUDIT_LOGS_STORAGE_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy);
      if (Array.isArray(parsed)) legacyOfficeLogs = parsed.map(normalizeLegacyAuditEntry);
    }
  } catch {
    legacyOfficeLogs = [];
  }

  const combined = [...legacyOfficeLogs, ...storedV2, ...SEED_SYNCED_AUDIT_LOGS];
  const seen = new Set<string>();
  const deduped: AuditEventRecord[] = [];
  for (const item of combined) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    if (isVisibleToCandidateAudit(item)) {
      deduped.push(item);
    }
  }

  return deduped;
}

export function loadPendingKaryakartaSyncQueue(): AuditEventRecord[] {
  if (typeof window === "undefined") return INITIAL_PENDING_KARYAKARTA_QUEUE;
  try {
    const raw = window.localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
    if (raw === null) return INITIAL_PENDING_KARYAKARTA_QUEUE;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeLegacyAuditEntry) : [];
  } catch {
    return INITIAL_PENDING_KARYAKARTA_QUEUE;
  }
}

export function syncAndMergePendingKaryakartaQueue(): {
  mergedCount: number;
  updatedLogs: AuditEventRecord[];
} {
  const pending = loadPendingKaryakartaSyncQueue();
  if (pending.length === 0) {
    return { mergedCount: 0, updatedLogs: loadSyncedCandidateAuditLogs() };
  }

  const syncTimestamp = new Date().toISOString().replace("T", " ").slice(0, 19);
  const newlyMerged: AuditEventRecord[] = pending.map((item) => ({
    ...item,
    syncStatus: "SYNCED",
    dbMerged: true,
    syncedAt: syncTimestamp,
  }));

  const dbSyncAuditEntry: AuditEventRecord = {
    id: `aud-sync-${Date.now()}`,
    timestamp: syncTimestamp,
    syncedAt: syncTimestamp,
    syncStatus: "SYNCED",
    dbMerged: true,
    sourceCategory: "DATA_ROLL_SYNC",
    actor: "Candidate Master Sync Engine",
    role: "SYSTEM_SYNC",
    module: "Data & Roll Syncs",
    action: "MERGE_KARYAKARTA_DB",
    operationDescription: `Synced & merged ${newlyMerged.length} Karyakarta app update(s) into master DB`,
    relatedRecord: `${newlyMerged.length} Field Sync Batches`,
    beforeAfter: [
      { field: "Pending Karyakarta Queue", before: `${newlyMerged.length} queued`, after: "0 queued (Merged)" },
    ],
    ipAddress: "Master Sync Worker",
    device: "INDIATA Cloud Sync",
    outcome: "SUCCESS",
    details: `Validated, synced, and merged ${newlyMerged.length} offline Karyakarta record update(s) into the Candidate master database.`,
    feedTag: "CADRE",
    feedLocation: "Master Database Sync",
  };

  if (typeof window !== "undefined") {
    try {
      const currentRaw = window.localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
      const currentStored: AuditEventRecord[] = currentRaw ? JSON.parse(currentRaw) : [];
      const nextStored = [dbSyncAuditEntry, ...newlyMerged, ...(Array.isArray(currentStored) ? currentStored : [])];
      window.localStorage.setItem(AUDIT_LOGS_STORAGE_KEY, JSON.stringify(nextStored));
      window.localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // Ignore storage failures cleanly
    }
  }

  return {
    mergedCount: newlyMerged.length,
    updatedLogs: loadSyncedCandidateAuditLogs(),
  };
}
