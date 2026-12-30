"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import { useImageUpload, imageSource } from "@/hooks/use-image-upload";
import React from "react";
import {
  Smartphone,
  Upload,
  Shield,
  Sliders,
  Printer,
  MapPin,
  Download,
  QrCode,
  Loader2,
  CheckCircle2,
  Link2,
} from "lucide-react";
import type { PortalProfileSettings } from "@/lib/portal-settings-store";

interface TabKaryakartaMobileAppProps {
  settings: PortalProfileSettings;
  searchQuery: string;
  isBuildingApk: boolean;
  onUpdate: <K extends keyof PortalProfileSettings>(
    key: K,
    value: PortalProfileSettings[K]
  ) => void;
  onTriggerApkBuild: () => void;
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const ui = useUiText("settings");
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-100 dark:border-[#29364A] last:border-none">
      <div>
        <span className="font-bold text-slate-800 dark:text-slate-100 block">{label}</span>
        {hint && (
          <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{hint}</span>
        )}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`px-3 py-1 rounded-full text-[10px] font-black transition cursor-pointer shrink-0 ${
          checked
            ? "bg-blue-600 text-white"
            : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
        }`}
      >
        {checked ? ui("ON") : ui("OFF")}
      </button>
    </div>
  );
}

export function TabKaryakartaMobileApp({
  settings,
  searchQuery,
  isBuildingApk,
  onUpdate,
  onTriggerApkBuild,
}: TabKaryakartaMobileAppProps) {
  const ui = useUiText("settings");
  const q = searchQuery.trim().toLowerCase();
  const matches = (keywords: string) =>
    !q || keywords.toLowerCase().includes(q);

  const apk = settings.mobileApkConfig;
  const assets = settings.mobileImageAssets;
  const modules = settings.mobileCoreModules;
  const slipTools = settings.mobileSlipTools;
  const security = settings.mobileSecurityPrivacy;
  const fieldPolling = settings.mobileFieldPolling;

  const isAppNameEnglishValid = /^[a-zA-Z0-9\s\-_.]*$/.test(apk.applicationName);

  const images = useImageUpload();
  const [uploadError, setUploadError] = React.useState("");
  const handleAssetUpload = async (
    assetKey: keyof PortalProfileSettings["mobileImageAssets"],
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    try {
      const url = await images.upload(assetKey, file, "branding");
      if (url) onUpdate("mobileImageAssets", { ...assets, [assetKey]: url });
    } catch (error) { setUploadError(error instanceof Error ? error.message : "Upload failed."); }
  };

  return (
    <div className="space-y-5 text-xs">
      {uploadError && <p role="alert">{uploadError}</p>}
      {/* Inherited Single-Source-of-Truth Identity Banner */}
      <div className="p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-black text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-blue-600" />
            {ui("Single Source of Truth — Auto-Synced from Tabs 1 & 3")}
          </span>
          <span className="font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-600 text-white">
            {ui("Config v")}{settings.configVersion}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] text-blue-950 dark:text-blue-100">
          <div>
            <span className="text-blue-600 dark:text-blue-400 font-bold block">{ui("Candidate")}</span>
            {settings.candidateNameEn} ({settings.candidateNameLocal})
          </div>
          <div>
            <span className="text-blue-600 dark:text-blue-400 font-bold block">{ui("Party & Symbol")}</span>
            {settings.partyNameEn} {ui("•")} {settings.votingSymbolEn}
          </div>
          <div>
            <span className="text-blue-600 dark:text-blue-400 font-bold block">{ui("Election & Constituency")}</span>
            {settings.electionNameEn} {ui("•")} {settings.constituencyGeography}
          </div>
          <div>
            <span className="text-blue-600 dark:text-blue-400 font-bold block">{ui("Helpline & Slip URL")}</span>
            {settings.supportHelplinePhone} {ui("•")} {settings.slipConfig.slipUrl || ui("Default")}
          </div>
        </div>
      </div>

      {/* 1. White-Label App Identity & APK Build Settings */}
      {matches("apk build white label application name theme account type project") && (
        <div
          id="mobile-apk-build-config"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#29364A] pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-600" />
                {ui("White-Label Karyakarta App Identity & APK Build")}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {ui("Configure branded Karyakarta mobile APK package settings and compile downloadable builds.")}
              </p>
            </div>
            {apk.lastBuildStatus === "READY" && apk.lastApkDownloadUrl && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {ui("APK Ready (")}{apk.lastApkBuiltAt})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Application Name * (English Only)")}
              </label>
              <input
                type="text"
                value={apk.applicationName}
                onChange={(e) =>
                  onUpdate("mobileApkConfig", {
                    ...apk,
                    applicationName: e.target.value,
                  })
                }
                className={`w-full p-2.5 rounded-xl border bg-slate-50 dark:bg-[#0B101A] font-semibold ${
                  isAppNameEnglishValid
                    ? "border-slate-200 dark:border-[#29364A]"
                    : "border-rose-500 ring-1 ring-rose-500/30"
                }`}
              />
              <span
                className={`text-[10px] block mt-1 ${
                  isAppNameEnglishValid ? "text-slate-500" : "text-rose-600 font-bold"
                }`}
              >
                {ui("Name should be in English")}
              </span>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Theme *")}
              </label>
              <select
                value={apk.theme}
                onChange={(e) =>
                  onUpdate("mobileApkConfig", {
                    ...apk,
                    theme: e.target.value as PortalProfileSettings["mobileApkConfig"]["theme"],
                  })
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold cursor-pointer"
              >
                <option value="Blue">{ui("Blue")}</option>
                <option value="Orange">{ui("Orange")}</option>
                <option value="Green">{ui("Green")}</option>
                <option value="Saffron">{ui("Saffron")}</option>
                <option value="Purple">{ui("Purple")}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Account Type *")}
              </label>
              <select
                value={apk.accountType}
                onChange={(e) =>
                  onUpdate("mobileApkConfig", {
                    ...apk,
                    accountType: e.target.value as "SALE" | "DEMO",
                  })
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold cursor-pointer"
              >
                <option value="SALE">{ui("Sale (Permanent Account)")}</option>
                <option value="DEMO">{ui("Demo / Trial Account")}</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Election Project *")}
              </label>
              <select
                value={apk.electionProject}
                onChange={(e) =>
                  onUpdate("mobileApkConfig", {
                    ...apk,
                    electionProject: e.target.value,
                  })
                }
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold cursor-pointer"
              >
                <option value="Maharashtra Election">{ui("Maharashtra Election")}</option>
                <option value="Gujarat Election">{ui("Gujarat Election")}</option>
                <option value="Karnataka Election">{ui("Karnataka Election")}</option>
                <option value="Uttar Pradesh Election">{ui("Uttar Pradesh Election")}</option>
              </select>
              <span className="text-[10px] text-slate-500 block mt-1">
                {ui("Select the project root for APK builds")}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-[#29364A]">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={apk.pdfExcelImport}
                  onChange={(e) =>
                    onUpdate("mobileApkConfig", {
                      ...apk,
                      pdfExcelImport: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                {ui("PDF/Excel Import")}
              </label>
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={apk.allowImage}
                  onChange={(e) =>
                    onUpdate("mobileApkConfig", {
                      ...apk,
                      allowImage: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                {ui("Allow Image")}
              </label>
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={apk.buildApkChecked}
                  onChange={(e) =>
                    onUpdate("mobileApkConfig", {
                      ...apk,
                      buildApkChecked: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                {ui("Build APK")}
              </label>
            </div>

            <button
              type="button"
              disabled={isBuildingApk || !isAppNameEnglishValid || !apk.applicationName.trim()}
              onClick={onTriggerApkBuild}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {isBuildingApk ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isBuildingApk ? ui("Compiling Signed APK...") : ui("Generate & Build APK")}</span>
            </button>
          </div>

          {apk.lastBuildStatus === "READY" && apk.lastApkDownloadUrl && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-bold text-emerald-900 dark:text-emerald-200 block">
                  {ui("Signed Karyakarta APK Package Built Successfully")}
                </span>
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                  {apk.lastApkDownloadUrl}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-lg bg-white border border-emerald-200 text-slate-900 inline-flex items-center gap-1 font-bold">
                  <QrCode className="w-4 h-4 text-emerald-700" /> {ui("QR Ready")}
                </span>
                <a
                  href={apk.lastApkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> {ui("Download APK")}
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. 4-Slot App & Print Image Asset Grid */}
      {matches("upload images splash screen app icon whatsapp printer black white") && (
        <div
          id="mobile-app-image-assets"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-4"
        >
          <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {ui("Upload Images — 4-Slot App & Print Asset Grid")}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Branded splash screens, launcher icon, WhatsApp slip header, and monochrome thermal print graphic.")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                {
                  key: "splashScreenUrl",
                  title: "Splash Screen Image",
                  hint: "Best size: 700px x 1280px",
                  desc: "Full-screen launch banner when Karyakartas open the app.",
                },
                {
                  key: "appIconUrl",
                  title: "App Icon Image",
                  hint: "Best size: 512px x 512px",
                  desc: "Launcher icon on Karyakarta smartphones.",
                },
                {
                  key: "whatsappSplashUrl",
                  title: "WhatsApp Splash",
                  hint: "Best size: 700px x 1280px",
                  desc: "Header/banner graphic attached to WhatsApp voter slip shares.",
                },
                {
                  key: "printerSplashBwUrl",
                  title: "Printer Splash (B&W)",
                  hint: "Image should be black & white",
                  desc: "Monochrome header graphic printed at top of 58mm/80mm thermal slips.",
                },
              ] as const
            ).map((slot) => {
              const previewUrl = images.previews[slot.key] || imageSource(assets[slot.key] || "");
              return (
                <div
                  key={slot.key}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="aspect-video rounded-lg bg-white dark:bg-[#151E2D] border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center overflow-hidden mb-2.5">
                      {previewUrl ? (
                        <LazyImage
                          src={previewUrl}
                          alt={slot.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Upload className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white">{slot.title}</div>
                    <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                      {slot.hint}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-tight">{slot.desc}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="flex-1 py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-center cursor-pointer">
                      {previewUrl ? ui("Replace") : ui("Upload")}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleAssetUpload(slot.key, e)}
                        className="hidden"
                      />
                    </label>
                    {previewUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate("mobileImageAssets", { ...assets, [slot.key]: "" })
                        }
                        className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 font-bold cursor-pointer"
                      >
                        {ui("Clear")}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Core Modules & Slip Tools + 4. Device Security & Field Polling */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Editable Mobile App Modules & Data Scope */}
        {matches("modules data scope offline booth serial range auto sync") && (
          <div
            id="mobile-core-modules-access"
            className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-2"
          >
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              {ui("Mobile App Modules & Data Scope")}
            </h4>

            <ToggleRow
              label={ui("War Room Dashboard")}
              checked={modules.warRoomDashboard}
              onChange={(v) => onUpdate("mobileCoreModules", { ...modules, warRoomDashboard: v })}
            />
            <ToggleRow
              label={ui("Total Voters & Search")}
              checked={modules.totalVotersSearch}
              onChange={(v) => onUpdate("mobileCoreModules", { ...modules, totalVotersSearch: v })}
            />
            <ToggleRow
              label={ui("Field Survey Entry")}
              checked={modules.fieldSurveyEntry}
              onChange={(v) => onUpdate("mobileCoreModules", { ...modules, fieldSurveyEntry: v })}
            />
            <ToggleRow
              label={ui("Voter Slip Delivery & Print")}
              checked={modules.voterSlipDeliveryPrint}
              onChange={(v) =>
                onUpdate("mobileCoreModules", { ...modules, voterSlipDeliveryPrint: v })
              }
            />
            <ToggleRow
              label={ui("Office Grievance & Visitors")}
              checked={modules.officeGrievanceVisitors}
              onChange={(v) =>
                onUpdate("mobileCoreModules", { ...modules, officeGrievanceVisitors: v })
              }
            />
            <ToggleRow
              label={ui("Strict Booth & Serial Number Range Enforcement")}
              hint={ui("Restricts Karyakartas strictly to assigned Polling Booth(s) and Serial Range.")}
              checked={modules.strictBoothSerialEnforcement}
              onChange={(v) =>
                onUpdate("mobileCoreModules", { ...modules, strictBoothSerialEnforcement: v })
              }
            />
            <ToggleRow
              label={ui("Offline Booth Mode & Local Roll Caching")}
              hint={ui("Encrypted local SQLite voter roll cache for zero-network booths.")}
              checked={modules.offlineBoothCaching}
              onChange={(v) =>
                onUpdate("mobileCoreModules", { ...modules, offlineBoothCaching: v })
              }
            />

            <div className="pt-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Auto-Sync Interval")}
              </label>
              <select
                value={modules.autoSyncInterval}
                onChange={(e) =>
                  onUpdate("mobileCoreModules", {
                    ...modules,
                    autoSyncInterval: e.target.value as typeof modules.autoSyncInterval,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold"
              >
                <option value="Real-Time">{ui("Real-Time")}</option>
                <option value="Every 5 Mins">{ui("Every 5 Mins")}</option>
                <option value="Every 15 Mins">{ui("Every 15 Mins")}</option>
                <option value="Manual Only">{ui("Manual Only")}</option>
              </select>
            </div>
          </div>
        )}

        {/* Mobile Voter Slip & Printer Controls */}
        {matches("bluetooth thermal printer whatsapp reprints switch language") && (
          <div
            id="mobile-slip-delivery-tools"
            className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-2"
          >
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <Printer className="w-4 h-4 text-purple-600" />
              {ui("Mobile Voter Slip & Printer Controls")}
            </h4>

            <ToggleRow
              label={ui("Bluetooth Thermal Printer (58mm / 80mm)")}
              hint={ui("Enable ESC/POS Bluetooth thermal printing on Karyakarta phones.")}
              checked={slipTools.bluetoothThermalPrinter}
              onChange={(v) =>
                onUpdate("mobileSlipTools", { ...slipTools, bluetoothThermalPrinter: v })
              }
            />
            <ToggleRow
              label={ui("Direct WhatsApp Slip Sharing")}
              hint={ui("Enable 1-tap WhatsApp slip sharing from the Karyakarta mobile app.")}
              checked={slipTools.directWhatsAppSlipShare}
              onChange={(v) =>
                onUpdate("mobileSlipTools", { ...slipTools, directWhatsAppSlipShare: v })
              }
            />
            <ToggleRow
              label={ui("Allow Karyakarta to Switch Language in App")}
              hint={ui("Default language syncs automatically from Tab 1.")}
              checked={slipTools.allowKaryakartaLanguageSwitch}
              onChange={(v) =>
                onUpdate("mobileSlipTools", { ...slipTools, allowKaryakartaLanguageSwitch: v })
              }
            />

            <div className="pt-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Max Slip Reprints per Voter")}
              </label>
              <select
                value={slipTools.maxReprintsPerVoter}
                onChange={(e) =>
                  onUpdate("mobileSlipTools", {
                    ...slipTools,
                    maxReprintsPerVoter: e.target.value as typeof slipTools.maxReprintsPerVoter,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold"
              >
                <option value="Unlimited">{ui("Unlimited")}</option>
                <option value="Max 1 Reprint">{ui("Max 1 Reprint")}</option>
                <option value="Max 2 Reprints">{ui("Max 2 Reprints")}</option>
              </select>
            </div>
          </div>
        )}

        {/* Device Security & Voter Privacy Controls */}
        {matches("security privacy deactivation kick out device lock mask mobile screenshot logout") && (
          <div
            id="mobile-security-privacy"
            className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-2"
          >
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <Shield className="w-4 h-4 text-rose-600" />
              {ui("Device Security & Voter Privacy Controls")}
            </h4>

            <ToggleRow
              label={ui("Instant Deactivation Kick-Out (Recommended ON)")}
              hint={ui("Immediately revokes session token when Karyakarta status becomes Inactive.")}
              checked={security.instantDeactivationKickOut}
              onChange={(v) =>
                onUpdate("mobileSecurityPrivacy", { ...security, instantDeactivationKickOut: v })
              }
            />
            <ToggleRow
              label={ui("Single-Phone Device Lock")}
              hint={ui("Binds Unique Key to first phone; requires Reactivation Key to switch.")}
              checked={security.singlePhoneDeviceLock}
              onChange={(v) =>
                onUpdate("mobileSecurityPrivacy", { ...security, singlePhoneDeviceLock: v })
              }
            />
            <ToggleRow
              label={ui("Mask Voter Mobile Numbers (98XXXXXX42)")}
              hint={ui("Allows 1-tap masked Call/WhatsApp without exposing raw numbers.")}
              checked={security.maskVoterMobiles}
              onChange={(v) =>
                onUpdate("mobileSecurityPrivacy", { ...security, maskVoterMobiles: v })
              }
            />
            <ToggleRow
              label={ui("Screenshot & Screen-Recording Blocker")}
              hint={ui("Blocks screenshots of voter rolls on Android/iOS.")}
              checked={security.screenshotBlocker}
              onChange={(v) =>
                onUpdate("mobileSecurityPrivacy", { ...security, screenshotBlocker: v })
              }
            />

            <div className="pt-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Auto-Logout Idle Session")}
              </label>
              <select
                value={security.autoLogoutIdle}
                onChange={(e) =>
                  onUpdate("mobileSecurityPrivacy", {
                    ...security,
                    autoLogoutIdle: e.target.value as typeof security.autoLogoutIdle,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold"
              >
                <option value="12 Hours">{ui("12 Hours")}</option>
                <option value="24 Hours">{ui("24 Hours")}</option>
                <option value="Every Midnight">{ui("Every Midnight")}</option>
                <option value="Never">{ui("Never")}</option>
              </select>
            </div>
          </div>
        )}

        {/* Field Survey & Polling-Day Controls */}
        {matches("gps geo tagging live map household bulk survey mark voted sos") && (
          <div
            id="mobile-field-polling-controls"
            className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-2"
          >
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              {ui("Field Survey & Polling-Day Controls")}
            </h4>

            <ToggleRow
              label={ui("Mandatory GPS Geo-Tagging")}
              hint={ui("Requires GPS coordinates when saving Field Surveys or Slip Deliveries.")}
              checked={fieldPolling.mandatoryGpsGeoTagging}
              onChange={(v) =>
                onUpdate("mobileFieldPolling", { ...fieldPolling, mandatoryGpsGeoTagging: v })
              }
            />
            <ToggleRow
              label={ui("Live Field Map Location Tracking")}
              hint={ui("Pings Karyakarta location every 5 minutes during active campaign hours.")}
              checked={fieldPolling.liveFieldMapTracking}
              onChange={(v) =>
                onUpdate("mobileFieldPolling", { ...fieldPolling, liveFieldMapTracking: v })
              }
            />
            <ToggleRow
              label={ui("Household Bulk-Survey Mode")}
              hint={ui("Lets Karyakartas apply survey tags/status to an entire house in one tap.")}
              checked={fieldPolling.householdBulkSurveyMode}
              onChange={(v) =>
                onUpdate("mobileFieldPolling", { ...fieldPolling, householdBulkSurveyMode: v })
              }
            />
            <ToggleRow
              label={ui("Polling-Day Mark Voted & Booth SOS Alert")}
              hint={ui("Enables rapid booth turnout marking, unvoted reminders & emergency Booth SOS alert.")}
              checked={fieldPolling.pollingDayMarkVotedSos}
              onChange={(v) =>
                onUpdate("mobileFieldPolling", { ...fieldPolling, pollingDayMarkVotedSos: v })
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
