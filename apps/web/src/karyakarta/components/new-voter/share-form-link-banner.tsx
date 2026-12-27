"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  Copy,
  Check,
  MessageCircle,
  QrCode,
  Link2,
  X,
  Download,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";
import { useKaryakartaAuth } from "../../context/karyakarta-auth-context";

interface ShareLinkPayload {
  code: string;
  organizationName?: string;
  constituencyName?: string;
  karyakartaName?: string;
}

interface ShareFormLinkBannerProps {
  qrOpen?: boolean;
  onQrOpenChange?: (open: boolean) => void;
  shareSheetOpen?: boolean;
  onShareSheetOpenChange?: (open: boolean) => void;
}

export function ShareFormLinkBanner({
  qrOpen: controlledQrOpen,
  onQrOpenChange,
  shareSheetOpen: controlledShareSheetOpen,
  onShareSheetOpenChange,
}: ShareFormLinkBannerProps) {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const { showToast } = useToast();

  const fallbackCode = useMemo(() => {
    const clean = (user?.name || "karyakarta")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase()
      .slice(0, 12);
    const suffix = (user?.id || "0001").replace(/[^a-z0-9]/gi, "").slice(-4).toLowerCase();
    return `${clean || "cadre"}-${suffix || "0001"}`;
  }, [user?.name, user?.id]);

  const [shareCode, setShareCode] = useState<string>(fallbackCode);
  const [constituencyName, setConstituencyName] = useState<string>(
    user?.constituencyName || "215 - Kasba Peth Assembly"
  );
  const [loadingLink, setLoadingLink] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [internalQrOpen, setInternalQrOpen] = useState<boolean>(false);
  const [internalShareSheetOpen, setInternalShareSheetOpen] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const isQrOpen = controlledQrOpen ?? internalQrOpen;
  const setQrOpen = useCallback(
    (next: boolean) => {
      if (onQrOpenChange) {
        onQrOpenChange(next);
      } else {
        setInternalQrOpen(next);
      }
    },
    [onQrOpenChange]
  );

  const isShareSheetOpen = controlledShareSheetOpen ?? internalShareSheetOpen;
  const setShareSheetOpen = useCallback(
    (next: boolean) => {
      if (onShareSheetOpenChange) {
        onShareSheetOpenChange(next);
      } else {
        setInternalShareSheetOpen(next);
      }
    },
    [onShareSheetOpenChange]
  );

  const loadShareLink = useCallback(async () => {
    setLoadingLink(true);
    try {
      const res = await apiFetch<ShareLinkPayload>("/new-voter-registrations/share-link");
      if (res?.data?.code) {
        setShareCode(res.data.code);
        if (res.data.constituencyName) {
          setConstituencyName(res.data.constituencyName);
        }
        return;
      }
    } catch {
      // Offline / dev-preview fallback keeps unique local code usable
    } finally {
      setLoadingLink(false);
    }
    setShareCode((prev) => prev || fallbackCode);
  }, [fallbackCode]);

  useEffect(() => {
    void loadShareLink();
  }, [loadShareLink]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return `https://voters.campaign.in/voter-registration/${shareCode}`;
    }
    return `${window.location.origin}/voter-registration/${shareCode}`;
  }, [shareCode]);

  useEffect(() => {
    if (!isQrOpen || !shareUrl) return;
    let active = true;
    QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [isQrOpen, shareUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Fallback for restricted clipboard permissions
      if (typeof document !== "undefined") {
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast("success", ui("Link copied!"), ui("Your unique Form 6 registration link is ready to share."));
  };

  const handleShareWhatsApp = () => {
    const invitation = [
      `Namaste! Register as a new voter (Form 6) for ${constituencyName}.`,
      `Fill your details & upload documents directly using this official link:`,
      shareUrl,
    ].join("\n\n");
    window.open(
      `https://wa.me/?text=${encodeURIComponent(invitation)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `form6-registration-qr-${shareCode}.png`;
    link.click();
  };

  return (
    <>
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-premium-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2087FE] flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                  {ui("Share Voter Registration Link")}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ui("Share this unique link with citizens so they can fill Form 6 directly on their mobile phones")}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:min-w-[540px]">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 min-w-0">
              <span className="font-mono text-xs text-slate-700 dark:text-slate-200 truncate select-all">
                {shareUrl}
              </span>
              {loadingLink && (
                <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0 ml-auto" />
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? ui("Copied!") : ui("Copy Link")}</span>
              </button>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{ui("Share via WhatsApp")}</span>
              </button>

              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#2087FE]" />
                <span>{ui("Show QR Code")}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {isQrOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ui("Form 6 Registration QR Code")}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 text-center">
            <div className="flex items-center justify-between">
              <div className="text-left">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {ui("Scan to Fill Form 6")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {constituencyName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={ui("Close QR modal")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-slate-200 inline-flex items-center justify-center mx-auto shadow-inner">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Unique Form 6 Registration QR Code"
                  className="w-56 h-56 object-contain"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
                  {ui("Generating QR code...")}
                </div>
              )}
            </div>

            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">
              {shareUrl}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{ui("Copy Link")}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={!qrDataUrl}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#2087FE] hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{ui("Save QR")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isShareSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={ui("Share Form 6 Registration Link")}
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {ui("Share Form Link")}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ui("Send your unique Form 6 link directly to citizens")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareSheetOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={ui("Close share sheet")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-700 dark:text-slate-200 truncate select-all">
              {shareUrl}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void handleCopyLink();
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? ui("Copied!") : ui("Copy Link")}</span>
              </button>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{ui("WhatsApp")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareSheetOpen(false);
                  setQrOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#2087FE]" />
                <span>{ui("Show QR")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
