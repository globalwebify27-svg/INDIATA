"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Inbox,
  FileQuestion,
  Briefcase,
  Megaphone,
  MessageSquare,
  PhoneCall,
  BarChart3,
  Bot,
  KeyRound,
  CreditCard,
  ShieldAlert,
  Settings,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  X,
  Activity,
  Radio,
  BookOpen,
  BellRing,
  Send,
  CalendarClock,
  SlidersHorizontal,
  FileText,
  History,
} from "lucide-react";
import { NavKey } from "../../types/superadmin.types";

export interface SidebarProps {
  activeNav: NavKey;
  onNavigate: (key: NavKey) => void;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavSubItem {
  key: NavKey;
  label: string;
  badge?: string;
  icon: React.ReactNode;
}

interface NavItemConfig {
  key: NavKey;
  groupId?: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
  subItems?: NavSubItem[];
}

export function Sidebar({
  activeNav,
  onNavigate,
  collapsed,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const ui = useUiText("nav");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    candidates: false,
    distributors: false,
    campaigns: false,
    ai: false,
    notifications: false,
  });

  // Auto-expand the navigation group containing the active route
  useEffect(() => {
    setExpandedGroups((prev) => ({
      ...prev,
      candidates:
        prev.candidates ||
        ["all-candidates", "add-candidate", "candidate-profile", "candidate-requests", "enquiries"].includes(activeNav),
      distributors:
        prev.distributors ||
        ["all-distributors", "add-distributor", "distributor-requests"].includes(activeNav),
      campaigns:
        prev.campaigns ||
        ["campaigns", "campaigns-overview", "campaigns-whatsapp", "campaigns-sms", "campaigns-voice"].includes(activeNav),
      ai: prev.ai || ["ai-dashboard", "ai-access"].includes(activeNav),
      notifications:
        prev.notifications ||
        [
          "notifications-create",
          "notifications-schedules",
          "notifications-settings",
          "notifications-templates",
          "notifications-logs",
        ].includes(activeNav),
    }));
  }, [activeNav]);

