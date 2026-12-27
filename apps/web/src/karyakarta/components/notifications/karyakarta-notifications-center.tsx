"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Wifi,
  X,
} from "lucide-react";
import {
  KaryakartaAppScreenShortcut,
  KaryakartaReceiptStatus,
} from "@rajtantra/common-types";
import { apiFetch } from "@/lib/api-client";
import {
  CATEGORY_LABELS,
  DEFAULT_KARYAKARTA_SYSTEM_UPDATES,
  KARYAKARTA_NOTIFS_EVENT,
  KARYAKARTA_NOTIFS_OPEN_EVENT,
  SHORTCUT_LABELS,
  getLocalInboxForKaryakarta,
  updateLocalKaryakartaReceipt,
  type KaryakartaInboxItem,
} from "@/lib/karyakarta-notifications-store";

interface KaryakartaNotificationsCenterProps {
  karyakartaId?: string;
  karyakartaPhone?: string;
  isActivated?: boolean;
  isOnline?: boolean;
  variant?: "portal" | "mobile-simulator";
  onNavigateShortcut?: (shortcut: KaryakartaAppScreenShortcut) => void;
  bellButtonClassName?: string;
  bellIconClassName?: string;
}

export function KaryakartaNotificationsCenter({
  karyakartaId,
  karyakartaPhone,
  isActivated = true,
  isOnline = true,
  variant = "portal",
  onNavigateShortcut,
  bellButtonClassName,
  bellIconClassName,
}: KaryakartaNotificationsCenterProps) {
  const ui = useUiText("karyakarta");
  const [items, setItems] = useState<KaryakartaInboxItem[]>([]);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"candidate" | "system">("candidate");
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>([]);
  const [submittingReceiptId, setSubmittingReceiptId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchInbox = useCallback(async () => {
    if (!isActivated || !isOnline) return;
    setIsRefreshing(true);
    try {
      const res = await apiFetch<{
        items: KaryakartaInboxItem[];
      }>("/karyakarta-notifications/my-inbox");
      const apiItems = Array.isArray(res.data?.items) ? res.data.items : [];
      setItems(apiItems);
    } catch {
      const localItems = getLocalInboxForKaryakarta(karyakartaId, karyakartaPhone);
      setItems(localItems);
    } finally {
      setIsRefreshing(false);
    }
  }, [isActivated, isOnline, karyakartaId, karyakartaPhone]);

  useEffect(() => {
    fetchInbox();
    const timer = setInterval(fetchInbox, 15000);
    const onFocusOrSync = () => fetchInbox();
    const onOpenDrawer = (evt: Event) => {
      if (variant !== "portal") return;
      const customEvt = evt as CustomEvent<{ tab?: "candidate" | "system" }>;
      if (customEvt?.detail?.tab) {
        setActiveTab(customEvt.detail.tab);
      }
      setIsInboxOpen(true);
      fetchInbox();
    };
    window.addEventListener("focus", onFocusOrSync);
    window.addEventListener(KARYAKARTA_NOTIFS_EVENT, onFocusOrSync);
    window.addEventListener(KARYAKARTA_NOTIFS_OPEN_EVENT, onOpenDrawer);
    window.addEventListener("storage", onFocusOrSync);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocusOrSync);
      window.removeEventListener(KARYAKARTA_NOTIFS_EVENT, onFocusOrSync);
      window.removeEventListener(KARYAKARTA_NOTIFS_OPEN_EVENT, onOpenDrawer);
      window.removeEventListener("storage", onFocusOrSync);
    };
  }, [fetchInbox, variant]);

  const unreadCount = useMemo(
    () => items.filter((item) => item.seenAt === null).length,
    [items],
  );

  const pendingAckCount = useMemo(
    () =>
      items.filter(
        (item) => item.requireAcknowledgment && item.acknowledgedAt === null,
      ).length,
    [items],
  );

  // Foreground Pop-Up Queue: appears when app is open / opened for unread or unacknowledged required orders
  const activePopup = useMemo(() => {
    if (!isActivated) return null;
    return (
      items.find((item) => {
        const mustShowForAck =
          item.requireAcknowledgment && item.acknowledgedAt === null;
        const unread = item.seenAt === null;
        if (mustShowForAck) return true;
        if (unread && !dismissedPopupIds.includes(item.receiptId)) return true;
        return false;
      }) || null
    );
  }, [dismissedPopupIds, isActivated, items]);

  const handleMarkSeen = async (item: KaryakartaInboxItem) => {
    setSubmittingReceiptId(item.receiptId);
    const nowIso = new Date().toISOString();
    setItems((prev) =>
      prev.map((row) =>
        row.receiptId === item.receiptId
          ? {
              ...row,
              deliveredAt: row.deliveredAt || nowIso,
              seenAt: row.seenAt || nowIso,
              status:
                row.status === KaryakartaReceiptStatus.ACKNOWLEDGED
                  ? KaryakartaReceiptStatus.ACKNOWLEDGED
                  : KaryakartaReceiptStatus.SEEN,
            }
          : row,
      ),
    );
    setDismissedPopupIds((prev) => [...prev, item.receiptId]);

    try {
      await apiFetch(`/karyakarta-notifications/receipts/${item.receiptId}/seen`, {
        method: "PATCH",
      });
    } catch {
      updateLocalKaryakartaReceipt(item.receiptId, "seen");
    } finally {
      setSubmittingReceiptId(null);
    }
  };

  const handleAcknowledge = async (item: KaryakartaInboxItem) => {
    setSubmittingReceiptId(item.receiptId);
    const nowIso = new Date().toISOString();
    setItems((prev) =>
      prev.map((row) =>
        row.receiptId === item.receiptId
          ? {
              ...row,
              deliveredAt: row.deliveredAt || nowIso,
              seenAt: row.seenAt || nowIso,
              acknowledgedAt: row.acknowledgedAt || nowIso,
              status: KaryakartaReceiptStatus.ACKNOWLEDGED,
            }
          : row,
      ),
    );
    setDismissedPopupIds((prev) => [...prev, item.receiptId]);

    try {
      await apiFetch(
        `/karyakarta-notifications/receipts/${item.receiptId}/acknowledge`,
        {
          method: "PATCH",
        },
      );
    } catch {
      updateLocalKaryakartaReceipt(item.receiptId, "acknowledge");
    } finally {
      setSubmittingReceiptId(null);
    }
  };

  const handleOpenShortcut = async (item: KaryakartaInboxItem) => {
    if (item.requireAcknowledgment && !item.acknowledgedAt) {
      await handleAcknowledge(item);
    } else if (!item.seenAt) {
      await handleMarkSeen(item);
    }
    setIsInboxOpen(false);
    if (item.screenShortcut !== KaryakartaAppScreenShortcut.NONE) {
      onNavigateShortcut?.(item.screenShortcut);
    }
  };

  const formatTimestamp = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatTimeHHMM = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const senderInitials = (name: string) =>
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "CN";

  const overlayPositionClass =
    variant === "mobile-simulator" ? "absolute inset-0" : "fixed inset-0";

  return (
    <>
      {/* NOTIFICATION BELL TRIGGER WITH LIVE UNREAD / ACK BADGE */}
      <button
        type="button"
        onClick={() => {
          setIsInboxOpen(true);
          fetchInbox();
        }}
        aria-label={ui("Open Karyakarta Notifications Inbox")}
        title={ui("Candidate Orders & System Updates")}
        className={
          bellButtonClassName ||
          "relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        }
      >
        <Bell className={bellIconClassName || "w-4 h-4"} />
        {(unreadCount > 0 || pendingAckCount > 0) && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center shadow-xs">
            {unreadCount || pendingAckCount}
          </span>
        )}
      </button>

      {/* ================================================================= */}
      {/* 2-TAB KARYAKARTA NOTIFICATION INBOX (CANDIDATE ORDERS vs SYSTEM)   */}
      {/* ================================================================= */}
      {isInboxOpen && (
        <div
          className={`${overlayPositionClass} z-50 bg-slate-950/75 backdrop-blur-xs flex ${
            variant === "mobile-simulator"
              ? "flex-col justify-end"
              : "justify-end"
          }`}
        >
          <div
            className={`${
              variant === "mobile-simulator"
                ? "w-full h-[90%] rounded-t-3xl border-t"
                : "w-full max-w-md h-full border-l"
            } bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100`}
          >
            {/* Inbox Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                    {ui("Notification Inbox")}
                  </h3>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {unreadCount} {ui("unread •")} {pendingAckCount} {ui("pending acknowledgment")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={fetchInbox}
                  title={ui("Sync Notifications")}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setIsInboxOpen(false)}
                  aria-label={ui("Close Notification Inbox")}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 2-Tab Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("candidate")}
                className={`py-2 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === "candidate"
                    ? "bg-[#1E1B4B] text-amber-300 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                <Megaphone className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{ui("Candidate Orders & Announcements")}</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-400 text-slate-950">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("system")}
                className={`py-2 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === "system"
                    ? "bg-slate-800 dark:bg-slate-700 text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                }`}
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>{ui("System Updates")}</span>
              </button>
            </div>

            {/* Inbox Feed */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {activeTab === "candidate" ? (
                items.length === 0 ? (
                  <div className="py-14 text-center space-y-2 text-xs text-slate-400">
                    <Bell className="w-8 h-8 mx-auto opacity-40" />
                    <div className="font-bold text-slate-600 dark:text-slate-300">
                      {ui("No Candidate Orders Yet")}
                    </div>
                    <p className="text-[11px] max-w-xs mx-auto">
                      {ui("Direct instructions, announcements, and booth reminders from your Candidate will appear here.")}
                    </p>
                  </div>
                ) : (
                  items.map((item) => {
                    const isAcked = Boolean(item.acknowledgedAt);
                    const isSeen = Boolean(item.seenAt);
                    const catMeta = CATEGORY_LABELS[item.category];
                    return (
                      <div
                        key={item.receiptId}
                        className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                          !isSeen || (item.requireAcknowledgment && !isAcked)
                            ? "border-amber-400/70 bg-gradient-to-br from-[#312E81]/10 via-amber-500/5 to-transparent dark:from-[#312E81]/60 dark:to-slate-900"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{ui("DIRECT FROM CANDIDATE")}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${catMeta.pillClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="text-xs font-black text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {item.message}
                          </p>
                        </div>

                        <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                          <span>
                            {ui("From")} <strong>{item.senderName}</strong> •{" "}
                            {formatTimestamp(item.sentAt)}
                          </span>
                          {isAcked ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              {ui("Ack")} {formatTimeHHMM(item.acknowledgedAt)}
                            </span>
                          ) : isSeen ? (
                            <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                              {ui("Seen")} {formatTimeHHMM(item.seenAt)}
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {ui("Unread")}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {item.screenShortcut !== KaryakartaAppScreenShortcut.NONE && (
                            <button
                              type="button"
                              onClick={() => handleOpenShortcut(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <span>{SHORTCUT_LABELS[item.screenShortcut]}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}

                          {!isAcked && (
                            <button
                              type="button"
                              onClick={() => handleAcknowledge(item)}
                              disabled={submittingReceiptId === item.receiptId}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{ui("Acknowledge / Understood")}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              ) : (
                /* Tab 2: Routine System Updates (Subtle Grey / Blue Banners) */
                DEFAULT_KARYAKARTA_SYSTEM_UPDATES.map((sys) => (
                  <div
                    key={sys.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        <Wifi className="w-3.5 h-3.5 text-blue-500" />
                        <span>{sys.title}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {sys.timestamp}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {sys.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* FOREGROUND COLOR-CODED CANDIDATE NOTIFICATION POP-UP MODAL        */}
      {/* High-Contrast Deep Saffron-Gold / Royal Indigo Card               */}
      {/* Locked open when Require Acknowledgment is ON until acknowledged  */}
      {/* ================================================================= */}
      {activePopup && (
        <div
          onClick={() => {
            if (!activePopup.requireAcknowledgment) {
              handleMarkSeen(activePopup);
            }
          }}
          className={`${overlayPositionClass} z-[60] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={ui("Direct Candidate Notification")}
            className="w-full max-w-md rounded-3xl border-2 border-amber-400/90 bg-gradient-to-br from-[#312E81] via-[#1E1B4B] to-[#0F172A] text-white shadow-2xl overflow-hidden animate-scaleUp"
          >
            {/* Saffron-Gold Top Highlight Strip */}
            <div className="px-5 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>{ui("DIRECT FROM CANDIDATE")}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-950/15 text-slate-950">
                {CATEGORY_LABELS[activePopup.category].shortLabel}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Candidate Avatar + Timestamp */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/60 overflow-hidden flex items-center justify-center font-black text-amber-300 text-sm shrink-0">
                    {activePopup.senderPhotoUrl ? (
                      <img
                        src={activePopup.senderPhotoUrl}
                        alt={activePopup.senderName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      senderInitials(activePopup.senderName)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {activePopup.senderName}
                    </div>
                    <div className="text-[10px] text-amber-200/80 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>{formatTimestamp(activePopup.sentAt)}</span>
                    </div>
                  </div>
                </div>

                {!activePopup.requireAcknowledgment && (
                  <button
                    type="button"
                    onClick={() => handleMarkSeen(activePopup)}
                    aria-label={ui("Dismiss notification")}
                    className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Bold Headline + Full Message */}
              <div className="p-4 rounded-2xl bg-white/10 border border-white/15 space-y-2">
                <h4 className="text-base font-black text-amber-300 leading-snug">
                  {activePopup.title}
                </h4>
                <p className="text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {activePopup.message}
                </p>
              </div>

              {activePopup.requireAcknowledgment && (
                <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-300 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {ui("Candidate requires your acknowledgment before dismissing this notification.")}
                  </span>
                </div>
              )}

              {/* Actions: Optional Screen Shortcut + Acknowledge / Understood */}
              <div className="space-y-2 pt-1">
                {activePopup.screenShortcut !== KaryakartaAppScreenShortcut.NONE && (
                  <button
                    type="button"
                    onClick={() => handleOpenShortcut(activePopup)}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <span>{SHORTCUT_LABELS[activePopup.screenShortcut]}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {activePopup.requireAcknowledgment ? (
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(activePopup)}
                    disabled={submittingReceiptId === activePopup.receiptId}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 text-xs font-black shadow-lg flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{ui("Acknowledge / Understood")}</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkSeen(activePopup)}
                      disabled={submittingReceiptId === activePopup.receiptId}
                      className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition"
                    >
                      {ui("Mark Read & Close")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(activePopup)}
                      disabled={submittingReceiptId === activePopup.receiptId}
                      className="py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{ui("Understood")}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
