"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { VoterManagementView } from "@/components/candidate/modules/voter-management-view";
import { KaryakartaWorkforceView } from "@/components/candidate/modules/karyakarta-workforce-view";
import { KaryakartaNotificationsView } from "@/components/candidate/modules/karyakarta-notifications-view";
import { FiltersMasterView } from "@/components/candidate/modules/filters-master-view";
import { UserActivitiesAuditView } from "@/components/candidate/modules/user-activities-audit-view";
import { PhoneBookView } from "@/components/candidate/modules/phone-book-view";
import { PreviousElectionStrategyView } from "@/components/candidate/modules/previous-election-strategy-view";
import { BloDirectoryView } from "@/components/candidate/modules/blo-directory-view";
import { LiveFieldMapView } from "@/components/candidate/modules/live-field-map-view";
import { OfficeTicketsView } from "@/components/candidate/modules/office-tickets-view";
import { CampaignControlView } from "@/components/candidate/modules/campaign-control-view";
import { SubscriptionPlansView } from "@/components/candidate/modules/subscription-plans-view";
import { ReportsAnalyticsView } from "@/components/candidate/modules/reports-analytics-view";
import { PortalSettingsView } from "@/components/candidate/modules/portal-settings-view";
import { LiveFeedbackView } from "@/components/candidate/modules/live-feedback-view";
import { LivePollingView } from "@/components/candidate/modules/live-polling-view";
import { HouseholdInfluencersView } from "@/components/candidate/modules/household-influencers-view";
import { HarkatObjectionsView } from "@/components/candidate/modules/harkat-objections-view";
import { SlipAnalyticsView } from "@/components/candidate/modules/slip-analytics-view";
import { KnowledgeCenterView } from "@/components/candidate/modules/knowledge-center-view";
import { LiveQueueAlertsView } from "@/components/candidate/modules/live-queue-alerts-view";
import { MicroIssueBriefingsView } from "@/components/candidate/modules/micro-issue-briefings-view";
import { ComplianceGuardrailView } from "@/components/candidate/modules/compliance-guardrail-view";
import { PrOfficeCrmView } from "@/components/candidate/modules/pr-office-crm-view";

export default function CandidateDynamicModulePage() {
  const pathname = usePathname();

  // Phase 6: Post-Election Constituency PR Office CRM
  if (pathname.includes("/pr-office") || pathname.includes("/schemes-crm")) {
    return <PrOfficeCrmView portalMode="CANDIDATE" />;
  }

  // Phase 4: ECI Expense Tracker & DPDP Privacy Guardrail
  if (pathname.includes("/compliance") || pathname.includes("/expenses")) {
    return <ComplianceGuardrailView portalMode="CANDIDATE" />;
  }

  // Phase 3: Election Day Live Queue Status & Predictive Alerts
  if (pathname.includes("/live-queue")) {
    return <LiveQueueAlertsView portalMode="CANDIDATE" />;
  }

  // Phase 3: Micro-Issue Geo-Briefing Cards
  if (pathname.includes("/briefings")) {
    return <MicroIssueBriefingsView portalMode="CANDIDATE" />;
  }

  // Live Polling Intelligence & Automated Notification Engine (LPIANE)
  if (pathname.includes("/live-polling") || pathname.includes("/polling")) {
    return <LivePollingView />;
  }

  // Module 04: Master Classification & Taxonomy
  if (pathname.includes("/filters")) {
    return <FiltersMasterView />;
  }

  // Module 06: Audit Log & Sync-Gated Activity Trail
  if (pathname.includes("/audit-log") || pathname.includes("/activities")) {
    return <UserActivitiesAuditView />;
  }

  // Module 09: Phone Book Directory
  if (pathname.includes("/phonebook")) {
    return <PhoneBookView />;
  }

  // Module 14: Previous Election & Strategy
  if (pathname.includes("/strategy")) {
    return <PreviousElectionStrategyView />;
  }

  // Module 07 & 08: Total Voters & Central Voter Profile
  if (pathname.includes("/voters")) {
    return <VoterManagementView />;
  }

  // Phase 1: Household Graph & Local Influencer Mapping
  if (pathname.includes("/households") || pathname.includes("/influencers")) {
    return <HouseholdInfluencersView portalMode="CANDIDATE" />;
  }

  // Phase 1: Voter Roll Claims & Objections (Harkat)
  if (pathname.includes("/harkat")) {
    return <HarkatObjectionsView portalMode="CANDIDATE" />;
  }

  // Phase 2: Dedicated Voter Slip Distribution Analytics Dashboard
  if (pathname.includes("/slip-analytics")) {
    return <SlipAnalyticsView portalMode="CANDIDATE" />;
  }

  // Phase 2: Candidate Knowledge Center & Legal Forms Repository
  if (pathname.includes("/knowledge-center")) {
    return <KnowledgeCenterView portalMode="CANDIDATE" />;
  }

  // Module 03B: Karyakarta In-App Notifications
  if (pathname.includes("/users/notifications") || pathname.includes("/karyakarta-notifications")) {
    return <KaryakartaNotificationsView />;
  }

  // Module 03: Workforce, Users, Members & Field Update Requests
  if (pathname.includes("/users") || pathname.includes("/members") || pathname.includes("/update-requests") || pathname.includes("/requests")) {
    return <KaryakartaWorkforceView />;
  }

  // Module 18: Live Field Map GPS Telemetry
  if (pathname.includes("/field-map") || pathname.includes("/live-map")) {
    return <LiveFieldMapView />;
  }

  // Live Feedback & Voter Sentiment Stream
  if (pathname.includes("/feedback")) {
    return <LiveFeedbackView />;
  }

  // Module 15: Government BLO & Booth Management
  if (pathname.includes("/blo") || pathname.includes("/booths")) {
    return <BloDirectoryView />;
  }

  // Module 12: Civic Issue Management & Office Helpdesk
  if (pathname.includes("/office") || pathname.includes("/tickets")) {
    return <OfficeTicketsView />;
  }

  // Module 13: Campaign Outreach Hub & AI Calling
  if (pathname.includes("/campaigns") || pathname.includes("/ai")) {
    return <CampaignControlView />;
  }

  // Subscription Licensure & Recharge
  if (pathname.includes("/subscriptions")) {
    return <SubscriptionPlansView />;
  }

  // Module 11: Reports, Analytics & Intelligence
  if (pathname.includes("/reports") || pathname.includes("/forms")) {
    return <ReportsAnalyticsView />;
  }

  // Module 17: Portal & Organization Settings
  if (pathname.includes("/settings") || pathname.includes("/help")) {
    return <PortalSettingsView />;
  }

  return <VoterManagementView />;
}
