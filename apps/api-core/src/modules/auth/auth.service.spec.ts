import { Test, TestingModule } from "@nestjs/testing";
import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { AuthService } from "./auth.service";
import { AuthNotificationService } from "./auth-notification.service";
import { PrismaService } from "../../prisma/prisma.service";
import { UserRole, DistributorStatus } from "@rajtantra/common-types";

describe("AuthService", () => {
  let service: AuthService;
  let prisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock; update: jest.Mock; create: jest.Mock };
    distributor: { findFirst: jest.Mock; count: jest.Mock; create: jest.Mock; update: jest.Mock };
    distributorOtpChallenge: { create: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    auditLog: { create: jest.Mock };
    $transaction: jest.Mock;
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      distributor: {
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      distributorOtpChallenge: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
      refreshToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    jwtService = {
      signAsync: jest.fn().mockResolvedValue("mock-access-token-xyz"),
    };

    const notificationService = {
      dispatchPasswordResetOtp: jest.fn().mockResolvedValue({ success: true, message: "OK" }),
      dispatchDistributorOtp: jest.fn().mockResolvedValue({ success: true, message: "OTP Sent", devOtp: "123456" }),
      dispatchDistributorRegistrationAlert: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: AuthNotificationService, useValue: notificationService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe("login", () => {
    it("allows candidate login only after both the account and workspace are approved", async () => {
      const passwordHash = await bcrypt.hash("Secret123", 10);
      const candidate = {
        id: "user-001",
        email: "candidate@rajtantra.in",
        phone: "+919876543212",
        name: "Rajesh Patil",
        passwordHash,
        role: UserRole.CANDIDATE_ADMIN,
        status: "ACTIVE",
        organizationId: "org-pune-01",
        organization: { status: "ACTIVE" },
        hasAiSeat: true,
      };
      prisma.user.findFirst.mockResolvedValueOnce({
        ...candidate, status: "PENDING_APPROVAL", organization: { status: "PENDING" },
      }).mockResolvedValueOnce(candidate);

      prisma.refreshToken.create.mockResolvedValue({});
      prisma.user.update.mockResolvedValue({});

      const credentials = {
        identifier: "candidate@rajtantra.in", password: "Secret123", portalRole: UserRole.CANDIDATE_ADMIN,
      };
      await expect(service.login(credentials)).rejects.toThrow("pending Super Admin approval");
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
      const result = await service.login(credentials);

      expect(result.user.id).toBe("user-001");
      expect(result.user.email).toBe("candidate@rajtantra.in");
      expect(result.tokens.accessToken).toBe("mock-access-token-xyz");
      expect(result.tokens.refreshToken).toBeDefined();
      expect(prisma.refreshToken.create).toHaveBeenCalled();
    });

    it("should throw UnauthorizedException on invalid password", async () => {
      const passwordHash = await bcrypt.hash("CorrectPass", 10);
      prisma.user.findFirst.mockResolvedValue({
        id: "user-001",
        email: "candidate@rajtantra.in",
        phone: "+919876543212",
        passwordHash,
        status: "ACTIVE",
      });

      await expect(
        service.login({
          identifier: "candidate@rajtantra.in",
          password: "WrongPassword",
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should throw UnauthorizedException if user does not exist", async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.login({
          identifier: "unknown@rajtantra.in",
          password: "AnyPassword",
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should throw UnauthorizedException if user account is not active", async () => {
      const passwordHash = await bcrypt.hash("CorrectPass", 10);
      prisma.user.findFirst.mockResolvedValue({
        id: "user-001",
        email: "suspended@rajtantra.in",
        phone: "+919876543212",
        passwordHash,
        status: "SUSPENDED",
      });

      await expect(
        service.login({
          identifier: "suspended@rajtantra.in",
          password: "CorrectPass",
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should throw UnauthorizedException if user has no password hash set", async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: "worker-001",
        email: null,
        phone: "+919876543213",
        passwordHash: null,
        status: "ACTIVE",
      });

      await expect(
        service.login({
          identifier: "+919876543213",
          password: "AnyPassword",
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("candidate approval", () => {
    it.each([
      ["PENDING_APPROVAL", "PENDING", "pending Super Admin approval"],
      ["PENDING_APPROVAL", "ACTIVE", "pending Super Admin approval"],
      ["ACTIVE", "PENDING", "pending Super Admin approval"],
      ["ACTIVE", "SUSPENDED", "suspended"],
      ["ACTIVE", "EXPIRED", "expired"],
    ])("blocks %s user in a %s organization before issuing tokens", async (status, orgStatus, message) => {
      const passwordHash = await bcrypt.hash("CorrectPass", 4);
      prisma.user.findFirst.mockResolvedValue({
        id: "candidate-1", role: UserRole.CANDIDATE_ADMIN, status, passwordHash,
        organizationId: "org-1", organization: { status: orgStatus },
      });
      await expect(service.login({
        identifier: "test@example.in", password: "CorrectPass", portalRole: UserRole.CANDIDATE_ADMIN,
      })).rejects.toThrow(message);
      expect(jwtService.signAsync).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it("checks current workspace status before rotating a refresh token", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "record", isRevoked: false, expiresAt: new Date(Date.now() + 60000),
        user: { role: UserRole.CANDIDATE_ADMIN, status: "ACTIVE", organization: { status: "PENDING" } },
      });
      await expect(service.refresh({ refreshToken: "previous" })).rejects.toThrow("pending Super Admin approval");
      expect(prisma.refreshToken.update).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it("blocks a field worker's activation before device binding", async () => {
      prisma.user.findFirst.mockResolvedValue({
        role: UserRole.KARYAKARTA, status: "ACTIVE", activationKey: "ABC123",
        organization: { status: "PENDING" }, organizationId: "org-1",
      });
      await expect(service.activateKaryakarta({ activationKey: "ABC123", keyType: "AUTO", deviceUuid: "worker-device" }))
        .rejects.toThrow("pending Super Admin approval");
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe("refresh", () => {
    it("should rotate refresh token and issue new token pair", async () => {
      const futureDate = new Date(Date.now() + 100000);
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "rt-001",
        tokenHash: "somehash",
        isRevoked: false,
        expiresAt: futureDate,
        user: {
          id: "user-001",
          email: "candidate@rajtantra.in",
          phone: "+919876543212",
          role: UserRole.CANDIDATE_ADMIN,
          status: "ACTIVE",
          organizationId: "org-01",
          organization: { status: "ACTIVE" },
          hasAiSeat: true,
        },
      });

      prisma.refreshToken.update.mockResolvedValue({});
      prisma.refreshToken.create.mockResolvedValue({});

      const tokens = await service.refresh({
        refreshToken: "valid-refresh-token",
      });

      expect(tokens.accessToken).toBe("mock-access-token-xyz");
      expect(tokens.refreshToken).toBeDefined();
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: "rt-001" },
        data: { isRevoked: true },
      });
    });

    it("should throw UnauthorizedException if refresh token is revoked", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "rt-001",
        isRevoked: true,
        expiresAt: new Date(Date.now() + 100000),
        user: { status: "ACTIVE" },
      });

      await expect(
        service.refresh({ refreshToken: "revoked-token" }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should throw UnauthorizedException if refresh token is expired", async () => {
      const pastDate = new Date(Date.now() - 100000);
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "rt-001",
        isRevoked: false,
        expiresAt: pastDate,
        user: { status: "ACTIVE" },
      });

      await expect(
        service.refresh({ refreshToken: "expired-token" }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should throw UnauthorizedException if user account associated with token is inactive", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "rt-001",
        isRevoked: false,
        expiresAt: new Date(Date.now() + 100000),
        user: { status: "INACTIVE" },
      });

      await expect(
        service.refresh({ refreshToken: "valid-token-inactive-user" }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("logout", () => {
    it("should throw BadRequestException if refresh token is empty", async () => {
      await expect(service.logout("")).rejects.toThrow();
    });

    it("should revoke refresh token", async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
      const result = await service.logout("some-refresh-token");
      expect(result.revoked).toBe(true);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: expect.any(String), isRevoked: false },
        data: { isRevoked: true },
      });
    });
  });

  describe("getMe", () => {
    it("should return user profile with organization name", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "usr-1",
        email: "user@rajtantra.in",
        phone: "+919876543210",
        name: "Test Candidate",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-1",
        hasAiSeat: true,
        status: "ACTIVE",
        organization: { name: "Kasba Peth Campaign", status: "ACTIVE" },
      });

      const profile = await service.getMe("usr-1");
      expect(profile.id).toBe("usr-1");
      expect(profile.organizationName).toBe("Kasba Peth Campaign");
    });

    it("should throw UnauthorizedException if user does not exist", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.getMe("non-existent")).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe("distributor login status routing & self-registration", () => {
    it("should reject non-distributor accounts when portalRole is DISTRIBUTOR", async () => {
      const passwordHash = await bcrypt.hash("Pass1234", 10);
      prisma.user.findFirst.mockResolvedValue({
        id: "cand-1",
        email: "cand@indiata.in",
        phone: "+919876543210",
        name: "Candidate Admin",
        passwordHash,
        role: UserRole.CANDIDATE_ADMIN,
        status: "ACTIVE",
      });

      await expect(
        service.login({
          identifier: "cand@indiata.in",
          password: "Pass1234",
          portalRole: UserRole.DISTRIBUTOR,
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should return PENDING_VERIFICATION gate without portal tokens", async () => {
      const passwordHash = await bcrypt.hash("Pass1234", 10);
      prisma.user.findFirst.mockResolvedValue({
        id: "dist-u-1",
        email: "ramesh@indiata.in",
        phone: "+919876543210",
        name: "Ramesh Kulkarni",
        passwordHash,
        role: UserRole.DISTRIBUTOR,
        status: "PENDING_APPROVAL",
        hasAiSeat: false,
        distributorProfile: {
          id: "dist-1",
          applicationId: "DIST-REQ-2026-0001",
          onboardingType: "SELF_REGISTERED",
          contactName: "Ramesh Kulkarni",
          email: "ramesh@indiata.in",
          phone: "+919876543210",
          aadhaarMasked: "XXXX-XXXX-9012",
          status: DistributorStatus.PENDING_VERIFICATION,
          canAccessPortal: false,
        },
      });

      const res = await service.login({
        identifier: "ramesh@indiata.in",
        password: "Pass1234",
        portalRole: UserRole.DISTRIBUTOR,
      });

      expect(res.requiresAction).toBe(true);
      expect(res.distributorGate?.status).toBe(DistributorStatus.PENDING_VERIFICATION);
      expect(res.tokens.accessToken).toBe("");
    });

    it("should issue scoped kycResubmitOnly token for MORE_INFO_REQUIRED distributors", async () => {
      const passwordHash = await bcrypt.hash("Pass1234", 10);
      prisma.user.findFirst.mockResolvedValue({
        id: "dist-u-2",
        email: "ramesh2@indiata.in",
        phone: "+919876543211",
        name: "Ramesh Kulkarni",
        passwordHash,
        role: UserRole.DISTRIBUTOR,
        status: "PENDING_APPROVAL",
        hasAiSeat: false,
        distributorProfile: {
          id: "dist-2",
          applicationId: "DIST-REQ-2026-0002",
          onboardingType: "SELF_REGISTERED",
          contactName: "Ramesh Kulkarni",
          email: "ramesh2@indiata.in",
          phone: "+919876543211",
          aadhaarMasked: "XXXX-XXXX-9012",
          status: DistributorStatus.MORE_INFO_REQUIRED,
          adminRemarks: "Upload clearer Aadhaar back",
          flaggedFieldsJson: JSON.stringify(["AADHAAR_BACK"]),
          canAccessPortal: false,
        },
      });

      const res = await service.login({
        identifier: "ramesh2@indiata.in",
        password: "Pass1234",
        portalRole: UserRole.DISTRIBUTOR,
      });

      expect(res.requiresAction).toBe(true);
      expect(res.user.kycResubmitOnly).toBe(true);
      expect(res.distributorGate?.flaggedFields).toEqual(["AADHAAR_BACK"]);
      expect(res.tokens.accessToken).toBe("mock-access-token-xyz");
      expect(res.tokens.refreshToken).toBe("");
    });
  });
});
