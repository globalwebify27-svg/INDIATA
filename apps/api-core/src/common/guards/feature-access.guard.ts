import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  AuthenticatedUser,
  CandidateFeatureEntitlements,
  UserRole,
} from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";
import {
  CandidateEntitlementKey,
  FEATURE_ACCESS_KEY,
  FeatureAccessRequirement,
} from "../decorators/require-feature-access.decorator";
import { getOrganizationEntitlements } from "../utils/feature-entitlements.util";
import { getKaryakartaExtraPermissions } from "../utils/karyakarta-scope.util";

function isEntitlementEnabled(
  entitlements: CandidateFeatureEntitlements,
  key: CandidateEntitlementKey,
): boolean {
  switch (key) {
    case "aiMode":
      return entitlements.aiMode.enabled;
    case "strategicAi":
      return entitlements.aiMode.enabled && entitlements.aiMode.strategicAi;
    case "headerAiMode":
      return entitlements.aiMode.enabled && entitlements.aiMode.headerAiMode;
    case "voiceAutofill":
      return entitlements.aiMode.enabled && entitlements.aiMode.voiceAutofill;
    case "familyMapping":
      return entitlements.aiMode.enabled && entitlements.aiMode.familyMapping;
    case "previousElectionStrategy":
      return entitlements.previousElectionStrategy;
    case "liveFieldMap":
      return entitlements.liveFieldMap;
    case "officeIssues":
      return entitlements.officeIssues;
    case "pdfExport":
      return entitlements.reportsExport.pdfExport;
    case "excelExport":
      return entitlements.reportsExport.excelExport;
    default:
      return true;
  }
}

@Injectable()
export class FeatureAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<FeatureAccessRequirement>(
      FEATURE_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirement) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user || user.role === UserRole.SUPER_ADMIN) {
      return true;
    }

    if (requirement.entitlement && user.organizationId) {
      const entitlements = await getOrganizationEntitlements(
        this.prisma,
        user.organizationId,
        user.hasAiMode,
      );
      if (!isEntitlementEnabled(entitlements, requirement.entitlement)) {
        throw new ForbiddenException(
          `Feature '${requirement.entitlement}' is disabled for this candidate workspace.`,
        );
      }
    }

    if (
      requirement.karyakartaPermission &&
      user.role === UserRole.KARYAKARTA
    ) {
      const perms = await getKaryakartaExtraPermissions(this.prisma, user);
      const hasAiBypass =
        Boolean(requirement.allowAiSeatForKaryakarta) && Boolean(user.hasAiSeat);
      if (!hasAiBypass && !perms.includes(requirement.karyakartaPermission)) {
        throw new ForbiddenException(
          `Karyakarta permission '${requirement.karyakartaPermission}' is required to access this module.`,
        );
      }
    }

    return true;
  }
}
