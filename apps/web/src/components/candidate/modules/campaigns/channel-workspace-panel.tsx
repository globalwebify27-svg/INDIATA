"use client";

import React, { useRef, useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pause,
  Play,
  XCircle,
  Search,
  Send,
  PhoneCall,
  Download,
  Paperclip,
  Tag,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import type { CampaignRecord, TemplateItem, VoterResponseItem } from "../campaign-control-view";

export type ChannelSubView =
  | "DASHBOARD"
  | "LIVE"
  | "CREATE"
  | "INDIVIDUAL"
  | "AUTOMATED"
  | "TEMPLATES"
  | "STATS"
  | "RESPONSES";

export type WorkspaceChannel = "WHATSAPP" | "SMS" | "AI_VOICE";

interface ChannelWorkspacePanelProps {
  channel: WorkspaceChannel;
  subView: ChannelSubView;
  onChangeSubView: (sub: ChannelSubView) => void;
  availableCredits: number;
  campaigns: CampaignRecord[];
  onCreateCampaign: (newCampaign: CampaignRecord) => void;
  onToggleCampaignStatus: (id: string, nextStatus: "RUNNING" | "PAUSED" | "COMPLETED") => void;
  onSelectCampaign: (campaign: CampaignRecord) => void;
  onOpenQuickWizard: () => void;
}

const SAMPLE_VOTERS = [
  { id: "sv-1", name: "Rajesh Kumar Verma", epic: "MH34089211", booth: 101, phone: "+91 98221 44001", leaning: "Strong Supporter" },
  { id: "sv-2", name: "Kavita Ashok Patil", epic: "WXE7765109", booth: 108, phone: "+91 98230 99887", leaning: "Leaning Supporter" },
  { id: "sv-3", name: "Narayan Govind Joshi", epic: "MH34091104", booth: 102, phone: "+91 97654 32110", leaning: "Neutral / Undecided" },
  { id: "sv-4", name: "Sunita Ramesh Deshmukh", epic: "MH34089240", booth: 103, phone: "+91 94220 88123", leaning: "Strong Supporter" },
  { id: "sv-5", name: "Suresh Laxman Shinde", epic: "MH34090518", booth: 104, phone: "+91 98901 22334", leaning: "Neutral / Undecided" },
];

export function ChannelWorkspacePanel({
  channel,
  subView,
  onChangeSubView,
  availableCredits,
  campaigns,
  onCreateCampaign,
  onToggleCampaignStatus,
  onSelectCampaign,
  onOpenQuickWizard,
}: ChannelWorkspacePanelProps) {
  const { showToast } = useToast();
  const subNavRef = useRef<HTMLDivElement>(null);

  const scrollSubNav = (delta: number) => {
    subNavRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const subTabs: { id: ChannelSubView; label: string }[] = [
    { id: "DASHBOARD", label: "Dashboard" },
    { id: "LIVE", label: "Live Campaigns" },
    { id: "CREATE", label: "Create Campaign" },
    { id: "INDIVIDUAL", label: "Individual Comms" },
    { id: "AUTOMATED", label: "Automated Campaigns" },
    { id: "TEMPLATES", label: channel === "AI_VOICE" ? "Script Library" : "Template Library" },
    { id: "STATS", label: "Statistics & Analytics" },
    { id: "RESPONSES", label: channel === "AI_VOICE" ? "Call History" : "Responses" },
  ];

  const channelCampaigns = useMemo(
    () => campaigns.filter((c) => c.channel === channel),
    [campaigns, channel]
  );

  // Create Campaign local builder state
  const [cmpName, setCmpName] = useState(
    channel === "WHATSAPP"
      ? "Voter Slip & Booth Map Blast"
      : channel === "SMS"
      ? "DLT Polling Day Turnout Reminder"
      : "Candidate Personal Voice Appeal"
  );
  const [cmpAudience, setCmpAudience] = useState("All Verified Electors (215 - Kasba Peth)");
  const [cmpSchedule, setCmpSchedule] = useState<"IMMEDIATE" | "SCHEDULED">("IMMEDIATE");
  const [cmpScheduledAt, setCmpScheduledAt] = useState("2024-04-20T08:30");
  const [cmpAttachSlipPdf, setCmpAttachSlipPdf] = useState(true);
  const [cmpSenderId, setCmpSenderId] = useState("INDATA");
  const [cmpDltId, setCmpDltId] = useState("110716894021908");
  const [cmpVoiceSource, setCmpVoiceSource] = useState<"CANDIDATE_AUDIO" | "TTS_NEURAL">("TTS_NEURAL");
  const [cmpMessage, setCmpMessage] = useState(
    channel === "WHATSAPP"
      ? "Namaskar {Voter Name} ji! Download your official Booth #{Booth Number} slip with live Google Maps directions."
      : channel === "SMS"
      ? "Namaskar {Voter Name} ji, aple matdan kendra Booth #{Booth Number} ahe. Reply STOP to opt out."
      : "Namaskar {Voter Name} ji, mi tumcha umedwar Adv. Vikram Patil bolat ahe. Krupaya Booth #{Booth Number} var matdan kara."
  );
  const [testNumber, setTestNumber] = useState("+91 98221 44001");

  // Individual Comms state
  const [voterSearch, setVoterSearch] = useState("");
  const [selectedVoterId, setSelectedVoterId] = useState("sv-1");
  const [indivMessage, setIndivMessage] = useState(
    "Namaskar! Your official Voter Slip for Booth #{Booth Number} is attached with directions."
  );
  const [indivAttachMedia, setIndivAttachMedia] = useState(true);
  const [indivHistory, setIndivHistory] = useState([
    {
      id: "ind-1",
      voter: "Rajesh Kumar Verma",
      phone: "+91 98221 44001",
      channel,
      summary:
        channel === "AI_VOICE"
          ? "42s Outbound Candidate Voice Call (DTMF: Pressed 1)"
          : "Dispatched Booth #101 Voter Slip & Location Card",
      status: "DELIVERED",
      time: "Today, 10:45 AM",
    },
    {
      id: "ind-2",
      voter: "Kavita Ashok Patil",
      phone: "+91 98230 99887",
      channel,
      summary:
        channel === "AI_VOICE"
          ? "38s TTS Reminder Call — Booth #108"
          : "Confirmed grievance resolution follow-up message",
      status: "READ",
      time: "Yesterday, 06:15 PM",
    },
  ]);

  // Automated rules state
  const [automations, setAutomations] = useState([
    {
      id: "auto-1",
      name: "Auto Voter Slip Dispatch on Roll Verification",
      trigger: "When booth serial & slip verified",
      enabled: true,
      executions: 14820,
      creditsUsed: 14820,
      lastRun: "2 mins ago",
    },
    {
      id: "auto-2",
      name: "Birthday Morning Greeting",
      trigger: "Daily at 08:00 AM on DOB match",
      enabled: true,
      executions: 1245,
      creditsUsed: 1245,
      lastRun: "Today, 08:00 AM",
    },
    {
      id: "auto-3",
      name: "Election Day 7 AM Turnout Reminder",
      trigger: "Polling window open trigger",
      enabled: false,
      executions: 0,
      creditsUsed: 0,
      lastRun: "Scheduled for Poll Day",
    },
    {
      id: "auto-4",
      name: "Office Grievance Resolution Alert",
      trigger: "On ticket status = RESOLVED",
      enabled: true,
      executions: 618,
      creditsUsed: 618,
      lastRun: "34 mins ago",
    },
  ]);

  // Templates / Scripts state
  const [templateFilter, setTemplateFilter] = useState<"ALL" | "APPROVED" | "PENDING" | "REJECTED">("ALL");
  const [showNewTemplateForm, setShowNewTemplateForm] = useState(false);
  const [newTplName, setNewTplName] = useState("");
  const [newTplContent, setNewTplContent] = useState("");
  const [templates, setTemplates] = useState<
    (Omit<TemplateItem, "status"> & { status: "APPROVED" | "PENDING" | "REJECTED"; metaOrDltId: string })[]
  >([
    {
      id: "t-1",
      name:
        channel === "AI_VOICE"
          ? "Candidate Personal Appeal — Marathi TTS"
          : channel === "SMS"
          ? "DLT Polling Day Turnout SMS"
          : "Voter Slip with QR & Booth Map",
      category: "Election Day",
      channel,
      status: "APPROVED",
      metaOrDltId: channel === "SMS" ? "DLT-110716894021" : channel === "WHATSAPP" ? "META-TPL-9012" : "SCRIPT-MAR-01",
      content:
        "Namaskar {Voter Name} ji, your polling booth is Booth #{Booth Number} at Navbharat High School.",
      variables: ["{Voter Name}", "{Booth Number}"],
    },
    {
      id: "t-2",
      name:
        channel === "AI_VOICE"
          ? "Grievance Follow-up Automated Voice Script"
          : channel === "SMS"
          ? "DLT Grievance Closure Alert"
          : "Welfare Scheme Eligibility Card",
      category: "Constituent Service",
      channel,
      status: "APPROVED",
      metaOrDltId: channel === "SMS" ? "DLT-110716894055" : channel === "WHATSAPP" ? "META-TPL-9048" : "SCRIPT-GRV-02",
      content:
        "Dear {Voter Name} ji, your water supply ticket #TKT-8491 has been resolved. Thank you for reaching out.",
      variables: ["{Voter Name}"],
    },
    {
      id: "t-3",
      name:
        channel === "AI_VOICE"
          ? "Youth Employment Rally Invite Call"
          : channel === "SMS"
          ? "Youth Sabha Reminder (Pending DLT)"
          : "Townhall RSVP Card (Under Meta Review)",
      category: "Outreach",
      channel,
      status: "PENDING",
      metaOrDltId: channel === "SMS" ? "DLT-PENDING-41" : channel === "WHATSAPP" ? "META-REVIEW-19" : "SCRIPT-YTH-03",
      content: "Join the Kasba Peth Development Townhall this Sunday at 5 PM.",
      variables: ["{Voter Name}"],
    },
  ]);

  // Responses / Call History state
  const [responseFilter, setResponseFilter] = useState<"ALL" | "NEW" | "ACTIONED" | "OPTOUT">("ALL");
  const [responses, setResponses] = useState<
    (VoterResponseItem & { dtmfKey?: string; transcript?: string; optedOut?: boolean })[]
  >([
    {
      id: "rsp-1",
      voterName: "Rajesh Kumar Verma",
      mobile: "+91 98221 44001",
      campaign: cmpName,
      channel,
      messageReceived:
        channel === "AI_VOICE"
          ? "Picked up (42s) • Pressed '1' (Confirm Support)"
          : "Confirmed Booth #101 slip received. Will vote morning 8 AM!",
      receivedDate: "Today, 11:12 AM",
      responseStatus: "NEW",
      callDuration: "00:42",
      dtmfKey: "1 - Confirm Support",
      transcript: "Automated appeal played in full; voter pressed 1 to pledge morning turnout.",
    },
    {
      id: "rsp-2",
      voterName: "Sunita Ramesh Deshmukh",
      mobile: "+91 94220 88123",
      campaign: "Welfare Scheme Card",
      channel,
      messageReceived:
        channel === "AI_VOICE"
          ? "Picked up (55s) • Pressed '2' (Request Karyakarta Callback)"
          : "Need assistance updating senior citizen pension form.",
      receivedDate: "Today, 09:40 AM",
      responseStatus: "NEW",
      callDuration: "00:55",
      dtmfKey: "2 - Request Callback",
      transcript: "Voter requested callback regarding pension scheme documentation.",
    },
    {
      id: "rsp-3",
      voterName: "Mahesh Kulkarni",
      mobile: "+91 98501 77210",
      campaign: "General Broadcast",
      channel,
      messageReceived: channel === "SMS" ? "STOP" : "Pressed 9 — Opt out from broadcasts",
      receivedDate: "Yesterday",
      responseStatus: "ACTIONED",
      optedOut: true,
      callDuration: "00:18",
      dtmfKey: "9 - Opt Out",
      transcript: "Voter requested opt-out.",
    },
  ]);

  const channelLabel =
    channel === "WHATSAPP" ? "WhatsApp" : channel === "SMS" ? "DLT SMS" : "AI Voice Call";

  const filteredVoters = SAMPLE_VOTERS.filter(
    (v) =>
      v.name.toLowerCase().includes(voterSearch.toLowerCase()) ||
      v.epic.toLowerCase().includes(voterSearch.toLowerCase()) ||
      v.phone.includes(voterSearch)
  );
  const activeVoter = SAMPLE_VOTERS.find((v) => v.id === selectedVoterId) ?? SAMPLE_VOTERS[0]!;

  const handleLaunchBuilderCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const newCamp: CampaignRecord = {
      id: `cmp-${channel.toLowerCase()}-${Date.now().toString().slice(-4)}`,
      name: cmpName.trim() || `${channelLabel} Broadcast`,
      channel,
      campaignType: channelLabel,
      targetAudience: cmpAudience,
      recipientCount: 5000,
      deliveredCount: cmpSchedule === "IMMEDIATE" ? 1200 : 0,
      readCount: 0,
      failedCount: 12,
      status: cmpSchedule === "IMMEDIATE" ? "RUNNING" : "SCHEDULED",
      scheduledTime: cmpSchedule === "IMMEDIATE" ? "Just now" : cmpScheduledAt.replace("T", " "),
      createdDate: new Date().toISOString().slice(0, 10),
      messageTemplate: cmpMessage,
      estimatedCostCredits: 5000,
    };
    onCreateCampaign(newCamp);
    appendCandidateAuditEvent({
      module: "Campaign Control",
      action: `LAUNCH_${channel}_CAMPAIGN`,
      operationDescription: `Launched ${channelLabel} campaign "${newCamp.name}" (${newCamp.recipientCount.toLocaleString()} recipients)`,
      relatedRecord: `${newCamp.id} • ${cmpAudience}`,
      auditType: "CAMPAIGN_BROADCAST",
      sourceCategory: "CAMPAIGN_SETTINGS",
      details: `${channelLabel} dispatch created (${newCamp.status}) with message: "${cmpMessage.slice(0, 80)}..."`,
      feedTag: "CAMPAIGN",
    });
    showToast("success", `${channelLabel} Campaign Created`, `"${newCamp.name}" added to Live Campaigns.`);
    onChangeSubView("LIVE");
  };

  const handleSendIndividual = () => {
    if (!indivMessage.trim()) return;
    setIndivHistory((prev) => [
      {
        id: `ind-${Date.now()}`,
        voter: activeVoter.name,
        phone: activeVoter.phone,
        channel,
        summary:
          channel === "AI_VOICE"
            ? `Triggered TTS Call to ${activeVoter.name} (Booth #${activeVoter.booth})`
            : `${indivMessage.slice(0, 65)}${indivAttachMedia && channel === "WHATSAPP" ? " [+ Slip PDF]" : ""}`,
        status: "SENT",
        time: "Just now",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Campaign Control",
      action: `SEND_INDIVIDUAL_${channel}`,
      operationDescription: `Sent 1-to-1 ${channelLabel} message to ${activeVoter.name} (${activeVoter.phone})`,
      relatedRecord: `EPIC ${activeVoter.epic} • Booth #${activeVoter.booth}`,
      auditType: "CAMPAIGN_BROADCAST",
      sourceCategory: "CANDIDATE_PORTAL",
      details: indivMessage,
      feedTag: "CAMPAIGN",
    });
    showToast("success", `${channelLabel} Dispatched`, `Sent to ${activeVoter.name} (${activeVoter.phone}).`);
  };

  const handleExportStatsCsv = () => {
    const csv = [
      ["Booth", "Targeted", "Delivered", "Engaged/Answered", "Failed", "Credits Used"].join(","),
      "Booth #101,1850,1812,1540,38,1850",
      "Booth #102,1620,1590,1310,30,1620",
      "Booth #103,1490,1455,1190,35,1490",
      "Booth #104,1740,1701,1420,39,1740",
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${channel}_Analytics_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    appendCandidateAuditEvent({
      module: "Analytical Reports",
      action: `EXPORT_${channel}_STATS_CSV`,
      operationDescription: `Exported ${channelLabel} booth-wise statistics CSV`,
      relatedRecord: `${channel}_Analytics.csv`,
      auditType: "DATA_EXPORT_REPORT",
      details: `Exported delivery, failure & credit consumption statistics for ${channelLabel}.`,
    });
    showToast("success", "Statistics Exported", `Downloaded ${channelLabel} delivery report CSV.`);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* HORIZONTALLY SCROLLABLE 8-SUBSECTION NAV WITH 250PX ARROWS + VISIBLE SCROLLBAR */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-2 shadow-xs flex items-center gap-2">
        <button
          type="button"
          onClick={() => scrollSubNav(-250)}
          aria-label="Scroll sub-navigation left"
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          ref={subNavRef}
          className="flex-1 flex items-center gap-2 overflow-x-auto pb-1.5"
          style={{ scrollbarWidth: "thin" }}
        >
          {subTabs.map((tab) => {
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubView(tab.id)}
                className={`px-4 py-2 rounded-xl text-[15px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollSubNav(250)}
          aria-label="Scroll sub-navigation right"
          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 1. DASHBOARD SUB-VIEW */}
      {subView === "DASHBOARD" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Available Credits
              </span>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {availableCredits.toLocaleString()}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Active Campaigns
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {channelCampaigns.filter((c) => c.status === "RUNNING").length}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                {channel === "AI_VOICE" ? "Calls Connected" : "Delivered Messages"}
              </span>
              <div className="text-2xl font-black text-blue-600 mt-1">
                {channelCampaigns.reduce((a, c) => a + (c.deliveredCount || 0), 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 block">
                {channel === "AI_VOICE" ? "DTMF Responses" : "Read / Replied"}
              </span>
              <div className="text-2xl font-black text-purple-600 mt-1">
                {channelCampaigns
                  .reduce((a, c) => a + (c.readCount || c.answeredCount || 0), 0)
                  .toLocaleString()}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                Failed / DND Blocked
              </span>
              <div className="text-2xl font-black text-rose-600 mt-1">
                {channelCampaigns.reduce((a, c) => a + (c.failedCount || 0), 0)}
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
                Active Automations
              </span>
              <div className="text-2xl font-black text-amber-600 mt-1">
                {automations.filter((a) => a.enabled).length} Active
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-950 to-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm border border-blue-800/40">
            <div>
              <h3 className="text-base font-black">Launch New {channelLabel} Broadcast</h3>
              <p className="text-xs text-blue-200/90 max-w-xl mt-0.5">
                {channel === "WHATSAPP"
                  ? "Meta-approved templates with PDF/Image voter slip attachments and interactive reply buttons."
                  : channel === "SMS"
                  ? "TRAI DLT-registered Sender IDs, Marathi/Hindi Unicode counting, and DND/STOP opt-out compliance."
                  : "Candidate recorded voice clips & dynamic TTS appeals with real-time DTMF response capture."}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onChangeSubView("CREATE")}
                className="px-4 py-2 bg-white text-slate-900 font-bold rounded-xl text-xs cursor-pointer"
              >
                Open {channelLabel} Builder
              </button>
              <button
                type="button"
                onClick={onOpenQuickWizard}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                + Quick Campaign Wizard
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900">
              Active &amp; Past {channelLabel} Campaigns ({channelCampaigns.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-3">Campaign Name</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Target Audience</th>
                    <th className="py-2.5 px-3">Delivered</th>
                    <th className="py-2.5 px-3">Read / Answered</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {channelCampaigns.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-900 block">{c.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{c.id}</span>
                      </td>
                      <td className="py-3 px-3">{c.campaignType}</td>
                      <td className="py-3 px-3">
                        <span className="text-slate-800 font-semibold block">{c.targetAudience}</span>
                        <span className="text-[10px] text-slate-400">{c.recipientCount} contacts</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-blue-600">
                        {c.deliveredCount?.toLocaleString() || 0}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-purple-600">
                        {c.readCount?.toLocaleString() || c.answeredCount?.toLocaleString() || 0}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectCampaign(c)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. LIVE CAMPAIGNS SUB-VIEW */}
      {subView === "LIVE" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-base text-slate-900">
                Live {channelLabel} Execution &amp; Failure Monitor
              </h3>
              <p className="text-xs text-slate-500">
                Real-time batch progress, pause/resume controls, and delivery diagnostics.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeSubView("CREATE")}
              className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New {channelLabel} Broadcast
            </button>
          </div>

          <div className="space-y-3">
            {channelCampaigns.map((c) => {
              const pct = Math.min(
                100,
                Math.round(((c.deliveredCount || 0) / Math.max(1, c.recipientCount)) * 100)
              );
              return (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-slate-900">{c.name}</span>
                      <span className="block text-[11px] text-slate-500">
                        {c.targetAudience} &bull; Scheduled: {c.scheduledTime}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-800">
                        {c.status}
                      </span>
                      {c.status === "RUNNING" ? (
                        <button
                          type="button"
                          onClick={() => onToggleCampaignStatus(c.id, "PAUSED")}
                          className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pause className="w-3 h-3" /> Pause
                        </button>
                      ) : c.status !== "COMPLETED" ? (
                        <button
                          type="button"
                          onClick={() => onToggleCampaignStatus(c.id, "RUNNING")}
                          className="px-3 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> Resume
                        </button>
                      ) : null}
                      {c.status !== "COMPLETED" && (
                        <button
                          type="button"
                          onClick={() => onToggleCampaignStatus(c.id, "COMPLETED")}
                          className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" /> Stop
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-slate-600">
                      <span>
                        Progress: {(c.deliveredCount || 0).toLocaleString()} /{" "}
                        {c.recipientCount.toLocaleString()} ({pct}%)
                      </span>
                      <span className="text-rose-600">
                        Failed / Undelivered: {c.failedCount || 0}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. CREATE CAMPAIGN SUB-VIEW */}
      {subView === "CREATE" && (
        <form
          onSubmit={handleLaunchBuilderCampaign}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 text-xs"
        >
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="font-black text-base text-slate-900">
                Create {channelLabel} Campaign
              </h3>
              <p className="text-slate-500">
                Audience targeting, channel compliance settings, dynamic variables, test send &amp; scheduling.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-bold border border-blue-200">
              Balance: {availableCredits.toLocaleString()} credits
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Campaign Title *</label>
              <input
                type="text"
                required
                value={cmpName}
                onChange={(e) => setCmpName(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Target Audience Segment *</label>
              <select
                value={cmpAudience}
                onChange={(e) => setCmpAudience(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold cursor-pointer"
              >
                <option>All Verified Electors (215 - Kasba Peth)</option>
                <option>Strong &amp; Leaning Supporters (Booth #101 - #105)</option>
                <option>Neutral / Swing Voters (Booth #106 - #108)</option>
                <option>Ladki Bahin Yojana Beneficiaries</option>
                <option>First-Time Young Voters (Age 18-25)</option>
              </select>
            </div>

            {channel === "SMS" && (
              <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">TRAI DLT Sender ID</label>
                  <select
                    value={cmpSenderId}
                    onChange={(e) => setCmpSenderId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold"
                  >
                    <option value="INDATA">INDATA (Official)</option>
                    <option value="KASRGD">KASRGD (Constituency Desk)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">DLT Template ID</label>
                  <input
                    type="text"
                    value={cmpDltId}
                    onChange={(e) => setCmpDltId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold"
                  />
                </div>
              </>
            )}

            {channel === "AI_VOICE" && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Audio Mode</label>
                <select
                  value={cmpVoiceSource}
                  onChange={(e) => setCmpVoiceSource(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
                >
                  <option value="TTS_NEURAL">Dynamic AI TTS (Personalizes Voter Name &amp; Booth)</option>
                  <option value="CANDIDATE_AUDIO">Candidate Pre-Recorded Voice Clip (MP3/WAV)</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">
                {channel === "AI_VOICE" ? "Voice Script (Dynamic TTS Variables Supported)" : "Message Body"}
              </label>
              <span className="font-mono text-[11px] text-slate-500">
                {cmpMessage.length} chars &bull; {Math.max(1, Math.ceil(cmpMessage.length / 70))} Unicode /{" "}
                {Math.max(1, Math.ceil(cmpMessage.length / 160))} GSM segment(s)
              </span>
            </div>
            <textarea
              rows={4}
              value={cmpMessage}
              onChange={(e) => setCmpMessage(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 font-medium"
            />
            {channel === "WHATSAPP" && (
              <label className="inline-flex items-center gap-2 mt-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cmpAttachSlipPdf}
                  onChange={(e) => setCmpAttachSlipPdf(e.target.checked)}
                />
                Attach personalized Digital Voter Slip (PDF / PNG + Booth Map link)
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={testNumber}
                onChange={(e) => setTestNumber(e.target.value)}
                placeholder="Test phone number..."
                className="flex-1 p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono"
              />
              <button
                type="button"
                onClick={() =>
                  showToast("success", "Test Dispatch Sent", `Sent ${channelLabel} preview to ${testNumber}.`)
                }
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
              >
                Send Test
              </button>
            </div>

            <div className="flex items-center justify-end gap-3">
              <select
                value={cmpSchedule}
                onChange={(e) => setCmpSchedule(e.target.value as any)}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              >
                <option value="IMMEDIATE">Send Immediately</option>
                <option value="SCHEDULED">Schedule Date/Time</option>
              </select>
              {cmpSchedule === "SCHEDULED" && (
                <input
                  type="datetime-local"
                  value={cmpScheduledAt}
                  onChange={(e) => setCmpScheduledAt(e.target.value)}
                  className="p-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
                />
              )}
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
              >
                Launch {channelLabel} Campaign
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4. INDIVIDUAL COMMS SUB-VIEW */}
      {subView === "INDIVIDUAL" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          {/* Left: Voter Selector */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <h3 className="font-black text-sm text-slate-900">1. Select Elector</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={voterSearch}
                onChange={(e) => setVoterSearch(e.target.value)}
                placeholder="Search Name, EPIC, or Mobile..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
              />
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {filteredVoters.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVoterId(v.id)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    selectedVoterId === v.id
                      ? "bg-blue-50 border-blue-500"
                      : "bg-slate-50/70 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <div className="font-bold text-slate-900">{v.name}</div>
                  <div className="text-[10px] font-mono text-slate-500">
                    {v.epic} &bull; Booth #{v.booth} &bull; {v.phone}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Composer + History */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-sm text-slate-900">
                  2. Direct {channelLabel} to {activeVoter.name}
                </h3>
                <span className="font-mono text-[11px] font-bold text-blue-600">
                  {activeVoter.phone} &bull; Booth #{activeVoter.booth}
                </span>
              </div>
              <textarea
                rows={3}
                value={indivMessage}
                onChange={(e) => setIndivMessage(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={indivAttachMedia}
                    onChange={(e) => setIndivAttachMedia(e.target.checked)}
                  />
                  <Paperclip className="w-3.5 h-3.5" />
                  {channel === "AI_VOICE"
                    ? "Use TTS Voter Name + Booth #{Booth}"
                    : "Include Voter Slip & Google Maps Link"}
                </label>
                <button
                  type="button"
                  onClick={handleSendIndividual}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {channel === "AI_VOICE" ? (
                    <PhoneCall className="w-3.5 h-3.5" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {channel === "AI_VOICE" ? "Trigger AI Voice Call" : `Send ${channelLabel} Now`}
                  </span>
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
              <h4 className="font-black text-sm text-slate-900">
                1-to-1 {channelLabel} Dispatch History ({indivHistory.length})
              </h4>
              {indivHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-slate-900">
                      {item.voter} <span className="font-mono text-slate-500">({item.phone})</span>
                    </div>
                    <div className="text-[11px] text-slate-600">{item.summary}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {item.status}
                    </span>
                    <div className="text-[10px] text-slate-400 mt-0.5">{item.time}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. AUTOMATED CAMPAIGNS SUB-VIEW */}
      {subView === "AUTOMATED" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <div>
            <h3 className="font-black text-base text-slate-900">
              Automated {channelLabel} Rules &amp; Triggers
            </h3>
            <p className="text-slate-500">
              Event-driven outreach rules tracking real-time executions and credit burn.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {automations.map((rule) => (
              <div
                key={rule.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-black text-sm text-slate-900 block">{rule.name}</span>
                    <span className="text-[11px] text-slate-500">{rule.trigger}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAutomations((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r))
                      );
                      showToast(
                        "info",
                        "Automation Rule Updated",
                        `"${rule.name}" turned ${rule.enabled ? "OFF" : "ON"}.`
                      );
                    }}
                    className={`px-3 py-1 rounded-full text-[10px] font-black cursor-pointer ${
                      rule.enabled
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {rule.enabled ? "ON" : "OFF"}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Executions</span>
                    <span className="font-black text-slate-900">{rule.executions.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Credits Used</span>
                    <span className="font-black text-blue-600">{rule.creditsUsed.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Last Run</span>
                    <span className="font-semibold text-slate-700">{rule.lastRun}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. TEMPLATE / SCRIPT LIBRARY SUB-VIEW */}
      {subView === "TEMPLATES" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-base text-slate-900">
                {channel === "AI_VOICE" ? "Voice Script Library" : `${channelLabel} Template Library`}
              </h3>
              <p className="text-slate-500">
                {channel === "WHATSAPP"
                  ? "Meta-approved WhatsApp message templates"
                  : channel === "SMS"
                  ? "TRAI DLT-registered SMS templates & IDs"
                  : "Candidate recordings & dynamic TTS voice scripts"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={templateFilter}
                onChange={(e) => setTemplateFilter(e.target.value as any)}
                className="p-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
              >
                <option value="ALL">All Statuses</option>
                <option value="APPROVED">Approved</option>
                <option value="PENDING">Pending Approval</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <button
                type="button"
                onClick={() => setShowNewTemplateForm((p) => !p)}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add {channel === "AI_VOICE" ? "Script" : "Template"}
              </button>
            </div>
          </div>

          {showNewTemplateForm && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3">
              <input
                type="text"
                placeholder="Template / Script Title..."
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              />
              <textarea
                rows={2}
                placeholder="Content with {Voter Name}, {Booth Number}..."
                value={newTplContent}
                onChange={(e) => setNewTplContent(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTemplateForm(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newTplName.trim() || !newTplContent.trim()) return;
                    setTemplates((prev) => [
                      {
                        id: `t-${Date.now()}`,
                        name: newTplName.trim(),
                        category: "Custom",
                        channel,
                        status: "PENDING",
                        metaOrDltId: `${channel}-NEW-${Date.now().toString().slice(-3)}`,
                        content: newTplContent.trim(),
                        variables: ["{Voter Name}"],
                      },
                      ...prev,
                    ]);
                    setNewTplName("");
                    setNewTplContent("");
                    setShowNewTemplateForm(false);
                    showToast("success", "Saved", "Added to library for approval.");
                  }}
                  className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
                >
                  Save {channel === "AI_VOICE" ? "Script" : "Template"}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {templates
              .filter((t) => templateFilter === "ALL" || t.status === templateFilter)
              .map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-blue-600">
                        {tpl.metaOrDltId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          tpl.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tpl.status}
                      </span>
                    </div>
                    <h4 className="font-bold text-slate-900 mt-1">{tpl.name}</h4>
                    <p className="text-[11px] text-slate-600 mt-1.5 bg-white p-2.5 rounded-xl border border-slate-200">
                      {tpl.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCmpMessage(tpl.content);
                      onChangeSubView("CREATE");
                    }}
                    className="w-full py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Use in Campaign Builder
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 7. STATISTICS & ANALYTICS SUB-VIEW */}
      {subView === "STATS" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-base text-slate-900">
                {channelLabel} Statistics &amp; Booth Analytics
              </h3>
              <p className="text-slate-500">
                Booth-wise delivery ratios, failure diagnostics &amp; credit consumption.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportStatsCsv}
              className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV Report
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] font-bold text-emerald-700 uppercase">Delivery / Pickup Rate</span>
              <div className="text-2xl font-black text-emerald-800 mt-1">
                {channel === "AI_VOICE" ? "76.4%" : "96.8%"}
              </div>
              <span className="text-[11px] text-emerald-700">
                {channel === "AI_VOICE" ? "Avg call duration: 41 seconds" : "Delivered within 12s avg latency"}
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200">
              <span className="text-[10px] font-bold text-blue-700 uppercase">Credits Consumed (MTD)</span>
              <div className="text-2xl font-black text-blue-800 mt-1">19,900</div>
              <span className="text-[11px] text-blue-700">Across 215 - Kasba Peth</span>
            </div>
            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200">
              <span className="text-[10px] font-bold text-rose-700 uppercase">Top Failure Reason</span>
              <div className="text-2xl font-black text-rose-800 mt-1">DND / Switched Off</div>
              <span className="text-[11px] text-rose-700">2.3% operator &amp; DND filter exclusions</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[10px]">
                  <th className="py-2.5 px-4">Booth</th>
                  <th className="py-2.5 px-4">Targeted</th>
                  <th className="py-2.5 px-4">Delivered / Connected</th>
                  <th className="py-2.5 px-4">Engaged / DTMF</th>
                  <th className="py-2.5 px-4">Failed</th>
                  <th className="py-2.5 px-4">Credits Burned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  { booth: "Booth #101", target: 1850, deliv: 1812, engage: 1540, fail: 38 },
                  { booth: "Booth #102", target: 1620, deliv: 1590, engage: 1310, fail: 30 },
                  { booth: "Booth #103", target: 1490, deliv: 1455, engage: 1190, fail: 35 },
                  { booth: "Booth #104", target: 1740, deliv: 1701, engage: 1420, fail: 39 },
                ].map((row) => (
                  <tr key={row.booth} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-bold text-blue-700">{row.booth}</td>
                    <td className="py-2.5 px-4 font-mono">{row.target.toLocaleString()}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-emerald-700">
                      {row.deliv.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-purple-700">
                      {row.engage.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-rose-600">{row.fail}</td>
                    <td className="py-2.5 px-4 font-mono font-bold">{row.target.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. RESPONSES / CALL HISTORY SUB-VIEW */}
      {subView === "RESPONSES" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-black text-base text-slate-900">
                {channel === "AI_VOICE" ? "AI Voice Call History & DTMF Responses" : `${channelLabel} Unified Inbox & Opt-Outs`}
              </h3>
              <p className="text-slate-500">
                Tag supporters, convert constituent requests to grievances, and track STOP opt-outs.
              </p>
            </div>
            <select
              value={responseFilter}
              onChange={(e) => setResponseFilter(e.target.value as any)}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
            >
              <option value="ALL">All Responses</option>
              <option value="NEW">Needs Action</option>
              <option value="ACTIONED">Actioned</option>
              <option value="OPTOUT">Opt-Outs / STOP</option>
            </select>
          </div>

          <div className="space-y-3">
            {responses
              .filter((r) => {
                if (responseFilter === "NEW") return r.responseStatus === "NEW";
                if (responseFilter === "ACTIONED") return r.responseStatus === "ACTIONED";
                if (responseFilter === "OPTOUT") return Boolean(r.optedOut);
                return true;
              })
              .map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm text-slate-900">{r.voterName}</span>
                      <span className="font-mono text-slate-500">{r.mobile}</span>
                      {r.optedOut && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                          OPTED OUT
                        </span>
                      )}
                      {channel === "AI_VOICE" && r.callDuration && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                          {r.callDuration} &bull; {r.dtmfKey}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-slate-800">{r.messageReceived}</p>
                    {channel === "AI_VOICE" && r.transcript && (
                      <p className="text-[11px] text-slate-500 italic">Transcript: {r.transcript}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setResponses((prev) =>
                          prev.map((item) =>
                            item.id === r.id ? { ...item, responseStatus: "ACTIONED" } : item
                          )
                        );
                        showToast("success", "Marked Supporter", `Tagged ${r.voterName} as Supporter.`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Tag className="w-3 h-3" /> Tag Supporter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        appendCandidateAuditEvent({
                          module: "Office & Issues",
                          action: "CREATE_TICKET_FROM_RESPONSE",
                          operationDescription: `Logged Grievance from ${channelLabel} reply (${r.voterName})`,
                          relatedRecord: `${r.voterName} (${r.mobile})`,
                          auditType: "OFFICE_GRIEVANCE",
                          details: r.messageReceived,
                          feedTag: "OFFICE",
                        });
                        showToast("success", "Ticket Created", `Opened Office Desk ticket for ${r.voterName}.`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertCircle className="w-3 h-3" /> Create Ticket
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
