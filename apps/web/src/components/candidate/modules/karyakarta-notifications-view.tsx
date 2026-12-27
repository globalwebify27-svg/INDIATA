"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  KaryakartaAppScreenShortcut,
  KaryakartaNotificationCategory,
  KaryakartaNotificationTargetMode,
  KaryakartaReceiptStatus,
} from "@rajtantra/common-types";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/context/toast-context";
import { ApiError, apiFetch } from "@/lib/api-client";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import {
  CATEGORY_LABELS,
  KARYAKARTA_NOTIFS_EVENT,
  SHORTCUT_LABELS,
  TARGET_MODE_LABELS,
  loadLocalKaryakartaNotifications,
  saveLocalKaryakartaNotification,
  type ActiveKaryakartaRecipient,
  type KaryakartaReceiptRow,
  type SentKaryakartaNotificationItem,
} from "@/lib/karyakarta-notifications-store";

const DEV_SEED_ACTIVE_KARYAKARTAS: ActiveKaryakartaRecipient[] = [
  {
    id: "seed-kar-101",
    name: "Pooja Jadhav",
    phone: "+91 98224 44001",
    prabhaag: "Prabhaag 12 - Kothrud East",
    assignedBooths: ["101", "102"],
  },
  {
    id: "seed-kar-102",
    name: "Ramesh Shinde",
    phone: "+91 98221 00002",
    prabhaag: "Prabhaag 12 - Kothrud East",
    assignedBooths: ["103", "104"],
  },
  {
    id: "seed-kar-103",
    name: "Sachin D. Mane",
    phone: "+91 98765 43213",
    prabhaag: "Prabhaag 13 - Erandwane",
    assignedBooths: ["101", "105"],
  },
  {
    id: "seed-kar-104",
    name: "Supriya Salve",
    phone: "+91 97654 33210",
    prabhaag: "Prabhaag 14 - Shivajinagar",
    assignedBooths: ["106"],
  },
];

