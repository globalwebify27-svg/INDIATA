"use client";

import { useUiText } from "@/context/app-language";
import React from "react";
import {
  Users,
  FileText,
  ClipboardList,
  Star,
  PhoneCall,
  PhoneOff,
  AlertCircle,
  CheckCircle2,
  Share2,
  Printer,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { KaryakartaKpiStats } from "../../types/karyakarta.types";
import { useKaryakartaLanguage } from "../../context/karyakarta-language-context";

interface KaryakartaKpiGridProps {
  stats: KaryakartaKpiStats;
  onFilterClick?: (filterType: string) => void;
  activeFilter?: string;
}

export const KaryakartaKpiGrid = React.memo(function KaryakartaKpiGrid({
  stats,
  onFilterClick,
  activeFilter,
}: KaryakartaKpiGridProps) {
  const ui = useUiText("karyakarta");
  const { t } = useKaryakartaLanguage();
  const totalVoters = stats.totalAssignedVoters || 0;
  const mobilePct =
    totalVoters > 0 ? Math.round((stats.mobileAvailable / totalVoters) * 100) : 0;
  const completedPct = stats.surveyPercentage;
  const remainingPct = totalVoters > 0 ? Math.max(0, 100 - completedPct) : 100;

  const operationalCards = [
    // Row 1 (Coverage & Reach)
    {
      id: "all",
      label: t("dash.assigned_voters", "Assigned Voters"),
      value: stats.totalAssignedVoters,
      subtitle: `${stats.assignedBoothsCount} Polling Booths`,
      icon: Users,
      bgColor: "bg-blue-50/70 dark:bg-blue-950/40",
      borderColor: "border-blue-200 dark:border-blue-900/50",
      iconBg: "bg-blue-600 text-white",
      barColor: "bg-blue-600",
      progress: null as number | null,
    },
    {
      id: "surveys",
      label: t("dash.surveys_completed", "Surveys Completed"),
      value: stats.surveysCompleted,
      subtitle: `${completedPct}% Data Captured`,
      icon: FileText,
      bgColor: "bg-sky-50/70 dark:bg-sky-950/40",
      borderColor: "border-sky-200 dark:border-sky-900/50",
      iconBg: "bg-[#2087FE] text-white",
      barColor: "bg-[#2087FE]",
      progress: completedPct,
    },
    {
      id: "surveys_remaining",
      label: t("dash.surveys_remaining", "Surveys Remaining"),
      value: stats.surveysRemaining,
      subtitle: `${remainingPct}% Pending Doorstep`,
      icon: ClipboardList,
      bgColor: "bg-orange-50/80 dark:bg-orange-950/40",
      borderColor: "border-orange-200 dark:border-orange-900/50",
      iconBg: "bg-orange-600 text-white",
      barColor: "bg-orange-500",
      progress: remainingPct,
    },
    {
      id: "kutumb_pramukh",
      label: t("dash.kutumb_pramukh", "Kutumb Pramukh"),
      value: stats.kutumbPramukhCount,
      subtitle: `${stats.kutumbPramukhCount} Family Heads`,
      icon: Star,
      bgColor: "bg-amber-50/70 dark:bg-amber-950/40",
      borderColor: "border-amber-200 dark:border-amber-900/50",
      iconBg: "bg-amber-500 text-white",
      barColor: "bg-amber-500",
      progress: null as number | null,
    },
    {
      id: "mobile_has",
      label: t("dash.mobile_available", "Mobile Available"),
      value: stats.mobileAvailable,
      subtitle: `${mobilePct}% Reachable`,
      icon: PhoneCall,
      bgColor: "bg-teal-50/70 dark:bg-teal-950/40",
      borderColor: "border-teal-200 dark:border-teal-900/50",
      iconBg: "bg-teal-600 text-white",
      barColor: "bg-teal-500",
      progress: mobilePct,
    },
    // Row 2 (Field Operations)
    {
      id: "mobile_none",
      label: "Mobile Missing",
      value: stats.mobileMissing,
      subtitle: "Need field collection",
      icon: PhoneOff,
      bgColor: "bg-rose-50/70 dark:bg-rose-950/40",
      borderColor: "border-rose-200 dark:border-rose-900/50",
      iconBg: "bg-rose-600 text-white",
      barColor: "bg-rose-500",
      progress: null as number | null,
    },
    {
      id: "issues_open",
      label: t("dash.open_issues", "Open Issues"),
      value: stats.openIssues,
      subtitle: "Action required in booths",
      icon: AlertCircle,
      bgColor: "bg-orange-50/60 dark:bg-orange-950/30",
      borderColor: "border-orange-200 dark:border-orange-900/50",
      iconBg: "bg-orange-600 text-white",
      barColor: "bg-orange-500",
      progress: null as number | null,
    },
    {
      id: "issues_resolved",
      label: t("dash.resolved_issues", "Resolved Issues"),
      value: stats.resolvedIssues,
      subtitle: "Closed by War Room desk",
      icon: CheckCircle2,
      bgColor: "bg-emerald-50/70 dark:bg-emerald-950/40",
      borderColor: "border-emerald-200 dark:border-emerald-900/50",
      iconBg: "bg-emerald-600 text-white",
      barColor: "bg-emerald-500",
      progress: null as number | null,
    },
    {
      id: "slips_digital",
      label: "Digital Slips (WhatsApp)",
      value: stats.digitalSlipsSent,
      subtitle: "Delivered to phones",
      icon: Share2,
      bgColor: "bg-indigo-50/70 dark:bg-indigo-950/40",
      borderColor: "border-indigo-200 dark:border-indigo-900/50",
      iconBg: "bg-indigo-600 text-white",
      barColor: "bg-indigo-500",
      progress: null as number | null,
    },
    {
      id: "slips_printed",
      label: t("dash.slips_printed", "Slips Printed"),
      value: stats.slipsPrinted,
      subtitle: "Handed over physically",
      icon: Printer,
      bgColor: "bg-blue-50/80 dark:bg-blue-950/50",
      borderColor: "border-blue-200 dark:border-blue-800",
      iconBg: "bg-blue-700 text-white",
      barColor: "bg-blue-600",
      progress: null as number | null,
    },
  ];

  const sentimentCards = [
    {
      id: "strong_supporter",
      label: t("status.strong_supporter", "Strong Supporter"),
      value: stats.strongSupportersCount,
      subtitle: "Confirmed cadre",
      topBorder: "border-t-emerald-600",
      textColor: "text-emerald-700 dark:text-emerald-400",
      barColor: "bg-emerald-600",
      softTint: "from-white to-emerald-50/60 dark:from-slate-900 dark:to-emerald-950/20",
      showBadge: true,
    },
    {
      id: "leaning_supporter",
      label: t("status.leaning_supporter", "Leaning Supporter"),
      value: stats.leaningSupportersCount,
      subtitle: "Positive response",
      topBorder: "border-t-teal-500",
      textColor: "text-teal-700 dark:text-teal-400",
      barColor: "bg-teal-500",
      softTint: "from-white to-teal-50/60 dark:from-slate-900 dark:to-teal-950/20",
      showBadge: false,
    },
    {
      id: "neutral",
      label: t("status.neutral", "Neutral / Undecided"),
      value: stats.neutralCount,
      subtitle: "Persuasion target",
      topBorder: "border-t-amber-400",
      textColor: "text-amber-700 dark:text-amber-400",
      barColor: "bg-amber-400",
      softTint: "from-white to-amber-50/60 dark:from-slate-900 dark:to-amber-950/20",
      showBadge: false,
    },
    {
      id: "leaning_opposition",
      label: t("status.leaning_opposition", "Leaning Opposition"),
      value: stats.leaningOppositionCount,
      subtitle: "Soft opposition",
      topBorder: "border-t-orange-500",
      textColor: "text-orange-700 dark:text-orange-400",
      barColor: "bg-orange-500",
      softTint: "from-white to-orange-50/60 dark:from-slate-900 dark:to-orange-950/20",
      showBadge: false,
    },
    {
      id: "strong_opposition",
      label: t("status.strong_opposition", "Strong Opposition"),
      value: stats.strongOppositionCount,
      subtitle: "Hard opposition",
      topBorder: "border-t-rose-600",
      textColor: "text-rose-700 dark:text-rose-400",
      barColor: "bg-rose-600",
      softTint: "from-white to-rose-50/60 dark:from-slate-900 dark:to-rose-950/20",
      showBadge: false,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[#2087FE]/10 text-[#2087FE]">
            <TrendingUp className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            {ui("FIELD PERFORMANCE TELEMETRY (15 METRICS)")}
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          {ui("Updated Real-Time • Scoped to Assigned Booths")}
        </span>
      </div>

      {/* Top 2 Rows: 10 Standard Operational Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {operationalCards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeFilter === card.id;

          return (
            <button
              type="button"
              key={card.id}
              onClick={() => onFilterClick?.(card.id)}
              className={`relative p-3.5 rounded-xl border transition-all duration-200 text-left flex flex-col justify-between ${
                card.bgColor
              } ${card.borderColor} ${
                onFilterClick ? "cursor-pointer hover:shadow-md hover:-translate-y-0.5" : ""
              } ${
                isSelected
                  ? "ring-2 ring-blue-500 shadow-md scale-[1.01]"
                  : "shadow-sm"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 line-clamp-1">
                    {card.label}
                  </span>
                  <div className={`p-1.5 rounded-lg ${card.iconBg} shadow-sm shrink-0`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    {card.value.toLocaleString()}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    {card.subtitle}
                  </span>
                  {onFilterClick && (
                    <ChevronRight className="w-3 h-3 text-slate-400 opacity-60 shrink-0" />
                  )}
                </div>
              </div>

              {card.progress !== null && (
                <div className="mt-2.5 w-full bg-slate-200/80 dark:bg-slate-700/60 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${card.barColor}`}
                    style={{ width: `${Math.min(100, Math.max(0, card.progress))}%` }}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Row: Distinct Grouped Panel — Voter Sentiment (5-Point Spectrum) */}
      <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            {ui("VOTER SENTIMENT (5-POINT SPECTRUM)")}
          </span>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {ui("Click a stance card to filter voter list")}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {sentimentCards.map((s) => {
            const pct = totalVoters > 0 ? Math.round((s.value / totalVoters) * 100) : 0;
            const isSelected = activeFilter === s.id;
            return (
              <button
                type="button"
                key={s.id}
                onClick={() => onFilterClick?.(s.id)}
                className={`relative rounded-xl border border-slate-200/90 dark:border-slate-800 border-t-4 ${s.topBorder} bg-gradient-to-b ${s.softTint} p-3.5 text-left transition-all duration-200 cursor-pointer hover:shadow-md hover:-translate-y-0.5 ${
                  isSelected ? "ring-2 ring-blue-500 shadow-md" : "shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className={`text-xs font-bold ${s.textColor} truncate`}>
                    {s.label}
                  </span>
                  {s.showBadge && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black shrink-0">
                      5★
                    </span>
                  )}
                </div>

                <div className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {s.value.toLocaleString()}
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">{ui(s.subtitle)}</span>
                  <span className="font-mono text-[10px] font-semibold">{pct}%</span>
                </div>

                <div className="mt-2.5 w-full bg-slate-200/80 dark:bg-slate-700/60 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${s.barColor}`}
                    style={{ width: `${Math.min(100, Math.max(8, pct))}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
