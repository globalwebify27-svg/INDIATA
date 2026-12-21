/**
 * Organization subscription plan types.
 */
export enum OrganizationPlanType {
  TRIAL_5D = "TRIAL_5D",
  OFFICE_1M = "OFFICE_1M",
  OFFICE_6M = "OFFICE_6M",
  OFFICE_12M = "OFFICE_12M",
  ELECTION_MODULE = "ELECTION_MODULE",
}

/**
 * Lifecycle status of an organization / campaign tenant.
 */
export enum OrganizationStatus {
  PENDING = "PENDING",
  ACTIVE = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  EXPIRED = "EXPIRED",
  BLOCKED = "BLOCKED",
}

/**
 * Status of a distributor partner.
 */
export enum DistributorStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  SUSPENDED = "SUSPENDED",
  PENDING = "PENDING",
  PENDING_VERIFICATION = "PENDING_VERIFICATION",
  UNDER_REVIEW = "UNDER_REVIEW",
  MORE_INFO_REQUIRED = "MORE_INFO_REQUIRED",
  APPROVED_ACTIVE = "APPROVED_ACTIVE",
  REJECTED = "REJECTED",
  BLOCKED = "BLOCKED",
}

export enum DistributorOnboardingType {
  ADMIN_CREATED = "ADMIN_CREATED",
  SELF_REGISTERED = "SELF_REGISTERED",
}
