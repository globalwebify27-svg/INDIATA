"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import React, { useEffect, useMemo, useState } from "react";
import {
  Printer,
  MessageCircle,
  X,
  Users,
  FileText,
  Image as ImageIcon,
  Layers,
  User,
  Download,
  CheckCircle2,
} from "lucide-react";
import type { ElectorRecord } from "../voter-management-view";
import type { LinkedFamilyMemberItem } from "../voter-profile-detail-view";
import {
  loadPortalSettings,
  DEFAULT_PORTAL_SETTINGS,
  PORTAL_SETTINGS_EVENT,
  type PortalProfileSettings,
} from "@/lib/portal-settings-store";
import {
  type PrintSlipOption,
  type SlipFamilyTarget,
  type WhatsAppSlipOption,
  buildFamilyWhatsAppText,
  buildIndividualWhatsAppText,
  generateVoterSlipPngDataUrl,
  normalizeSlipTargets,
  triggerDataUrlDownload,
} from "@/lib/voter-slip-generator";

export type SlipModalFlowMode = "WHATSAPP" | "PRINT";

interface VoterSlipPreviewModalProps {
  isOpen: boolean;
  initialFlow?: SlipModalFlowMode;
  onClose: () => void;
  voter: ElectorRecord;
  familyMembers?: LinkedFamilyMemberItem[];
  primaryPhone: string;
  onPrintSlip: (
    option: PrintSlipOption,
    targets: SlipFamilyTarget[]
  ) => Promise<void> | void;
  onSendWhatsApp: (
    option: WhatsAppSlipOption,
    targets: SlipFamilyTarget[],
    payload: { textMessage?: string; imageDataUrl?: string },
    delivery: "share" | "api",
  ) => Promise<void> | void;
}

