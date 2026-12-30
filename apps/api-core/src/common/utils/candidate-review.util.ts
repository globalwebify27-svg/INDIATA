import { OrganizationStatus, Prisma } from "@prisma/client";

export const candidateDeclinedAction = "DISTRIBUTOR_CANDIDATE_DECLINED";

// A declined submission is suspended but has never been an approved campaign.
// Only the review transaction can move a pending workspace into normal management.
export const reviewedCandidate = {
  status: { not: OrganizationStatus.PENDING },
  auditLogs: { none: { action: candidateDeclinedAction } },
} satisfies Prisma.OrganizationWhereInput;
