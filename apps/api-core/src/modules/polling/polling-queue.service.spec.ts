import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { PollingQueueService } from "./polling-queue.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  BoothQueueLevel,
  QueueAlertChannel,
  UserRole,
  TurnoutAlertStatus,
} from "@rajtantra/common-types";

describe("PollingQueueService", () => {
  let service: PollingQueueService;
  let prisma: any;

  const tenantId = "org-kasba-001";
  const mockActor: AuthenticatedUser = {
    id: "user-karyakarta-01",
    organizationId: tenantId,
    role: UserRole.KARYAKARTA,
    permissions: [],
    name: "Ramesh Kulkarni",
    phone: "9822000101",
    email: null,
    hasAiSeat: false,
  };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE", assignedBooths: "101,102,999" }) },
      pollingBooth: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      boothQueueStatusLog: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      supporterQueueAlert: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      turnoutWarRoomAlert: {
        findMany: jest.fn(),
        createMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      voter: {
        findMany: jest.fn(),
        groupBy: jest.fn(),
      },
      $transaction: jest.fn(async (cbOrArr: any) => {
        if (typeof cbOrArr === "function") {
          return cbOrArr(prisma);
        }
        return Promise.all(cbOrArr);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PollingQueueService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PollingQueueService>(PollingQueueService);
  });

  describe("getQueueOverview", () => {
    it("should return booth statuses merged with the latest queue log", async () => {
      const now = new Date("2026-12-10T10:00:00Z");
      prisma.pollingBooth.findMany.mockResolvedValue([
        {
          id: "booth-101",
          boothNumber: "101",
          boothName: "Nutan Vidyalaya",
          locality: "Kasba Peth",
          totalVoters: 1000,
          projectedTurnout: 68,
        },
        {
          id: "booth-102",
          boothNumber: "102",
          boothName: "Saraswati Mandir",
          locality: "Shaniwar Peth",
          totalVoters: 900,
          projectedTurnout: 65,
        },
      ]);
      prisma.boothQueueStatusLog.findMany.mockResolvedValue([
        {
          id: "qlog-1",
          boothNumber: "101",
          queueLevel: BoothQueueLevel.NO_QUEUE,
          estimatedWaitMins: 2,
          crowdNotes: "Clear entry",
          reportedByName: "Ramesh Kulkarni",
          recordedAt: now,
          notifiedSupportersCount: 14,
        },
      ]);
      prisma.supporterQueueAlert.findMany.mockResolvedValue([]);
      prisma.turnoutWarRoomAlert.findMany.mockResolvedValue([]);

      const result = await service.getQueueOverview(tenantId);

      expect(result.boothStatuses).toHaveLength(2);
      expect(result.boothStatuses[0]).toMatchObject({
        boothNumber: "101",
        queueLevel: BoothQueueLevel.NO_QUEUE,
        estimatedWaitMins: 2,
        notifiedSupportersCount: 14,
      });
      expect(result.boothStatuses[1]).toMatchObject({
        boothNumber: "102",
        queueLevel: BoothQueueLevel.LOW,
        estimatedWaitMins: 5,
      });
    });
  });

  describe("reportBoothQueue", () => {
    it("should throw NotFoundException if polling booth does not exist", async () => {
      prisma.pollingBooth.findFirst.mockResolvedValue(null);

      await expect(
        service.reportBoothQueue(tenantId, mockActor, {
          boothNumber: "999",
          queueLevel: BoothQueueLevel.LOW,
          estimatedWaitMins: 5,
          autoTriggerAlerts: true,
          channel: QueueAlertChannel.WHATSAPP,
          targetSegment: "SENIOR_AND_WORKING",
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("should log queue status and trigger WhatsApp alerts for unvoted seniors & working supporters when queue is LOW", async () => {
      prisma.pollingBooth.findFirst.mockResolvedValue({
        id: "booth-101",
        boothNumber: "101",
        boothName: "Nutan Vidyalaya",
      });
      prisma.voter.findMany.mockResolvedValue([
        { id: "v-1", name: "Suresh Patil", phone: "9822011223", age: 64, occupation: "Retired" },
        { id: "v-2", name: "Rajesh Verma", phone: "9822033001", age: 42, occupation: "Engineer" },
      ]);
      prisma.boothQueueStatusLog.create.mockImplementation(async ({ data }: any) => data);
      prisma.supporterQueueAlert.create.mockImplementation(async ({ data }: any) => data);

      const res = await service.reportBoothQueue(tenantId, mockActor, {
        boothNumber: "101",
        queueLevel: BoothQueueLevel.NO_QUEUE,
        estimatedWaitMins: 2,
        crowdNotes: "Zero queue at Gate 1",
        autoTriggerAlerts: true,
        channel: QueueAlertChannel.WHATSAPP,
        targetSegment: "SENIOR_AND_WORKING",
      });

      expect(prisma.voter.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.boothQueueStatusLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            boothNumber: "101",
            autoAlertTriggered: true,
            notifiedSupportersCount: 2,
          }),
        }),
      );
      expect(prisma.supporterQueueAlert.create).toHaveBeenCalledTimes(1);
      expect(res.notifiedCount).toBe(2);
      expect(res.messageText).toContain("no queue at Booth No. 101");
    });

    it("should log queue status without triggering alerts when queue is HEAVY", async () => {
      prisma.pollingBooth.findFirst.mockResolvedValue({
        id: "booth-102",
        boothNumber: "102",
        boothName: "Saraswati Mandir",
      });
      prisma.boothQueueStatusLog.create.mockImplementation(async ({ data }: any) => data);

      const res = await service.reportBoothQueue(tenantId, mockActor, {
        boothNumber: "102",
        queueLevel: BoothQueueLevel.HEAVY,
        estimatedWaitMins: 30,
        autoTriggerAlerts: true,
        channel: QueueAlertChannel.WHATSAPP,
        targetSegment: "SENIOR_AND_WORKING",
      });

      expect(prisma.voter.findMany).not.toHaveBeenCalled();
      expect(prisma.supporterQueueAlert.create).not.toHaveBeenCalled();
      expect(res.notifiedCount).toBe(0);
      expect(res.messageText).toBeNull();
    });
  });

  describe("evaluatePredictiveTurnoutAlerts", () => {
    it("should create war-room alerts for lagging booths without duplicating existing OPEN alerts", async () => {
      prisma.pollingBooth.findMany.mockResolvedValue([
        { id: "b1", boothNumber: "101", boothName: "Booth 101", totalVoters: 100 },
        { id: "b2", boothNumber: "102", boothName: "Booth 102", totalVoters: 100 },
        { id: "b3", boothNumber: "103", boothName: "Booth 103", totalVoters: 100 },
      ]);
      prisma.voter.groupBy.mockResolvedValue([
        { boothNumber: "101", _count: { _all: 55 } }, // 55% > 45% expected (ok)
        { boothNumber: "102", _count: { _all: 20 } }, // 20% < 45% (already OPEN)
        { boothNumber: "103", _count: { _all: 25 } }, // 25% < 45% (newly lagging)
      ]);
      prisma.turnoutWarRoomAlert.findMany
        .mockResolvedValueOnce([{ boothNumber: "102" }])
        .mockResolvedValueOnce([{ boothNumber: "102" }, { boothNumber: "103" }]);

      const res = await service.evaluatePredictiveTurnoutAlerts(tenantId, {
        expectedTurnoutPct: 45,
        checkpointLabel: "11:00 AM",
      });

      expect(prisma.turnoutWarRoomAlert.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              boothNumber: "103",
              actualTurnoutPct: 25,
              expectedTurnoutPct: 45,
              gapPct: 20,
            }),
          ]),
        }),
      );
      expect(res.newlyTriggeredCount).toBe(1);
    });
  });

  describe("updateTurnoutAlert", () => {
    it("should update dispatch status and vehicle count", async () => {
      prisma.turnoutWarRoomAlert.findFirst.mockResolvedValue({ id: "twa-1", organizationId: tenantId });
      prisma.turnoutWarRoomAlert.update.mockResolvedValue({
        id: "twa-1",
        status: TurnoutAlertStatus.DISPATCHED_VEHICLES,
        vehiclesDispatched: 2,
      });

      const updated = await service.updateTurnoutAlert(tenantId, mockActor, "twa-1", {
        status: TurnoutAlertStatus.DISPATCHED_VEHICLES,
        vehiclesDispatched: 2,
        actionNotes: "Sent 2 autos to Booth 102",
      });

      expect(updated.status).toBe(TurnoutAlertStatus.DISPATCHED_VEHICLES);
      expect(updated.vehiclesDispatched).toBe(2);
    });

    it("should throw NotFoundException for unknown alert ID", async () => {
      prisma.turnoutWarRoomAlert.findFirst.mockResolvedValue(null);

      await expect(
        service.updateTurnoutAlert(tenantId, mockActor, "missing-id", {
          status: TurnoutAlertStatus.RESOLVED,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
