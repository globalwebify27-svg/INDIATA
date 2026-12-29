import { resolveKaryakartaVoterScope } from "../../common/utils/karyakarta-scope.util";
import { RedisService } from "../../redis/redis.service";
import { BadRequestException, ForbiddenException, Injectable, Optional } from "@nestjs/common";
import type { AuthenticatedUser } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";
import type { GenerateReportExportDto } from "./reports.dto";
import { assertOrganizationEntitlement } from "../../common/utils/feature-entitlements.util";

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly redis?: RedisService) {}

  async getTenantMetrics(organizationId: string) {
    if (!organizationId) throw new BadRequestException("An organization is required.");
    const key = await this.redis?.statsKey(organizationId, "reports") ?? "";
    const cached = await this.redis?.getJson<Awaited<ReturnType<ReportsService["computeMetrics"]>>>(key);
    if (cached) return cached;
    const metrics = await this.computeMetrics(organizationId);
    await this.redis?.setJson(key, metrics, 45);
    return metrics;
  }

  private async computeMetrics(organizationId: string) {
    const [row] = await this.prisma.$queryRaw<Array<Record<string, bigint>>>`SELECT
      (SELECT COUNT(*) FROM voters WHERE organizationId = ${organizationId}) AS votersCount,
      (SELECT COUNT(*) FROM polling_booths WHERE organizationId = ${organizationId}) AS boothsCount,
      (SELECT COUNT(*) FROM users WHERE organizationId = ${organizationId} AND role = 'KARYAKARTA') AS karyakartaCount,
      (SELECT COUNT(*) FROM issue_tickets WHERE organizationId = ${organizationId}) AS ticketsCount,
      (SELECT COUNT(*) FROM voter_slip_dispatches WHERE organizationId = ${organizationId}) AS slipsCount`;
    return { organizationId, votersCount: Number(row?.votersCount), boothsCount: Number(row?.boothsCount),
      karyakartaCount: Number(row?.karyakartaCount), ticketsCount: Number(row?.ticketsCount),
      slipsCount: Number(row?.slipsCount), modulesCount: 10 };
  }

  async generateReportExport(
    user: AuthenticatedUser,
    organizationId: string,
    dto: GenerateReportExportDto,
  ) {
    await assertOrganizationEntitlement(
      this.prisma,
      user,
      organizationId,
      (entitlements) => {
        if (dto.format === "PDF") return entitlements.reportsExport.pdfExport;
        if (dto.format === "EXCEL" || dto.format === "CSV") {
          return entitlements.reportsExport.excelExport;
        }
        return true;
      },
      `${dto.format} report export is disabled in candidate feature entitlements.`,
    );

    const boothFilter =
      dto.booth !== "ALL" ? dto.booth.replace(/[^0-9]/g, "") : undefined;

    const scope = await resolveKaryakartaVoterScope(this.prisma, user, boothFilter);
    if (scope.boothNumber && ["KARYAKARTAS", "AUDIT_TRAILS"].includes(dto.moduleKey)) {
      throw new ForbiddenException("Organization-wide exports require administrator access.");
    }
    let headers: string[] = [];
    let rows: string[][] = [];

    if (
      dto.moduleKey === "TOTAL_VOTERS" ||
      dto.moduleKey === "PHONE_BOOK" ||
      dto.moduleKey === "LIVE_POLLING"
    ) {
      const voters = await this.prisma.voter.findMany({
        where: {
          organizationId,
          ...(boothFilter ? { boothNumber: boothFilter } : {}),
          ...scope,
        },
        take: 100,
        orderBy: { createdAt: "desc" },
      });

      headers = [
        "EPIC Number",
        "Voter Name",
        "Gender / Age",
        "Booth #",
        "Mobile",
        "Classification",
        "Turnout",
      ];
      rows = voters.map((v) => [
        v.epicId || "—",
        v.name,
        `${v.gender || "—"} / ${v.age ?? "—"}`,
        `Booth #${v.boothNumber || "—"}`,
        v.phone || "—",
        v.classification,
        v.isVoted ? "VOTED" : "NOT_VOTED",
      ]);
    } else if (dto.moduleKey === "OFFICE_ISSUES") {
      const tickets = await this.prisma.issueTicket.findMany({
        where: { organizationId, ...(scope.boothNumber && { voter: { organizationId, ...scope } }) },
        take: 100,
        orderBy: { createdAt: "desc" },
      });
      headers = [
        "Ticket ID",
        "Category",
        "Priority",
        "Voter",
        "Assigned To",
        "Status",
      ];
      rows = tickets.map((t) => [
        t.ticketNumber,
        t.category,
        t.priority,
        t.voterName || "Citizen",
        t.assignedTo || "Unassigned",
        t.status,
      ]);
    } else if (
      dto.moduleKey === "WAR_ROOM" ||
      dto.moduleKey === "BLO_INFO"
    ) {
      const booths = await this.prisma.pollingBooth.findMany({
        where: {
          organizationId,
          ...(boothFilter ? { boothNumber: boothFilter } : {}),
          ...(scope.boothNumber && { boothNumber: scope.boothNumber }),
        },
        take: 100,
        orderBy: { boothNumber: "asc" },
      });
      headers = [
        "Booth #",
        "Polling Station",
        "Ward / Prabhaag",
        "Total Voters",
        "BLO Name",
        "BLO Contact",
      ];
      rows = booths.map((b) => [
        `Booth #${b.boothNumber}`,
        b.boothName,
        b.locality || "Ward 15",
        String(b.totalVoters),
        b.bloName || "Assigned BLO",
        b.bloPhone || "—",
      ]);
    } else if (dto.moduleKey === "KARYAKARTAS") {
      const workers = await this.prisma.user.findMany({
        where: { organizationId, role: "KARYAKARTA" },
        take: 100,
        orderBy: { createdAt: "desc" },
      });
      headers = ["Name", "Phone", "Assigned Booths", "Status"];
      rows = workers.map((w) => [
        w.name,
        w.phone,
        w.assignedBooths || "Alloted",
        w.status,
      ]);
    } else if (dto.moduleKey === "AUDIT_TRAILS") {
      const logs = await this.prisma.auditLog.findMany({
        where: { organizationId },
        take: 100,
        orderBy: { createdAt: "desc" },
      });
      headers = ["Action", "Resource", "Resource ID", "Timestamp"];
      rows = logs.map((l) => [
        l.action,
        l.resource,
        l.resourceId || "—",
        l.createdAt.toISOString(),
      ]);
    }

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        organizationId,
        action: `EXPORT_REPORT_${dto.format}`,
        resource: dto.reportId,
        diff: JSON.stringify({
          reportTitle: dto.reportTitle,
          moduleKey: dto.moduleKey,
          format: dto.format,
          filters: {
            prabhaag: dto.prabhaag,
            booth: dto.booth,
            karyakarta: dto.karyakarta,
            dateRange: dto.dateRange,
            rowScope: dto.rowScope,
          },
          exportedRows: rows.length,
        }),
      },
    });

    return {
      reportId: dto.reportId,
      reportTitle: dto.reportTitle,
      format: dto.format,
      generatedAt: new Date().toISOString(),
      headers,
      rows,
      totalRows: rows.length,
    };
  }
}
