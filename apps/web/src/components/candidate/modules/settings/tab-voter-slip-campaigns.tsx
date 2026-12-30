"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import React from "react";
import {
  Printer,
  MessageSquare,
  Mail,
  Headphones,
  Vote,
} from "lucide-react";
import type {
  PortalProfileSettings,
  VoterSlipDesignerConfig,
} from "@/lib/portal-settings-store";

interface TabVoterSlipCampaignsProps {
  settings: PortalProfileSettings;
  searchQuery: string;
  onUpdateSlip: (nextSlip: VoterSlipDesignerConfig) => void;
  onUpdateWhatsApp: (next: PortalProfileSettings["whatsappSettings"]) => void;
  onUpdateSms: (next: PortalProfileSettings["smsSettings"]) => void;
  onUpdateVoice: (next: PortalProfileSettings["voiceSettings"]) => void;
}

export function TabVoterSlipCampaigns({
  settings,
  searchQuery,
  onUpdateSlip,
  onUpdateWhatsApp,
  onUpdateSms,
  onUpdateVoice,
}: TabVoterSlipCampaignsProps) {
  const ui = useUiText("settings");
  const q = searchQuery.trim().toLowerCase();
  const matches = (keywords: string) =>
    !q || keywords.toLowerCase().includes(q);

  const slip = settings.slipConfig;
  const setSlipField = <K extends keyof VoterSlipDesignerConfig>(
    key: K,
    val: VoterSlipDesignerConfig[K]
  ) => {
    onUpdateSlip({ ...slip, [key]: val });
  };

  const handlePresetChange = (preset: VoterSlipDesignerConfig["printerPreset"]) => {
    const defaultWidth = preset === "58mm" ? 58 : preset === "80mm" ? 80 : 105;
    onUpdateSlip({ ...slip, printerPreset: preset, slipWidthMm: defaultWidth });
  };

  // Convert mm width cleanly to scaled preview pixels (~3.6px/mm bounded for screen)
  const previewWidthPx = Math.max(210, Math.min(390, Math.round(slip.slipWidthMm * 3.8)));

  return (
    <div className="space-y-5 text-xs">
      {/* 1. Voter Slip Dimensions, Border & Live Preview (2-Column Split Card) */}
      {matches("voter slip thermal 58mm 80mm a6 border padding url qr barcode preview") && (
        <div
          id="voter-slip-designer"
          className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-6 shadow-xs space-y-5"
        >
          <div className="border-b border-slate-100 dark:border-[#29364A] pb-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Printer className="w-4 h-4 text-blue-600" />
              {ui("Voter Slip Dimensions, Border & Live Interactive Preview")}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
              {ui("Adjust thermal paper dimensions, border thickness, padding, and content visibility—the preview updates live.")}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Controls */}
            <div className="lg:col-span-6 space-y-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Printer Preset")}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "58mm", label: "2-Inch (58 mm)" },
                      { id: "80mm", label: "3-Inch (80 mm)" },
                      { id: "A6", label: "Digital / A6" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePresetChange(p.id)}
                      className={`py-2 px-2.5 rounded-xl border font-bold text-[11px] transition cursor-pointer ${
                        slip.printerPreset === p.id
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-slate-50 dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {ui("Slip Width (mm)")}
                  </label>
                  <input
                    type="number"
                    min={40}
                    max={150}
                    value={slip.slipWidthMm}
                    onChange={(e) =>
                      setSlipField("slipWidthMm", Math.max(40, Math.min(150, Number(e.target.value) || 58)))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono font-bold"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">
                      {ui("Slip Height")}
                    </label>
                    <label className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slip.slipHeightAuto}
                        onChange={(e) => setSlipField("slipHeightAuto", e.target.checked)}
                      />
                      {ui("Auto-Fit")}
                    </label>
                  </div>
                  <input
                    type="number"
                    min={70}
                    max={240}
                    disabled={slip.slipHeightAuto}
                    value={slip.slipHeightMm}
                    onChange={(e) =>
                      setSlipField("slipHeightMm", Math.max(70, Math.min(240, Number(e.target.value) || 115)))
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono font-bold disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Slip URL (Optional Digital Landing Link)")}
                </label>
                <input
                  type="url"
                  value={slip.slipUrl}
                  onChange={(e) => setSlipField("slipUrl", e.target.value)}
                  placeholder="https://example.com/slip"
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
                />
              </div>

              {/* Border Controls */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-white">
                    {ui("Outer Border Controls")}
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slip.showOuterBorder}
                      onChange={(e) => setSlipField("showOuterBorder", e.target.checked)}
                    />
                    {ui("Show Outer Border")}
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      {ui("Border Width")}
                    </label>
                    <select
                      disabled={!slip.showOuterBorder}
                      value={slip.borderWidthPx}
                      onChange={(e) =>
                        setSlipField("borderWidthPx", Number(e.target.value) as 0 | 1 | 2 | 3)
                      }
                      className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151E2D] font-bold disabled:opacity-50"
                    >
                      <option value={0}>{ui("0px")}</option>
                      <option value={1}>{ui("1px")}</option>
                      <option value={2}>{ui("2px")}</option>
                      <option value={3}>{ui("3px")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      {ui("Border Style")}
                    </label>
                    <select
                      disabled={!slip.showOuterBorder}
                      value={slip.borderStyle}
                      onChange={(e) =>
                        setSlipField(
                          "borderStyle",
                          e.target.value as VoterSlipDesignerConfig["borderStyle"]
                        )
                      }
                      className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151E2D] font-bold disabled:opacity-50"
                    >
                      <option value="solid">{ui("Solid")}</option>
                      <option value="dashed">{ui("Dashed")}</option>
                      <option value="double">{ui("Double")}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    {ui("Inner Padding (Top / Bottom / Left / Right in mm)")}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { k: "paddingTopMm", label: "Top" },
                        { k: "paddingBottomMm", label: "Bottom" },
                        { k: "paddingLeftMm", label: "Left" },
                        { k: "paddingRightMm", label: "Right" },
                      ] as const
                    ).map((pad) => (
                      <div key={pad.k}>
                        <span className="text-[10px] text-slate-500 block">{pad.label}</span>
                        <input
                          type="number"
                          min={0}
                          max={15}
                          value={slip[pad.k]}
                          onChange={(e) =>
                            setSlipField(pad.k, Math.max(0, Math.min(15, Number(e.target.value) || 0)))
                          }
                          className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151E2D] font-mono text-center"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Slip Content Checkboxes */}
              <div className="space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  {ui("Slip Content Elements")}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { k: "showCandidatePhotoSymbol", label: "Candidate Photo & Symbol" },
                      { k: "showPollingTimings", label: "Polling Timings" },
                      { k: "showQrBarcode", label: "QR / Barcode" },
                      { k: "showKaryakartaFooter", label: "Karyakarta Name & Mobile" },
                      { k: "showBilingualDetails", label: "Bilingual Voter Details" },
                    ] as const
                  ).map((cb) => (
                    <label
                      key={cb.k}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/60 dark:bg-[#0B101A] font-semibold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={slip[cb.k]}
                        onChange={(e) => setSlipField(cb.k, e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span>{cb.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Live Interactive Thermal/Digital Slip Preview */}
            <div className="lg:col-span-6 bg-slate-100 dark:bg-[#0B101A] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 flex flex-col items-center justify-center min-h-[430px]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">
                {ui("Live Preview (")}{slip.slipWidthMm}{ui("mm •")}{" "}
                {slip.slipHeightAuto ? ui("Auto-Fit Height") : `${slip.slipHeightMm}mm`})
              </div>

              <div
                className="bg-white text-slate-900 rounded-lg shadow-md transition-all overflow-hidden"
                style={{
                  width: `${previewWidthPx}px`,
                  minHeight: slip.slipHeightAuto ? undefined : `${Math.round(slip.slipHeightMm * 2.5)}px`,
                  borderWidth: slip.showOuterBorder ? `${slip.borderWidthPx}px` : "0px",
                  borderStyle: slip.showOuterBorder ? slip.borderStyle : "none",
                  borderColor: "#334155",
                  paddingTop: `${slip.paddingTopMm * 2}px`,
                  paddingBottom: `${slip.paddingBottomMm * 2}px`,
                  paddingLeft: `${slip.paddingLeftMm * 2}px`,
                  paddingRight: `${slip.paddingRightMm * 2}px`,
                }}
              >
                <div className="space-y-2 text-[11px]">
                  <div className="text-center border-b border-dashed border-slate-400 pb-2">
                    {slip.showCandidatePhotoSymbol && (
                      <div className="flex items-center justify-center gap-2 mb-1">
                        {settings.votingSymbolImage ? (
                          <LazyImage
                            src={settings.votingSymbolImage}
                            alt="Symbol"
                            className="w-7 h-7 object-contain"
                          />
                        ) : (
                          <Vote className="w-6 h-6 text-blue-700" />
                        )}
                        <span className="font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                          {settings.votingSymbolEn}
                          {slip.showBilingualDetails ? ` / ${settings.votingSymbolLocal}` : ""}
                        </span>
                      </div>
                    )}
                    <div className="font-black text-xs text-slate-950">
                      {settings.partyNameEn}
                    </div>
                    {slip.showBilingualDetails && (
                      <div className="font-bold text-[10px] text-slate-700">
                        {settings.partyNameLocal} {ui("• मतदाता पर्ची")}
                      </div>
                    )}
                    <div className="font-extrabold text-blue-800 mt-0.5">
                      {settings.candidateNameEn}
                      {slip.showBilingualDetails ? ` (${settings.candidateNameLocal})` : ""}
                    </div>
                  </div>

                  {slip.showPollingTimings && (
                    <div className="bg-slate-50 border border-dashed border-slate-400 rounded px-2 py-1 text-center">
                      <div className="font-bold text-[10px]">{settings.electionNameEn}</div>
                      <div className="text-[10px] text-slate-700">
                        {ui("Polling Time:")} {settings.pollingStartTime} – {settings.pollingEndTime}
                      </div>
                    </div>
                  )}

                  {slip.showQrBarcode && (
                    <div className="flex items-center justify-between gap-2 px-1 py-0.5">
                      <svg viewBox="0 0 140 28" className="h-7 flex-1">
                        {[2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 2, 4, 1, 3, 2].map((w, idx) => (
                          <rect
                            key={idx}
                            x={idx * 7}
                            y={1}
                            width={w}
                            height={26}
                            fill="#0f172a"
                          />
                        ))}
                      </svg>
                      <div className="w-7 h-7 border-2 border-slate-900 flex items-center justify-center font-mono text-[8px] font-black">
                        {ui("QR")}
                      </div>
                    </div>
                  )}

                  <div className="border border-dashed border-slate-400 rounded p-2 space-y-1 text-[10px]">
                    <div>
                      <strong>{slip.showBilingualDetails ? ui("Name / नाव:") : ui("Name:")}</strong>{" "}
                      {ui("Rajesh Kumar Verma")}
                    </div>
                    <div className="flex justify-between">
                      <span><strong>{ui("Part:")}</strong> 325</span>
                      <span><strong>{ui("Serial:")}</strong> 14</span>
                      <span><strong>{ui("Booth:")}</strong> #101</span>
                    </div>
                    <div>
                      <strong>{ui("EPIC:")}</strong> {ui("MH34089211")}
                    </div>
                    <div>
                      <strong>{ui("Polling Station:")}</strong> {ui("PMC School No. 12, Kasba Peth")}
                    </div>
                  </div>

                  {slip.showKaryakartaFooter && (
                    <div className="bg-slate-100 rounded p-1.5 text-[10px] text-center font-semibold">
                      {ui("Karyakarta Help:")} {settings.supportHelplinePhone}
                      {slip.slipUrl && (
                        <div className="text-[9px] font-mono text-blue-700 truncate">
                          {slip.slipUrl}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Separated Communication Channel Settings Cards */}
      {matches("whatsapp dlt sms ai voice caller id retry dtmf") && (
        <div
          id="channel-campaign-settings"
          className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        >
          {/* WhatsApp Settings Card */}
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-3">
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              {ui("WhatsApp Settings")}
            </h4>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Approved WhatsApp Business Number")}
              </label>
              <input
                type="text"
                value={settings.whatsappSettings.businessNumber}
                onChange={(e) =>
                  onUpdateWhatsApp({
                    ...settings.whatsappSettings,
                    businessNumber: e.target.value,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Default Slip Attachment")}
              </label>
              <select
                value={settings.whatsappSettings.defaultAttachment}
                onChange={(e) =>
                  onUpdateWhatsApp({
                    ...settings.whatsappSettings,
                    defaultAttachment: e.target.value as "IMAGE" | "PDF",
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold"
              >
                <option value="PDF">{ui("PDF Voter Slip")}</option>
                <option value="IMAGE">{ui("Image Voter Slip (PNG)")}</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Daily Throttle Limit")}
              </label>
              <input
                type="number"
                value={settings.whatsappSettings.dailyThrottleLimit}
                onChange={(e) =>
                  onUpdateWhatsApp({
                    ...settings.whatsappSettings,
                    dailyThrottleLimit: Number(e.target.value) || 1000,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>
            <label className="flex items-center justify-between pt-1 font-semibold cursor-pointer">
              <span>{ui("Auto-Stop on STOP Reply")}</span>
              <input
                type="checkbox"
                checked={settings.whatsappSettings.autoStopOnStopReply}
                onChange={(e) =>
                  onUpdateWhatsApp({
                    ...settings.whatsappSettings,
                    autoStopOnStopReply: e.target.checked,
                  })
                }
                className="w-4 h-4 text-emerald-600 rounded"
              />
            </label>
          </div>

          {/* SMS Settings Card */}
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-3">
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <Mail className="w-4 h-4 text-blue-600" />
              {ui("SMS Settings (DLT)")}
            </h4>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("DLT Principal Entity ID")}
              </label>
              <input
                type="text"
                value={settings.smsSettings.dltEntityId}
                onChange={(e) =>
                  onUpdateSms({ ...settings.smsSettings, dltEntityId: e.target.value })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Approved Sender ID")}
              </label>
              <input
                type="text"
                value={settings.smsSettings.senderId}
                onChange={(e) =>
                  onUpdateSms({
                    ...settings.smsSettings,
                    senderId: e.target.value.toUpperCase(),
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono font-bold"
              />
            </div>
            <label className="flex items-center justify-between pt-2 font-semibold cursor-pointer">
              <span>{ui("Marathi / Hindi Unicode Encoding")}</span>
              <input
                type="checkbox"
                checked={settings.smsSettings.unicodeEnabled}
                onChange={(e) =>
                  onUpdateSms({
                    ...settings.smsSettings,
                    unicodeEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 text-blue-600 rounded"
              />
            </label>
            <label className="flex items-center justify-between pt-1 font-semibold cursor-pointer">
              <span>{ui("TRAI DND Filter Enforcement")}</span>
              <input
                type="checkbox"
                checked={settings.smsSettings.dndFilterEnabled}
                onChange={(e) =>
                  onUpdateSms({
                    ...settings.smsSettings,
                    dndFilterEnabled: e.target.checked,
                  })
                }
                className="w-4 h-4 text-blue-600 rounded"
              />
            </label>
          </div>

          {/* AI Voice Call Settings Card */}
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs space-y-3">
            <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
              <Headphones className="w-4 h-4 text-purple-600" />
              {ui("AI Voice Call Settings")}
            </h4>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Outbound Caller ID")}
              </label>
              <input
                type="text"
                value={settings.voiceSettings.outboundCallerId}
                onChange={(e) =>
                  onUpdateVoice({
                    ...settings.voiceSettings,
                    outboundCallerId: e.target.value,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Approved Candidate Voice Profile")}
              </label>
              <input
                type="text"
                value={settings.voiceSettings.voiceProfile}
                onChange={(e) =>
                  onUpdateVoice({
                    ...settings.voiceSettings,
                    voiceProfile: e.target.value,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {ui("Allowed Window")}
                </label>
                <input
                  type="text"
                  value={settings.voiceSettings.allowedWindow}
                  onChange={(e) =>
                    onUpdateVoice({
                      ...settings.voiceSettings,
                      allowedWindow: e.target.value,
                    })
                  }
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {ui("Max Retries")}
                </label>
                <select
                  value={settings.voiceSettings.maxRetries}
                  onChange={(e) =>
                    onUpdateVoice({
                      ...settings.voiceSettings,
                      maxRetries: Number(e.target.value) as 0 | 1 | 2,
                    })
                  }
                  className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] font-bold"
                >
                  <option value={0}>{ui("0 Retries")}</option>
                  <option value={1}>{ui("1 Retry")}</option>
                  <option value={2}>{ui("2 Retries")}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("DTMF Keypad Mapping")}
              </label>
              <input
                type="text"
                value={settings.voiceSettings.dtmfMapping}
                onChange={(e) =>
                  onUpdateVoice({
                    ...settings.voiceSettings,
                    dtmfMapping: e.target.value,
                  })
                }
                className="w-full p-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-[11px]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
