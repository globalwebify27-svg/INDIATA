import { UnauthorizedException } from "@nestjs/common";
import { JwtStrategy } from "./jwt.strategy";
import { PrismaService } from "../../../prisma/prisma.service";
import { UserRole } from "@rajtantra/common-types";

describe("JwtStrategy", () => {
  let strategy: JwtStrategy;
  let prisma: {
    user: { findUnique: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
    };
    strategy = new JwtStrategy(prisma as unknown as PrismaService);
  });

  it("should validate and return active user profile", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: "usr-1",
      email: "admin@rajtantra.in",
      phone: "+919876543210",
      name: "Super Admin",
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      organizationId: null,
      hasAiSeat: true,
    });

    const result = await strategy.validate({
      sub: "usr-1",
      email: "admin@rajtantra.in",
      phone: "+919876543210",
      role: UserRole.SUPER_ADMIN,
      organizationId: null,
      hasAiSeat: true,
    });

    expect(result.id).toBe("usr-1");
    expect(result.role).toBe(UserRole.SUPER_ADMIN);
  });

  it.each([UserRole.CANDIDATE_ADMIN, UserRole.KARYAKARTA])("rechecks %s workspace status on every token", async role => {
    const payload = { sub: "user", email: null, phone: "9123456789", role, organizationId: "org", hasAiSeat: false };
    const user = { id: payload.sub, organizationId: "org", role, status: "ACTIVE" };
    for (const status of ["PENDING", "SUSPENDED", "EXPIRED"]) {
      prisma.user.findUnique.mockResolvedValueOnce({ ...user, organization: { status } });
      await expect(strategy.validate(payload)).rejects.toThrow(UnauthorizedException);
    }
    prisma.user.findUnique.mockResolvedValueOnce({ ...user, organization: { status: "ACTIVE" } });
    await expect(strategy.validate(payload)).resolves.toMatchObject({ id: "user", role });
  });

  it("should throw UnauthorizedException if user is not found or inactive", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      strategy.validate({
        sub: "usr-deleted",
        email: "deleted@rajtantra.in",
        phone: "+919876543299",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-1",
        hasAiSeat: false,
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
