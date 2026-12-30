import { assertCandidateAccess } from "../candidate-access";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { env } from "../../../config/env.config";
import {
  JwtPayload,
  AuthenticatedUser,
  UserRole,
} from "@rajtantra/common-types";
import { PrismaService } from "../../../prisma/prisma.service";
import { parseWorkforceScope } from "../../../common/utils/karyakarta-scope.util";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: env.JWT_ACCESS_SECRET,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser & { permissions?: string[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        organization: {
          select: {
            status: true,
            hasAiMode: true,
          },
        },
        distributorProfile: {
          select: {
            id: true,
            status: true,
            canAccessPortal: true,
          },
        },
        userRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user || user.role !== payload.role || user.organizationId !== (payload.organizationId ?? null)) {
      throw new UnauthorizedException("Invalid or outdated account context");
    }
    assertCandidateAccess(user);

    const isScopedKycResubmit =
      Boolean(payload.kycResubmitOnly) &&
      user?.role === "DISTRIBUTOR" &&
      user?.distributorProfile?.status === "MORE_INFO_REQUIRED";

    if (!isScopedKycResubmit && user.status !== "ACTIVE") {
      throw new UnauthorizedException(
        "User account is inactive or no longer exists",
      );
    }

    const permissions =
      user.userRoles?.flatMap((ur) =>
        ur.role.permissions.map((rp) => rp.permission.code),
      ) || [];

    const scope = parseWorkforceScope(user.assignedBooths);

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      role: user.role as unknown as UserRole,
      organizationId: user.organizationId,
      hasAiSeat: user.hasAiSeat,
      hasAiMode: user.organization?.hasAiMode ?? false,
      distributorId: payload.distributorId ?? user.distributorProfile?.id,
      ...(isScopedKycResubmit ? { kycResubmitOnly: true } : {}),
      permissions,
      extraPermissions: scope.extraPermissions,
    };
  }
}
