"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo } from "react";
import {
  Search,
  RotateCcw,
  Eye,
  FileSpreadsheet,
  FileText,
  FileType2,
  X,
  Download,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { useAuth } from "@/context/auth-context";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { apiFetch } from "@/lib/api-client";
import {
  buildFilteredReportDataset,
  downloadFormattedReport,
  type ReportModuleKey,
  type ExportFormatOption,
  type ReportDataset,
} from "@/lib/report-exporter";

export type ReportViewTab = "DASHBOARD" | "BUILDER" | "AI" | "HISTORY" | "SAVED";

export interface ReportRowConfig {
  id: string;
  moduleKey: ReportModuleKey;
  title: string;
  description: string;
  scopeLabel: string;
  scopeOptions: string[];
}

export interface ReportModuleGroup {
  number: number;
  moduleKey: ReportModuleKey;
  pillLabel: string;
  sectionTitle: string;
  sectionSubtitle: string;
  reports: ReportRowConfig[];
}

const PRABHAAG_OPTIONS = [
  "All Prabhaags",
  "Prabhaag 14 - Deccan",
  "Prabhaag 15 - Kasba Peth",
  "Prabhaag 16 - Shaniwar Peth",
  "Prabhaag 24 - Kothrud",
];

const BOOTH_OPTIONS = [
  "All Booths (#101-#108)",
  "Booth #101",
  "Booth #102",
  "Booth #103",
  "Booth #104",
  "Booth #105",
  "Booth #106",
  "Booth #107",
  "Booth #108",
];

const KARYAKARTA_OPTIONS = [
  "All Karyakartas",
  "Rohit Shinde",
  "Pooja Jadhav",
  "Ganesh Patil",
  "Sandeep Kulkarni",
  "Anjali Pawar",
];

const DATE_RANGE_OPTIONS = [
  "All Time",
  "Today",
  "Last 7 Days",
  "Last 30 Days",
  "Election Cycle",
];

const REPORT_MODULES: ReportModuleGroup[] = [
  {
    number: 1,
    moduleKey: "WAR_ROOM",
    pillLabel: "1. War Room",
    sectionTitle: "1. War Room Dashboard",
    sectionSubtitle: "Executive KPI snapshots, constituency sentiment, and booth readiness grades.",
    reports: [
      {
        id: "war-exec-summary",
        moduleKey: "WAR_ROOM",
        title: "Executive War Room Summary Report",
        description: "Overall booth grade, voter sentiment, turnout telemetry & KPI snapshot",
        scopeLabel: "SUMMARY SCOPE:",
        scopeOptions: ["Full Constituency", "Active Wards Only", "Swing & Critical Booths"],
      },
      {
        id: "war-readiness-matrix",
        moduleKey: "WAR_ROOM",
        title: "Booth-wise Readiness & Grade Matrix",
        description: "Grade A/B/C booth health breakdown, BLO mapping & slip readiness",
        scopeLabel: "BOOTH GRADE:",
        scopeOptions: ["All Grades (A–D)", "Grade A (Strong)", "Grade B (Moderate)", "Grade C/D (Critical)"],
      },
    ],
  },
  {
    number: 2,
    moduleKey: "LIVE_POLLING",
    pillLabel: "2. Live Polling",
    sectionTitle: "2. Polling Day & Live Polling",
    sectionSubtitle: "Turnout tallies, unvoted supporter mobilization lists, and hourly velocity sheets.",
    reports: [
      {
        id: "poll-final-tally",
        moduleKey: "LIVE_POLLING",
        title: "Post-Polling Final Turnout & Vote Tally Report",
        description: "Booth-by-booth voted vs. unvoted count & % (available once polling closes)",
        scopeLabel: "SORT BY:",
        scopeOptions: ["Booth Number", "Highest Turnout %", "Lowest Turnout %"],
      },
      {
        id: "poll-unvoted-supporters",
        moduleKey: "LIVE_POLLING",
        title: "Unvoted Supporters List",
        description: "Voters marked Supporter who have not voted yet for immediate mobilization",
        scopeLabel: "SUPPORTER TIER:",
        scopeOptions: ["All Supporters", "Strong Supporters Only", "Senior Citizens"],
      },
      {
        id: "poll-hourly-velocity",
        moduleKey: "LIVE_POLLING",
        title: "Hourly Booth Turnout Velocity Sheet",
        description: "Interval-wise polling progress and booth congestion comparison",
        scopeLabel: "TIME WINDOW:",
        scopeOptions: ["Full Day (7 AM – 6 PM)", "Morning Slot (7–11 AM)", "Midday (11 AM–3 PM)", "Closing Slot (3–6 PM)"],
      },
    ],
  },
  {
    number: 3,
    moduleKey: "OFFICE_ISSUES",
    pillLabel: "3. Office & Issues",
    sectionTitle: "3. Office Desk & Grievance Redressal",
    sectionSubtitle: "Citizen complaint tickets, departmental SLA escalations, and visitor logs.",
    reports: [
      {
        id: "office-ticket-register",
        moduleKey: "OFFICE_ISSUES",
        title: "Citizen Grievance & Ticket Resolution Register",
        description: "Water supply, roads, electricity, pension & health tickets by SLA status",
        scopeLabel: "TICKET STATUS:",
        scopeOptions: ["All Tickets", "Open & High Priority", "In Progress", "Resolved Only"],
      },
      {
        id: "office-visitor-letters",
        moduleKey: "OFFICE_ISSUES",
        title: "Visitor Desk & Official Recommendation Letters Log",
        description: "Complete register of constituent visits and issued support letters",
        scopeLabel: "CATEGORY:",
        scopeOptions: ["All Categories", "Civic Infrastructure", "Medical & Welfare"],
      },
    ],
  },
  {
    number: 4,
    moduleKey: "TOTAL_VOTERS",
    pillLabel: "4. Total Voters",
    sectionTitle: "4. Total Voters & Master Roll",
    sectionSubtitle: "Electoral roll directories, sentiment classifications, and scheme beneficiaries.",
    reports: [
      {
        id: "voters-master-roll",
        moduleKey: "TOTAL_VOTERS",
        title: "Complete Electoral Roll Master Dossier",
        description: "Verified names, relatives, EPIC numbers, age/gender, and booth mapping",
        scopeLabel: "ROLL STATUS:",
        scopeOptions: ["All Registered Voters", "Verified Roll Only", "Shifted / Deceased Excluded"],
      },
      {
        id: "voters-classification-sheet",
        moduleKey: "TOTAL_VOTERS",
        title: "Voter Classification & Political Interest Matrix",
        description: "Strong Supporter, Leaning, Neutral / Undecided & Opposition segmentation",
        scopeLabel: "LEANING:",
        scopeOptions: ["All Classifications", "Supporters Only", "Swing / Undecided", "Opposition"],
      },
      {
        id: "voters-scheme-beneficiaries",
        moduleKey: "TOTAL_VOTERS",
        title: "Welfare Scheme Beneficiary & Needs-Help List",
        description: "Voters mapped to Ladki Bahin, Ayushman Bharat, PM Awas & assistance requests",
        scopeLabel: "SCHEME:",
        scopeOptions: ["All Welfare Schemes", "Ladki Bahin Yojana", "Ayushman Bharat", "Needs Scheme Help"],
      },
    ],
  },
  {
    number: 5,
    moduleKey: "PHONE_BOOK",
    pillLabel: "5. Phone Book",
    sectionTitle: "5. Phone Book & Community Contacts",
    sectionSubtitle: "Verified mobile reachability directories and community influencer contact sheets.",
    reports: [
      {
        id: "phone-mobile-directory",
        moduleKey: "PHONE_BOOK",
        title: "Verified Voter Mobile Reachability Directory",
        description: "Validated 10-digit primary & alternate contact numbers by booth",
        scopeLabel: "REACHABILITY:",
        scopeOptions: ["All Contacts", "WhatsApp Reachable", "Missing Mobile Only"],
      },
      {
        id: "phone-community-influencers",
        moduleKey: "PHONE_BOOK",
        title: "Community & Stakeholder Influencers Contact List",
        description: "SHG leaders, cooperative heads, Vyapar Mandal & society elders",
        scopeLabel: "GROUP:",
        scopeOptions: ["All Groups", "SHG Members", "Cooperative Societies", "Trade / Vyapar Mandal"],
      },
    ],
  },
  {
    number: 6,
    moduleKey: "KARYAKARTAS",
    pillLabel: "6. Karyakartas",
    sectionTitle: "6. Karyakarta Workforce & Field Cadre",
    sectionSubtitle: "Booth allocations, serial range accountability, and field survey productivity.",
    reports: [
      {
        id: "karyakarta-deployment",
        moduleKey: "KARYAKARTAS",
        title: "Karyakarta Deployment & Booth Assignment Sheet",
        description: "Mapped Prabhaag, booth numbers, serial ranges, and active/standby status",
        scopeLabel: "CADRE STATUS:",
        scopeOptions: ["All Karyakartas", "Active Online", "Inactive / Standby"],
      },
      {
        id: "karyakarta-productivity",
        moduleKey: "KARYAKARTAS",
        title: "Field Survey & Slip Distribution Productivity Report",
        description: "House visits completed, field surveys logged, and slips distributed per worker",
        scopeLabel: "PERFORMANCE:",
        scopeOptions: ["All Workers", "Top Performers (>80%)", "Low Coverage Alert"],
      },
    ],
  },
  {
    number: 7,
    moduleKey: "BLO_INFO",
    pillLabel: "7. BLO Info",
    sectionTitle: "7. Government BLO & Polling Stations",
    sectionSubtitle: "Booth Level Officer contacts, roll revision coordination, and station readiness.",
    reports: [
      {
        id: "blo-directory",
        moduleKey: "BLO_INFO",
        title: "Government BLO Directory & Station Mapping",
        description: "Official BLO names, phone numbers, assigned booth numbers, and ward list",
        scopeLabel: "COVERAGE:",
        scopeOptions: ["All Booths", "BLO Contact Verified", "Pending Coordination"],
      },
      {
        id: "blo-station-infra",
        moduleKey: "BLO_INFO",
        title: "Polling Station Infrastructure & Accessibility Audit",
        description: "Station addresses, room numbers, wheelchair ramp & power backup readiness",
        scopeLabel: "READINESS:",
        scopeOptions: ["All Stations", "Ready Stations", "Requires Attention"],
      },
    ],
  },
  {
    number: 8,
    moduleKey: "AUDIT_TRAILS",
    pillLabel: "8. Audit Trails",
    sectionTitle: "8. Audit Trails & Governance Ledger",
    sectionSubtitle: "Immutable chronological logs across portal modules, exports, and logins.",
    reports: [
      {
        id: "audit-full-ledger",
        moduleKey: "AUDIT_TRAILS",
        title: "Candidate & Karyakarta Operations Audit Ledger",
        description: "Complete timestamped change history with actor, module, and record ID",
        scopeLabel: "OUTCOME:",
        scopeOptions: ["All Outcomes", "Success Events Only", "Failed / Quarantined"],
      },
      {
        id: "audit-security-exports",
        moduleKey: "AUDIT_TRAILS",
        title: "Data Exports & Security Access Compliance Log",
        description: "Audit trail of CSV/Excel/PDF/Word exports, logins & Unique Key activity",
        scopeLabel: "EVENT TYPE:",
        scopeOptions: ["All Events", "Report Exports Only", "Security & Logins"],
      },
    ],
  },
  {
    number: 9,
    moduleKey: "CAMPAIGNS",
    pillLabel: "9. Campaigns",
    sectionTitle: "9. Multi-Channel Campaigns (WhatsApp, SMS & AI Voice)",
    sectionSubtitle: "Broadcast delivery metrics, two-way voter replies, DND blocks, and STOP opt-outs.",
    reports: [
      {
        id: "camp-delivery-credits",
        moduleKey: "CAMPAIGNS",
        title: "Channel Delivery, Engagement & Credit Usage Report",
        description: "Booth-wise Sent, Delivered, Read / DTMF answered, Failed & credit burn",
        scopeLabel: "CHANNEL:",
        scopeOptions: ["All Channels", "WhatsApp Business", "DLT SMS", "AI Voice Call"],
      },
      {
        id: "camp-replies-optout",
        moduleKey: "CAMPAIGNS",
        title: "Two-Way Voter Replies & STOP Opt-Out Register",
        description: "Captured interactive responses, supporter tags, and DND/STOP exclusions",
        scopeLabel: "RESPONSE TYPE:",
        scopeOptions: ["All Replies", "Action Needed", "Opt-Outs / STOP Only"],
      },
    ],
  },
  {
    number: 10,
    moduleKey: "VOTER_SLIPS",
    pillLabel: "10. Voter Slips",
    sectionTitle: "10. Voter Slips & Polling Mobilization",
    sectionSubtitle: "Digital WhatsApp slip dispatches, thermal prints, and pending household slips.",
    reports: [
      {
        id: "slips-delivery-log",
        moduleKey: "VOTER_SLIPS",
        title: "Voter Slip Delivery & Thermal Print Log",
        description: "Consolidated slip distribution count across digital WhatsApp & 58mm/80mm thermal",
        scopeLabel: "CHANNEL:",
        scopeOptions: ["All Delivery Modes", "WhatsApp Digital Slip", "Thermal Printed Slip"],
      },
      {
        id: "slips-pending-households",
        moduleKey: "VOTER_SLIPS",
        title: "Pending / Undelivered Voter Slip Household List",
        description: "Prioritized list of households awaiting voter slip delivery before poll day",
        scopeLabel: "PRIORITY:",
        scopeOptions: ["All Pending", "High-Density Booths", "Supporter Households First"],
      },
    ],
  },
];

export function ReportsAnalyticsView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const { user } = useAuth();
  const allowExcelExport =
    user?.featureEntitlements?.reportsExport?.excelExport !== false;
  const allowPdfExport =
    user?.featureEntitlements?.reportsExport?.pdfExport !== false;

  // Global Header & 5-Column Filter Bar State
  const [searchQuery, setSearchQuery] = useState("");
  const delayedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [prabhaagFilter, setPrabhaagFilter] = useState("All Prabhaags");
  const [boothFilter, setBoothFilter] = useState("All Booths (#101-#108)");
  const [karyakartaFilter, setKaryakartaFilter] = useState("All Karyakartas");
  const [dateRangeFilter, setDateRangeFilter] = useState("All Time");
  const [defaultFormat, setDefaultFormat] = useState<ExportFormatOption>("EXCEL");

  // Module Category Tab State
  const [selectedModule, setSelectedModule] = useState<"ALL" | ReportModuleKey>("ALL");

  // Per-row Scope State
  const [rowScopes, setRowScopes] = useState<Record<string, string>>({});

  // Preview Modal State
  const [previewDataset, setPreviewDataset] = useState<ReportDataset | null>(null);
  const [previewRow, setPreviewRow] = useState<ReportRowConfig | null>(null);

  const normalizedFilters = useMemo(
    () => ({
      prabhaag: prabhaagFilter === "All Prabhaags" ? "ALL" : prabhaagFilter,
      booth: boothFilter.startsWith("All Booths") ? "ALL" : boothFilter,
      karyakarta: karyakartaFilter === "All Karyakartas" ? "ALL" : karyakartaFilter,
      dateRange: dateRangeFilter,
    }),
    [prabhaagFilter, boothFilter, karyakartaFilter, dateRangeFilter]
  );

  const visibleModuleGroups = useMemo(() => {
    const q = delayedSearchQuery.trim().toLowerCase();
    return REPORT_MODULES.filter((grp) => selectedModule === "ALL" || grp.moduleKey === selectedModule)
      .map((grp) => ({
        ...grp,
        reports: grp.reports.filter(
          (rep) =>
            !q ||
            rep.title.toLowerCase().includes(q) ||
            rep.description.toLowerCase().includes(q) ||
            grp.sectionTitle.toLowerCase().includes(q)
        ),
      }))
      .filter((grp) => grp.reports.length > 0);
  }, [selectedModule, delayedSearchQuery]);

  const getRowScope = (rep: ReportRowConfig) =>
    rowScopes[rep.id] ?? rep.scopeOptions[0] ?? "Standard";

  const handleResetFilters = () => {
    setSearchQuery("");
    setPrabhaagFilter("All Prabhaags");
    setBoothFilter("All Booths (#101-#108)");
    setKaryakartaFilter("All Karyakartas");
    setDateRangeFilter("All Time");
    setDefaultFormat("EXCEL");
    setSelectedModule("ALL");
    showToast("info", ui("Filters Reset"), ui("All global report filters restored to defaults."));
  };

  const handlePreview = (rep: ReportRowConfig) => {
    const dataset = buildFilteredReportDataset(
      rep.moduleKey,
      rep.title,
      normalizedFilters,
      getRowScope(rep)
    );
    setPreviewRow(rep);
    setPreviewDataset(dataset);
  };

  const handleDownload = (rep: ReportRowConfig, format: ExportFormatOption) => {
    const scopeVal = getRowScope(rep);
    const dataset = buildFilteredReportDataset(
      rep.moduleKey,
      rep.title,
      normalizedFilters,
      scopeVal
    );
    const fileName = downloadFormattedReport(dataset, format);

    // Non-blocking backend export audit call
    apiFetch("/reports/export", {
      method: "POST",
      body: JSON.stringify({
        reportId: rep.id,
        reportTitle: rep.title,
        moduleKey: rep.moduleKey,
        format,
        prabhaag: normalizedFilters.prabhaag,
        booth: normalizedFilters.booth,
        karyakarta: normalizedFilters.karyakarta,
        dateRange: normalizedFilters.dateRange,
        rowScope: scopeVal,
      }),
    }).catch(() => {
      // Client export and Audit Trail remain functional offline
    });

    appendCandidateAuditEvent({
      module: "Analytical Reports",
      action: `EXPORT_REPORT_${format}`,
      operationDescription: `Exported "${rep.title}" as ${format} (${fileName})`,
      relatedRecord: `${rep.id} • Scope: ${scopeVal}`,
      auditType: "DATA_EXPORT_REPORT",
      details: `Applied filters — ${dataset.filterSummary} (${dataset.rows.length} row(s))`,
      feedTag: "SYSTEM",
    });

    showToast(
      "success",
      String(format) + " " + ui("Downloaded"),
      ui("Saved") + " " + String(fileName) + " " + ui("with active filters (") + String(dataset.rows.length) + " " + ui("rows).")
    );
  };

  return (
    <div className="space-y-5 pb-14 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* 1. HEADER BAR */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {ui("Reports & Exports")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
            {ui("Select global filters below and download any portal report in PDF, Excel, or Word (.docx) in one click.")}
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={ui("Search report name...")}
            className="w-full pl-10 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. GLOBAL 5-COLUMN FILTER BAR */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end text-xs">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              {ui("Prabhaag / Ward")}
            </label>
            <select
              value={prabhaagFilter}
              onChange={(e) => setPrabhaagFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/60 dark:bg-[#0B101A] font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              {PRABHAAG_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {ui(opt)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              {ui("Polling Booth")}
            </label>
            <select
              value={boothFilter}
              onChange={(e) => setBoothFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/60 dark:bg-[#0B101A] font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              {BOOTH_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {ui(opt)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              {ui("Karyakarta / User")}
            </label>
            <select
              value={karyakartaFilter}
              onChange={(e) => setKaryakartaFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/60 dark:bg-[#0B101A] font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              {KARYAKARTA_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {ui(opt)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              {ui("Date / Time Range")}
            </label>
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50/60 dark:bg-[#0B101A] font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              {DATE_RANGE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {ui(opt)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4 flex flex-wrap items-end justify-between gap-2">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                {ui("Default Export Format")}
              </label>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] w-full">
                {(
                  [
                    { id: "EXCEL", label: "Excel (.xlsx)" },
                    { id: "PDF", label: "PDF (.pdf)" },
                    { id: "DOCX", label: "Word (.docx)" },
                    { id: "CSV", label: "CSV" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setDefaultFormat(fmt.id)}
                    className={`flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                      defaultFormat === fmt.id
                        ? "bg-[#2563EB] text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="px-3 py-2 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{ui("Reset Filters")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. MODULE CATEGORY PILL TABS (10 MODULES) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedModule("ALL")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
            selectedModule === "ALL"
              ? "bg-[#2563EB] text-white shadow-xs"
              : "bg-white dark:bg-[#151E2D] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#29364A] hover:bg-slate-50"
          }`}
        >
          {ui("All Modules (")}{REPORT_MODULES.length})
        </button>

        {REPORT_MODULES.map((grp) => (
          <button
            key={grp.moduleKey}
            type="button"
            onClick={() => setSelectedModule(grp.moduleKey)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              selectedModule === grp.moduleKey
                ? "bg-[#2563EB] text-white shadow-xs"
                : "bg-white dark:bg-[#151E2D] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#29364A] hover:bg-slate-50"
            }`}
          >
            {ui(grp.pillLabel)}
          </button>
        ))}
      </div>

      {/* 4. MODULE-GROUPED REPORT LIST */}
      <div className="space-y-4">
        {visibleModuleGroups.map((group) => (
          <div
            key={group.moduleKey}
            className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#29364A] flex items-center justify-between gap-2 bg-slate-50/40 dark:bg-[#111A28]/50">
              <div>
                <h2 className="font-black text-sm text-slate-900 dark:text-white">
                  {group.sectionTitle}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  {group.sectionSubtitle}
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-400 shrink-0">
                {group.reports.length} {group.reports.length === 1 ? ui("Report") : ui("Reports")}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#29364A]">
              {group.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-[#1B2638]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs md:text-sm text-slate-900 dark:text-white">
                      {rep.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                      {rep.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {rep.scopeLabel}
                    </span>
                    <select
                      value={getRowScope(rep)}
                      onChange={(e) =>
                        setRowScopes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
                    >
                      {rep.scopeOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handlePreview(rep)}
                      title={ui("Preview filtered report")}
                      className="p-2 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 hover:text-blue-600 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    {allowExcelExport && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDownload(rep, defaultFormat === "CSV" ? "CSV" : "EXCEL")
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                          defaultFormat === "EXCEL" || defaultFormat === "CSV"
                            ? "bg-[#2563EB] hover:bg-blue-700 text-white shadow-xs"
                            : "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>{defaultFormat === "CSV" ? ui("CSV") : ui("Excel")}</span>
                      </button>
                    )}

                    {allowPdfExport && (
                      <button
                        type="button"
                        onClick={() => handleDownload(rep, "PDF")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                          defaultFormat === "PDF"
                            ? "bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                            : "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{ui("PDF")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownload(rep, "DOCX")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        defaultFormat === "DOCX"
                          ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                          : "bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                      }`}
                    >
                      <FileType2 className="w-3.5 h-3.5" />
                      <span>{ui("Doc")}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        {visibleModuleGroups.length === 0 && (
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-10 text-center text-xs text-slate-500">
            {ui("No reports matched “")}{searchQuery}{ui("”. Try clearing your search or resetting filters.")}
          </div>
        )}
      </div>

      {/* REPORT PREVIEW MODAL */}
      {previewDataset && previewRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scaleUp">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-[#29364A] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  {previewDataset.reportTitle}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  {previewDataset.filterSummary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewDataset(null);
                  setPreviewRow(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0B101A] text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-[#29364A]">
                    {previewDataset.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#29364A]">
                  {previewDataset.rows.map((r, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-[#1B2638]/40">
                      {r.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-200">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {previewDataset.rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={previewDataset.headers.length}
                        className="py-8 text-center text-slate-400"
                      >
                        {ui("No records match the currently selected Prabhaag / Booth / Karyakarta filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-[#29364A] bg-slate-50/70 dark:bg-[#0B101A] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                {ui("Showing")} {previewDataset.rows.length} {ui("filtered record(s) • Audit logged on export")}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload(previewRow, defaultFormat)}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{ui("Download")} {defaultFormat}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default ReportsAnalyticsView;
