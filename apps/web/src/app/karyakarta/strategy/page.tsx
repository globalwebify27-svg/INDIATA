"use client";

import { useUiText } from "@/context/app-language";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Lock } from "lucide-react";
import { useKaryakartaAuth } from "@/karyakarta/context/karyakarta-auth-context";

const PreviousElectionStrategyView = dynamic(
  () =>
    import("@/components/candidate/modules/previous-election-strategy-view").then(
      (m) => m.PreviousElectionStrategyView,
    ),
);

export default function KaryakartaStrategyPage() {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const allowed =
    (user?.featureEntitlements?.previousElectionStrategy ?? true) &&
    (user?.extraPermissions || []).includes("PREVIOUS_ELECTION");

  if (!allowed) {
    return (
      <div className="max-w-lg mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {ui("Previous Election & Strategy Access Restricted")}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {ui("Your Candidate administrator has not enabled Previous Election & Strategy access for your Karyakarta account.")}
        </p>
        <Link
          href="/karyakarta/dashboard"
          className="inline-block px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
        >
          {ui("Back to Dashboard")}
        </Link>
      </div>
    );
  }

  return <PreviousElectionStrategyView />;
}
