import { ForbiddenException } from "@nestjs/common";
import { AiAssistantService } from "./ai-assistant.service";

describe("AiAssistantService", () => {
  const orgId = "org-1";

  function createService(overrides?: Record<string, Record<string, jest.Mock>>) {
    const mockPrisma: any = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          name: "Kasba Peth Campaign",
          constituencyName: "215 - Kasba Peth",
          hasAiMode: true,
        }),
      },
      voter: {
        count: jest.fn().mockResolvedValue(248),
        findMany: jest.fn().mockResolvedValue([
          {
            epicId: "WXE4829102",
            name: "Babanrao Shinde",
            age: 64,
            gender: "Male",
            phone: "+91 98221 44001",
            boothNumber: "125",
            boothName: "Garware College",
          },
        ]),
        groupBy: jest.fn().mockResolvedValue([
          { boothNumber: "101", _count: { _all: 320 } },
        ]),
      },
      issueTicket: {
        count: jest.fn().mockResolvedValue(5),
        findMany: jest.fn().mockResolvedValue([
          {
            ticketNumber: "TCK-2026-101",
            category: "Water Supply",
            voterName: "Suresh Patil",
            voterBooth: "101",
            priority: "HIGH",
            status: "NEW",
          },
        ]),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      voterSlipDispatch: {
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      ...overrides,
    };

    return { service: new AiAssistantService(mockPrisma), mockPrisma };
  }

  it("throws ForbiddenException if organization does not exist", async () => {
    const { service } = createService({
      organization: { findUnique: jest.fn().mockResolvedValue(null) },
    });

    await expect(service.runQuery(orgId, "Find voters")).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("filters voters by age and booth number", async () => {
    const { service, mockPrisma } = createService();

    const result = await service.runQuery(
      orgId,
      "Find voters above 60 in Booth 125",
    );

    expect(result.queryLabel).toContain("Booth = 125");
    expect(result.queryLabel).toContain("Age >= 60");
    expect(result.kpis[0]?.value).toBe(248);
    expect(result.table?.rows[0]?.[0]).toBe("WXE4829102");
    expect(mockPrisma.voter.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: orgId,
          boothNumber: "125",
          age: { gte: 60 },
        }),
      }),
    );
  });

  it("queries office tickets when asked about grievances", async () => {
    const { service } = createService();

    const result = await service.runQuery(orgId, "Show open office tickets");

    expect(result.queryLabel).toBe("Office & Grievance Ticket Query");
    expect(result.table?.rows[0]?.[0]).toBe("TCK-2026-101");
    expect(result.actionLink?.href).toBe("/candidate/office");
  });
});
