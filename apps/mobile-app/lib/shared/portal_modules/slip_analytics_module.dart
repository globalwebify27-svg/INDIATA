import 'package:flutter/material.dart';
import '../design_system/portal_tokens.dart';

class SlipAnalyticsModuleScreen extends StatelessWidget {
  final PortalTokens tokens;
  final bool isCandidateMode;
  final int totalVotersCount;
  final int slipsDispatchedCount;
  final bool wrapInScaffold;

  const SlipAnalyticsModuleScreen({
    super.key,
    required this.tokens,
    required this.isCandidateMode,
    this.totalVotersCount = 3287,
    this.slipsDispatchedCount = 2642,
    this.wrapInScaffold = true,
  });

  @override
  Widget build(BuildContext context) {
    final t = tokens;
    final pct = totalVotersCount == 0
        ? 0.0
        : ((slipsDispatchedCount / totalVotersCount) * 100).clamp(0.0, 100.0);

    final segments = [
      (label: 'Confirmed & Leaning Supporters', done: 94, color: t.secondary),
      (label: 'Senior Citizens (60+)', done: 86, color: t.primary),
      (label: 'First-Time Youth Voters', done: 72, color: t.cyan),
    ];

    final booths = [
      (booth: '101', name: 'Navbharat High School #1', thermal: 412, wa: 618, pct: 90),
      (booth: '102', name: 'Municipal Boys School #2', thermal: 380, wa: 540, pct: 84),
      (booth: '103', name: 'Ambedkar Samaj Mandir', thermal: 295, wa: 397, pct: 74),
    ];

    final body = ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: t.cardBg,
            borderRadius: BorderRadius.circular(PortalRadius.card),
            border: Border.all(color: t.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'SLIP DISTRIBUTION COVERAGE',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w900,
                  color: t.textSecondary,
                  letterSpacing: 0.8,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '${pct.toStringAsFixed(1)}% Completed',
                    style: TextStyle(
                      fontSize: 20,
                      fontWeight: FontWeight.w900,
                      color: t.primary,
                    ),
                  ),
                  Text(
                    '$slipsDispatchedCount / $totalVotersCount Electors',
                    style: TextStyle(fontSize: 11.5, color: t.textSecondary),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              LinearProgressIndicator(
                value: pct / 100.0,
                backgroundColor: t.surfaceElevated,
                color: t.secondary,
                minHeight: 8,
                borderRadius: BorderRadius.circular(4),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Text(
          'PRIORITY SEGMENT PROGRESS',
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w900,
            color: t.textSecondary,
            letterSpacing: 0.8,
          ),
        ),
        const SizedBox(height: 8),
        ...segments.map(
          (s) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: t.cardBg,
              borderRadius: BorderRadius.circular(PortalRadius.control),
              border: Border.all(color: t.border),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(s.label,
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: t.textPrimary)),
                    Text('${s.done}%',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: s.color)),
                  ],
                ),
                const SizedBox(height: 6),
                LinearProgressIndicator(
                  value: s.done / 100.0,
                  backgroundColor: t.surfaceElevated,
                  color: s.color,
                  minHeight: 6,
                  borderRadius: BorderRadius.circular(3),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'BOOTH-WISE THERMAL VS WHATSAPP DISPATCH',
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w900,
            color: t.textSecondary,
            letterSpacing: 0.8,
          ),
        ),
        const SizedBox(height: 8),
        ...booths.map(
          (b) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: t.cardBg,
              borderRadius: BorderRadius.circular(PortalRadius.card),
              border: Border.all(color: t.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Booth #${b.booth} • ${b.name}',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: t.textPrimary)),
                    Text('${b.pct}%',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: t.secondary)),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  'Thermal Printed (58mm/80mm): ${b.thermal} • WhatsApp Digital: ${b.wa}',
                  style: TextStyle(fontSize: 11, color: t.textSecondary),
                ),
              ],
            ),
          ),
        ),
        if (isCandidateMode) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: t.cardBg,
              borderRadius: BorderRadius.circular(PortalRadius.card),
              border: Border.all(color: t.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Karyakarta Accountability (Top Cadres)',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.bold,
                    color: t.textPrimary,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '• Sachin D. Mane (Booths 101-103): 94% completion (42 pending)\n'
                  '• Pooja K. Pawar (Booths 104-105): 82% completion (118 pending)',
                  style: TextStyle(
                      fontSize: 11, color: t.textSecondary, height: 1.5),
                ),
              ],
            ),
          ),
        ],
      ],
    );

    if (!wrapInScaffold) return body;
    return Scaffold(
      backgroundColor: t.scaffoldBg,
      appBar: AppBar(
        backgroundColor: t.appBarBg,
        elevation: 0.5,
        title: Text(
          'Slip Distribution Analytics',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.bold,
            color: t.textPrimary,
          ),
        ),
      ),
      body: body,
    );
  }
}
