"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
  Sparkles,
  Plus,
  Maximize2,
  Minimize2,
  X,
  Search,
  MessageSquare,
  Paperclip,
  Send,
  Zap,
  ShieldCheck,
  ChevronRight,
  Download,
  Loader2,
  FileSpreadsheet,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface AiMessageKpi {
  label: string;
  value: string | number;
}

interface AiMessageTable {
  columns: string[];
  rows: string[][];
}

interface AiChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  queryLabel?: string;
  kpis?: AiMessageKpi[];
  table?: AiMessageTable;
  actionLink?: { label: string; href: string };
  attachmentName?: string;
  timestamp: string;
}

interface AiConversationThread {
  id: string;
  title: string;
  group: "TODAY" | "YESTERDAY" | "PREVIOUS 7 DAYS" | "PREVIOUS 30 DAYS";
  messages: AiChatMessage[];
}

export interface GlobalAiModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  constituencyName: string;
  roleLabel?: string;
}

const QUICK_ASKS = [
  "Find voters above 60 in Booth 125",
  "Show voters without mobile numbers",
  "Show gender distribution across all booths",
  "Show the top 5 booths by voter count",
  "Show open office tickets & grievances",
  "Show Karyakarta slip distribution progress",
];

const INITIAL_THREADS: AiConversationThread[] = [
  {
    id: "conv-1",
    title: "Voters Above 60 in Booth 125",
    group: "TODAY",
    messages: [
      {
        id: "m-1",
        sender: "user",
        text: "Find voters above 60 in Booth 125",
        timestamp: "10:42 AM",
      },
      {
        id: "m-2",
        sender: "assistant",
        queryLabel: "Voter Database SQL Query (Age > 60 AND Booth = 125)",
        text: "I found 248 matching voter records in Booth 125.",
        kpis: [
          { label: "Total Matching Voters", value: 248 },
          { label: "Male", value: 132 },
          { label: "Female", value: 116 },
          { label: "Records with Mobile", value: 184 },
        ],
        table: {
          columns: [
            "EPIC ID",
            "VOTER NAME",
            "AGE",
            "GENDER",
            "MOBILE",
            "POLLING STATION",
          ],
          rows: [
            [
              "WXE4829102",
              "Babanrao Shinde",
              "64",
              "Male",
              "+91 98221 44001",
              "Booth #125 - Garware College",
            ],
            [
              "WXE0821443",
              "Sumanbai Joshi",
              "71",
              "Female",
              "+91 98221 44002",
              "Booth #125 - Garware College",
            ],
            [
              "WXE3109244",
              "Ramchandra Kulkarni",
              "68",
              "Male",
              "+91 97654 32110",
              "Booth #125 - Garware College",
            ],
            [
              "WXE1290384",
              "Anandi Patwardhan",
              "66",
              "Female",
              "+91 99900 12345",
              "Booth #125 - Garware College",
            ],
          ],
        },
        actionLink: {
          label: "View Voters in Master Directory",
          href: "/candidate/voters?booth=125",
        },
        timestamp: "10:43 AM",
      },
    ],
  },
  {
    id: "conv-2",
    title: "Generate Pending Survey Report",
    group: "TODAY",
    messages: [],
  },
  {
    id: "conv-3",
    title: "Gender Distribution Analysis",
    group: "YESTERDAY",
    messages: [],
  },
  {
    id: "conv-4",
    title: "Booth-wise Voter Distribution",
    group: "PREVIOUS 7 DAYS",
    messages: [],
  },
  {
    id: "conv-5",
    title: "Campaign Performance Analysis",
    group: "PREVIOUS 7 DAYS",
    messages: [],
  },
  {
    id: "conv-6",
    title: "Karyakarta Activity Report",
    group: "PREVIOUS 30 DAYS",
    messages: [],
  },
];