function PrintableSlipCard({
  target,
  settings,
}: {
  target: SlipFamilyTarget;
  settings: PortalProfileSettings;
}) {
  const ui = useUiText("voters");
  const genderLabel =
    target.gender === "FEMALE"
      ? "Female / महिला"
      : target.gender === "MALE"
      ? "Male / पुरुष"
      : "Other / इतर";

  return (
    <div className="bg-white text-slate-900 w-full max-w-[340px] p-4 rounded-xl border border-slate-300 shadow-sm font-sans text-xs space-y-2.5 print:break-inside-avoid print:shadow-none print:mb-4">
      <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-1">
        <div className="flex items-center justify-between px-1 text-[10px] font-bold text-slate-700">
          <span>{settings.candidateNameEn}</span>
          <span>{ui("Booth #")}{target.boothNumber || "—"} {ui("Team")}</span>
        </div>
        <div className="font-black text-sm tracking-tight text-slate-950">
          {settings.partyNameLocal} / {settings.partyNameEn}
        </div>
        <div className="font-bold text-[12px] text-slate-800">
          {ui("Voter Information / मतदाता पर्ची")}
        </div>
        <div className="text-[10px] font-semibold text-slate-600">
          आपला प्रत्येक मत लोकशाहीसाठी अनमोल आहे
        </div>
      </div>

      <div className="border border-dashed border-slate-500 rounded-md px-2.5 py-1.5 text-center bg-slate-50">
        <div className="font-black text-[12px]">
          {ui("Official Polling Hours")}
        </div>
        <div className="text-[10px] font-semibold text-slate-700">
          {ui("Time:")} {settings.pollingStartTime || ui("07:00 AM")} {ui("to")}{" "}
          {settings.pollingEndTime || ui("06:00 PM")}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 py-1 px-1">
        <svg viewBox="0 0 180 44" className="h-10 flex-1" aria-label={ui("Voter Slip Barcode")}>
          {[
            2, 4, 2, 1, 3, 2, 1, 4, 2, 2, 3, 1, 2, 4, 1, 2, 3, 2, 1, 3, 4, 1, 2, 2, 3, 1,
            4, 2, 1, 3,
          ].map((w, idx) => {
            const x = idx * 6;
            return (
              <rect
                key={idx}
                x={idx % 2 === 0 ? x : x + 1}
                y={2}
                width={idx % 2 === 0 ? w : Math.max(1, w - 1)}
                height={40}
                fill="#0f172a"
              />
            );
          })}
        </svg>
        <svg
          viewBox="0 0 48 48"
          className="w-10 h-10 shrink-0 border border-slate-800 p-0.5"
          aria-label={ui("Voter Verification QR")}
        >
          <rect x="2" y="2" width="12" height="12" fill="none" stroke="#0f172a" strokeWidth="2.5" />
          <rect x="5.5" y="5.5" width="5" height="5" fill="#0f172a" />
          <rect x="34" y="2" width="12" height="12" fill="none" stroke="#0f172a" strokeWidth="2.5" />
          <rect x="37.5" y="5.5" width="5" height="5" fill="#0f172a" />
          <rect x="2" y="34" width="12" height="12" fill="none" stroke="#0f172a" strokeWidth="2.5" />
          <rect x="5.5" y="37.5" width="5" height="5" fill="#0f172a" />
          <rect x="19" y="6" width="4" height="4" fill="#0f172a" />
          <rect x="26" y="10" width="4" height="4" fill="#0f172a" />
          <rect x="18" y="18" width="10" height="4" fill="#0f172a" />
          <rect x="22" y="24" width="6" height="6" fill="#0f172a" />
          <rect x="34" y="22" width="8" height="4" fill="#0f172a" />
          <rect x="19" y="34" width="6" height="6" fill="#0f172a" />
          <rect x="30" y="32" width="10" height="8" fill="#0f172a" />
        </svg>
      </div>

      <div className="border border-dashed border-slate-500 rounded-md divide-y divide-dashed divide-slate-400 text-[11px]">
        <div className="p-2">
          <span className="text-slate-600 block text-[10px]">
            {ui("Assembly No. & Name / विधानसभा निर्वाचन क्षेत्र:")}
          </span>
          <span className="font-bold text-slate-950">
            {target.constituencyNo} - {target.constituency}
          </span>
        </div>

        <div className="grid grid-cols-2 divide-x divide-dashed divide-slate-400">
          <div className="p-2">
            <span className="text-slate-600 block text-[10px]">{ui("Part No. / भाग संख्या:")}</span>
            <span className="font-black text-slate-950">{target.partNo || "—"}</span>
          </div>
          <div className="p-2">
            <span className="text-slate-600 block text-[10px]">{ui("Serial No. / अनुक्रमांक:")}</span>
            <span className="font-black text-slate-950">{target.serialNo || "—"}</span>
          </div>
        </div>

        <div className="p-2">
          <span className="text-slate-600 text-[10px]">{ui("Name / मतदाता का नाम:")} </span>
          <span className="font-black text-slate-950">
            {target.fullName || "—"}
            {target.hindiName ? ` (${target.hindiName})` : ""}
          </span>
        </div>

        <div className="p-2">
          <span className="text-slate-600 text-[10px]">{ui("Gender-Age / लिंग-आयु:")} </span>
          <span className="font-bold text-slate-950">
            {genderLabel} - {target.age || "—"} {ui("yrs")}
          </span>
        </div>

        <div className="p-2">
          <span className="text-slate-600 text-[10px]">
            {ui("EPIC No. (Voter ID) / मतदाता पहचान पत्र क्र.:")}{" "}
          </span>
          <span className="font-mono font-black text-slate-950">{target.epicNumber || "—"}</span>
        </div>

        <div className="p-2">
          <span className="text-slate-600 text-[10px]">
            {ui("Relative Name / पिता/पति का नाम:")}{" "}
          </span>
          <span className="font-bold text-slate-950">
            {target.relativeName || "N/A"}
            {target.relativeHindiName ? ` (${target.relativeHindiName})` : ""}
          </span>
        </div>

        <div className="p-2">
          <span className="text-slate-600 block text-[10px]">
            {ui("Polling Station / मतदान केंद्र:")}
          </span>
          <span className="font-bold text-slate-950">
            {target.pollingStation || "—"} {ui("- Booth #")}{target.boothNumber || "—"}
          </span>
        </div>

        <div className="p-2 bg-slate-50">
          <span className="text-slate-600 block text-[10px]">
            {ui("Local Karyakarta assistance:")}
          </span>
          <span className="font-bold text-slate-950">
            {target.karyakartaName || ui("Booth Team")} {ui("•")}{" "}
            {settings.supportHelplinePhone || settings.primaryWhatsAppPhone || "—"}
          </span>
        </div>
      </div>

      <div className="border border-dashed border-slate-500 rounded-md px-2 py-1.5 text-center font-bold text-[10px] text-slate-800">
        कृपया अपना मतदान पहचान पत्र या अन्य पहचान पत्र साथ लाएं!
      </div>
    </div>
  );
}

