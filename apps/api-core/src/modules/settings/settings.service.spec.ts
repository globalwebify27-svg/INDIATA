import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { SettingsService } from "./settings.service";

describe("SettingsService", () => {
  const candidateUser: AuthenticatedUser = {
    id: "user-1",
    email: "cand@example.com",
    phone: "+919822099000",
    name: "Adv. Vikram Patil",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: "org-1",
    hasAiSeat: true,
  };

  it("saves unified profile settings, increments configVersion, and logs UPDATE_PROFILE_SETTINGS", async () => {
    const prisma = {
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue({
          id: "set-1",
          organizationId: "org-1",
          configVersion: 3,
          settingsJson: "{}",
        }),
        upsert: jest.fn().mockResolvedValue({
          id: "set-1",
          organizationId: "org-1",
          configVersion: 4,
          updatedAt: new Date("2026-12-08T12:00:00Z"),
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: "aud-1" }),
      },
    };

    const service = new SettingsService(prisma as never);
    const res = await service.saveProfileSettings(candidateUser, "org-1", {
      settings: { candidateNameEn: "Adv. Vikram Patil" },
    });

    expect(res.configVersion).toBe(4);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "UPDATE_PROFILE_SETTINGS",
        organizationId: "org-1",
      }),
    });
  });

  it("triggers white-label APK build and logs TRIGGER_KARYAKARTA_APK_BUILD", async () => {
    const prisma = {
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({
          id: "set-1",
          organizationId: "org-1",
          configVersion: 1,
          apkBuildStatus: "READY",
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: "aud-2" }),
      },
    };

    const service = new SettingsService(prisma as never);
    const buildRes = await service.triggerApkBuild(candidateUser, "org-1", {
      appName: "Kasba Karyakarta App",
      theme: "Blue",
      accountType: "SALE",
      electionProject: "Maharashtra Election",
      pdfExcelImport: true,
      allowImage: true,
    });

    expect(buildRes.status).toBe("READY");
    expect(buildRes.apkDownloadUrl).toContain("kasba-karyakarta-app");
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "TRIGGER_KARYAKARTA_APK_BUILD",
        organizationId: "org-1",
      }),
    });
  });
});
