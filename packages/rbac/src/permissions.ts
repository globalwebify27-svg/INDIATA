/**
 * Standard immutable granular permission identifiers for Rajtantra.
 */
export const PERMISSIONS = {
  // Platform & Dashboard
  DASHBOARD_VIEW: "dashboard.view",
  SETTINGS_VIEW: "settings.view",
  SETTINGS_UPDATE: "settings.update",
  AUDIT_VIEW: "audit.view",

  // Users & Roles
  USERS_VIEW: "users.view",
  USERS_CREATE: "users.create",
  USERS_UPDATE: "users.update",
  USERS_DELETE: "users.delete",
  ROLES_MANAGE: "roles.manage",

  // Organizations & Candidates
  ORGANIZATIONS_VIEW: "organizations.view",
  ORGANIZATIONS_CREATE: "organizations.create",
  ORGANIZATIONS_UPDATE: "organizations.update",
  ORGANIZATIONS_SUSPEND: "organizations.suspend",
  CANDIDATES_VIEW: "candidates.view",
  CANDIDATES_CREATE: "candidates.create",
  CANDIDATES_UPDATE: "candidates.update",
  CANDIDATES_CREDENTIALS: "candidates.credentials",

  // Electoral Operations
  VOTERS_VIEW: "voters.view",
  VOTERS_IMPORT: "voters.import",
  VOTERS_EXPORT: "voters.export",
  VOTERS_EDIT: "voters.edit",
  BOOTHS_VIEW: "booths.view",
  BOOTHS_MANAGE: "booths.manage",
  MAP_VIEW: "map.view",

  // Campaign & AI
  CAMPAIGNS_VIEW: "campaigns.view",
  CAMPAIGNS_CREATE: "campaigns.create",
  CAMPAIGNS_UPDATE: "campaigns.update",
  AI_CALLING: "ai.calling",

  // Subscriptions & Finance
  SUBSCRIPTIONS_VIEW: "subscriptions.view",
  SUBSCRIPTIONS_UPGRADE: "subscriptions.upgrade",
  PAYMENTS_VERIFY: "payments.verify",

  // Phase 1: Household Graph, Influencers & Harkat Objections
  INFLUENCERS_VIEW: "influencers.view",
  INFLUENCERS_MANAGE: "influencers.manage",
  HARKAT_FLAG: "harkat.flag",
  HARKAT_MANAGE: "harkat.manage",

  // Phase 2: Slip Distribution Analytics & Knowledge Center
  SLIPS_ANALYTICS_VIEW: "slips.analytics.view",
  KNOWLEDGE_VIEW: "knowledge.view",
  KNOWLEDGE_MANAGE: "knowledge.manage",

  // Phase 3: Live Queue Alerts & Micro-Issue Briefings
  POLLING_QUEUE_MANAGE: "polling.queue.manage",
  BRIEFINGS_VIEW: "briefings.view",
  BRIEFINGS_TRIGGER: "briefings.trigger",

  // Phase 4: ECI Expense & DPDP Compliance Guardrails
  COMPLIANCE_VIEW: "compliance.view",
  COMPLIANCE_EXPENSES_MANAGE: "compliance.expenses.manage",
  COMPLIANCE_DPDP_MANAGE: "compliance.dpdp.manage",

  // Phase 6: Post-Election Constituency PR Office CRM
  PR_OFFICE_VIEW: "pr.office.view",
  PR_SCHEMES_MANAGE: "pr.schemes.manage",
  PR_GRIEVANCES_MANAGE: "pr.grievances.manage",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
