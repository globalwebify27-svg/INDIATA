import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  KaryakartaAppScreenShortcut as PrismaShortcut,
  KaryakartaNotificationCategory as PrismaCategory,
  KaryakartaNotificationTargetMode as PrismaTargetMode,
  KaryakartaReceiptStatus as PrismaReceiptStatus,
  Prisma,
} from "@prisma/client";
import {
  AuthenticatedUser,
  CreateKaryakartaNotificationDto,
  KaryakartaNotificationCategory,
  KaryakartaNotificationTargetMode,
  QuerySentKaryakartaNotificationsDto,
} from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";

interface ParsedScope {
  booths: string[];
  prabhaag?: string;
}

@Injectable()
export class KaryakartaNotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private parseWorkforceScope(assigned?: string | null): ParsedScope {
    if (!assigned) return { booths: [] };
    try {
      const parsed = JSON.parse(assigned);
      if (Array.isArray(parsed)) {
        return { booths: parsed.map(String).filter(Boolean) };
      }
      if (parsed && typeof parsed === "object") {
        return {
          booths: Array.isArray(parsed.booths)
            ? parsed.booths.map(String).filter(Boolean)
            : [],
          prabhaag:
            typeof parsed.prabhaag === "string" && parsed.prabhaag.trim()
              ? parsed.prabhaag.trim()
              : undefined,
        };
      }
    } catch {
      // Fallback to comma-separated booths string
    }
    return {
      booths: assigned
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }

