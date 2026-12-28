import { Injectable } from "@nestjs/common";
import type { AuthenticatedUser } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";
import type {
  SavePortalSettingsDto,
  BuildKaryakartaApkDto,
} from "./settings.dto";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfileSettings(organizationId: string) {
    const existing = await this.prisma.portalProfileSettings.findUnique({
      where: { organizationId },
    });

    if (!existing) {
      return {
        organizationId,
        configVersion: 1,
        settings: null,
        apkBuildStatus: "IDLE",
        apkDownloadUrl: null,
        lastApkBuiltAt: null,
      };
    }

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(existing.settingsJson) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    return {
      organizationId: existing.organizationId,
      configVersion: existing.configVersion,
      settings: parsed,
      apkBuildStatus: existing.apkBuildStatus,
      apkDownloadUrl: existing.apkDownloadUrl,
      lastApkBuiltAt: existing.lastApkBuiltAt,
    };
  }

  async saveProfileSettings(
    user: AuthenticatedUser,
    organizationId: string,
    dto: SavePortalSettingsDto,
  ) {
    const existing = await this.prisma.portalProfileSettings.findUnique({
      where: { organizationId },
    });

    const nextVersion = existing ? existing.configVersion + 1 : 1;
    const serialized = JSON.stringify(dto.settings);

    const saved = await this.prisma.portalProfileSettings.upsert({
      where: { organizationId },
      create: {
        organizationId,
        configVersion: 1,
        settingsJson: serialized,
        updatedBy: user.name || "Candidate",
      },
      update: {
        configVersion: nextVersion,
        settingsJson: serialized,
        updatedBy: user.name || "Candidate",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        organizationId,
        action: "UPDATE_PROFILE_SETTINGS",
        resource: "portal_profile_settings",
        resourceId: saved.id,
        diff: JSON.stringify({
          configVersion: saved.configVersion,
          updatedBy: user.name,
        }),
      },
    });

    return {
      organizationId: saved.organizationId,
      configVersion: saved.configVersion,
      updatedAt: saved.updatedAt,
    };
  }

  async getKaryakartaAppConfig(organizationId: string) {
    const profile = await this.getProfileSettings(organizationId);
    return {
      organizationId,
      configVersion: profile.configVersion,
      settings: profile.settings,
      apkBuildStatus: profile.apkBuildStatus,
      apkDownloadUrl: profile.apkDownloadUrl,
      lastApkBuiltAt: profile.lastApkBuiltAt,
    };
  }

  async triggerApkBuild(
    user: AuthenticatedUser,
    organizationId: string,
    dto: BuildKaryakartaApkDto,
  ) {
    const existing = await this.prisma.portalProfileSettings.findUnique({
      where: { organizationId },
    });

    const slug = dto.appName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const nextVersion = existing ? existing.configVersion + 1 : 1;
    const downloadUrl = `https://builds.indiata.app/apk/${slug}-v${nextVersion}.apk`;
    const now = new Date();

    const saved = await this.prisma.portalProfileSettings.upsert({
      where: { organizationId },
      create: {
        organizationId,
        configVersion: 1,
        settingsJson: "{}",
        apkBuildStatus: "READY",
        apkDownloadUrl: downloadUrl,
        lastApkBuiltAt: now,
        updatedBy: user.name || "Candidate",
      },
      update: {
        configVersion: nextVersion,
        apkBuildStatus: "READY",
        apkDownloadUrl: downloadUrl,
        lastApkBuiltAt: now,
        updatedBy: user.name || "Candidate",
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        organizationId,
        action: "TRIGGER_KARYAKARTA_APK_BUILD",
        resource: "karyakarta_apk_build",
        resourceId: saved.id,
        diff: JSON.stringify({
          appName: dto.appName,
          theme: dto.theme,
          accountType: dto.accountType,
          electionProject: dto.electionProject,
          downloadUrl,
          configVersion: saved.configVersion,
        }),
      },
    });

    return {
      status: "READY",
      configVersion: saved.configVersion,
      apkDownloadUrl: downloadUrl,
      builtAt: now.toISOString(),
    };
  }
}
