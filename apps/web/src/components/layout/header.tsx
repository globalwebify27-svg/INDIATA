"use client";

import { useUiText } from "@/context/app-language";
import { LanguageSwitcher } from "@/context/app-language";
import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Menu,
  Search,
  MapPin,
  Sparkles,
  Bell,
  Sun,
  Moon,
  Building,
  Settings,
  LogOut,
  ChevronDown,
  ChevronRight,
  Check,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { useToast } from "@/context/toast-context";
import { GlobalAiModeModal } from "@/components/candidate/global-ai-mode-modal";

export interface HeaderProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
}

const CONSTITUENCIES = [
  { id: "pune-pc", name: "34 - Pune Parliamentary Constituency", type: "Lok Sabha" },
  { id: "kothrud-ac", name: "214 - Kothrud Assembly Segment", type: "Vidhan Sabha" },
  { id: "shivajinagar-ac", name: "215 - Shivajinagar Assembly Segment", type: "Vidhan Sabha" },
];

export function Header({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
}: HeaderProps) {
  const ui = useUiText("nav");
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResultsOpen, setSearchResultsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationTab, setNotificationTab] = useState<"alerts" | "directives">("alerts");
  const [showDirectiveModal, setShowDirectiveModal] = useState(false);
  const [directiveScope, setDirectiveScope] = useState<"bulk" | "targeted">("bulk");
  const [selectedKaryakarta, setSelectedKaryakarta] = useState("k-1");
  const [directiveTitle, setDirectiveTitle] = useState("");
  const [directiveBody, setDirectiveBody] = useState("");
  const [directiveUrgency, setDirectiveUrgency] = useState<"NORMAL" | "URGENT" | "FLASH">("NORMAL");

  const FIELD_KARYAKARTAS = [
    { id: "k-1", name: "Pooja Santosh Jagtap", booth: "Booth #101", ward: "Ward 12", phone: "+91 98901 22334" },
    { id: "k-2", name: "Ganesh P. Bhosale", booth: "Booth #102", ward: "Ward 12", phone: "+91 97654 00987" },
    { id: "k-3", name: "Vikas M. Jadhav", booth: "Booth #104", ward: "Ward 14", phone: "+91 98220 77123" },
    { id: "k-4", name: "Nitin R. Jagtap", booth: "Booth #106", ward: "Ward 9", phone: "+91 98900 44551" },
    { id: "k-5", name: "Sneha K. Deshmukh", booth: "Booth #108", ward: "Ward 14", phone: "+91 99221 66554" },
  ];

  const [sentDirectives, setSentDirectives] = useState([
    {
      id: "DIR-104",
      title: "Morning Voter Slip Distribution Wave",
      body: "Ensure 100% voter slip distribution across Booths 101-105 before 11:00 AM.",
      scope: "Bulk Broadcast (All Karyakartas)",
      urgency: "URGENT",
      sentAt: "10m ago",
    },
    {
      id: "DIR-103",
      title: "Verify Dahanukar Colony Voter Grievances",
      body: "Follow up with affected families on municipal water issue resolution status.",
      scope: "Targeted: Pooja Santosh Jagtap",
      urgency: "NORMAL",
      sentAt: "1h ago",
    },
  ]);

  const handleSendDirective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveTitle.trim() || !directiveBody.trim()) {
      showToast("error", ui("Missing Information"), ui("Please enter a directive title and message body."));
      return;
    }
    const targetWorker = FIELD_KARYAKARTAS.find((k) => k.id === selectedKaryakarta);
    const targetLabel = directiveScope === "bulk" ? "All Active Karyakartas" : targetWorker?.name || "Selected Karyakarta";

    const newDir = {
      id: `DIR-${Math.floor(100 + Math.random() * 900)}`,
      title: directiveTitle.trim(),
      body: directiveBody.trim(),
      scope: directiveScope === "bulk" ? "Bulk Broadcast" : `Targeted: ${targetLabel}`,
      urgency: directiveUrgency,
      sentAt: "Just now",
    };
    setSentDirectives((prev) => [newDir, ...prev]);
    showToast("success", ui("Directive Dispatched"), ui("Push notification dispatched to") + " " + String(targetLabel) + ".");
    setShowDirectiveModal(false);
    setDirectiveTitle("");
    setDirectiveBody("");
    setNotificationTab("directives");
  };
  const [constituencyDropdownOpen, setConstituencyDropdownOpen] = useState(false);
  const [selectedConstituency, setSelectedConstituency] = useState(
    user?.constituencyName || "34 - Pune Parliamentary Constituency"
  );
  const [globalAiOpen, setGlobalAiOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const constituencyRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
      if (constituencyRef.current && !constituencyRef.current.contains(target)) {
        setConstituencyDropdownOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchResultsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchResultsOpen(false);
    showToast(
      "info",
      ui("Voter Registry Search"),
      ui("Filtering electors for: \"") + String(searchQuery) + "\"",
    );
  };

  const handleToggle = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      onOpenMobile();
    } else {
      onToggleCollapse();
    }
  };

  const candidateInitials = user?.name
    ? user.name
        .split(" ")
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "VP";

  return (
    <>
      <header
        className={`h-[68px] bg-white/95 dark:bg-[#0B101A]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-[#29364A] px-4 sm:px-6 flex items-center justify-between fixed top-0 right-0 z-30 shadow-premium-xs select-none gap-3 transition-all duration-200 ease-in-out ${
          collapsed ? "left-0 md:left-20" : "left-0 md:left-64"
        }`}
      >
        {/* LEFT: Sidebar Toggle + Constituency Pill + War Room Live */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleToggle}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#151E2D] transition-colors shrink-0"
            aria-label={collapsed ? ui("Expand navigation") : ui("Collapse navigation")}
            title={collapsed ? ui("Expand sidebar") : ui("Collapse sidebar")}
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Vertical Divider */}
          <div className="h-6 w-px bg-slate-200 dark:bg-[#29364A] hidden sm:block" />

          {/* Constituency Context Selector Pill */}
          <div className="relative" ref={constituencyRef}>
            <button
              type="button"
              onClick={() => setConstituencyDropdownOpen(!constituencyDropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#151E2D] hover:bg-slate-100 dark:hover:bg-[#1B2638] text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-[#6256D9]" />
              <span className="truncate max-w-[140px] sm:max-w-[210px]">
                {selectedConstituency}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {constituencyDropdownOpen && (
              <div className="absolute left-0 mt-2 w-72 bg-white dark:bg-[#151E2D] rounded-xl shadow-xl border border-slate-200 dark:border-[#29364A] p-2 z-50 animate-scale-up">
                <div className="px-2 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  {ui("Select Active Constituency")}
                </div>
                <div className="space-y-1">
                  {CONSTITUENCIES.map((c) => {
                    const isCurrent = selectedConstituency.includes(c.name.split(" ")[2] || "");
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedConstituency(c.name);
                          setConstituencyDropdownOpen(false);
                          showToast("info", ui("Active Constituency"), ui("Switched focus to") + " " + String(c.name));
                        }}
                        className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-brand-50 hover:text-brand-700 font-medium flex items-center justify-between transition-colors"
                      >
                        <span>{c.name} ({ui(c.type)})</span>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-brand-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* War Room Live Pulsing Indicator */}
          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[11px] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#6256D9] animate-pulse" />
            <span>{ui("War Room Live")}</span>
          </div>
        </div>

        {/* CENTER: Global Search */}
        <div ref={searchRef} className="flex-1 max-w-lg mx-2 sm:mx-6 relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={ui("Global search: voter, EPIC ID, Ctrl K")}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchResultsOpen(true);
              }}
              onFocus={() => setSearchResultsOpen(true)}
              className="w-full pl-10 pr-8 py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white text-xs text-slate-800 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition-all placeholder:text-slate-400 dark:bg-[#151E2D] dark:text-[#F8FAFC] dark:border-[#29364A] dark:placeholder-[#64748B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchResultsOpen(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          {/* Quick Search Results Overlay */}
          {searchResultsOpen && searchQuery.trim().length > 1 && (
            <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-96 overflow-y-auto z-50 p-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex justify-between">
                <span>{ui("Matching Elector Records")}</span>
                <span>{ui("Press ESC to dismiss")}</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <Link
                  href={`/candidate/voters?search=${encodeURIComponent(searchQuery)}`}
                  onClick={() => setSearchResultsOpen(false)}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between group transition-colors block"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-50 text-[#6256D9] uppercase">
                        {ui("EPIC SEARCH")}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-brand-600">
                        {ui("View all voter entries matching \"")}{searchQuery}&quot;
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {ui("Search across 2,045 Polling Stations & 21.54 L Electors")}
                    </p>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-brand-600 transition-colors" />
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: AI Mode + Notifications + Theme + Profile */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <LanguageSwitcher />
          {/* AI Mode Gradient Action Button */}
          {user?.featureEntitlements?.aiMode?.enabled !== false &&
            user?.featureEntitlements?.aiMode?.headerAiMode !== false && (
              <button
                type="button"
                onClick={() => setGlobalAiOpen(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold shadow-xs transition-all bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:opacity-95 cursor-pointer"
                title={ui("Open INDIATA Global AI Mode")}
              >
                <Sparkles className="w-4 h-4 text-amber-300 animate-pulse shrink-0" />
                <span className="hidden sm:inline">{ui("AI Mode")}</span>
              </button>
            )}

          {/* Translucent Divider */}
          <div className="h-6 w-px bg-slate-200 dark:bg-[#29364A] hidden sm:block" />

          {/* Notifications Dropdown (Section 11 Custom Push Messaging) */}
          <div className="relative" ref={notificationsRef}>
            <button
              type="button"
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="p-2 text-slate-600 dark:text-white hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#243247] rounded-xl transition-colors relative cursor-pointer"
              title={ui("System Notifications & Field Directives")}
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0B101A]" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-88 sm:w-96 bg-white dark:bg-[#151E2D] rounded-2xl shadow-xl border border-slate-200 dark:border-[#29364A] overflow-hidden z-50">
                {/* Header with Compose Directive Button */}
                <div className="px-4 py-3 border-b border-slate-100 dark:border-[#29364A] flex items-center justify-between bg-slate-50 dark:bg-[#1B2638]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-800 dark:text-[#F8FAFC]">
                      {ui("Notifications & Directives")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      setShowDirectiveModal(true);
                    }}
                    className="text-[11px] font-bold text-white bg-[#6256D9] hover:bg-[#5044BF] dark:bg-[#5848E5] dark:hover:bg-[#6D5DF0] px-2.5 py-1 rounded-lg transition-colors cursor-pointer shadow-xs"
                  >
                    {ui("+ Compose Directive")}
                  </button>
                </div>

                {/* Sub-tabs */}
                <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setNotificationTab("alerts")}
                    className={`flex-1 py-2 text-center transition-colors border-b-2 ${
                      notificationTab === "alerts"
                        ? "border-[#6256D9] text-[#6256D9]"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {ui("System Alerts (2)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotificationTab("directives")}
                    className={`flex-1 py-2 text-center transition-colors border-b-2 ${
                      notificationTab === "directives"
                        ? "border-[#6256D9] text-[#6256D9]"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {ui("Sent Directives (")}{sentDirectives.length})
                  </button>
                </div>

                {/* List Container */}
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {notificationTab === "alerts" ? (
                    <>
                      <div className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                        <div className="flex items-center justify-between">
                          <p className="font-semibold text-slate-800 dark:text-slate-100">
                            {ui("3 Critical Focus Booths Require Slip Surge")}
                          </p>
                          <span className="text-[10px] bg-rose-50 text-rose-600 font-bold px-1.5 py-0.5 rounded">{ui("Urgent")}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {ui("Booth #103 & #108 are under 50% distribution.")}
                        </p>
                        <span className="text-[10px] text-slate-400 mt-1 block">{ui("5m ago")}</span>
                      </div>
                      <div className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {ui("ECI Draft Roll Batch #4029 Synced")}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {ui("1,420 records processed across 8 wards.")}
                        </p>
                        <span className="text-[10px] text-slate-400 mt-1 block">{ui("22m ago")}</span>
                      </div>
                    </>
                  ) : (
                    sentDirectives.map((dir) => (
                      <div key={dir.id} className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 dark:text-slate-100">{dir.title}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                            dir.urgency === "FLASH" ? "bg-red-50 text-red-600 dark:bg-red-950/40" :
                            dir.urgency === "URGENT" ? "bg-amber-50 text-amber-600 dark:bg-amber-950/40" :
                            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}>{dir.urgency}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{dir.body}</p>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                          <span className="font-medium text-[#6256D9]">{dir.scope}</span>
                          <span>{dir.sentAt}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-xl text-slate-600 dark:text-white hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#243247] transition-colors cursor-pointer"
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          aria-label={ui("Toggle theme")}
        >
          {theme === "dark" ? (
            <Sun className="w-4.5 h-4.5 text-amber-400" />
          ) : (
            <Moon className="w-4.5 h-4.5" />
          )}
        </button>

        {/* User Profile Avatar Dropdown */}
        <div className="relative pl-1 border-l border-slate-200 dark:border-[#29364A]" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-[#151E2D] transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#1D61E0] text-white font-bold flex items-center justify-center text-xs shadow-sm shrink-0">
              {candidateInitials}
            </div>

            <div className="text-left hidden md:block leading-tight max-w-[120px]">
              <div className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC] truncate">
                {user?.name || ui("Adv. Vikram Patil")}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-[#94A3B8] truncate">
                {ui("Candidate Admin")}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xl py-2 z-50">
              <div className="px-4 py-2 border-b border-slate-100 dark:border-[#29364A]">
                <p className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">
                  {user?.name || ui("Adv. Vikram Patil")}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate mt-0.5">
                  {user?.email || ui("candidate@indiata.in")}
                </p>
                <span className="inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-bold bg-brand-50 text-brand-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {ui("Candidate Admin • 34 Pune PC")}
                </span>
              </div>

              <div className="py-1">
                <Link
                  href="/candidate/settings"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Building className="w-4 h-4 text-slate-400" />
                  <span>{ui("Constituency War Room")}</span>
                </Link>

                <Link
                  href="/candidate/settings"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Settings className="w-4 h-4 text-slate-400" />
                  <span>{ui("Portal Settings")}</span>
                </Link>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{ui("Sign Out")}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      </header>

      {/* SECTION 11: COMPOSE DIRECTIVE MODAL */}
      {showDirectiveModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#12131A] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-scale-up">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-violet-50 text-[#6256D9] dark:bg-violet-950/40 dark:text-violet-300 flex items-center justify-center font-bold">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ui("Compose Karyakarta Directive")}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {ui("Dispatch real-time push instructions to on-ground campaign cadre")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDirectiveModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSendDirective} className="p-4 sm:p-5 space-y-4 text-xs">
              {/* Delivery Scope Toggle */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {ui("Delivery Scope")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDirectiveScope("bulk")}
                    className={`py-2 px-3 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                      directiveScope === "bulk"
                        ? "bg-[#6256D9] text-white border-[#6256D9] shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {ui("Bulk Broadcast (All Workers)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectiveScope("targeted")}
                    className={`py-2 px-3 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                      directiveScope === "targeted"
                        ? "bg-[#6256D9] text-white border-[#6256D9] shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {ui("Targeted 1-to-1 Dispatch")}
                  </button>
                </div>
              </div>

              {/* Targeted Worker Picker */}
              {directiveScope === "targeted" && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {ui("Select Target Karyakarta")}
                  </label>
                  <select
                    value={selectedKaryakarta}
                    onChange={(e) => setSelectedKaryakarta(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                  >
                    {FIELD_KARYAKARTAS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name} ({k.booth} • {k.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Urgency Level */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {ui("Urgency / Priority")}
                </label>
                <div className="flex items-center gap-2">
                  {(["NORMAL", "URGENT", "FLASH"] as const).map((urg) => (
                    <button
                      key={urg}
                      type="button"
                      onClick={() => setDirectiveUrgency(urg)}
                      className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-center border text-[11px] transition-all cursor-pointer ${
                        directiveUrgency === urg
                          ? urg === "FLASH"
                            ? "bg-red-600 text-white border-red-600"
                            : urg === "URGENT"
                            ? "bg-amber-600 text-white border-amber-600"
                            : "bg-[#6256D9] text-white border-[#6256D9]"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {urg}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {ui("Directive Headline")}
                </label>
                <input
                  type="text"
                  value={directiveTitle}
                  onChange={(e) => setDirectiveTitle(e.target.value)}
                  placeholder={ui("e.g. Surge Slip Distribution in Booth #104")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  required
                />
              </div>

              {/* Directive Body */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {ui("Directive Instructions (Marathi / English)")}
                </label>
                <textarea
                  rows={3}
                  value={directiveBody}
                  onChange={(e) => setDirectiveBody(e.target.value)}
                  placeholder={ui("Enter direct on-ground operational instructions for field workers...")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 leading-relaxed"
                  required
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDirectiveModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#6256D9] hover:bg-[#5044BF] text-white font-bold shadow-md shadow-[#6256D9]/20 cursor-pointer"
                >
                  {ui("Send Push Directive")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <GlobalAiModeModal
        isOpen={globalAiOpen}
        onClose={() => setGlobalAiOpen(false)}
        constituencyName={selectedConstituency}
        roleLabel="Candidate Admin"
      />
    </>
  );
}
