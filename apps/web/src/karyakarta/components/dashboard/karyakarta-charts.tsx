"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ClipboardList,
  MapPin,
  Printer,
  Share2,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import {
  DEFAULT_KARYAKARTA_SYSTEM_UPDATES,
  KARYAKARTA_NOTIFS_EVENT,
  KARYAKARTA_NOTIFS_OPEN_EVENT,
  getLocalInboxForKaryakarta,
  updateLocalKaryakartaReceipt,
  type KaryakartaInboxItem,
} from "@/lib/karyakarta-notifications-store";
import {
  IssueTicket,
  KaryakartaKpiStats,
  PollingBooth,
  STANDARD_ISSUE_CATEGORIES,
  VoterRecord,
  normalizeIssueCategory,
} from "../../types/karyakarta.types";
import { useKaryakartaAuth } from "../../context/karyakarta-auth-context";

interface KaryakartaChartsProps {
  stats: KaryakartaKpiStats;
  booths: PollingBooth[];
  issues: IssueTicket[];
  voters: VoterRecord[];
  onFilterClick?: (filterType: string) => void;
}

interface FeedNotificationItem {
  id: string;
  receiptId?: string;
  source: "Candidate" | "System";
  text: string;
  timeAgo: string;
  isUnread: boolean;
}

const DEFAULT_FALLBACK_NOTIFICATIONS: FeedNotificationItem[] = [
  {
    id: "fallback-cand-1",
    source: "Candidate",
    text: "Doorstep target increased for Ward 4 before Sunday's Sabha.",
    timeAgo: "15m ago",
    isUnread: true,
  },
  {
    id: "fallback-sys-1",
    source: "System",
    text: "120 new mobile numbers synced from field surveys.",
    timeAgo: "1h ago",
    isUnread: true,
  },
  {
    id: "fallback-cand-2",
    source: "Candidate",
    text: "Prioritize Kutumb Pramukh visits in Booth #104 this week.",
    timeAgo: "3h ago",
    isUnread: false,
  },
];

