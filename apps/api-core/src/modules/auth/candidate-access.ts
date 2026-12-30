import { UnauthorizedException } from "@nestjs/common";
import { Role, OrganizationStatus, UserStatus } from "@prisma/client";

interface Account {
  role: string;
  status: string;
  organization?: { status: string } | null;
}

/** Apply the same workspace gate on every candidate or field-worker token path. */
export function assertCandidateAccess(user: Account) {
  if (user.role !== Role.CANDIDATE_ADMIN && user.role !== Role.KARYAKARTA) return;

  const status = user.organization?.status;
  if (user.status === UserStatus.PENDING_APPROVAL || status === OrganizationStatus.PENDING) {
    throw new UnauthorizedException("Your candidate account is pending Super Admin approval.");
  }
  if (status === OrganizationStatus.SUSPENDED) {
    throw new UnauthorizedException("Your candidate workspace is suspended. Please contact Super Admin.");
  }
  if (status === OrganizationStatus.EXPIRED) {
    throw new UnauthorizedException("Your candidate workspace has expired. Please contact Super Admin.");
  }
  if (status !== OrganizationStatus.ACTIVE || user.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedException("Your candidate account or workspace is inactive.");
  }
}