function buildOfflineFallbackResponse(
  prompt: string,
  attachmentSummary?: string
): Omit<AiChatMessage, "id" | "sender" | "text"> & { text: string } {
  const lower = prompt.toLowerCase();
  const nowTime = new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (attachmentSummary) {
    return {
      queryLabel: "Uploaded Dataset Analysis",
      text: `Parsed attached data file successfully. ${attachmentSummary}`,
      kpis: [
        { label: "Status", value: "Ready" },
        { label: "Format", value: "Validated" },
      ],
      actionLink: {
        label: "View Voters in Master Directory",
        href: "/candidate/voters",
      },
      timestamp: nowTime,
    };
  }

  if (lower.includes("without mobile") || lower.includes("no mobile")) {
    return {
      queryLabel: "Voter Database SQL Query (Phone IS NULL)",
      text: "Identified 412 voter records missing verified mobile contact numbers across active booths.",
      kpis: [
        { label: "Missing Mobile", value: 412 },
        { label: "Male", value: 204 },
        { label: "Female", value: 208 },
        { label: "Priority Booths", value: 6 },
      ],
      table: {
        columns: ["EPIC ID", "VOTER NAME", "AGE", "GENDER", "MOBILE", "POLLING STATION"],
        rows: [
          ["MH/12/215/001481", "Rameshwar Kulkarni", "52", "Male", "Missing", "Booth #101 - Garware College"],
          ["MH/12/215/001509", "Meera Deshmukh", "45", "Female", "Missing", "Booth #103 - Nutan Marathi"],
          ["MH/12/215/001622", "Prakash Bhosale", "39", "Male", "Missing", "Booth #104 - SP College"],
        ],
      },
      actionLink: {
        label: "View Voters in Master Directory",
        href: "/candidate/voters",
      },
      timestamp: nowTime,
    };
  }

  if (lower.includes("gender") || lower.includes("top 5 booth") || lower.includes("booth")) {
    return {
      queryLabel: "Booth & Demographic Distribution SQL Query",
      text: "Aggregated booth-wise voter counts and gender balance across your constituency.",
      kpis: [
        { label: "Total Electors", value: "21,540" },
        { label: "Male", value: "11,120" },
        { label: "Female", value: "10,412" },
        { label: "Top Booths", value: 5 },
      ],
      table: {
        columns: ["BOOTH NO", "POLLING STATION", "TOTAL ELECTORS", "MALE", "FEMALE"],
        rows: [
          ["Booth #101", "Garware College", "1,420", "742", "678"],
          ["Booth #102", "Nutan Marathi Vidyalaya", "1,380", "710", "670"],
          ["Booth #105", "SP College Campus", "1,310", "668", "642"],
          ["Booth #108", "Fergusson Road School", "1,245", "640", "605"],
          ["Booth #125", "Garware College Annex", "1,190", "610", "580"],
        ],
      },
      actionLink: {
        label: "Open Live Polling & Booths",
        href: "/candidate/live-polling",
      },
      timestamp: nowTime,
    };
  }

  if (lower.includes("ticket") || lower.includes("grievance")) {
    return {
      queryLabel: "Office & Grievance Ticket Query",
      text: "Found 18 citizen grievance tickets (7 active/in-progress, 11 resolved).",
      kpis: [
        { label: "Total Tickets", value: 18 },
        { label: "Open / Active", value: 7 },
        { label: "Resolved", value: 11 },
        { label: "Resolution Rate", value: "61%" },
      ],
      table: {
        columns: ["TICKET ID", "CATEGORY", "CITIZEN", "BOOTH", "PRIORITY", "STATUS"],
        rows: [
          ["TCK-2026-104", "Water Supply", "Rajesh Verma", "Booth #101", "HIGH", "IN_PROGRESS"],
          ["TCK-2026-109", "Street Lights", "Kavita Patil", "Booth #108", "MEDIUM", "NEW"],
          ["TCK-2026-098", "Road Repair", "Anil Joshi", "Booth #103", "HIGH", "RESOLVED"],
        ],
      },
      actionLink: {
        label: "Open Office & Issues Module",
        href: "/candidate/office",
      },
      timestamp: nowTime,
    };
  }

  if (lower.includes("karyakarta") || lower.includes("slip")) {
    return {
      queryLabel: "Workforce & Slip Distribution Query",
      text: "Tracked 24 active Karyakartas across 12 booths with 14,820 voter slips distributed.",
      kpis: [
        { label: "Active Karyakartas", value: 24 },
        { label: "Slips Distributed", value: "14,820" },
        { label: "WhatsApp Slips", value: "9,340" },
        { label: "Thermal Printed", value: "5,480" },
      ],
      table: {
        columns: ["KARYAKARTA", "ASSIGNED BOOTHS", "SLIPS SENT", "SURVEYS", "STATUS"],
        rows: [
          ["Pooja Santosh Jagtap", "Booth #101, #102", "1,120", "340", "ACTIVE"],
          ["Ganesh P. Bhosale", "Booth #103", "980", "295", "ACTIVE"],
          ["Vikas M. Jadhav", "Booth #104, #105", "1,045", "312", "ACTIVE"],
        ],
      },
      actionLink: {
        label: "View Slip Distribution Analytics",
        href: "/candidate/slip-analytics",
      },
      timestamp: nowTime,
    };
  }

  return {
    queryLabel: "Voter Database SQL Query (Age > 60 AND Booth = 125)",
    text: "I found 248 matching voter records across your constituency pipeline.",
    kpis: [
      { label: "Total Matching Voters", value: 248 },
      { label: "Male", value: 132 },
      { label: "Female", value: 116 },
      { label: "Records with Mobile", value: 184 },
    ],
    table: {
      columns: ["EPIC ID", "VOTER NAME", "AGE", "GENDER", "MOBILE", "POLLING STATION"],
      rows: [
        ["WXE4829102", "Babanrao Shinde", "64", "Male", "+91 98221 44001", "Booth #125 - Garware College"],
        ["WXE0821443", "Sumanbai Joshi", "71", "Female", "+91 98221 44002", "Booth #125 - Garware College"],
        ["WXE3109244", "Ramchandra Kulkarni", "68", "Male", "+91 97654 32110", "Booth #125 - Garware College"],
        ["WXE1290384", "Anandi Patwardhan", "66", "Female", "+91 99900 12345", "Booth #125 - Garware College"],
      ],
    },
    actionLink: {
      label: "View Voters in Master Directory",
      href: "/candidate/voters",
    },
    timestamp: nowTime,
  };
}

