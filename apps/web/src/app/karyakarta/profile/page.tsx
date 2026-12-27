"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  UserCheck,
  Smartphone,
  Printer,
  Globe,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { useKaryakartaAuth } from "../../../karyakarta/context/karyakarta-auth-context";
import { useKaryakartaLanguage } from "../../../karyakarta/context/karyakarta-language-context";
import { LanguageType } from "../../../karyakarta/types/karyakarta.types";

export default function ProfilePage() {
  const ui = useUiText("karyakarta");
  const router = useRouter();
  const { user, logout, setMockAccount } = useKaryakartaAuth();
  const { language, setLanguage, t } = useKaryakartaLanguage();

  const [paperWidth, setPaperWidth] = useState<"80mm" | "58mm">("80mm");
  const [autoCut, setAutoCut] = useState(true);
  const [slipLanguage, setSlipLanguage] = useState<"BILINGUAL" | "MARATHI_ONLY">("BILINGUAL");
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveToast("Workstation & printer preferences saved successfully!");
    setTimeout(() => setSaveToast(null), 3000);
  };

  const handleTestPrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Toast */}
      {saveToast && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 animate-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <p className="text-sm font-semibold">{saveToast}</p>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400">
              {ui("Field Cadre Credentials")}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {ui("INDIATA Platform Build 5.0.4-LOKSABHA")}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-[#2087fe]" />
            {t("profile.title", "Karyakarta Profile & Field Workstation")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Manage your hardware binding, Bluetooth thermal printer preferences, language locale, and campaign sector authorizations.")}
          </p>
        </div>

        <button
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-xl transition-colors border border-rose-200 dark:border-rose-900"
        >
          <LogOut className="w-4 h-4" />
          {ui("Sign Out of Field Console")}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Profile & Authorizations */}
        <div className="space-y-6 lg:col-span-1">
          {/* Identity Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs text-center">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-[#2087fe] to-[#6256d9] text-white text-2xl font-black flex items-center justify-center mx-auto mb-3 shadow-md">
              {user?.name?.charAt(0) || "K"}
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {user?.name || ui("Karyakarta")}
            </h2>
            <div className="text-xs font-mono font-bold text-[#2087fe] mt-0.5">
              {ui("ID:")} {user?.id ? user.id.slice(-6).toUpperCase() : ui("CADRE")}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 className="w-3 h-3" />
              {ui("Status:")} {user?.status || ui("ACTIVE")}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-left space-y-2.5 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">{ui("Candidate:")}</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {user?.candidateName || ui("Anand Shinde")}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">{ui("Constituency:")}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {user?.constituencyName || ui("215 - Kasba Peth Assembly")}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">{ui("Assigned Sector:")}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {user?.assignedArea || ui("Shaniwar Peth & Raviwar Peth")}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">{ui("Allocated Booths:")}</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {user?.assignedBooths?.map((b) => (
                    <span
                      key={b}
                      className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                    >
                      {ui("Booth")} {b}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Persona Switcher for Evaluation */}
          <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {ui("Demo Persona Switcher")}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {ui("Switch role states to evaluate approval gates:")}
            </p>
            <div className="space-y-1.5 pt-1">
              <button
                type="button"
                onClick={() => setMockAccount("ACTIVE")}
                className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 flex items-center justify-between"
              >
                <span>{ui("Active Karyakarta")}</span>
                <span className="text-[10px] text-emerald-600 font-bold">{ui("Active")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMockAccount("PENDING_APPROVAL");
                  router.push("/karyakarta/pending-approval");
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-500 flex items-center justify-between"
              >
                <span>{ui("Pending Approval Gate")}</span>
                <span className="text-[10px] text-amber-600 font-bold">{ui("Pending")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMockAccount("SUSPENDED");
                  router.push("/karyakarta/blocked");
                }}
                className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-rose-500 flex items-center justify-between"
              >
                <span>{ui("Suspended / Blocked Gate")}</span>
                <span className="text-[10px] text-rose-600 font-bold">{ui("Blocked")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Columns: Hardware Binding, Printer & Language Preferences */}
        <div className="space-y-6 lg:col-span-2">
          {/* Language Preference */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Globe className="w-5 h-5 text-[#2087fe]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {ui("Application Language (भाषा प्राधान्य)")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ui("Select your interface language for field operation screens and forms")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { code: "en", label: "English", sub: "Default System" },
                { code: "mr", label: "मराठी (Marathi)", sub: "स्थानिक भाषा" },
                { code: "hi", label: "हिंदी (Hindi)", sub: "राजभाषा" },
              ].map((lang) => {
                const active = language === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLanguage(lang.code as LanguageType)}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      active
                        ? "bg-blue-50 dark:bg-blue-950/60 border-[#2087fe] shadow-xs"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {ui(lang.label)}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {ui(lang.sub)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bluetooth Thermal Printer Configuration */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-emerald-600" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ui("Portable Bluetooth Thermal Printer Configuration")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ui("Pairing and layout settings for on-the-spot voter slip printing")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTestPrint}
                className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs border border-emerald-500/50 transition-colors cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{ui("Send Test Print Slip")}</span>
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Paper Width Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Thermal Paper Width:")}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaperWidth("80mm")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paperWidth === "80mm"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 text-emerald-950 dark:text-emerald-300 font-bold shadow-xs"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {ui("80mm (Standard Field Width - 3 Inch)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperWidth("58mm")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      paperWidth === "58mm"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 text-emerald-950 dark:text-emerald-300 font-bold shadow-xs"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {ui("58mm (Pocket Compact - 2 Inch)")}
                  </button>
                </div>
              </div>

              {/* Slip Language Layout */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Slip Elector Name Format:")}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSlipLanguage("BILINGUAL")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      slipLanguage === "BILINGUAL"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 text-emerald-950 dark:text-emerald-300 font-bold shadow-xs"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {ui("Bilingual (English + मराठी)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlipLanguage("MARATHI_ONLY")}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      slipLanguage === "MARATHI_ONLY"
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 dark:border-emerald-500 text-emerald-950 dark:text-emerald-300 font-bold shadow-xs"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {ui("मराठी Only (Devanagari Priority)")}
                  </button>
                </div>
              </div>

              {/* Auto Cut Toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {ui("Automatic Paper Cut Command")}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {ui("Sends ESC/POS auto-cut sequence after each completed voter slip")}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoCut}
                  onChange={(e) => setAutoCut(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded"
                />
              </div>
            </div>
          </div>

          {/* Device Telemetry & Hardware Binding (M11) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Smartphone className="w-5 h-5 text-[#2087fe]" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {ui("Device Hardware Binding & Telemetry (M11)")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ui("Cryptographic workstation binding and field geofence telemetry")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">
                  {ui("Hardware Device UUID:")}
                </span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {user?.deviceUuid || ui("dev-pixel-7a-karyakarta-01")}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">
                  {ui("Security Protocol:")}
                </span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {ui("STQC Sovereign Verified")}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">
                  {ui("Candidate War Room Sync:")}
                </span>
                <span className="font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 mt-0.5">
                  <RefreshCw className="w-3 h-3" />
                  {ui("Live Sync (Online)")}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">
                  {ui("Active Geofence:")}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {ui("Kasba Peth Constituency Zone 4")}
                </span>
              </div>
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-[#2087fe] hover:bg-blue-600 shadow-md transition-transform active:scale-95"
            >
              {ui("Save Preferences & Sync")}
            </button>
          </div>
        </div>
      </div>

      {/* Scope & Portal Roles Grid (Matching Candidate Portal Specifications) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {ui("Jurisdiction Authorization")}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {ui("Candidate Portal Specification")}
              </span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              {ui("Scope & Portal Roles Grid")}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ui("Assigned electoral roll jurisdictions, polling stations, and serial number quotas authorized by Candidate War Room.")}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 w-fit">
            {ui("● 3 Polling Booths Scoped")}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">{ui("Role / Cadre")}</th>
                <th className="py-3 px-4">{ui("Constituency")}</th>
                <th className="py-3 px-4">{ui("Booth Number")}</th>
                <th className="py-3 px-4">{ui("Serial Number Range")}</th>
                <th className="py-3 px-4">{ui("Assigned Sector / Station")}</th>
                <th className="py-3 px-4 text-center">{ui("Status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-3 px-4 font-semibold text-blue-700 dark:text-blue-400">
                  <span className="block font-bold">{ui("Booth Karyakarta")}</span>
                  <span className="text-[10px] text-slate-400">{ui("Door-to-Door & Slip Delivery")}</span>
                </td>
                <td className="py-3 px-4 font-medium">
                  {user?.constituencyName || ui("215 - Kasba Peth Assembly")}
                </td>
                <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                  {ui("Booth #101")}
                </td>
                <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                  {ui("001 to 450")}
                </td>
                <td className="py-3 px-4">
                  {ui("Navbharat High School, Ground Floor (Somwar Ali)")}
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {ui("ACTIVE")}
                  </span>
                </td>
              </tr>
              <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-3 px-4 font-semibold text-blue-700 dark:text-blue-400">
                  <span className="block font-bold">{ui("Booth Karyakarta")}</span>
                  <span className="text-[10px] text-slate-400">{ui("Door-to-Door & Slip Delivery")}</span>
                </td>
                <td className="py-3 px-4 font-medium">
                  {user?.constituencyName || ui("215 - Kasba Peth Assembly")}
                </td>
                <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                  {ui("Booth #102")}
                </td>
                <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                  {ui("001 to 380")}
                </td>
                <td className="py-3 px-4">
                  {ui("Navbharat High School, First Floor (Ganesh Ali)")}
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {ui("ACTIVE")}
                  </span>
                </td>
              </tr>
              <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="py-3 px-4 font-semibold text-blue-700 dark:text-blue-400">
                  <span className="block font-bold">{ui("Booth Karyakarta")}</span>
                  <span className="text-[10px] text-slate-400">{ui("Door-to-Door & Slip Delivery")}</span>
                </td>
                <td className="py-3 px-4 font-medium">
                  {user?.constituencyName || ui("215 - Kasba Peth Assembly")}
                </td>
                <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                  {ui("Booth #103")}
                </td>
                <td className="py-3 px-4 font-mono text-slate-800 dark:text-slate-200">
                  {ui("001 to 410")}
                </td>
                <td className="py-3 px-4">
                  {ui("Saraswati Primary School, Hall B (Raviwar Peth)")}
                </td>
                <td className="py-3 px-4 text-center">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {ui("ACTIVE")}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
