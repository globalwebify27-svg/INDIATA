"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import { useImageUpload, imageSource } from "@/hooks/use-image-upload";
import React from "react";
import {
  User,
  Upload,
  CheckCircle2,
  ShieldCheck,
  Lock,
  Sparkles,
  KeyRound,
  Plus,
  Trash2,
} from "lucide-react";
import type { PortalProfileSettings } from "@/lib/portal-settings-store";
import { ELECTION_TYPE_OPTIONS } from "@/lib/subscription-requests";

interface TabGeneralConstituencyProps {
  settings: PortalProfileSettings;
  subscriptionStatus: "PENDING" | "ACTIVE" | "DECLINED" | "EXPIRED" | "NO_REQUEST";
  searchQuery: string;
  onUpdate: <K extends keyof PortalProfileSettings>(
    key: K,
    value: PortalProfileSettings[K]
  ) => void;
  onOpenPasswordModal: () => void;
}

export function TabGeneralConstituency({
  settings,
  subscriptionStatus,
  searchQuery,
  onUpdate,
  onOpenPasswordModal,
}: TabGeneralConstituencyProps) {
  const ui = useUiText("settings");
  const q = searchQuery.trim().toLowerCase();
  const matches = (keywords: string) =>
    !q || keywords.toLowerCase().includes(q);

  const isJurisdictionLocked = subscriptionStatus === "ACTIVE";

  const images = useImageUpload();
  const [uploadError, setUploadError] = React.useState("");
  const handleSymbolFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    try {
      const url = await images.upload("symbol", file, "symbols");
      if (url) onUpdate("votingSymbolImage", url);
    } catch (error) { setUploadError(error instanceof Error ? error.message : "Upload failed."); }
  };

  return (
    <div className="space-y-5 text-xs">
      {uploadError && <p role="alert">{uploadError}</p>}
      {/* 1. Candidate & Party Identity */}
      {matches("candidate party symbol whatsapp helpline email facebook instagram panel person") && (
        <div
          id="candidate-party-profile"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#29364A] pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <User className="w-4 h-4 text-blue-600" />
                {ui("Candidate & Party Identity")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {ui("Single source of truth synced automatically across voter slips, campaigns, and the Karyakarta Mobile App.")}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showPersonFields}
                onChange={(e) => onUpdate("showPersonFields", e.target.checked)}
                className="w-4 h-4 rounded text-blue-600"
              />
              {ui("Show Person Fields (Panel Election)")}
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Candidate Name (English) *")}
              </label>
              <input
                type="text"
                value={settings.candidateNameEn}
                onChange={(e) => onUpdate("candidateNameEn", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("नाव (मराठी / Local Language) *")}
              </label>
              <input
                type="text"
                value={settings.candidateNameLocal}
                onChange={(e) => onUpdate("candidateNameLocal", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Party Name (English) *")}
              </label>
              <input
                type="text"
                value={settings.partyNameEn}
                onChange={(e) => onUpdate("partyNameEn", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("पार्टी नाव (मराठी / Local Language) *")}
              </label>
              <input
                type="text"
                value={settings.partyNameLocal}
                onChange={(e) => onUpdate("partyNameLocal", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Voting Symbol (English) *")}
              </label>
              <input
                type="text"
                value={settings.votingSymbolEn}
                onChange={(e) => onUpdate("votingSymbolEn", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("निवडणूक चिन्ह (मराठी / Local Language) *")}
              </label>
              <input
                type="text"
                value={settings.votingSymbolLocal}
                onChange={(e) => onUpdate("votingSymbolLocal", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold"
              />
            </div>
          </div>

          {/* High-Contrast Voting Symbol Uploader */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] flex items-center justify-center overflow-hidden shrink-0">
                {images.previews.symbol || settings.votingSymbolImage ? (
                  <LazyImage
                    src={images.previews.symbol || imageSource(settings.votingSymbolImage)}
                    alt="Voting Symbol"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Sparkles className="w-5 h-5 text-blue-500" />
                )}
              </div>
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  {ui("Election Symbol Graphic (JPG / PNG / SVG)")}
                </span>
                <span className="text-[11px] text-slate-500">
                  {ui("High-contrast symbol rendered on digital slips, thermal receipts, and Karyakarta app.")}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{ui("Upload Symbol")}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  onChange={handleSymbolFileUpload}
                  className="hidden"
                />
              </label>
              {settings.votingSymbolImage && (
                <button
                  type="button"
                  onClick={() => onUpdate("votingSymbolImage", "")}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 font-bold cursor-pointer"
                >
                  {ui("Clear")}
                </button>
              )}
            </div>
          </div>

          {/* Optional Person Fields (Panel Election Coordinators) */}
          {settings.showPersonFields && (
            <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-900 dark:text-indigo-200">
                  {ui("Panel Sub-Candidate / Ward Coordinator Fields")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate("panelPersons", [
                      ...settings.panelPersons,
                      {
                        id: `pp-${Date.now()}`,
                        name: "",
                        roleLabel: "Panel Co-Candidate",
                      },
                    ])
                  }
                  className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> {ui("Add Person")}
                </button>
              </div>
              <div className="space-y-2">
                {settings.panelPersons.map((p, idx) => (
                  <div key={p.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder={ui("Co-Candidate / Coordinator Name")}
                      value={p.name}
                      onChange={(e) => {
                        const next = [...settings.panelPersons];
                        next[idx] = { ...p, name: e.target.value };
                        onUpdate("panelPersons", next);
                      }}
                      className="sm:col-span-6 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B101A]"
                    />
                    <input
                      type="text"
                      placeholder={ui("Role / Panel Designation")}
                      value={p.roleLabel}
                      onChange={(e) => {
                        const next = [...settings.panelPersons];
                        next[idx] = { ...p, roleLabel: e.target.value };
                        onUpdate("panelPersons", next);
                      }}
                      className="sm:col-span-5 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B101A]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate(
                          "panelPersons",
                          settings.panelPersons.filter((item) => item.id !== p.id)
                        )
                      }
                      className="sm:col-span-1 p-2 text-rose-500 hover:bg-rose-50 rounded-lg justify-self-end cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contact, Support & Social Links */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-[#29364A]">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  {ui("Primary Login & WhatsApp Number")}
                </label>
                {settings.isPhoneVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> {ui("OTP Verified")}
                  </span>
                )}
              </div>
              <input
                type="text"
                value={settings.primaryWhatsAppPhone}
                onChange={(e) => onUpdate("primaryWhatsAppPhone", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Support / Helpline Number")}
              </label>
              <input
                type="text"
                value={settings.supportHelplinePhone}
                onChange={(e) => onUpdate("supportHelplinePhone", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Official Email Address")}
              </label>
              <input
                type="email"
                value={settings.officialEmail}
                onChange={(e) => onUpdate("officialEmail", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Campaign Head Office Address")}
              </label>
              <input
                type="text"
                value={settings.headOfficeAddress}
                onChange={(e) => onUpdate("headOfficeAddress", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Facebook Link")}
              </label>
              <input
                type="url"
                value={settings.facebookUrl}
                onChange={(e) => onUpdate("facebookUrl", e.target.value)}
                placeholder="https://facebook.com/..."
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Instagram Link")}
              </label>
              <input
                type="url"
                value={settings.instagramUrl}
                onChange={(e) => onUpdate("instagramUrl", e.target.value)}
                placeholder="https://instagram.com/..."
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. Election & Constituency Scope */}
      {matches("election constituency jurisdiction polling day timings super admin") && (
        <div
          id="constituency-election-scope"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#29364A] pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {ui("Election & Constituency Scope")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {ui("Subscription-synced jurisdiction and official polling day window.")}
              </p>
            </div>
            {isJurisdictionLocked ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                {ui("Verified by Super Admin (Locked)")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                <Lock className="w-3 h-3" />
                {ui("Editable While Subscription Pending")}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Election Type *")}
              </label>
              <select
                disabled={isJurisdictionLocked}
                value={settings.electionType}
                onChange={(e) => onUpdate("electionType", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold disabled:opacity-60"
              >
                {ELECTION_TYPE_OPTIONS.map((el) => (
                  <option key={el} value={el}>
                    {el}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Sub-Part / Region")}
              </label>
              <input
                type="text"
                disabled={isJurisdictionLocked}
                value={settings.electionSubPart}
                onChange={(e) => onUpdate("electionSubPart", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Constituency Geography *")}
              </label>
              <input
                type="text"
                disabled={isJurisdictionLocked}
                value={settings.constituencyGeography}
                onChange={(e) => onUpdate("constituencyGeography", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Election Name (English) *")}
              </label>
              <input
                type="text"
                disabled={isJurisdictionLocked}
                value={settings.electionNameEn}
                onChange={(e) => onUpdate("electionNameEn", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("निवडणुकीचे नाव (मराठी / Local Language) *")}
              </label>
              <input
                type="text"
                disabled={isJurisdictionLocked}
                value={settings.electionNameLocal}
                onChange={(e) => onUpdate("electionNameLocal", e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Polling Start")}
                </label>
                <input
                  type="time"
                  value={settings.pollingStartTime}
                  onChange={(e) => onUpdate("pollingStartTime", e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Polling End")}
                </label>
                <input
                  type="time"
                  value={settings.pollingEndTime}
                  onChange={(e) => onUpdate("pollingEndTime", e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Language & Account Security */}
      {matches("language ai copilot mode password 2fa security") && (
        <div
          id="language-account-security"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
        >
          <h3 className="text-sm font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-[#29364A] pb-3">
            {ui("Language & Account Security")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Portal & Default App Language")}
              </label>
              <select
                value={settings.portalLanguage}
                onChange={(e) =>
                  onUpdate(
                    "portalLanguage",
                    e.target.value as PortalProfileSettings["portalLanguage"]
                  )
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold cursor-pointer"
              >
                <option value="English">{ui("English")}</option>
                <option value="मराठी (Marathi)">{ui("मराठी (Marathi)")}</option>
                <option value="हिन्दी (Hindi)">{ui("हिन्दी (Hindi)")}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Voter Slip Print Language")}
              </label>
              <select
                value={settings.slipPrintLanguage}
                onChange={(e) =>
                  onUpdate(
                    "slipPrintLanguage",
                    e.target.value as PortalProfileSettings["slipPrintLanguage"]
                  )
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-semibold cursor-pointer"
              >
                <option value="Bilingual (English + Local)">{ui("Bilingual (English + Local)")}</option>
                <option value="Local Language Only">{ui("Local Language Only")}</option>
                <option value="English Only">{ui("English Only")}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] cursor-pointer">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  {ui("AI Copilot (AI Mode)")}
                </span>
                <span className="text-[11px] text-slate-500">
                  {ui("Master Candidate Portal AI switch")}
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.aiCopilotEnabled}
                onChange={(e) => onUpdate("aiCopilotEnabled", e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] cursor-pointer">
              <div>
                <span className="font-bold text-slate-900 dark:text-white block">
                  {ui("Two-Factor Auth (2FA)")}
                </span>
                <span className="text-[11px] text-slate-500">
                  {ui("OTP verification on new logins")}
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.twoFactorEnabled}
                onChange={(e) => onUpdate("twoFactorEnabled", e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded"
              />
            </label>

            <button
              type="button"
              onClick={onOpenPasswordModal}
              className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center gap-2 hover:bg-blue-100 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{ui("Change Candidate Password")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
