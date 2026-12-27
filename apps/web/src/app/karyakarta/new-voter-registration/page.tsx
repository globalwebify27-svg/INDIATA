"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import { UserPlus, ShieldCheck } from "lucide-react";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";
import { ShareFormLinkBanner } from "@/karyakarta/components/new-voter/share-form-link-banner";
import { KaryakartaForm6Wizard } from "@/karyakarta/components/new-voter/karyakarta-form6-wizard";

export default function KaryakartaNewVoterRegistrationPage() {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const [qrOpen, setQrOpen] = useState(false);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2087FE] to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
              {ui("New Voter Registration (Form 6)")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ui("Field Worker Registration Desk •")}{" "}
              {user?.constituencyName || ui("215 - Kasba Peth Assembly")}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold self-start sm:self-center">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{ui("Direct Field Submission Only")}</span>
        </div>
      </div>

      {/* Top Action Bar — Share Form Link */}
      <ShareFormLinkBanner
        qrOpen={qrOpen}
        onQrOpenChange={setQrOpen}
        shareSheetOpen={shareSheetOpen}
        onShareSheetOpenChange={setShareSheetOpen}
      />

      {/* 3-Step Form 6 Registration Wizard */}
      <KaryakartaForm6Wizard onShareFormLink={() => setShareSheetOpen(true)} />
    </div>
  );
}
