import { NotFoundException } from "@nestjs/common";
import { PlatformSettingsService } from "./platform-settings.service";

describe("PlatformSettingsService (Encrypted Vault & Live Reload)", () => {
  let service: PlatformSettingsService;
  let store: Map<string, any>;
  let mockPrisma: any;

  beforeEach(() => {
    store = new Map();
    mockPrisma = {
      systemPlatformSetting: {
        findMany: jest.fn().mockImplementation(async () => Array.from(store.values())),
        upsert: jest.fn().mockImplementation(async ({ where, create, update }) => {
          const existing = store.get(where.settingKey);
          const next = existing
            ? { ...existing, ...update, updatedAt: new Date() }
            : { id: "s-1", ...create, createdAt: new Date(), updatedAt: new Date() };
          store.set(where.settingKey, next);
          return next;
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    service = new PlatformSettingsService(mockPrisma);
  });

  it("encrypts secret values at rest with AES-256-GCM and masks them in getAllMasked", async () => {
    await service.updateSection(
      "admin-1",
      "API_VAULT",
      { googleMapsApiKey: "AIzaSySecretKey9988" },
      "127.0.0.1",
    );

    const saved = store.get("googleMapsApiKey");
    expect(saved.valueEncrypted).toMatch(/^enc:v1:/);
    expect(saved.valueEncrypted).not.toContain("AIzaSySecretKey9988");

    const masked = await service.getAllMasked();
    const field = (masked.sections.API_VAULT || []).find(
      (f: any) => f.key === "googleMapsApiKey",
    );
    expect(field.hasValue).toBe(true);
    expect(field.value).toBe("••••••••••••9988");
  });

  it("preserves existing encrypted secret when masked placeholder is submitted back", async () => {
    await service.updateSection("admin-1", "EMAIL_SMTP", {
      smtpHost: "smtp.rajtantra.in",
      smtpPassword: "SuperSecretPassword!",
    });

    await service.updateSection("admin-1", "EMAIL_SMTP", {
      smtpHost: "smtp2.rajtantra.in",
      smtpPassword: "••••••••••••ord!",
    });

    const revealed = await service.revealSecret("admin-1", "smtpPassword");
    expect(revealed.plaintext).toBe("SuperSecretPassword!");

    const runtime = await service.getResolvedRuntimeConfig();
    expect(runtime.smtpHost).toBe("smtp2.rajtantra.in");
    expect(runtime.smtpPassword).toBe("SuperSecretPassword!");
  });

  it("rotates API keys securely and writes non-plaintext Security Audit logs", async () => {
    const rotated = await service.rotateKey("admin-1", "ekycProviderKey", "10.0.0.2");
    expect(rotated.maskedValue).toMatch(/^••••••••••••/);

    const revealed = await service.revealSecret("admin-1", "ekycProviderKey", "10.0.0.2");
    expect(revealed.plaintext).toMatch(/^rjt_live_/);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "ROTATE_PLATFORM_SECRET",
          resourceId: "ekycProviderKey",
        }),
      }),
    );

    await expect(service.revealSecret("admin-1", "nonSecretField")).rejects.toThrow(
      NotFoundException,
    );
  });
});
