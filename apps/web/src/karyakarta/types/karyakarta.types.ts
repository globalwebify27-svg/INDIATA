import type { CandidateFeatureEntitlements } from "@rajtantra/common-types";

export type LanguageType = "en" | "mr" | "hi";

export type KaryakartaStatus = "ACTIVE" | "PENDING_APPROVAL" | "SUSPENDED" | "REJECTED";

export interface KaryakartaUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  organizationId: string;
  candidateName: string;
  constituencyName: string;
  role?: string;
  prabhaag?: string;
  assignedBooths: string[];
  assignedArea: string;
  serialNumberRange?: string;
  status: KaryakartaStatus;
  hasAiSeat: boolean;
  hasAiMode?: boolean;
  extraPermissions?: string[];
  featureEntitlements?: CandidateFeatureEntitlements;
  deviceUuid: string;
  createdAt: string;
  rejectionReason?: string;
  suspendedReason?: string;
}

export type VoterClassification =
  | "STRONG_SUPPORTER"
  | "LEANING_SUPPORTER"
  | "NEUTRAL"
  | "LEANING_OPPOSITION"
  | "STRONG_OPPOSITION";

export const VOTER_CLASSIFICATION_META: Record<
  VoterClassification,
  { label: string; shortLabel: string; subLabel: string; accentClass: string; badgeClass: string }
> = {
  STRONG_SUPPORTER: {
    label: "Strong Supporter",
    shortLabel: "Strong Supporter",
    subLabel: "Confirmed cadre",
    accentClass: "emerald",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  },
  LEANING_SUPPORTER: {
    label: "Leaning Supporter",
    shortLabel: "Leaning Supporter",
    subLabel: "Positive response",
    accentClass: "teal",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  },
  NEUTRAL: {
    label: "Neutral / Undecided",
    shortLabel: "Neutral / Undecided",
    subLabel: "Persuasion target",
    accentClass: "amber",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  },
  LEANING_OPPOSITION: {
    label: "Leaning Opposition",
    shortLabel: "Leaning Opposition",
    subLabel: "Soft opposition",
    accentClass: "orange",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
  },
  STRONG_OPPOSITION: {
    label: "Strong Opposition",
    shortLabel: "Strong Opposition",
    subLabel: "Hard opposition",
    accentClass: "red",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  },
};

