import { Test, TestingModule } from "@nestjs/testing";
import { NotFoundException } from "@nestjs/common";
import { SurveysService } from "./surveys.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  UserRole,
  AuthenticatedUser,
  SlipChannel,
  SlipStatus,
  TicketPriority,
  TicketStatus,
  CorrectionStatus,
} from "@rajtantra/common-types";

describe("SurveysService", () => {
  let service: SurveysService;
  let prisma: any;

  const tenantId = "org-kasba-001";
  const actorId = "user-karyakarta-01";

  beforeEach(async () => {
    prisma = {
      voterSurveyRecord: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      voterSlipDispatch: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      issueTicket: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      voterCorrectionRequest: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      voter: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((work) => typeof work === "function" ? work(prisma) : Promise.all(work)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SurveysService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SurveysService>(SurveysService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("Surveys Management", () => {
    it("findAllSurveys returns paginated list of surveys", async () => {
      prisma.voterSurveyRecord.count.mockResolvedValue(1);
      prisma.voterSurveyRecord.findMany.mockResolvedValue([
        {
          id: "survey-01",
          welfareScheme: "PM Awas",
          voter: { name: "Rajesh Verma" },
          karyakarta: { name: "Suresh Patil" },
        },
      ]);

      const result = await service.findAllSurveys(tenantId, {
        page: 1,
        limit: 20,
        sortBy: "createdAt",
        sortOrder: "desc",
      });

      expect(result.surveys).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it("getSurveyStats returns breakdown and geotagged percentage", async () => {
      prisma.voterSurveyRecord.count
        .mockResolvedValueOnce(10) // total
        .mockResolvedValueOnce(8); // geotagged
      prisma.voterSurveyRecord.findMany.mockResolvedValue([
        { welfareScheme: "PM Awas" },
        { welfareScheme: "PM Awas" },
        { welfareScheme: "Ladki Bahin" },
      ]);

      const stats = await service.getSurveyStats(tenantId);
      expect(stats.totalSurveys).toBe(10);
      expect(stats.geotaggedSurveys).toBe(8);
      expect(stats.geotaggedPercent).toBe(80.0);
      expect(stats.schemeBreakdown).toHaveLength(2);
    });

    it("createSurvey successfully inserts record and marks voter visited", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "voter-01" });
      const createdSurvey = { id: "survey-new", voterId: "voter-01", isGeotagged: true };
      prisma.voterSurveyRecord.create.mockResolvedValue(createdSurvey);
      prisma.voter.update.mockResolvedValue({ id: "voter-01", isVisited: true });

      const res = await service.createSurvey(tenantId, actorId, {
        voterId: "voter-01",
        welfareScheme: "PM Awas",
        gpsLat: 18.52043,
        gpsLng: 73.85674,
      });

      expect(res.id).toBe("survey-new");
      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "voter-01", organizationId: tenantId },
          data: expect.objectContaining({ isVisited: true }),
        }),
      );
    });

    it("createSurvey throws NotFoundException if voter does not exist", async () => {
      prisma.voter.findFirst.mockResolvedValue(null);

      await expect(
        service.createSurvey(tenantId, actorId, { voterId: "non-existent" }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe("ECI Voter Slips", () => {
    it("findAllSlips returns list of dispatched slips", async () => {
      prisma.voterSlipDispatch.count.mockResolvedValue(1);
      prisma.voterSlipDispatch.findMany.mockResolvedValue([
        {
          id: "slip-01",
          channel: SlipChannel.WHATSAPP_DIGITAL,
          status: SlipStatus.DELIVERED,
        },
      ]);

      const res = await service.findAllSlips(tenantId, {
        page: 1,
        limit: 20,
        sortBy: "dispatchedAt",
        sortOrder: "desc",
      });

      expect(res.slips).toHaveLength(1);
      expect(res.meta.total).toBe(1);
    });

    it("dispatchSlip creates slip record", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "voter-01" });
      prisma.voterSlipDispatch.create.mockResolvedValue({
        id: "slip-new",
        channel: SlipChannel.WHATSAPP_DIGITAL,
        status: SlipStatus.DELIVERED,
      });

      const res = await service.dispatchSlip(tenantId, actorId, {
        voterId: "voter-01",
        channel: SlipChannel.WHATSAPP_DIGITAL,
        status: SlipStatus.DELIVERED,
      });

      expect(res.id).toBe("slip-new");
      expect(prisma.voterSlipDispatch.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            voterId: "voter-01",
            channel: SlipChannel.WHATSAPP_DIGITAL,
            status: SlipStatus.DELIVERED,
          }),
        }),
      );
    });

    it("dispatchBulkSlips creates slips in batch", async () => {
      prisma.voter.findMany.mockResolvedValue([{ id: "v-01" }, { id: "v-02" }]);
      prisma.voterSlipDispatch.createMany.mockResolvedValue({ count: 2 });

      const res = await service.dispatchBulkSlips(tenantId, actorId, {
        voterIds: ["v-01", "v-02"],
        channel: SlipChannel.PHYSICAL_DELIVERY,
        status: SlipStatus.PRINTED,
      });

      expect(res.success).toBe(true);
      expect(res.totalDispatched).toBe(2);
    });
  });

  describe("Civic Issue Tickets", () => {
    it("createTicket generates unique ticket number and assigns defaults", async () => {
      prisma.voter.findFirst.mockResolvedValue({
        name: "Suresh Patil",
        phone: "+919876543210",
        boothNumber: "101",
      });

      prisma.issueTicket.create.mockResolvedValue({
        id: "tck-01",
        ticketNumber: "TCK-2026-1234",
        category: "Water Supply",
        priority: TicketPriority.HIGH,
        status: TicketStatus.NEW,
      });

      const res = await service.createTicket(tenantId, actorId, "Agent Name", {
        voterId: "v-01",
        category: "Water Supply",
        description: "Low pressure in line 4",
        priority: TicketPriority.HIGH,
        status: TicketStatus.NEW,
      });

      expect(res.ticketNumber).toBeDefined();
      expect(res.category).toBe("Water Supply");
    });

    it("updateTicket updates status and notes", async () => {
      prisma.issueTicket.findFirst.mockResolvedValue({
        id: "tck-01",
        ticketNumber: "TCK-2026-1234",
      });
      prisma.issueTicket.update.mockResolvedValue({
        id: "tck-01",
        status: TicketStatus.RESOLVED,
        resolutionNotes: "Fixed pipeline",
      });

      const res = await service.updateTicket(tenantId, "tck-01", {
        status: TicketStatus.RESOLVED,
        resolutionNotes: "Fixed pipeline",
      });

      expect(res.status).toBe(TicketStatus.RESOLVED);
    });
  });

  describe("Quarantine Voter Corrections", () => {
    it("createCorrection submits field change request", async () => {
      prisma.voter.findFirst.mockResolvedValue({ id: "v-01" });
      prisma.voterCorrectionRequest.create.mockResolvedValue({
        id: "corr-01",
        voterId: "v-01",
        status: CorrectionStatus.PENDING_WAR_ROOM,
      });

      const res = await service.createCorrection(tenantId, actorId, {
        voterId: "v-01",
        proposedDataJson: JSON.stringify({ phone: "+919999999999" }),
        reason: "Updated contact info on doorstep visit",
      });

      expect(res.id).toBe("corr-01");
      expect(res.status).toBe(CorrectionStatus.PENDING_WAR_ROOM);
    });

    it("reviewCorrection merges approved fields into voter record", async () => {
      prisma.voterCorrectionRequest.findFirst.mockResolvedValue({
        status: CorrectionStatus.PENDING_WAR_ROOM,
        id: "corr-01",
        voterId: "v-01",
        proposedDataJson: JSON.stringify({ phone: "+919999999999" }),
      });
      prisma.voterCorrectionRequest.update.mockResolvedValue({
        id: "corr-01",
        status: CorrectionStatus.APPROVED,
      });
      prisma.voter.update.mockResolvedValue({ id: "v-01" });

      const res = await service.reviewCorrection(tenantId, "admin-01", "corr-01", {
        status: "APPROVED",
      });

      expect(res.status).toBe(CorrectionStatus.APPROVED);
      expect(prisma.voter.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "v-01", organizationId: tenantId },
          data: { phone: "+919999999999" },
        }),
      );
    });
  });

  describe("field access", () => {
    const actor = { id: actorId, organizationId: tenantId, role: UserRole.KARYAKARTA } as AuthenticatedUser;
    const assignedBooths = JSON.stringify({ booths: ["5"], serialFrom: 1, serialTo: 200 });
    const scope = {
      organizationId: tenantId,
      boothNumber: { in: ["5"] },
      serialNumber: { gte: 1, lte: 200 },
    };

    beforeEach(() => {
      prisma.user = { findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE", assignedBooths }) };
    });

    it("rejects another booth and a voter outside the selected assignment", async () => {
      const ticket = { voterId: "v-1", voterBooth: "101" } as any;
      await expect(service.createTicket(tenantId, actorId, actor.name, ticket, actor)).rejects.toMatchObject({ status: 403 });
      expect(prisma.voter.findFirst).not.toHaveBeenCalled();
      prisma.voter.findFirst.mockResolvedValue(null);
      await expect(service.createTicket(tenantId, actorId, actor.name,
        { ...ticket, voterBooth: "5" }, actor)).rejects.toMatchObject({ status: 403 });
      expect(prisma.voter.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, id: ticket.voterId },
      }));
      expect(prisma.issueTicket.create).not.toHaveBeenCalled();
    });

    it("queues a scoped correction without changing the voter", async () => {
      const dto = { voterId: "v-1", proposedDataJson: JSON.stringify({ age: 40 }), reason: "Verified age" };
      prisma.voter.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: dto.voterId });
      await expect(service.createCorrection(tenantId, actorId, dto, actor)).rejects.toMatchObject({ status: 403 });
      await service.createCorrection(tenantId, actorId, dto, actor);
      expect(prisma.voterCorrectionRequest.create).toHaveBeenCalledTimes(1);
      expect(prisma.voterCorrectionRequest.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ organizationId: tenantId, status: CorrectionStatus.PENDING_WAR_ROOM, karyakartaId: actorId }),
      }));
      expect(prisma.voter.update).not.toHaveBeenCalled();
    });

    it("keeps the roll intact on rejection and blocks a second decision", async () => {
      prisma.voterCorrectionRequest.findFirst.mockResolvedValueOnce({ status: CorrectionStatus.PENDING_WAR_ROOM })
        .mockResolvedValueOnce({ status: CorrectionStatus.REJECTED });
      await service.reviewCorrection(tenantId, "reviewer", "request", { status: "REJECTED" });
      await expect(service.reviewCorrection(tenantId, "reviewer", "request", { status: "APPROVED" }))
        .rejects.toMatchObject({ status: 400 });
      expect(prisma.voter.update).not.toHaveBeenCalled();
      expect(prisma.voterCorrectionRequest.update).toHaveBeenCalledTimes(1);
    });

    it("checks the stored number and assignment before sending and records only confirmed slips", async () => {
      const provider = {
        isConfigured: () => true,
        normalizeIndianMobile: (value: string) => value,
        sendSlip: jest.fn().mockResolvedValueOnce({ confirmed: false }).mockResolvedValueOnce({ confirmed: true }),
      };
      const slips = new SurveysService(prisma, undefined, undefined, provider as any);
      const dto = { voterId: "v-1", voterIds: ["v-1"], recipient: "stored-recipient", message: "Voter slip" };
      const voter = { id: dto.voterId, phone: dto.recipient, boothNumber: "5" };
      prisma.voter.findMany.mockResolvedValue([voter]);
      await expect(slips.sendWhatsAppSlip(tenantId, actor, { ...dto, voterIds: ["v-1", "v-2"] }))
        .rejects.toMatchObject({ status: 403 });
      await expect(slips.sendWhatsAppSlip(tenantId, actor, { ...dto, recipient: "changed-recipient" }))
        .rejects.toMatchObject({ status: 400 });
      expect(provider.sendSlip).not.toHaveBeenCalled();
      await expect(slips.sendWhatsAppSlip(tenantId, actor, dto)).rejects.toMatchObject({ status: 502 });
      expect(prisma.voterSlipDispatch.createMany).not.toHaveBeenCalled();
      await expect(slips.sendWhatsAppSlip(tenantId, actor, dto)).resolves.toMatchObject({ accepted: true });
      expect(prisma.voterSlipDispatch.createMany).toHaveBeenCalledTimes(1);
    });

    it.each([null, { status: "ACTIVE", assignedBooths: "" }, { status: "INACTIVE", assignedBooths }])(
      "denies inactive or unassigned workers on reads and writes", async (account) => {
        prisma.user.findUnique.mockResolvedValue(account);
        await expect(service.findAllSurveys(tenantId, {} as any, actor)).rejects.toMatchObject({ status: 403 });
        await expect(service.createSurvey(tenantId, actor.id, { voterId: "v" } as any, actor))
          .rejects.toMatchObject({ status: 403 });
        expect(prisma.voterSurveyRecord.findMany).not.toHaveBeenCalled();
        expect(prisma.voterSurveyRecord.create).not.toHaveBeenCalled();
      },
    );

    it("uses the related voter in the tenant even if ticket metadata claims the assigned booth", async () => {
      prisma.issueTicket.findFirst.mockResolvedValue(null);
      await expect(service.updateTicket(tenantId, "T-201", {} as any, actor.id, actor))
        .rejects.toMatchObject({ status: 403 });
      expect(prisma.issueTicket.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ organizationId: tenantId, voter: scope }),
      }));
      expect(prisma.issueTicket.update).not.toHaveBeenCalled();
    });

    it("refuses a mixed bulk dispatch before inserting the first slip", async () => {
      prisma.voter.findMany.mockResolvedValue([{ id: "v-200", boothNumber: "5" }]);
      await expect(service.dispatchBulkSlips(tenantId, actor.id, {
        voterIds: ["v-200", "v-201"],
      } as any, actor)).rejects.toMatchObject({ status: 403 });
      expect(prisma.voter.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { ...scope, id: { in: ["v-200", "v-201"] } },
      }));
      expect(prisma.voterSlipDispatch.createMany).not.toHaveBeenCalled();
    });
  });
});
