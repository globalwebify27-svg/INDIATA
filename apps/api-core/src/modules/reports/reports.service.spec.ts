import { UserRole, type AuthenticatedUser } from "@rajtantra/common-types";
import { ReportsService } from "./reports.service";

describe("ReportsService", () => {
  const adminUser: AuthenticatedUser = {
    id: "user-1",
    email: "cand@example.com",
    phone: "+919822099000",
    name: "Adv. Vikram Patil",
    role: UserRole.CANDIDATE_ADMIN,
    organizationId: "org-1",
    hasAiSeat: true,
  };

  it("computes scoped tenant report metrics across 10 modules", async () => {
    const prisma = {
      voter: { count: jest.fn().mockResolvedValue(248650) },
      pollingBooth: { count: jest.fn().mockResolvedValue(8) },
      user: { count: jest.fn().mockResolvedValue(42) },
      issueTicket: { count: jest.fn().mockResolvedValue(15) },
      voterSlipDispatch: { count: jest.fn().mockResolvedValue(192000) },
    };

    const service = new ReportsService(prisma as never);
    const metrics = await service.getTenantMetrics("org-1");

    expect(metrics.organizationId).toBe("org-1");
    expect(metrics.votersCount).toBe(248650);
    expect(metrics.modulesCount).toBe(10);
  });

  it("exports booth-filtered rows and appends an AuditLog record", async () => {
    const prisma = {
      pollingBooth: {
        findMany: jest.fn().mockResolvedValue([
          {
            boothNumber: "101",
            boothName: "PMC School No. 12, Kasba Peth",
            locality: "Prabhaag 15",
            totalVoters: 1180,
            bloName: "S. Kulkarni",
            bloPhone: "+91 98230 11220",
          },
        ]),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: "aud-1" }),
      },
    };

    const service = new ReportsService(prisma as never);
    const result = await service.generateReportExport(adminUser, "org-1", {
      reportId: "war-readiness",
      reportTitle: "Booth-wise Readiness & Grade Matrix",
      moduleKey: "WAR_ROOM",
      format: "EXCEL",
      prabhaag: "Prabhaag 15",
      booth: "Booth #101",
      karyakarta: "ALL",
      dateRange: "ALL_TIME",
      rowScope: "Grade A",
    });

    expect(result.totalRows).toBe(1);
    expect(result.rows[0]?.[0]).toBe("Booth #101");
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        organizationId: "org-1",
        action: "EXPORT_REPORT_EXCEL",
        resource: "war-readiness",
      }),
    });
  });
});