function formatRelativeTime(isoOrText?: string | null): string {
  if (!isoOrText) return "Just now";
  const parsed = new Date(isoOrText);
  if (Number.isNaN(parsed.getTime())) return isoOrText;
  const diffMin = Math.max(1, Math.round((Date.now() - parsed.getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

export function KaryakartaCharts({
  stats,
  booths,
  issues,
  voters,
  onFilterClick,
}: KaryakartaChartsProps) {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const [notifTab, setNotifTab] = useState<"all" | "candidate" | "system" | "unread">("all");
  const [inboxItems, setInboxItems] = useState<KaryakartaInboxItem[]>([]);
  const [locallyReadIds, setLocallyReadIds] = useState<string[]>([]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: KaryakartaInboxItem[] }>(
        "/karyakarta-notifications/my-inbox",
      );
      if (Array.isArray(res.data?.items) && res.data.items.length > 0) {
        setInboxItems(res.data.items);
        return;
      }
    } catch {
      // Fallback to localStorage inbox if API unavailable
    }
    const local = getLocalInboxForKaryakarta(user?.id, user?.phone);
    setInboxItems(local);
  }, [user?.id, user?.phone]);

  useEffect(() => {
    loadNotifications();
    const onChange = () => loadNotifications();
    window.addEventListener(KARYAKARTA_NOTIFS_EVENT, onChange);
    return () => window.removeEventListener(KARYAKARTA_NOTIFS_EVENT, onChange);
  }, [loadNotifications]);

  const feedItems = useMemo<FeedNotificationItem[]>(() => {
    if (inboxItems.length > 0) {
      const candidateFeed: FeedNotificationItem[] = inboxItems.map((item) => ({
        id: item.receiptId,
        receiptId: item.receiptId,
        source: "Candidate",
        text: item.title ? `${item.title}: ${item.message}` : item.message,
        timeAgo: formatRelativeTime(item.sentAt),
        isUnread: item.seenAt === null && !locallyReadIds.includes(item.receiptId),
      }));
      const sysFeed: FeedNotificationItem[] = DEFAULT_KARYAKARTA_SYSTEM_UPDATES.slice(0, 2).map(
        (s) => ({
          id: s.id,
          source: "System",
          text: `${s.title} — ${s.message}`,
          timeAgo: s.timestamp,
          isUnread: !locallyReadIds.includes(s.id),
        }),
      );
      return [...candidateFeed, ...sysFeed];
    }
    return DEFAULT_FALLBACK_NOTIFICATIONS.map((item) => ({
      ...item,
      isUnread: item.isUnread && !locallyReadIds.includes(item.id),
    }));
  }, [inboxItems, locallyReadIds]);

  const unreadCount = useMemo(
    () => feedItems.filter((i) => i.isUnread).length,
    [feedItems],
  );

  const visibleNotifications = useMemo(() => {
    const filtered = feedItems.filter((item) => {
      if (notifTab === "candidate") return item.source === "Candidate";
      if (notifTab === "system") return item.source === "System";
      if (notifTab === "unread") return item.isUnread;
      return true;
    });
    return filtered.slice(0, 4);
  }, [feedItems, notifTab]);

  const handleMarkItemRead = async (item: FeedNotificationItem) => {
    setLocallyReadIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    if (item.receiptId) {
      try {
        await apiFetch(`/karyakarta-notifications/receipts/${item.receiptId}/seen`, {
          method: "PATCH",
        });
      } catch {
        updateLocalKaryakartaReceipt(item.receiptId, "seen");
      }
    }
  };

  const handleMarkAllRead = async () => {
    const unread = feedItems.filter((i) => i.isUnread);
    setLocallyReadIds((prev) => Array.from(new Set([...prev, ...unread.map((u) => u.id)])));
    await Promise.all(
      unread
        .filter((u) => u.receiptId)
        .map(async (u) => {
          try {
            await apiFetch(`/karyakarta-notifications/receipts/${u.receiptId}/seen`, {
              method: "PATCH",
            });
          } catch {
            if (u.receiptId) updateLocalKaryakartaReceipt(u.receiptId, "seen");
          }
        }),
    );
  };

  const handleOpenNotificationsDrawer = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(KARYAKARTA_NOTIFS_OPEN_EVENT, {
          detail: { tab: notifTab === "system" ? "system" : "candidate" },
        }),
      );
    }
  };

  // Box 2: Aggregate Issues across the 5 standardized categories & sort descending
  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cat of STANDARD_ISSUE_CATEGORIES) {
      counts.set(cat, 0);
    }
    for (const issue of issues) {
      const normalized = normalizeIssueCategory(issue.category);
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    }
    const barColors = [
      "bg-blue-500",
      "bg-orange-500",
      "bg-emerald-500",
      "bg-amber-400",
      "bg-purple-500",
    ];
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([category, count], idx) => ({
        category,
        count,
        barColor: barColors[idx % barColors.length] ?? "bg-blue-500",
      }));
    const maxCount = Math.max(1, sorted[0]?.count ?? 1);
    return { items: sorted, maxCount, total: issues.length };
  }, [issues]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* ================================================================= */}
      {/* BOX 1 (LEFT): NOTIFICATIONS & ALERTS                              */}
      {/* ================================================================= */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {ui("NOTIFICATIONS & ALERTS")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ui("Live updates from candidate & system")}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 shrink-0">
              {unreadCount} {ui("Unread")}
            </span>
          </div>

          {/* Filter Tabs Pill Bar */}
          <div className="flex items-center gap-1.5 flex-wrap pb-3 border-b border-slate-100 dark:border-slate-800">
            {(
              [
                { id: "all", label: "All" },
                { id: "candidate", label: "Candidate" },
                { id: "system", label: "System" },
                { id: "unread", label: "Unread" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setNotifTab(tab.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  notifTab === tab.id
                    ? "bg-[#1D61E0] text-white shadow-2xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Notification Feed */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {visibleNotifications.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {ui("No notifications in this filter.")}
              </div>
            ) : (
              visibleNotifications.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => handleMarkItemRead(item)}
                  className="w-full py-2.5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {item.isUnread && (
                        <span className="w-2 h-2 rounded-full bg-[#2087FE] shrink-0" />
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          item.source === "Candidate"
                            ? "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800"
                            : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                        }`}
                      >
                        {item.source}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium shrink-0">
                      {item.timeAgo}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 leading-snug pl-0.5">
                    {item.text}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] flex items-center justify-between">
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white font-semibold cursor-pointer"
          >
            {ui("Mark all as read")}
          </button>
          <button
            type="button"
            onClick={handleOpenNotificationsDrawer}
            className="text-[#1D61E0] dark:text-blue-400 font-bold hover:underline cursor-pointer"
          >
            {ui("View All Notifications →")}
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* BOX 2 (CENTER): LOCAL ISSUES & GRIEVANCES                         */}
      {/* ================================================================= */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {ui("LOCAL ISSUES & GRIEVANCES")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ui("Top voter complaints by category")}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50 shrink-0">
              {categoryBreakdown.total} {ui("Total Issues")}
            </span>
          </div>

          {/* Descending Sorted Clickable Category List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {categoryBreakdown.items.map((row) => {
              const barPct =
                row.count > 0
                  ? Math.max(8, Math.round((row.count / categoryBreakdown.maxCount) * 100))
                  : 0;
              return (
                <Link
                  key={row.category}
                  href={`/karyakarta/issues?category=${encodeURIComponent(row.category)}`}
                  className="block py-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-lg px-1 -mx-1 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      {row.category}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono shrink-0">
                      {row.count} {row.count === 1 ? ui("Issue") : ui("Issues")}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${row.barColor}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            {ui("Top Issue:")}{" "}
            <strong className="text-slate-700 dark:text-slate-200">
              {categoryBreakdown.items[0]?.category || ui("Water Supply & Drainage")}
            </strong>
          </span>
          <Link
            href="/karyakarta/issues?new=1"
            className="text-[#1D61E0] dark:text-blue-400 font-bold hover:underline shrink-0"
          >
            {ui("+ Log New Issue →")}
          </Link>
        </div>
      </div>

      {/* ================================================================= */}
      {/* BOX 3 (RIGHT): ALLOCATED BOOTHS LOAD                              */}
      {/* ================================================================= */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {ui("ALLOCATED BOOTHS LOAD")}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ui("Cadre distribution & voter counts")}
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
              {booths.length} {booths.length === 1 ? ui("Station") : ui("Stations")}
            </span>
          </div>

          <div className="space-y-4">
            {booths.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {ui("No polling stations allocated yet.")}
              </div>
            ) : (
              booths.slice(0, 4).map((b, idx) => {
                const boothVoters = voters.filter(
                  (v) =>
                    v.boothNumber.replace(/^#/, "") === b.boothNumber.replace(/^#/, ""),
                );
                const surveyed = boothVoters.filter(
                  (v) => v.isVisited || !!(v.remarks || v.demand || v.scheme),
                ).length;
                const surveyedPct =
                  boothVoters.length > 0
                    ? Math.round((surveyed / boothVoters.length) * 100)
                    : 0;
                const labelNum = b.boothNumber.startsWith("#")
                  ? b.boothNumber
                  : `#${b.boothNumber}`;
                const barClass =
                  surveyedPct >= 50
                    ? "bg-cyan-500"
                    : surveyedPct > 0
                      ? "bg-orange-500"
                      : idx === 0
                        ? "bg-cyan-500"
                        : "bg-slate-300 dark:bg-slate-700";

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onFilterClick?.(`booth_${b.boothNumber}`)}
                    className="w-full text-left space-y-1.5 p-1.5 -mx-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                        {ui("Booth")} {labelNum} — {(b.totalVoters || boothVoters.length).toLocaleString()} {ui("Voters")}
                      </span>
                      <span className="font-mono font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                        {surveyedPct}{ui("% Surveyed")}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barClass}`}
                        style={{ width: `${surveyedPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
              <Share2 className="w-3 h-3" />
              <span>{stats.digitalSlipsSent} {ui("Shared")}</span>
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-semibold">
              <Printer className="w-3 h-3" />
              <span>{stats.slipsPrinted} {ui("Printed")}</span>
            </span>
          </div>

          <Link
            href="/karyakarta/booth-info"
            className="text-[#1D61E0] dark:text-blue-400 font-bold hover:underline shrink-0"
          >
            {ui("View Booth Directory →")}
          </Link>
        </div>
      </div>
    </div>
  );
}
