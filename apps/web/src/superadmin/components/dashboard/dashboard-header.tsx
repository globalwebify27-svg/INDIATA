import React from "react";
import { Download, Plus, CheckCircle2, ShieldAlert } from "lucide-react";
import { useToast } from "../../context/toast-context";

export interface DashboardHeaderProps {
  onOpenAddCandidate: () => void;
  onNavigateToCandidates?: () => void;
  onExportSummary?: () => void;
}

export function DashboardHeader({
  onOpenAddCandidate,
  onNavigateToCandidates,
  onExportSummary,
}: DashboardHeaderProps) {
  const { toast } = useToast();

  const handleExportSummary = () => {
    if (onExportSummary) {
      onExportSummary();
      return;
    }
    toast("Generating Platform Operations Executive Summary CSV...", "info");
  };

  return (
    <div className="space-y-3.5">
      {/* Platform Overview Header & Actions Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-[#0e3554]">
        <div>
          <h1 className="text-[20px] sm:text-[22px] font-bold text-[#010627] dark:text-[#F5F6F6] tracking-tight">
            Platform Overview
          </h1>
          <p className="text-[12px] text-[#717785] dark:text-[#94A3B8] mt-0.5 font-normal">
            Unified Super Admin command console • Candidates, Distributors, Campaigns, AI &amp; Audit
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Export Summary Button */}
          <button
            type="button"
            onClick={handleExportSummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] hover:border-[#2087FE]/50 hover:bg-[#E0EDFE]/60 dark:hover:bg-[#072439] text-[#010627] dark:text-[#F5F6F6] text-[11.5px] font-semibold shadow-2xs hover:shadow-xs transition-all active:scale-95 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#717785] dark:text-[#94A3B8]" />
            <span>Export Summary</span>
          </button>

          {/* Onboard Candidate Button */}
          <button
            type="button"
            onClick={onOpenAddCandidate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2087FE] hover:bg-[#1A77E8] active:bg-[#1267D8] text-white text-[11.5px] font-semibold shadow-sm hover:shadow-md transition-all active:scale-95 cursor-pointer focus:ring-2 focus:ring-[#2087FE]/30"
          >
            <Plus className="w-3.5 h-3.5 text-white" />
            <span>+ Onboard Candidate</span>
          </button>
        </div>
      </section>

      {/* Tactical Alert Notice Banner (Maharashtra Cadence) */}
      <div className="bg-[#F8FAFC] dark:bg-[#062237] border border-[#E2E8F0] dark:border-[#0D79FD]/30 border-l-4 border-l-[#2087FE] dark:border-l-[#0D79FD] rounded-xl p-3.5 sm:p-4 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2087FE] dark:text-[#38BDF8] mt-0.5 flex-shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <h4 className="text-[13px] font-bold text-[#010627] dark:text-[#F5F6F6]">
              General Election Cadence Active: Platform-Wide Readiness
            </h4>
            <p className="text-[11.5px] text-[#717785] dark:text-[#94A3B8] mt-0.5 leading-relaxed">
              High-availability dispatch active across all candidate deployments, notification queues, and telemetry nodes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-center">
          {onNavigateToCandidates && (
            <button
              type="button"
              onClick={onNavigateToCandidates}
              className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-[#072439] text-[#010627] dark:text-[#F5F6F6] border border-[#ACB9D1] dark:border-[#0e3554] hover:bg-[#2087FE] hover:text-white hover:border-[#2087FE] dark:hover:bg-[#0D79FD] transition-all shadow-2xs active:scale-95 cursor-pointer"
            >
              View Candidates
            </button>
          )}
          <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/60 flex items-center gap-1 shadow-2xs">
            <ShieldAlert className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            <span>Active Cadence</span>
          </span>
        </div>
      </div>
    </div>
  );
}
