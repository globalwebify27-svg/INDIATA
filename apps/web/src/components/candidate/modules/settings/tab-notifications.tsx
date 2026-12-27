"use client";

import { useUiText } from "@/context/app-language";
import React from "react";
import { Lock, Bell, ShieldAlert } from "lucide-react";
import type {
  PortalProfileSettings,
  NotificationModuleRowConfig,
} from "@/lib/portal-settings-store";

interface TabNotificationsProps {
  settings: PortalProfileSettings;
  searchQuery: string;
  onUpdateNotifications: (rows: NotificationModuleRowConfig[]) => void;
}

const COMPULSORY_SYSTEM_ALERTS = [
  {
    id: "sys-sub",
    title: "Subscription Status, Renewal & Expiry Alerts",
    desc: "Critical activation approvals, expiry countdowns, and electoral dataset locks.",
  },
  {
    id: "sys-quota",
    title: "Quota Approval & Low Channel Credit Alerts",
    desc: "Notifications when Super Admin approves/rejects WhatsApp, SMS, or AI Voice quotas.",
  },
  {
    id: "sys-sec",
    title: "Security Login & Critical System Maintenance Alerts",
    desc: "Password changes, unrecognized device logins, and scheduled maintenance notices.",
  },
];

export function TabNotifications({
  settings,
  searchQuery,
  onUpdateNotifications,
}: TabNotificationsProps) {
  const ui = useUiText("settings");
  const q = searchQuery.trim().toLowerCase();

  const toggleCell = (
    key: string,
    channel: "webPortal" | "mobileWhatsApp"
  ) => {
    onUpdateNotifications(
      settings.moduleNotifications.map((row) =>
        row.key === key ? { ...row, [channel]: !row[channel] } : row
      )
    );
  };

  const handleBulkToggle = (enabled: boolean) => {
    onUpdateNotifications(
      settings.moduleNotifications.map((row) => ({
        ...row,
        webPortal: enabled,
        mobileWhatsApp: enabled,
      }))
    );
  };

  const filteredRows = settings.moduleNotifications.filter(
    (row) =>
      !q ||
      row.label.toLowerCase().includes(q) ||
      row.description.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5 text-xs">
      {/* Compulsory System Notifications (Locked ON) */}
      <div
        id="compulsory-system-notifications"
        className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#29364A] pb-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              {ui("Compulsory System Notifications (Locked ON)")}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Security and account-governance alerts are mandatory for the Candidate account.")}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
            <Lock className="w-3 h-3" /> {ui("Required")}
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-[#29364A]">
          {COMPULSORY_SYSTEM_ALERTS.map((item) => (
            <div key={item.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  {ui(item.title)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {ui(item.desc)}
                </span>
              </div>
              <span className="px-3 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0 inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> {ui("ALWAYS ON")}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 8-Row Section-Wise Notification Matrix Aligned with Audit Trails */}
      <div
        id="module-notification-matrix"
        className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-[#29364A] pb-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-600" />
              {ui("Section-Wise Notification Controls (Aligned with Audit Trails)")}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Configure Web Portal and Mobile / WhatsApp alerts independently per portal module.")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkToggle(true)}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              {ui("Enable All")}
            </button>
            <button
              type="button"
              onClick={() => handleBulkToggle(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
            >
              {ui("Disable All")}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0B101A] text-slate-500 font-bold uppercase text-[10px] border-b border-slate-200 dark:border-[#29364A]">
                <th className="py-3 px-4">{ui("Portal Section (Audit Category)")}</th>
                <th className="py-3 px-4 text-center">{ui("Web Portal")}</th>
                <th className="py-3 px-4 text-center">{ui("Mobile / WhatsApp")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364A]">
              {filteredRows.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-[#1B2638]/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 dark:text-white">{row.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                      {row.description}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => toggleCell(row.key, "webPortal")}
                      className={`px-3 py-1 rounded-full text-[10px] font-black transition cursor-pointer ${
                        row.webPortal
                          ? "bg-blue-600 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {row.webPortal ? ui("ON") : ui("OFF")}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => toggleCell(row.key, "mobileWhatsApp")}
                      className={`px-3 py-1 rounded-full text-[10px] font-black transition cursor-pointer ${
                        row.mobileWhatsApp
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {row.mobileWhatsApp ? ui("ON") : ui("OFF")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
