"use client";

import { useUiText } from "@/context/app-language";
export default function DistributorEntryPage() {
  const ui = useUiText("distributor");

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#2087FE] border-t-transparent animate-spin" />
        <span className="text-xs font-semibold text-slate-500">
          {ui("Entering Distributor Franchise Portal...")}
        </span>
      </div>
    </div>
  );
}