export function VoterSlipPreviewModal({
  isOpen,
  initialFlow = "WHATSAPP",
  onClose,
  voter,
  familyMembers,
  primaryPhone,
  onPrintSlip,
  onSendWhatsApp,
}: VoterSlipPreviewModalProps) {
  const ui = useUiText("voters");
  const [settings, setSettings] = useState<PortalProfileSettings>(
    DEFAULT_PORTAL_SETTINGS
  );
  const [flowMode, setFlowMode] = useState<SlipModalFlowMode>(initialFlow);
  const [whatsappOption, setWhatsappOption] = useState<WhatsAppSlipOption>("TEXT");
  const [printOption, setPrintOption] = useState<PrintSlipOption>("INDIVIDUAL");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setFlowMode(initialFlow);
  }, [initialFlow, isOpen]);

  useEffect(() => {
    const sync = () => setSettings(loadPortalSettings());
    sync();
    window.addEventListener(PORTAL_SETTINGS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PORTAL_SETTINGS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [isOpen]);

  const allFamilyTargets = useMemo(
    () => normalizeSlipTargets(voter, familyMembers),
    [voter, familyMembers]
  );

  const primaryTarget = allFamilyTargets[0];

  const generatedImageUrl = useMemo(() => {
    if (!isOpen || !primaryTarget) return "";
    if (
      flowMode === "WHATSAPP" &&
      (whatsappOption === "IMAGE" || whatsappOption === "TEXT_IMAGE")
    ) {
      return generateVoterSlipPngDataUrl(primaryTarget, settings);
    }
    return "";
  }, [isOpen, flowMode, whatsappOption, primaryTarget, settings]);

  const previewTextMessage = useMemo(() => {
    if (!primaryTarget) return "";
    if (whatsappOption === "FAMILY") {
      return buildFamilyWhatsAppText(primaryTarget, allFamilyTargets, settings);
    }
    return buildIndividualWhatsAppText(primaryTarget, settings);
  }, [primaryTarget, allFamilyTargets, whatsappOption, settings]);

  if (!isOpen || !primaryTarget) return null;

  const activeWhatsAppTargets =
    whatsappOption === "FAMILY" ? allFamilyTargets : [primaryTarget];
  const activePrintTargets =
    printOption === "FAMILY" ? allFamilyTargets : [primaryTarget];

  const handleConfirmWhatsApp = async (delivery: "share" | "api") => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if ((whatsappOption === "IMAGE" || whatsappOption === "TEXT_IMAGE") && !generatedImageUrl) {
        window.alert(ui("Please wait for the slip image to finish generating."));
        return;
      }
      await onSendWhatsApp(whatsappOption, activeWhatsAppTargets, {
        textMessage:
            previewTextMessage,
        imageDataUrl:
          whatsappOption === "IMAGE" || whatsappOption === "TEXT_IMAGE"
            ? generatedImageUrl
            : undefined,
      }, delivery);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPrint = async () => {
    setIsSubmitting(true);
    try {
      await onPrintSlip(printOption, activePrintTargets);
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappModes: Array<{
    id: WhatsAppSlipOption;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "FAMILY",
      title: "Family Slip Generation",
      subtitle: `All ${allFamilyTargets.length} family members list sent on WhatsApp`,
      badge: `+${allFamilyTargets.length} Slip${allFamilyTargets.length > 1 ? "s" : ""} Count`,
      icon: Users,
    },
    {
      id: "TEXT",
      title: "Text Slip Generation",
      subtitle: "Individual voter slip info as WhatsApp text message",
      badge: "+1 Slip Count",
      icon: FileText,
    },
    {
      id: "IMAGE",
      title: "Image Slip Generation",
      subtitle: "Individual voter slip card generated as PNG image",
      badge: "+1 Slip Count",
      icon: ImageIcon,
    },
    {
      id: "TEXT_IMAGE",
      title: "Text and Image",
      subtitle: "Combination of generated slip image + text details",
      badge: "+1 Slip Count",
      icon: Layers,
    },
  ];

  const printModes: Array<{
    id: PrintSlipOption;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "INDIVIDUAL",
      title: "Print Individual Slip",
      subtitle: `Print official voter slip for ${primaryTarget.fullName}`,
      badge: "1 Slip",
      icon: User,
    },
    {
      id: "FAMILY",
      title: "Print Family Slips",
      subtitle: `Print combined slips for all ${allFamilyTargets.length} family member(s)`,
      badge: `${allFamilyTargets.length} Slip${allFamilyTargets.length > 1 ? "s" : ""}`,
      icon: Users,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full shadow-2xl overflow-hidden animate-scaleUp max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 print:hidden">
          <div>
            <h3 className="font-black text-slate-900 dark:text-white text-sm">
              {flowMode === "WHATSAPP"
                ? ui("Slip on WhatsApp — Select Delivery Format")
                : ui("Print Voter Slip — Select Print Scope")}
            </h3>
            <p className="text-[11px] text-slate-500">
              {ui("EPIC")} {voter.epicNumber || "—"} {ui("• Booth #")}{voter.boothNumber || "—"} {ui("•")}{" "}
              {allFamilyTargets.length} {ui("Linked Family Member(s)")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFlowMode("WHATSAPP")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  flowMode === "WHATSAPP"
                    ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                    : "text-slate-500"
                }`}
              >
                {ui("WhatsApp")}
              </button>
              <button
                type="button"
                onClick={() => setFlowMode("PRINT")}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  flowMode === "PRINT"
                    ? "bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-2xs"
                    : "text-slate-500"
                }`}
              >
                {ui("Print Slip")}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Option Selector Grid */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 print:hidden">
          {flowMode === "WHATSAPP" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {whatsappModes.map((mode) => {
                const Icon = mode.icon;
                const active = whatsappOption === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setWhatsappOption(mode.id)}
                    className={`text-left p-3 rounded-2xl border transition cursor-pointer flex items-start gap-2.5 ${
                      active
                        ? "border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {ui(mode.title)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                          {mode.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {mode.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {printModes.map((mode) => {
                const Icon = mode.icon;
                const active = printOption === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPrintOption(mode.id)}
                    className={`text-left p-3 rounded-2xl border transition cursor-pointer flex items-start gap-2.5 ${
                      active
                        ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-blue-600 text-white"
                          : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {ui(mode.title)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 shrink-0">
                          {mode.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {mode.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Preview Body */}
        <div
          id="printable-voter-slip"
          className="p-5 overflow-y-auto bg-slate-100 dark:bg-slate-950/60 flex-1 space-y-4"
        >
          {flowMode === "WHATSAPP" ? (
            <div className="space-y-4">
              {whatsappOption === "FAMILY" && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {ui("Family Members Included (")}{allFamilyTargets.length})
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full">
                      {ui("Karyakarta Slips Distributed +")}{allFamilyTargets.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {allFamilyTargets.map((m) => (
                      <span
                        key={m.id}
                        className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        {m.fullName || "—"} ({m.epicNumber || "—"})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(whatsappOption === "IMAGE" || whatsappOption === "TEXT_IMAGE") &&
                generatedImageUrl && (
                  <div className="flex flex-col items-center gap-2">
                    <LazyImage
                      src={generatedImageUrl}
                      alt={`Voter Slip ${primaryTarget.epicNumber}`}
                      className="w-full max-w-[300px] rounded-xl border border-slate-300 shadow-sm bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        triggerDataUrlDownload(
                          generatedImageUrl,
                          `voter-slip-${primaryTarget.epicNumber}.png`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-600" />
                      {ui("Download Slip PNG")}
                    </button>
                  </div>
                )}

              {whatsappOption !== "IMAGE" && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {ui("WhatsApp Message Preview")}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                    {previewTextMessage}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4">
              {activePrintTargets.map((target) => (
                <PrintableSlipCard
                  key={target.id}
                  target={target}
                  settings={settings}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 text-xs print:hidden">
          <span className="text-[11px] text-slate-500">
            {flowMode === "WHATSAPP"
                  ? primaryPhone ? ui("API recipient") + " " + primaryPhone : ui("No API recipient on file")
              : `Ready to print ${activePrintTargets.length} slip${
                  activePrintTargets.length > 1 ? "s" : ""
                }`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
            {flowMode === "PRINT" ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmPrint}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {printOption === "FAMILY"
                    ? `Print Family Slips (${activePrintTargets.length})`
                    : ui("Print Individual Slip")}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleConfirmWhatsApp("share")}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{ui("Share via WhatsApp")}</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleConfirmWhatsApp("api")}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{ui("Send via WhatsApp API")}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
