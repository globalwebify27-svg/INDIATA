import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  calculateAgeFromDob,
  NewVoterRegistrationsService,
} from "./new-voter-registrations.service";

describe("NewVoterRegistrationsService", () => {
  const orgId = "org-cand-1";

  function buildService(overrides?: Record<string, Record<string, jest.Mock>>) {
    const mockPrisma: any = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          name: "Anand Shinde Campaign",
          slug: "kasba-peth",
          constituencyName: "215 - Kasba Peth",
        }),
      },
      newVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue({
          code: "kasbapeth-a1b2c3d4",
          organization: {
            id: orgId,
            name: "Anand Shinde Campaign",
            constituencyName: "215 - Kasba Peth",
            state: "Maharashtra",
            district: "Pune",
            electionType: "VIDHAN_SABHA",
          },
        }),
        create: jest.fn().mockResolvedValue({
          code: "punepc-12345678",
        }),
      },
      newVoterRegistration: {
        count: jest.fn().mockResolvedValue(4),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: "nvr-1",
          ...data,
        })),
        update: jest.fn().mockImplementation(({ data }) => ({
          id: "nvr-1",
          ...data,
        })),
      },
      ...overrides,
    };

    return { service: new NewVoterRegistrationsService(mockPrisma), mockPrisma };
  }

  it("calculates age accurately from DOB", () => {
    expect(calculateAgeFromDob("2000-01-01")).toBeGreaterThanOrEqual(25);
    expect(calculateAgeFromDob("")).toBe(0);
  });

  it("generates and persists a unique share code if missing in NewVoterRegistrationLink", async () => {
    const { service, mockPrisma } = buildService({
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          name: "Candidate Two",
          slug: "pune-pc",
          constituencyName: "34 - Pune",
        }),
      },
      newVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ code: "punepc-12345678" }),
      },
    });

    const res = await service.ensureRegistrationCode(orgId);
    expect(res.code).toMatch(/^punepc-[0-9a-f]{8}$/);
    expect(mockPrisma.newVoterRegistrationLink.create).toHaveBeenCalledTimes(1);
  });

  it("rejects submitted Form 6 if applicant is under 18", async () => {
    const { service } = buildService();
    const recentYear = new Date().getFullYear() - 16;

    await expect(
      service.createOrSave(orgId, "MANUAL", {
        status: "SUBMITTED",
        firstNameEn: "Aarav",
        lastNameEn: "Patil",
        relativeType: "Father",
        relativeName: "Suresh Patil",
        dob: `${recentYear}-05-10`,
        gender: "Male",
        mobile: "9876543210",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("allows saving a DRAFT without strict completeness and masks Aadhaar", async () => {
    const { service } = buildService();

    const created = await service.createOrSave(orgId, "MANUAL", {
      status: "DRAFT",
      firstNameEn: "Priya",
      lastNameEn: "Patel",
      relativeType: "Husband",
      relativeName: "Manoj Patel",
      dob: "1998-04-12",
      gender: "Female",
      mobile: "9823456789",
      hasAadhaar: true,
      aadhaarMasked: "432156789012",
    });

    expect(created.status).toBe("DRAFT");
    expect(created.aadhaarMasked).toBe("XXXX-XXXX-9012");
  });

  it("records LINK source when submitted via Candidate public share code", async () => {
    const { service } = buildService();

    const created = await service.submitPublic("kasbapeth-a1b2c3d4", {
      firstNameEn: "Rahul",
      lastNameEn: "Sharma",
      relativeType: "Father",
      relativeName: "Ramesh Sharma",
      dob: "2002-08-14",
      gender: "Male",
      mobile: "9876543210",
    });

    expect(created.source).toBe("LINK");
    expect(created.status).toBe("SUBMITTED");
  });

  it("throws NotFoundException for unknown public share code", async () => {
    const { service } = buildService({
      newVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    });

    await expect(service.getPublicContext("invalid-code")).rejects.toThrow(
      NotFoundException,
    );
  });
});
