"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { usePathname, useRouter } from "next/navigation";
import { AppShell } from "@/superadmin/components/layout/app-shell";
import { DashboardLoadingState } from "@/superadmin/components/dashboard/dashboard-loading-state";
import { superAdminApi } from "@/superadmin/services/superadmin-api";
import { useToast } from "@/context/toast-context";
import {
  MOCK_CANDIDATES,
  MOCK_DISTRIBUTORS,
  MOCK_ENQUIRIES,
  MOCK_AUDITS,
  MOCK_NOTIFICATIONS,
} from "@/superadmin/data/mock-superadmin-data";
import {
  NavKey,
  CandidateRecord,
  DistributorRecord,
  EnquiryRecord,
  AuditRecord,
} from "@/superadmin/types/superadmin.types";

const DashboardView = dynamic(
  () => import("@/superadmin/components/dashboard/dashboard-view").then((m) => m.DashboardView),
  { loading: () => <DashboardLoadingState /> },
);
const CandidateDirectory = dynamic(
  () =>
    import("@/superadmin/components/candidates/candidate-directory").then(
      (m) => m.CandidateDirectory,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const CandidateProfileView = dynamic(
  () =>
    import("@/superadmin/components/candidates/candidate-profile-view").then(
      (m) => m.CandidateProfileView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const CandidateOnboardingWizard = dynamic(
  () =>
    import(
      "@/superadmin/components/candidates/onboarding/candidate-onboarding-wizard"
    ).then((m) => m.CandidateOnboardingWizard),
  { loading: () => <DashboardLoadingState /> },
);
const CandidateRequestsView = dynamic(
  () =>
    import("@/superadmin/components/candidates/candidate-requests-view").then(
      (m) => m.CandidateRequestsView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const DistributorDirectory = dynamic(
  () =>
    import("@/superadmin/components/distributors/distributor-directory").then(
      (m) => m.DistributorDirectory,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const BroadcastCampaignsView = dynamic(
  () =>
    import("@/superadmin/components/campaigns/broadcast-campaigns-view").then(
      (m) => m.BroadcastCampaignsView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const AiGovernanceView = dynamic(
  () => import("@/superadmin/components/ai/ai-governance-view").then((m) => m.AiGovernanceView),
  { loading: () => <DashboardLoadingState /> },
);
const SubscriptionsView = dynamic(
  () =>
    import("@/superadmin/components/subscriptions/subscriptions-view").then(
      (m) => m.SubscriptionsView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const SecurityAuditView = dynamic(
  () =>
    import("@/superadmin/components/audit/security-audit-view").then(
      (m) => m.SecurityAuditView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const PlatformSettingsView = dynamic(
  () =>
    import("@/superadmin/components/settings/platform-settings-view").then(
      (m) => m.PlatformSettingsView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const NotificationControlView = dynamic(
  () =>
    import("@/superadmin/components/notifications/notification-control-view").then(
      (m) => m.NotificationControlView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const LivePollingManagementView = dynamic(
  () =>
    import("@/superadmin/components/polling/live-polling-management").then(
      (m) => m.LivePollingManagementView,
    ),
  { loading: () => <DashboardLoadingState /> },
);
const KnowledgeCenterView = dynamic(
  () =>
    import("@/components/candidate/modules/knowledge-center-view").then(
      (m) => m.KnowledgeCenterView,
    ),
  { loading: () => <DashboardLoadingState /> },
);

export const NAV_KEY_TO_ROUTE: Record<NavKey, string> = {
  dashboard: "/super-admin",
  "all-candidates": "/super-admin/candidates",
  "add-candidate": "/super-admin/candidates/new",
  "candidate-profile": "/super-admin/candidates",
  "candidate-requests": "/super-admin/candidates/requests",
  enquiries: "/super-admin/enquiries",
  "all-distributors": "/super-admin/distributors",
  "add-distributor": "/super-admin/distributors/add",
  "distributor-requests": "/super-admin/distributors/requests",
  campaigns: "/super-admin/campaigns/overview",
  "campaigns-overview": "/super-admin/campaigns/overview",
  "campaigns-whatsapp": "/super-admin/campaigns/whatsapp",
  "campaigns-sms": "/super-admin/campaigns/sms",
  "campaigns-voice": "/super-admin/campaigns/voice",
  "ai-dashboard": "/super-admin/ai/dashboard",
  "ai-access": "/super-admin/ai/access-control",
  subscriptions: "/super-admin/subscriptions",
  "notifications-create": "/super-admin/notifications/create",
  "notifications-schedules": "/super-admin/notifications/schedules",
  "notifications-settings": "/super-admin/notifications/settings",
  "notifications-templates": "/super-admin/notifications/templates",
  "notifications-logs": "/super-admin/notifications/logs",
  audit: "/super-admin/audit",
  settings: "/super-admin/settings",
  profile: "/super-admin/settings",
  components: "/super-admin",
  "live-polling": "/super-admin/live-polling",
  "knowledge-center": "/super-admin/knowledge-center",
};

export function extractCandidateIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/super-admin\/candidates\/([^/]+)/);
  if (!match) return null;
  const segment = match[1];
  if (!segment || ["new", "onboard", "requests"].includes(segment)) return null;
  return decodeURIComponent(segment);
}

export function getNavKeyFromPathname(pathname: string): NavKey {
  if (pathname.includes("/knowledge-center")) return "knowledge-center";
  if (pathname.includes("/live-polling") || pathname.includes("/polling")) return "live-polling";
  if (pathname.includes("/candidates/new") || pathname.includes("/onboard")) return "add-candidate";
  if (pathname.includes("/candidates/requests")) return "candidate-requests";
  if (extractCandidateIdFromPath(pathname)) return "candidate-profile";
  if (pathname.includes("/enquiries")) return "enquiries";
  if (pathname.includes("/candidates")) return "all-candidates";
  if (pathname.includes("/distributors/add")) return "add-distributor";
  if (pathname.includes("/distributors/requests")) return "distributor-requests";
  if (pathname.includes("/distributors")) return "all-distributors";
  if (pathname.includes("/campaigns/whatsapp")) return "campaigns-whatsapp";
  if (pathname.includes("/campaigns/sms")) return "campaigns-sms";
  if (pathname.includes("/campaigns/voice")) return "campaigns-voice";
  if (pathname.includes("/campaigns")) return "campaigns-overview";
  if (pathname.includes("/ai/access-control")) return "ai-access";
  if (pathname.includes("/ai-governance") || pathname.includes("/ai")) return "ai-dashboard";
  if (pathname.includes("/notifications/schedules")) return "notifications-schedules";
  if (pathname.includes("/notifications/settings")) return "notifications-settings";
  if (pathname.includes("/notifications/templates")) return "notifications-templates";
  if (pathname.includes("/notifications/logs")) return "notifications-logs";
  if (pathname.includes("/notifications")) return "notifications-create";
  if (pathname.includes("/subscriptions") || pathname.includes("/licenses")) return "subscriptions";
  if (pathname.includes("/audit") || pathname.includes("/security")) return "audit";
  if (pathname.includes("/settings")) return "settings";
  return "dashboard";
}

export function SuperAdminPortal() {
  const { toast, showToast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const activeNav = useMemo(() => getNavKeyFromPathname(pathname), [pathname]);
  const routeCandidateId = useMemo(() => extractCandidateIdFromPath(pathname), [pathname]);

  const [pricingVisible, setPricingVisible] = useState(true);
  const [candidates, setCandidates] = useState<CandidateRecord[]>(
    IS_DEV_PREVIEW ? MOCK_CANDIDATES : [],
  );
  const [distributors, setDistributors] = useState<DistributorRecord[]>(
    IS_DEV_PREVIEW ? MOCK_DISTRIBUTORS : [],
  );
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>(
    IS_DEV_PREVIEW ? MOCK_ENQUIRIES : [],
  );
  const [audits, setAudits] = useState<AuditRecord[]>(IS_DEV_PREVIEW ? MOCK_AUDITS : []);
  const [notifications] = useState(IS_DEV_PREVIEW ? MOCK_NOTIFICATIONS : []);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateRecord | null>(null);

  // Redirect legacy /super-admin/organizations URL cleanly to Overview Dashboard
  useEffect(() => {
    if (pathname.startsWith("/super-admin/organizations")) {
      router.replace("/super-admin");
    }
  }, [pathname, router]);

  // Capture Single Sign-On session handoff if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const refresh = params.get("refresh");
    if (token) {
      localStorage.setItem("rajtantra_access_token", token);
      if (refresh) {
        localStorage.setItem("rajtantra_refresh_token", refresh);
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const [dataStatus, setDataStatus] = useState("");
  const refreshData = useCallback(async () => {
    setDataStatus("Loading platform records...");
    const results = await Promise.allSettled([
      superAdminApi.getCandidates(),
      superAdminApi.getDistributors(),
      superAdminApi.getEnquiries(),
      superAdminApi.getAudits(),
    ]);
    const [cands, dists, leads, audit] = results;
    if (cands.status === "fulfilled" && cands.value.success) setCandidates(cands.value.data);
    if (dists.status === "fulfilled" && dists.value.success) setDistributors(dists.value.data);
    if (leads.status === "fulfilled" && leads.value.success) setEnquiries(leads.value.data);
    if (audit.status === "fulfilled" && audit.value.success) setAudits(audit.value.data);
    setDataStatus(
      results.some((result) => result.status === "rejected" || !result.value.success)
        ? "Some platform records could not be loaded."
        : "",
    );
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Sync deep-linked candidate profile if URL includes /super-admin/candidates/:id
  const activeProfileCandidate = useMemo(() => {
    if (selectedCandidate && (!routeCandidateId || selectedCandidate.id === routeCandidateId)) {
      return selectedCandidate;
    }
    if (routeCandidateId) {
      return candidates.find((c) => c.id === routeCandidateId) || null;
    }
    return null;
  }, [selectedCandidate, routeCandidateId, candidates]);

  const handleNavigate = (key: NavKey) => {
    setSelectedCandidate(null);
    const targetRoute = NAV_KEY_TO_ROUTE[key] || "/super-admin";
    router.push(targetRoute);
  };

  const handleOpenCandidateProfile = (cand: CandidateRecord) => {
    setSelectedCandidate(cand);
    router.push(`/super-admin/candidates/${encodeURIComponent(cand.id)}`);
  };

  const handleToggleCandidateStatus = async (candId: string) => {
    try {
      const res = await superAdminApi.toggleCandidateStatus(candId);
      if (res.success) {
        toast(`Candidate status changed to ${res.data.status}.`, "success");
        refreshData();
      }
    } catch {
      toast("Status toggle failed.", "error");
    }
  };

  const handleCandidateCreated = async (newCand: CandidateRecord) => {
    try {
      const res = await superAdminApi.addCandidate(newCand);
      if (res.success) {
        if (res.data?.tempPassword) {
          showToast(
            "success",
            `Candidate "${res.data.name}" onboarded`,
            `Login: ${res.data.email || res.data.phone} | Temp Password: ${res.data.tempPassword}`,
            15000,
          );
        } else {
          toast(`Candidate "${res.data.name}" successfully onboarded.`, "success");
        }
        await refreshData();
        handleNavigate("all-candidates");
      } else {
        toast((res as { message?: string }).message || "Onboarding failed.", "error");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message ? err.message : "Onboarding failed.";
      toast(msg, "error");
    }
  };

  const isNotificationsView = activeNav.startsWith("notifications-");

  return (
    <AppShell
      activeNav={activeNav}
      onNavigate={handleNavigate}
      notifications={notifications}
      pricingVisible={pricingVisible}
      onTogglePricingVisibility={setPricingVisible}
    >
      {dataStatus && <p role="status" className="px-5 py-2 text-sm">{dataStatus}</p>}

      {/* 1. Dashboard Overview */}
      {activeNav === "dashboard" && (
        <DashboardView
          onReviewed={refreshData}
          candidates={candidates}
          distributors={distributors}
          enquiries={enquiries}
          audits={audits}
          pricingVisible={pricingVisible}
          onTogglePricingVisibility={setPricingVisible}
          onNavigate={handleNavigate}
          onOpenAddCandidate={() => handleNavigate("add-candidate")}
          onOpenCandidateProfile={handleOpenCandidateProfile}
        />
      )}

      {/* 2. Candidate Directory & Central Profile */}
      {(activeNav === "all-candidates" || activeNav === "candidate-profile") &&
        (activeProfileCandidate ? (
          <CandidateProfileView
            candidate={activeProfileCandidate}
            onBack={() => {
              setSelectedCandidate(null);
              router.push("/super-admin/candidates");
            }}
            onUpdateCandidate={(updated) => {
              setSelectedCandidate(updated);
              refreshData();
            }}
          />
        ) : (
          <CandidateDirectory
            candidates={candidates}
            onSelectCandidate={handleOpenCandidateProfile}
            onOpenAddWizard={() => handleNavigate("add-candidate")}
            onToggleCandidateStatus={handleToggleCandidateStatus}
          />
        ))}

      {/* 3. Candidate Onboarding Wizard */}
      {activeNav === "add-candidate" && (
        <CandidateOnboardingWizard
          distributors={distributors}
          onCandidateCreated={handleCandidateCreated}
          onCancel={() => handleNavigate("all-candidates")}
        />
      )}

      {/* 4. Candidate Requests & Enquiries */}
      {(activeNav === "candidate-requests" || activeNav === "enquiries") && (
        <CandidateRequestsView
          onReviewed={refreshData}
          initialTab={activeNav === "enquiries" ? "enquiries" : "leads"}
        />
      )}

      {/* 5. Distributor Partners (Add, Requests, All) */}
      {(activeNav === "all-distributors" ||
        activeNav === "add-distributor" ||
        activeNav === "distributor-requests") && (
        <DistributorDirectory
          initialTab={
            activeNav === "add-distributor"
              ? "add"
              : activeNav === "distributor-requests"
                ? "requests"
                : "network"
          }
          onNavigateTab={(tab) => {
            if (tab === "add") handleNavigate("add-distributor");
            else if (tab === "requests") handleNavigate("distributor-requests");
            else handleNavigate("all-distributors");
          }}
        />
      )}

      {/* 6. Broadcast Campaigns */}
      {(activeNav === "campaigns" ||
        activeNav === "campaigns-overview" ||
        activeNav === "campaigns-whatsapp" ||
        activeNav === "campaigns-sms" ||
        activeNav === "campaigns-voice") && (
        <BroadcastCampaignsView
          activeView={
            activeNav === "campaigns-whatsapp"
              ? "whatsapp"
              : activeNav === "campaigns-sms"
                ? "sms"
                : activeNav === "campaigns-voice"
                  ? "voice"
                  : "overview"
          }
          onNavigateView={(v) => {
            if (v === "whatsapp") handleNavigate("campaigns-whatsapp");
            else if (v === "sms") handleNavigate("campaigns-sms");
            else if (v === "voice") handleNavigate("campaigns-voice");
            else handleNavigate("campaigns-overview");
          }}
          onOpenCandidateCampaign={(candId) => {
            const found = candidates.find((c) => c.id === candId);
            if (found) setSelectedCandidate(found);
            router.push(`/super-admin/candidates/${encodeURIComponent(candId)}/campaign`);
          }}
        />
      )}

      {/* 7. AI Governance */}
      {(activeNav === "ai-dashboard" || activeNav === "ai-access") && (
        <AiGovernanceView
          activeView={activeNav === "ai-access" ? "access-control" : "dashboard"}
          onNavigateView={(v) => {
            if (v === "access-control") handleNavigate("ai-access");
            else handleNavigate("ai-dashboard");
          }}
          onOpenSubscriptions={() => handleNavigate("subscriptions")}
        />
      )}

      {/* 8. Subscriptions & Licences */}
      {activeNav === "subscriptions" && <SubscriptionsView />}

      {/* 9. Notification Control (Push + Email Only) */}
      {isNotificationsView && (
        <NotificationControlView
          activeView={
            activeNav === "notifications-schedules"
              ? "schedules"
              : activeNav === "notifications-settings"
                ? "settings"
                : activeNav === "notifications-templates"
                  ? "templates"
                  : activeNav === "notifications-logs"
                    ? "logs"
                    : "create"
          }
          onNavigateView={(v) => {
            if (v === "schedules") handleNavigate("notifications-schedules");
            else if (v === "settings") handleNavigate("notifications-settings");
            else if (v === "templates") handleNavigate("notifications-templates");
            else if (v === "logs") handleNavigate("notifications-logs");
            else handleNavigate("notifications-create");
          }}
        />
      )}

      {/* 10. Security Audit Ledger */}
      {activeNav === "audit" && <SecurityAuditView />}

      {/* 11. Platform Settings */}
      {activeNav === "settings" && <PlatformSettingsView />}

      {/* 12. Live Polling Management */}
      {activeNav === "live-polling" && <LivePollingManagementView />}

      {/* 13. Knowledge Center & Official ECI Forms */}
      {activeNav === "knowledge-center" && <KnowledgeCenterView portalMode="SUPER_ADMIN" />}
    </AppShell>
  );
}
