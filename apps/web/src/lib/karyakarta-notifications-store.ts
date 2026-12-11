"use client";

import {
  KaryakartaAppScreenShortcut,
  KaryakartaNotificationCategory,
  KaryakartaNotificationTargetMode,
  KaryakartaReceiptStatus,
} from "@rajtantra/common-types";

export interface ActiveKaryakartaRecipient {
  id: string;
  name: string;
  phone: string;
  prabhaag: string | null;
  assignedBooths: string[];
}

export interface SentKaryakartaNotificationItem {
  id: string;
  senderName: string;
  targetMode: KaryakartaNotificationTargetMode;
  targetSummary: string;
  category: KaryakartaNotificationCategory;
  title: string;
  message: string;
  screenShortcut: KaryakartaAppScreenShortcut;
  requireAcknowledgment: boolean;
  totalTargeted: number;
  deliveredCount: number;
  seenCount: number;
  acknowledgedCount: number;
  pendingCount: number;
  sentAt: string;
}

export interface KaryakartaReceiptRow {
  id: string;
  notificationId: string;
  recipientId: string;
  recipientName: string;
  recipientPhone: string;
  recipientBooths: string | null;
  status: KaryakartaReceiptStatus;
  deliveredAt: string | null;
  seenAt: string | null;
  acknowledgedAt: string | null;
}

export const CATEGORY_LABELS: Record<
  KaryakartaNotificationCategory,
  {
    label: string;
    shortLabel: string;
    description: string;
    pillClass: string;
  }
