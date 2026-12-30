import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PlanType } from "@prisma/client";
import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { SubscriptionsService } from "./subscriptions.service";

describe("SubscriptionsService", () => {
  const candidateUser: AuthenticatedUser = {
    id: "user-cand-1",
    email: "cand@example.com",
    phone: "+919822099000",
    name: "Adv. Vikram Patil",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: "org-1",
    hasAiSeat: false,
  };

  const superAdminUser: AuthenticatedUser = {
    id: "user-admin-1",
    email: "admin@example.com",
    phone: "+919999999999",
    name: "Rajeev Deshmukh",
    role: UserRole.SUPER_ADMIN,
    organizationId: null,
    hasAiSeat: true,
  };

  const distributorUser: AuthenticatedUser = {
    id: "user-dist-1",
    email: "dist@mahamedia.com",
    phone: "+919822099881",
    name: "Rajesh Patil",
    role: UserRole.DISTRIBUTOR,
    organizationId: null,
    hasAiSeat: false,
    distributorId: "DIS-101",
  };

  const createMockPrisma = () => {
    const mockTx = {
      subscriptionRequest: {
        update: jest.fn(),
      },
      organization: {
        update: jest.fn(),
      },
    };
    const prisma = {
      organization: {
        findUnique: jest.fn(),
      },
      subscriptionRequest: {
        findFirst: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      distributor: {
        findFirst: jest.fn(),
      },
      partnerStoreConfig: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
        cb(mockTx),
      ),
      __tx: mockTx,
    };
    return prisma;
  };

  it("submits 1-month Office subscription request with OFFICE_1M planType and links org distributor", async () => {
    const prisma = createMockPrisma();
    prisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      distributor: { id: "DIS-101", companyName: "MahaMedia" },
    });
    prisma.subscriptionRequest.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "subreq-1",
        ...data,
      }),
    );

    const service = new SubscriptionsService(prisma as never);
    const created = await service.submitRequest(candidateUser, {
      candidateName: "Adv. Vikram Patil",
      partyName: "Rashtriya Vikas Morcha",
      state: "Maharashtra",
      electionType: "Vidhan Sabha Assembly Elections",
      constituency: "215 - Kasba Peth Assembly",
      module: "OFFICE",
      planName: "Office – 1 Month with AI Mode",
      durationLabel: "1 Month Access",
      durationMonths: 1,
      hasAiMode: true,
    });

    expect(created.status).toBe("PENDING");
    expect(created.planType).toBe(PlanType.OFFICE_1M);
    expect(created.distributorId).toBe("DIS-101");
    expect(created.referenceId).toMatch(/^REQ-IND-\d{4}-\d{3}$/);
  });

  it("approves a pending request and activates the linked organization", async () => {
    const prisma = createMockPrisma();
    prisma.subscriptionRequest.findUnique.mockResolvedValue({
      id: "subreq-1",
      referenceId: "REQ-IND-2026-884",
      organizationId: "org-1",
      planType: PlanType.ELECTION_MODULE,
      hasAiMode: true,
      state: "Maharashtra",
      electionType: "Lok Sabha General Elections",
      constituency: "34 - Pune Parliamentary Constituency",
      status: "PENDING",
    });
    prisma.__tx.subscriptionRequest.update.mockResolvedValue({
      id: "subreq-1",
      status: "ACTIVE",
    });

    const service = new SubscriptionsService(prisma as never);
    const res = await service.decideRequest("subreq-1", superAdminUser, {
      decision: "APPROVE",
    });

    expect(res.status).toBe("ACTIVE");
    expect(prisma.__tx.organization.update).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: "org-1", status: { not: "PENDING" } }),
      data: expect.objectContaining({
        status: "ACTIVE",
        planType: PlanType.ELECTION_MODULE,
        hasAiMode: true,
        constituencyName: "34 - Pune Parliamentary Constituency",
      }),
    });
  });

  it("rejects approving missing or already processed requests", async () => {
    const prisma = createMockPrisma();
    prisma.subscriptionRequest.findUnique.mockResolvedValueOnce(null);
    const service = new SubscriptionsService(prisma as never);

    await expect(
      service.decideRequest("missing", superAdminUser, { decision: "APPROVE" }),
    ).rejects.toThrow(NotFoundException);

    prisma.subscriptionRequest.findUnique.mockResolvedValueOnce({
      id: "subreq-1",
      referenceId: "REQ-IND-2026-884",
      status: "ACTIVE",
    });
    await expect(
      service.decideRequest("subreq-1", superAdminUser, { decision: "DECLINE" }),
    ).rejects.toThrow(BadRequestException);
  });

  it("scopes distributor referred requests strictly by distributorId", async () => {
    const prisma = createMockPrisma();
    prisma.subscriptionRequest.findMany.mockResolvedValue([]);
    const service = new SubscriptionsService(prisma as never);

    await service.listDistributorReferredRequests(distributorUser);

    expect(prisma.subscriptionRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { distributorId: "DIS-101" },
      }),
    );
  });

  it("returns default partner store config when none saved and upserts updates", async () => {
    const prisma = createMockPrisma();
    prisma.partnerStoreConfig.findUnique.mockResolvedValue(null);
    const service = new SubscriptionsService(prisma as never);

    const def = await service.getStoreConfig();
    expect(def.printerOrderPhone).toBe("+91 98220 99000");

    prisma.partnerStoreConfig.upsert.mockImplementation(
      async ({ create }: { create: Record<string, unknown> }) => create,
    );
    const saved = await service.updateStoreConfig(superAdminUser, {
      storeBaseUrl: "https://shop.indata.in",
      evmDemoUrl: "https://shop.indata.in/evm",
      voterKioskUrl: "https://shop.indata.in/kiosk",
      merchandiseUrl: "https://shop.indata.in/kits",
      printerOrderPhone: "+91 98000 11223",
    });
    expect(saved.storeBaseUrl).toBe("https://shop.indata.in");
    expect(saved.printerOrderPhone).toBe("+91 98000 11223");
  });
});
