"use client";

import { useUiText } from "@/context/app-language";
import { Lock } from "lucide-react";
import { ComplianceGuardrailView } from "@/components/candidate/modules/compliance-guardrail-view";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";

export default function KaryakartaCompliancePage() {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const allowed = (user?.extraPermissions || []).includes("EXPENSE_MANAGEMENT");

  if (!allowed) {
    return (
      <div className="max-w-lg mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {ui("ECI Expense Tracker Not Enabled")}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {ui("Your Candidate administrator has not enabled EXPENSE_MANAGEMENT permission for your Karyakarta profile.")}
        </p>
      </div>
    );
  }

  return <ComplianceGuardrailView portalMode="KARYAKARTA" />;
}