> = {
  [KaryakartaNotificationCategory.CANDIDATE_ORDER]: {
    label: "Candidate Order / Instruction",
    shortLabel: "Order / Instruction",
    description: "Urgent field directive or task assignment",
    pillClass:
      "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  [KaryakartaNotificationCategory.CAMPAIGN_ANNOUNCEMENT]: {
    label: "Campaign Announcement",
    shortLabel: "Campaign Announcement",
    description: "Rally, meeting, or schedule update",
    pillClass:
      "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  },
  [KaryakartaNotificationCategory.BOOTH_REMINDER]: {
    label: "Booth / Slip Reminder",
    shortLabel: "Booth / Slip Reminder",
    description: "Targeted reminder for voter slip delivery or polling-day turnout",
    pillClass:
      "bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800",
  },
};

export const SHORTCUT_LABELS: Record<KaryakartaAppScreenShortcut, string> = {
  [KaryakartaAppScreenShortcut.NONE]: "None (Message Only)",
  [KaryakartaAppScreenShortcut.VOTER_SLIP_DELIVERY]: "Open Voter Slip Delivery & Print",
  [KaryakartaAppScreenShortcut.FIELD_SURVEY_ENTRY]: "Open Field Survey Entry",
  [KaryakartaAppScreenShortcut.TOTAL_VOTERS_SEARCH]: "Open Total Voters & Search",
  [KaryakartaAppScreenShortcut.MARK_VOTED_COUNTER]: "Open Polling Day Mark Voted Counter",
};

export const TARGET_MODE_LABELS: Record<KaryakartaNotificationTargetMode, string> = {
  [KaryakartaNotificationTargetMode.ALL_ACTIVE]: "All My Karyakartas",
  [KaryakartaNotificationTargetMode.MULTI_SELECT]: "Multi-Select Karyakartas",
  [KaryakartaNotificationTargetMode.ONE_ON_ONE]: "One-on-One Karyakarta",
};

export const KARYAKARTA_NOTIFS_STORAGE_KEY = "rajtantra_karyakarta_notifications_v1";
export const KARYAKARTA_NOTIFS_EVENT = "rajtantra:karyakarta-notifications-changed";
export const KARYAKARTA_NOTIFS_OPEN_EVENT = "rajtantra:open-karyakarta-notifications";

export interface LocalNotificationEntry {
  notification: SentKaryakartaNotificationItem;
  senderPhotoUrl?: string | null;
  receipts: KaryakartaReceiptRow[];
}

export function loadLocalKaryakartaNotifications(): LocalNotificationEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KARYAKARTA_NOTIFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalKaryakartaNotification(entry: LocalNotificationEntry): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalKaryakartaNotifications();
    const updated = [entry, ...existing].slice(0, 100);
    window.localStorage.setItem(KARYAKARTA_NOTIFS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(KARYAKARTA_NOTIFS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export interface KaryakartaInboxItem {
  receiptId: string;
  notificationId: string;
  category: KaryakartaNotificationCategory;
  title: string;
  message: string;
  senderName: string;
  senderPhotoUrl?: string | null;
  screenShortcut: KaryakartaAppScreenShortcut;
  requireAcknowledgment: boolean;
  status: KaryakartaReceiptStatus;
  deliveredAt: string | null;
  seenAt: string | null;
  acknowledgedAt: string | null;
  sentAt: string;
}

export interface KaryakartaSystemNoticeItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: "SYNC" | "CACHE" | "GPS";
}

export const DEFAULT_KARYAKARTA_SYSTEM_UPDATES: KaryakartaSystemNoticeItem[] = [
  {
    id: "sys-1",
    title: "Offline SQLite Cache Synchronized",
    message: "Assigned booth voter rolls and recent survey tags synced cleanly with the Candidate database.",
    timestamp: "Today, 09:30 AM",
    type: "CACHE",
  },
  {
    id: "sys-2",
    title: "GPS Telemetry Verified",
    message: "Background booth boundary telemetry is active for Booth #101 - Kasba Peth.",
    timestamp: "Today, 08:45 AM",
    type: "GPS",
  },
  {
    id: "sys-3",
    title: "Master Filter Registry Updated",
    message: "Latest Welfare Schemes & Political Orientation options pulled from Candidate Portal.",
    timestamp: "Yesterday, 06:15 PM",
    type: "SYNC",
  },
];

export function getLocalInboxForKaryakarta(
  karyakartaId?: string,
  karyakartaPhone?: string,
): KaryakartaInboxItem[] {
  const entries = loadLocalKaryakartaNotifications();
  const cleanPhone = (karyakartaPhone || "").replace(/\D/g, "").slice(-10);
  const nowIso = new Date().toISOString();
  let mutated = false;

  const matchedItems: KaryakartaInboxItem[] = [];

  for (const entry of entries) {
    const r = entry.receipts.find((rcp) => {
      if (karyakartaId && rcp.recipientId === karyakartaId) return true;
      const rcpPhone = (rcp.recipientPhone || "").replace(/\D/g, "").slice(-10);
      if (cleanPhone && rcpPhone && rcpPhone === cleanPhone) return true;
      return false;
    });

    // Fallback: in seed preview when IDs differ, match broadcast ALL_ACTIVE items or seed IDs
    const fallbackReceipt =
      r ||
      (entry.notification.targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE
        ? entry.receipts[0]
        : undefined);

    if (!fallbackReceipt) continue;

    if (fallbackReceipt.status === KaryakartaReceiptStatus.PENDING) {
      fallbackReceipt.status = KaryakartaReceiptStatus.DELIVERED;
      fallbackReceipt.deliveredAt = fallbackReceipt.deliveredAt || nowIso;
      mutated = true;
    }

    matchedItems.push({
      receiptId: fallbackReceipt.id,
      notificationId: entry.notification.id,
      category: entry.notification.category,
      title: entry.notification.title,
      message: entry.notification.message,
      senderName: entry.notification.senderName,
      senderPhotoUrl: entry.senderPhotoUrl || null,
      screenShortcut: entry.notification.screenShortcut,
      requireAcknowledgment: entry.notification.requireAcknowledgment,
      status: fallbackReceipt.status,
      deliveredAt: fallbackReceipt.deliveredAt,
      seenAt: fallbackReceipt.seenAt,
      acknowledgedAt: fallbackReceipt.acknowledgedAt,
      sentAt: entry.notification.sentAt,
    });
  }

  if (mutated && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KARYAKARTA_NOTIFS_STORAGE_KEY, JSON.stringify(entries));
      window.dispatchEvent(new CustomEvent(KARYAKARTA_NOTIFS_EVENT));
    } catch {
      // Ignore
    }
  }

  return matchedItems;
}

export function updateLocalKaryakartaReceipt(
  receiptId: string,
  action: "seen" | "acknowledge",
): void {
  if (typeof window === "undefined") return;
  const entries = loadLocalKaryakartaNotifications();
  const nowIso = new Date().toISOString();
  let updated = false;

  for (const entry of entries) {
    const target = entry.receipts.find((r) => r.id === receiptId);
    if (!target) continue;
    target.deliveredAt = target.deliveredAt || nowIso;
    target.seenAt = target.seenAt || nowIso;
    if (action === "acknowledge") {
      target.acknowledgedAt = target.acknowledgedAt || nowIso;
      target.status = KaryakartaReceiptStatus.ACKNOWLEDGED;
    } else if (target.status !== KaryakartaReceiptStatus.ACKNOWLEDGED) {
      target.status = KaryakartaReceiptStatus.SEEN;
    }
    updated = true;
  }

  if (updated) {
    try {
      window.localStorage.setItem(KARYAKARTA_NOTIFS_STORAGE_KEY, JSON.stringify(entries));
      window.dispatchEvent(new CustomEvent(KARYAKARTA_NOTIFS_EVENT));
    } catch {
      // Ignore
    }
  }
}
