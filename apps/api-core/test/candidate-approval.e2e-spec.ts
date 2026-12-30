import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { Test } from "@nestjs/testing";
import { UserRole } from "@rajtantra/common-types";
import request from "supertest";
import { JwtAuthGuard } from "../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../src/common/guards/roles.guard";
import { AuthModule } from "../src/modules/auth/auth.module";
import { DistributorModule } from "../src/modules/distributor/distributor.module";
import { SuperAdminModule } from "../src/modules/superadmin/superadmin.module";
import { PrismaModule } from "../src/prisma/prisma.module";
import { PrismaService } from "../src/prisma/prisma.service";

describe("Distributor candidate review (HTTP)", () => {
  let app: INestApplication;
  const distributor = {
    id: "dist-01", userId: UserRole.DISTRIBUTOR, companyName: "Test Distributor",
    contactName: "Test Partner", canAccessPortal: true, status: "ACTIVE", commissionRatePct: 20,
  };
  // Share rows across the real three services. Only storage and JWT signing are stubbed.
  let org: any;
  let admin: any;
  let ledger: any;
  const db = {
    distributor: { findFirst: () => distributor, findUnique: () => distributor },
    roleDefinition: { findUnique: () => ({ id: "role-candidate" }) },
    portal: { findUnique: () => ({ id: "candidate-portal" }) },
    organization: {
      create: ({ data }: any) => org = { ...data, createdAt: new Date(), distributor },
      findUnique: () => org,
      findMany: ({ where }: any) => {
        if (where.status === "PENDING" && org.status !== "PENDING") return [];
        if (where.status?.not === org.status) return [];
        return [{ ...org, users: [admin] }];
      },
      updateMany: ({ where, data }: any) => {
        if (where.id !== org.id || where.status !== org.status || where.distributorId !== org.distributorId) return { count: 0 };
        Object.assign(org, data);
        return { count: 1 };
      },
    },
    user: {
      findUnique: ({ where }: any) => where.phone ? null : {
        id: where.id, role: where.id, status: "ACTIVE", organizationId: null, distributorProfile: distributor,
      },
      findFirst: () => ({ ...admin, organization: org }),
      create: ({ data }: any) => admin = { ...data, id: "candidate-1" },
      updateMany: ({ where, data }: any) => {
        if (where.organizationId !== admin.organizationId || where.role !== admin.role || where.status !== admin.status) return { count: 0 };
        Object.assign(admin, data);
        return { count: 1 };
      },
      update: jest.fn(),
    },
    distributorTransaction: {
      create: ({ data }: any) => ledger = data,
      updateMany: ({ where, data }: any) => {
        if (where.distributorId !== ledger.distributorId || where.organizationId !== ledger.organizationId || where.status !== ledger.status) return { count: 0 };
        Object.assign(ledger, data);
        return { count: 1 };
      },
    },
    registrationEnquiry: { findMany: () => [], findUnique: () => null },
    refreshToken: { create: jest.fn() },
    portalProfileSettings: { findMany: () => [], create: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: (operation: any) => Array.isArray(operation) ? Promise.all(operation) : operation(db),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [PrismaModule, AuthModule, DistributorModule, SuperAdminModule],
    }).overrideProvider(PrismaService).useValue(db)
      .overrideProvider(JwtService).useValue({
        verifyAsync: (role: string) => ({ sub: role, role }),
        signAsync: () => "access-token",
      }).compile();
    app = module.createNestApplication();
    app.useGlobalGuards(
      new JwtAuthGuard(module.get(Reflector), module.get(JwtService), module.get(PrismaService)),
      new RolesGuard(module.get(Reflector)),
    );
    await app.init();
  });
  afterAll(async () => { await app?.close(); });

  it("blocks access and settlement until an authorized review, then permits candidate login", async () => {
    const http = request(app.getHttpServer());
    const superAdmin = "Bearer " + UserRole.SUPER_ADMIN;
    const partner = "Bearer " + UserRole.DISTRIBUTOR;
    const credentials = {
      identifier: "+919876543202", password: "Example-Pass-83", portalRole: UserRole.CANDIDATE_ADMIN,
    };
    const submitted = await http.post("/distributor/candidates").set("Authorization", partner).send({
      candidateName: "Test Candidate", mobile: credentials.identifier, password: credentials.password,
      partyName: "Independent", electionType: "Vidhan Sabha", constituencyName: "Dhanbad Central",
      district: "Dhanbad", state: "Jharkhand", planType: "ELECTION_MODULE", grossAmount: 150000,
      whiteLabel: { appTitle: "Candidate Connect" },
    }).expect(201);
    const id = submitted.body.candidate.organizationId;
    expect(org).toMatchObject({ id, status: "PENDING", distributorId: distributor.id });
    expect(admin).toMatchObject({ organizationId: id, status: "PENDING_APPROVAL" });
    expect(ledger).toMatchObject({ status: "PENDING", settledAt: null, commissionAmount: 30000 });
    const list = () => http.get("/superadmin/candidates").set("Authorization", superAdmin);
    const requests = () => http.get("/superadmin/candidates/requests").set("Authorization", superAdmin);
    const decision = (token: string) => http.post("/superadmin/candidates/requests")
      .set("Authorization", token).send({ id, action: "approve" });

    await list().expect(200, []);
    const queue = await requests().expect(200);
    expect(queue.body).toContainEqual(expect.objectContaining({ id, distributorName: distributor.companyName }));
    await http.post("/auth/login").send(credentials).expect(401, /pending Super Admin approval/);
    await decision(partner).expect(403);
    expect(db.refreshToken.create).not.toHaveBeenCalled();
    expect(ledger.status).toBe("PENDING");

    await decision(superAdmin).expect(200);
    await decision(superAdmin).expect(409);
    await requests().expect(200, []);
    const directory = await list().expect(200);
    expect(directory.body).toContainEqual(expect.objectContaining({ id, status: "Active" }));
    expect(ledger).toMatchObject({ status: "COMPLETED", settledAt: expect.any(Date) });
    expect(db.auditLog.create).toHaveBeenCalledTimes(1);
    await http.post("/auth/login").send(credentials).expect(200);
    expect(db.refreshToken.create).toHaveBeenCalledTimes(1);
  });
});
