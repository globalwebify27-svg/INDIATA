import { ForbiddenException } from "@nestjs/common";
import { AuthenticatedUser, UserRole } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";

export interface KaryakartaWorkforceScope {
  booths: string[];
  prabhaag?: string;
  voterSerialRange?: string;
  serialFrom?: number;
  serialTo?: number;
  extraPermissions: string[];
}

export function parseWorkforceScope(assigned?: string | null): KaryakartaWorkforceScope {
  if (!assigned) return { booths: [], extraPermissions: [] };
  try {
    const parsed = JSON.parse(assigned);
    if (Array.isArray(parsed)) {
      return { booths: parsed.map(String).filter(Boolean), extraPermissions: [] };
    }
    if (parsed && typeof parsed === "object") {
      const bounds = typeof parsed.voterSerialRange === "string"
        ? parsed.voterSerialRange.match(/(\d+)\s*(?:to|-|–)\s*(\d+)/i) : null;
      return {
        booths: Array.isArray(parsed.booths)
          ? parsed.booths.map(String).filter(Boolean)
          : [],
        prabhaag: typeof parsed.prabhaag === "string" ? parsed.prabhaag : undefined,
        voterSerialRange:
          typeof parsed.voterSerialRange === "string"
            ? parsed.voterSerialRange
            : undefined,
        serialFrom:
          typeof parsed.serialFrom === "number" ? parsed.serialFrom : bounds ? Number(bounds[1]) : undefined,
        serialTo: typeof parsed.serialTo === "number" ? parsed.serialTo : bounds ? Number(bounds[2]) : undefined,
        extraPermissions: Array.isArray(parsed.extraPermissions)
          ? parsed.extraPermissions.map(String).filter(Boolean)
          : [],
      };
    }
  } catch {
    // Legacy comma-separated booths string
  }

  return {
    booths: assigned
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean),
    extraPermissions: [],
  };
}

export function serializeWorkforceScope(
  booths: string[],
  meta?: {
    prabhaag?: string;
    voterSerialRange?: string;
    serialFrom?: number;
    serialTo?: number;
    extraPermissions?: string[];
  },
): string {
  const cleanBooths = Array.from(
    new Set(booths.map((b) => b.trim()).filter(Boolean)),
  );
  const hasMeta =
    meta &&
    (Boolean(meta.prabhaag) ||
      Boolean(meta.voterSerialRange) ||
      meta.serialFrom !== undefined ||
      meta.serialTo !== undefined ||
      (meta.extraPermissions && meta.extraPermissions.length > 0));
  if (!hasMeta) {
    return cleanBooths.join(",");
  }
  return JSON.stringify({
    booths: cleanBooths,
    prabhaag: meta?.prabhaag,
    voterSerialRange: meta?.voterSerialRange,
    serialFrom: meta?.serialFrom,
    serialTo: meta?.serialTo,
    extraPermissions: meta?.extraPermissions || [],
  });
}

export async function getKaryakartaExtraPermissions(
  prisma: PrismaService,
  user: AuthenticatedUser,
): Promise<string[]> {
  if (user.role !== UserRole.KARYAKARTA) {
    return [];
  }
  try {
    const dbUser = await (prisma as any).user?.findUnique?.({
      where: { id: user.id },
      select: { assignedBooths: true },
    });
    if (dbUser?.assignedBooths !== undefined) {
      return parseWorkforceScope(dbUser.assignedBooths).extraPermissions;
    }
  } catch {
    // Fallback to token claims if mocked
  }
  return Array.isArray(user.extraPermissions) ? user.extraPermissions : [];
}

export async function assertKaryakartaExtraPermission(
  prisma: PrismaService,
  user: AuthenticatedUser | undefined,
  requiredPermission: string,
  errorMessage: string,
): Promise<void> {
  if (!user || user.role !== UserRole.KARYAKARTA) {
    return;
  }
  const perms = await getKaryakartaExtraPermissions(prisma, user);
  if (!perms.includes(requiredPermission)) {
    throw new ForbiddenException(errorMessage);
  }
}
