"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Megaphone,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  TestTube2,
  XCircle,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { ChangePasswordCard } from "@/components/auth/change-password-card";

type PlatformTab =
  | "GENERAL"
  | "API_VAULT"
  | "CAMPAIGN_GATEWAYS"
  | "EMAIL_SMTP"
  | "AI_VOICE"
  | "REDIRECTION_OAUTH"
  | "SECURITY_GOV";

interface SettingFieldItem {
  key: string;
  section: PlatformTab;
  label: string;
  isSecret: boolean;
  hasValue: boolean;
  value: string;
  description: string;
  updatedAt: string | null;
}

const SECTION_TABS: {
  key: PlatformTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  blurb: string;
}[] = [
  {
    key: "GENERAL",
    label: "General & Portal URLs",
    icon: Globe,
    blurb: "Platform identity, IST timezone, support helplines, and portal base URLs.",
  },
  {
    key: "API_VAULT",
    label: "API Keys Vault",
    icon: KeyRound,
    blurb: "AES-256-GCM encrypted API keys for Maps, eKYC, Payments, S3 & APK builds.",
  },
  {
    key: "CAMPAIGN_GATEWAYS",
    label: "Campaign Gateways",
    icon: Megaphone,
    blurb: "Default sender numbers, DLT Entity IDs, WhatsApp Cloud & AI Voice tokens.",
  },
  {
    key: "EMAIL_SMTP",
    label: "Email, SMTP & Push",
    icon: Mail,
    blurb: "Outbound SMTP mail settings, FCM Web Push key, and live test email diagnostic.",
  },
  {
    key: "AI_VOICE",
    label: "AI & Voice Providers",
    icon: Bot,
    blurb: "LLM provider keys, regional Marathi/Hindi/English voices, and token multipliers.",
  },
  {
    key: "REDIRECTION_OAUTH",
    label: "Webhooks & OAuth",
    icon: Link2,
    blurb: "Copyable inbound callback URLs, post-login redirects, and CORS domain whitelist.",
  },
  {
    key: "SECURITY_GOV",
    label: "Security & Governance",
    icon: ShieldCheck,
    blurb: "L0 Super Admin vault access rules, rotation schedules, and password management.",
  },
];

const TESTABLE_KEYS = new Set([
  "googleMapsApiKey",
  "ekycProviderKey",
  "paymentGatewaySecret",
  "storageS3AccessKey",
  "whatsappAccessToken",
  "smsGatewayApiKey",
  "aiVoiceGatewayKey",
  "llmApiKey",
  "fcmServerKey",
]);

