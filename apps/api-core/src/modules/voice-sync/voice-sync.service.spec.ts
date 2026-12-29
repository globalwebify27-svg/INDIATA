import { ForbiddenException } from "@nestjs/common";
import { UserRole, VoterClassification } from "@rajtantra/common-types";
import { VoiceSyncService } from "./voice-sync.service";

describe("VoiceSyncService", () => {
  const buildService = (opts?: {
    hasAiMode?: boolean;
    hasAiSeat?: boolean;
    assignedBooths?: string;
  }) => {
    const mockTx = {
      voter: {
        update: jest.fn().mockResolvedValue({
          id: "v-1",
          name: "Rajesh Verma",
          phone: "9822144001",
          classification: VoterClassification.STRONG_SUPPORTER,
          scheme: "PM Awas Yojana",
        }),
      },
      issueTicket: {
        create: jest.fn().mockResolvedValue({
          id: "tkt-1",
          ticketNumber: "TKT-2026-100001",
          category: "Water Supply",
        }),
      },
    };

    const prisma: any = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: "org-1",
          name: "Kasba War Room",
          hasAiMode: opts?.hasAiMode ?? true,
        }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "u-kar",
          hasAiSeat: opts?.hasAiSeat ?? true,
          status: "ACTIVE", assignedBooths: opts?.assignedBooths ?? '["101"]',
        }),
      },
      voter: {
        findFirst: jest.fn().mockResolvedValue({
          id: "v-1",
          name: "Rajesh Verma",
          phone: null,
          boothNumber: "101",
          address: "Kasba Peth",
        }),
      },
      $transaction: jest.fn((fn: any) => fn(mockTx)),
    };

    return {
      service: new VoiceSyncService(prisma),
      prisma,
      mockTx,
    };
  };

  it("blocks Voice Auto-Fill when candidate workspace lacks AI subscription", async () => {
    const { service } = buildService({ hasAiMode: false });
    await expect(
      service.parseTranscript(
        "org-1",
        {
          id: "u-cand",
          email: "c@indiata.in",
          phone: "9822000001",
          name: "Candidate",
          role: UserRole.CANDIDATE_ADMIN,
          organizationId: "org-1",
          hasAiSeat: true,
        },
        { voterId: "v-1", transcript: "strong supporter", languageHint: "auto" },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("blocks Karyakarta when neither AI seat nor AI_MODE permission is assigned", async () => {
    const { service } = buildService({ hasAiMode: true, hasAiSeat: false, assignedBooths: '["101"]' });
    await expect(
      service.getEligibility("org-1", {
        id: "u-kar",
        email: null,
        phone: "9822100001",
        name: "Karyakarta",
        role: UserRole.KARYAKARTA,
        organizationId: "org-1",
        hasAiSeat: false,
      }),
    ).resolves.toMatchObject({ enabled: false });
  });

  it("parses mixed Marathi/English transcript into structured voter & ticket fields", async () => {
    const { service } = buildService({ hasAiMode: true, hasAiSeat: true });
    const result = await service.parseTranscript(
      "org-1",
      {
        id: "u-cand",
        email: "c@indiata.in",
        phone: "9822000001",
        name: "Candidate",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-1",
        hasAiSeat: true,
      },
      {
        voterId: "v-1",
        transcript:
          "Mobile 98221 44001, strong supporter, water supply issue in lane, availing PM Awas Yojana",
        languageHint: "auto",
      },
    );

    expect(result.parsed.phone).toBe("9822144001");
    expect(result.parsed.classification).toBe(VoterClassification.STRONG_SUPPORTER);
    expect(result.parsed.grievanceCategory).toBe("Water Supply");
    expect(result.parsed.scheme).toBe("PM Awas Yojana");
  });

  it("applies parsed updates and creates an IssueTicket when grievance is present", async () => {
    const { service, mockTx } = buildService({ hasAiMode: true, hasAiSeat: true });
    const result = await service.applyVoiceUpdates(
      "org-1",
      {
        id: "u-cand",
        email: "c@indiata.in",
        phone: "9822000001",
        name: "Candidate",
        role: UserRole.CANDIDATE_ADMIN,
        organizationId: "org-1",
        hasAiSeat: true,
      },
      {
        voterId: "v-1",
        phone: "9822144001",
        classification: VoterClassification.STRONG_SUPPORTER,
        scheme: "PM Awas Yojana",
        grievanceCategory: "Water Supply",
        grievanceDescription: "Low pressure in lane",
      },
    );

    expect(mockTx.voter.update).toHaveBeenCalled();
    expect(mockTx.issueTicket.create).toHaveBeenCalled();
    expect(result.ticketCreated).toBeTruthy();
    expect(result.appliedFields).toContain("issueTicket");
  });
});
