"use client";

import React, { useEffect, useState } from "react";
import { Printer, MessageCircle, X } from "lucide-react";
import type { ElectorRecord } from "../voter-management-view";
import {
  loadPortalSettings,
  DEFAULT_PORTAL_SETTINGS,
  PORTAL_SETTINGS_EVENT,
  type PortalProfileSettings,
} from "@/lib/portal-settings-store";

interface VoterSlipPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  voter: ElectorRecord;
  primaryPhone: string;
  onPrintSlip: () => void;
  onSendWhatsApp: () => void;
}

export function VoterSlipPreviewModal({
  isOpen,
  onClose,
  voter,
  primaryPhone,
  onPrintSlip,
  onSendWhatsApp,
}: VoterSlipPreviewModalProps) {
  const [settings, setSettings] = useState<PortalProfileSettings>(
    DEFAULT_PORTAL_SETTINGS
  );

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

  if (!isOpen) return null;

  const genderLabel =
    voter.gender === "FEMALE"
      ? "Female / महिला"
      : voter.gender === "MALE"
      ? "Male / पुरुष"
      : "Other / इतर";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full shadow-2xl overflow-hidden animate-scaleUp max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-black text-slate-900 dark:text-white text-sm">
              Voter Information Slip Preview
            </h3>
            <p className="text-[11px] text-slate-500">
              Bilingual Thermal &amp; Digital Slip &bull; EPIC {voter.epicNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Thermal Receipt Slip Preview */}
        <div className="p-5 overflow-y-auto bg-slate-100 dark:bg-slate-950/60 flex justify-center">
          <div
            id="printable-voter-slip"
            className="bg-white text-slate-900 w-full max-w-[340px] p-4 rounded-xl border border-slate-300 shadow-sm font-sans text-xs space-y-2.5"
          >
            {/* Candidate & Party Header */}
            <div className="text-center border-b border-dashed border-slate-400 pb-2 space-y-1">
              <div className="flex items-center justify-between px-2 text-[10px] font-bold text-slate-700">
                <span>{settings.candidateNameEn}</span>
                <span>Booth #{voter.boothNumber} Team</span>
              </div>
              <div className="font-black text-sm tracking-tight text-slate-950">
                {settings.partyNameLocal} / {settings.partyNameEn}
              </div>
              <div className="font-bold text-[12px] text-slate-800">
                Voter Information / मतदाता पर्ची
              </div>
              <div className="text-[10px] font-semibold text-slate-600">
                आपला प्रत्येक मत लोकशाहीसाठी अनमोल आहे
              </div>
            </div>

            {/* Voting Date & Time */}
            <div className="border border-dashed border-slate-500 rounded-md px-2.5 py-1.5 text-center bg-slate-50">
              <div className="font-black text-[12px]">Voting Date: 20-11-2024 (बुधवार)</div>
              <div className="text-[10px] font-semibold text-slate-700">
                Time: Morning 07:00 AM to Evening 06:00 PM
              </div>
            </div>

            {/* Barcode + QR Verification */}
            <div className="flex items-center justify-between gap-2 py-1 px-1">
              {/* Crisp 1D Barcode */}
              <svg viewBox="0 0 180 48" className="h-12 flex-1" aria-label="Voter Slip Barcode">
                {[
                  2, 4, 2, 1, 3, 2, 1, 4, 2, 2, 3, 1, 2, 4, 1, 2, 3, 2, 1, 3, 4, 1, 2, 2, 3, 1,
                  4, 2, 1, 3,
                ].map((w, idx) => {
                  const x = idx * 6;
                  return idx % 2 === 0 ? (
                    <rect key={idx} x={x} y={2} width={w} height={44} fill="#0f172a" />
                  ) : (
                    <rect key={idx} x={x + 1} y={2} width={Math.max(1, w - 1)} height={44} fill="#0f172a" />
                  );
                })}
              </svg>

              {/* Crisp QR Box */}
              <svg viewBox="0 0 48 48" className="w-12 h-12 shrink-0 border border-slate-800 p-0.5" aria-label="Voter Verification QR">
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

            {/* Structured Electoral Roll Table */}
            <div className="border border-dashed border-slate-500 rounded-md divide-y divide-dashed divide-slate-400 text-[11px]">
              <div className="p-2">
                <span className="text-slate-600 block text-[10px]">
                  Assembly No. &amp; Name / विधानसभा निर्वाचन क्षेत्र:
                </span>
                <span className="font-bold text-slate-950">
                  {voter.constituencyNo || "215"} - {voter.constituency || "Kasba Peth"}
                </span>
              </div>

              <div className="grid grid-cols-2 divide-x divide-dashed divide-slate-400">
                <div className="p-2">
                  <span className="text-slate-600 block text-[10px]">Part No. / भाग संख्या:</span>
                  <span className="font-black text-slate-950">{voter.partNo || 325}</span>
                </div>
                <div className="p-2">
                  <span className="text-slate-600 block text-[10px]">
                    Serial No. / अनुक्रमांक:
                  </span>
                  <span className="font-black text-slate-950">{voter.serialNo || 3}</span>
                </div>
              </div>

              <div className="p-2">
                <span className="text-slate-600 text-[10px]">Name / मतदाता का नाम: </span>
                <span className="font-black text-slate-950">
                  {voter.fullName}
                  {voter.hindiName ? ` (${voter.hindiName})` : ""}
                </span>
              </div>

              <div className="p-2">
                <span className="text-slate-600 text-[10px]">Gender-Age / लिंग-आयु: </span>
                <span className="font-bold text-slate-950">
                  {genderLabel} - {voter.age} yrs
                </span>
              </div>

              <div className="p-2">
                <span className="text-slate-600 text-[10px]">
                  EPIC No. (Voter ID) / मतदाता पहचान पत्र क्र.:{" "}
                </span>
                <span className="font-mono font-black text-slate-950">{voter.epicNumber}</span>
              </div>

              <div className="p-2">
                <span className="text-slate-600 text-[10px]">
                  Relative Name / पिता/पति का नाम:{" "}
                </span>
                <span className="font-bold text-slate-950">
                  {voter.relativeName || "N/A"}
                  {voter.relativeHindiName ? ` (${voter.relativeHindiName})` : ""}
                </span>
              </div>

              <div className="p-2">
                <span className="text-slate-600 block text-[10px]">
                  Polling Station / मतदान केंद्र:
                </span>
                <span className="font-bold text-slate-950">
                  {voter.pollingStation} - Booth #{voter.boothNumber}
                </span>
              </div>

              <div className="p-2 bg-slate-50">
                <span className="text-slate-600 block text-[10px]">
                  Local Karyakarta assistance:
                </span>
                <span className="font-bold text-slate-950">
                  {voter.karyakartaName || "Pooja Jadhav"} &bull; +91 98230 99887
                </span>
              </div>
            </div>

            <div className="border border-dashed border-slate-500 rounded-md px-2 py-1.5 text-center font-bold text-[10px] text-slate-800">
              कृपया अपना मतदान पहचान पत्र या अन्य पहचान पत्र साथ लाएं!
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={onPrintSlip}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-blue-600" />
            Print Slip
          </button>
          <button
            type="button"
            onClick={onSendWhatsApp}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Send on WhatsApp ({primaryPhone})
          </button>
        </div>
      </div>
    </div>
  );
}
