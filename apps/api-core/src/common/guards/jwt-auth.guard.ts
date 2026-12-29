import { PrismaService } from "../../prisma/prisma.service";
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { Request } from "express";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import { JwtPayload, AuthenticatedUser, UserRole } from "@rajtantra/common-types";
import { env } from "../../config/env.config";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedException(
        "Authentication token is missing or malformed",
      );
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      throw new UnauthorizedException("Bearer token is empty");
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: env.JWT_ACCESS_SECRET,
      });

      if (typeof payload.sub !== "string" || !payload.sub) throw new UnauthorizedException();
      const account = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          status: true, role: true, organizationId: true,
          organization: { select: { status: true } },
          distributorProfile: { select: { id: true, status: true, canAccessPortal: true } },
        },
      });
      if (!account || account.role !== payload.role ||
          account.organizationId !== (payload.organizationId ?? null)) {
        throw new UnauthorizedException();
      }

      const partner = account.distributorProfile;
      // Pending applicants receive a short-lived token exclusively for KYC corrections.
      const onboarding = payload.role === UserRole.DISTRIBUTOR &&
        request.route?.path?.includes("/distributor/onboarding/") &&
        partner?.status === "MORE_INFO_REQUIRED";
      if (payload.kycResubmitOnly && !onboarding) throw new UnauthorizedException();
      if (account.status !== "ACTIVE" &&
          !(onboarding && payload.kycResubmitOnly && account.status === "PENDING_APPROVAL")) {
        throw new UnauthorizedException();
      }
      if (payload.role !== UserRole.SUPER_ADMIN &&
          (account.organizationId || payload.role !== UserRole.DISTRIBUTOR) &&
          account.organization?.status !== "ACTIVE") {
        throw new UnauthorizedException();
      }
      if (payload.role === UserRole.DISTRIBUTOR && !onboarding &&
          (!partner?.canAccessPortal || !["ACTIVE", "APPROVED_ACTIVE"].includes(partner.status))) {
        throw new ForbiddenException("Distributor portal access denied");
      }

      const authenticatedUser: AuthenticatedUser = {
        id: payload.sub,
        distributorId: partner?.id,
        kycResubmitOnly: payload.kycResubmitOnly,
        email: payload.email,
        phone: payload.phone,
        name:
          (payload as unknown as { name?: string }).name ||
          payload.email ||
          payload.phone,
        role: payload.role,
        organizationId: payload.organizationId,
        hasAiSeat: payload.hasAiSeat,
      };

      (request as unknown as { user: AuthenticatedUser }).user =
        authenticatedUser;
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException(
        "Invalid or expired authentication token",
      );
    }
  }
}
