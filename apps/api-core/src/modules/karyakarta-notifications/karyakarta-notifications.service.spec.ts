import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import {
  AuthenticatedUser,
  KaryakartaAppScreenShortcut,
  KaryakartaNotificationCategory,
  KaryakartaNotificationTargetMode,
  UserRole,
} from "@rajtantra/common-types";
import { KaryakartaNotificationsService } from "./karyakarta-notifications.service";

describe("KaryakartaNotificationsService", () => {
  const candidateUser: AuthenticatedUser = {
    id: "cand-1",
    email: "candidate@indiata.in",
    phone: "+919822099000",
    name: "Adv. Vikram Patil",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: "org-1",
    hasAiSeat: false,
  };

  const karyakartaUser: AuthenticatedUser = {
    id: "kar-1",
    email: null,
    phone: "+919822100001",
    name: "Pooja Jadhav",
    role: UserRole.KARYAKARTA,
    organizationId: "org-1",
    hasAiSeat: false,
  };

  const createMockPrisma = () => {
    const mockTx = {
      karyakartaNotification: {
        create: jest.fn(),
      },
      karyakartaNotificationReceipt: {
        createMany: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
    };

    return {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ name: "215 - Kasba Peth Campaign" }),
      },
      portalProfileSettings: {
        findUnique: jest.fn().mockResolvedValue({
          settingsJson: JSON.stringify({
            candidateNameEn: "Adv. Vikram Patil",
            candidatePhotoUrl: "https://cdn.example.com/vikram.jpg",
          }),
        }),
      },
      user: {
        findMany: jest.fn(),
      },
      karyakartaNotification: {
        count: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      karyakartaNotificationReceipt: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx),
      ),
      __tx: mockTx,
    };
  };

  it("queries only ACTIVE KARYAKARTA users scoped to tenant organization", async () => {
    const prisma = createMockPrisma();
    prisma.user.findMany.mockResolvedValue([
      {
        id: "kar-1",
        name: "Pooja Jadhav",
        phone: "+919822100001",
        assignedBooths: JSON.stringify({
          booths: ["101", "102"],
          prabhaag: "Prabhaag 12",
        }),
      },
    ]);

    const service = new KaryakartaNotificationsService(prisma as never);
    const res = await service.getActiveRecipients("org-1");

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "org-1",
          role: "KARYAKARTA",
          status: "ACTIVE",
        }),
      }),
    );
    expect(res.totalActive).toBe(1);
    expect(res.recipients[0]).toEqual({
      id: "kar-1",
      name: "Pooja Jadhav",
      phone: "+919822100001",
      prabhaag: "Prabhaag 12",
      assignedBooths: ["101", "102"],
    });
    expect(res.availablePrabhaags).toEqual(["Prabhaag 12"]);
    expect(res.availableBooths).toEqual(["101", "102"]);
  });

  it("blocks sending notifications to inactive or cross-candidate karyakartas", async () => {
    const prisma = createMockPrisma();
    // Only kar-1 matches org-1 + ACTIVE; kar-external belongs to another candidate or is INACTIVE
    prisma.user.findMany.mockResolvedValue([
      { id: "kar-1", name: "Pooja Jadhav", phone: "+919822100001", assignedBooths: "101" },
    ]);

    const service = new KaryakartaNotificationsService(prisma as never);

    await expect(
      service.sendNotification("org-1", candidateUser, {
        targetMode: KaryakartaNotificationTargetMode.MULTI_SELECT,
        recipientIds: ["kar-1", "kar-external"],
        category: KaryakartaNotificationCategory.CANDIDATE_ORDER,
        title: "Booth Check",
        message: "Report immediately.",
        screenShortcut: KaryakartaAppScreenShortcut.NONE,
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("throws BadRequestException when ALL_ACTIVE has zero active karyakartas", async () => {
    const prisma = createMockPrisma();
    prisma.user.findMany.mockResolvedValue([]);

    const service = new KaryakartaNotificationsService(prisma as never);

    await expect(
      service.sendNotification("org-1", candidateUser, {
        targetMode: KaryakartaNotificationTargetMode.ALL_ACTIVE,
        recipientIds: [],
        category: KaryakartaNotificationCategory.CAMPAIGN_ANNOUNCEMENT,
        title: "Rally Update",
        message: "Gather at 5 PM.",
        screenShortcut: KaryakartaAppScreenShortcut.NONE,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("creates in-app notification + recipient receipts + audit log with zero credit deduction", async () => {
    const prisma = createMockPrisma();
    prisma.user.findMany.mockResolvedValue([
      {
        id: "kar-1",
        name: "Pooja Jadhav",
        phone: "+919822100001",
        assignedBooths: JSON.stringify({ booths: ["101"], prabhaag: "Prabhaag 12" }),
      },
      {
        id: "kar-2",
        name: "Ramesh Shinde",
        phone: "+919822100002",
        assignedBooths: "102",
      },
    ]);

    prisma.__tx.karyakartaNotification.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "kn-1",
        sentAt: new Date("2026-12-09T10:00:00.000Z"),
        ...data,
      }),
    );

    const service = new KaryakartaNotificationsService(prisma as never);
    const result = await service.sendNotification("org-1", candidateUser, {
      targetMode: KaryakartaNotificationTargetMode.ALL_ACTIVE,
      recipientIds: [],
      category: KaryakartaNotificationCategory.CANDIDATE_ORDER,
      title: "Complete Booth #101 Slip Delivery",
      message: "Finish all household voter slips before 6 PM.",
      screenShortcut: KaryakartaAppScreenShortcut.VOTER_SLIP_DELIVERY,
    });

    expect(result.channel).toBe("IN_APP_ONLY");
    expect(result.creditsConsumed).toBe(0);
    expect(result.totalTargeted).toBe(2);
    expect(prisma.__tx.karyakartaNotification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: "org-1",
          senderName: "Adv. Vikram Patil",
          senderPhotoUrl: "https://cdn.example.com/vikram.jpg",
          requireAcknowledgment: true,
          screenShortcut: KaryakartaAppScreenShortcut.VOTER_SLIP_DELIVERY,
        }),
      }),
    );
    expect(prisma.__tx.karyakartaNotificationReceipt.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            notificationId: "kn-1",
            recipientId: "kar-1",
            recipientBooths: "#101",
            status: "PENDING",
          }),
        ]),
      }),
    );
    expect(prisma.__tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "SEND_KARYAKARTA_NOTIFICATION",
          organizationId: "org-1",
        }),
      }),
    );
  });

  it("auto-marks PENDING receipts as DELIVERED on Karyakarta inbox fetch and records seen/acknowledge", async () => {
    const prisma = createMockPrisma();
    prisma.karyakartaNotificationReceipt.findMany.mockResolvedValue([
      {
        id: "rec-1",
        notificationId: "kn-1",
        recipientId: "kar-1",
        organizationId: "org-1",
        status: "PENDING",
        deliveredAt: null,
        seenAt: null,
        acknowledgedAt: null,
        notification: {
          id: "kn-1",
          category: "CANDIDATE_ORDER",
          title: "Urgent Order",
          message: "Deliver slips",
          senderName: "Adv. Vikram Patil",
          senderPhotoUrl: null,
          screenShortcut: "VOTER_SLIP_DELIVERY",
          requireAcknowledgment: true,
          sentAt: new Date("2026-12-09T10:00:00.000Z"),
        },
      },
    ]);

    const service = new KaryakartaNotificationsService(prisma as never);
    const inbox = await service.getMyInbox(karyakartaUser, "org-1");

    expect(prisma.karyakartaNotificationReceipt.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["rec-1"] },
          recipientId: "kar-1",
        }),
        data: expect.objectContaining({ status: "DELIVERED" }),
      }),
    );
    expect(inbox.unreadCount).toBe(1);
    expect(inbox.pendingAckCount).toBe(1);
    expect(inbox.popupQueue).toHaveLength(1);

    prisma.karyakartaNotificationReceipt.findFirst.mockResolvedValueOnce({
      id: "rec-1",
      recipientId: "kar-1",
      organizationId: "org-1",
      status: "DELIVERED",
      deliveredAt: new Date("2026-12-09T10:01:00.000Z"),
      seenAt: null,
      acknowledgedAt: null,
    });
    prisma.karyakartaNotificationReceipt.update.mockResolvedValueOnce({
      id: "rec-1",
      status: "ACKNOWLEDGED",
    });

    const acked = await service.acknowledge(karyakartaUser, "org-1", "rec-1");
    expect(acked.status).toBe("ACKNOWLEDGED");

    prisma.karyakartaNotificationReceipt.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.acknowledge(karyakartaUser, "org-2", "rec-1"),
    ).rejects.toThrow(NotFoundException);
  });
});
