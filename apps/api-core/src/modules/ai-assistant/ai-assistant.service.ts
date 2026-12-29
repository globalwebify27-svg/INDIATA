import { ForbiddenException, Injectable } from "@nestjs/common";
import { type AuthenticatedUser, UserRole, VoterClassification } from "@rajtantra/common-types";
import { PrismaService } from "../../prisma/prisma.service";
import { getKaryakartaExtraPermissions, resolveKaryakartaVoterScope } from "../../common/utils/karyakarta-scope.util";
import { assertOrganizationEntitlement } from "../../common/utils/feature-entitlements.util";

export interface AiQueryKpi {
  label: string;
  value: string | number;
}

export interface AiQueryResponse {
  queryLabel: string;
  summaryText: string;
  kpis: AiQueryKpi[];
  table?: {
    columns: string[];
    rows: string[][];
  };
  actionLink?: {
    label: string;
    href: string;
  };
  timestamp: string;
}

@Injectable()
export class AiAssistantService {
  constructor(private readonly prisma: PrismaService) {}

  async runQuery(
    organizationId: string,
    prompt: string,
    attachmentSummary?: string,
    user?: AuthenticatedUser,
  ): Promise<AiQueryResponse> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, constituencyName: true, hasAiMode: true },
    });

    if (!org) {
      throw new ForbiddenException("Candidate organization not found.");
    }

    if (user) {
      await assertOrganizationEntitlement(
        this.prisma,
        user,
        organizationId,
        (entitlements) => entitlements.aiMode.enabled && entitlements.aiMode.headerAiMode,
        "AI Mode is not enabled for this candidate workspace.",
      );

      if (user.role === UserRole.KARYAKARTA) {
        const extraPerms = await getKaryakartaExtraPermissions(this.prisma, user);
        if (!user.hasAiSeat && !extraPerms.includes("AI_MODE")) {
          throw new ForbiddenException(
            "AI Mode access has not been granted to your Karyakarta account.",
          );
        }
      }
    }

    const q = prompt.trim();
    const lower = q.toLowerCase();
    const nowTime = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (attachmentSummary && attachmentSummary.trim().length > 0) {
      return {
        queryLabel: "Uploaded Dataset Analysis",
        summaryText: `Analyzed attached dataset against ${org.constituencyName || org.name}. ${attachmentSummary}`,
        kpis: [
          { label: "Constituency", value: org.constituencyName || org.name },
          { label: "Pipeline", value: "Validated" },
        ],
        actionLink: {
          label: "View Voters in Master Directory",
          href: "/candidate/voters",
        },
        timestamp: nowTime,
      };
    }

    // Extract booth number if present (e.g. "booth 125", "booth #101", "booth=101")
    const boothMatch = lower.match(/booth\s*[#=:]?\s*(\d+)/i);
    const boothNumber = boothMatch?.[1];
    const scope = await resolveKaryakartaVoterScope(this.prisma, user, boothNumber);
    const recordWhere = scope.boothNumber ? { organizationId, voter: { organizationId, ...scope } } : { organizationId };

    // Extract age filter if present (e.g. "above 60", "> 60", "60+", "under 25", "18-25")
    const aboveAgeMatch = lower.match(/(?:above|over|older than|>=?)\s*(\d{2})|(\d{2})\+/i);
    const minAge = aboveAgeMatch
      ? Number(aboveAgeMatch[1] || aboveAgeMatch[2])
      : undefined;
    const underAgeMatch = lower.match(/(?:below|under|younger than|<=?)\s*(\d{2})/i);
    const maxAge = underAgeMatch ? Number(underAgeMatch[1]) : undefined;

    // 1. Grievance / Office Ticket queries
    if (
      lower.includes("ticket") ||
      lower.includes("grievance") ||
      lower.includes("issue") ||
      lower.includes("complaint")
    ) {
      const [totalTickets, openTickets, resolvedTickets, tickets] =
        await Promise.all([
          this.prisma.issueTicket.count({ where: recordWhere }),
          this.prisma.issueTicket.count({
            where: { ...recordWhere, status: { in: ["NEW", "ASSIGNED", "IN_PROGRESS"] } },
          }),
          this.prisma.issueTicket.count({
            where: { ...recordWhere, status: { in: ["RESOLVED", "CLOSED"] } },
          }),
          this.prisma.issueTicket.findMany({
            where: recordWhere,
            orderBy: { createdAt: "desc" },
            take: 8,
            select: {
              ticketNumber: true,
              category: true,
              voterName: true,
              voterBooth: true,
              priority: true,
              status: true,
            },
          }),
        ]);

      return {
        queryLabel: "Office & Grievance Ticket Query",
        summaryText: `Found ${totalTickets} citizen tickets (${openTickets} active/open, ${resolvedTickets} resolved).`,
        kpis: [
          { label: "Total Tickets", value: totalTickets },
          { label: "Open / Active", value: openTickets },
          { label: "Resolved", value: resolvedTickets },
          {
            label: "Resolution Rate",
            value:
              totalTickets > 0
                ? `${Math.round((resolvedTickets / totalTickets) * 100)}%`
                : "0%",
          },
        ],
        table: {
          columns: ["TICKET ID", "CATEGORY", "CITIZEN", "BOOTH", "PRIORITY", "STATUS"],
          rows: tickets.map((t) => [
            t.ticketNumber,
            t.category,
            t.voterName || "Citizen",
            t.voterBooth ? `Booth #${t.voterBooth}` : "—",
            t.priority,
            t.status,
          ]),
        },
        actionLink: {
          label: "Open Office & Issues Module",
          href: "/candidate/office",
        },
        timestamp: nowTime,
      };
    }

    // 2. Karyakarta / Slip Distribution / Activity queries
    if (
      lower.includes("karyakarta") ||
      lower.includes("worker") ||
      lower.includes("slip")
    ) {
      const [workers, totalSlips, deliveredSlips, slipsByWorker] =
        await Promise.all([
          this.prisma.user.findMany({
            where: { organizationId, role: UserRole.KARYAKARTA, ...(scope.boothNumber && { id: user?.id }) },
            select: { id: true, name: true, phone: true, assignedBooths: true, status: true },
            take: 10,
          }),
          this.prisma.voterSlipDispatch.count({ where: recordWhere }),
          this.prisma.voterSlipDispatch.count({
            where: { ...recordWhere, status: "DELIVERED" },
          }),
          this.prisma.voterSlipDispatch.groupBy({
            by: ["dispatchedById"],
            where: recordWhere,
            _count: { _all: true },
          }),
        ]);

      const countMap = new Map(
        slipsByWorker.map((s) => [s.dispatchedById || "", s._count._all]),
      );

      return {
        queryLabel: "Workforce & Slip Distribution Query",
        summaryText: `Tracked ${workers.length} field Karyakartas with ${totalSlips} total voter slips dispatched (${deliveredSlips} delivered).`,
        kpis: [
          { label: "Karyakartas", value: workers.length },
          { label: "Total Slips", value: totalSlips },
          { label: "Delivered", value: deliveredSlips },
          {
            label: "Active Staff",
            value: workers.filter((w) => w.status === "ACTIVE").length,
          },
        ],
        table: {
          columns: ["KARYAKARTA", "MOBILE", "ASSIGNED BOOTHS", "SLIPS SENT", "STATUS"],
          rows: workers.map((w) => [
            w.name,
            w.phone || "—",
            w.assignedBooths || "All",
            String(countMap.get(w.id) || 0),
            w.status,
          ]),
        },
        actionLink: {
          label: "View Slip Distribution Analytics",
          href: "/candidate/slip-analytics",
        },
        timestamp: nowTime,
      };
    }

    // 3. Top booths / Gender distribution across booths
    if (
      lower.includes("top 5 booth") ||
      lower.includes("top booth") ||
      lower.includes("booth-wise") ||
      lower.includes("across all booths") ||
      lower.includes("gender distribution")
    ) {
      const [totalVoters, maleCount, femaleCount, boothGroups] = await Promise.all([
        this.prisma.voter.count({ where: { organizationId } }),
        this.prisma.voter.count({
          where: { organizationId, ...scope, gender: { startsWith: "M" } },
        }),
        this.prisma.voter.count({
          where: { organizationId, ...scope, gender: { startsWith: "F" } },
        }),
        this.prisma.voter.groupBy({
          by: ["boothNumber"],
          where: { organizationId, boothNumber: { not: null }, ...scope },
          _count: { _all: true },
          orderBy: { _count: { boothNumber: "desc" } },
          take: 6,
        }),
      ]);

      return {
        queryLabel: "Booth & Demographic Distribution SQL Query",
        summaryText: `Analyzed ${totalVoters.toLocaleString()} electors across ${boothGroups.length} top polling booths.`,
        kpis: [
          { label: "Total Voters", value: totalVoters },
          { label: "Male", value: maleCount },
          { label: "Female", value: femaleCount },
          { label: "Top Booths Shown", value: boothGroups.length },
        ],
        table: {
          columns: ["BOOTH NO", "TOTAL ELECTORS", "SHARE OF TOTAL"],
          rows: boothGroups.map((g) => {
            const pct =
              totalVoters > 0
                ? `${((g._count._all / totalVoters) * 100).toFixed(1)}%`
                : "0%";
            return [
              `Booth #${g.boothNumber || "N/A"}`,
              String(g._count._all),
              pct,
            ];
          }),
        },
        actionLink: {
          label: "Open Live Polling & Booths",
          href: "/candidate/live-polling",
        },
        timestamp: nowTime,
      };
    }

    // 4. Voter Database Query (age, booth, without mobile, pending survey, sentiment, search)
    const voterWhere: Record<string, unknown> = { organizationId, ...scope };
    const clauses: string[] = [];

    if (boothNumber) {
      voterWhere.boothNumber = boothNumber;
      clauses.push(`Booth = ${boothNumber}`);
    }
    if (minAge !== undefined || maxAge !== undefined) {
      voterWhere.age = {
        ...(minAge !== undefined ? { gte: minAge } : {}),
        ...(maxAge !== undefined ? { lte: maxAge } : {}),
      };
      if (minAge !== undefined) clauses.push(`Age >= ${minAge}`);
      if (maxAge !== undefined) clauses.push(`Age <= ${maxAge}`);
    }
    if (lower.includes("without mobile") || lower.includes("no mobile") || lower.includes("missing mobile")) {
      voterWhere.OR = [{ phone: null }, { phone: "" }];
      clauses.push("Phone IS NULL");
    }
    if (lower.includes("pending survey") || lower.includes("unvisited") || lower.includes("not visited")) {
      voterWhere.isVisited = false;
      clauses.push("Visited = false");
    }
    if (lower.includes("kutumb") || lower.includes("family head")) {
      voterWhere.familyHead = true;
      clauses.push("KutumbPramukh = true");
    }
    if (lower.includes("supporter")) {
      voterWhere.classification = {
        in: [
          VoterClassification.STRONG_SUPPORTER,
          VoterClassification.LEANING_SUPPORTER,
        ],
      };
      clauses.push("Sentiment = Supporter");
    } else if (lower.includes("doubtful") || lower.includes("swing") || lower.includes("neutral")) {
      voterWhere.classification = VoterClassification.NEUTRAL;
      clauses.push("Sentiment = Neutral/Swing");
    }

    const [totalMatching, maleMatching, femaleMatching, mobileMatching, rows] =
      await Promise.all([
        this.prisma.voter.count({ where: voterWhere as any }),
        this.prisma.voter.count({
          where: { ...(voterWhere as any), gender: { startsWith: "M" } },
        }),
        this.prisma.voter.count({
          where: { ...(voterWhere as any), gender: { startsWith: "F" } },
        }),
        this.prisma.voter.count({
          where: {
            ...(voterWhere as any),
            AND: [{ phone: { not: null } }, { phone: { not: "" } }],
          },
        }),
        this.prisma.voter.findMany({
          where: voterWhere as any,
          take: 8,
          orderBy: [{ boothNumber: "asc" }, { serialNumber: "asc" }],
          select: {
            epicId: true,
            name: true,
            age: true,
            gender: true,
            phone: true,
            boothNumber: true,
            boothName: true,
          },
        }),
      ]);

    const sqlLabel =
      clauses.length > 0
        ? `Voter Database SQL Query (${clauses.join(" AND ")})`
        : "Voter Database Intelligence Query (All Electors)";

    const summaryLocation = boothNumber ? ` in Booth ${boothNumber}` : "";

    return {
      queryLabel: sqlLabel,
      summaryText: `I found ${totalMatching.toLocaleString()} matching voter records${summaryLocation}.`,
      kpis: [
        { label: "Total Matching Voters", value: totalMatching },
        { label: "Male", value: maleMatching },
        { label: "Female", value: femaleMatching },
        { label: "Records with Mobile", value: mobileMatching },
      ],
      table: {
        columns: ["EPIC ID", "VOTER NAME", "AGE", "GENDER", "MOBILE", "POLLING STATION"],
        rows: rows.map((r) => [
          r.epicId || "—",
          r.name,
          r.age !== null && r.age !== undefined ? String(r.age) : "—",
          r.gender || "—",
          r.phone || "Missing",
          r.boothNumber
            ? `Booth #${r.boothNumber}${r.boothName ? ` - ${r.boothName}` : ""}`
            : r.boothName || "—",
        ]),
      },
      actionLink: {
        label: "View Voters in Master Directory",
        href: boothNumber
          ? `/candidate/voters?booth=${encodeURIComponent(boothNumber)}`
          : "/candidate/voters",
      },
      timestamp: nowTime,
    };
  }
}
