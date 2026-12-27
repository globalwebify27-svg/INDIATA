"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  Copy,
  Download,
  Edit3,
  FileCode2,
  History,
  Lock,
  Mail,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { INDIA_STATES_AND_UTS } from "../../data/india-geography";

export type NotificationViewMode =
  | "create"
  | "schedules"
  | "settings"
  | "templates"
  | "logs";

interface NotificationControlViewProps {
  activeView?: NotificationViewMode;
  onNavigateView?: (view: NotificationViewMode) => void;
}

const NOTIF_TYPES = [
  { key: "PUSH", label: "Push", desc: "Real-time system & ops alerts" },
  { key: "MARKETING", label: "Marketing", desc: "Offers, upgrades & feature launches" },
  { key: "UTILITY", label: "Utility", desc: "Recharges, renewals & low balances" },
  { key: "SERVICE", label: "Service", desc: "eKYC updates, credentials & APK builds" },
  { key: "SYSTEM", label: "System", desc: "Maintenance, SLA & mandatory security alerts" },
] as const;

const DYNAMIC_VARIABLES = [
  "{{name}}",
  "{{role}}",
  "{{constituency}}",
  "{{balance}}",
  "{{expiry_date}}",
];

const WEEKDAYS = [
  { idx: 1, label: "Mon" },
  { idx: 2, label: "Tue" },
  { idx: 3, label: "Wed" },
  { idx: 4, label: "Thu" },
  { idx: 5, label: "Fri" },
  { idx: 6, label: "Sat" },
  { idx: 0, label: "Sun" },
];

