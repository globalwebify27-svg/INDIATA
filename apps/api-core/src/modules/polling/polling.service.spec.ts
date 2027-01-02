import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { PollingService } from "./polling.service";
import { WhatsappProviderService } from "./whatsapp-provider.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  BroadcastScope,
  BroadcastPriority,
  BoothTurnoutPaceStatus,
  LowCrowdAlertFlowType,
  LowCrowdAlertStatus,
  UserRole,
} from "@rajtantra/common-types";

describe("PollingService", () => {
  let service: PollingService;
  let prisma: any;

  const tenantId = "org-kasba-001";
  const actorId = "user-cadmin-01";

  beforeEach(async () => {
    prisma = {
      pollingBooth: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      voter: {
        count: jest.fn(),
        groupBy: jest.fn(),
        findMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      lowCrowdAlertBatch: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      lowCrowdAlertRecipient: {
        createMany: jest.fn(),
      },
      $transaction: jest.fn(),
      boothHourlyTurnoutLog: {
        findMany: jest.fn(),
        create: jest.fn(),
      },
      voterTurnoutAudit: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
      broadcastNotification: {
        count: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
    };

    prisma.$transaction.mockImplementation(async (arg: any) => {
      if (typeof arg === "function") return arg(prisma);
      return Promise.all(arg);
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PollingService,
        WhatsappProviderService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PollingService>(PollingService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("seeks polling rows without a second count or tenant-wide grouping", async () => {
    const booth = { id: "a", boothNumber: "1", registered: 100, voted: 75 };
    prisma.$queryRaw = jest.fn().mockResolvedValueOnce([booth, { ...booth, id: "b" }])
      .mockResolvedValueOnce([booth]).mockResolvedValueOnce([{ n: 2 }]).mockResolvedValueOnce([]);
    const page = await service.getBoothTurnoutList(tenantId, { limit: 1 });
    if (Array.isArray(page)) throw new Error("Expected a paginated response");
    expect(page.meta).toMatchObject({ totalRecords: 2, hasMore: true });
    await service.getBoothTurnoutList(tenantId, { limit: 1, cursor: page.meta.nextCursor!, skipCount: true });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(4);
    expect(prisma.voter.groupBy).not.toHaveBeenCalled();
  });

  describe("getLiveTelemetry", () => {
    it("computes live turnout percentage and pace classifications", async () => {
      prisma.pollingBooth.findMany.mockResolvedValue([
        {
          id: "b-01",
          boothNumber: "101",
          boothName: "Navbharat Room 1",
          totalVoters: 1000,
          maleVoters: 500,
          femaleVoters: 500,
          lastTurnout: 65.0,
          projectedTurnout: 70.0,
        },
      ]);

      prisma.voter.count
        .mockResolvedValueOnce(1000) // total
        .mockResolvedValueOnce(550)  // voted
        .mockResolvedValueOnce(300)  // male voted
        .mockResolvedValueOnce(250); // female voted

      prisma.boothHourlyTurnoutLog.findMany.mockResolvedValue([
        { timeSlot: "07:00 - 09:00", totalVoted: 120 },
        { timeSlot: "09:00 - 11:00", totalVoted: 200 },
      ]);

      const telemetry = await service.getLiveTelemetry(tenantId);

      expect(telemetry.turnoutPercentage).toBe(55.0);
      expect(telemetry.votesCast).toBe(550);
      expect(telemetry.remainingVoters).toBe(450);
      expect(telemetry.demographics.maleVoted).toBe(300);
      expect(telemetry.timeSlots).toHaveLength(7);
      expect(telemetry.paceSummary).toBeDefined();
    });

    it("returns zero KPIs when booth and voter vote counts are zero", async () => {
      prisma.pollingBooth.findMany.mockResolvedValue([
        {
          id: "b-01",
          boothNumber: "101",
          boothName: "Navbharat Room 1",
          totalVoters: 1000,
          maleVoters: 500,
          femaleVoters: 500,
          lastTurnout: 65.0,
          projectedTurnout: 70.0,
        },
      ]);

      prisma.voter.count
        .mockResolvedValueOnce(1000) // total
        .mockResolvedValueOnce(0)    // voted
        .mockResolvedValueOnce(0)    // male voted
        .mockResolvedValueOnce(0);   // female voted

      prisma.boothHourlyTurnoutLog.findMany.mockResolvedValue([]);

      const telemetry = await service.getLiveTelemetry(tenantId);

      expect(telemetry.votesCast).toBe(0);
      expect(telemetry.turnoutPercentage).toBe(0);
      expect(telemetry.verifiedTurnoutPercentage).toBe(0);
      expect(telemetry.remainingVoters).toBe(1000);
      expect(telemetry.timeSlots.every((slot) => slot.votes === 0 && slot.percentage === 0)).toBe(true);
    });
  });

  describe("getBoothTurnoutList", () => {
    it("returns list of booths with turnout pace", async () => {
      prisma.pollingBooth.findMany.mockResolvedValue([
        {
          id: "b-01",
          boothNumber: "101",
          boothName: "Navbharat Room 1",
          locality: "Kothrud",
          totalVoters: 1000,
          maleVoters: 520,
          femaleVoters: 480,
          lastTurnout: 68.0,
          bloName: "Sanjay Kulkarni",
          bloPhone: "+919822011234",
        },
      ]);

      prisma.voter.groupBy
        .mockResolvedValueOnce([{ boothNumber: "101", _count: 1000 }]) // registered
        .mockResolvedValueOnce([{ boothNumber: "101", _count: 670 }]); // voted

      const list = await service.getBoothTurnoutList(tenantId);
      if (!Array.isArray(list)) throw Error("Expected legacy list");

      expect(list).toHaveLength(1);
      expect(list[0]?.turnoutPercentage).toBe(67.0);
      expect(list[0]?.status).toBe(BoothTurnoutPaceStatus.AHEAD);
    });

    it("returns 0 votesCast and 0% turnout when no voters have voted", async () => {
      prisma.pollingBooth.findMany.mockResolvedValue([
        {
          id: "b-01",
          boothNumber: "101",
          boothName: "Navbharat Room 1",
          locality: "Kothrud",
          totalVoters: 1000,
          maleVoters: 520,
          femaleVoters: 480,
          lastTurnout: 60.0,
          bloName: "Sanjay Kulkarni",
          bloPhone: "+919822011234",
        },
      ]);

      prisma.voter.groupBy
        .mockResolvedValueOnce([{ boothNumber: "101", _count: 1000 }])
        .mockResolvedValueOnce([]);

      const list = await service.getBoothTurnoutList(tenantId);
      if (!Array.isArray(list)) throw Error("Expected legacy list");

      expect(list).toHaveLength(1);
      expect(list[0]?.votesCast).toBe(0);
      expect(list[0]?.turnoutPercentage).toBe(0);
      expect(list[0]?.remainingVoters).toBe(1000);
      expect(list[0]?.maleVoted).toBe(0);
      expect(list[0]?.femaleVoted).toBe(0);
    });
  });

  describe("recordHourlyTurnout", () => {
    it("creates hourly turnout log and auto-computes cumulative percentage", async () => {
      prisma.pollingBooth.findUnique.mockResolvedValue({
        id: "b-01",
        totalVoters: 1000,
      });

      prisma.boothHourlyTurnoutLog.create.mockResolvedValue({
        id: "log-01",
        boothNumber: "101",
        timeSlot: "09:00 - 11:00",
        totalVoted: 300,
        cumulativePct: 30.0,
      });

      const res = await service.recordHourlyTurnout(tenantId, {
        boothNumber: "101",
        timeSlot: "09:00 - 11:00",
        maleVoted: 160,
        femaleVoted: 140,
      });

      expect(res.id).toBe("log-01");
      expect(prisma.boothHourlyTurnoutLog.create).toHaveBeenCalled();
    });

    it("throws NotFoundException if booth does not exist", async () => {
      prisma.pollingBooth.findUnique.mockResolvedValue(null);

      await expect(
        service.recordHourlyTurnout(tenantId, {
          boothNumber: "999",
          timeSlot: "09:00 - 11:00",
          maleVoted: 10,
          femaleVoted: 10,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("triggerLpianeMobilizationAlert", () => {
    it("dispatches automated alert for critical lag booth", async () => {
      prisma.pollingBooth.findUnique.mockResolvedValue({
        id: "b-01",
        boothNumber: "103",
        boothName: "Dr. Babasaheb Ambedkar Samaj Mandir",
      });

      prisma.broadcastNotification.create.mockResolvedValue({
        id: "notif-01",
        sentAt: new Date(),
      });

      const res = await service.triggerLpianeMobilizationAlert(tenantId, actorId, "103");

      expect(res.success).toBe(true);
      expect(res.alertDispatched).toBe(true);
      expect(res.boothNumber).toBe("103");
      expect(prisma.broadcastNotification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            scope: BroadcastScope.BOOTH_SPECIFIC,
            priority: BroadcastPriority.URGENT,
            targetBoothNumber: "103",
          }),
        }),
      );
    });
  });

  describe("sendLowCrowdAlert", () => {
    const karyakartaUser = {
      id: "k-1",
      email: null,
      phone: "+919876543210",
      name: "Suresh Patil",
      role: UserRole.KARYAKARTA,
      organizationId: tenantId,
      hasAiSeat: false,
    };

    it("Flow A (ONE_ON_ONE): generates pre-filled wa.me link and skips missing mobile numbers", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      prisma.voter.findMany.mockResolvedValue([
        { id: "v1", name: "Ramesh Kulkarni", boothNumber: "101", phone: "9822011223", whatsapp: null },
        { id: "v2", name: "NoPhone Voter", boothNumber: "101", phone: null, whatsapp: null },
      ]);
      prisma.lowCrowdAlertBatch.create.mockResolvedValue({ id: "batch-1" });
      prisma.lowCrowdAlertRecipient.createMany.mockResolvedValue({ count: 2 });

      const res = await service.sendLowCrowdAlert(tenantId, karyakartaUser, {
        voterIds: ["v1", "v2"],
        flowType: LowCrowdAlertFlowType.ONE_ON_ONE,
      });

      expect(res.status).toBe(LowCrowdAlertStatus.REDIRECTED_WA_ME);
      expect(res.skippedMissingMobile).toBe(1);
      expect(res.redirects).toHaveLength(1);
      expect(res.redirects[0]?.waMeUrl).toContain("https://wa.me/919822011223?text=");
      expect(res.redirects[0]?.waMeUrl).toContain("Booth%20101%20crowd%20is%20low%2C%20come%20and%20vote!");
    });

    it("Flow B (BULK_API): fails explicitly when provider credentials are unconfigured without faking Sent", async () => {
      delete process.env.WHATSAPP_PROVIDER;
      delete process.env.WHATSAPP_ACCESS_TOKEN;
      delete process.env.WHATSAPP_PHONE_NUMBER_ID;

      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      prisma.voter.findMany.mockResolvedValue([
        { id: "v1", name: "Ramesh Kulkarni", boothNumber: "101", phone: "9822011223", whatsapp: null },
      ]);
      prisma.lowCrowdAlertBatch.create.mockResolvedValue({ id: "batch-2" });
      prisma.lowCrowdAlertRecipient.createMany.mockResolvedValue({ count: 1 });

      const res = await service.sendLowCrowdAlert(tenantId, karyakartaUser, {
        voterIds: ["v1"],
        flowType: LowCrowdAlertFlowType.BULK_API,
      });

      expect(res.providerConfigured).toBe(false);
      expect(res.confirmed).toBe(false);
      expect(res.sentCount).toBe(0);
      expect(res.failedCount).toBe(1);
      expect(res.status).toBe(LowCrowdAlertStatus.FAILED);
      expect(res.errors[0]).toContain("not configured");
    });

    it("Flow B (BULK_API): marks SENT with providerMessageId only upon HTTP 2xx confirmation", async () => {
      process.env.WHATSAPP_PROVIDER = "META_CLOUD";
      process.env.WHATSAPP_ACCESS_TOKEN = "test-wa-token";
      process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: async () => JSON.stringify({ messages: [{ id: "wamid.HBgM12345" }] }),
      }) as any;

      try {
        prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
        prisma.voter.findMany.mockResolvedValue([
          { id: "v1", name: "Ramesh Kulkarni", boothNumber: "101", phone: "9822011223", whatsapp: null },
        ]);
        prisma.lowCrowdAlertBatch.create.mockResolvedValue({ id: "batch-3" });
        prisma.lowCrowdAlertRecipient.createMany.mockResolvedValue({ count: 1 });

        const res = await service.sendLowCrowdAlert(tenantId, karyakartaUser, {
          voterIds: ["v1"],
          flowType: LowCrowdAlertFlowType.BULK_API,
        });

        expect(res.providerConfigured).toBe(true);
        expect(res.confirmed).toBe(true);
        expect(res.sentCount).toBe(1);
        expect(res.failedCount).toBe(0);
        expect(res.status).toBe(LowCrowdAlertStatus.SENT);
        expect(prisma.lowCrowdAlertRecipient.createMany).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.arrayContaining([
              expect.objectContaining({
                status: LowCrowdAlertStatus.SENT,
                providerMessageId: "wamid.HBgM12345",
              }),
            ]),
          }),
        );
      } finally {
        global.fetch = originalFetch;
        delete process.env.WHATSAPP_PROVIDER;
        delete process.env.WHATSAPP_ACCESS_TOKEN;
        delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      }
    });
  });
});