export function normalizeVoterClassification(raw?: string | null): VoterClassification {
  const key = (raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (key === "STRONG_SUPPORTER" || key === "SUPPORTER") return "STRONG_SUPPORTER";
  if (key === "LEANING_SUPPORTER") return "LEANING_SUPPORTER";
  if (key === "LEANING_OPPOSITION") return "LEANING_OPPOSITION";
  if (key === "STRONG_OPPOSITION" || key === "OPPONENT") return "STRONG_OPPOSITION";
  return "NEUTRAL";
}

export const STANDARD_ISSUE_CATEGORIES = [
  "Water Supply & Drainage",
  "Roads & Streetlights",
  "Garbage & Sanitation",
  "Ration Card & Govt. Schemes",
  "Voter ID / Slip Corrections",
] as const;

export type IssueCategory = (typeof STANDARD_ISSUE_CATEGORIES)[number];

export function normalizeIssueCategory(raw?: string | null): IssueCategory {
  const lower = (raw || "").toLowerCase();
  if (lower.includes("water") || lower.includes("drain")) return "Water Supply & Drainage";
  if (lower.includes("road") || lower.includes("street") || lower.includes("infra") || lower.includes("electric")) {
    return "Roads & Streetlights";
  }
  if (lower.includes("garbage") || lower.includes("sanit") || lower.includes("clean")) {
    return "Garbage & Sanitation";
  }
  if (lower.includes("ration") || lower.includes("pension") || lower.includes("scheme")) {
    return "Ration Card & Govt. Schemes";
  }
  if (lower.includes("voter") || lower.includes("epic") || lower.includes("slip")) {
    return "Voter ID / Slip Corrections";
  }
  return "Water Supply & Drainage";
}

export interface VoterRecord {
  profileData?: import("@/lib/voter-profile-data").ProfileData;
  id: string;
  epicId: string;
  serialNumber?: number;
  name: string;
  lastName?: string;
  sectionNo?: number;
  marathiName: string;
  relativeName: string;
  relation: "S/o" | "D/o" | "W/o" | "Other";
  age: number;
  gender: "M" | "F" | "Other";
  dob: string;
  houseNo: string;
  address: string;
  village: string;
  ward: string;
  prabhaag: string;
  electoralPart: string;
  boothNumber: string;
  boothName: string;
  phone: string | null;
  hasPhoto: boolean;
  caste: string;
  occupation: string;
  qualification: string;
  scheme: string;
  communityGroup?: string;
  demand: string;
  candidateHelp: string;
  extraInfo: string;
  remarks: string;
  classification: VoterClassification;
  isImportant: boolean;
  isFavourite: boolean;
  isVisited: boolean;
  isVoted: boolean;
  hasVoted?: boolean;
  votedAt?: string;
  votedBy?: string;
  votingAuditTrail?: {
    id: string;
    previousStatus: "VOTED" | "NOT_VOTED";
    newStatus: "VOTED" | "NOT_VOTED";
    updatedBy: string;
    userId: string;
    timestamp: string;
    reason: string;
  }[];
  isOutside: boolean;
  isDeceased: boolean;
  lastVisitDate: string | null;
  lastUpdated: string;
  assignedKaryakartaId: string;
  familyId: string;
  familyHead: boolean;
  familyMembersCount: number;
  kutumbPramukhSource?: "AUTO" | "MANUAL" | null;
  kutumbPramukhLocked?: boolean;
  bloodGroup?: string | null;
  alternatePhone?: string | null;
  employmentStatus?: string | null;
  incomeTier?: string | null;
  supportScore?: number | null;
  rollVerificationStatus?: string | null;
  officeInteractionCount?: number;
  lastOfficeVisitAt?: string | null;
  nextOfficeFollowUpAt?: string | null;
  historicalTurnoutJson?: string | null;
  email?: string | null;
  source?: "ECI_IMPORT" | "CANDIDATE_ADMIN" | "KARYAKARTA_CREATED" | "PUBLIC_ENQUIRY";
  status?: "Verified" | "Correction Req" | "Quarantined" | "Pending Approval";
  organizationId?: string;
  createdById?: string;
}

export interface FamilyMemberSummary {
  id: string;
  name: string;
  relation: string;
  age: number;
  gender: "M" | "F" | "Other";
  epicId: string;
  phone: string | null;
  isFamilyHead: boolean;
  classification: VoterClassification;
}

export interface SurveyRecord {
  id: string;
  voterId: string;
  karyakartaId: string;
  caste: string;
  occupation: string;
  schemeBenefits: string;
  hasVoted: boolean;
  isVisited: boolean;
  candidateHelp: string;
  demand: string;
  extraInfo: string;
  remarks: string;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
}

export type TicketPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TicketStatus = "NEW" | "ASSIGNED" | "IN_PROGRESS" | "FOLLOW_UP" | "RESOLVED" | "CLOSED";

export interface TicketFollowUp {
  id: string;
  author: string;
  note: string;
  timestamp: string;
}

export interface IssueTicket {
  id: string;
  ticketNumber: string;
  voterId: string | null;
  voterName: string;
  voterPhone: string;
  voterBooth: string;
  karyakartaId: string;
  karyakartaName: string;
  category: IssueCategory | string;
  title?: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  location?: string;
  assignedTo: string;
  organizationId?: string;
  attachments?: string[];
  createdAt: string;
  updatedAt: string;
  resolutionNotes: string | null;
  followUps: TicketFollowUp[];
}

export type DeliveryMethod = "PRINTED" | "DIGITAL_WHATSAPP";
export type SlipDeliveryStatus = "PRINT_SUCCESS" | "PRINT_FAILED" | "SENT" | "DELIVERED" | "FAILED";

export interface VoterSlipRecord {
  id: string;
  slipNumber: string;
  voterId: string;
  voterName: string;
  epicId: string;
  boothNumber: string;
  karyakartaId: string;
  deliveryMethod: DeliveryMethod;
  status: SlipDeliveryStatus;
  timestamp: string;
  location: string | null;
}

export interface PollingBooth {
  id: string;
  boothNumber: string;
  boothName: string;
  partNumber: string;
  pollingCentre: string;
  pollingAddress: string;
  totalVoters: number;
  maleVoters: number;
  femaleVoters: number;
  latitude: number;
  longitude: number;
  googleMapsUrl: string;
  bloName: string;
  bloPhone: string;
  bloDesignation: string;
  assignedKaryakartas: string[];
}

export interface ActivityLogRecord {
  id: string;
  karyakartaId: string;
  action: string;
  target: string;
  details: string;
  timestamp: string;
  status: "SUCCESS" | "FAILED" | "PENDING";
}

export interface VoterUpdateRequest {
  id: string;
  voterId: string;
  karyakartaId: string;
  voterName: string;
  field: string;
  currentValue: string;
  proposedValue: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedAt: string;
  reviewedAt: string | null;
  reviewerRemarks: string | null;
}

export interface FilterState {
  // Group 1: Electoral Roll & Booth Identification
  searchQuery: string;
  assemblySegment?: string;
  boothNumber: string;
  boothNumbers?: string[];
  prabhaag: string;
  prabhaags?: string[];
  ward: string;
  village: string;
  serialNo?: string;
  serialFrom?: string;
  serialTo?: string;
  houseNo?: string;
  addressQuery?: string;
  rollVerificationStatus?: "all" | "FINAL_VERIFIED" | "CORRECTION_PENDING" | "DELETED_SHIFTED";

  // Group 2: Political Sentiment & Priority Flags
  classification: string;
  classifications?: string[];
  kutumbPramukhFilter?: "all" | "only" | "non_head";
  minFamilyVotes?: string;
  isImportant: boolean | null;
  isFavourite: boolean | null;
  isVerifiedCheck?: boolean | null;
  visitedStatus: "all" | "visited" | "not_visited";
  surveyStatus?: "all" | "completed" | "pending";
  surveyorId?: string;
  minSupportScore?: number;
  maxSupportScore?: number;

  // Group 3: Demographics & Personal Profile
  gender: string;
  minAge: string;
  maxAge: string;
  bloodGroups?: string[];
  qualifications?: string[];
  caste: string;
  castes?: string[];
  deceasedStatus?: "all" | "living" | "deceased";

  // Group 4: Contact Reachability & Outstation Status
  mobileStatus: "all" | "available" | "unavailable" | "alternate";
  emailStatus?: "all" | "has_email" | "no_email";
  migrationStatus?: "all" | "local" | "outstation";

  // Group 5: Socio-Economic, Welfare Schemes & Stakeholder Groups
  employmentStatuses?: string[];
  occupation: string;
  incomeTier?: "all" | "LIG" | "MIG" | "HIG";
  scheme: string;
  schemes?: string[];
  communityGroup?: string;
  communityAssociation?: "all" | "associated" | "not_associated" | "not_disclosed";

  // Group 6: Grievances, Tickets & Office Interactions
  ticketStatus?: "all" | "open" | "resolved" | "none";
  grievanceCategories?: string[];
  ticketPriority?: "all" | "HIGH" | "MEDIUM" | "LOW";
  officeInteraction?: "all" | "visited" | "follow_up" | "never";
  officeFollowUpDate?: string;

  // Group 7: Polling Day Turnout, Slips & Voting History
  votedStatus: "all" | "voted" | "non_voted";
  slipDeliveryStatus?: "all" | "delivered_whatsapp" | "printed" | "pending";
  historicalElections?: string[];
  minPastElectionsVoted?: string;
}

export interface KaryakartaKpiStats {
  totalAssignedVoters: number;
  visitedVoters: number;
  unvisitedVoters: number;
  surveysCompleted: number;
  surveysRemaining: number;
  importantVoters: number;
  kutumbPramukhCount: number;
  favouriteVoters: number;
  mobileAvailable: number;
  mobileMissing: number;
  strongSupportersCount: number;
  leaningSupportersCount: number;
  neutralCount: number;
  leaningOppositionCount: number;
  strongOppositionCount: number;
  supportersCount: number;
  doubtfulCount: number;
  opponentsCount: number;
  openIssues: number;
  resolvedIssues: number;
  slipsGenerated: number;
  slipsPrinted: number;
  digitalSlipsSent: number;
  assignedBoothsCount: number;
  visitPercentage: number;
  surveyPercentage: number;
}

