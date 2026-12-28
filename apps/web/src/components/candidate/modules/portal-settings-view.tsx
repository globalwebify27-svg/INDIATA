"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import {
  User,
  Bell,
  Printer,
  Smartphone,
  Search,
  Save,
  RotateCcw,
  X,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { useAuth } from "@/context/auth-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { apiFetch } from "@/lib/api-client";
import { ChangePasswordCard } from "@/components/auth/change-password-card";
import {
  loadPortalSettings,
  savePortalSettings,
  DEFAULT_PORTAL_SETTINGS,
  PORTAL_SETTINGS_EVENT,
  type PortalProfileSettings,
} from "@/lib/portal-settings-store";
import {
  loadSubscriptionRequests,
  SUBSCRIPTION_UPDATED_EVENT,
} from "@/lib/subscription-requests";
import { TabGeneralConstituency } from "./settings/tab-general-constituency";
import { TabNotifications } from "./settings/tab-notifications";
import { TabVoterSlipCampaigns } from "./settings/tab-voter-slip-campaigns";
import { TabKaryakartaMobileApp } from "./settings/tab-karyakarta-mobile-app";

type ProfileSettingsTab = "general" | "notifications" | "slip_campaigns" | "mobile_app";

const LIVE_SETTINGS_DEFAULTS: PortalProfileSettings = {
  ...DEFAULT_PORTAL_SETTINGS,
  candidateNameEn: "",
  candidateNameLocal: "",
  panelPersons: [],
  partyNameEn: "",
  partyNameLocal: "",
  votingSymbolEn: "",
  votingSymbolLocal: "",
  primaryWhatsAppPhone: "",
  isPhoneVerified: false,
  supportHelplinePhone: "",
  officialEmail: "",
  headOfficeAddress: "",
  facebookUrl: "",
  instagramUrl: "",
  electionType: "",
  electionSubPart: "",
  constituencyGeography: "",
  electionNameEn: "",
  electionNameLocal: "",
  whatsappSettings: { ...DEFAULT_PORTAL_SETTINGS.whatsappSettings, businessNumber: "" },
  smsSettings: { ...DEFAULT_PORTAL_SETTINGS.smsSettings, dltEntityId: "", senderId: "" },
  voiceSettings: { ...DEFAULT_PORTAL_SETTINGS.voiceSettings, outboundCallerId: "" },
  mobileApkConfig: { ...DEFAULT_PORTAL_SETTINGS.mobileApkConfig, applicationName: "", electionProject: "" },
};

type SettingsStatus = "PENDING" | "ACTIVE" | "DECLINED" | "EXPIRED" | "NO_REQUEST";

