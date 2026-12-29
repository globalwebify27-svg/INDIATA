import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException } from "@nestjs/common";
import { PhoneBookService } from "./phone-book.service";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  PhoneBookSource,
  UserRole,
  VoterClassification,
} from "@rajtantra/common-types";

describe("PhoneBookService", () => {
  let service: PhoneBookService;
  let prisma: {
    voter: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    phoneBookContact: {
      findMany: jest.Mock;
      upsert: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
    };
    phoneBookSyncLog: {
      create: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
    };
  };

  const orgId = "org-kasba-01";
  const karyakartaUser: AuthenticatedUser = {
    id: "k-1",
    email: null,
    phone: "+919822000010",
    name: "Karyakarta Rajesh",
    role: UserRole.KARYAKARTA,
    organizationId: orgId,
    hasAiSeat: false,
  };
  const candidateUser: AuthenticatedUser = {
    id: "cand-1",
    email: "cand@rajtantra.in",
    phone: "+919822000001",
    name: "Anand Shinde",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: orgId,
    hasAiSeat: true,
  };

  beforeEach(async () => {
    prisma = {
      voter: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      phoneBookContact: {
        findMany: jest.fn(),
        upsert: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
      },
      phoneBookSyncLog: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhoneBookService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PhoneBookService>(PhoneBookService);
  });

  describe("syncContacts", () => {
    it("deduplicates mobile contacts, matches booth-scoped voters, and records sync log", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      prisma.voter.findMany.mockResolvedValue([
        {
          id: "v-1",
          name: "Ramesh Kulkarni",
          epicId: "MH/12/001",
          boothNumber: "101",
          classification: VoterClassification.STRONG_SUPPORTER,
          phone: "+91 98220 11223",
          whatsapp: null,
        },
      ]);
      prisma.phoneBookContact.findMany.mockResolvedValue([]);
      prisma.phoneBookContact.upsert.mockResolvedValue({});
      prisma.phoneBookSyncLog.create.mockResolvedValue({ id: "sync-1" });

      const res = await service.syncContacts(orgId, karyakartaUser, {
        deviceType: "ANDROID",
        contacts: [
          { name: "Ramesh K", phone: "+91 98220 11223" },
          { name: "Ramesh Dup", phone: "09822011223" },
          { name: "Suresh Unmapped", phone: "9822099999" },
        ],
      });

      expect(res.syncedCount).toBe(2);
      expect(res.newAdded).toBe(2);
      expect(res.matchedCount).toBe(1);
      expect(prisma.voter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: orgId,
            boothNumber: { in: ["101"] },
          }),
        }),
      );
      expect(prisma.phoneBookSyncLog.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("createManualContact", () => {
    it("saves unmatched EPIC without disclosing out-of-scope voters", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: JSON.stringify({ booths: ["101"], serialFrom: 2, serialTo: 9 }) });
      prisma.voter.findFirst.mockResolvedValue(null);

      await service.createManualContact(orgId, karyakartaUser, {
          name: "External Voter",
          phone: "9822012345",
        linkedEpicId: " mh/99/999 ",
      });
      expect(prisma.voter.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { organizationId: orgId, epicId: "MH/99/999", boothNumber: { in: ["101"] }, serialNumber: { gte: 2, lte: 9 } },
      }));
      expect(prisma.phoneBookContact.upsert).toHaveBeenCalledWith(expect.objectContaining({
        update: expect.objectContaining({ matchStatus: "UNMAPPED", linkedVoterId: null }),
      }));
    });
  });

  describe("listContacts RBAC & cross-portal duplicate grouping", () => {
    it("rejects Karyakarta trying to filter another owner's synced contacts", async () => {
      await expect(
        service.listContacts(orgId, karyakartaUser, {
          phoneStatus: "ALL",
          groupDuplicates: false,
          page: 1,
          limit: 50,
          ownerUserId: "cand-1",
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it("locks Karyakarta query strictly to ownerUserId = user.id", async () => {
      prisma.phoneBookContact.findMany.mockResolvedValue([]);
      prisma.phoneBookContact.count.mockResolvedValue(0);
      prisma.phoneBookSyncLog.findFirst.mockResolvedValue(null);
      prisma.phoneBookContact.groupBy.mockResolvedValue([]);

      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      await service.listContacts(orgId, karyakartaUser, {
        phoneStatus: "ALL",
        groupDuplicates: false,
        page: 1,
        limit: 50,
      });

      expect(prisma.phoneBookContact.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            organizationId: orgId,
            ownerUserId: "k-1",
          }),
        }),
      );
    });

    it("allows Candidate to view all org contacts and group duplicate numbers across owners", async () => {
      prisma.phoneBookContact.findMany.mockResolvedValue([
        {
          id: "c1",
          ownerUserId: "k-1",
          ownerRole: UserRole.KARYAKARTA,
          ownerName: "Karyakarta A",
          name: "Ramesh Kulkarni",
          phone: "+91 98220 11223",
          normalizedPhone: "9822011223",
          boothNumber: "101",
          linkedEpicId: "MH/12/001",
          source: PhoneBookSource.MOBILE_SYNC,
          syncedAt: new Date(),
          owner: { id: "k-1", name: "Karyakarta A", role: UserRole.KARYAKARTA },
          linkedVoter: { id: "v1", name: "Ramesh Kulkarni", epicId: "MH/12/001" },
        },
        {
          id: "c2",
          ownerUserId: "cand-1",
          ownerRole: UserRole.CANDIDATE_ADMIN,
          ownerName: "Anand Shinde",
          name: "R. Kulkarni Shop",
          phone: "9822011223",
          normalizedPhone: "9822011223",
          boothNumber: null,
          linkedEpicId: null,
          source: PhoneBookSource.MANUAL_ADD,
          syncedAt: new Date(),
          owner: { id: "cand-1", name: "Anand Shinde", role: UserRole.CANDIDATE_ADMIN },
          linkedVoter: null,
        },
      ]);
      prisma.phoneBookSyncLog.findFirst.mockResolvedValue(null);
      prisma.phoneBookContact.groupBy.mockResolvedValue([
        { ownerUserId: "k-1", _count: { _all: 1 } },
        { ownerUserId: "cand-1", _count: { _all: 1 } },
      ]);
      prisma.user.findMany.mockResolvedValue([
        { id: "k-1", name: "Karyakarta A", role: UserRole.KARYAKARTA },
        { id: "cand-1", name: "Anand Shinde", role: UserRole.CANDIDATE_ADMIN },
      ]);

      const res = await service.listContacts(orgId, candidateUser, {
        phoneStatus: "ALL",
        groupDuplicates: true,
        page: 1,
        limit: 50,
      });

      expect(res.contacts).toHaveLength(1);
      expect((res.contacts[0] as any).duplicateCount).toBe(2);
      expect((res.contacts[0] as any).owners).toHaveLength(2);
      expect(res.owners).toHaveLength(2);
    });
  });

  describe("exportContacts", () => {
    it("exports VCF and CSV preserving owner metadata", async () => {
      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      prisma.phoneBookContact.findMany.mockResolvedValue([
        {
          id: "c1",
          ownerUserId: "k-1",
          ownerRole: UserRole.KARYAKARTA,
          ownerName: "Karyakarta A",
          name: "Ramesh Patil",
          phone: "9822011223",
          normalizedPhone: "9822011223",
          boothNumber: "101",
          linkedEpicId: "MH/12/001",
          source: PhoneBookSource.MOBILE_SYNC,
          syncedAt: new Date(),
          owner: { id: "k-1", name: "Karyakarta A", role: UserRole.KARYAKARTA },
          linkedVoter: {
            id: "v1",
            name: "Ramesh Patil",
            epicId: "MH/12/001",
            classification: VoterClassification.STRONG_SUPPORTER,
          },
        },
      ]);
      prisma.phoneBookContact.count.mockResolvedValue(1);
      prisma.phoneBookSyncLog.findFirst.mockResolvedValue(null);
      prisma.phoneBookContact.groupBy.mockResolvedValue([
        { ownerUserId: "k-1", _count: { _all: 1 } },
      ]);
      prisma.user.findMany.mockResolvedValue([
        { id: "k-1", name: "Karyakarta A", role: UserRole.KARYAKARTA },
      ]);

      prisma.user.findUnique.mockResolvedValue({ status: "ACTIVE", assignedBooths: "101" });
      const vcf = await service.exportContacts(
        orgId,
        karyakartaUser,
        { phoneStatus: "ALL", groupDuplicates: false, page: 1, limit: 50 },
        "vcf",
      );
      expect((vcf as any).data).toContain("BEGIN:VCARD");
      expect((vcf as any).data).toContain("FN:Ramesh Patil");
      expect((vcf as any).data).toContain("TEL;TYPE=CELL:9822011223");

      const csv = await service.exportContacts(
        orgId,
        karyakartaUser,
        { phoneStatus: "ALL", groupDuplicates: false, page: 1, limit: 50 },
        "csv",
      );
      expect((csv as any).data).toContain("Synced From / Owner");
      expect((csv as any).data).toContain("Karyakarta A (KARYAKARTA)");
    });
  });

  describe("getSyncLogs RBAC", () => {
    it("scopes sync logs to user.id for KARYAKARTA and allows org-wide for CANDIDATE_ADMIN", async () => {
      prisma.phoneBookSyncLog.findMany.mockResolvedValue([]);

      await service.getSyncLogs(orgId, karyakartaUser, 10);
      expect(prisma.phoneBookSyncLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: orgId, ownerUserId: "k-1" }),
          take: 10,
        }),
      );

      await service.getSyncLogs(orgId, candidateUser, 25);
      expect(prisma.phoneBookSyncLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId: orgId },
          take: 25,
        }),
      );
    });
  });
});
