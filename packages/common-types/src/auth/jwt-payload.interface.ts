import { UserRole } from "../enums/roles.enum";
import { DistributorStatus } from "../enums/organization.enum";
import { PortalAccessInfo } from "./portal-access.interface";
import type { CandidateFeatureEntitlements } from "../validation/distributor.schema";

/**
 * Claims embedded inside a verified JWT access token.
 */
export interface JwtPayload {
  sub: string; // User ID
  email: string | null;
  phone: string;
  role: UserRole;
  organizationId: string | null;
  hasAiSeat: boolean;
  hasAiMode?: boolean;
  distributorId?: string;
  kycResubmitOnly?: boolean;
  permissions?: string[];
  extraPermissions?: string[];
  iat?: number;
  exp?: number;
}

/**
 * Authenticated user object attached to Request by the auth guard.
 */
export interface AuthenticatedUser {
  state?: string | null;
  id: string;
  email: string | null;
  phone: string;
  name: string;
  role: UserRole;
  organizationId: string | null;
  hasAiSeat: boolean;
  hasAiMode?: boolean;
  distributorId?: string;
  kycResubmitOnly?: boolean;
  permissions?: string[];
  extraPermissions?: string[];
  featureEntitlements?: CandidateFeatureEntitlements;
}

/**
 * Pair of access and refresh tokens returned upon successful authentication.
 */
export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number; // Seconds
}

/**
 * Mobile activation credentials for field karyakartas.
 */
export interface MobileActivationPayload {
  activationKey: string;
  phone: string;
  deviceUuid: string;
  deviceModel?: string;
  osVersion?: string;
}

export interface DistributorGateInfo {
  status: DistributorStatus;
  applicationId?: string | null;
  displayName?: string;
  email?: string | null;
  phone?: string | null;
  maskedAadhaar?: string | null;
  message: string;
  adminRemarks?: string | null;
  flaggedFields?: string[];
  rejectionReason?: string | null;
  suspendedReason?: string | null;
  supportEmail?: string;
  supportPhone?: string;
}

export interface LoginResult {
  user: AuthenticatedUser;
  tokens: AuthTokenPair;
  portals?: PortalAccessInfo[];
  primaryPortal?: PortalAccessInfo;
  requiresAction?: boolean;
  distributorGate?: DistributorGateInfo;
}

export interface RegisterEnquiryResult {
  enquiryNumber: string;
  message: string;
  status: string;
  candidateName: string;
  constituencyName: string;
  createdAt: Date;
}