  private async resolveCandidateBranding(
    tenantId: string,
    senderUser: AuthenticatedUser,
  ): Promise<{ senderName: string; senderPhotoUrl: string | null }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });

    let senderName = org?.name || senderUser.name || "Candidate";
    let senderPhotoUrl: string | null = null;

    try {
      const settingsRow = await this.prisma.portalProfileSettings.findUnique({
        where: { organizationId: tenantId },
        select: { settingsJson: true },
      });
      if (settingsRow?.settingsJson) {
        const parsed = JSON.parse(settingsRow.settingsJson);
        if (typeof parsed?.candidateNameEn === "string" && parsed.candidateNameEn.trim()) {
          senderName = parsed.candidateNameEn.trim();
        }
        if (typeof parsed?.candidatePhotoUrl === "string" && parsed.candidatePhotoUrl.trim()) {
          senderPhotoUrl = parsed.candidatePhotoUrl.trim();
        }
      }
    } catch {
      // Ignore malformed settings JSON and keep organization/user fallback
    }

    return { senderName, senderPhotoUrl };
  }

  /**
   * Lists ONLY Active Karyakartas belonging to the Candidate's organization.
   */
  async getActiveRecipients(tenantId: string, search?: string) {
    const where: Prisma.UserWhereInput = {
      organizationId: tenantId,
      role: "KARYAKARTA",
      status: "ACTIVE",
    };

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { phone: { contains: q } },
        { assignedBooths: { contains: q } },
      ];
    }

    const activeUsers = await this.prisma.user.findMany({
      where,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        assignedBooths: true,
      },
    });

    const prabhaagSet = new Set<string>();
    const boothSet = new Set<string>();

    const recipients = activeUsers.map((u) => {
      const scope = this.parseWorkforceScope(u.assignedBooths);
      if (scope.prabhaag) prabhaagSet.add(scope.prabhaag);
      scope.booths.forEach((b) => boothSet.add(b));
      return {
        id: u.id,
        name: u.name,
        phone: u.phone,
        prabhaag: scope.prabhaag || null,
        assignedBooths: scope.booths,
      };
    });

    return {
      totalActive: recipients.length,
      recipients,
      availablePrabhaags: Array.from(prabhaagSet).sort(),
      availableBooths: Array.from(boothSet).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    };
  }

  /**
   * Sends an In-App notification strictly to Active Karyakartas in the Candidate's tenant.
   * Zero SMS / WhatsApp / Voice dispatches and zero credit deductions.
   */
  async sendNotification(
    tenantId: string,
    senderUser: AuthenticatedUser,
    dto: CreateKaryakartaNotificationDto,
  ) {
    const requestedIds = Array.from(new Set(dto.recipientIds || []));

    const activeRecipients = await this.prisma.user.findMany({
      where: {
        organizationId: tenantId,
        role: "KARYAKARTA",
        status: "ACTIVE",
        ...(dto.targetMode !== KaryakartaNotificationTargetMode.ALL_ACTIVE
          ? { id: { in: requestedIds } }
          : {}),
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        assignedBooths: true,
      },
    });

    if (dto.targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE) {
      if (activeRecipients.length === 0) {
        throw new BadRequestException(
          "No Active Karyakartas are registered under your Candidate profile.",
        );
      }
    } else {
      if (activeRecipients.length !== requestedIds.length) {
        throw new ForbiddenException(
          "One or more selected recipients are either inactive or outside your Candidate organization.",
        );
      }
    }

    const { senderName, senderPhotoUrl } = await this.resolveCandidateBranding(
      tenantId,
      senderUser,
    );

    const requireAck =
      dto.requireAcknowledgment !== undefined
        ? dto.requireAcknowledgment
        : dto.category === KaryakartaNotificationCategory.CANDIDATE_ORDER;

    const targetSummary =
      dto.targetMode === KaryakartaNotificationTargetMode.ALL_ACTIVE
        ? `All Karyakartas (${activeRecipients.length})`
        : dto.targetMode === KaryakartaNotificationTargetMode.ONE_ON_ONE
        ? `1-on-1: ${activeRecipients[0]?.name ?? "Karyakarta"}`
        : `Multi-Select (${activeRecipients.length})`;

    const created = await this.prisma.$transaction(async (tx) => {
      const notif = await tx.karyakartaNotification.create({
        data: {
          organizationId: tenantId,
          senderId: senderUser.id,
          senderName,
          senderPhotoUrl,
          targetMode: dto.targetMode as PrismaTargetMode,
          targetSummary,
          category: dto.category as PrismaCategory,
          title: dto.title.trim(),
          message: dto.message.trim(),
          screenShortcut: dto.screenShortcut as PrismaShortcut,
          requireAcknowledgment: requireAck,
          totalTargeted: activeRecipients.length,
        },
      });

      await tx.karyakartaNotificationReceipt.createMany({
        data: activeRecipients.map((k) => {
          const scope = this.parseWorkforceScope(k.assignedBooths);
          return {
            notificationId: notif.id,
            organizationId: tenantId,
            recipientId: k.id,
            recipientName: k.name,
            recipientPhone: k.phone,
            recipientBooths:
              scope.booths.length > 0
                ? scope.booths.map((b) => `#${b}`).join(", ")
                : null,
            status: PrismaReceiptStatus.PENDING,
          };
        }),
      });

      await tx.auditLog.create({
        data: {
          userId: senderUser.id,
          organizationId: tenantId,
          action: "SEND_KARYAKARTA_NOTIFICATION",
          resource: "karyakarta_notifications",
          resourceId: notif.id,
          diff: JSON.stringify({
            channel: "IN_APP_ONLY",
            creditsConsumed: 0,
            targetMode: dto.targetMode,
            targetSummary,
            category: dto.category,
            title: notif.title,
            totalTargeted: activeRecipients.length,
            requireAcknowledgment: requireAck,
          }),
        },
      });

      return notif;
    });

    return {
      notification: created,
      totalTargeted: activeRecipients.length,
      targetSummary,
      channel: "IN_APP_ONLY",
      creditsConsumed: 0,
    };
  }

  /**
   * Lists sent notifications with aggregated delivery/seen/acknowledgment progress.
   */
  async listSentNotifications(
    tenantId: string,
    query: QuerySentKaryakartaNotificationsDto,
  ) {
    const { page = 1, limit = 20, search, category, targetMode, dateFrom, dateTo } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.KaryakartaNotificationWhereInput = {
      organizationId: tenantId,
    };

    if (category) {
      where.category = category as PrismaCategory;
    }
    if (targetMode) {
      where.targetMode = targetMode as PrismaTargetMode;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { title: { contains: q } },
        { message: { contains: q } },
        { targetSummary: { contains: q } },
      ];
    }
    if (dateFrom || dateTo) {
      where.sentAt = {};
      if (dateFrom) {
        where.sentAt.gte = new Date(`${dateFrom}T00:00:00.000Z`);
      }
      if (dateTo) {
        where.sentAt.lte = new Date(`${dateTo}T23:59:59.999Z`);
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.karyakartaNotification.count({ where }),
      this.prisma.karyakartaNotification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { sentAt: "desc" },
        include: {
          receipts: {
            select: {
              status: true,
              deliveredAt: true,
              seenAt: true,
              acknowledgedAt: true,
            },
          },
        },
      }),
    ]);

    const items = rows.map((row) => {
      const deliveredCount = row.receipts.filter(
        (r) => r.deliveredAt !== null || r.status !== PrismaReceiptStatus.PENDING,
      ).length;
      const seenCount = row.receipts.filter(
        (r) =>
          r.seenAt !== null ||
          r.status === PrismaReceiptStatus.SEEN ||
          r.status === PrismaReceiptStatus.ACKNOWLEDGED,
      ).length;
      const acknowledgedCount = row.receipts.filter(
        (r) =>
          r.acknowledgedAt !== null ||
          r.status === PrismaReceiptStatus.ACKNOWLEDGED,
      ).length;

      return {
        id: row.id,
        senderName: row.senderName,
        targetMode: row.targetMode,
        targetSummary: row.targetSummary,
        category: row.category,
        title: row.title,
        message: row.message,
        screenShortcut: row.screenShortcut,
        requireAcknowledgment: row.requireAcknowledgment,
        totalTargeted: row.totalTargeted,
        deliveredCount,
        seenCount,
        acknowledgedCount,
        pendingCount: Math.max(0, row.totalTargeted - deliveredCount),
        sentAt: row.sentAt,
      };
    });

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Returns individual Karyakarta receipt statuses for the slide-over drawer.
   */
  async getNotificationReceipts(tenantId: string, notificationId: string) {
    const notification = await this.prisma.karyakartaNotification.findFirst({
      where: {
        id: notificationId,
        organizationId: tenantId,
      },
      include: {
        receipts: {
          orderBy: { recipientName: "asc" },
        },
      },
    });

    if (!notification) {
      throw new NotFoundException(
        `Notification '${notificationId}' not found in your organization.`,
      );
    }

    return {
      notification: {
        id: notification.id,
        title: notification.title,
        message: notification.message,
        category: notification.category,
        targetMode: notification.targetMode,
        targetSummary: notification.targetSummary,
        screenShortcut: notification.screenShortcut,
        requireAcknowledgment: notification.requireAcknowledgment,
        totalTargeted: notification.totalTargeted,
        sentAt: notification.sentAt,
      },
      receipts: notification.receipts,
    };
  }

  /**
   * Fetches targeted notifications for the logged-in Karyakarta and auto-marks PENDING -> DELIVERED.
   */
  async getMyInbox(user: AuthenticatedUser, tenantId: string) {
    const receipts = await this.prisma.karyakartaNotificationReceipt.findMany({
      where: {
        organizationId: tenantId,
        recipientId: user.id,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        notification: true,
      },
    });

    const pendingIds = receipts
      .filter((r) => r.status === PrismaReceiptStatus.PENDING)
      .map((r) => r.id);

    const now = new Date();
    if (pendingIds.length > 0) {
      await this.prisma.karyakartaNotificationReceipt.updateMany({
        where: {
          id: { in: pendingIds },
          recipientId: user.id,
          status: PrismaReceiptStatus.PENDING,
        },
        data: {
          status: PrismaReceiptStatus.DELIVERED,
          deliveredAt: now,
        },
      });
    }

    const items = receipts.map((r) => {
      const wasPending = r.status === PrismaReceiptStatus.PENDING;
      return {
        receiptId: r.id,
        notificationId: r.notificationId,
        category: r.notification.category,
        title: r.notification.title,
        message: r.notification.message,
        senderName: r.notification.senderName,
        senderPhotoUrl: r.notification.senderPhotoUrl,
        screenShortcut: r.notification.screenShortcut,
        requireAcknowledgment: r.notification.requireAcknowledgment,
        status: wasPending ? PrismaReceiptStatus.DELIVERED : r.status,
        deliveredAt: r.deliveredAt ?? (wasPending ? now : null),
        seenAt: r.seenAt,
        acknowledgedAt: r.acknowledgedAt,
        sentAt: r.notification.sentAt,
      };
    });

    const unreadCount = items.filter((item) => item.seenAt === null).length;
    const pendingAckCount = items.filter(
      (item) => item.requireAcknowledgment && item.acknowledgedAt === null,
    ).length;

    const popupQueue = items.filter(
      (item) =>
        item.seenAt === null ||
        (item.requireAcknowledgment && item.acknowledgedAt === null),
    );

    return {
      items,
      unreadCount,
      pendingAckCount,
      popupQueue,
    };
  }

  /**
   * Records that the logged-in Karyakarta saw/opened a notification.
   */
  async markSeen(user: AuthenticatedUser, tenantId: string, receiptId: string) {
    const receipt = await this.prisma.karyakartaNotificationReceipt.findFirst({
      where: {
        id: receiptId,
        recipientId: user.id,
        organizationId: tenantId,
      },
    });

    if (!receipt) {
      throw new NotFoundException("Notification receipt not found for your account.");
    }

    const now = new Date();
    const nextStatus =
      receipt.status === PrismaReceiptStatus.ACKNOWLEDGED
        ? PrismaReceiptStatus.ACKNOWLEDGED
        : PrismaReceiptStatus.SEEN;

    return this.prisma.karyakartaNotificationReceipt.update({
      where: { id: receipt.id },
      data: {
        deliveredAt: receipt.deliveredAt ?? now,
        seenAt: receipt.seenAt ?? now,
        status: nextStatus,
      },
    });
  }

  /**
   * Records explicit "Acknowledge / Understood" confirmation from a Karyakarta mobile device.
   */
  async acknowledge(
    user: AuthenticatedUser,
    tenantId: string,
    receiptId: string,
  ) {
    const receipt = await this.prisma.karyakartaNotificationReceipt.findFirst({
      where: {
        id: receiptId,
        recipientId: user.id,
        organizationId: tenantId,
      },
    });

    if (!receipt) {
      throw new NotFoundException("Notification receipt not found for your account.");
    }

    const now = new Date();
    return this.prisma.karyakartaNotificationReceipt.update({
      where: { id: receipt.id },
      data: {
        deliveredAt: receipt.deliveredAt ?? now,
        seenAt: receipt.seenAt ?? now,
        acknowledgedAt: receipt.acknowledgedAt ?? now,
        status: PrismaReceiptStatus.ACKNOWLEDGED,
      },
    });
  }
}
