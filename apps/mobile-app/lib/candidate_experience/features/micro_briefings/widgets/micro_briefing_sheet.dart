import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../core/theme/candidate_theme.dart';
import '../models/booth_briefing_model.dart';

class MicroBriefingSheet extends StatelessWidget {
  final GeoBriefingTriggerEvent event;
  final int activeRadiusMeters;
  final String candidateDisplayName;
  final CandidateColors c;
  final VoidCallback onContactKaryakarta;
  final VoidCallback onViewUnvotedVoters;

  const MicroBriefingSheet({
    super.key,
    required this.event,
    required this.activeRadiusMeters,
    required this.candidateDisplayName,
    required this.c,
    required this.onContactKaryakarta,
    required this.onViewUnvotedVoters,
  });

  static Future<void> show(
    BuildContext context, {
    required GeoBriefingTriggerEvent event,
    required int activeRadiusMeters,
    required String candidateDisplayName,
    required CandidateColors c,
    required VoidCallback onContactKaryakarta,
    required VoidCallback onViewUnvotedVoters,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => DraggableScrollableSheet(
        initialChildSize: 0.88,
        minChildSize: 0.55,
        maxChildSize: 0.95,
        expand: false,
        builder: (ctx, scrollController) => Container(
          decoration: BoxDecoration(
            color: c.cardBg,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            border: Border(
              top: BorderSide(color: c.borderColor, width: 1),
            ),
          ),
          child: SingleChildScrollView(
            controller: scrollController,
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 24),
            child: MicroBriefingSheet(
              event: event,
              activeRadiusMeters: activeRadiusMeters,
              candidateDisplayName: candidateDisplayName,
              c: c,
              onContactKaryakarta: onContactKaryakarta,
              onViewUnvotedVoters: onViewUnvotedVoters,
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final booth = event.booth;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Drag Handle
        Center(
          child: Container(
            width: 40,
            height: 4,
            margin: const EdgeInsets.only(bottom: 14),
            decoration: BoxDecoration(
              color: c.textMuted.withOpacity(0.45),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),

        // 1. Inline Proximity Radius Map Widget
        _buildProximityMapPreview(booth),
        const SizedBox(height: 14),

        // 2. Location Header & Active Proximity Badge
        Row(
          children: [
            const Icon(Icons.location_on_rounded, size: 14, color: Color(0xFF475569)),
            const SizedBox(width: 4),
            Text(
              "LOCATION BRIEFING • BOOTH #${booth.boothNumber}",
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.7,
                color: c.textSecondary,
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          "${booth.boothName}, ${booth.roomLabel}",
          style: TextStyle(
            fontSize: 19,
            fontWeight: FontWeight.w900,
            color: c.textPrimary,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          "${booth.locality} • ${_formatInt(booth.totalRegisteredVoters)} Total Registered Voters",
          style: TextStyle(fontSize: 12, color: c.textSecondary),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(
            color: c.isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9),
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: c.borderColor),
          ),
          child: Text(
            "Active Proximity: ${event.distanceMeters} meters away (Geofence: ${activeRadiusMeters}m)",
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: c.textPrimary,
            ),
          ),
        ),
        const SizedBox(height: 14),

        // 3. Key Booth Metrics (2x2 Grid)
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 8,
          crossAxisSpacing: 8,
          childAspectRatio: 2.35,
          children: [
            _metricTile(
              title: "Turnout History: ${booth.turnoutHistoryPct.toStringAsFixed(1)}% (${booth.turnoutTierLabel})",
              subtitle: "${_formatInt(booth.regularVotersCount)} Regular Voters",
            ),
            _metricTile(
              title: "First-Time Youth: ${_formatInt(booth.firstTimeYouthCount)}",
              subtitle: "Ages 18–25 (Active Segment)",
            ),
            _metricTile(
              title: "Kutumb Pramukh: ${_formatInt(booth.kutumbPramukhCount)}",
              subtitle: "Key family heads mapped",
            ),
            _metricTile(
              title: "Open Grievances: ${booth.openGrievancesCount}",
              subtitle: "Actionable civic issues",
            ),
          ],
        ),
        const SizedBox(height: 16),

        // 4. Ranked Local Issues & Grievances
        Text(
          "TOP LOCAL ISSUES & GRIEVANCES (SURVEYED)",
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            letterSpacing: 0.7,
            color: c.textSecondary,
          ),
        ),
        const SizedBox(height: 10),
        ...booth.rankedIssues.asMap().entries.map((entry) {
          final idx = entry.key + 1;
          final issue = entry.value;
          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                RichText(
                  text: TextSpan(
                    style: TextStyle(fontSize: 12.5, color: c.textPrimary),
                    children: [
                      TextSpan(
                        text: "$idx. ${issue.title}",
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      TextSpan(
                        text:
                            " — ${issue.householdPct.toStringAsFixed(0)}% of surveyed households (${issue.issueCount} issues logged)",
                        style: TextStyle(
                          fontWeight: FontWeight.w500,
                          color: c.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 5),
                ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: LinearProgressIndicator(
                    value: (issue.householdPct / 100.0).clamp(0.0, 1.0),
                    minHeight: 6,
                    backgroundColor:
                        c.isDark ? const Color(0xFF272732) : const Color(0xFFE2E8F0),
                    valueColor: AlwaysStoppedAnimation<Color>(issue.barColor),
                  ),
                ),
              ],
            ),
          );
        }),
        const SizedBox(height: 6),

        // 5. Speech Talking Points Box
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: c.isDark ? const Color(0xFF1A2238) : const Color(0xFFF3F6FD),
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: c.isDark ? const Color(0xFF2E3B5E) : const Color(0xFFD6E2F7),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Text("💡", style: TextStyle(fontSize: 13)),
                  const SizedBox(width: 6),
                  Text(
                    "QUICK SPEECH BRIEFING:",
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.5,
                      color: c.textPrimary,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 5),
              Text(
                booth.speechTalkingPoints,
                style: TextStyle(
                  fontSize: 12,
                  height: 1.4,
                  color: c.textSecondary,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),

        // 6. Footer Actions (Primary Call Karyakarta + Secondary Unvoted Voter List)
        SizedBox(
          width: double.infinity,
          height: 44,
          child: ElevatedButton.icon(
            onPressed: onContactKaryakarta,
            icon: const Icon(Icons.phone_in_talk_rounded, size: 18, color: Colors.white),
            label: Text(
              "Contact Local Karyakarta (${booth.localKaryakartaName})",
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF2E6CC4),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              elevation: 0,
            ),
          ),
        ),
        const SizedBox(height: 8),
        SizedBox(
          width: double.infinity,
          height: 44,
          child: OutlinedButton(
            onPressed: onViewUnvotedVoters,
            style: OutlinedButton.styleFrom(
              side: BorderSide(color: c.borderColor, width: 1.2),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            child: Text(
              "View Full Voter List (${_formatInt(booth.unvotedVotersCount)} Unvoted)",
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: c.textPrimary,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildProximityMapPreview(BoothBriefingModel booth) {
    final ratio = (event.distanceMeters / math.max(1, activeRadiusMeters)).clamp(0.12, 0.85);

    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: Container(
        height: 145,
        width: double.infinity,
        decoration: BoxDecoration(
          border: Border.all(color: c.borderColor),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Stack(
          children: [
            Positioned.fill(
              child: CustomPaint(
                painter: _ProximityMapPainter(
                  isDark: c.isDark,
                  proximityRatio: ratio,
                ),
              ),
            ),
            // Booth Pin Label
            Positioned(
              left: 145,
              top: 38,
              right: 12,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: const Color(0xFF334155),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 2),
                    ),
                    child: const Icon(Icons.location_on_rounded, size: 14, color: Colors.white),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                      decoration: BoxDecoration(
                        color: (c.isDark ? Colors.black : Colors.white).withOpacity(0.85),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        "Booth #${booth.boothNumber} — ${booth.boothName}, ${booth.roomLabel}",
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: c.textPrimary,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            // Candidate Pin Label
            Positioned(
              left: 68,
              bottom: 18,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(5),
                    decoration: BoxDecoration(
                      color: const Color(0xFF2E6CC4),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 2),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF2E6CC4).withOpacity(0.4),
                          blurRadius: 8,
                        ),
                      ],
                    ),
                    child: const Icon(Icons.near_me_rounded, size: 12, color: Colors.white),
                  ),
                  const SizedBox(height: 3),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: (c.isDark ? Colors.black : Colors.white).withOpacity(0.88),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      "You ($candidateDisplayName)",
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: c.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _metricTile({required String title, required String subtitle}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: c.isDark ? const Color(0xFF1A1D24) : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: c.borderColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: c.textPrimary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            subtitle,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 10.5, color: c.textSecondary),
          ),
        ],
      ),
    );
  }

  String _formatInt(int value) {
    final s = value.toString();
    if (s.length <= 3) return s;
    return "${s.substring(0, s.length - 3)},${s.substring(s.length - 3)}";
  }
}

class _ProximityMapPainter extends CustomPainter {
  final bool isDark;
  final double proximityRatio;

  _ProximityMapPainter({
    required this.isDark,
    required this.proximityRatio,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final bgPaint = Paint()
      ..color = isDark ? const Color(0xFF141B26) : const Color(0xFFEDF1E8);
    canvas.drawRect(Offset.zero & size, bgPaint);

    // Park blocks
    final parkPaint = Paint()
      ..color = isDark ? const Color(0xFF172B24) : const Color(0xFFD5EBD0);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(size.width * 0.65, 10, size.width * 0.25, size.height * 0.45),
        const Radius.circular(10),
      ),
      parkPaint,
    );

    // Subtle roads
    final roadPaint = Paint()
      ..color = isDark ? const Color(0xFF283344) : Colors.white
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(0, size.height * 0.72),
      Offset(size.width, size.height * 0.28),
      roadPaint,
    );
    canvas.drawLine(
      Offset(size.width * 0.22, 0),
      Offset(size.width * 0.56, size.height),
      roadPaint,
    );

    // Geofence Radius Ring centered around Booth Pin
    final center = Offset(size.width * 0.46, size.height * 0.44);
    final ringRadius = 56.0;
    final fillPaint = Paint()
      ..color = const Color(0xFF3B82F6).withOpacity(0.14)
      ..style = PaintingStyle.fill;
    final borderPaint = Paint()
      ..color = const Color(0xFF3B82F6).withOpacity(0.55)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6;
    canvas.drawCircle(center, ringRadius, fillPaint);
    canvas.drawCircle(center, ringRadius, borderPaint);

    // Proximity dashed vector hint between Booth center and Candidate pin
    final candidatePt = Offset(
      center.dx - ringRadius * (0.45 + 0.25 * proximityRatio),
      center.dy + ringRadius * (0.35 + 0.25 * proximityRatio),
    );
    final linkPaint = Paint()
      ..color = const Color(0xFF2E6CC4).withOpacity(0.6)
      ..strokeWidth = 1.8;
    canvas.drawLine(center, candidatePt, linkPaint);
  }

  @override
  bool shouldRepaint(covariant _ProximityMapPainter oldDelegate) {
    return oldDelegate.isDark != isDark || oldDelegate.proximityRatio != proximityRatio;
  }
}