export function NotificationControlView({
  activeView = "create",
  onNavigateView,
}: NotificationControlViewProps) {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const [view, setView] = useState<NotificationViewMode>(activeView);
  const [loading, setLoading] = useState(false);

  // Composer State (strictly IN_APP_PUSH & EMAIL ONLY)
  const [composer, setComposer] = useState({
    notificationType: "UTILITY" as "PUSH" | "MARKETING" | "UTILITY" | "SERVICE" | "SYSTEM",
    priority: "NORMAL" as "NORMAL" | "HIGH" | "CRITICAL",
    targetRoles: ["CANDIDATES"] as Array<"DISTRIBUTORS" | "CANDIDATES" | "KARYAKARTAS">,
    stateFilter: "",
    districtFilter: "",
    electionCategoryFilter: "",
    planTierFilter: "",
    channels: ["IN_APP_PUSH", "EMAIL"] as Array<"IN_APP_PUSH" | "EMAIL">,
    activeLang: "en" as "en" | "mr" | "hi",
    enTitle: "",
    enBody: "",
    mrTitle: "",
    mrBody: "",
    hiTitle: "",
    hiBody: "",
    bannerUrl: "",
    ctaLabel: "",
    ctaUrl: "",
    scheduleType: "IMMEDIATE" as "IMMEDIATE" | "ONCE" | "RECURRING",
    scheduledAtIst: "",
    repeatFrequency: "WEEKLY" as "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM_CRON",
    everyHours: "6",
    weeklyDays: [1, 4] as number[],
    monthlyDay: "1",
    cronExpression: "0 9 * * 1,4",
    repeatTimeIst: "09:00",
    endCondition: "NEVER" as "NEVER" | "ON_DATE" | "AFTER_COUNT",
    endDateIst: "",
    maxOccurrences: "10",
  });
  const [submittingJob, setSubmittingJob] = useState(false);

  // Jobs list
  const [jobs, setJobs] = useState<any[]>([]);
  const [editingJob, setEditingJob] = useState<any | null>(null);

  // Matrix Settings
  const [matrixConfig, setMatrixConfig] = useState<any>(null);
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Templates
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateModal, setTemplateModal] = useState<{
    id?: string;
    code: string;
    name: string;
    notificationType: string;
    channel: "IN_APP_PUSH" | "EMAIL";
    language: "en" | "mr" | "hi";
    subject: string;
    body: string;
    isActive: boolean;
  } | null>(null);

  // Delivery Logs
  const [logs, setLogs] = useState<any[]>([]);
  const [logFilters, setLogFilters] = useState({
    notificationType: "ALL",
    channel: "ALL",
    role: "ALL",
    status: "ALL",
    fromDate: "",
    toDate: "",
  });
  const [inspectPayloadLog, setInspectPayloadLog] = useState<any | null>(null);

  useEffect(() => {
    setView(activeView);
  }, [activeView]);

  const switchView = (next: NotificationViewMode) => {
    setView(next);
    if (onNavigateView) onNavigateView(next);
  };

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getNotificationJobs();
      if (res.success) setJobs(res.data || []);
    } catch {
      toast(ui("Failed to load scheduled notification jobs."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getNotificationMatrixSettings();
      if (res.success) setMatrixConfig(res.data);
    } catch {
      toast(ui("Failed to load Role × Type notification matrix."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getNotificationTemplates();
      if (res.success) setTemplates(res.data || []);
    } catch {
      toast(ui("Failed to load notification templates."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getNotificationLogs(logFilters);
      if (res.success) setLogs(res.data || []);
    } catch {
      toast(ui("Failed to load delivery logs."), "error");
    } finally {
      setLoading(false);
    }
  }, [logFilters, toast, ui]);

  useEffect(() => {
    if (view === "schedules") void loadJobs();
    else if (view === "settings") void loadMatrix();
    else if (view === "templates") void loadTemplates();
    else if (view === "logs") void loadLogs();
  }, [view, loadJobs, loadMatrix, loadTemplates, loadLogs]);

  const currentLangTitle =
    composer.activeLang === "mr"
      ? composer.mrTitle
      : composer.activeLang === "hi"
        ? composer.hiTitle
        : composer.enTitle;
  const currentLangBody =
    composer.activeLang === "mr"
      ? composer.mrBody
      : composer.activeLang === "hi"
        ? composer.hiBody
        : composer.enBody;

  const setLangTitle = (val: string) => {
    if (composer.activeLang === "mr") setComposer((p) => ({ ...p, mrTitle: val }));
    else if (composer.activeLang === "hi") setComposer((p) => ({ ...p, hiTitle: val }));
    else setComposer((p) => ({ ...p, enTitle: val }));
  };

  const setLangBody = (val: string) => {
    if (composer.activeLang === "mr") setComposer((p) => ({ ...p, mrBody: val }));
    else if (composer.activeLang === "hi") setComposer((p) => ({ ...p, hiBody: val }));
    else setComposer((p) => ({ ...p, enBody: val }));
  };

  const handleDispatchOrSchedule = async (mode: "draft" | "test" | "launch") => {
    const resolvedTitle =
      composer.enTitle.trim() || composer.mrTitle.trim() || composer.hiTitle.trim();
    const resolvedBody =
      composer.enBody.trim() || composer.mrBody.trim() || composer.hiBody.trim();
    if (!resolvedTitle || !resolvedBody) {
      toast(ui("Enter a Title/Subject and Message Body."), "error");
      return;
    }
    if (composer.targetRoles.length === 0) {
      toast(ui("Select at least one target role."), "error");
      return;
    }
    if (composer.channels.length === 0) {
      toast(ui("Select In-App / Push, Email, or Both."), "error");
      return;
    }

    setSubmittingJob(true);
    try {
      const payload = {
        title: resolvedTitle,
        body: resolvedBody,
        notificationType: composer.notificationType,
        priority: composer.priority,
        targetRoles: composer.targetRoles,
        ...(composer.stateFilter ? { stateFilter: composer.stateFilter } : {}),
        ...(composer.districtFilter ? { districtFilter: composer.districtFilter } : {}),
        ...(composer.electionCategoryFilter
          ? { electionCategoryFilter: composer.electionCategoryFilter }
          : {}),
        ...(composer.planTierFilter ? { planTierFilter: composer.planTierFilter } : {}),
        channels: composer.channels,
        langContent: {
          en: { title: composer.enTitle, body: composer.enBody },
          mr: { title: composer.mrTitle, body: composer.mrBody },
          hi: { title: composer.hiTitle, body: composer.hiBody },
        },
        ...(composer.bannerUrl ? { bannerUrl: composer.bannerUrl } : {}),
        ...(composer.ctaLabel ? { ctaLabel: composer.ctaLabel } : {}),
        ...(composer.ctaUrl ? { ctaUrl: composer.ctaUrl } : {}),
        scheduleType: mode === "test" ? "IMMEDIATE" : composer.scheduleType,
        ...(composer.scheduledAtIst ? { scheduledAtIst: composer.scheduledAtIst } : {}),
        ...(composer.scheduleType === "RECURRING"
          ? {
              repeatFrequency: composer.repeatFrequency,
              everyHours: Number(composer.everyHours || 6),
              weeklyDays: composer.weeklyDays,
              monthlyDay: Number(composer.monthlyDay || 1),
              cronExpression: composer.cronExpression,
              repeatTimeIst: composer.repeatTimeIst,
              endCondition: composer.endCondition,
              ...(composer.endDateIst ? { endDateIst: composer.endDateIst } : {}),
              maxOccurrences: Number(composer.maxOccurrences || 10),
            }
          : {}),
        saveAsDraft: mode === "draft",
        sendTestToAdmin: mode === "test",
      };

      const res = await superAdminApi.createNotificationJob(payload);
      if (res.success) {
        if (mode === "draft") {
          toast(ui("Notification saved as Draft."), "info");
        } else if (mode === "test") {
          toast(
            ui("Test notification dispatched to your Super Admin account (") + String(res.data?.deliverySummary?.sentCount || 1) + " " + ui("channel(s))."),
            "success",
          );
        } else if (composer.scheduleType === "IMMEDIATE") {
          const sum = res.data?.deliverySummary;
          toast(
            ui("Broadcast sent! Delivered:") + " " + String(sum?.sentCount ?? 0) + ui(", Skipped:") + " " + String(sum?.skippedCount ?? 0) + ui(", Failed:") + " " + String(sum?.failedCount ?? 0) + ".",
            "success",
          );
        } else {
          toast(ui("Notification schedule saved to BullMQ & database."), "success");
          switchView("schedules");
        }
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Failed to dispatch notification.",
        "error",
      );
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleSaveMatrix = async (overrideCfg?: any) => {
    const cfg = overrideCfg || matrixConfig;
    if (!cfg) return;
    setSavingMatrix(true);
    try {
      const res = await superAdminApi.updateNotificationMatrixSettings({
        matrix: cfg.matrix,
        quietHoursEnabled: Boolean(cfg.quietHoursEnabled),
        quietHoursStart: cfg.quietHoursStart,
        quietHoursEnd: cfg.quietHoursEnd,
        dailyPushCap: Number(cfg.dailyPushCap || 5),
        dailyEmailCap: Number(cfg.dailyEmailCap || 2),
        retryMaxAttempts: Number(cfg.retryMaxAttempts || 3),
        retryBackoffMins: Number(cfg.retryBackoffMins || 15),
        killPush: Boolean(cfg.killPush),
        killEmail: Boolean(cfg.killEmail),
        pauseAllMarketing: Boolean(cfg.pauseAllMarketing),
        pauseAllNonCritical: Boolean(cfg.pauseAllNonCritical),
        criticalOverrideQuietHours: Boolean(cfg.criticalOverrideQuietHours),
      });
      if (res.success) {
        setMatrixConfig(res.data);
        toast(ui("Notification matrix, guardrails & kill switches saved."), "success");
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to save policy.", "error");
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleExportLogsCsv = () => {
    const header = [
      "ID",
      "Job/Trigger",
      "Type",
      "Channel",
      "Role",
      "Recipient",
      "Status",
      "Sent At (IST)",
      "Error",
    ];
    const lines = [
      header.join(","),
      ...logs.map((l) =>
        [
          l.id,
          l.jobTitle,
          l.notificationType,
          l.channel,
          l.recipientRole,
          l.recipientTarget,
          l.status,
          l.sentAtIst,
          l.errorMessage,
        ]
          .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `notification-delivery-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedStateObj = useMemo(
    () => INDIA_STATES_AND_UTS.find((s) => s.name === composer.stateFilter),
    [composer.stateFilter],
  );

  return (
    <div className="space-y-6">
      {/* Header & 5-View Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6]">
              {ui("Notification Control Center (Push & Email Only)")}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-blue-50 text-[#2087FE] dark:bg-[#2087FE]/15 dark:text-blue-300 border border-[#2087FE]/30">
              {ui("In-App Push + Email Only")}
            </span>
          </div>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Strictly routes Web Push, Mobile FCM & SMTP Email notifications in Asia/Kolkata (IST). WhatsApp & SMS remain exclusive to Broadcast Campaigns.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F5F9] dark:bg-[#041827] p-1 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554]">
          {(
            [
              { key: "create", label: "Broadcast & Create", icon: Send },
              { key: "schedules", label: "Scheduled Jobs", icon: CalendarClock },
              { key: "settings", label: "Role & Types Matrix", icon: Sliders },
              { key: "templates", label: "Event Templates", icon: FileCode2 },
              { key: "logs", label: "Delivery Logs", icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchView(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  view === t.key
                    ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                    : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= VIEW A: BROADCAST & CREATE HUB ================= */}
      {view === "create" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] p-6 shadow-xs space-y-5 text-xs">
            {/* 1. Notification Type + Priority */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase text-[#717785] block">
                {ui("1. Notification Type *")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {NOTIF_TYPES.map((t) => {
                  const selected = composer.notificationType === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() =>
                        setComposer((p) => ({ ...p, notificationType: t.key }))
                      }
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        selected
                          ? "border-[#2087FE] bg-blue-50/70 dark:bg-[#2087FE]/15 ring-1 ring-[#2087FE]"
                          : "border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                      }`}
                    >
                      <p className="font-bold text-[#010627] dark:text-white">
                        {t.label}
                      </p>
                      <p className="text-[10px] text-[#717785] mt-0.5 leading-tight">
                        {t.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Target Audience & Narrowing Filters */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-3">
              <label className="text-[11px] font-bold uppercase text-[#717785] block">
                {ui("2. Target Audience Roles (Multi-Select) *")}
              </label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: "DISTRIBUTORS", label: "Distributors" },
                    { key: "CANDIDATES", label: "Candidates" },
                    { key: "KARYAKARTAS", label: "Karyakartas" },
                  ] as const
                ).map((role) => {
                  const active = composer.targetRoles.includes(role.key);
                  return (
                    <button
                      key={role.key}
                      type="button"
                      onClick={() =>
                        setComposer((p) => ({
                          ...p,
                          targetRoles: active
                            ? p.targetRoles.filter((r) => r !== role.key)
                            : [...p.targetRoles, role.key],
                        }))
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                        active
                          ? "bg-[#2087FE] border-[#2087FE] text-white"
                          : "bg-white dark:bg-[#062237] border-[#ACB9D1] dark:border-[#0e3554] text-[#475569] dark:text-slate-300"
                      }`}
                    >
                      {role.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                <select
                  value={composer.stateFilter}
                  onChange={(e) =>
                    setComposer((p) => ({
                      ...p,
                      stateFilter: e.target.value,
                      districtFilter: "",
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                >
                  <option value="">{ui("All States / UTs")}</option>
                  {INDIA_STATES_AND_UTS.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={composer.districtFilter}
                  onChange={(e) =>
                    setComposer((p) => ({ ...p, districtFilter: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                >
                  <option value="">{ui("All Districts")}</option>
                  {(selectedStateObj?.districts || []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={composer.electionCategoryFilter}
                  onChange={(e) =>
                    setComposer((p) => ({
                      ...p,
                      electionCategoryFilter: e.target.value,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                >
                  <option value="">{ui("All Election Tiers")}</option>
                  <option value="LOK_SABHA">{ui("Lok Sabha")}</option>
                  <option value="VIDHAN_SABHA">{ui("Vidhan Sabha")}</option>
                  <option value="MUNICIPAL">{ui("Municipal Corp")}</option>
                  <option value="ZILLA_PARISHAD">{ui("Zilla Parishad")}</option>
                </select>
                <select
                  value={composer.planTierFilter}
                  onChange={(e) =>
                    setComposer((p) => ({ ...p, planTierFilter: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                >
                  <option value="">{ui("All Plan Tiers")}</option>
                  <option value="TRIAL_5D">{ui("Trial 5D")}</option>
                  <option value="OFFICE_1M">{ui("Office 1M")}</option>
                  <option value="OFFICE_12M">{ui("Office 12M")}</option>
                  <option value="ELECTION_MODULE">{ui("Election Module")}</option>
                </select>
              </div>
            </div>

            {/* 3. Delivery Channel (Push + Email ONLY) & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase text-[#717785] block">
                  {ui("3. Delivery Channels (Push & Email Only) *")}
                </label>
                <div className="flex items-center gap-3">
                  {(
                    [
                      { key: "IN_APP_PUSH", label: "In-App / Push (FCM)", icon: Bell },
                      { key: "EMAIL", label: "Email (SMTP)", icon: Mail },
                    ] as const
                  ).map((ch) => {
                    const checked = composer.channels.includes(ch.key);
                    const Icon = ch.icon;
                    return (
                      <label
                        key={ch.key}
                        className={`flex-1 p-3 rounded-xl border cursor-pointer flex items-center gap-2 font-bold ${
                          checked
                            ? "border-[#2087FE] bg-blue-50/70 dark:bg-[#2087FE]/15 text-[#2087FE]"
                            : "border-[#ACB9D1] dark:border-[#0e3554]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setComposer((p) => ({
                              ...p,
                              channels: checked
                                ? p.channels.filter((x) => x !== ch.key)
                                : [...p.channels, ch.key],
                            }))
                          }
                        />
                        <Icon className="w-4 h-4" />
                        <span>{ch.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-[#717785] block mb-2">
                  {ui("Delivery Priority")}
                </label>
                <select
                  value={composer.priority}
                  onChange={(e) =>
                    setComposer((p) => ({
                      ...p,
                      priority: e.target.value as any,
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                >
                  <option value="NORMAL">{ui("Normal (Respects Quiet Hours & Caps)")}</option>
                  <option value="HIGH">{ui("High Priority")}</option>
                  <option value="CRITICAL">{ui("Critical / System Override")}</option>
                </select>
              </div>
            </div>

            {/* 4. Multilingual Content Builder */}
            <div className="space-y-3 pt-2 border-t border-[#E2E8F0] dark:border-[#0e3554]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold uppercase text-[#717785]">
                  {ui("4. Content Builder (English / मराठी / हिन्दी)")}
                </label>
                <div className="flex items-center gap-1 bg-[#F1F5F9] dark:bg-[#041827] p-0.5 rounded-lg">
                  {(
                    [
                      { code: "en", label: "English" },
                      { code: "mr", label: "Marathi (देवनागरी)" },
                      { code: "hi", label: "Hindi (हिन्दी)" },
                    ] as const
                  ).map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => setComposer((p) => ({ ...p, activeLang: l.code }))}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                        composer.activeLang === l.code
                          ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                          : "text-[#717785]"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={currentLangTitle}
                onChange={(e) => setLangTitle(e.target.value)}
                placeholder={ui("Notification Title / Email Subject *")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
              />

              <textarea
                rows={4}
                value={currentLangBody}
                onChange={(e) => setLangBody(e.target.value)}
                placeholder={ui("Write notification message... Click variable pills below to insert dynamic fields *")}
                className="w-full p-3.5 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#717785] font-semibold mr-1">
                  {ui("Insert Variable:")}
                </span>
                {DYNAMIC_VARIABLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setLangBody(`${currentLangBody} ${v}`.trimStart())}
                    className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-[#2087FE]/15 text-[#2087FE] font-mono text-[11px] font-bold hover:bg-blue-100"
                  >
                    {ui(v)}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={composer.bannerUrl}
                  onChange={(e) =>
                    setComposer((p) => ({ ...p, bannerUrl: e.target.value }))
                  }
                  placeholder={ui("Optional Banner Image URL")}
                  className="px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                />
                <input
                  type="text"
                  value={composer.ctaLabel}
                  onChange={(e) =>
                    setComposer((p) => ({ ...p, ctaLabel: e.target.value }))
                  }
                  placeholder={ui("Optional CTA Label (e.g. Renew Now)")}
                  className="px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                />
                <input
                  type="text"
                  value={composer.ctaUrl}
                  onChange={(e) =>
                    setComposer((p) => ({ ...p, ctaUrl: e.target.value }))
                  }
                  placeholder={ui("CTA Deep Link or URL")}
                  className="px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                />
              </div>
            </div>
          </div>

          {/* Right Column: IST Delivery Timing & Repeat Interval + Actions */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] p-6 shadow-xs space-y-5 text-xs flex flex-col justify-between">
            <div className="space-y-4">
              <label className="text-[11px] font-bold uppercase text-[#717785] block">
                {ui("5. Delivery Timing & Repeat Interval (Asia/Kolkata IST)")}
              </label>

              <div className="grid grid-cols-3 gap-1.5 bg-[#F1F5F9] dark:bg-[#041827] p-1 rounded-xl">
                {(
                  [
                    { key: "IMMEDIATE", label: "Immediate" },
                    { key: "ONCE", label: "Schedule Once" },
                    { key: "RECURRING", label: "Recurring" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() =>
                      setComposer((p) => ({ ...p, scheduleType: mode.key }))
                    }
                    className={`py-2 rounded-lg text-[11px] font-bold ${
                      composer.scheduleType === mode.key
                        ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                        : "text-[#717785]"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {composer.scheduleType === "ONCE" && (
                <div>
                  <label className="block font-semibold mb-1">
                    {ui("Scheduled Date & Time (IST)")}
                  </label>
                  <input
                    type="datetime-local"
                    value={composer.scheduledAtIst}
                    onChange={(e) =>
                      setComposer((p) => ({ ...p, scheduledAtIst: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
              )}

              {composer.scheduleType === "RECURRING" && (
                <div className="space-y-3 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554]">
                  <div>
                    <label className="block font-semibold mb-1">{ui("Repeat Frequency")}</label>
                    <select
                      value={composer.repeatFrequency}
                      onChange={(e) =>
                        setComposer((p) => ({
                          ...p,
                          repeatFrequency: e.target.value as any,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                    >
                      <option value="HOURLY">{ui("Every X Hours")}</option>
                      <option value="DAILY">{ui("Daily")}</option>
                      <option value="WEEKLY">{ui("Weekly (Select Days)")}</option>
                      <option value="MONTHLY">{ui("Monthly (Select Date)")}</option>
                      <option value="CUSTOM_CRON">{ui("Custom Cron Expression")}</option>
                    </select>
                  </div>

                  {composer.repeatFrequency === "HOURLY" && (
                    <div>
                      <label className="block font-semibold mb-1">{ui("Every X Hours")}</label>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={composer.everyHours}
                        onChange={(e) =>
                          setComposer((p) => ({ ...p, everyHours: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-[#ACB9D1] bg-white dark:bg-[#062237]"
                      />
                    </div>
                  )}

                  {composer.repeatFrequency === "WEEKLY" && (
                    <div>
                      <label className="block font-semibold mb-1">{ui("Select Days")}</label>
                      <div className="flex flex-wrap gap-1">
                        {WEEKDAYS.map((d) => {
                          const on = composer.weeklyDays.includes(d.idx);
                          return (
                            <button
                              key={d.idx}
                              type="button"
                              onClick={() =>
                                setComposer((p) => ({
                                  ...p,
                                  weeklyDays: on
                                    ? p.weeklyDays.filter((x) => x !== d.idx)
                                    : [...p.weeklyDays, d.idx],
                                }))
                              }
                              className={`px-2 py-1 rounded text-[10.5px] font-bold ${
                                on
                                  ? "bg-[#2087FE] text-white"
                                  : "bg-white dark:bg-[#062237] border border-[#ACB9D1]"
                              }`}
                            >
                              {ui(d.label)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {composer.repeatFrequency === "MONTHLY" && (
                    <div>
                      <label className="block font-semibold mb-1">
                        {ui("Day of Month (1-28)")}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={composer.monthlyDay}
                        onChange={(e) =>
                          setComposer((p) => ({ ...p, monthlyDay: e.target.value }))
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-[#ACB9D1] bg-white dark:bg-[#062237]"
                      />
                    </div>
                  )}

                  {composer.repeatFrequency === "CUSTOM_CRON" && (
                    <div>
                      <label className="block font-semibold mb-1">{ui("Cron Expression")}</label>
                      <input
                        type="text"
                        value={composer.cronExpression}
                        onChange={(e) =>
                          setComposer((p) => ({ ...p, cronExpression: e.target.value }))
                        }
                        placeholder="0 9 * * 1,4"
                        className="w-full px-3 py-1.5 rounded-lg border border-[#ACB9D1] bg-white dark:bg-[#062237] font-mono"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">{ui("Run Time (IST)")}</label>
                    <input
                      type="time"
                      value={composer.repeatTimeIst}
                      onChange={(e) =>
                        setComposer((p) => ({ ...p, repeatTimeIst: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-[#ACB9D1] bg-white dark:bg-[#062237]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">{ui("End Condition")}</label>
                    <select
                      value={composer.endCondition}
                      onChange={(e) =>
                        setComposer((p) => ({ ...p, endCondition: e.target.value as any }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-[#ACB9D1] bg-white dark:bg-[#062237]"
                    >
                      <option value="NEVER">{ui("Never Ends")}</option>
                      <option value="ON_DATE">{ui("End On Date")}</option>
                      <option value="AFTER_COUNT">{ui("End After X Occurrences")}</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-4 border-t border-[#E2E8F0] dark:border-[#0e3554]">
              <button
                type="button"
                disabled={submittingJob}
                onClick={() => handleDispatchOrSchedule("launch")}
                className="w-full py-2.5 rounded-xl bg-[#2087FE] hover:bg-[#166FE0] text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submittingJob
                  ? ui("Processing...")
                  : composer.scheduleType === "IMMEDIATE"
                    ? ui("Launch Now")
                    : ui("Launch / Schedule Job")}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={submittingJob}
                  onClick={() => handleDispatchOrSchedule("test")}
                  className="py-2 rounded-xl border border-[#2087FE] text-[#2087FE] font-bold"
                >
                  {ui("Send Test to Admin")}
                </button>
                <button
                  type="button"
                  disabled={submittingJob}
                  onClick={() => handleDispatchOrSchedule("draft")}
                  className="py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] font-bold"
                >
                  {ui("Save as Draft")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW B: SCHEDULED & RECURRING JOBS ================= */}
      {view === "schedules" && (
        <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#010627] dark:text-white">
              {ui("Scheduled & Recurring Notification Jobs (")}{jobs.length})
            </h3>
            <button
              type="button"
              onClick={() => void loadJobs()}
              className="text-xs font-semibold text-[#2087FE] flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {ui("Refresh")}
            </button>
          </div>
          <table className="w-full text-left border-collapse min-w-[920px] text-xs">
            <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
              <tr>
                <th className="py-3 px-4">{ui("Job Name")}</th>
                <th className="py-3 px-4">{ui("Type")}</th>
                <th className="py-3 px-4">{ui("Channels")}</th>
                <th className="py-3 px-4">{ui("Audience")}</th>
                <th className="py-3 px-4">{ui("Repeat Interval")}</th>
                <th className="py-3 px-4">{ui("Next Run")}</th>
                <th className="py-3 px-4">{ui("Status")}</th>
                <th className="py-3 px-4 text-right">{ui("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554]">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="py-3.5 px-4 font-bold text-[#010627] dark:text-white">
                    {j.title}
                    <p className="text-[10.5px] font-normal text-[#717785]">
                      {ui("Deliveries:")} {j.deliveriesCount}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 font-semibold">{j.notificationType}</td>
                  <td className="py-3.5 px-4">
                    <div className="flex flex-wrap gap-1">
                      {(j.channels || []).map((ch: string) => (
                        <span
                          key={ch}
                          className="px-2 py-0.5 rounded bg-blue-50 text-[#2087FE] text-[10px] font-bold"
                        >
                          {ch === "IN_APP_PUSH" ? ui("Push") : ui("Email")}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-[11px]">{j.targetScope}</td>
                  <td className="py-3.5 px-4 text-[11px]">{j.repeatLabel}</td>
                  <td className="py-3.5 px-4 font-mono text-[11px]">
                    {j.nextRunAt ? new Date(j.nextRunAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        j.status === "ACTIVE" || j.status === "SENT"
                          ? "bg-emerald-100 text-emerald-800"
                          : j.status === "PAUSED"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {j.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingJob(j)}
                        title={ui("Edit Schedule")}
                        className="p-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await superAdminApi.toggleNotificationJobPause(j.id);
                          toast(ui("Toggled job status."), "info");
                          void loadJobs();
                        }}
                        title={j.status === "PAUSED" ? ui("Resume") : ui("Pause")}
                        className="p-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554]"
                      >
                        {j.status === "PAUSED" ? (
                          <Play className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Pause className="w-3.5 h-3.5 text-amber-600" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await superAdminApi.runNotificationJobNow(j.id);
                          toast(
                            ui("Executed job:") + " " + String(r.data?.sentCount || 0) + " " + ui("sent,") + " " + String(r.data?.skippedCount || 0) + " " + ui("skipped."),
                            "success",
                          );
                          void loadJobs();
                        }}
                        className="px-2 py-1 rounded-lg bg-[#2087FE] text-white text-[10.5px] font-bold"
                      >
                        {ui("Run Now")}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await superAdminApi.duplicateNotificationJob(j.id);
                          toast(ui("Job duplicated as Draft."), "success");
                          void loadJobs();
                        }}
                        title={ui("Duplicate")}
                        className="p-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554]"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await superAdminApi.deleteNotificationJob(j.id);
                          toast(ui("Notification job deleted."), "info");
                          void loadJobs();
                        }}
                        title={ui("Delete")}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {jobs.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#717785]">
                    {ui("No scheduled or recurring notification jobs created yet.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= VIEW C: ROLE × TYPE SETTINGS MATRIX & KILL SWITCHES ================= */}
      {view === "settings" && matrixConfig && (
        <div className="space-y-6 text-xs">
          {/* Emergency Kill Switches */}
          <div className="p-5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                  {ui("Emergency Notification Kill Switches")}
                </h3>
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  {ui("Immediately halts outbound delivery queues without losing scheduled job definitions.")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: "pauseAllMarketing", label: "Pause All Marketing" },
                  { key: "pauseAllNonCritical", label: "Pause All Non-Critical" },
                  { key: "killPush", label: "Kill All Push" },
                  { key: "killEmail", label: "Kill All Email" },
                ] as const
              ).map((sw) => {
                const active = Boolean(matrixConfig[sw.key]);
                return (
                  <button
                    key={sw.key}
                    type="button"
                    onClick={() => {
                      const next = { ...matrixConfig, [sw.key]: !active };
                      setMatrixConfig(next);
                      void handleSaveMatrix(next);
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition-all ${
                      active
                        ? "bg-rose-600 border-rose-600 text-white"
                        : "bg-white dark:bg-[#062237] border-rose-300 text-rose-700"
                    }`}
                  >
                    {sw.label}: {active ? ui("ON") : ui("OFF")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role × Type × Channel Toggle Matrix */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#0e3554] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#010627] dark:text-white">
                  {ui("Role × Notification Type × Channel Matrix")}
                </h3>
                <p className="text-[11px] text-[#717785]">
                  {ui("System alerts remain mandatory (non-opt-out) for end users; Super Admin controls channel routing here.")}
                </p>
              </div>
              <button
                type="button"
                disabled={savingMatrix}
                onClick={() => handleSaveMatrix()}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {savingMatrix ? ui("Saving...") : ui("Save Matrix & Rules")}
              </button>
            </div>

            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Notification Type")}</th>
                  {(["DISTRIBUTORS", "CANDIDATES", "KARYAKARTAS"] as const).map((r) => (
                    <th key={r} className="py-3 px-4 text-center">
                      {r} {ui("(Push / Email)")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554]">
                {NOTIF_TYPES.map((nt) => (
                  <tr key={nt.key}>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#010627] dark:text-white flex items-center gap-1.5">
                        {nt.label}
                        {nt.key === "SYSTEM" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[9.5px]">
                            <Lock className="w-2.5 h-2.5" />
                            {ui("Mandatory")}
                          </span>
                        )}
                      </p>
                      <p className="text-[10.5px] text-[#717785]">{nt.desc}</p>
                    </td>
                    {(["DISTRIBUTORS", "CANDIDATES", "KARYAKARTAS"] as const).map((role) => {
                      const cell = matrixConfig.matrix?.[role]?.[nt.key] || {
                        IN_APP_PUSH: true,
                        EMAIL: true,
                      };
                      const toggleCell = (ch: "IN_APP_PUSH" | "EMAIL") => {
                        setMatrixConfig((prev: any) => ({
                          ...prev,
                          matrix: {
                            ...prev.matrix,
                            [role]: {
                              ...(prev.matrix?.[role] || {}),
                              [nt.key]: {
                                ...cell,
                                [ch]: !cell[ch],
                              },
                            },
                          },
                        }));
                      };
                      return (
                        <td key={role} className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleCell("IN_APP_PUSH")}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                                cell.IN_APP_PUSH
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {ui("Push:")} {cell.IN_APP_PUSH ? ui("ON") : ui("OFF")}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCell("EMAIL")}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold ${
                                cell.EMAIL
                                  ? "bg-blue-100 text-[#2087FE]"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {ui("Email:")} {cell.EMAIL ? ui("ON") : ui("OFF")}
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Quiet Hours, Frequency Caps & Retry Policy */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold">{ui("Quiet Hours (IST)")}</h4>
                <input
                  type="checkbox"
                  checked={Boolean(matrixConfig.quietHoursEnabled)}
                  onChange={(e) =>
                    setMatrixConfig((p: any) => ({
                      ...p,
                      quietHoursEnabled: e.target.checked,
                    }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">{ui("Start (IST)")}</label>
                  <input
                    type="time"
                    value={matrixConfig.quietHoursStart}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({ ...p, quietHoursStart: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">{ui("End (IST)")}</label>
                  <input
                    type="time"
                    value={matrixConfig.quietHoursEnd}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({ ...p, quietHoursEnd: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(matrixConfig.criticalOverrideQuietHours)}
                  onChange={(e) =>
                    setMatrixConfig((p: any) => ({
                      ...p,
                      criticalOverrideQuietHours: e.target.checked,
                    }))
                  }
                />
                {ui("Allow Critical / System alerts during Quiet Hours")}
              </label>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] space-y-3">
              <h4 className="font-bold">{ui("Marketing Frequency Caps")}</h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">
                    {ui("Push Cap / Day")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={matrixConfig.dailyPushCap}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({ ...p, dailyPushCap: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">
                    {ui("Email Cap / Day")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={matrixConfig.dailyEmailCap}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({ ...p, dailyEmailCap: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] space-y-3">
              <h4 className="font-bold">{ui("Delivery Retry Policy")}</h4>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">
                    {ui("Max Retries")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={matrixConfig.retryMaxAttempts}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({
                        ...p,
                        retryMaxAttempts: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] text-[#717785] block mb-1">
                    {ui("Backoff (Mins)")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={matrixConfig.retryBackoffMins}
                    onChange={(e) =>
                      setMatrixConfig((p: any) => ({
                        ...p,
                        retryBackoffMins: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW D: TEMPLATES & EVENT TRIGGERS ================= */}
      {view === "templates" && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554]">
            <div>
              <h3 className="text-sm font-bold text-[#010627] dark:text-white">
                {ui("Multilingual Event Templates (")}{templates.length})
              </h3>
              <p className="text-[11px] text-[#717785]">
                {ui("Automated event templates (EN / MR / HI) for onboarding, eKYC alerts, credit thresholds & maintenance notices.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setTemplateModal({
                  code: "",
                  name: "",
                  notificationType: "SERVICE",
                  channel: "EMAIL",
                  language: "en",
                  subject: "",
                  body: "",
                  isActive: true,
                })
              }
              className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {ui("Add Event Template")}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] flex flex-col justify-between space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-bold text-[#2087FE]">
                      {tpl.code} • {tpl.language.toUpperCase()}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await superAdminApi.updateNotificationTemplate(tpl.id, {
                          isActive: !tpl.isActive,
                        });
                        toast(ui("Template trigger updated."), "info");
                        void loadTemplates();
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        tpl.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {tpl.isActive ? ui("ON") : ui("OFF")}
                    </button>
                  </div>
                  <h4 className="text-sm font-bold text-[#010627] dark:text-white">
                    {tpl.name}
                  </h4>
                  <p className="text-[11px] font-semibold text-[#717785]">
                    {tpl.channel === "IN_APP_PUSH" ? ui("In-App / Push") : ui("Email")} •{" "}
                    {tpl.notificationType}
                  </p>
                  {tpl.subject && (
                    <p className="text-[11px] font-semibold text-[#010627] dark:text-slate-200">
                      {ui("Subject:")} {tpl.subject}
                    </p>
                  )}
                  <p className="text-[11px] text-[#717785] line-clamp-3">{tpl.body}</p>
                </div>

                <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#0e3554] flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateModal({
                        id: tpl.id,
                        code: tpl.code,
                        name: tpl.name,
                        notificationType: tpl.notificationType,
                        channel: tpl.channel,
                        language: tpl.language,
                        subject: tpl.subject || "",
                        body: tpl.body,
                        isActive: tpl.isActive,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] text-[11px] font-bold"
                  >
                    {ui("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await superAdminApi.deleteNotificationTemplate(tpl.id);
                      toast(ui("Template removed."), "info");
                      void loadTemplates();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 text-[11px] font-bold"
                  >
                    {ui("Delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= VIEW E: DELIVERY LOGS & HISTORY ================= */}
      {view === "logs" && (
        <div className="space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
            <select
              value={logFilters.notificationType}
              onChange={(e) =>
                setLogFilters((p) => ({ ...p, notificationType: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            >
              <option value="ALL">{ui("All Types")}</option>
              {NOTIF_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
            <select
              value={logFilters.channel}
              onChange={(e) =>
                setLogFilters((p) => ({ ...p, channel: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            >
              <option value="ALL">{ui("All Channels (Push/Email)")}</option>
              <option value="IN_APP_PUSH">{ui("In-App / Push")}</option>
              <option value="EMAIL">{ui("Email")}</option>
            </select>
            <select
              value={logFilters.role}
              onChange={(e) =>
                setLogFilters((p) => ({ ...p, role: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            >
              <option value="ALL">{ui("All Roles")}</option>
              <option value="DISTRIBUTOR">{ui("Distributors")}</option>
              <option value="CANDIDATE_ADMIN">{ui("Candidates")}</option>
              <option value="KARYAKARTA">{ui("Karyakartas")}</option>
            </select>
            <select
              value={logFilters.status}
              onChange={(e) =>
                setLogFilters((p) => ({ ...p, status: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            >
              <option value="ALL">{ui("All Statuses")}</option>
              <option value="SENT">{ui("Sent / Delivered")}</option>
              <option value="FAILED">{ui("Failed")}</option>
              <option value="SKIPPED">{ui("Skipped")}</option>
            </select>
            <input
              type="date"
              value={logFilters.fromDate}
              onChange={(e) =>
                setLogFilters((p) => ({ ...p, fromDate: e.target.value }))
              }
              className="px-2.5 py-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            <button
              type="button"
              onClick={handleExportLogsCsv}
              className="px-3 py-2 rounded-lg bg-[#2087FE] text-white font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {ui("Export Logs (CSV)")}
            </button>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Notification ID")}</th>
                  <th className="py-3 px-4">{ui("Job / Trigger")}</th>
                  <th className="py-3 px-4">{ui("Type")}</th>
                  <th className="py-3 px-4">{ui("Channel")}</th>
                  <th className="py-3 px-4">{ui("Role & Recipient")}</th>
                  <th className="py-3 px-4">{ui("Status")}</th>
                  <th className="py-3 px-4">{ui("Sent At (IST)")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#2087FE]">
                      {l.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="py-3 px-4 font-bold">{l.jobTitle}</td>
                    <td className="py-3 px-4">{l.notificationType}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2087FE] text-[10.5px] font-bold">
                        {l.channel === "IN_APP_PUSH" ? ui("In-App/Push") : ui("Email")}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold">{l.recipientName}</p>
                      <p className="text-[10.5px] text-[#717785]">
                        {l.recipientRole} • {l.recipientTarget}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          l.status === "SENT" || l.status === "DELIVERED"
                            ? "bg-emerald-100 text-emerald-800"
                            : l.status === "FAILED"
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">{l.sentAtIst} {ui("IST")}</td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectPayloadLog(l)}
                        className="px-2 py-1 rounded border border-[#ACB9D1] text-[10.5px] font-semibold"
                      >
                        {ui("View Payload")}
                      </button>
                      {l.status === "FAILED" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await superAdminApi.retryNotificationLog(l.id);
                            toast(ui("Retry queued & marked Sent."), "success");
                            void loadLogs();
                          }}
                          className="px-2 py-1 rounded bg-amber-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {ui("Retry")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#717785]">
                      {ui("No delivery logs match your filter criteria.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT TEMPLATE */}
      {templateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (templateModal.id) {
                  await superAdminApi.updateNotificationTemplate(
                    templateModal.id,
                    templateModal,
                  );
                  toast(ui("Template updated."), "success");
                } else {
                  await superAdminApi.createNotificationTemplate(templateModal);
                  toast(ui("Template created."), "success");
                }
                setTemplateModal(null);
                void loadTemplates();
              } catch (err: unknown) {
                toast(
                  err instanceof Error ? err.message : "Failed to save template.",
                  "error",
                );
              }
            }}
            className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {templateModal.id ? ui("Edit Notification Template") : ui("New Notification Template")}
              </h3>
              <button type="button" onClick={() => setTemplateModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                value={templateModal.code}
                onChange={(e) =>
                  setTemplateModal({ ...templateModal, code: e.target.value })
                }
                placeholder={ui("Event Code (e.g. AI_CREDITS_LOW)")}
                className="px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827] font-mono"
              />
              <input
                required
                value={templateModal.name}
                onChange={(e) =>
                  setTemplateModal({ ...templateModal, name: e.target.value })
                }
                placeholder={ui("Display Name")}
                className="px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
              />
              <select
                value={templateModal.channel}
                onChange={(e) =>
                  setTemplateModal({
                    ...templateModal,
                    channel: e.target.value as "IN_APP_PUSH" | "EMAIL",
                  })
                }
                className="px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
              >
                <option value="IN_APP_PUSH">{ui("In-App / Push")}</option>
                <option value="EMAIL">{ui("Email")}</option>
              </select>
              <select
                value={templateModal.language}
                onChange={(e) =>
                  setTemplateModal({
                    ...templateModal,
                    language: e.target.value as "en" | "mr" | "hi",
                  })
                }
                className="px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
              >
                <option value="en">{ui("English")}</option>
                <option value="mr">{ui("Marathi")}</option>
                <option value="hi">{ui("Hindi")}</option>
              </select>
            </div>
            <input
              value={templateModal.subject}
              onChange={(e) =>
                setTemplateModal({ ...templateModal, subject: e.target.value })
              }
              placeholder={ui("Title / Email Subject")}
              className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            <textarea
              required
              rows={4}
              value={templateModal.body}
              onChange={(e) =>
                setTemplateModal({ ...templateModal, body: e.target.value })
              }
              placeholder={ui("Template body...")}
              className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTemplateModal(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] font-bold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
              >
                {ui("Save Template")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT SCHEDULED JOB */}
      {editingJob && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await superAdminApi.updateNotificationJob(editingJob.id, {
                title: editingJob.title,
                body: editingJob.body,
                cronExpression: editingJob.cronExpression || undefined,
              });
              toast(ui("Job updated cleanly."), "success");
              setEditingJob(null);
              void loadJobs();
            }}
            className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{ui("Edit Scheduled Job")}</h3>
              <button type="button" onClick={() => setEditingJob(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={editingJob.title}
              onChange={(e) =>
                setEditingJob({ ...editingJob, title: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            {editingJob.scheduleType === "RECURRING" && (
              <input
                value={editingJob.cronExpression || ""}
                onChange={(e) =>
                  setEditingJob({ ...editingJob, cronExpression: e.target.value })
                }
                placeholder={ui("Cron Expression (IST)")}
                className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827] font-mono"
              />
            )}
            <textarea
              rows={3}
              value={editingJob.body}
              onChange={(e) =>
                setEditingJob({ ...editingJob, body: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-[#ACB9D1] bg-[#F8FAFC] dark:bg-[#041827]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] font-bold"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
              >
                {ui("Save Changes")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: VIEW DELIVERY PAYLOAD */}
      {inspectPayloadLog && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{ui("Delivery Payload")}</h3>
              <button type="button" onClick={() => setInspectPayloadLog(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-bold">{inspectPayloadLog.jobTitle}</p>
            <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] whitespace-pre-wrap">
              {inspectPayloadLog.payloadBody || ui("System event payload")}
            </div>
            {inspectPayloadLog.errorMessage && (
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{inspectPayloadLog.errorMessage}</span>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectPayloadLog(null)}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