  // Close mobile drawer on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  // Lock background scroll when mobile drawer is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const navItems: NavItemConfig[] = [
    {
      key: "dashboard",
      label: "Overview Dashboard",
      icon: <LayoutDashboard className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: "all-candidates",
      groupId: "candidates",
      label: "Candidate Directory",
      icon: <Users className="w-5 h-5 flex-shrink-0" />,
      subItems: [
        {
          key: "all-candidates",
          label: "All Candidates",
          icon: <Users className="w-4 h-4" />,
        },
        {
          key: "add-candidate",
          label: "Onboard Candidate",
          icon: <UserPlus className="w-4 h-4" />,
        },
        {
          key: "candidate-requests",
          label: "Registration Leads",
          icon: <Inbox className="w-4 h-4" />,
        },
        {
          key: "enquiries",
          label: "Quota Enquiries",
          icon: <FileQuestion className="w-4 h-4" />,
        },
      ],
    },
    {
      key: "all-distributors",
      groupId: "distributors",
      label: "Distributor Partners",
      icon: <Briefcase className="w-5 h-5 flex-shrink-0" />,
      subItems: [
        {
          key: "add-distributor",
          label: "Add Distributor",
          icon: <UserPlus className="w-4 h-4" />,
        },
        {
          key: "distributor-requests",
          label: "Approval Requests",
          icon: <Inbox className="w-4 h-4" />,
        },
        {
          key: "all-distributors",
          label: "All Distributors",
          icon: <Briefcase className="w-4 h-4" />,
        },
      ],
    },
    {
      key: "campaigns-overview",
      groupId: "campaigns",
      label: "Broadcast Campaigns",
      icon: <Megaphone className="w-5 h-5 flex-shrink-0" />,
      subItems: [
        {
          key: "campaigns-overview",
          label: "Overview & Enquiries",
          icon: <BarChart3 className="w-4 h-4" />,
        },
        {
          key: "campaigns-whatsapp",
          label: "WhatsApp Campaigns",
          icon: <MessageSquare className="w-4 h-4" />,
        },
        {
          key: "campaigns-sms",
          label: "SMS Campaigns",
          icon: <Send className="w-4 h-4" />,
        },
        {
          key: "campaigns-voice",
          label: "AI Voice Calling",
          icon: <PhoneCall className="w-4 h-4" />,
        },
      ],
    },
    {
      key: "live-polling",
      label: "Live Polling Management",
      icon: <Radio className="w-5 h-5 flex-shrink-0 text-emerald-400 animate-pulse" />,
      badge: "LIVE",
    },
    {
      key: "ai-dashboard",
      groupId: "ai",
      label: "AI Governance",
      icon: <Bot className="w-5 h-5 flex-shrink-0" />,
      subItems: [
        {
          key: "ai-dashboard",
          label: "AI Dashboard & Active Plans",
          icon: <Bot className="w-4 h-4" />,
        },
        {
          key: "ai-access",
          label: "Candidate & Karyakarta Access",
          icon: <KeyRound className="w-4 h-4" />,
        },
      ],
    },
    {
      key: "knowledge-center",
      label: "Knowledge Center",
      icon: <BookOpen className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: "subscriptions",
      label: "Subscriptions & Licences",
      icon: <CreditCard className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: "notifications-create",
      groupId: "notifications",
      label: "Notification Control",
      icon: <BellRing className="w-5 h-5 flex-shrink-0" />,
      subItems: [
        {
          key: "notifications-create",
          label: "Broadcast & Create Hub",
          icon: <Send className="w-4 h-4" />,
        },
        {
          key: "notifications-schedules",
          label: "Scheduled & Recurring Jobs",
          icon: <CalendarClock className="w-4 h-4" />,
        },
        {
          key: "notifications-settings",
          label: "Types & Role Settings Matrix",
          icon: <SlidersHorizontal className="w-4 h-4" />,
        },
        {
          key: "notifications-templates",
          label: "Templates & Event Triggers",
          icon: <FileText className="w-4 h-4" />,
        },
        {
          key: "notifications-logs",
          label: "Delivery Logs & History",
          icon: <History className="w-4 h-4" />,
        },
      ],
    },
    {
      key: "audit",
      label: "Security Audit Ledger",
      icon: <ShieldAlert className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: "settings",
      label: "Platform Settings",
      icon: <Settings className="w-5 h-5 flex-shrink-0" />,
    },
  ];

  const toggleGroup = (groupId?: string) => {
    if (!groupId) return;
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Element: Obsidian Dark Navy Theme (#080D16) matching Candidate & Distributor Portals */}
      <aside
        id="superadmin-sidebar"
        aria-label={ui("Super Admin Primary Navigation")}
        className={`fixed top-0 inset-y-0 left-0 z-50 md:z-40 flex flex-col h-screen h-[100dvh] bg-[#080D16] border-r border-[#29364A]/60 text-slate-300 transition-all duration-200 ease-in-out motion-reduce:transition-none select-none shadow-xl ${
          collapsed ? "w-[68px]" : "w-[270px]"
        } ${mobileOpen ? "translate-x-0 !w-[270px]" : "-translate-x-full md:translate-x-0"}`}
      >
        {/* Brand Header */}
        {collapsed && !mobileOpen ? (
          <div className="h-16 px-2 flex items-center justify-center border-b border-[#29364A]/50 bg-[#080D16] flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                onNavigate("dashboard");
                onCloseMobile();
              }}
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white font-black text-xs flex items-center justify-center flex-shrink-0 shadow-lg shadow-indigo-500/20 hover:scale-105 transition-transform cursor-pointer relative group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE]"
              aria-label={ui("INDIATA Super Admin Overview")}
            >
              {ui("IN")}
              <div
                role="tooltip"
                className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[#0F172A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <span>{ui("INDIATA Super Admin")}</span>
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F172A]" />
              </div>
            </button>
          </div>
        ) : (
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#29364A]/50 flex-shrink-0 bg-[#080D16]">
            <div
              className="flex items-center gap-2.5 overflow-hidden cursor-pointer"
              onClick={() => {
                onNavigate("dashboard");
                onCloseMobile();
              }}
            >
              <div className="h-8 flex items-center">
                <img
                  loading="eager"
                  decoding="async"
                  src="/brand/indiata-logo-dark.webp"
                  alt="INDIATA"
                  className="h-7 w-auto object-contain"
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                v4.2
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label={ui("Close menu")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Navigation Items Scroll Area */}
        <nav
          className={`flex-1 overflow-y-auto space-y-1.5 custom-scroll scrollbar-thin sidebar-scroller ${
            collapsed && !mobileOpen ? "px-2 py-3" : "px-3 py-4"
          }`}
        >
          {navItems.map((item) => {
            const hasSub = Boolean(item.subItems && item.subItems.length > 0);
            const isGroupActive =
              activeNav === item.key ||
              (item.groupId === "candidates" && activeNav === "candidate-profile") ||
              (item.groupId === "campaigns" && activeNav === "campaigns") ||
              Boolean(item.subItems && item.subItems.some((s) => s.key === activeNav));

            const isSubExpanded = item.groupId ? Boolean(expandedGroups[item.groupId]) : false;

            // 1. COLLAPSED MODE
            if (collapsed && !mobileOpen) {
              return (
                <div key={item.key} className="relative flex justify-center py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(item.key);
                      onCloseMobile();
                    }}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-150 relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE] ${
                      isGroupActive
                        ? "bg-[#2087FE] text-white font-bold shadow-md shadow-blue-500/25"
                        : "text-slate-400 hover:bg-white/10 hover:text-white"
                    }`}
                    aria-label={ui(item.label)}
                  >
                    {item.icon}

                    {isGroupActive && (
                      <span className="absolute left-0.5 top-2.5 bottom-2.5 w-1 rounded-full bg-white" />
                    )}

                    {item.badge && !isGroupActive && (
                      <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#12CF94]" />
                    )}

                    <div
                      role="tooltip"
                      className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[#0F172A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      <div className="flex items-center gap-2">
                        <span>{ui(item.label)}</span>
                        {item.badge && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F172A]" />
                    </div>
                  </button>
                </div>
              );
            }

            // 2. EXPANDED MODE
            return (
              <div key={item.key} className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    if (hasSub) {
                      toggleGroup(item.groupId);
                    } else {
                      onNavigate(item.key);
                      onCloseMobile();
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE] ${
                    isGroupActive && (!hasSub || !isSubExpanded)
                      ? "bg-[#2087FE] text-white font-bold shadow-md shadow-blue-500/20"
                      : isGroupActive
                      ? "bg-white/10 text-white font-semibold"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                  aria-expanded={hasSub ? isSubExpanded : undefined}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={
                        isGroupActive && (!hasSub || !isSubExpanded)
                          ? "text-white"
                          : isGroupActive
                          ? "text-[#38BDF8]"
                          : "text-slate-400"
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{ui(item.label)}</span>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {item.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isGroupActive && (!hasSub || !isSubExpanded)
                            ? "bg-white text-[#2087FE]"
                            : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {hasSub && (
                      <span
                        className={
                          isGroupActive && (!hasSub || !isSubExpanded)
                            ? "text-white"
                            : "text-slate-400"
                        }
                      >
                        {isSubExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </button>

                {/* Sub-Items Tree */}
                {hasSub && isSubExpanded && (
                  <div className="pl-5 space-y-1 pt-0.5">
                    {item.subItems?.map((sub) => {
                      const isSubActive =
                        activeNav === sub.key ||
                        (sub.key === "all-candidates" && activeNav === "candidate-profile") ||
                        (sub.key === "campaigns-overview" && activeNav === "campaigns");
                      return (
                        <button
                          key={sub.key}
                          type="button"
                          onClick={() => {
                            onNavigate(sub.key);
                            onCloseMobile();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE] ${
                            isSubActive
                              ? "bg-[#2087FE]/20 text-[#38BDF8] font-bold border-l-2 border-[#38BDF8]"
                              : "text-slate-400 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <span className={isSubActive ? "text-[#38BDF8]" : "text-slate-400"}>
                              {sub.icon}
                            </span>
                            <span className="truncate">{ui(sub.label)}</span>
                          </div>
                          {sub.badge && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#2087FE]/20 text-[#38BDF8]">
                              {sub.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer Operational Utilities & Profile */}
        <div className="border-t border-[#29364A]/60 bg-[#080D16] flex-shrink-0">
          {collapsed && !mobileOpen ? (
            <div className="py-3 px-2 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("audit")}
                className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 transition-colors relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE]"
                aria-label={ui("Security Audit: Active")}
              >
                <ShieldCheck className="w-4 h-4" />
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[#0F172A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <span>{ui("Security Audit: Active (L0)")}</span>
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F172A]" />
                </div>
              </button>

              <button
                type="button"
                className="w-10 h-10 rounded-xl bg-white/5 border border-[#29364A] flex items-center justify-center text-emerald-400 transition-colors relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE]"
                aria-label={ui("System Health: 99.98% Operational")}
              >
                <Activity className="w-4 h-4 animate-pulse text-emerald-400" />
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[#0F172A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <span>{ui("System Health: 99.98% SLA")}</span>
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F172A]" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="w-10 h-10 rounded-xl bg-[#2087FE] text-white font-bold text-xs flex items-center justify-center shadow-xs relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2087FE]"
                aria-label={ui("Root Super Admin (admin@indiata.gov.in)")}
              >
                {ui("SA")}
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#080D16]" />
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 whitespace-nowrap rounded-lg bg-[#0F172A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <div>
                    <div className="font-bold">{ui("Root Super Admin")}</div>
                    <div className="text-[10px] opacity-80 font-mono">{ui("admin@indiata.gov.in (L0)")}</div>
                  </div>
                  <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0F172A]" />
                </div>
              </button>
            </div>
          ) : (
            <div className="p-3.5 space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>{ui("Security Audit")}</span>
                  </div>
                  <span className="text-[11px] text-emerald-400 font-bold">{ui("Active")}</span>
                </div>

                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{ui("System Health")}</span>
                  </div>
                  <span className="text-[11px] text-emerald-400 font-bold font-mono">
                    99.98%
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-[#29364A]/80 flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#2087FE] text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
                  {ui("SA")}
                </div>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate">
                      {ui("Root Super Admin")}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  </div>
                  <p className="text-[10px] text-slate-400 truncate font-mono mt-0.5">
                    {ui("admin@indiata.gov.in")}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
