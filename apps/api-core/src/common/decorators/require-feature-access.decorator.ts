import { SetMetadata } from "@nestjs/common";

export type CandidateEntitlementKey =
  | "aiMode"
  | "strategicAi"
  | "headerAiMode"
  | "voiceAutofill"
  | "familyMapping"
  | "previousElectionStrategy"
  | "liveFieldMap"
  | "officeIssues"
  | "pdfExport"
  | "excelExport";

export interface FeatureAccessRequirement {
  entitlement?: CandidateEntitlementKey;
  karyakartaPermission?: string;
  allowAiSeatForKaryakarta?: boolean;
}

export const FEATURE_ACCESS_KEY = "feature_access_requirement";

export const RequireFeatureAccess = (requirement: FeatureAccessRequirement) =>
  SetMetadata(FEATURE_ACCESS_KEY, requirement);