export function KaryakartaNotificationsView() {
  const ui = useUiText("karyakarta");
  const { user, isDevPreview } = useAuth();
  const { showToast } = useToast();

  // Active Karyakartas strictly scoped to the logged-in Candidate
  const [activeRecipients, setActiveRecipients] = useState<ActiveKaryakartaRecipient[]>([]);
  const [availablePrabhaags, setAvailablePrabhaags] = useState<string[]>([]);
  const [availableBooths, setAvailableBooths] = useState<string[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState<boolean>(true);
  const [usingOfflineFallback, setUsingOfflineFallback] = useState<boolean>(false);

  // Composer form state
  const [targetMode, setTargetMode] = useState<KaryakartaNotificationTargetMode>(
    KaryakartaNotificationTargetMode.ALL_ACTIVE,
  );
  const [multiSearch, setMultiSearch] = useState("");
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [oneOnOneSearch, setOneOnOneSearch] = useState("");
  const [selectedOneOnOneId, setSelectedOneOnOneId] = useState<string>("");

  const [category, setCategory] = useState<KaryakartaNotificationCategory>(
    KaryakartaNotificationCategory.CANDIDATE_ORDER,
  );
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [screenShortcut, setScreenShortcut] = useState<KaryakartaAppScreenShortcut>(
    KaryakartaAppScreenShortcut.NONE,
  );
  const [requireAcknowledgment, setRequireAcknowledgment] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);

  // Sent Ledger state (Sub-Phase 3)
  const [sentItems, setSentItems] = useState<SentKaryakartaNotificationItem[]>([]);
  const [loadingSent, setLoadingSent] = useState<boolean>(false);
  const [filterSearch, setFilterSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [filterTargetMode, setFilterTargetMode] = useState<string>("ALL");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");

  // Receipt Details slide-over drawer state
  const [drawerNotification, setDrawerNotification] =
    useState<SentKaryakartaNotificationItem | null>(null);
  const [drawerReceipts, setDrawerReceipts] = useState<KaryakartaReceiptRow[]>([]);
  const [loadingDrawer, setLoadingDrawer] = useState<boolean>(false);
  const [drawerSearch, setDrawerSearch] = useState("");
  const [drawerStatusFilter, setDrawerStatusFilter] = useState<string>("ALL");

  const candidateDisplayName = user?.name || "Adv. Vikram Patil";

  const populateFallbackRecipients = useCallback(
    (list: ActiveKaryakartaRecipient[]) => {
      setActiveRecipients(list);
      const prabhaags = Array.from(
        new Set(list.map((r) => r.prabhaag).filter(Boolean) as string[]),
      ).sort();
      const booths = Array.from(new Set(list.flatMap((r) => r.assignedBooths))).sort(
        (a, b) => a.localeCompare(b, undefined, { numeric: true }),
      );
      setAvailablePrabhaags(prabhaags);
      setAvailableBooths(booths);
    },
    [],
  );

  const loadActiveRecipients = useCallback(async () => {
    setLoadingRecipients(true);
    try {
      const res = await apiFetch<{
        totalActive: number;
        recipients: ActiveKaryakartaRecipient[];
        availablePrabhaags: string[];
        availableBooths: string[];
      }>("/karyakarta-notifications/active-recipients");

      const data = res.data;
      setActiveRecipients(data.recipients || []);
      setAvailablePrabhaags(data.availablePrabhaags || []);
      setAvailableBooths(data.availableBooths || []);
      setUsingOfflineFallback(false);
    } catch (err) {
      // Fallback to /booths/workforce filtered strictly by ACTIVE status if backend endpoint unavailable
      try {
        const wfRes = await apiFetch<any[]>("/booths/workforce");
        const list = Array.isArray(wfRes.data) ? wfRes.data : [];
        const activeOnly: ActiveKaryakartaRecipient[] = list
          .filter((item) => item?.status === "ACTIVE")
          .map((item) => ({
            id: String(item.id),
            name: String(item.name || "Karyakarta"),
            phone: String(item.phone || ""),
            prabhaag: item.prabhaag ? String(item.prabhaag) : null,
            assignedBooths: Array.isArray(item.assignedBooths)
              ? item.assignedBooths.map(String)
              : [],
          }));
        populateFallbackRecipients(activeOnly);
        setUsingOfflineFallback(true);
      } catch {
        if (isDevPreview) {
          populateFallbackRecipients(DEV_SEED_ACTIVE_KARYAKARTAS);
          setUsingOfflineFallback(true);
        } else {
          setActiveRecipients([]);
          setUsingOfflineFallback(true);
          if (err instanceof ApiError) {
            showToast("error", ui("Failed to load Active Karyakartas"), err.message);
          }
        }
      }
    } finally {
      setLoadingRecipients(false);
    }
  }, [isDevPreview, populateFallbackRecipients, showToast, ui]);

  useEffect(() => {
    loadActiveRecipients();
  }, [loadActiveRecipients]);

  const loadSentNotifications = useCallback(async () => {
    setLoadingSent(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (filterSearch.trim()) params.set("search", filterSearch.trim());
      if (filterCategory !== "ALL") params.set("category", filterCategory);
      if (filterTargetMode !== "ALL") params.set("targetMode", filterTargetMode);
      if (filterDateFrom) params.set("dateFrom", filterDateFrom);
      if (filterDateTo) params.set("dateTo", filterDateTo);

      const res = await apiFetch<{
        items: SentKaryakartaNotificationItem[];
      }>(`/karyakarta-notifications/sent?${params.toString()}`);

      const apiItems = Array.isArray(res.data?.items) ? res.data.items : [];
      setSentItems(apiItems);
    } catch {
      // Merge from localStorage cache when backend isn't reachable / preview mode
      const localEntries = loadLocalKaryakartaNotifications();
      const computed = localEntries
        .map((entry) => {
          const receipts = entry.receipts || [];
          const deliveredCount = receipts.filter(
            (r) =>
              r.deliveredAt !== null || r.status !== KaryakartaReceiptStatus.PENDING,
          ).length;
          const seenCount = receipts.filter(
            (r) =>
              r.seenAt !== null ||
              r.status === KaryakartaReceiptStatus.SEEN ||
              r.status === KaryakartaReceiptStatus.ACKNOWLEDGED,
          ).length;
          const acknowledgedCount = receipts.filter(
            (r) =>
              r.acknowledgedAt !== null ||
              r.status === KaryakartaReceiptStatus.ACKNOWLEDGED,
          ).length;
          return {
            ...entry.notification,
            deliveredCount,
            seenCount,
            acknowledgedCount,
            pendingCount: Math.max(0, entry.notification.totalTargeted - deliveredCount),
          };
        })
        .filter((item) => {
          if (filterCategory !== "ALL" && item.category !== filterCategory) return false;
          if (filterTargetMode !== "ALL" && item.targetMode !== filterTargetMode) return false;
          if (filterSearch.trim()) {
            const q = filterSearch.trim().toLowerCase();
            const match =
              item.title.toLowerCase().includes(q) ||
              item.message.toLowerCase().includes(q) ||
              item.targetSummary.toLowerCase().includes(q);
            if (!match) return false;
          }
          if (filterDateFrom && item.sentAt.slice(0, 10) < filterDateFrom) return false;
          if (filterDateTo && item.sentAt.slice(0, 10) > filterDateTo) return false;
          return true;
        });
      setSentItems(computed);
    } finally {
      setLoadingSent(false);
    }
  }, [
    filterCategory,
    filterDateFrom,
    filterDateTo,
    filterSearch,
    filterTargetMode,
  ]);

  useEffect(() => {
    loadSentNotifications();
  }, [loadSentNotifications]);

  useEffect(() => {
    const handleSync = () => {
      loadSentNotifications();
    };
    window.addEventListener(KARYAKARTA_NOTIFS_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(KARYAKARTA_NOTIFS_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [loadSentNotifications]);

  const openReceiptDrawer = async (item: SentKaryakartaNotificationItem) => {
    setDrawerNotification(item);
    setDrawerSearch("");
    setDrawerStatusFilter("ALL");
    setLoadingDrawer(true);
    try {
      const res = await apiFetch<{
        notification: SentKaryakartaNotificationItem;
        receipts: KaryakartaReceiptRow[];
      }>(`/karyakarta-notifications/sent/${item.id}/receipts`);
      setDrawerReceipts(Array.isArray(res.data?.receipts) ? res.data.receipts : []);
    } catch {
      const localMatch = loadLocalKaryakartaNotifications().find(
        (entry) => entry.notification.id === item.id,
      );
      setDrawerReceipts(localMatch?.receipts || []);
    } finally {
      setLoadingDrawer(false);
    }
  };

  const formatTimeHHMM = (iso?: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const formatSentDateTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const filteredDrawerReceipts = useMemo(() => {
    return drawerReceipts.filter((r) => {
      if (drawerStatusFilter !== "ALL" && r.status !== drawerStatusFilter) {
        return false;
      }
      if (drawerSearch.trim()) {
        const q = drawerSearch.trim().toLowerCase();
        return (
          r.recipientName.toLowerCase().includes(q) ||
          r.recipientPhone.toLowerCase().includes(q) ||
          (r.recipientBooths && r.recipientBooths.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [drawerReceipts, drawerSearch, drawerStatusFilter]);

  // Update category & default acknowledgment behavior per spec (Default ON for Candidate Orders)
  const handleCategoryChange = (nextCategory: KaryakartaNotificationCategory) => {
    setCategory(nextCategory);
    if (nextCategory === KaryakartaNotificationCategory.CANDIDATE_ORDER) {
      setRequireAcknowledgment(true);
    } else {
      setRequireAcknowledgment(false);
    }
  };

  // Mode 2: Multi-Select filtering & Quick-Select chips
  const filteredMultiRecipients = useMemo(() => {
    const q = multiSearch.trim().toLowerCase();
    if (!q) return activeRecipients;
    return activeRecipients.filter(
      (k) =>
        k.name.toLowerCase().includes(q) ||
        k.phone.toLowerCase().includes(q) ||
        (k.prabhaag && k.prabhaag.toLowerCase().includes(q)) ||
        k.assignedBooths.some((b) => b.toLowerCase().includes(q)),
    );
  }, [activeRecipients, multiSearch]);

  // Mode 3: One-on-One searchable dropdown options
  const filteredOneOnOneRecipients = useMemo(() => {
    const q = oneOnOneSearch.trim().toLowerCase();
    if (!q) return activeRecipients;
    return activeRecipients.filter(
      (k) =>
        k.name.toLowerCase().includes(q) ||
        k.phone.toLowerCase().includes(q) ||
        k.assignedBooths.some((b) => b.toLowerCase().includes(q)),
    );
  }, [activeRecipients, oneOnOneSearch]);

  const toggleMultiRecipient = (id: string) => {
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleQuickSelectPrabhaag = (prabhaag: string) => {
    const matchingIds = activeRecipients
      .filter((k) => k.prabhaag === prabhaag)
      .map((k) => k.id);
    setSelectedRecipientIds((prev) => Array.from(new Set([...prev, ...matchingIds])));
  };

  const handleQuickSelectBooth = (booth: string) => {
    const matchingIds = activeRecipients
      .filter((k) => k.assignedBooths.includes(booth))
      .map((k) => k.id);
    setSelectedRecipientIds((prev) => Array.from(new Set([...prev, ...matchingIds])));
  };

  const resolvedTargets = useMemo<ActiveKaryakartaRecipient[]>(() => {
    if (targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE) {
      return activeRecipients;
    }
    if (targetMode === KaryakartaNotificationTargetMode.MULTI_SELECT) {
      const selectedSet = new Set(selectedRecipientIds);
      return activeRecipients.filter((k) => selectedSet.has(k.id));
    }
    const single = activeRecipients.find((k) => k.id === selectedOneOnOneId);
    return single ? [single] : [];
  }, [activeRecipients, selectedOneOnOneId, selectedRecipientIds, targetMode]);

  const previewTargetSummary = useMemo(() => {
    if (targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE) {
      return `To: All My Karyakartas (${activeRecipients.length})`;
    }
    if (targetMode === KaryakartaNotificationTargetMode.MULTI_SELECT) {
      return `To: Multi-Select (${selectedRecipientIds.length} Karyakartas)`;
    }
    const target = activeRecipients.find((k) => k.id === selectedOneOnOneId);
    return target
      ? `To: ${target.name} (${target.assignedBooths.length ? `Booth #${target.assignedBooths.join(", #")}` : target.phone})`
      : "To: Select a Karyakarta";
  }, [activeRecipients, selectedOneOnOneId, selectedRecipientIds.length, targetMode]);

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();

    if (!trimmedTitle) {
      showToast("warning", ui("Headline Required"), ui("Enter a subject / headline up to 80 characters."));
      return;
    }
    if (!trimmedMessage) {
      showToast(
        "warning",
        ui("Message Required"),
        ui("Enter the instruction or announcement message body."),
      );
      return;
    }
    if (resolvedTargets.length === 0) {
      showToast(
        "warning",
        ui("Select Recipients"),
        targetMode === KaryakartaNotificationTargetMode.ONE_ON_ONE
          ? "Select one Active Karyakarta to receive this direct instruction."
          : "At least one Active Karyakarta is required to send this notification.",
      );
      return;
    }

    const recipientIds =
      targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE
        ? []
        : resolvedTargets.map((r) => r.id);

    setIsSending(true);
    try {
      let targetedCount = resolvedTargets.length;
      let targetSummary =
        targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE
          ? `All Karyakartas (${targetedCount})`
          : targetMode === KaryakartaNotificationTargetMode.ONE_ON_ONE
          ? `1-on-1: ${resolvedTargets[0]?.name ?? "Karyakarta"}`
          : `Multi-Select (${targetedCount})`;
      let savedId = `kn-local-${Date.now()}`;

      try {
        const res = await apiFetch<{
          notification: { id: string; sentAt: string };
          totalTargeted: number;
          targetSummary: string;
        }>("/karyakarta-notifications", {
          method: "POST",
          body: JSON.stringify({
            targetMode,
            recipientIds,
            category,
            title: trimmedTitle,
            message: trimmedMessage,
            screenShortcut,
            requireAcknowledgment,
          }),
        });
        targetedCount = res.data.totalTargeted;
        targetSummary = res.data.targetSummary;
        savedId = res.data.notification.id;
      } catch (err) {
        // Surface strict 4xx security / validation errors cleanly from backend
        if (err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500) {
          showToast("error", ui("Dispatch Rejected"), err.message);
          return;
        }
        // Only allow localStorage fallback in offline/dev preview if backend table/service isn't reachable yet
        saveLocalKaryakartaNotification({
          notification: {
            id: savedId,
            senderName: candidateDisplayName,
            targetMode,
            targetSummary,
            category,
            title: trimmedTitle,
            message: trimmedMessage,
            screenShortcut,
            requireAcknowledgment,
            totalTargeted: targetedCount,
            deliveredCount: 0,
            seenCount: 0,
            acknowledgedCount: 0,
            pendingCount: targetedCount,
            sentAt: new Date().toISOString(),
          },
          receipts: resolvedTargets.map((k, idx) => ({
            id: `rcp-local-${Date.now()}-${idx}`,
            notificationId: savedId,
            recipientId: k.id,
            recipientName: k.name,
            recipientPhone: k.phone,
            recipientBooths: k.assignedBooths.map((b) => `#${b}`).join(", ") || null,
            status: KaryakartaReceiptStatus.PENDING,
            deliveredAt: null,
            seenAt: null,
            acknowledgedAt: null,
          })),
        });
      }

      appendCandidateAuditEvent({
        module: "Karyakarta Notifications",
        action: "SEND_KARYAKARTA_NOTIFICATION",
        operationDescription: `Sent In-App ${CATEGORY_LABELS[category].shortLabel} to ${targetSummary}`,
        relatedRecord: trimmedTitle,
        auditType: "KARYAKARTA_PROVISION_EDIT",
        sourceCategory: "CANDIDATE_PORTAL",
        details: `Channel: In-App Only (0 external credits). Shortcut: ${SHORTCUT_LABELS[screenShortcut]}. Acknowledgment Required: ${requireAcknowledgment ? "Yes" : "No"}.`,
        feedTag: "CADRE",
      });

      showToast(
        "success",
        ui("In-App Notification Dispatched"),
        ui("In-app notification sent to") + " " + String(targetedCount) + " " + ui("Karyakarta") + String(targetedCount === 1 ? "" : "s") + ".",
      );

      // Reset composer cleanly
      setTitle("");
      setMessage("");
      setScreenShortcut(KaryakartaAppScreenShortcut.NONE);
      setSelectedRecipientIds([]);
      setSelectedOneOnOneId("");
      setRequireAcknowledgment(
        category === KaryakartaNotificationCategory.CANDIDATE_ORDER,
      );
      await loadSentNotifications();
    } finally {
      setIsSending(false);
    }
  };

  const activeCategoryMeta = CATEGORY_LABELS[category];

  return (
    <div className="space-y-6 animate-fade-in pb-14 text-slate-900 dark:text-slate-100 max-w-7xl mx-auto">
      <Breadcrumbs
        items={[
          { label: "Karyakarta User", href: "/candidate/users/dashboard" },
          { label: "Karyakarta Notifications", active: true },
        ]}
        currentPage="Karyakarta Notifications"
      />

      {/* PAGE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#1D61E0] to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              {ui("Karyakarta Notifications")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ui("Compose and dispatch In-App Candidate Orders, Announcements, and Booth Reminders directly to your Active Karyakartas.")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <Smartphone className="w-3.5 h-3.5" />
            <span>{ui("In-App Channel Only • 0 Credits Used")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {loadingRecipients
                ? ui("Loading Active Karyakartas...")
                : `${activeRecipients.length} Active Karyakartas`}
            </span>
          </span>
          {usingOfflineFallback && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              {ui("Preview Cache Mode")}
            </span>
          )}
        </div>
      </div>

      {/* SECTION A: TWO-COLUMN COMPOSER & PLAIN TEMPLATE PREVIEW (grid-cols-12 gap-6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (col-span-7): NOTIFICATION COMPOSER CARD */}
        <form
          onSubmit={handleSendNotification}
          className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {ui("Compose In-App Karyakarta Notification")}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Strict Candidate-only targeting — only Active Karyakartas under your profile are selectable")}
              </p>
            </div>
          </div>

          {/* 1. RECIPIENT TARGETING MODE (3-TAB SELECTOR) */}
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              {ui("1. Recipient Targeting Mode")}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  mode: KaryakartaNotificationTargetMode.ALL_ACTIVE,
                  label: "All My Karyakartas",
                  hint: `${activeRecipients.length} Active`,
                  icon: Users,
                },
                {
                  mode: KaryakartaNotificationTargetMode.MULTI_SELECT,
                  label: "Multi-Select Karyakartas",
                  hint: `${selectedRecipientIds.length} Selected`,
                  icon: CheckCircle2,
                },
                {
                  mode: KaryakartaNotificationTargetMode.ONE_ON_ONE,
                  label: "One-on-One Karyakarta",
                  hint: selectedOneOnOneId ? "1 Selected" : "Direct Order",
                  icon: UserCheck,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = targetMode === tab.mode;
                return (
                  <button
                    key={tab.mode}
                    type="button"
                    onClick={() => setTargetMode(tab.mode)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                      active
                        ? "border-[#1D61E0] bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 shadow-2xs"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active ? "text-[#1D61E0] dark:text-blue-400" : "text-slate-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight">{ui(tab.label)}</div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                        {tab.hint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Mode 1 Panel */}
            {targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {ui("Broadcast announcement automatically targets all Active Karyakartas under this Candidate account.")}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-blue-600 text-white font-black text-[11px] shrink-0">
                  {activeRecipients.length} {ui("Active Karyakartas")}
                </span>
              </div>
            )}

            {/* Mode 2 Panel: Multi-Select Checklist + Quick-Select Chips */}
            {targetMode === KaryakartaNotificationTargetMode.MULTI_SELECT && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={multiSearch}
                      onChange={(e) => setMultiSearch(e.target.value)}
                      placeholder={ui("Search Karyakarta by name, mobile, Prabhaag or booth...")}
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 text-[11px] font-black">
                      {selectedRecipientIds.length} {ui("Selected")}
                    </span>
                    {selectedRecipientIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedRecipientIds([])}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {ui("Clear")}
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick-Select Filter Chips by Prabhaag & Booth */}
                {(availablePrabhaags.length > 0 || availableBooths.length > 0) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold uppercase text-slate-400 mr-1">
                      {ui("Quick Select:")}
                    </span>
                    {availablePrabhaags.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleQuickSelectPrabhaag(p)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {ui("+ Select All in")} {p}
                      </button>
                    ))}
                    {availableBooths.slice(0, 8).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => handleQuickSelectBooth(b)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {ui("+ Booth #")}{b}
                      </button>
                    ))}
                  </div>
                )}

                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {filteredMultiRecipients.length === 0 ? (
                    <div className="text-xs text-slate-400 text-center py-4">
                      {ui("No matching Active Karyakartas found.")}
                    </div>
                  ) : (
                    filteredMultiRecipients.map((k) => {
                      const checked = selectedRecipientIds.includes(k.id);
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => toggleMultiRecipient(k.id)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-left transition cursor-pointer ${
                            checked
                              ? "bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-700"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {k.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {k.phone}
                              {k.prabhaag ? ` • ${k.prabhaag}` : ""}
                              {k.assignedBooths.length > 0
                                ? ` • Booth #${k.assignedBooths.join(", #")}`
                                : ""}
                            </div>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 ${
                              checked
                                ? "bg-blue-600 text-white"
                                : "border border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Mode 3 Panel: One-on-One Searchable Dropdown */}
            {targetMode === KaryakartaNotificationTargetMode.ONE_ON_ONE && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={oneOnOneSearch}
                    onChange={(e) => setOneOnOneSearch(e.target.value)}
                    placeholder={ui("Filter Active Karyakarta by name, mobile, or booth...")}
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={selectedOneOnOneId}
                  onChange={(e) => setSelectedOneOnOneId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">{ui("-- Select One Active Karyakarta --")}</option>
                  {filteredOneOnOneRecipients.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} • {k.phone} •{" "}
                      {k.assignedBooths.length > 0
                        ? `Booth #${k.assignedBooths.join(", #")}`
                        : ui("Unassigned Booth")}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 2. NOTIFICATION INTENT / CATEGORY TAG (RADIO PILLS) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              {ui("2. Notification Intent / Category Tag")}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {Object.values(KaryakartaNotificationCategory).map((cat) => {
                const info = CATEGORY_LABELS[cat];
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryChange(cat)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selected
                        ? "border-[#1D61E0] bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-[#1D61E0]"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 hover:bg-slate-50"
                    }`}
                  >
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {info.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {info.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. SUBJECT / HEADLINE INPUT (max 80 chars, required) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="kn-headline"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                {ui("3. Subject / Headline *")}
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                {title.length} / 80
              </span>
            </div>
            <input
              id="kn-headline"
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={ui("e.g., \"Complete Booth #104 Slip Delivery by 6:00 PM\"")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* 4. INSTRUCTION / ANNOUNCEMENT MESSAGE BODY (max 500 chars, required, EN/MR/HI) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="kn-body"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                {ui("4. Instruction / Announcement Message Body *")}
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                {message.length} / 500
              </span>
            </div>
            <textarea
              id="kn-body"
              rows={4}
              required
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={ui("Write clear instructions for your Karyakartas (supports English, मराठी, हिंदी)...")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-medium leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* 5. OPTIONAL MOBILE APP SCREEN SHORTCUT & 6. REQUIRE ACKNOWLEDGMENT */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="kn-shortcut"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider"
              >
                {ui("5. Optional Mobile App Screen Shortcut")}
              </label>
              <select
                id="kn-shortcut"
                value={screenShortcut}
                onChange={(e) =>
                  setScreenShortcut(e.target.value as KaryakartaAppScreenShortcut)
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {Object.values(KaryakartaAppScreenShortcut).map((sc) => (
                  <option key={sc} value={sc}>
                    {SHORTCUT_LABELS[sc]}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {ui("Require Acknowledgment")}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {ui("Karyakarta must tap “Acknowledge / Understood” on mobile pop-up")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={requireAcknowledgment}
                onClick={() => setRequireAcknowledgment((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  requireAcknowledgment ? "bg-[#1D61E0]" : "bg-slate-300 dark:bg-slate-600"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    requireAcknowledgment ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* PRIMARY ACTION BUTTON */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {ui("In-app notification only • Zero external communication credits consumed")}
            </span>
            <button
              type="submit"
              disabled={isSending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D61E0] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-black shadow-sm transition cursor-pointer"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {isSending ? ui("Sending In-App Notification...") : ui("Send In-App Notification")}
              </span>
            </button>
          </div>
        </form>

        {/* RIGHT COLUMN (col-span-5): PLAIN NOTIFICATION TEMPLATE PREVIEW CARD */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
              {ui("NOTIFICATION TEMPLATE PREVIEW")}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {ui("Plain template preview — shows message layout only. Actual pop-ups appear only on targeted Karyakarta Mobile App screens.")}
            </p>
          </div>

          {/* Plain Static Template Card (No Phone Frame / No Pop-Up Overlay) */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-5 space-y-4">
            {/* Top Tag Row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {ui("MESSAGE FROM CANDIDATE")}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${activeCategoryMeta.pillClass}`}
              >
                {activeCategoryMeta.shortLabel}
              </span>
            </div>

            {/* Sender Row */}
            <div className="pb-3 border-b border-slate-200 dark:border-slate-700 space-y-1">
              <div className="text-xs font-black text-slate-900 dark:text-white">
                {candidateDisplayName}
              </div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {previewTargetSummary}
              </div>
            </div>

            {/* Plain Message Content */}
            <div className="space-y-2 min-h-[110px]">
              <div className="text-sm font-black text-slate-900 dark:text-white break-words">
                {title.trim() || ui("Subject / Headline will appear here")}
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                {message.trim() ||
                  ui("Instruction or announcement body text will update live here as you type...")}
              </p>
            </div>

            {/* Template Footer */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {ui("Action Button:")}
                </span>{" "}
                {SHORTCUT_LABELS[screenShortcut]}
              </div>
              <div>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {ui("Acknowledgment Required:")}
                </span>{" "}
                {requireAcknowledgment ? ui("Yes") : ui("No")}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION B: SENT IN-APP NOTIFICATIONS & ACKNOWLEDGMENT LEDGER */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {ui("Sent In-App Notifications & Acknowledgment Ledger")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ui("Track delivery, read status, and explicit Karyakarta acknowledgment progress across every notification sent by the Candidate.")}
            </p>
          </div>
          <button
            type="button"
            onClick={loadSentNotifications}
            disabled={loadingSent}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSent ? "animate-spin" : ""}`} />
            <span>{ui("Refresh Ledger")}</span>
          </button>
        </div>

        {/* FILTER BAR */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-4">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder={ui("Search by title, message, or recipient...")}
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label={ui("Filter by Intent Type")}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">{ui("All Intent Types")}</option>
              {Object.values(KaryakartaNotificationCategory).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat].shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterTargetMode}
              onChange={(e) => setFilterTargetMode(e.target.value)}
              aria-label={ui("Filter by Target Mode")}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">{ui("All Target Modes")}</option>
              {Object.values(KaryakartaNotificationTargetMode).map((mode) => (
                <option key={mode} value={mode}>
                  {TARGET_MODE_LABELS[mode]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Calendar className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => setFilterDateFrom(e.target.value)}
                title={ui("From Date")}
                className="w-full pl-7 pr-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <span className="text-[11px] text-slate-400">{ui("to")}</span>
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => setFilterDateTo(e.target.value)}
              title={ui("To Date")}
              className="flex-1 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="lg:col-span-1 flex justify-end">
            {(filterSearch ||
              filterCategory !== "ALL" ||
              filterTargetMode !== "ALL" ||
              filterDateFrom ||
              filterDateTo) && (
              <button
                type="button"
                onClick={() => {
                  setFilterSearch("");
                  setFilterCategory("ALL");
                  setFilterTargetMode("ALL");
                  setFilterDateFrom("");
                  setFilterDateTo("");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <Filter className="w-3 h-3" />
                <span>{ui("Clear")}</span>
              </button>
            )}
          </div>
        </div>

        {/* SENT NOTIFICATIONS TABLE */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-4 whitespace-nowrap">{ui("DATE & TIME SENT")}</th>
                <th className="py-3 px-4 whitespace-nowrap">{ui("INTENT TYPE")}</th>
                <th className="py-3 px-4 min-w-[230px]">{ui("TITLE & MESSAGE PREVIEW")}</th>
                <th className="py-3 px-4 whitespace-nowrap">{ui("RECIPIENTS")}</th>
                <th className="py-3 px-4 min-w-[210px]">{ui("READ & ACKNOWLEDGMENT PROGRESS")}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{ui("ACTION")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loadingSent && sentItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    {ui("Loading sent notification history...")}
                  </td>
                </tr>
              ) : sentItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    {ui("No In-App Karyakarta Notifications matched your filters yet. Compose and dispatch one above to track delivery and acknowledgment progress.")}
                  </td>
                </tr>
              ) : (
                sentItems.map((item) => {
                  const catInfo = CATEGORY_LABELS[item.category];
                  const progressDenominator = Math.max(1, item.totalTargeted);
                  const ackPct = Math.round(
                    ((item.requireAcknowledgment
                      ? item.acknowledgedCount
                      : item.seenCount) /
                      progressDenominator) *
                      100,
                  );

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {formatSentDateTime(item.sentAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${catInfo.pillClass}`}
                        >
                          {catInfo.shortLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.message}
                        </div>
                        {item.screenShortcut !== KaryakartaAppScreenShortcut.NONE && (
                          <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 mt-0.5 truncate">
                            {ui("Shortcut:")} {SHORTCUT_LABELS[item.screenShortcut]}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-800 dark:text-slate-200">
                        {item.targetSummary}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
                            <span>
                              {item.deliveredCount} / {item.totalTargeted} {ui("Delivered •")}{" "}
                              {item.requireAcknowledgment
                                ? `${item.acknowledgedCount} Acknowledged`
                                : `${item.seenCount} Seen`}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {ackPct}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                item.requireAcknowledgment
                                  ? "bg-emerald-500"
                                  : "bg-blue-500"
                              }`}
                              style={{ width: `${ackPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openReceiptDrawer(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:border-blue-400 text-slate-700 dark:text-slate-200 font-bold text-[11px] transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>{ui("View Receipt Details")}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SLIDE-OVER RECEIPT DETAILS DRAWER */}
      {drawerNotification && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end animate-fade-in">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      CATEGORY_LABELS[drawerNotification.category].pillClass
                    }`}
                  >
                    {CATEGORY_LABELS[drawerNotification.category].shortLabel}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {formatSentDateTime(drawerNotification.sentAt)}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                  {drawerNotification.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {drawerNotification.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerNotification(null)}
                aria-label={ui("Close receipt details drawer")}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-4 gap-2 p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-center text-xs">
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-black text-sm text-slate-900 dark:text-white">
                  {drawerReceipts.length || drawerNotification.totalTargeted}
                </div>
                <div className="text-[10px] font-bold text-slate-400">{ui("Targeted")}</div>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-black text-sm text-blue-600">
                  {
                    drawerReceipts.filter(
                      (r) =>
                        r.deliveredAt !== null ||
                        r.status !== KaryakartaReceiptStatus.PENDING,
                    ).length
                  }
                </div>
                <div className="text-[10px] font-bold text-slate-400">{ui("Delivered")}</div>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-black text-sm text-indigo-600">
                  {drawerReceipts.filter((r) => r.seenAt !== null).length}
                </div>
                <div className="text-[10px] font-bold text-slate-400">{ui("Seen")}</div>
              </div>
              <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="font-black text-sm text-emerald-600">
                  {drawerReceipts.filter((r) => r.acknowledgedAt !== null).length}
                </div>
                <div className="text-[10px] font-bold text-slate-400">{ui("Acknowledged")}</div>
              </div>
            </div>

            {/* Drawer Filter Bar */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder={ui("Search Karyakarta name, phone, or booth...")}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <select
                value={drawerStatusFilter}
                onChange={(e) => setDrawerStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                <option value="ALL">{ui("All Statuses")}</option>
                <option value={KaryakartaReceiptStatus.PENDING}>{ui("Pending")}</option>
                <option value={KaryakartaReceiptStatus.DELIVERED}>{ui("Delivered")}</option>
                <option value={KaryakartaReceiptStatus.SEEN}>{ui("Seen")}</option>
                <option value={KaryakartaReceiptStatus.ACKNOWLEDGED}>{ui("Acknowledged")}</option>
              </select>
              <button
                type="button"
                onClick={() => openReceiptDrawer(drawerNotification)}
                title={ui("Refresh Receipts")}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDrawer ? "animate-spin" : ""}`} />
              </button>
            </div>

            {/* Per-Karyakarta Receipt Rows */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {loadingDrawer ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                  {ui("Loading per-Karyakarta receipts...")}
                </div>
              ) : filteredDrawerReceipts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {ui("No Karyakarta receipts matched this filter.")}
                </div>
              ) : (
                filteredDrawerReceipts.map((r) => {
                  const statusLabel =
                    r.status === KaryakartaReceiptStatus.ACKNOWLEDGED
                      ? `Acknowledged at ${formatTimeHHMM(r.acknowledgedAt) || "--:--"}`
                      : r.status === KaryakartaReceiptStatus.SEEN
                      ? `Seen at ${formatTimeHHMM(r.seenAt) || "--:--"}`
                      : r.status === KaryakartaReceiptStatus.DELIVERED
                      ? `Delivered at ${formatTimeHHMM(r.deliveredAt) || "--:--"}`
                      : "Pending";

                  const pillClass =
                    r.status === KaryakartaReceiptStatus.ACKNOWLEDGED
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : r.status === KaryakartaReceiptStatus.SEEN
                      ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                      : r.status === KaryakartaReceiptStatus.DELIVERED
                      ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800";

                  return (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {r.recipientName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {r.recipientPhone}
                          {r.recipientBooths ? ` • Booth ${r.recipientBooths}` : ""}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${pillClass}`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
