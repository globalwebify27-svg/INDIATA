"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  BarChart3,
  Bot,
  Sparkles,
  Lock,
  CheckCircle2,
  Database,
  LayoutDashboard,
  PieChart,
  History,
  MapPin,
  ChevronRight,
  Target,
  TrendingUp,
  FileBarChart,
  Lightbulb,
  Plus,
  Trash2,
  AlertCircle,
  Loader2,
  Send,
  Home,
  FileSpreadsheet,
} from "lucide-react";
import { useToast, ToastType } from "@/context/toast-context";
import { useAuth } from "@/context/auth-context";

interface MetricItem {
  label: string;
  value: string;
  positive?: boolean;
}

interface TableData {
  heading: string;
  columns: string[];
  rows: string[][];
}

interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  timestamp: string;
  isSimulatedDemo?: boolean;
  dataSource?: string;
  scope?: string;
  text: string;
  metrics?: MetricItem[];
  tableData?: TableData;
  followUpActions?: string[];
}

interface CanvasPanel {
  id: string;
  title: string;
  dataset: string;
  type: string;
  metric: string;
  dimension: string;
  recordsCount: number;
}

export function PreviousElectionStrategyView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const { user } = useAuth();
  const ent = user?.featureEntitlements;
  const isModuleDisabledByAdmin = ent?.previousElectionStrategy === false;
  const isStrategicAiEnabled =
    ent?.aiMode?.enabled !== false && ent?.aiMode?.strategicAi !== false;

  const notify = (title: string, type: ToastType = "info") => {
    showToast(type, title);
  };

  const [isLocked, setIsLocked] = useState(false);
  const [view, setView] = useState<"LANDING" | "MANUAL" | "STRATEGIC_AI">("LANDING");
  const [selectedSource, setSelectedSource] = useState("HISTORICAL_ELECTIONS");
  const [selectedMetric, setSelectedMetric] = useState("Vote Share (%)");
  const [selectedDimension, setSelectedDimension] = useState("By Booth");
  const [subscriptionTier, setSubscriptionTier] = useState<1 | 2 | 3 | 4>(3);
  const [selectedScope, setSelectedScope] = useState("2019 Lok Sabha (General Polls)");
  const [selectedFormat, setSelectedFormat] = useState("BAR");

  const tierElectionScopes: Record<1 | 2 | 3 | 4, string[]> = {
    1: ["2024 Lok Sabha (General Polls)"],
    2: ["2024 Lok Sabha (General Polls)", "2023 Municipal By-Polls"],
    3: ["2024 Lok Sabha (General Polls)", "2019 Lok Sabha (General Polls)", "2019 Assembly Polls"],
    4: [
      "2024 Lok Sabha (General Polls)",
      "2019 Lok Sabha (General Polls)",
      "2014 Lok Sabha (General Polls)",
      "2009 Lok Sabha (General Polls)",
      "Multi-Year Cross Comparison (Full Archives)",
    ],
  };

  const tierNames: Record<1 | 2 | 3 | 4, string> = {
    1: "Tier 1: 2024 Only",
    2: "Tier 2: 2023–2024",
    3: "Tier 3: 2019–2024",
    4: "Tier 4: Full Archives",
  };

  const cycleTier = () => {
    const nextTier = ((subscriptionTier % 4) + 1) as 1 | 2 | 3 | 4;
    setSubscriptionTier(nextTier);
    const available = tierElectionScopes[nextTier];
    if (!available.includes(selectedScope)) {
      setSelectedScope(available[0] || "2024 Lok Sabha (General Polls)");
    }
    notify(`Switched plan entitlement to ${tierNames[nextTier]}`, "info");
  };

  const [panels, setPanels] = useState<CanvasPanel[]>([
    {
      id: "p-1",
      title: "Historical Party Vote Share Comparison (2014 vs 2019)",
      dataset: "Historical Elections",
      type: "BAR",
      metric: "Vote Share (%)",
      dimension: "By Election Year",
      recordsCount: 1035654,
    },
    {
      id: "p-2",
      title: "Booth Turnout Projection & Vulnerability Index",
      dataset: "Booth Records",
      type: "H_BAR",
      metric: "Turnout Rate (%)",
      dimension: "By Booth (#101 to #108)",
      recordsCount: 2045,
    },
    {
      id: "p-3",
      title: "Voter Age Bracket Demographics Breakdown",
      dataset: "Current Voter Database",
      type: "PIE",
      metric: "Elector Count",
      dimension: "Age Bracket (18-25, 26-35, 36-50, 50+)",
      recordsCount: 248650,
    },
  ]);

  const [savedDashboards] = useState([
    { id: "sb-1", name: "Constituency Historical Overview", panels: 3, date: "18-Apr-2024" },
    { id: "sb-2", name: "Booth Vulnerability & Swing Assessment", panels: 2, date: "16-Apr-2024" },
    { id: "sb-3", name: "Voter Demographic & Cadre Alignment", panels: 4, date: "12-Apr-2024" },
  ]);

  const [conversations] = useState([
    { id: "c-01", title: "Previous Election Comparison (2014 vs 2019)", category: "Comparison", dateGroup: "Today" },
    { id: "c-02", title: "Booth 101 to 108 Turnout Swing Analysis", category: "Booth Intelligence", dateGroup: "Today" },
    { id: "c-03", title: "Previous Campaign Strategy & Field Outcomes", category: "Strategy Review", dateGroup: "Yesterday" },
    { id: "c-04", title: "Overall Constituency Analysis & Operational Gaps", category: "Planning", dateGroup: "Previous 7 Days" },
    { id: "c-05", title: "Voter Age & Gender Demographic Breakdown", category: "Demographics", dateGroup: "Previous 30 Days" },
  ]);

  const [activeConversation, setActiveConversation] = useState("c-01");

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "demo-welcome",
      sender: "bot",
      timestamp: "10:00 AM",
      isSimulatedDemo: true,
      dataSource: "ECI Official Kasba Peth Archives (2014 & 2019)",
      scope: "215 - Kasba Peth Assembly Segment",
      text: "Namaskar! I am your Strategic AI Election Intelligence Assistant. I can analyze booth swing factors, historical party margins from 2009-2019, review documented campaign strategies, evaluate voter demographic distributions, and suggest evidence-based operational priorities.",
      metrics: [
        { label: "Total Historical Votes Polled", value: "10,35,654" },
        { label: "Winning Margin Lead", value: "+3,24,618", positive: true },
        { label: "Constituency Turnout", value: "49.8%" },
      ],
      tableData: {
        heading: "Illustrative Historical Election Comparison (2014 vs 2019)",
        columns: ["Metric", "2014 Lok Sabha", "2019 Lok Sabha", "Net Delta"],
        rows: [
          ["Total Recorded Votes", "9,94,210", "10,35,654", "+41,444"],
          ["BJP Votes Polled", "5,69,825", "6,32,835", "+63,010 (+11.1%)"],
          ["INC Votes Polled", "2,54,056", "3,08,217", "+54,161 (+21.3%)"],
          ["Winning Candidate Vote Share", "57.3%", "61.1%", "+3.8%"],
          ["Runner-Up Vote Share", "25.5%", "29.8%", "+4.3%"],
        ],
      },
      followUpActions: [
        "Analyze Booth 101 to 108 Swings",
        "Compare Party Vote Shares",
        "Review 2019 Campaign Strategies",
        "Generate Structured Strategy Brief",
      ],
    },
  ]);

  const [inputText, setInputText] = useState("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiLoadingStep, setAiLoadingStep] = useState("");

  const handleSendMessage = (msgText: string) => {
    if (!msgText.trim() || isLocked) return;
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: "user",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      text: msgText,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setIsAiLoading(true);
    setAiLoadingStep("Retrieving authorized election records & demographic matrices...");
    setTimeout(() => setAiLoadingStep("Cross-referencing historical booth swings and party trends..."), 400);

    setTimeout(() => {
      setIsAiLoading(false);
      const lower = msgText.toLowerCase();
      let botResponse: ChatMessage;

      if (lower.includes("booth") || lower.includes("swing")) {
        botResponse = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isSimulatedDemo: true,
          dataSource: "ECI Official Booth Level Roll Archives (2019)",
          scope: "Booths 101 to 108 (Kasba Peth)",
          text: "Here is the comparative booth performance analysis. Booths 101 and 103 showed positive swing (+4% to +5%), while Booth 102 saw a 3% consolidation drop.",
          metrics: [
            { label: "Booths Analyzed", value: "8 Booths" },
            { label: "Highest Lead Booth", value: "Booth #101 (+5.2%)", positive: true },
            { label: "Swing Opportunity", value: "Booth #102 (-3.1%)", positive: false },
          ],
          tableData: {
            heading: "Booth Performance Comparison Table",
            columns: ["Booth No", "Polling Station", "2014 Vote Share", "2019 Vote Share", "Net Shift"],
            rows: [
              ["Booth #101", "Navbharat High School, Room 1", "42.1%", "47.3%", "+5.2%"],
              ["Booth #102", "Ganesh Krupa Bldg, Room 2", "51.4%", "48.3%", "-3.1%"],
              ["Booth #103", "Swapnanagari Primary Hall", "39.0%", "43.2%", "+4.2%"],
              ["Booth #104", "Karve Nagar Samaj Mandir", "46.0%", "46.1%", "+0.1%"],
            ],
          },
          followUpActions: [
            "Inspect Booth #101 Demographics",
            "View Historical Turnout Trend",
            "Deep Dive Cross-Election Margins",
          ],
        };
      } else if (lower.includes("strategy") || lower.includes("plan")) {
        botResponse = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isSimulatedDemo: true,
          dataSource: "Candidate Strategic Archives & Field Surveys",
          scope: "Prabhaag 12 - Kothrud West",
          text: "Reviewing documented historical strategies: Morning voter slip distribution and proactive wheelchair assistance for senior citizens correlated with 8.4% higher turnout in residential society pockets.",
          tableData: {
            heading: "Historical Strategy Impact Assessment",
            columns: ["Strategy Initiative", "Target Segment", "Recorded Execution", "Measured Turnout Impact"],
            rows: [
              ["Early Morning Slip Shuttles", "Societies in Erandwane", "92% Slips Delivered", "+6.2% Early Turnout"],
              ["Basti Water Grievance Drive", "Paud Phata Slum Clusters", "34 Civic Complaints Fixed", "+4.8% Local Sentiment"],
              ["WhatsApp Audio Broadcast", "Women Beneficiaries", "15,000 Voice Blasts", "+3.1% Ladki Bahin Engagement"],
            ],
          },
          followUpActions: [
            "Open Strategy Documents",
            "Review Operational Priorities",
            "Compare Other Wards",
          ],
        };
      } else {
        botResponse = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isSimulatedDemo: true,
          dataSource: "Authorized Election & Demographic Repository",
          scope: "215 - Kasba Peth",
          text: `Based on your request "${msgText}", our strategic election intelligence engine synthesised relevant historical margins, turnout patterns, and voter classifications across the constituency.`,
          metrics: [
            { label: "Electorate Scope", value: "2,48,650" },
            { label: "Turnout Target 2024", value: "62.0%" },
            { label: "Historical Baseline", value: "49.8%" },
          ],
          followUpActions: ["Compare 2014 vs 2019", "Show Booth Breakdown", "Generate Analysis"],
        };
      }

      setMessages((prev) => [...prev, botResponse]);
    }, 900);
  };

  if (isLocked || isModuleDisabledByAdmin) {
    return (
      <div className="space-y-6 pb-16 animate-fade-in text-slate-800 dark:text-slate-100">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center max-w-2xl mx-auto shadow-sm space-y-5 my-8">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
              {ui("Module Locked • Subscription Required")}
            </span>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {ui("Previous Election & Strategy")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              {ui("Previous Election & Strategy is not included in your current subscription. Upgrade your candidate profile to unlock both")} <strong>{ui("Manual Mode")}</strong> {ui("(Power BI Analytics) and")} <strong>{ui("Strategic AI Mode")}</strong> {ui("(Conversational Election Intelligence).")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-left p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <span>{ui("Manual Mode (Data Studio)")}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-600" />
              <span>{ui("Strategic AI Mode Assistant")}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <span>{ui("Historical Booth Analysis")}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-purple-600" />
              <span>{ui("Documented Strategy Records")}</span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => setIsLocked(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 border hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {ui("Demo Unlock (Test View)")}
            </button>
            <button
              onClick={() => notify("Navigating to Subscription Plans module...", "info")}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition"
            >
              {ui("View Eligible Plans & Upgrade")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* Top Header Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {ui("Analytics & Strategy")}
            </span>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              {ui("Previous Election & Strategy")}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 ml-1">
              {tierNames[subscriptionTier]}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {ui("Previous Election & Strategy")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {ui("Candidate:")}{" "}
            <span className="font-bold text-slate-800 dark:text-slate-200">{ui("Anand Shinde")}</span>
            {" • "}
            {ui("Constituency:")}{" "}
            <span className="font-bold text-blue-600 dark:text-blue-400">{ui("215 - Kasba Peth")}</span>
            {" • "}
            {ui("Data Updated: 18-Apr-2024")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {view !== "LANDING" && (
            <button
              onClick={() => setView("LANDING")}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5"
            >
              <Home className="w-3.5 h-3.5" />
              <span>{ui("Module Home")}</span>
            </button>
          )}
          <button
            onClick={cycleTier}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition"
            title={ui("Cycle Active Subscription Plan Tier (Tier 1: 2024 only, Tier 4: Full Archives)")}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{ui("Tier")} {subscriptionTier}</span>
          </button>
          <button
            onClick={() => setIsLocked(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:white border border-slate-200 dark:border-slate-700 transition"
            title={ui("Simulate locked subscription state")}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{ui("Lock Test")}</span>
          </button>
        </div>
      </div>

      {/* VIEW: LANDING */}
      {view === "LANDING" && (
        <div className="space-y-6 animate-fade-in">
          {/* Mode 1 & Mode 2 Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Mode 1: Manual Mode – Election Analytics */}
            <div
              onClick={() => setView("MANUAL")}
              className="cursor-pointer p-6 rounded-3xl bg-gradient-to-br from-blue-900 via-slate-900 to-slate-950 text-white shadow-md border border-blue-500/30 hover:border-blue-400 transition flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-white/10 text-blue-300 flex items-center justify-center border border-white/20">
                    <BarChart3 className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-200 border border-blue-400/30">
                    {ui("Mode 1 • Power BI Visual Workspace")}
                  </span>
                </div>
                <h2 className="text-xl font-black tracking-tight">
                  {ui("Manual Mode – Election Analytics")}
                </h2>
                <p className="text-xs text-blue-200/90 mt-1 leading-relaxed">
                  {ui("“Explore all available historical election data, voter information, booth records and other authorized datasets. Build your own dashboards, charts, comparisons and reports.”")}
                </p>

                <div className="grid grid-cols-2 gap-2 mt-4 text-[11px] font-semibold text-blue-100">
                  <div className="flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Complete Data Explorer")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <LayoutDashboard className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Interactive Dashboards")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <PieChart className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Custom Charts & Graphs")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Historical Election Comparisons")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Booth & Locality Analysis")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400" />
                    <span>{ui("Historical Data Tables")}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-blue-300 group-hover:text-white transition">
                  {ui("Open Manual Mode")}
                </span>
                <ChevronRight className="w-4 h-4 text-blue-300 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>

            {/* Mode 2: Strategic AI – Election Intelligence Assistant */}
            {isStrategicAiEnabled ? (
              <div
                onClick={() => setView("STRATEGIC_AI")}
                className="cursor-pointer p-6 rounded-3xl bg-gradient-to-br from-purple-900 via-indigo-950 to-slate-900 text-white shadow-md border border-purple-500/30 hover:border-purple-400 transition flex flex-col justify-between group"
              >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-white/10 text-purple-300 flex items-center justify-center border border-white/20">
                    <Bot className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-400/30">
                    {ui("Mode 2 • Dedicated AI Assistant")}
                  </span>
                </div>
                <h2 className="text-xl font-black tracking-tight">
                  {ui("Strategic AI – Election Intelligence Assistant")}
                </h2>
                <p className="text-xs text-purple-200/90 mt-1 leading-relaxed">
                  {ui("“Explore your constituency's historical election performance through a dedicated AI assistant. Ask questions, understand previous election outcomes, review documented strategies and receive evidence-based analytical insights.”")}
                </p>

                <div className="grid grid-cols-2 gap-2 mt-4 text-[11px] font-semibold text-purple-100">
                  <div className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("Historical Election Analysis")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("Previous Strategy Analysis")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("Booth Performance Insights")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("Election Trend Analysis")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <FileBarChart className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("AI-Generated Analytical Reports")}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ui("Strategic Planning Support")}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs font-bold text-purple-300 group-hover:text-white transition">
                  {ui("Open Strategic AI")}
                </span>
                <ChevronRight className="w-4 h-4 text-purple-300 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
            ) : (
              <div className="p-6 rounded-3xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-center items-center text-center space-y-2">
                <Lock className="w-6 h-6 text-slate-400" />
                <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {ui("Strategic AI Mode Disabled")}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  {ui("Strategic AI has been disabled in your workspace feature entitlements. Manual analytics mode remains available.")}
                </p>
              </div>
            )}
          </div>

          {/* Authorized Data Availability Overview */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {ui("Authorized Data Availability Overview")}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  {ui("Historical Elections")}
                </span>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {ui("3 Available")}
                </div>
                <span className="text-[10px] text-slate-500">2009, 2014, 2019</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-blue-600 block">
                  {ui("Historical Booths")}
                </span>
                <div className="text-lg font-black text-blue-600 mt-0.5">{ui("2,045 Records")}</div>
                <span className="text-[10px] text-slate-500">{ui("With Turnout Matrix")}</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-purple-600 block">
                  {ui("Current Voter Records")}
                </span>
                <div className="text-lg font-black text-purple-600 mt-0.5">{ui("2,48,650 Roll")}</div>
                <span className="text-[10px] text-slate-500">{ui("Kasba Peth Baseline")}</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  {ui("Candidate & Parties")}
                </span>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  {ui("42 Candidates")}
                </div>
                <span className="text-[10px] text-slate-500">{ui("8 Recognized Parties")}</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-amber-600 block">
                  {ui("Strategy Documents")}
                </span>
                <div className="text-lg font-black text-amber-600 mt-0.5">{ui("3 Dossiers")}</div>
                <span className="text-[10px] text-slate-500">{ui("Documented Outcomes")}</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase font-bold text-blue-600 block">
                  {ui("Field Ops & Cadre")}
                </span>
                <div className="text-lg font-black text-blue-600 mt-0.5">{ui("4,850 Workers")}</div>
                <span className="text-[10px] text-slate-500">{ui("Survey History")}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: MANUAL MODE (POWER BI VISUAL WORKSPACE) */}
      {view === "MANUAL" && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col md:flex-row h-[82vh] animate-fade-in">
          {/* Left Sidebar */}
          <div className="w-full md:w-72 bg-slate-50 dark:bg-slate-950/70 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between shrink-0 overflow-y-auto scrollbar-thin">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 dark:text-white">
                  <Database className="w-4 h-4 text-blue-600" />
                  <span>{ui("Available Data Explorer")}</span>
                </div>
                <span className="text-[10px] text-slate-400">{ui("5 Repositories")}</span>
              </div>

              <div className="space-y-2">
                {[
                  {
                    id: "HISTORICAL_ELECTIONS",
                    title: "Historical Election Database",
                    desc: "2009, 2014, 2019 Results, Margins, Votes Polled & Turnouts",
                  },
                  {
                    id: "VOTERS",
                    title: "Current Voter Database",
                    desc: "2,48,650 Electors, Age, Gender, Caste, Occupation, Visited",
                  },
                  {
                    id: "BOOTHS",
                    title: "Booth & Geographic Data",
                    desc: "2,045 Polling Booths, Stations, Polygons & Vulnerability",
                  },
                  {
                    id: "FIELD_OPS",
                    title: "User & Field Operations",
                    desc: "4,850 Karyakartas, Survey Activity, Slip Deliveries",
                  },
                  {
                    id: "STRATEGY",
                    title: "Campaign & Strategy Records",
                    desc: "Archived Strategies, Padayatra Logs & Outcome Evidence",
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedSource(item.id)}
                    className={`cursor-pointer p-3 rounded-xl border text-xs transition ${
                      selectedSource === item.id
                        ? "bg-blue-50 dark:bg-blue-950/60 border-blue-400 font-bold text-blue-900 dark:text-blue-200"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="font-bold">{ui(item.title)}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                      {ui(item.desc)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {ui("Saved Dashboards")}
                </span>
                {savedDashboards.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => notify(`Restored "${item.name}" with latest permitted records.`, "success")}
                    className="cursor-pointer p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between hover:border-blue-400 transition"
                  >
                    <span className="truncate font-medium">{item.name}</span>
                    <span className="text-[9px] text-slate-400 shrink-0">{item.panels} {ui("panels")}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-2.5 bg-blue-50/60 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-900 text-[10px] text-blue-900 dark:text-blue-200 mt-4">
              <span className="font-bold block">{ui("Power BI Mode Active")}</span>
              <span>{ui("All datasets bound to 215 - Kasba Peth scope.")}</span>
            </div>
          </div>

          {/* Right Main Canvas */}
          <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-slate-900">
            {/* Top Toolbar */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white">
                    {ui("Manual Analysis Builder")}
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    {ui("Source:")} <span className="font-bold text-blue-600">{selectedSource}</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const newP: CanvasPanel = {
                        id: `p-${Date.now()}`,
                        title: `${selectedMetric} ${selectedDimension} (${selectedSource})`,
                        dataset: selectedSource,
                        type: selectedFormat,
                        metric: selectedMetric,
                        dimension: selectedDimension,
                        recordsCount: 2045,
                      };
                      setPanels((prev) => [newP, ...prev]);
                      notify(`Added "${newP.title}" to Dashboard Canvas.`, "success");
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{ui("Add Panel to Canvas")}</span>
                  </button>
                </div>
              </div>

              {/* Selectors Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {ui("Target Metric")}
                  </label>
                  <select
                    value={selectedMetric}
                    onChange={(e) => setSelectedMetric(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    <option value={"Vote Share (%)"}>{ui("Vote Share (%)")}</option>
                    <option value={"Total Votes Polled"}>{ui("Total Votes Polled")}</option>
                    <option value={"Winning Margin"}>{ui("Winning Margin")}</option>
                    <option value={"Turnout Rate (%)"}>{ui("Turnout Rate (%)")}</option>
                    <option value={"Voter Demographics Count"}>{ui("Voter Demographics Count")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {ui("Dimension Grouping")}
                  </label>
                  <select
                    value={selectedDimension}
                    onChange={(e) => setSelectedDimension(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    <option value={"By Booth (#101 to #108)"}>{ui("By Booth (#101 to #108)")}</option>
                    <option value={"By Assembly Ward"}>{ui("By Assembly Ward")}</option>
                    <option value={"By Political Party"}>{ui("By Political Party")}</option>
                    <option value={"By Election Year"}>{ui("By Election Year")}</option>
                    <option value={"By Age Bracket"}>{ui("By Age Bracket")}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {ui("Historical Scope (")}{tierNames[subscriptionTier]})
                  </label>
                  <select
                    value={selectedScope}
                    onChange={(e) => setSelectedScope(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    {tierElectionScopes[subscriptionTier].map((scope) => (
                      <option key={scope} value={scope}>
                        {scope}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                    {ui("Visualization Format")}
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      { id: "BAR", label: "Bar" },
                      { id: "H_BAR", label: "Horiz" },
                      { id: "PIE", label: "Pie" },
                      { id: "LINE", label: "Trend" },
                      { id: "TABLE", label: "Table" },
                    ].map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSelectedFormat(item.id)}
                        className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition ${
                          selectedFormat === item.id
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300"
                        }`}
                      >
                        {ui(item.label)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Dashboard Panels Canvas */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{ui("Dashboard Canvas (")}{panels.length} {ui("Active Panels)")}</span>
                <span>{ui("Click panel controls to switch chart types, drill down, or reorder.")}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {panels.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {p.dataset}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setPanels((prev) => prev.filter((item) => item.id !== p.id))}
                            className="p-1 text-slate-400 hover:text-rose-600 transition"
                            title={ui("Remove Panel")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h4 className="font-bold text-xs text-slate-900 dark:text-white mb-1">
                        {p.title}
                      </h4>
                      <p className="text-[10px] text-slate-400 mb-3">
                        {p.metric} • {p.dimension}
                      </p>

                      <div className="space-y-2 py-2">
                        {[
                          { label: "BJP (Girish Bapat)", val: 61.1, text: "61.1% (6.32L votes)", color: "bg-blue-600" },
                          { label: "INC (Mohan Joshi)", val: 29.8, text: "29.8% (3.08L votes)", color: "bg-blue-400" },
                          { label: "VBA (Anil Jadhav)", val: 6.2, text: "6.2% (64k votes)", color: "bg-purple-600" },
                        ].map((candidate, idx) => (
                          <div key={idx} className="space-y-0.5 text-[11px]">
                            <div className="flex justify-between">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {ui(candidate.label)}
                              </span>
                              <span className="font-bold">{ui(candidate.text)}</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div
                                className={`${candidate.color} h-full`}
                                style={{ width: `${candidate.val}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{p.recordsCount.toLocaleString()} {ui("Records Analyzed")}</span>
                      <button
                        onClick={() => notify(`Opened drill-down table for ${p.title}`, "info")}
                        className="font-bold text-blue-600 hover:underline"
                      >
                        {ui("Drill Down")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: STRATEGIC AI ASSISTANT */}
      {view === "STRATEGIC_AI" && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col md:flex-row h-[82vh] animate-fade-in">
          {/* Left History Drawer */}
          <div className="w-full md:w-68 bg-slate-50 dark:bg-slate-950/70 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between shrink-0">
            <div className="space-y-3">
              <button
                onClick={() => {
                  setMessages([]);
                  notify("Started fresh strategic AI inquiry.", "info");
                }}
                className="w-full py-2 px-3 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 shadow-xs flex items-center justify-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{ui("New Strategy Inquiry")}</span>
              </button>

              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider px-1">
                {ui("Strategy Conversation History")}
              </div>

              <div className="space-y-1 overflow-y-auto max-h-[52vh] scrollbar-thin">
                {conversations.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setActiveConversation(item.id)}
                    className={`cursor-pointer p-2 rounded-xl text-xs transition ${
                      activeConversation === item.id
                        ? "bg-purple-100 dark:bg-purple-950/60 font-bold text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-800"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="truncate">{item.title}</div>
                    <div className="text-[9px] text-slate-400 flex items-center justify-between mt-0.5">
                      <span>{item.category}</span>
                      <span>{item.dateGroup}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] space-y-1 mt-4">
              <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Database className="w-3 h-3 text-purple-600" />
                <span>{ui("Strategy AI Context")}</span>
              </div>
              <p className="text-slate-500 leading-tight">
                {ui("Authorized: Kasba Peth | 2009-2019 Polls | Current Voter Roll | Past Strategy Records")}
              </p>
            </div>
          </div>

          {/* Right Assistant Thread */}
          <div className="flex-1 flex flex-col justify-between overflow-hidden bg-white dark:bg-slate-900">
            {/* Top Assistant Header */}
            <div className="p-3.5 px-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-purple-600" />
                  {ui("Strategic AI – Election Intelligence Assistant")}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200">
                  {ui("Illustrative Demo Data Active")}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {ui("Context: Authorized Kasba Peth Repositories")}
              </span>
            </div>

            {/* Chat Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {messages.length === 0 ? (
                <div className="max-w-2xl mx-auto py-8 text-center space-y-5">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-slate-900 dark:text-white">
                      {ui("“Your Election Intelligence Assistant”")}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl mx-auto">
                      {ui("Explore historical election records, understand booth performance, compare candidates and parties, and review previous campaign strategies. Ask a question and receive clear, data-supported analysis.")}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                    {[
                      { cat: "Historical Comparison", q: "Compare the previous two elections in my constituency.", mr: "माझ्या मतदारसंघातील मागील दोन निवडणुकांची तुलना करा." },
                      { cat: "Booth Vulnerability", q: "Identify swing booths where victory margin was under 500 votes.", mr: "५०० पेक्षा कमी मताधिक्य असलेले स्विंग बूथ दाखवा." },
                      { cat: "Turnout Optimization", q: "Analyze morning vs afternoon turnout trends across booths.", mr: "सकाळच्या विरूद्ध दुपारच्या मतदानाच्या टक्केवारीचे विश्लेषण करा." },
                      { cat: "Strategy Intelligence", q: "What strategies and campaign activities were documented in the previous election?", mr: "मागील निवडणुकीत कोणत्या प्रचार रणनीतींची नोंद होती?" },
                      { cat: "Constituency Overview", q: "Prepare an overall historical analysis for my constituency.", mr: "मतदारसंघाचा सर्वांगीण ऐतिहासिक विश्लेषण अहवाल तयार करा." },
                      { cat: "Voter Demographics", q: "Show voter distribution by age and gender across booths.", mr: "वय आणि लिंगानुसार मतदारांचे बूथनिहाय वितरण दाखवा." },
                    ].map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => handleSendMessage(item.q)}
                        className="cursor-pointer p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-purple-400 bg-slate-50 dark:bg-slate-800/40 transition space-y-0.5"
                      >
                        <span className="text-[9px] uppercase font-bold text-purple-600 block">
                          {ui(item.cat)}
                        </span>
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {ui("“")}{ui(item.q)}{ui("”")}
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          {ui("“")}{item.mr}{ui("”")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"} space-y-1.5`}
                  >
                    <div
                      className={`max-w-2xl p-4 rounded-2xl text-xs leading-relaxed ${
                        msg.sender === "user"
                          ? "bg-blue-600 text-white rounded-br-xs"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-xs border border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {msg.isSimulatedDemo && (
                        <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-md mb-2 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          <span>{ui("Illustrative Demo Data – Not Actual Election Results")}</span>
                        </div>
                      )}

                      <p className="font-medium">{msg.text}</p>

                      {msg.metrics && (
                        <div className="grid grid-cols-3 gap-2 my-3">
                          {msg.metrics.map((m, idx) => (
                            <div
                              key={idx}
                              className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-center"
                            >
                              <span className="text-[9px] uppercase font-bold text-slate-400 block">
                                {m.label}
                              </span>
                              <span className="font-bold text-xs text-slate-900 dark:text-white">
                                {m.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.tableData && (
                        <div className="my-3 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                          <div className="p-2 px-3 bg-slate-100 dark:bg-slate-800 font-bold text-[10px] uppercase text-slate-600 dark:text-slate-300">
                            {msg.tableData.heading}
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-[11px]">
                              <thead>
                                <tr className="border-b border-slate-200 dark:border-slate-700 text-[10px] text-slate-400">
                                  {msg.tableData.columns.map((c, idx) => (
                                    <th key={idx} className="py-1.5 px-2.5">
                                      {c}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {msg.tableData.rows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((cell, cIdx) => (
                                      <td key={cIdx} className="py-1.5 px-2.5 font-medium">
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

                      {msg.followUpActions && (
                        <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-wrap gap-1.5">
                          {msg.followUpActions.map((act, idx) => (
                            <button
                              key={idx}
                              onClick={() => handleSendMessage(act)}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900 transition"
                            >
                              {act}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 px-1">{msg.timestamp}</span>
                  </div>
                ))
              )}

              {isAiLoading && (
                <div className="flex items-center gap-2 text-xs text-purple-600 font-medium animate-pulse">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{aiLoadingStep}</span>
                </div>
              )}
            </div>

            {/* Suggested Prompts Quick Bar */}
            <div className="px-3 pt-2 pb-1 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center gap-1.5 overflow-x-auto text-[11px] scrollbar-none">
              <span className="font-bold text-[10px] uppercase text-purple-600 dark:text-purple-400 shrink-0 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> {ui("Suggested:")}
              </span>
              {[
                "Identify swing booths with under 500 victory margin",
                "Compare 2014 vs 2019 party vote share in Kasba Peth",
                "Analyze voter distribution by age and gender across booths",
                "Suggest karyakarta allocation for low-turnout morning booths",
                "Review documented outreach strategies from previous election",
              ].map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(p)}
                  className="px-2.5 py-1 rounded-full whitespace-nowrap bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-purple-400 hover:text-purple-600 dark:hover:text-purple-400 transition text-[10px] font-medium text-slate-700 dark:text-slate-300 shrink-0"
                >
                  {ui("“")}{ui(p)}{ui("”")}
                </button>
              ))}
            </div>

            {/* Bottom Prompt Box */}
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900">
              <div className="relative flex items-center">
                <textarea
                  rows={2}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage(inputText);
                    }
                  }}
                  placeholder={ui("Ask Strategic AI about historical election margins, booth swings, voter demographics, or past campaign strategies... (Shift+Enter for newline)")}
                  className="w-full p-3 pr-28 rounded-2xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
                <button
                  disabled={!inputText.trim() || isAiLoading}
                  onClick={() => handleSendMessage(inputText)}
                  className="absolute right-3 px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-40 transition shadow-sm flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{ui("Ask AI")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default PreviousElectionStrategyView;
