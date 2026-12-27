"use client";

import { useUiText } from "@/context/app-language";
import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Plus,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Building,
  HelpCircle,
  Flame,
  Lock,
} from "lucide-react";
import Link from "next/link";
import { useKaryakartaAuth } from "../../../karyakarta/context/karyakarta-auth-context";
import { useKaryakartaLanguage } from "../../../karyakarta/context/karyakarta-language-context";
import { IssueTicketTable } from "../../../karyakarta/components/issues/issue-ticket-table";
import { CreateIssueModal } from "../../../karyakarta/components/issues/create-issue-modal";
import { MOCK_ISSUES } from "../../../karyakarta/data/mock-karyakarta-data";
import { IssueTicket, TicketStatus } from "../../../karyakarta/types/karyakarta.types";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

function VoterIssuesContent() {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();
  const { t } = useKaryakartaLanguage();
  const searchParams = useSearchParams();
  const officeIssuesEntitled = user?.featureEntitlements?.officeIssues ?? true;

  const [tickets, setTickets] = useState<IssueTicket[]>(IS_DEV_PREVIEW ? MOCK_ISSUES : []);

  const [loadStatus, setLoadStatus] = useState(IS_DEV_PREVIEW ? "" : "Loading records?");
  useEffect(() => {
    if (IS_DEV_PREVIEW || !officeIssuesEntitled) {
      return;
    }
    const ctrl = new AbortController();
    apiFetch<any>("/tickets?limit=100", { signal: ctrl.signal })
      .then((res) => {
        const list = res.data?.tickets || res.data;
        if (Array.isArray(list) && !ctrl.signal.aborted) {
          setTickets(list.map((ticket) => ({ ...ticket, followUps: Array.isArray(ticket.followUps) ? ticket.followUps : [] })));
        }
        if (!ctrl.signal.aborted) setLoadStatus("");
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoadStatus("Unable to load records.");
      });
    return () => ctrl.abort();
  }, [officeIssuesEntitled]);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [initialVoterId, setInitialVoterId] = useState<string | undefined>(undefined);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    const catParam = searchParams.get("category");
    const newParam = searchParams.get("new");
    const voterParam = searchParams.get("voter");
    if (catParam) setSelectedCategory(catParam);
    if (newParam === "1" || voterParam) {
      if (voterParam) setInitialVoterId(voterParam);
      setIsCreateOpen(true);
    }
  }, [searchParams]);

  // Scoped tickets: show tickets belonging to user's assigned booths
  const scopedTickets = tickets.filter(
    (t) => user?.assignedBooths?.length ? user.assignedBooths.some((booth) => String(booth).replace(/^#/, "") === String(t.voterBooth).replace(/^#/, "")) : IS_DEV_PREVIEW
  );

  const totalCount = scopedTickets.length;
  const openCount = scopedTickets.filter(
    (t) => t.status === "NEW" || t.status === "ASSIGNED" || t.status === "IN_PROGRESS"
  ).length;
  const resolvedCount = scopedTickets.filter(
    (t) => t.status === "RESOLVED" || t.status === "CLOSED"
  ).length;
  const urgentCount = scopedTickets.filter((t) => t.priority === "URGENT").length;

  const handleCreateIssue = (ticketData: Partial<IssueTicket>) => {
    const newTicket: IssueTicket = {
      id: ticketData.id || `iss-${Date.now().toString().slice(-4)}`,
      ticketNumber: ticketData.ticketNumber || `TKT-2026-${Math.floor(100 + Math.random() * 900)}`,
      voterId: ticketData.voterId ?? null,
      voterName: ticketData.voterName || "Citizen",
      voterPhone: ticketData.voterPhone || "+91 98000 00000",
      voterBooth: ticketData.voterBooth || user?.assignedBooths?.[0] || "#101",
      karyakartaId: ticketData.karyakartaId || user?.id || "KAR-01",
      karyakartaName: ticketData.karyakartaName || user?.name || "Karyakarta",
      category: ticketData.category || "Other",
      title: ticketData.title || `${ticketData.category || "Field"} Grievance`,
      description: ticketData.description || "",
      priority: ticketData.priority || "MEDIUM",
      status: ticketData.status || "NEW",
      assignedTo: ticketData.assignedTo || "Ward Quick Response Team",
      organizationId: ticketData.organizationId || user?.organizationId || "org-kasba-peth-2026",
      attachments: ticketData.attachments || [],
      location: ticketData.location || "",
      createdAt: ticketData.createdAt || "Just now",
      updatedAt: ticketData.updatedAt || "Just now",
      resolutionNotes: null,
      followUps: ticketData.followUps || [],
    };

    setTickets((prev) => [newTicket, ...prev]);
    setSuccessToast(
      `Ticket ${newTicket.ticketNumber} registered successfully and linked to ${newTicket.voterName}${newTicket.voterId ? ` (ID: ${newTicket.voterId})` : ""}!`
    );
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleUpdateStatus = async (ticketId: string, newStatus: TicketStatus, note?: string) => {
    if (!IS_DEV_PREVIEW) {
      try {
        const { data } = await apiFetch<IssueTicket>(`/tickets/${encodeURIComponent(ticketId)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: newStatus, resolutionNotes: note }),
        });
        setTickets((previous) => previous.map((ticket) =>
          ticket.id === ticketId ? { ...ticket, ...data, followUps: ticket.followUps } : ticket,
        ));
      } catch (error) {
        setLoadStatus(error instanceof Error ? error.message : "Unable to update the ticket.");
        return;
      }
    } else {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id === ticketId) {
          const followUps = [...t.followUps];
          if (note) {
            followUps.push({
              id: `fl-${Date.now()}`,
              author: `${user?.name || "Karyakarta"} (Field Note)`,
              note,
              timestamp: "Just now",
            });
          }
          return {
            ...t,
            status: newStatus,
            updatedAt: "Just now",
            resolutionNotes:
              newStatus === "RESOLVED"
                ? note || "Issue marked resolved by field Karyakarta"
                : t.resolutionNotes,
            followUps,
          };
        }
        return t;
      })
    );

    }

    setLoadStatus("");
    setSuccessToast(`Ticket status updated to ${newStatus}`);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  const handleExportCSV = () => {
    const headers = [
      "Ticket Number",
      "Voter Name",
      "Booth",
      "Category",
      "Priority",
      "Status",
      "Assigned To",
      "Created At",
      "Description",
    ];
    const rows = scopedTickets.map((t) => [
      t.ticketNumber,
      `"${t.voterName}"`,
      t.voterBooth,
      `"${t.category}"`,
      t.priority,
      t.status,
      `"${t.assignedTo || "N/A"}"`,
      `"${t.createdAt}"`,
      `"${t.description.replace(/"/g, '""')}"`,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `karyakarta_grievances_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!officeIssuesEntitled) {
    return (
      <div className="max-w-lg mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {ui("Office & Voter Issues Restricted")}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {ui("Office & Issues module is not enabled for this campaign plan.")}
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

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {loadStatus && <p role="status" className="text-sm">{loadStatus}</p>}
      {/* Toast */}
      {successToast && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 animate-in slide-in-from-top-4">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <p className="text-sm font-semibold">{successToast}</p>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400">
              {ui("M14 Field Workforce")}
            </span>
            <span className="text-xs text-slate-500 font-medium">
              {ui("Constituency:")} {user?.constituencyName || ui("215 - Kasba Peth")}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-amber-600" />
            {t("issues.title", "Voter Grievance & Issue Resolution Desk")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Capture, track, and escalate local civic problems, welfare scheme bottlenecks, and voter concerns directly to the Candidate War Room.")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            {ui("Export Grievances CSV")}
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white shadow-md transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            {ui("Log New Grievance")}
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Logged */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <Building className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">{totalCount}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{ui("Total Registered")}</div>
          </div>
        </div>

        {/* Active / In Progress */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{openCount}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{ui("Active / Pending")}</div>
          </div>
        </div>

        {/* Resolved */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{resolvedCount}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{ui("Resolved / Closed")}</div>
          </div>
        </div>

        {/* Urgent Red Flag */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
            <Flame className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{urgentCount}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{ui("Urgent Priority")}</div>
          </div>
        </div>
      </div>

      {/* Main Issue Tickets Table */}
      <IssueTicketTable
        tickets={scopedTickets}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        onOpenCreateModal={() => setIsCreateOpen(true)}
        onUpdateTicketStatus={handleUpdateStatus}
      />

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setInitialVoterId(undefined);
        }}
        onSubmitIssue={handleCreateIssue}
        initialVoterId={initialVoterId}
      />

      {/* Guidelines Accordion / Helper */}
      <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-4 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-3">
        <HelpCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold text-slate-800 dark:text-slate-200">
            {ui("Field Karyakarta Escalation Protocol:")}
          </div>
          <p>
            {ui("1. All tickets flagged with")} <span className="text-rose-600 font-bold">{ui("URGENT")}</span> {ui("status trigger instant SMS and push alerts to the Candidate's Personal Assistant and designated Ward In-charge.")}
          </p>
          <p>
            {ui("2. For civil utility complaints (drainage, transformer, drinking water), attach citizen phone numbers so municipal liaison staff can verify completion directly with the family.")}
          </p>
          <p>
            {ui("3. When an issue is resolved, add a closing note with proof or date of work completion before changing status to")} <span className="text-emerald-600 font-bold">{ui("RESOLVED")}</span>.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function VoterIssuesPage() {
  const ui = useUiText("karyakarta");
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-400">{ui("Loading issues desk...")}</div>}>
      <VoterIssuesContent />
    </Suspense>
  );
}
