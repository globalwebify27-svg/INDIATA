import { ForbiddenException } from "@nestjs/common";
import {
  AuthenticatedUser,
  CandidateFeatureEntitlements,
  DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
  UserRole,
} from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";

export interface PortalSettingsBundle {
  featureEntitlements: CandidateFeatureEntitlements;
  defaultKaryakartaPermissions: string[];
  rawSettings: Record<string, unknown>;
}

export function mergeCandidateEntitlements(
  raw: unknown,
  hasAiMode?: boolean,
): CandidateFeatureEntitlements {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawAi =
    src.aiMode && typeof src.aiMode === "object"
      ? (src.aiMode as Record<string, unknown>)
      : {};
  const rawReports =
    src.reportsExport && typeof src.reportsExport === "object"
      ? (src.reportsExport as Record<string, unknown>)
      : {};

  const hasExplicitAiEnabled = typeof rawAi.enabled === "boolean";
  const aiEnabled = hasExplicitAiEnabled
    ? Boolean(rawAi.enabled)
    : hasAiMode !== undefined
    ? Boolean(hasAiMode)
    : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.aiMode.enabled;

  return {
    aiMode: {
      enabled: aiEnabled,
      strategicAi:
        typeof rawAi.strategicAi === "boolean"
          ? rawAi.strategicAi
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.aiMode.strategicAi,
      headerAiMode:
        typeof rawAi.headerAiMode === "boolean"
          ? rawAi.headerAiMode
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.aiMode.headerAiMode,
      voiceAutofill:
        typeof rawAi.voiceAutofill === "boolean"
          ? rawAi.voiceAutofill
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.aiMode.voiceAutofill,
      familyMapping:
        typeof rawAi.familyMapping === "boolean"
          ? rawAi.familyMapping
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.aiMode.familyMapping,
    },
    previousElectionStrategy:
      typeof src.previousElectionStrategy === "boolean"
        ? src.previousElectionStrategy
        : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.previousElectionStrategy,
    liveFieldMap:
      typeof src.liveFieldMap === "boolean"
        ? src.liveFieldMap
        : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.liveFieldMap,
    officeIssues:
      typeof src.officeIssues === "boolean"
        ? src.officeIssues
        : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.officeIssues,
    reportsExport: {
      pdfExport:
        typeof rawReports.pdfExport === "boolean"
          ? rawReports.pdfExport
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.reportsExport.pdfExport,
      excelExport:
        typeof rawReports.excelExport === "boolean"
          ? rawReports.excelExport
          : DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS.reportsExport.excelExport,
    },
  };
}

export function extractPortalSettingsBundle(
  settingsJson?: string | null,
  hasAiMode?: boolean,
): PortalSettingsBundle {
  let rawSettings: Record<string, unknown> = {};
  if (settingsJson) {
    try {
      const parsed = JSON.parse(settingsJson);
      if (parsed && typeof parsed === "object") {
        rawSettings = parsed as Record<string, unknown>;
      }
    } catch {
      rawSettings = {};
    }
  }

  const featureEntitlements = mergeCandidateEntitlements(
    rawSettings.featureEntitlements,
    hasAiMode,
  );
  const defaultKaryakartaPermissions = Array.isArray(rawSettings.defaultKaryakartaPermissions)
    ? rawSettings.defaultKaryakartaPermissions.map(String).filter(Boolean)
    : [];

  return {
    featureEntitlements,
    defaultKaryakartaPermissions,
    rawSettings,
  };
}

export async function getOrganizationEntitlements(
  prisma: PrismaService,
  organizationId?: string | null,
  fallbackHasAiMode?: boolean,
): Promise<CandidateFeatureEntitlements> {
  if (!organizationId) {
    return DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS;
  }

  try {
    const [settingsRow, orgRow] = await Promise.all([
      (prisma as any).portalProfileSettings?.findUnique?.({
        where: { organizationId },
        select: { settingsJson: true },
      }),
      (prisma as any).organization?.findUnique?.({
        where: { id: organizationId },
        select: { hasAiMode: true },
      }),
    ]);

    const effectiveHasAiMode =
      orgRow && typeof orgRow.hasAiMode === "boolean"
        ? orgRow.hasAiMode
        : fallbackHasAiMode;

    return extractPortalSettingsBundle(
      settingsRow?.settingsJson,
      effectiveHasAiMode,
    ).featureEntitlements;
  } catch {
    return mergeCandidateEntitlements(undefined, fallbackHasAiMode);
  }
}

export async function assertOrganizationEntitlement(
  prisma: PrismaService,
  user: AuthenticatedUser | undefined,
  organizationId: string | null | undefined,
  check: (entitlements: CandidateFeatureEntitlements) => boolean,
  errorMessage: string,
): Promise<void> {
  if (!user || user.role === UserRole.SUPER_ADMIN) {
    return;
  }
  const targetOrgId = organizationId || user.organizationId;
  if (!targetOrgId) {
    return;
  }
  const entitlements = await getOrganizationEntitlements(
    prisma,
    targetOrgId,
    user.hasAiMode,
  );
  if (!check(entitlements)) {
    throw new ForbiddenException(errorMessage);
  }
}