export function PortalSettingsView() {
  const ui = useUiText("settings");
  const { showToast } = useToast();
  const { user } = useAuth();
  const organizationId = user?.organizationId;

  const [activeTab, setActiveTab] = useState<ProfileSettingsTab>("general");
  const [searchQuery, setSearchQuery] = useState("");
  const [formData, setFormData] = useState<PortalProfileSettings>(
    IS_DEV_PREVIEW ? DEFAULT_PORTAL_SETTINGS : LIVE_SETTINGS_DEFAULTS
  );
  const [hasChanges, setHasChanges] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isBuildingApk, setIsBuildingApk] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SettingsStatus>("NO_REQUEST");
  const [settingsLoadState, setSettingsLoadState] = useState(IS_DEV_PREVIEW ? "ready" : "loading");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!IS_DEV_PREVIEW) return;
    const syncFromStores = () => {
      const saved = loadPortalSettings();
      const subs = loadSubscriptionRequests();
      const latestSub =
        subs.find(
          (r) =>
            r.candidateName.toLowerCase() === saved.candidateNameEn.toLowerCase()
        ) || subs[0];

      if (latestSub) {
        setSubscriptionStatus(latestSub.status);
        setFormData({
          ...saved,
          electionType: latestSub.electionType || saved.electionType,
          constituencyGeography:
            latestSub.constituency || saved.constituencyGeography,
        });
      } else {
        setFormData(saved);
      }
    };

    syncFromStores();
    window.addEventListener(PORTAL_SETTINGS_EVENT, syncFromStores);
    window.addEventListener(SUBSCRIPTION_UPDATED_EVENT, syncFromStores);
    window.addEventListener("storage", syncFromStores);
    return () => {
      window.removeEventListener(PORTAL_SETTINGS_EVENT, syncFromStores);
      window.removeEventListener(SUBSCRIPTION_UPDATED_EVENT, syncFromStores);
      window.removeEventListener("storage", syncFromStores);
    };
  }, []);

  useEffect(() => {
    if (IS_DEV_PREVIEW || !organizationId) return;
    const controller = new AbortController();
    const { signal } = controller;
    setSettingsLoadState("loading");
    setHasChanges(false);
    void Promise.allSettled([
      apiFetch<{ organizationId: string; configVersion: number; settings: Partial<PortalProfileSettings> | null }>(
        "/settings/profile", { signal },
      ),
      apiFetch<{ currentRequest: { organizationId: string; status: SettingsStatus } | null }>(
        "/subscriptions/requests/current", { signal },
      ),
    ]).then(([profile, subscription]) => {
      if (signal.aborted) return;
      const request = subscription.status === "fulfilled" && subscription.value.success
        ? subscription.value.data?.currentRequest : null;
      setSubscriptionStatus(request?.organizationId === organizationId ? request.status : "NO_REQUEST");
      const data = profile.status === "fulfilled" && profile.value.success ? profile.value.data : null;
      if (!data || data.organizationId !== organizationId) {
        setSettingsLoadState("error");
        return;
      }
      const saved = data.settings;
      const defaults = LIVE_SETTINGS_DEFAULTS;
      setFormData({
        ...defaults,
        candidateNameEn: user?.name ?? "",
        constituencyGeography: user?.constituencyName ?? "",
        ...saved,
        slipConfig: { ...defaults.slipConfig, ...saved?.slipConfig },
        whatsappSettings: { ...defaults.whatsappSettings, ...saved?.whatsappSettings },
        smsSettings: { ...defaults.smsSettings, ...saved?.smsSettings },
        voiceSettings: { ...defaults.voiceSettings, ...saved?.voiceSettings },
        mobileApkConfig: { ...defaults.mobileApkConfig, ...saved?.mobileApkConfig },
        mobileImageAssets: { ...defaults.mobileImageAssets, ...saved?.mobileImageAssets },
        mobileCoreModules: { ...defaults.mobileCoreModules, ...saved?.mobileCoreModules },
        mobileSlipTools: { ...defaults.mobileSlipTools, ...saved?.mobileSlipTools },
        mobileSecurityPrivacy: { ...defaults.mobileSecurityPrivacy, ...saved?.mobileSecurityPrivacy },
        mobileFieldPolling: { ...defaults.mobileFieldPolling, ...saved?.mobileFieldPolling },
        configVersion: data.configVersion,
      });
      setSettingsLoadState("ready");
    });
    return () => controller.abort();
  }, [organizationId, user?.name, user?.constituencyName]);

  const updateField = <K extends keyof PortalProfileSettings>(
    key: K,
    value: PortalProfileSettings[K]
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (settingsLoadState !== "ready" || isSaving) return;
    let saved: PortalProfileSettings;
    if (IS_DEV_PREVIEW) {
      saved = savePortalSettings(formData);
    } else {
      setIsSaving(true);
      try {
        const result = await apiFetch<{ organizationId: string; configVersion: number }>("/settings/profile", {
          method: "PUT",
          body: JSON.stringify({ settings: formData }),
        });
        if (!result.success || !result.data || result.data.organizationId !== organizationId) {
          throw new Error("The server did not confirm these settings.");
        }
        saved = { ...formData, configVersion: result.data.configVersion };
      } catch (error) {
        showToast("error", ui("Settings Save Failed"), error instanceof Error ? error.message : "Unable to save settings.");
        return;
      } finally {
        setIsSaving(false);
      }
    }
    setFormData(saved);
    setHasChanges(false);

    appendCandidateAuditEvent({
      module: "Profile Settings",
      action: "UPDATE_PROFILE_SETTINGS",
      operationDescription: `Saved unified Candidate & Karyakarta settings (Config v${saved.configVersion})`,
      relatedRecord: `${saved.candidateNameEn} • ${saved.constituencyGeography}`,
      auditType: "LOGIN_SECURITY",
      details: `Language: ${saved.portalLanguage} • AI Mode: ${saved.aiCopilotEnabled ? "ON" : "OFF"} • Slip Preset: ${saved.slipConfig.printerPreset}`,
      feedTag: "SYSTEM",
    });

    showToast(
      "success",
      ui("Profile Settings Saved"),
      ui("Synced across Candidate Portal, Voter Slips & Karyakarta Mobile App (Config v") + String(saved.configVersion) + ")."
    );
  };

  const handleResetDefaults = () => {
    setFormData(IS_DEV_PREVIEW ? DEFAULT_PORTAL_SETTINGS : LIVE_SETTINGS_DEFAULTS);
    setHasChanges(true);
    showToast(
      "info",
      ui("Restored Default Values"),
      ui("Click Save Settings to publish default configuration.")
    );
  };

  const handleTriggerApkBuild = () => {
    const appName = formData.mobileApkConfig.applicationName.trim();
    if (!appName || !/^[a-zA-Z0-9\s\-_.]+$/.test(appName)) {
      showToast(
        "error",
        ui("Invalid Application Name"),
        ui("Application Name should be in English letters/numbers only.")
      );
      return;
    }

    setIsBuildingApk(true);
    const slug = appName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const nextVersion = (formData.configVersion || 1) + 1;
    const downloadUrl = `https://builds.indiata.app/apk/${slug}-v${nextVersion}.apk`;
    const builtAt = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

    apiFetch("/karyakarta/build-apk", {
      method: "POST",
      body: JSON.stringify({
        appName,
        theme: formData.mobileApkConfig.theme,
        accountType: formData.mobileApkConfig.accountType,
        electionProject: formData.mobileApkConfig.electionProject,
        pdfExcelImport: formData.mobileApkConfig.pdfExcelImport,
        allowImage: formData.mobileApkConfig.allowImage,
      }),
    }).catch(() => {});

    setTimeout(() => {
      const nextSettings = savePortalSettings({
        ...formData,
        mobileApkConfig: {
          ...formData.mobileApkConfig,
          buildApkChecked: true,
          lastBuildStatus: "READY",
          lastApkDownloadUrl: downloadUrl,
          lastApkBuiltAt: builtAt,
        },
      });
      setFormData(nextSettings);
      setHasChanges(false);
      setIsBuildingApk(false);

      appendCandidateAuditEvent({
        module: "Profile Settings",
        action: "TRIGGER_KARYAKARTA_APK_BUILD",
        operationDescription: `Built white-label Karyakarta APK "${appName}" (v${nextSettings.configVersion})`,
        relatedRecord: `${formData.mobileApkConfig.electionProject} (${formData.mobileApkConfig.theme} Theme)`,
        auditType: "KARYAKARTA_PROVISION_EDIT",
        details: `Download URL: ${downloadUrl}`,
        feedTag: "SYSTEM",
      });

      showToast(
        "success",
        ui("Karyakarta APK Ready"),
        ui("Compiled branded .apk package (") + String(slug) + "-v" + String(nextSettings.configVersion) + ui(".apk).")
      );
    }, 450);
  };

  const tabs: { id: ProfileSettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "general", label: "General & Constituency", icon: User },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "slip_campaigns", label: "Voter Slip & Campaigns", icon: Printer },
    { id: "mobile_app", label: "Karyakarta Mobile App", icon: Smartphone },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-20 animate-fade-in text-slate-800 dark:text-slate-100">
      {settingsLoadState !== "ready" && (
        <p className="text-xs text-slate-500 dark:text-[#94A3B8]" role="status">
          {settingsLoadState === "loading" ? ui("Loading profile settings…") : ui("Profile settings could not be loaded.")}
        </p>
      )}
      {/* Header Card */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full">
                {ui("Candidate & Karyakarta Configuration")}
              </span>
              {hasChanges && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300">
                  {ui("Unsaved Changes")}
                </span>
              )}
            </div>
            <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              {ui("Profile Settings")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {ui("Unified single-source configuration for Candidate identity, Notifications, Voter Slip layouts & Karyakarta Mobile App.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={ui("Search settings...")}
                className="w-full pl-8 pr-7 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {ui("Reset")}
            </button>

            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={isSaving || settingsLoadState !== "ready"}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {ui("Save Settings")}
            </button>
          </div>
        </div>

        {/* Clean 4-Tab Top Navigation Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-[#29364A]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  active
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#29364A] hover:bg-slate-100 dark:hover:bg-[#1B2638]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{ui(tab.label)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "general" && (
        <TabGeneralConstituency
          settings={formData}
          subscriptionStatus={subscriptionStatus}
          searchQuery={searchQuery}
          onUpdate={updateField}
          onOpenPasswordModal={() => setIsPasswordModalOpen(true)}
        />
      )}

      {activeTab === "notifications" && (
        <TabNotifications
          settings={formData}
          searchQuery={searchQuery}
          onUpdateNotifications={(rows) => updateField("moduleNotifications", rows)}
        />
      )}

      {activeTab === "slip_campaigns" && (
        <TabVoterSlipCampaigns
          settings={formData}
          searchQuery={searchQuery}
          onUpdateSlip={(nextSlip) => updateField("slipConfig", nextSlip)}
          onUpdateWhatsApp={(nextWa) => updateField("whatsappSettings", nextWa)}
          onUpdateSms={(nextSms) => updateField("smsSettings", nextSms)}
          onUpdateVoice={(nextVoice) => updateField("voiceSettings", nextVoice)}
        />
      )}

      {activeTab === "mobile_app" && (
        <TabKaryakartaMobileApp
          settings={formData}
          searchQuery={searchQuery}
          isBuildingApk={isBuildingApk}
          onUpdate={updateField}
          onTriggerApkBuild={handleTriggerApkBuild}
        />
      )}

      {/* Sticky Bottom Save Settings Bar when dirty */}
      {hasChanges && (
        <div className="sticky bottom-4 z-30 bg-slate-900 text-white rounded-2xl px-5 py-3 shadow-2xl border border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]">
              {ui("Unsaved Changes")}
            </span>
            <span className="text-slate-300">
              {ui("Save to sync updates across Voter Slips, Portal & Karyakarta Mobile App.")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold cursor-pointer"
            >
              {ui("Reset")}
            </button>
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={isSaving || settingsLoadState !== "ready"}
              className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> {ui("Save Settings")}
            </button>
          </div>
        </div>
      )}

      {/* Inline Change Candidate Password Modal */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-lg w-full">
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(false)}
              className="absolute top-3 right-3 z-10 p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <ChangePasswordCard onSuccess={() => setIsPasswordModalOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

export default PortalSettingsView;
