"use client";

import React from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

function ModuleLoadingSkeleton() {
  return (
    <div className="p-6 space-y-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="h-4 w-80 rounded-md bg-slate-100 dark:bg-slate-800/60" />
        </div>
        <div className="h-9 w-36 rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50"
          />
        ))}
      </div>
      <div className="h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40" />
    </div>
  );
}

// Route-level code splitting: each heavy module chunk downloads only when visited
const VoterManagementView = dynamic(
  () =>
    import("@/components/candidate/modules/voter-management-view").then(
      (m) => m.VoterManagementView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const NewVoterRegistrationView = dynamic(
  () =>
    import(
      "@/components/candidate/modules/new-voter-registration/new-voter-registration-view"
    ).then((m) => m.NewVoterRegistrationView),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const KaryakartaWorkforceView = dynamic(
  () =>
    import("@/components/candidate/modules/karyakarta-workforce-view").then(
      (m) => m.KaryakartaWorkforceView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const KaryakartaNotificationsView = dynamic(
  () =>
    import("@/components/candidate/modules/karyakarta-notifications-view").then(
      (m) => m.KaryakartaNotificationsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const FiltersMasterView = dynamic(
  () =>
    import("@/components/candidate/modules/filters-master-view").then(
      (m) => m.FiltersMasterView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const UserActivitiesAuditView = dynamic(
  () =>
    import("@/components/candidate/modules/user-activities-audit-view").then(
      (m) => m.UserActivitiesAuditView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const PhoneBookView = dynamic(
  () =>
    import("@/components/candidate/modules/phone-book-view").then(
      (m) => m.PhoneBookView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const PreviousElectionStrategyView = dynamic(
  () =>
    import(
      "@/components/candidate/modules/previous-election-strategy-view"
    ).then((m) => m.PreviousElectionStrategyView),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const BloDirectoryView = dynamic(
  () =>
    import("@/components/candidate/modules/blo-directory-view").then(
      (m) => m.BloDirectoryView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const LiveFieldMapView = dynamic(
  () =>
    import("@/components/candidate/modules/live-field-map-view").then(
      (m) => m.LiveFieldMapView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const OfficeTicketsView = dynamic(
  () =>
    import("@/components/candidate/modules/office-tickets-view").then(
      (m) => m.OfficeTicketsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const CampaignControlView = dynamic(
  () =>
    import("@/components/candidate/modules/campaign-control-view").then(
      (m) => m.CampaignControlView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const GeoFencingCampaignView = dynamic(
  () =>
    import(
      "@/components/candidate/modules/campaigns/geo-fencing-campaign-view"
    ).then((m) => m.GeoFencingCampaignView),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const SubscriptionPlansView = dynamic(
  () =>
    import("@/components/candidate/modules/subscription-plans-view").then(
      (m) => m.SubscriptionPlansView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const ReportsAnalyticsView = dynamic(
  () =>
    import("@/components/candidate/modules/reports-analytics-view").then(
      (m) => m.ReportsAnalyticsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const PortalSettingsView = dynamic(
  () =>
    import("@/components/candidate/modules/portal-settings-view").then(
      (m) => m.PortalSettingsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const LiveFeedbackView = dynamic(
  () =>
    import("@/components/candidate/modules/live-feedback-view").then(
      (m) => m.LiveFeedbackView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const LivePollingView = dynamic(
  () =>
    import("@/components/candidate/modules/live-polling-view").then(
      (m) => m.LivePollingView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const HarkatObjectionsView = dynamic(
  () =>
    import("@/components/candidate/modules/harkat-objections-view").then(
      (m) => m.HarkatObjectionsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const SlipAnalyticsView = dynamic(
  () =>
    import("@/components/candidate/modules/slip-analytics-view").then(
      (m) => m.SlipAnalyticsView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const KnowledgeCenterView = dynamic(
  () =>
    import("@/components/candidate/modules/knowledge-center-view").then(
      (m) => m.KnowledgeCenterView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

const ComplianceGuardrailView = dynamic(
  () =>
    import("@/components/candidate/modules/compliance-guardrail-view").then(
      (m) => m.ComplianceGuardrailView,
    ),
  { loading: () => <ModuleLoadingSkeleton /> },
);

export default function CandidateDynamicModulePage() {
  const pathname = usePathname();

  if (pathname.includes("/compliance") || pathname.includes("/expenses")) {
    return <ComplianceGuardrailView portalMode="CANDIDATE" />;
  }

  if (
    pathname.includes("/live-queue") ||
    pathname.includes("/live-polling") ||
    pathname.includes("/polling")
  ) {
    return <LivePollingView />;
  }

  if (
    pathname.includes("/briefings") ||
    pathname.includes("/field-map") ||
    pathname.includes("/live-map")
  ) {
    return <LiveFieldMapView />;
  }

  if (pathname.includes("/filters")) {
    return <FiltersMasterView />;
  }

  if (pathname.includes("/audit-log") || pathname.includes("/activities")) {
    return <UserActivitiesAuditView />;
  }

  if (pathname.includes("/phonebook")) {
    return <PhoneBookView />;
  }

  if (pathname.includes("/strategy")) {
    return <PreviousElectionStrategyView />;
  }

  if (pathname.includes("/new-voter-registration")) {
    return <NewVoterRegistrationView />;
  }

  if (
    pathname.includes("/voters") ||
    pathname.includes("/households") ||
    pathname.includes("/influencers")
  ) {
    return <VoterManagementView />;
  }

  if (pathname.includes("/harkat")) {
    return <HarkatObjectionsView portalMode="CANDIDATE" />;
  }

  if (pathname.includes("/slip-analytics")) {
    return <SlipAnalyticsView portalMode="CANDIDATE" />;
  }

  if (pathname.includes("/knowledge-center")) {
    return <KnowledgeCenterView portalMode="CANDIDATE" />;
  }

  if (
    pathname.includes("/users/notifications") ||
    pathname.includes("/karyakarta-notifications")
  ) {
    return <KaryakartaNotificationsView />;
  }

  if (
    pathname.includes("/users") ||
    pathname.includes("/members") ||
    pathname.includes("/update-requests") ||
    pathname.includes("/requests")
  ) {
    return <KaryakartaWorkforceView />;
  }

  if (pathname.includes("/feedback")) {
    return <LiveFeedbackView />;
  }

  if (pathname.includes("/blo") || pathname.includes("/booths")) {
    return <BloDirectoryView />;
  }

  if (pathname.includes("/office") || pathname.includes("/tickets")) {
    return <OfficeTicketsView />;
  }

  if (pathname.includes("/campaigns/geo-fencing")) {
    return <GeoFencingCampaignView />;
  }

  if (pathname.includes("/campaigns") || pathname.includes("/ai")) {
    return <CampaignControlView />;
  }

  if (pathname.includes("/subscriptions")) {
    return <SubscriptionPlansView />;
  }

  if (pathname.includes("/reports") || pathname.includes("/forms")) {
    return <ReportsAnalyticsView />;
  }

  if (pathname.includes("/settings") || pathname.includes("/help")) {
    return <PortalSettingsView />;
  }

  return <VoterManagementView />;
}
