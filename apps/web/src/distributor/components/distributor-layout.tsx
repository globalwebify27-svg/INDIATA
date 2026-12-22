"use client";

import React, { useState, useEffect } from "react";
import { DistributorSidebar } from "./distributor-sidebar";
import { DistributorHeader } from "./distributor-header";
import { useDistributorAuth } from "../context/distributor-auth-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { apiFetch } from "@/lib/api-client";

async function readCount(endpoint: string, status: string, signal: AbortSignal) {
  const result = await apiFetch<{ meta: { total: number } }>(
    `${endpoint}?status=${status}&limit=1`,
    { signal },
  );
  const total = result.data?.meta?.total;
  return result.success && typeof total === "number" ? total : null;
}

interface DistributorLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
}

export function DistributorLayout({
  children,
  title,
  subtitle,
}: DistributorLayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  const { distributor } = useDistributorAuth();
  const distributorId = distributor?.id;
  const [counts, setCounts] = useState<{
    distributorId: string;
    activeCandidates: number | null;
    openEnquiries: number | null;
  } | null>(null);

  useEffect(() => {
    if (IS_DEV_PREVIEW || !distributorId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled([
      readCount("/distributor/candidates", "ACTIVE", signal),
      readCount("/distributor/enquiries", "PENDING", signal),
      readCount("/distributor/enquiries", "REVIEWED", signal),
    ]).then(([active, pending, reviewed]) => {
      if (signal.aborted) return;
      const pendingCount = pending.status === "fulfilled" ? pending.value : null;
      const reviewedCount = reviewed.status === "fulfilled" ? reviewed.value : null;
      setCounts({
        distributorId,
        activeCandidates: active.status === "fulfilled" ? active.value : null,
        openEnquiries: pendingCount == null || reviewedCount == null ? null : pendingCount + reviewedCount,
      });
    });
    return () => controller.abort();
  }, [distributorId]);

  const sidebarCounts = counts && counts.distributorId === distributorId ? counts : null;

  // Initialize and persist sidebar collapse preference
  useEffect(() => {
    const saved = localStorage.getItem("rajtantra_distributor_sidebar_collapsed");
    if (saved !== null) {
      setCollapsed(saved === "true");
    }
  }, []);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("rajtantra_distributor_sidebar_collapsed", String(next));
      return next;
    });
  };

  return (
    <div
      data-portal="candidate"
      className="candidate-portal min-h-screen bg-slate-50 dark:bg-[#101827] font-sans flex text-slate-900 dark:text-[#F8FAFC] antialiased max-w-[100vw] overflow-x-clip"
    >
      {/* Fixed Persistent Sidebar for Desktop */}
      <div
        className={`hidden md:block fixed top-0 left-0 bottom-0 z-40 h-screen transition-all duration-200 ease-in-out ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <DistributorSidebar
          collapsed={collapsed}
          counts={sidebarCounts}
          onToggleCollapse={handleToggleCollapse}
        />
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity duration-200"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-64 bg-[#080D16] border-r border-[#29364A]/60 shadow-2xl z-50 flex flex-col">
            <DistributorSidebar
              collapsed={false}
              counts={sidebarCounts}
              onCloseMobile={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-all duration-200 ease-in-out ${
          collapsed ? "md:ml-20" : "md:ml-64"
        }`}
      >
        <DistributorHeader
          title={title}
          subtitle={subtitle}
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          onOpenMobile={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
