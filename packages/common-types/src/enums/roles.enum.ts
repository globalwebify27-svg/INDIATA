/**
 * System-wide user roles supported across portals and APIs.
 */
export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  DISTRIBUTOR = "DISTRIBUTOR",
  CANDIDATE_ADMIN = "CANDIDATE_ADMIN",
  KARYAKARTA = "KARYAKARTA",
}

/**
 * Account lifecycle status for users.
 */
export enum UserStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  SUSPENDED = "SUSPENDED",
  PENDING_APPROVAL = "PENDING_APPROVAL",
  BLOCKED = "BLOCKED",
}

/**
 * Granular feature permissions granted by a Candidate Admin to a Karyakarta.
 */
export const KARYAKARTA_EXTRA_PERMISSIONS = [
  "CAMPAIGN_BROADCAST",
  "ANALYTICAL_REPORTS",
  "PREVIOUS_ELECTION",
  "LIVE_FIELD_MAP",
  "AI_MODE",
  "EXPENSE_MANAGEMENT",
  "HARKAT_OBJECTIONS",
] as const;

export type KaryakartaExtraPermission =
  (typeof KARYAKARTA_EXTRA_PERMISSIONS)[number];
