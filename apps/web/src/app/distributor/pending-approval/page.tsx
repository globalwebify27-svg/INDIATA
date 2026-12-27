"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, LogOut, CheckCircle2, User, Mail, Phone, ShieldCheck } from "lucide-react";
import { useDistributorAuth } from "../../../distributor/context/distributor-auth-context";
import { Button } from "@rajtantra/ui/buttons";

interface GateInfo {
  status?: string;
  applicationId?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  maskedAadhaar?: string;
  message?: string;
}

export default function PendingApprovalPage() {
  const ui = useUiText("distributor");
  const { distributor, logout } = useDistributorAuth();
  const [gateInfo, setGateInfo] = useState<GateInfo | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = sessionStorage.getItem("distributor_gate_info");
        if (raw) setGateInfo(JSON.parse(raw));
      } catch {
        // ignore storage parse error
      }
    }
  }, []);

  const displayName = gateInfo?.displayName || distributor?.name || distributor?.contactName || "Distributor Applicant";
  const applicationId = gateInfo?.applicationId || (distributor as any)?.applicationId || distributor?.id || "PENDING";
  const email = gateInfo?.email || distributor?.email || "—";
  const phone = gateInfo?.phone || distributor?.phone || "—";
  const statusLabel = gateInfo?.status || distributor?.status || "PENDING_VERIFICATION";

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4 shadow-sm">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 mb-2">
            <span>{statusLabel}</span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {ui("Application Under Verification")}
          </h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {ui("Your application and eKYC documents are under review by the Super Admin. You will gain dashboard access and appear in the active directory once approved.")}
          </p>
        </div>

        <div className="mt-8 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-md space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#2087FE]" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">{displayName}</span>
            </div>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {applicationId}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80">
              <span className="text-[11px] text-slate-400 block mb-1 flex items-center gap-1">
                <Mail className="w-3 h-3" /> {ui("Email Address")}
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">{email}</span>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80">
              <span className="text-[11px] text-slate-400 block mb-1 flex items-center gap-1">
                <Phone className="w-3 h-3" /> {ui("Mobile Phone")}
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{phone}</span>
            </div>
            {gateInfo?.maskedAadhaar && (
              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {ui("Masked Aadhaar")}
                </span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {gateInfo.maskedAadhaar}
                </span>
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30 text-xs space-y-2">
            <span className="font-bold text-amber-900 dark:text-amber-200 block">{ui("Verification Progress:")}</span>
            <div className="space-y-1.5 text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{ui("Personal details, GPS location, and eKYC documents uploaded.")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{ui("Super Admin eKYC document review in progress.")}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (typeof window !== "undefined") sessionStorage.removeItem("distributor_gate_info");
                logout();
              }}
              className="flex-1"
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
            >
              {ui("Sign Out")}
            </Button>
            <Link
              href="/distributor/login"
              className="flex-1 py-2 px-4 rounded-xl bg-[#2087FE] text-white text-xs font-bold text-center hover:bg-blue-700"
            >
              {ui("Back to Distributor Login")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
