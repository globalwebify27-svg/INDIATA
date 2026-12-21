import { ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { FeatureAccessGuard } from "./feature-access.guard";
import { FEATURE_ACCESS_KEY } from "../decorators/require-feature-access.decorator";

describe("FeatureAccessGuard", () => {
  const makeContext = (user?: Partial<AuthenticatedUser>) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as any;

  it("allows routes without @RequireFeatureAccess metadata", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const prisma = {} as any;
    const guard = new FeatureAccessGuard(reflector, prisma);

    await expect(
      guard.canActivate(makeContext({ id: "u-1", role: UserRole.CANDIDATE_ADMIN })),
    ).resolves.toBe(true);
  });

  it("bypasses entitlement and Karyakarta checks for SUPER_ADMIN", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        entitlement: "liveFieldMap",
        karyakartaPermission: "LIVE_FIELD_MAP",
      }),
    } as unknown as Reflector;
    const prisma = {} as any;
    const guard = new FeatureAccessGuard(reflector, prisma);

    await expect(
      guard.canActivate(makeContext({ id: "sa-1", role: UserRole.SUPER_ADMIN })),
    ).resolves.toBe(true);
  });

  it("blocks candidate when required feature entitlement is disabled", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({ entitlement: "officeIssues" }),
    } as unknown as Reflector;
    const prisma = {
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue({
          settingsJson: JSON.stringify({
            featureEntitlements: { officeIssues: false },
          }),
        }),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ hasAiMode: true }),
      },
    } as any;
    const guard = new FeatureAccessGuard(reflector, prisma);

    await expect(
      guard.canActivate(
        makeContext({
          id: "cand-1",
          role: UserRole.CANDIDATE_ADMIN,
          organizationId: "org-1",
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("blocks Karyakarta lacking the required delegated module permission", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        entitlement: "liveFieldMap",
        karyakartaPermission: "LIVE_FIELD_MAP",
      }),
    } as unknown as Reflector;
    const prisma = {
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue({
          settingsJson: JSON.stringify({
            featureEntitlements: { liveFieldMap: true },
          }),
        }),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ hasAiMode: true }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          assignedBooths: JSON.stringify({
            booths: ["101"],
            extraPermissions: ["HARKAT_OBJECTIONS"],
          }),
        }),
      },
    } as any;
    const guard = new FeatureAccessGuard(reflector, prisma);

    await expect(
      guard.canActivate(
        makeContext({
          id: "kar-1",
          role: UserRole.KARYAKARTA,
          organizationId: "org-1",
        }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("allows Karyakarta when both candidate entitlement and delegated permission are enabled", async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        entitlement: "liveFieldMap",
        karyakartaPermission: "LIVE_FIELD_MAP",
      }),
    } as unknown as Reflector;
    const prisma = {
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue({
          settingsJson: JSON.stringify({
            featureEntitlements: { liveFieldMap: true },
          }),
        }),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({ hasAiMode: true }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          assignedBooths: JSON.stringify({
            booths: ["101"],
            extraPermissions: ["LIVE_FIELD_MAP"],
          }),
        }),
      },
    } as any;
    const guard = new FeatureAccessGuard(reflector, prisma);

    await expect(
      guard.canActivate(
        makeContext({
          id: "kar-1",
          role: UserRole.KARYAKARTA,
          organizationId: "org-1",
        }),
      ),
    ).resolves.toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      FEATURE_ACCESS_KEY,
      expect.any(Array),
    );
  });
});