export function PlatformSettingsView() {
  const ui = useUiText("settings");
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<PlatformTab>("GENERAL");
  const [sections, setSections] = useState<Record<string, SettingFieldItem[]>>({});
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // SMTP Test Email diagnostic
  const [testEmailTo, setTestEmailTo] = useState("");
  const [diagnosticResult, setDiagnosticResult] = useState<{
    ok: boolean;
    details: string;
    checkedAt: string;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superAdminApi.getPlatformSettings();
      if (res.success && res.data?.sections) {
        setSections(res.data.sections);
        const flat: Record<string, string> = {};
        for (const list of Object.values(res.data.sections) as SettingFieldItem[][]) {
          for (const item of list) {
            flat[item.key] = item.value;
          }
        }
        setDraftValues(flat);
        setRevealedSecrets({});
      }
    } catch {
      toast(ui("Failed to load Platform Settings vault."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    const fields = sections[activeTab] || [];
    const payload: Record<string, string> = {};
    for (const f of fields) {
      payload[f.key] = draftValues[f.key] ?? "";
    }

    setSaving(true);
    try {
      const res = await superAdminApi.updatePlatformSettingsSection(activeTab, payload);
      if (res.success) {
        toast(
          String(SECTION_TABS.find((t) => t.key === activeTab)?.label || activeTab) + " " + ui("saved with live reload."),
          "success",
        );
        await loadSettings();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRevealSecret = async (key: string) => {
    if (revealedSecrets[key] !== undefined) {
      setRevealedSecrets((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    setBusyKey(key);
    try {
      const res = await superAdminApi.revealPlatformSecret(key);
      if (res.success && res.data) {
        const plaintext = res.data.plaintext || "";
        setRevealedSecrets((prev) => ({ ...prev, [key]: plaintext }));
        if (plaintext) {
          setDraftValues((prev) => ({ ...prev, [key]: plaintext }));
        }
        toast(ui("Secret revealed & logged to Security Audit Ledger."), "info");
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Reveal failed.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRotateSecret = async (key: string) => {
    if (typeof window !== "undefined") {
      const ok = window.confirm(
        ui("Rotate API key for '") + String(key) + ui("'? Active integrations using the old token will need the new key immediately."),
      );
      if (!ok) return;
    }
    setBusyKey(key);
    try {
      const res = await superAdminApi.rotatePlatformSecret(key);
      if (res.success && res.data) {
        toast(ui("Rotated '") + String(key) + ui("' cleanly (") + String(res.data.maskedValue) + ").", "success");
        await loadSettings();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Key rotation failed.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestConnection = async (target: string, emailTarget?: string) => {
    setBusyKey(target);
    try {
      const res = await superAdminApi.testPlatformConnection(target, emailTarget);
      if (res.success && res.data) {
        if (target === "EMAIL_SMTP") {
          setDiagnosticResult({
            ok: res.data.ok,
            details: res.data.details,
            checkedAt: res.data.checkedAt,
          });
        }
        toast(res.data.details, res.data.ok ? "success" : "info");
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Connection test failed.", "error");
    } finally {
      setBusyKey(null);
    }
  };

  const activeMeta = SECTION_TABS.find((t) => t.key === activeTab)!;
  const activeFields = sections[activeTab] || [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6]">
              {ui("Platform Settings, Secret Vault & System Integrations")}
            </h2>
          </div>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Centralized configuration for all portals, encrypted API keys, SMTP, AI providers, webhooks, and live runtime reload (no server restart needed).")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
            <Lock className="w-3.5 h-3.5" />
            {ui("AES-256-GCM Encrypted • L0 Guard")}
          </span>
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="p-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Horizontal 7-Section Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-[#F1F5F9] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554]">
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === tab.key
                  ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                  : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {ui(tab.label)}
            </button>
          );
        })}
      </div>

      {/* Active Section Form */}
      <form
        onSubmit={handleSaveSection}
        className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] p-6 shadow-xs space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#0e3554]">
          <div>
            <h3 className="text-sm font-bold text-[#010627] dark:text-white">
              {activeMeta.label}
            </h3>
            <p className="text-xs text-[#717785] mt-0.5">{activeMeta.blurb}</p>
          </div>
          <button
            type="submit"
            disabled={saving || loading}
            className="px-4 py-2 rounded-xl bg-[#2087FE] hover:bg-[#166FE0] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? ui("Saving & Reloading...") : ui("Save Section")}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeFields.map((field) => {
            const isRevealed = revealedSecrets[field.key] !== undefined;
            const currentVal = draftValues[field.key] ?? "";
            const isWebhook =
              activeTab === "REDIRECTION_OAUTH" &&
              field.key.toLowerCase().includes("url");
            return (
              <div
                key={field.key}
                className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <label className="text-xs font-bold text-[#010627] dark:text-white flex items-center gap-1.5">
                      {field.label}
                      {field.isSecret && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                            field.hasValue
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {field.hasValue ? ui("Vaulted") : ui("Unset")}
                        </span>
                      )}
                    </label>
                    <p className="text-[11px] text-[#717785] mt-0.5">
                      {field.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type={field.isSecret && !isRevealed ? "password" : "text"}
                    value={currentVal}
                    onChange={(e) =>
                      setDraftValues((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={
                      field.isSecret
                        ? ui("Enter new secret value...")
                        : `Enter ${field.label}`
                    }
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#010627] dark:text-white font-mono"
                  />

                  {isWebhook && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(currentVal);
                        toast(ui("Copied") + " " + String(field.label) + ".", "success");
                      }}
                      title={ui("Copy URL")}
                      className="p-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#2087FE] hover:bg-blue-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {field.isSecret && (
                    <>
                      <button
                        type="button"
                        disabled={busyKey === field.key}
                        onClick={() => handleRevealSecret(field.key)}
                        title={isRevealed ? ui("Hide secret") : ui("Reveal (L0 Audit Logged)")}
                        className="p-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#475569] dark:text-slate-300 hover:text-[#2087FE]"
                      >
                        {isRevealed ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === field.key}
                        onClick={() => handleRotateSecret(field.key)}
                        title={ui("Rotate Key")}
                        className="p-2 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#475569] dark:text-slate-300 hover:text-amber-600"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  {TESTABLE_KEYS.has(field.key) && (
                    <button
                      type="button"
                      disabled={busyKey === field.key}
                      onClick={() => handleTestConnection(field.key)}
                      title={ui("Test Connection")}
                      className="px-2.5 py-2 rounded-lg bg-blue-50 dark:bg-[#2087FE]/15 text-[#2087FE] text-[11px] font-bold flex items-center gap-1 shrink-0"
                    >
                      <TestTube2 className="w-3.5 h-3.5" />
                      {ui("Test")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* SMTP Send Test Email Diagnostic Tool */}
        {activeTab === "EMAIL_SMTP" && (
          <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-[#041827] border border-[#2087FE]/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-[#010627] dark:text-white flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[#2087FE]" />
                  {ui("SMTP Connectivity & Send Test Email Diagnostic")}
                </h4>
                <p className="text-[11px] text-[#717785] mt-0.5">
                  {ui("Tests live TCP/TLS handshake against the configured SMTP host and validates sender identity for credential & alert emails.")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder={ui("admin-test@domain.in")}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237]"
                />
                <button
                  type="button"
                  disabled={busyKey === "EMAIL_SMTP"}
                  onClick={() => handleTestConnection("EMAIL_SMTP", testEmailTo)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2087FE] text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {busyKey === "EMAIL_SMTP" ? ui("Testing...") : ui("Send Test Email")}
                </button>
              </div>
            </div>

            {diagnosticResult && (
              <div
                className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                  diagnosticResult.ok
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {diagnosticResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{diagnosticResult.details}</span>
              </div>
            )}
          </div>
        )}
      </form>

      {/* Account Password Update under Security Tab */}
      {activeTab === "SECURITY_GOV" && <ChangePasswordCard />}
    </div>
  );
}
