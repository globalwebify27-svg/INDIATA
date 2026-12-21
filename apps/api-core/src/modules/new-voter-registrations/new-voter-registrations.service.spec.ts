import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { UserRole } from "@rajtantra/common-types";
import { ROLES_KEY } from "../../common/decorators/roles.decorator";
import { NewVoterRegistrationsController } from "./new-voter-registrations.controller";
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
      karyakartaVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          code: "rajeshkumar-1234abcd",
        }),
        update: jest.fn(),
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
      karyakartaVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    });

    await expect(service.getPublicContext("invalid-code")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("generates a unique trackable registration link per Karyakarta", async () => {
    const { service, mockPrisma } = buildService();

    const res = await service.ensureRegistrationCode(orgId, {
      id: "kar-user-1",
      role: "KARYAKARTA",
      name: "Rajesh Kumar",
    });

    expect(res.code).toMatch(/^rajeshkumar-[0-9a-f]{8}$/);
    expect(res.karyakartaName).toBe("Rajesh Kumar");
    expect(mockPrisma.karyakartaVoterRegistrationLink.create).toHaveBeenCalledWith({
      data: {
        organizationId: orgId,
        userId: "kar-user-1",
        code: res.code,
      },
    });
  });

  it("attributes public submissions via Karyakarta link to that Karyakarta", async () => {
    const { service } = buildService({
      newVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      karyakartaVoterRegistrationLink: {
        findUnique: jest.fn().mockResolvedValue({
          code: "rajeshkumar-abcd1234",
          userId: "kar-user-1",
          organization: {
            id: orgId,
            name: "Anand Shinde Campaign",
            constituencyName: "215 - Kasba Peth",
            state: "Maharashtra",
            district: "Pune",
            electionType: "VIDHAN_SABHA",
          },
        }),
      },
    });

    const created = await service.submitPublic("rajeshkumar-abcd1234", {
      firstNameEn: "Sneha",
      lastNameEn: "Kulkarni",
      relativeType: "Father",
      relativeName: "Prakash Kulkarni",
      dob: "2003-04-18",
      gender: "Female",
      mobile: "9876501234",
    });

    expect(created.source).toBe("LINK");
    expect(created.submittedByUserId).toBe("kar-user-1");
    expect(created.registrationLinkCode).toBe("rajeshkumar-abcd1234");
  });

  it("enforces mandatory address and 3 documents for strict Karyakarta Form 6 submissions", async () => {
    const { service } = buildService();

    await expect(
      service.createOrSave(
        orgId,
        "MANUAL",
        {
          status: "SUBMITTED",
          firstNameEn: "Vikram",
          lastNameEn: "Joshi",
          relativeType: "Father",
          relativeName: "Madhukar Joshi",
          dob: "2000-07-10",
          gender: "Male",
          mobile: "9876543210",
          houseNo: "Flat 101",
          townVillage: "Pune",
          pincode: "411030",
        },
        "kar-user-1",
        undefined,
        { strictForm6: true },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("validates 12-digit Aadhaar and masks it on strict Karyakarta Form 6 submission", async () => {
    const { service } = buildService();

    await expect(
      service.createOrSave(
        orgId,
        "MANUAL",
        {
          status: "SUBMITTED",
          firstNameEn: "Vikram",
          lastNameEn: "Joshi",
          relativeType: "Father",
          relativeName: "Madhukar Joshi",
          dob: "2000-07-10",
          gender: "Male",
          mobile: "9876543210",
          houseNo: "Flat 101",
          townVillage: "Pune",
          pincode: "411030",
          hasAadhaar: true,
          aadhaarMasked: "12345",
          photoFileName: "photo.jpg",
          photoUrl: `/uploads/form6/${orgId}/photo.jpg`,
          ageProofType: "Aadhaar Card",
          ageProofFileName: "age.pdf",
          ageProofUrl: `/uploads/form6/${orgId}/age.pdf`,
          addressProofType: "Aadhaar Card",
          addressProofFileName: "addr.pdf",
          addressProofUrl: `/uploads/form6/${orgId}/addr.pdf`,
        },
        "kar-user-1",
        undefined,
        { strictForm6: true },
      ),
    ).rejects.toThrow(BadRequestException);

    const created = await service.createOrSave(
      orgId,
      "MANUAL",
      {
        status: "SUBMITTED",
        firstNameEn: "Vikram",
        lastNameEn: "Joshi",
        relativeType: "Father",
        relativeName: "Madhukar Joshi",
        dob: "2000-07-10",
        gender: "Male",
        mobile: "9876543210",
        houseNo: "Flat 101",
        townVillage: "Pune",
        pincode: "411030",
        hasAadhaar: true,
        aadhaarMasked: "432156789012",
        photoFileName: "photo.jpg",
        photoUrl: `/uploads/form6/${orgId}/photo.jpg`,
        ageProofType: "Aadhaar Card",
        ageProofFileName: "age.pdf",
        ageProofUrl: `/uploads/form6/${orgId}/age.pdf`,
        addressProofType: "Aadhaar Card",
        addressProofFileName: "addr.pdf",
        addressProofUrl: `/uploads/form6/${orgId}/addr.pdf`,
      },
      "kar-user-1",
      undefined,
      { strictForm6: true },
    );

    expect(created.aadhaarMasked).toBe("XXXX-XXXX-9012");
    expect(created.submittedByUserId).toBe("kar-user-1");
    expect(created.applicationNo).toMatch(/^F6-\d{4}-\d{6}$/);
  });

  it("retries applicationNo generation if a P2002 unique collision occurs", async () => {
    let callCount = 0;
    const { service } = buildService({
      newVoterRegistration: {
        create: jest.fn().mockImplementation(({ data }) => {
          callCount++;
          if (callCount === 1) {
            const err: any = new Error("Unique constraint failed");
            err.code = "P2002";
            throw err;
          }
          return { id: "nvr-retry-1", ...data };
        }),
      },
    });

    const created = await service.createOrSave(orgId, "MANUAL", {
      status: "SUBMITTED",
      firstNameEn: "Sneha",
      lastNameEn: "Kulkarni",
      relativeType: "Father",
      relativeName: "Prakash Kulkarni",
      dob: "2001-01-15",
      gender: "Female",
      mobile: "9876543210",
    });

    expect(callCount).toBe(2);
    expect(created.applicationNo).toMatch(/^F6-\d{4}-\d{6}$/);
  });

  it("signs and verifies Form 6 document URLs while rejecting tampered or expired tokens", () => {
    const { service } = buildService();
    const fileName = "11111111-2222-3333-4444-555555555555.jpg";
    const signedUrl = service.signDocumentUrl(orgId, fileName, 60_000);
    const parsed = new URL(`http://localhost${signedUrl}`);
    const exp = parsed.searchParams.get("exp") ?? undefined;
    const sig = parsed.searchParams.get("sig") ?? undefined;

    expect(service.verifyDocumentAccess(orgId, fileName, exp, sig)).toBe(true);
    expect(service.verifyDocumentAccess("other-org", fileName, exp, sig)).toBe(false);
    expect(service.verifyDocumentAccess(orgId, "../secret.jpg", exp, sig)).toBe(false);
    expect(
      service.verifyDocumentAccess(orgId, fileName, String(Date.now() - 5000), sig),
    ).toBe(false);
    expect(
      service.verifyDocumentAccess(orgId, fileName, exp, "0".repeat(64)),
    ).toBe(false);
  });

  it("blocks cross-tenant document URL references and normalizes signed URLs on save", async () => {
    const { service } = buildService();
    const fileName = "11111111-2222-3333-4444-555555555555.jpg";
    const signedPhoto = service.signDocumentUrl(orgId, fileName, 60_000);

    await expect(
      service.createOrSave(orgId, "MANUAL", {
        status: "SUBMITTED",
        firstNameEn: "Aarav",
        lastNameEn: "Patil",
        relativeType: "Father",
        relativeName: "Suresh Patil",
        dob: "2000-05-10",
        gender: "Male",
        mobile: "9876543210",
        photoFileName: "photo.jpg",
        photoUrl: "/uploads/form6/other-org-999/secret.jpg",
      }),
    ).rejects.toThrow(ForbiddenException);

    const saved = await service.createOrSave(orgId, "MANUAL", {
      status: "SUBMITTED",
      firstNameEn: "Aarav",
      lastNameEn: "Patil",
      relativeType: "Father",
      relativeName: "Suresh Patil",
      dob: "2000-05-10",
      gender: "Male",
      mobile: "9876543210",
      photoFileName: "photo.jpg",
      photoUrl: signedPhoto,
    });

    expect(saved.photoUrl).toBe(`/uploads/form6/${orgId}/${fileName}`);
  });

  it("enforces Karyakarta RBAC: allows submission/upload/share-link and denies list/detail viewing", () => {
    const listRoles: UserRole[] =
      Reflect.getMetadata(ROLES_KEY, NewVoterRegistrationsController.prototype.list) || [];
    const findOneRoles: UserRole[] =
      Reflect.getMetadata(ROLES_KEY, NewVoterRegistrationsController.prototype.findOne) || [];
    const createRoles: UserRole[] =
      Reflect.getMetadata(ROLES_KEY, NewVoterRegistrationsController.prototype.create) || [];
    const uploadRoles: UserRole[] =
      Reflect.getMetadata(ROLES_KEY, NewVoterRegistrationsController.prototype.uploadDocument) || [];
    const shareRoles: UserRole[] =
      Reflect.getMetadata(ROLES_KEY, NewVoterRegistrationsController.prototype.getShareLink) || [];

    expect(listRoles).not.toContain(UserRole.KARYAKARTA);
    expect(findOneRoles).not.toContain(UserRole.KARYAKARTA);
    expect(createRoles).toContain(UserRole.KARYAKARTA);
    expect(uploadRoles).toContain(UserRole.KARYAKARTA);
    expect(shareRoles).toContain(UserRole.KARYAKARTA);
  });
});
