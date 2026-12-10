import { Injectable } from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthenticatedUser,
  GenerateBriefingsDto,
  GeoCheckBriefingDto,
} from "@rajtantra/common-types";

@Injectable()
export class BriefingsService {
  constructor(private readonly prisma: PrismaService) {}

  private haversineMeters(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  }

  async listBriefings(organizationId: string) {
    const [cards, notificationLogs] = await Promise.all([
      this.prisma.candidateBriefingCard.findMany({
        where: { organizationId },
        orderBy: [{ topIssueSharePct: "desc" }, { totalVoters: "desc" }],
      }),
      this.prisma.briefingNotificationLog.findMany({
        where: { organizationId },
        include: {
          briefingCard: {
            select: { wardCode: true, areaName: true, topIssueCategory: true },
          },
        },
        orderBy: { triggeredAt: "desc" },
        take: 25,
      }),
    ]);

    return {
      cards: cards.map((c) => ({
        ...c,
        topIssueSharePct: Number(c.topIssueSharePct),
        latitude: c.latitude !== null ? Number(c.latitude) : null,
        longitude: c.longitude !== null ? Number(c.longitude) : null,
        issueBreakdown: safeParseBreakdown(c.issueBreakdownJson),
      })),
      notificationLogs,
    };
  }

  async generateBriefings(organizationId: string, dto: GenerateBriefingsDto) {
    const [voters, booths, tickets, surveys] = await Promise.all([
      this.prisma.voter.findMany({
        where: {
          organizationId,
          ...(dto.wardCode ? { ward: dto.wardCode } : {}),
        },
        select: {
          id: true,
          ward: true,
          area: true,
          boothNumber: true,
          familyId: true,
          age: true,
          demand: true,
          latitude: true,
          longitude: true,
        },
        take: 15000,
      }),
      this.prisma.pollingBooth.findMany({
        where: { organizationId },
        select: {
          boothNumber: true,
          locality: true,
          latitude: true,
          longitude: true,
        },
      }),
      this.prisma.issueTicket.findMany({
        where: { organizationId },
        select: {
          category: true,
          voterBooth: true,
          location: true,
        },
      }),
      this.prisma.voterSurveyRecord.findMany({
        where: { organizationId },
        select: {
          citizenDemands: true,
          voter: { select: { ward: true, boothNumber: true } },
        },
        take: 5000,
      }),
    ]);

    const boothCoordMap = new Map(booths.map((b) => [b.boothNumber, b]));
    const wardAgg = new Map<
      string,
      {
        areaName: string;
        totalVoters: number;
        families: Set<string>;
        youthCount: number;
        seniorCount: number;
        latSum: number;
        lngSum: number;
        coordCount: number;
        issues: Map<string, number>;
        boothNumbers: Set<string>;
      }
    >();

    const getOrCreateWard = (wardCode: string, areaName: string) => {
      let w = wardAgg.get(wardCode);
      if (!w) {
        w = {
          areaName,
          totalVoters: 0,
          families: new Set(),
          youthCount: 0,
          seniorCount: 0,
          latSum: 0,
          lngSum: 0,
          coordCount: 0,
          issues: new Map(),
          boothNumbers: new Set(),
        };
        wardAgg.set(wardCode, w);
      }
      return w;
    };

    for (const v of voters) {
      const wardCode = v.ward?.trim() || (v.boothNumber ? `Booth ${v.boothNumber}` : "General Ward");
      const areaName = v.area?.trim() || wardCode;
      const agg = getOrCreateWard(wardCode, areaName);
      agg.totalVoters += 1;
      if (v.familyId) agg.families.add(v.familyId);
      if (v.boothNumber) agg.boothNumbers.add(v.boothNumber);
      if (v.age !== null && v.age >= 18 && v.age <= 25) agg.youthCount += 1;
      if (v.age !== null && v.age >= 60) agg.seniorCount += 1;

      if (v.latitude !== null && v.longitude !== null) {
        agg.latSum += Number(v.latitude);
        agg.lngSum += Number(v.longitude);
        agg.coordCount += 1;
      } else if (v.boothNumber && boothCoordMap.has(v.boothNumber)) {
        const b = boothCoordMap.get(v.boothNumber)!;
        if (b.latitude !== null && b.longitude !== null) {
          agg.latSum += Number(b.latitude);
          agg.lngSum += Number(b.longitude);
          agg.coordCount += 1;
        }
      }

      if (v.demand && v.demand.trim()) {
        const topic = v.demand.trim().slice(0, 60);
        agg.issues.set(topic, (agg.issues.get(topic) || 0) + 1);
      }
    }

    // Merge IssueTickets by matching boothNumber or ward
    for (const t of tickets) {
      const boothNo = (t.voterBooth || "").replace(/^#/, "").trim();
      for (const [, agg] of wardAgg.entries()) {
        if (boothNo && agg.boothNumbers.has(boothNo)) {
          agg.issues.set(t.category, (agg.issues.get(t.category) || 0) + 1);
        }
      }
    }

    // Merge Survey citizenDemands
    for (const s of surveys) {
      if (!s.citizenDemands || !s.citizenDemands.trim()) continue;
      const wKey =
        s.voter?.ward?.trim() ||
        (s.voter?.boothNumber ? `Booth ${s.voter.boothNumber}` : null);
      if (wKey && wardAgg.has(wKey)) {
        const agg = wardAgg.get(wKey)!;
        const issueLabel = s.citizenDemands.trim().slice(0, 60);
        agg.issues.set(issueLabel, (agg.issues.get(issueLabel) || 0) + 1);
      }
    }

    const generatedCards = [];
    for (const [wardCode, agg] of wardAgg.entries()) {
      const householdsCount = Math.max(agg.families.size, Math.ceil(agg.totalVoters / 3));
      const sortedIssues = Array.from(agg.issues.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

      const totalIssueMentions = sortedIssues.reduce((sum, [, cnt]) => sum + cnt, 0);
      const issueBreakdown = sortedIssues.map(([issue, count]) => ({
        issue,
        count,
        sharePct:
          totalIssueMentions > 0
            ? Number(((count / totalIssueMentions) * 100).toFixed(1))
            : 0,
      }));

      const topIssue = issueBreakdown[0] || {
        issue: "Civic Infrastructure & Water",
        count: 0,
        sharePct: 0,
      };
      const avgLat = agg.coordCount > 0 ? Number((agg.latSum / agg.coordCount).toFixed(7)) : null;
      const avgLng = agg.coordCount > 0 ? Number((agg.lngSum / agg.coordCount).toFixed(7)) : null;

      const briefingSummary = `In ${wardCode} (${agg.areaName}), ${topIssue.sharePct}% of reported concerns highlight ${topIssue.issue}, and ${agg.youthCount} first-time youth voters (18–25) reside across ${householdsCount} households.`;

      const saved = await this.prisma.candidateBriefingCard.upsert({
        where: {
          organizationId_wardCode: { organizationId, wardCode },
        },
        create: {
          id: randomUUID(),
          organizationId,
          wardCode,
          areaName: agg.areaName,
          latitude: avgLat,
          longitude: avgLng,
          radiusMeters: dto.radiusMeters,
          totalVoters: agg.totalVoters,
          householdsCount,
          firstTimeYouthCount: agg.youthCount,
          seniorCitizensCount: agg.seniorCount,
          topIssueCategory: topIssue.issue,
          topIssueSharePct: topIssue.sharePct,
          issueBreakdownJson: JSON.stringify(issueBreakdown),
          briefingSummary,
          generatedAt: new Date(),
        },
        update: {
          areaName: agg.areaName,
          latitude: avgLat,
          longitude: avgLng,
          radiusMeters: dto.radiusMeters,
          totalVoters: agg.totalVoters,
          householdsCount,
          firstTimeYouthCount: agg.youthCount,
          seniorCitizensCount: agg.seniorCount,
          topIssueCategory: topIssue.issue,
          topIssueSharePct: topIssue.sharePct,
          issueBreakdownJson: JSON.stringify(issueBreakdown),
          briefingSummary,
          generatedAt: new Date(),
        },
      });

      generatedCards.push(saved);
    }

    return {
      generatedCount: generatedCards.length,
      cards: generatedCards,
    };
  }

  async checkGeoTrigger(
    organizationId: string,
    user: AuthenticatedUser,
    dto: GeoCheckBriefingDto,
  ) {
    const cards = await this.prisma.candidateBriefingCard.findMany({
      where: {
        organizationId,
        latitude: { not: null },
        longitude: { not: null },
      },
    });

    const now = new Date();
    const cooldownMs = dto.cooldownMinutes * 60 * 1000;
    const triggered: Array<{
      briefingCardId: string;
      wardCode: string;
      areaName: string;
      distanceMeters: number;
      briefingSummary: string;
      topIssueCategory: string;
      topIssueSharePct: number;
      firstTimeYouthCount: number;
    }> = [];

    for (const card of cards) {
      if (card.latitude === null || card.longitude === null) continue;
      const dist = this.haversineMeters(
        dto.latitude,
        dto.longitude,
        Number(card.latitude),
        Number(card.longitude),
      );

      if (dist <= card.radiusMeters) {
        const withinCooldown =
          !dto.forceTrigger &&
          card.lastTriggeredAt !== null &&
          now.getTime() - card.lastTriggeredAt.getTime() < cooldownMs;

        if (!withinCooldown) {
          await this.prisma.$transaction([
            this.prisma.briefingNotificationLog.create({
              data: {
                id: randomUUID(),
                organizationId,
                briefingCardId: card.id,
                candidateUserId: user.id,
                latitude: dto.latitude,
                longitude: dto.longitude,
                distanceMeters: dist,
                messageText: card.briefingSummary,
              },
            }),
            this.prisma.candidateBriefingCard.update({
              where: { id: card.id },
              data: { lastTriggeredAt: now },
            }),
          ]);

          triggered.push({
            briefingCardId: card.id,
            wardCode: card.wardCode,
            areaName: card.areaName,
            distanceMeters: dist,
            briefingSummary: card.briefingSummary,
            topIssueCategory: card.topIssueCategory,
            topIssueSharePct: Number(card.topIssueSharePct),
            firstTimeYouthCount: card.firstTimeYouthCount,
          });
        }
      }
    }

    return {
      checkedCoordinates: { latitude: dto.latitude, longitude: dto.longitude },
      triggeredCount: triggered.length,
      triggeredBriefings: triggered,
    };
  }
}

function safeParseBreakdown(
  raw: string,
): Array<{ issue: string; count: number; sharePct: number }> {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
