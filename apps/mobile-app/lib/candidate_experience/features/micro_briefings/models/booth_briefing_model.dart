import 'package:flutter/material.dart';

enum BoothAreaType { urban, rural }

class BoothIssueMetric {
  final String title;
  final double householdPct;
  final int issueCount;
  final Color barColor;

  const BoothIssueMetric({
    required this.title,
    required this.householdPct,
    required this.issueCount,
    required this.barColor,
  });
}

class BoothBriefingModel {
  final String boothNumber;
  final String boothName;
  final String roomLabel;
  final String locality;
  final BoothAreaType areaType;
  final double latitude;
  final double longitude;
  final int defaultRadiusMeters;
  final int totalRegisteredVoters;
  final double turnoutHistoryPct;
  final String turnoutTierLabel;
  final int regularVotersCount;
  final int firstTimeYouthCount;
  final int kutumbPramukhCount;
  final int openGrievancesCount;
  final int unvotedVotersCount;
  final List<BoothIssueMetric> rankedIssues;
  final String speechTalkingPoints;
  final String localKaryakartaName;
  final String localKaryakartaPhone;

  const BoothBriefingModel({
    required this.boothNumber,
    required this.boothName,
    required this.roomLabel,
    required this.locality,
    required this.areaType,
    required this.latitude,
    required this.longitude,
    required this.defaultRadiusMeters,
    required this.totalRegisteredVoters,
    required this.turnoutHistoryPct,
    required this.turnoutTierLabel,
    required this.regularVotersCount,
    required this.firstTimeYouthCount,
    required this.kutumbPramukhCount,
    required this.openGrievancesCount,
    required this.unvotedVotersCount,
    required this.rankedIssues,
    required this.speechTalkingPoints,
    required this.localKaryakartaName,
    required this.localKaryakartaPhone,
  });

  String get deepLinkPayload => "indiata://booth-briefing/$boothNumber";

  String get pushTitle => "📍 Arrived near Booth #$boothNumber — $boothName";

  String get pushBody {
    final topIssue = rankedIssues.isNotEmpty ? rankedIssues.first : null;
    final pct = topIssue != null ? "${topIssue.householdPct.toStringAsFixed(0)}%" : "local";
    final issueName = topIssue?.title.toLowerCase() ?? "civic";
    return "$pct of households here reported $issueName issues. $firstTimeYouthCount First-Time Youth voters nearby. Tap for full micro-briefing before speaking.";
  }
}

class GeoBriefingTriggerEvent {
  final BoothBriefingModel booth;
  final int distanceMeters;
  final double candidateLat;
  final double candidateLng;
  final DateTime triggeredAt;

  const GeoBriefingTriggerEvent({
    required this.booth,
    required this.distanceMeters,
    required this.candidateLat,
    required this.candidateLng,
    required this.triggeredAt,
  });
}
