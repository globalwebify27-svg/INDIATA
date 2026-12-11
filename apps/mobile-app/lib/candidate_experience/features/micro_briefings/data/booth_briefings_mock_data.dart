import 'package:flutter/material.dart';
import '../models/booth_briefing_model.dart';

class BoothBriefingsMockData {
  static const List<BoothBriefingModel> booths = [
    BoothBriefingModel(
      boothNumber: "101",
      boothName: "Navbharat High School",
      roomLabel: "Room 1",
      locality: "Kothrud Depot Road",
      areaType: BoothAreaType.urban,
      latitude: 18.507400,
      longitude: 73.807700,
      defaultRadiusMeters: 400, // 300-500m urban standard
      totalRegisteredVoters: 1142,
      turnoutHistoryPct: 68.5,
      turnoutTierLabel: "High",
      regularVotersCount: 783,
      firstTimeYouthCount: 420,
      kutumbPramukhCount: 82,
      openGrievancesCount: 24,
      unvotedVotersCount: 359,
      rankedIssues: [
        BoothIssueMetric(
          title: "Water Pressure & Supply",
          householdPct: 62,
          issueCount: 15,
          barColor: Color(0xFF3B82F6),
        ),
        BoothIssueMetric(
          title: "Drainage & Sewerage",
          householdPct: 48,
          issueCount: 11,
          barColor: Color(0xFF10B981),
        ),
        BoothIssueMetric(
          title: "Streetlights & Safety",
          householdPct: 31,
          issueCount: 7,
          barColor: Color(0xFFF59E0B),
        ),
        BoothIssueMetric(
          title: "Potholes & Speed Breakers",
          householdPct: 22,
          issueCount: 5,
          barColor: Color(0xFFEF4444),
        ),
      ],
      speechTalkingPoints:
          "Mention work on Kothrud flyover, commit to fixing water supply pressure before 8 AM, and address youth employment / Bachat Gat support.",
      localKaryakartaName: "Sanjay K.",
      localKaryakartaPhone: "+91 98221 00101",
    ),
    BoothBriefingModel(
      boothNumber: "102",
      boothName: "Nutan Marathi Vidyalaya",
      roomLabel: "Hall B",
      locality: "Shaniwar Peth",
      areaType: BoothAreaType.urban,
      latitude: 18.516700,
      longitude: 73.852200,
      defaultRadiusMeters: 350,
      totalRegisteredVoters: 986,
      turnoutHistoryPct: 72.4,
      turnoutTierLabel: "High",
      regularVotersCount: 714,
      firstTimeYouthCount: 265,
      kutumbPramukhCount: 64,
      openGrievancesCount: 14,
      unvotedVotersCount: 272,
      rankedIssues: [
        BoothIssueMetric(
          title: "Old Wada Parking & Traffic",
          householdPct: 58,
          issueCount: 12,
          barColor: Color(0xFF3B82F6),
        ),
        BoothIssueMetric(
          title: "Garbage Collection Timing",
          householdPct: 41,
          issueCount: 8,
          barColor: Color(0xFF10B981),
        ),
        BoothIssueMetric(
          title: "Senior Citizen Pension Camps",
          householdPct: 27,
          issueCount: 5,
          barColor: Color(0xFFF59E0B),
        ),
      ],
      speechTalkingPoints:
          "Highlight multi-level two-wheeler parking plan near Shaniwar Wada, daily morning sanitation schedule, and senior citizen doorstep pension desks.",
      localKaryakartaName: "Ganesh Patil",
      localKaryakartaPhone: "+91 98229 11450",
    ),
    BoothBriefingModel(
      boothNumber: "104",
      boothName: "Zilla Parishad Primary School",
      roomLabel: "East Wing",
      locality: "Bavdhan Rural Belt",
      areaType: BoothAreaType.rural,
      latitude: 18.513100,
      longitude: 73.776900,
      defaultRadiusMeters: 750, // 500-1000m rural standard
      totalRegisteredVoters: 1320,
      turnoutHistoryPct: 61.2,
      turnoutTierLabel: "Moderate",
      regularVotersCount: 808,
      firstTimeYouthCount: 390,
      kutumbPramukhCount: 95,
      openGrievancesCount: 19,
      unvotedVotersCount: 512,
      rankedIssues: [
        BoothIssueMetric(
          title: "Approach Road & Bus Frequency",
          householdPct: 67,
          issueCount: 18,
          barColor: Color(0xFF3B82F6),
        ),
        BoothIssueMetric(
          title: "Tanker & Pipeline Water Schedule",
          householdPct: 52,
          issueCount: 14,
          barColor: Color(0xFF10B981),
        ),
        BoothIssueMetric(
          title: "PM Awas & Ladki Bahin Forms",
          householdPct: 36,
          issueCount: 9,
          barColor: Color(0xFFF59E0B),
        ),
      ],
      speechTalkingPoints:
          "Assure 20-minute PMPML feeder bus frequency for students and commuters, fast-track rural pipeline phase 2, and announce Saturday welfare form camps.",
      localKaryakartaName: "Pooja Jadhav",
      localKaryakartaPhone: "+91 94230 78901",
    ),
  ];
}
