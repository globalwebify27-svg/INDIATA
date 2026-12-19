"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { usePathname, useRouter } from "next/navigation";
import { AppShell } from "@/superadmin/components/layout/app-shell";
import { DashboardLoadingState } from "@/superadmin/components/dashboard/dashboard-loading-state";
import { superAdminApi } from "@/superadmin/services/superadmin-api";

const DashboardView = dynamic(
  () => import("@/superadmin/components/dashboard/dashboard-view").then((m) => m.DashboardView),
  { loading: () => <DashboardLoadingState /> },
);
const OrganizationDirectory = dynamic(
  () =>
    import("@/superadmin/components/organizations/organization-directory").then(
      (m) => m.OrganizationDirectory,
    ),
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
import { useToast } from "@/context/toast-context";
import {
  MOCK_CANDIDATES,
  MOCK_DISTRIBUTORS,
  MOCK_ENQUIRIES,
  MOCK_AUDITS,
  MOCK_NOTIFICATIONS,
  MOCK_ORGANIZATIONS,
} from "@/superadmin/data/mock-superadmin-data";
import {
  NavKey,
  CandidateRecord,
  DistributorRecord,
  EnquiryRecord,
  AuditRecord,
  OrganizationRecord,
} from "@/superadmin/types/superadmin.types";
import { OrganizationStatus } from "@rajtantra/common-types";

export const NAV_KEY_TO_ROUTE: Record<NavKey, string> = {
  dashboard: "/super-admin",
  organizations: "/super-admin/organizations",
  "all-candidates": "/super-admin/candidates",
  "add-candidate": "/super-admin/candidates/new",
  "candidate-profile": "/super-admin/candidates",
  "candidate-requests": "/super-admin/candidates/requests",
  enquiries: "/super-admin/enquiries",
  "all-distributors": "/super-admin/distributors",
  "distributor-requests": "/super-admin/distributors/requests",
  campaigns: "/super-admin/campaigns",
  "ai-dashboard": "/super-admin/ai-governance",
  subscriptions: "/super-admin/subscriptions",
  audit: "/super-admin/audit",
  settings: "/super-admin/settings",
  profile: "/super-admin/settings",
  components: "/super-admin",
  "live-polling": "/super-admin/live-polling",
  "knowledge-center": "/super-admin/knowledge-center",
};

export function getNavKeyFromPathname(pathname: string): NavKey {
  if (pathname.includes("/knowledge-center")) return "knowledge-center";
  if (pathname.includes("/live-polling") || pathname.includes("/polling")) return "live-polling";
  if (pathname.includes("/organizations")) return "organizations";
  if (pathname.includes("/candidates/new") || pathname.includes("/onboard")) return "add-candidate";
  if (pathname.includes("/candidates/requests")) return "candidate-requests";
  if (pathname.includes("/enquiries")) return "enquiries";
  if (pathname.includes("/candidates")) return "all-candidates";
  if (pathname.includes("/distributors/requests")) return "distributor-requests";
  if (pathname.includes("/distributors")) return "all-distributors";
  if (pathname.includes("/campaigns")) return "campaigns";
  if (pathname.includes("/ai-governance") || pathname.includes("/ai")) return "ai-dashboard";
  if (pathname.includes("/subscriptions") || pathname.includes("/licenses")) return "subscriptions";
  if (pathname.includes("/audit") || pathname.includes("/security")) return "audit";
  if (pathname.includes("/settings")) return "settings";
  return "dashboard";
}

export function SuperAdminPortal() {
  const { toast, showToast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  // Synchronize activeNav directly from browser URL path
  const activeNav = useMemo(() => getNavKeyFromPathname(pathname), [pathname]);

  const [pricingVisible, setPricingVisible] = useState(true);
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>(IS_DEV_PREVIEW ? MOCK_ORGANIZATIONS : []);
  const [candidates, setCandidates] = useState<CandidateRecord[]>(IS_DEV_PREVIEW ? MOCK_CANDIDATES : []);
  const [distributors, setDistributors] = useState<DistributorRecord[]>(IS_DEV_PREVIEW ? MOCK_DISTRIBUTORS : []);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>(IS_DEV_PREVIEW ? MOCK_ENQUIRIES : []);
  const [audits, setAudits] = useState<AuditRecord[]>(IS_DEV_PREVIEW ? MOCK_AUDITS : []);
  const [notifications] = useState(IS_DEV_PREVIEW ? MOCK_NOTIFICATIONS : []);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateRecord | null>(null);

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
    setDataStatus("Loading platform records?");
    const results = await Promise.allSettled([
      superAdminApi.getOrganizations(),
      superAdminApi.getCandidates(),
      superAdminApi.getDistributors(),
      superAdminApi.getEnquiries(),
      superAdminApi.getAudits(),
    ]);
    const [orgs, cands, dists, leads, audit] = results;
    if (orgs.status === "fulfilled" && orgs.value.success) setOrganizations(orgs.value.data);
    if (cands.status === "fulfilled" && cands.value.success) setCandidates(cands.value.data);
    if (dists.status === "fulfilled" && dists.value.success) setDistributors(dists.value.data);
    if (leads.status === "fulfilled" && leads.value.success) setEnquiries(leads.value.data);
    if (audit.status === "fulfilled" && audit.value.success) setAudits(audit.value.data);
    setDataStatus(results.some((result) => result.status === "rejected" || !result.value.success)
      ? "Some platform records could not be loaded."
      : "");
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Navigate changes the real browser URL address bar via Next.js router
  const handleNavigate = (key: NavKey) => {
    setSelectedCandidate(null);
    const targetRoute = NAV_KEY_TO_ROUTE[key] || "/super-admin";
    router.push(targetRoute);
  };

  // Organizations Handlers
  const handleAddOrganization = async (org: OrganizationRecord) => {
    try {
      const res = await superAdminApi.addOrganization(org);
      if (res.success) {
        if (res.data?.tempPassword) {
          showToast(
            "success",
            `Organization "${res.data.name}" provisioned`,
            `Login: ${res.data.candidateEmail || res.data.candidatePhone} | Temp Password: ${res.data.tempPassword}`,
            15000,
          );
        } else {
          toast(`Organization "${res.data.name}" provisioned. Dispatch activation credentials to set password.`, "success");
        }
        refreshData();
      }
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Failed to create organization.",
        "error",
      );
    }
  };

  const handleEditOrganization = async (org: OrganizationRecord) => {
    try {
      const res = await superAdminApi.updateOrganization(org.id, org);
      if (res.success) {
        if (res.data?.tempPassword) {
          showToast(
            "success",
            `Organization "${res.data?.name || org.name}" updated`,
            `Login: ${res.data.candidateEmail || res.data.candidatePhone} | Temp Password: ${res.data.tempPassword}`,
            15000,
          );
        } else {
          toast(`Organization "${res.data?.name || org.name}" updated successfully.`, "success");
        }
        refreshData();
      }
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Failed to update organization.",
        "error",
      );
    }
  };

  const handleUpdateOrgStatus = async (orgId: string, status: OrganizationStatus, reason?: string) => {
    try {
      const res = await superAdminApi.updateOrganizationStatus(orgId, status, reason);
      if (res.success) {
        toast(`Organization status changed to ${status}.`, "success");
        refreshData();
      }
    } catch {
      toast("Status update failed.", "error");
    }
  };

  // Candidates Handlers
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
        refreshData();
        handleNavigate("all-candidates");
      }
    } catch {
      toast("Onboarding failed.", "error");
    }
  };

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
          candidates={candidates}
          distributors={distributors}
          enquiries={enquiries}
          audits={audits}
          pricingVisible={pricingVisible}
          onTogglePricingVisibility={setPricingVisible}
          onNavigate={handleNavigate}
          onOpenAddCandidate={() => handleNavigate("add-candidate")}
        />
      )}

      {/* 2. Organizations & War Rooms */}
      {activeNav === "organizations" && (
        <OrganizationDirectory
          organizations={organizations}
          onAddOrganization={handleAddOrganization}
          onEditOrganization={handleEditOrganization}
          onUpdateOrgStatus={handleUpdateOrgStatus}
        />
      )}

      {/* 3. Candidate Directory */}
      {activeNav === "all-candidates" && (
        selectedCandidate ? (
          <CandidateProfileView
            candidate={selectedCandidate}
            onBack={() => setSelectedCandidate(null)}
            onUpdateCandidate={(updated) => {
              setSelectedCandidate(updated);
              refreshData();
            }}
          />
        ) : (
          <CandidateDirectory
            candidates={candidates}
            onSelectCandidate={(cand) => setSelectedCandidate(cand)}
            onOpenAddWizard={() => handleNavigate("add-candidate")}
            onToggleCandidateStatus={handleToggleCandidateStatus}
          />
        )
      )}

      {/* 4. Candidate Onboarding Wizard */}
      {activeNav === "add-candidate" && (
        <CandidateOnboardingWizard
          distributors={distributors}
          onCandidateCreated={handleCandidateCreated}
          onCancel={() => handleNavigate("all-candidates")}
        />
      )}

      {/* 5. Candidate Requests & Enquiries */}
      {(activeNav === "candidate-requests" || activeNav === "enquiries") && (
        <CandidateRequestsView
          initialTab={activeNav === "enquiries" ? "enquiries" : "leads"}
        />
      )}

      {/* 6. Distributor Partners & Applications */}
      {(activeNav === "all-distributors" || activeNav === "distributor-requests") && (
        <DistributorDirectory />
      )}

      {/* 7. Broadcast Campaigns */}
      {activeNav === "campaigns" && (
        <BroadcastCampaignsView />
      )}

      {/* 8. AI Engine Governance */}
      {activeNav === "ai-dashboard" && (
        <AiGovernanceView />
      )}

      {/* 9. Subscriptions & Licences */}
      {activeNav === "subscriptions" && (
        <SubscriptionsView />
      )}

      {/* 10. Security Audit Ledger */}
      {activeNav === "audit" && (
        <SecurityAuditView />
      )}

      {/* 11. Platform Settings & SLA */}
      {activeNav === "settings" && (IS_DEV_PREVIEW ? <PlatformSettingsView /> : (
        <p className="p-5 text-sm">Platform settings are unavailable on the live API.</p>
      ))}

      {/* 12. Live Polling Management & Scheduling Engine (LPIANE) */}
      {activeNav === "live-polling" && (
        <LivePollingManagementView />
      )}

      {/* 13. Knowledge Center & Official ECI Forms */}
      {activeNav === "knowledge-center" && (
        <KnowledgeCenterView portalMode="SUPER_ADMIN" />
      )}
    </AppShell>
  );
}