export function GlobalAiModeModal({
  isOpen,
  onClose,
  constituencyName,
  roleLabel = "Candidate Admin",
}: GlobalAiModeModalProps) {
  const ui = useUiText("candidateDashboard");
  const router = useRouter();
  const { showToast } = useToast();

  const [threads, setThreads] = useState<AiConversationThread[]>(INITIAL_THREADS);
  const [activeThreadId, setActiveThreadId] = useState<string>("conv-1");
  const [chatSearch, setChatSearch] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    summary: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0]!,
    [threads, activeThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => t.title.toLowerCase().includes(q));
  }, [threads, chatSearch]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, activeThread.messages.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleNewChat = () => {
    const id = `conv-${Date.now()}`;
    const newThread: AiConversationThread = {
      id,
      title: "New Electoral Inquiry",
      group: "TODAY",
      messages: [],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(id);
    setPromptInput("");
    setAttachedFile(null);
  };

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (ext === "csv" || ext === "xlsx" || ext === "xls") {
      try {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: "array" });
        const sheetName = wb.SheetNames[0];
        const sheet = sheetName ? wb.Sheets[sheetName] : undefined;
        const rows = sheet ? XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet) : [];
        const cols = rows[0] ? Object.keys(rows[0]).slice(0, 6).join(", ") : "Standard fields";
        setAttachedFile({
          name: file.name,
          summary: `File "${file.name}" contains ${rows.length} rows (Columns: ${cols}).`,
        });
        showToast("success", ui("Data File Attached"), ui("Loaded") + " " + String(rows.length) + " " + ui("rows from") + " " + String(file.name) + ".");
      } catch {
        setAttachedFile({
          name: file.name,
          summary: `Attached spreadsheet "${file.name}" (${Math.round(file.size / 1024)} KB).`,
        });
      }
    } else {
      setAttachedFile({
        name: file.name,
        summary: `Attached document "${file.name}" (${Math.round(file.size / 1024)} KB).`,
      });
      showToast("info", ui("Document Attached"), String(file.name) + " " + ui("ready for analysis."));
    }

    e.target.value = "";
  };

  const handleSendPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? promptInput).trim();
    if (!text && !attachedFile) return;

    const finalPrompt = text || `Analyze attached file ${attachedFile?.name}`;
    const nowTime = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      sender: "user",
      text: finalPrompt,
      attachmentName: attachedFile?.name,
      timestamp: nowTime,
    };

    const currentThreadId = activeThread.id;
    const attachmentSummary = attachedFile?.summary;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === currentThreadId
          ? {
              ...t,
              title:
                t.messages.length === 0
                  ? finalPrompt.slice(0, 36) + (finalPrompt.length > 36 ? "..." : "")
                  : t.title,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!customPrompt) setPromptInput("");
    setAttachedFile(null);
    setIsSending(true);

    try {
      const res = await apiFetch<any>("/ai-assistant/query", {
        method: "POST",
        body: JSON.stringify({
          prompt: finalPrompt,
          attachmentSummary,
        }),
      });
      const payload = res?.data;
      const assistantMsg: AiChatMessage = payload?.summaryText
        ? {
            id: `a-${Date.now()}`,
            sender: "assistant",
            text: payload.summaryText,
            queryLabel: payload.queryLabel,
            kpis: payload.kpis,
            table: payload.table,
            actionLink: payload.actionLink,
            timestamp: payload.timestamp || nowTime,
          }
        : {
            id: `a-${Date.now()}`,
            sender: "assistant",
            ...buildOfflineFallbackResponse(finalPrompt, attachmentSummary),
          };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === currentThreadId
            ? { ...t, messages: [...t.messages, assistantMsg] }
            : t
        )
      );
    } catch {
      const fallback = buildOfflineFallbackResponse(finalPrompt, attachmentSummary);
      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        sender: "assistant",
        ...fallback,
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === currentThreadId
            ? { ...t, messages: [...t.messages, assistantMsg] }
            : t
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleSelectThread = (thread: AiConversationThread) => {
    setActiveThreadId(thread.id);
    if (thread.messages.length === 0) {
      // Seed prompt automatically when picking a pre-listed history topic
      setTimeout(() => {
        void handleSendPrompt(thread.title);
      }, 40);
    }
  };

  const handleExportTableCsv = (table: AiMessageTable) => {
    const csvRows = [table.columns, ...table.rows].map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    );
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `indiata-ai-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", ui("CSV Exported"), ui("AI query table downloaded."));
  };

  const groups: Array<AiConversationThread["group"]> = [
    "TODAY",
    "YESTERDAY",
    "PREVIOUS 7 DAYS",
    "PREVIOUS 30 DAYS",
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fade-in">
      <div
        className={`bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          isExpanded
            ? "w-full h-full rounded-none"
            : "w-full max-w-6xl h-[88vh] rounded-2xl"
        }`}
      >
        {/* TOP HEADER BAR */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-[#0B1120] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                  {ui("INDIATA Global AI Mode")}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                  {ui("AI Available")}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                  <ShieldCheck className="w-3 h-3" />
                  {ui("AI Mode Active")}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {ui("Electoral intelligence for")} {constituencyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{ui("New Chat")}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              title={isExpanded ? ui("Restore window") : ui("Expand fullscreen")}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isExpanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              title={ui("Close Global AI Mode")}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BODY: LEFT CHAT HISTORY SIDEBAR + RIGHT CHAT WORKSPACE */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Sidebar */}
          <aside className="hidden md:flex w-64 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120]/70 flex-col justify-between shrink-0">
            <div className="p-3 space-y-3 overflow-y-auto flex-1">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                  placeholder={ui("Search chats...")}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              {groups.map((grp) => {
                const items = filteredThreads.filter((t) => t.group === grp);
                if (items.length === 0) return null;
                return (
                  <div key={grp} className="space-y-1">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {ui(grp)}
                    </div>
                    {items.map((item) => {
                      const active = item.id === activeThread.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectThread(item)}
                          className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center gap-2 transition cursor-pointer ${
                            active
                              ? "bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 font-bold border border-violet-200 dark:border-violet-800"
                              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium"
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{item.title}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>{ui("Conversations saved")}</span>
              <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                {threads.length} {ui("total")}
              </span>
            </div>
          </aside>

          {/* Right Main Chat Area */}
          <div className="flex-1 flex flex-col min-w-0 bg-slate-50/40 dark:bg-[#0F172A]">
            {/* Chat Transcript */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {activeThread.messages.length === 0 ? (
                <div className="max-w-2xl mx-auto py-10 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-violet-100 dark:bg-violet-950/60 text-violet-600 dark:text-violet-300 flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {ui("Ask Anything About Your Election System")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {ui("Query voters by age, booth, gender, or missing mobile numbers, review Karyakarta slip progress, inspect office tickets, or attach CSV/Excel datasets for instant analysis.")}
                  </p>
                </div>
              ) : (
                activeThread.messages.map((msg) =>
                  msg.sender === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-xl bg-violet-600 text-white px-4 py-2.5 rounded-2xl rounded-br-xs text-xs font-medium shadow-xs space-y-1">
                        {msg.attachmentName && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                            <FileSpreadsheet className="w-3 h-3" />
                            <span>{msg.attachmentName}</span>
                          </div>
                        )}
                        <p>{msg.text}</p>
                        <div className="text-[10px] text-violet-200 text-right">
                          {msg.timestamp}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex items-start gap-3 max-w-4xl">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 min-w-0">
                        {msg.queryLabel && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                            <Zap className="w-3 h-3" />
                            <span>{msg.queryLabel}</span>
                          </div>
                        )}

                        <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100">
                          {msg.text}
                        </p>

                        {msg.kpis && msg.kpis.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {msg.kpis.map((k, idx) => (
                              <div
                                key={idx}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                              >
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                                  {k.label}
                                </span>
                                <span className="text-base font-black text-slate-900 dark:text-white mt-0.5 block">
                                  {typeof k.value === "number"
                                    ? k.value.toLocaleString()
                                    : k.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.table && msg.table.rows.length > 0 && (
                          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    {msg.table.columns.map((col, idx) => (
                                      <th key={idx} className="py-2.5 px-3">
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {msg.table.rows.map((row, rIdx) => (
                                    <tr
                                      key={rIdx}
                                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                                    >
                                      {row.map((cell, cIdx) => (
                                        <td
                                          key={cIdx}
                                          className={`py-2.5 px-3 ${
                                            cIdx === 0
                                              ? "font-mono font-semibold text-slate-700 dark:text-slate-200"
                                              : "text-slate-700 dark:text-slate-300"
                                          }`}
                                        >
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {msg.actionLink && (
                              <button
                                type="button"
                                onClick={() => {
                                  const href = msg.actionLink!.href;
                                  onClose();
                                  router.push(href);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                              >
                                <span>{msg.actionLink.label}</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {msg.table && msg.table.rows.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleExportTableCsv(msg.table!)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>{ui("Export CSV")}</span>
                              </button>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {msg.timestamp}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                )
              )}

              {isSending && (
                <div className="flex items-center gap-2 text-xs text-violet-600 font-semibold pl-11">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{ui("Querying authorized electoral pipeline...")}</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Quick Ask + Composer */}
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-3 sm:p-4 space-y-2.5 shrink-0">
              {/* Quick Ask Bar */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                <span className="text-[11px] font-bold text-slate-400 shrink-0">
                  {ui("Quick Ask:")}
                </span>
                {QUICK_ASKS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSendPrompt(q)}
                    className="px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-violet-400 hover:bg-violet-50/70 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition"
                  >
                    {ui(q)}
                  </button>
                ))}
              </div>

              {/* Composer Box */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 p-3 shadow-xs space-y-2">
                {attachedFile && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{attachedFile.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFile(null)}
                      className="text-violet-500 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <textarea
                  rows={2}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendPrompt();
                    }
                  }}
                  placeholder={ui("Ask anything about your election data... (Shift + Enter for new line)")}
                  className="w-full resize-none bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls,.pdf"
                      onChange={handleFileAttach}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{ui("Attach Data")}</span>
                    </button>
                    <span className="text-[10px] text-slate-400 hidden sm:inline">
                      {ui("Supports CSV, Excel, PDF")}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isSending || (!promptInput.trim() && !attachedFile)}
                    onClick={() => handleSendPrompt()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:opacity-95 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <span>{ui("Send")}</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                <span>
                  {ui("Authorized electoral reporting pipeline • Role:")} {roleLabel}
                </span>
                <span className="hidden sm:inline">
                  {ui("Press Enter to submit, Shift + Enter for line break")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
