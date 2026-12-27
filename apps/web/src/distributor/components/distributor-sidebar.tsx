"use client";

import { useUiText } from "@/context/app-language";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  FileQuestion,
  BookOpen,
  Settings,
  LogOut,
  Sparkles,
  X,
  IndianRupee,
} from "lucide-react";
import { DistributorStatus } from "@rajtantra/common-types";
import { useDistributorAuth } from "../context/distributor-auth-context";
import { Badge } from "@rajtantra/ui/feedback";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

interface DistributorSidebarProps {
  collapsed?: boolean;
  counts: { activeCandidates: number | null; openEnquiries: number | null } | null;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
}

export function DistributorSidebar({
  collapsed = false,
  counts,
  onToggleCollapse: _onToggleCollapse,
  onCloseMobile,
}: DistributorSidebarProps) {
  const ui = useUiText("nav");
  const pathname = usePathname();
  const { distributor, logout, setMockAccount } = useDistributorAuth();

  const navItems = [
    {
      group: "Overview",
      items: [
        {
          label: "Dashboard",
          href: "/distributor/dashboard",
          icon: LayoutDashboard,
          badge: null,
        },
      ],
    },
    {
      group: "Franchise Candidates",
      items: [
        {
          label: "All Candidates",
          href: "/distributor/candidates",
          icon: Users,
          badge: IS_DEV_PREVIEW ? "4 Active" : `${counts?.activeCandidates ?? "—"} Active`,
        },
        {
          label: "Add Candidate",
          href: "/distributor/candidates/new",
          icon: UserPlus,
          badge: "9-Step",
        },
        {
          label: "Generated Enquiries",
          href: "/distributor/enquiries",
          icon: FileQuestion,
          badge: IS_DEV_PREVIEW ? "3 Open" : `${counts?.openEnquiries ?? "—"} Open`,
        },
      ],
    },
    {
      group: "Commercial & Franchise",
      items: [
        {
          label: "Price & Earnings",
          href: "/distributor/earnings",
          icon: IndianRupee,
          badge: "Live",
        },
        {
          label: "Pricing Manual",
          href: "/distributor/pricing-manual",
          icon: BookOpen,
          badge: "Read Only",
        },
        {
          label: "Profile & Settings",
          href: "/distributor/profile",
          icon: Settings,
          badge: null,
        },
      ],
    },
  ];

  return (
    <aside
      className={`w-full bg-[#080D16] text-slate-300 border-r border-[#29364A]/60 shadow-xl flex flex-col h-full select-none transition-all duration-200 ease-in-out`}
    >
      {/* Brand Header */}
      {collapsed ? (
        <div className="h-16 px-2 flex flex-col items-center justify-center border-b border-[#29364A]/60 bg-[#080D16] relative">
          <Link
            href="/distributor/dashboard"
            onClick={onCloseMobile}
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 font-black text-sm tracking-wide hover:scale-105 transition-transform"
            title={ui("INDIATA Distributor Console")}
          >
            {ui("IN")}
          </Link>
        </div>
      ) : (
        <div className="p-4 border-b border-[#29364A]/60 bg-[#080D16]">
          <div className="flex items-center justify-between">
            <Link
              href="/distributor/dashboard"
              onClick={onCloseMobile}
              className="flex items-center gap-3 min-w-0 group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 font-black text-sm tracking-wide shrink-0">
                {ui("IN")}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-sm tracking-tight text-white leading-tight flex items-center gap-1.5">
                    {ui("INDIATA")}
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-[#2087FE] border border-blue-500/30">
                    {ui("DIST")}
                  </span>
                </div>
                <p className="text-[10px] font-bold bg-gradient-to-r from-amber-400 via-pink-400 to-cyan-400 bg-clip-text text-transparent tracking-wider uppercase truncate">
                  {ui("Regional Partner Console")}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-1">
              {onCloseMobile && (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2638] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Distributor Franchise Identification Pill */}
          <div className="mt-3.5 p-2.5 rounded-xl bg-[#0B101A] border border-[#29364A] text-slate-300">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200 mb-1">
              <span className="truncate">{distributor?.name || "—"}</span>
              <span className="text-[10px] font-mono font-bold text-[#2087FE]">
                {distributor?.distributorCode || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{distributor?.territory || "—"}</span>
              <Badge variant="success" size="sm">
                {distributor?.status || "—"}
              </Badge>
            </div>
          </div>
        </div>
      )}

      {/* Collapsed Franchise Code Badge */}
      {collapsed && (
        <div className="py-2 flex justify-center border-b border-[#29364A]/40">
          <div className="relative group">
            <div className="w-9 h-9 rounded-xl bg-[#0B101A] border border-[#29364A] flex items-center justify-center font-mono font-bold text-[10px] text-[#2087FE] cursor-pointer">
              {distributor?.distributorCode?.slice(-3) || "—"}
            </div>
            {/* Tooltip */}
            <div
              role="tooltip"
              className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3.5 z-50 whitespace-nowrap rounded-xl bg-[#0B101A] border border-[#29364A] text-white p-3 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100"
            >
              <p className="font-bold text-slate-100">{distributor?.name || "—"}</p>
              <p className="text-[11px] text-slate-400 font-normal">
                {distributor?.distributorCode || "—"} • {distributor?.territory || "—"}
              </p>
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0B101A]" />
            </div>
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-2 sm:px-3 py-4 space-y-5 scrollbar-thin sidebar-scroller">
        {navItems.map((section, idx) => (
          <div key={idx} className="space-y-1">
            {!collapsed && (
              <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {ui(section.group)}
              </div>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const isActive =
                  item.href === "/distributor/dashboard"
                    ? pathname === "/distributor/dashboard" || pathname === "/distributor"
                    : pathname.startsWith(item.href);
                const Icon = item.icon;

                if (collapsed) {
                  return (
                    <div key={item.href} className="flex justify-center py-0.5">
                      <Link
                        href={item.href}
                        onClick={onCloseMobile}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 relative group ${
                          isActive
                            ? "bg-[#1D61E0] text-white shadow-md shadow-blue-500/20"
                            : "text-slate-400 hover:text-white hover:bg-[#1B2638]/60"
                        }`}
                        title={ui(item.label)}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {/* Floating Tooltip */}
                        <div
                          role="tooltip"
                          className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3.5 z-50 whitespace-nowrap rounded-xl bg-[#0B101A] border border-[#29364A] text-white px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100 flex items-center gap-2"
                        >
                          <span>{ui(item.label)}</span>
                          {item.badge && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-blue-500/20 text-[#2087FE] border border-blue-500/30">
                              {item.badge}
                            </span>
                          )}
                          <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0B101A]" />
                        </div>
                      </Link>
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-[#1D61E0] text-white shadow-md shadow-blue-500/20"
                        : "text-slate-400 hover:bg-[#1B2638]/60 hover:text-white"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
                    <span className="flex-1 truncate">{ui(item.label)}</span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-[#0B101A] text-slate-400 border border-[#29364A]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Role State Switcher & Sign Out */}
      {collapsed ? (
        <div className="p-2 border-t border-[#29364A]/60 bg-[#080D16]/80 flex flex-col items-center gap-2">
          <div className="relative group">
            <button
              onClick={logout}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-rose-400 hover:bg-rose-950/40 hover:text-rose-300 transition-colors"
              title={ui("Sign Out")}
            >
              <LogOut className="w-4 h-4" />
            </button>
            <div
              role="tooltip"
              className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3.5 z-50 whitespace-nowrap rounded-xl bg-[#0B101A] border border-[#29364A] text-rose-300 px-3 py-1.5 text-xs font-semibold shadow-xl opacity-0 transition-opacity duration-150 group-hover:opacity-100"
            >
              {ui("Sign Out")}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#0B101A]" />
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3 border-t border-[#29364A]/60 bg-[#080D16]/80 space-y-2">
          <div className="p-2 rounded-lg bg-[#0B101A] border border-[#29364A]">
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-blue-400 mb-1.5">
              <Sparkles className="w-3 h-3 text-[#2087FE]" />
              <span>{ui("Test Status Simulator")}</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              <button
                onClick={() => setMockAccount(DistributorStatus.ACTIVE)}
                className="px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 font-medium hover:bg-emerald-900/60 transition"
              >
                {ui("Active")}
              </button>
              <button
                onClick={() => setMockAccount(DistributorStatus.PENDING)}
                className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-400 border border-amber-800/60 font-medium hover:bg-amber-900/60 transition"
              >
                {ui("Pending")}
              </button>
              <button
                onClick={() => setMockAccount(DistributorStatus.SUSPENDED)}
                className="px-1.5 py-0.5 rounded bg-rose-950/60 text-rose-400 border border-rose-800/60 font-medium hover:bg-rose-900/60 transition"
              >
                {ui("Suspended")}
              </button>
              <button
                onClick={() => setMockAccount(DistributorStatus.REJECTED)}
                className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-medium hover:bg-slate-700 transition"
              >
                {ui("Rejected")}
              </button>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-950/40 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{ui("Sign Out")}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
