import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rajtantra_mobile_app/shared/design_system/portal_tokens.dart';
import 'package:rajtantra_mobile_app/shared/voter_core/voter_widgets.dart';
import 'package:rajtantra_mobile_app/candidate_experience/core/theme/candidate_theme.dart';
import 'package:rajtantra_mobile_app/candidate_experience/features/voters/models/voter_model.dart';
import 'package:rajtantra_mobile_app/karyakarta_experience/karyakarta_experience.dart';

void main() {
  group('PortalTokens & Web Parity Tests', () {
    test('Candidate Light & Dark tokens match Candidate Web globals.css', () {
      final light = PortalTokens.candidate(false);
      expect(light.primary, const Color(0xFF2087FE));
      expect(light.secondary, const Color(0xFF12CF94));
      expect(light.warning, const Color(0xFFFC7C36));
      expect(light.scaffoldBg, const Color(0xFFF8FAFC));
      expect(light.cardBg, Colors.white);
      expect(light.border, const Color(0xFFE2E8F0));
      expect(light.sidebarBg, const Color(0xFF080D16));
      expect(light.sidebarActiveBg, const Color(0xFF1D61E0));
      expect(light.aiAccent, const Color(0xFF6256D9));

      final dark = PortalTokens.candidate(true);
      expect(dark.primary, const Color(0xFF1D61E0));
      expect(dark.secondary, const Color(0xFF10B981));
      expect(dark.warning, const Color(0xFFF59E0B));
      expect(dark.scaffoldBg, const Color(0xFF101827));
      expect(dark.cardBg, const Color(0xFF151E2D));
      expect(dark.border, const Color(0xFF29364A));

      final wrapper = CandidateColors(false);
      expect(wrapper.primary, const Color(0xFF2087FE));
      expect(wrapper.aiAccent, const Color(0xFF6256D9));
    });

    test('Karyakarta Light & Dark tokens match Karyakarta Web globals.css & Sidebar', () {
      final light = PortalTokens.karyakarta(false);
      expect(light.primary, const Color(0xFF2087FE));
      expect(light.scaffoldBg, const Color(0xFFF8FAFC));
      expect(light.cardBg, Colors.white);
      expect(light.sidebarBg, const Color(0xFF020617));
      expect(light.sidebarActiveBg, const Color(0xFF2087FE));

      final dark = PortalTokens.karyakarta(true);
      expect(dark.scaffoldBg, const Color(0xFF101827));
      expect(dark.cardBg, const Color(0xFF151E2D));
      expect(dark.border, const Color(0xFF29364A));

      final kColors = AppThemeColors(true);
      expect(kColors.scaffoldBg, const Color(0xFF101827));
      expect(kColors.cardBg, const Color(0xFF151E2D));
      expect(kColors.primary, const Color(0xFF2087FE));
    });

    test('5-point sentiment normalizer maps legacy values cleanly', () {
      expect(PortalSentimentTokens.normalizeCode('SUPPORTER'), 'STRONG_SUPPORTER');
      expect(PortalSentimentTokens.normalizeCode('favorable'), 'STRONG_SUPPORTER');
      expect(PortalSentimentTokens.normalizeCode('OPPONENT'), 'STRONG_OPPOSITION');
      expect(PortalSentimentTokens.normalizeCode('DOUBTFUL'), 'NEUTRAL');
      expect(PortalSentimentTokens.normalizeCode('UNDECIDED'), 'NEUTRAL');
      expect(PortalSentimentTokens.normalizeCode('LEANING_SUPPORTER'), 'LEANING_SUPPORTER');
      expect(PortalSentimentTokens.normalizeCode('LEANING_OPPOSITION'), 'LEANING_OPPOSITION');
    });

    test('Standardized 5 Issue categories match approved spec', () {
      expect(PortalIssueStandards.categories.length, 5);
      expect(
        PortalIssueStandards.categories,
        containsAll(<String>[
          'Water Supply & Drainage',
          'Roads & Streetlights',
          'Garbage & Sanitation',
          'Ration Card & Govt. Schemes',
          'Voter ID / Slip Corrections',
        ]),
      );
    });
  });

  group('Phase 2 Voter Core, Kutumb Pramukh & Karyakarta Dashboard Parity', () {
    test('Candidate VoterSentiment enum maps all 5 Web codes and legacy aliases', () {
      expect(VoterSentiment.strongSupporter.code, 'STRONG_SUPPORTER');
      expect(VoterSentiment.leaningSupporter.code, 'LEANING_SUPPORTER');
      expect(VoterSentiment.neutral.code, 'NEUTRAL');
      expect(VoterSentiment.leaningOpposition.code, 'LEANING_OPPOSITION');
      expect(VoterSentiment.strongOpposition.code, 'STRONG_OPPOSITION');

      expect(VoterSentimentX.fromCode('STRONG_SUPPORTER'), VoterSentiment.strongSupporter);
      expect(VoterSentimentX.fromCode('favorable'), VoterSentiment.strongSupporter);
      expect(VoterSentimentX.fromCode('LEANING_SUPPORTER'), VoterSentiment.leaningSupporter);
      expect(VoterSentimentX.fromCode('doubtful'), VoterSentiment.neutral);
      expect(VoterSentimentX.fromCode('LEANING_OPPOSITION'), VoterSentiment.leaningOpposition);
      expect(VoterSentimentX.fromCode('opposition'), VoterSentiment.strongOpposition);
    });

    testWidgets('SentimentBadge and SentimentPickerCard trigger 5-point code selection', (tester) async {
      String? picked;
      final tokens = PortalTokens.karyakarta(false);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                const SentimentBadge(
                  classificationCode: 'LEANING_SUPPORTER',
                  isDark: false,
                ),
                SentimentPickerCard(
                  currentCode: 'NEUTRAL',
                  tokens: tokens,
                  onSelect: (code) => picked = code,
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.text('Leaning Supporter'), findsWidgets);
      await tester.tap(find.text('Strong Supporter'));
      await tester.pump();
      expect(picked, 'STRONG_SUPPORTER');
    });

    testWidgets('KutumbPramukhSection renders AUTO/MANUAL source badge, lock, and family bulk CTA', (tester) async {
      bool? toggled;
      bool bulkApplied = false;
      final tokens = PortalTokens.candidate(false);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: KutumbPramukhSection(
                tokens: tokens,
                familyId: 'FAM-101-142-PATIL',
                currentSentimentCode: 'STRONG_SUPPORTER',
                isKutumbPramukh: true,
                kutumbPramukhSource: 'MANUAL',
                kutumbPramukhLocked: true,
                members: const [
                  SharedFamilyMemberSummary(
                    id: 'v-02',
                    name: 'Sunita Patil',
                    relation: 'Wife • H.No 142',
                    age: 44,
                    epic: 'MH/04/101/00235',
                    sentimentCode: 'LEANING_SUPPORTER',
                  ),
                ],
                onToggleKutumbPramukh: (val) => toggled = val,
                onToggleManualLock: () {},
                onApplyFamilySentiment: () => bulkApplied = true,
              ),
            ),
          ),
        ),
      );

      expect(find.text('Kutumb Pramukh & Household'), findsOneWidget);
      expect(find.textContaining('MANUAL'), findsWidgets);
      expect(find.text('Sunita Patil'), findsOneWidget);
      await tester.tap(find.byType(Checkbox));
      await tester.pump();
      expect(toggled, false);

      await tester.tap(find.text('Apply "Strong Supporter" to Whole Family'));
      await tester.pump();
      expect(bulkApplied, true);
    });

    testWidgets('Karyakarta Dashboard renders all 15 KPIs and enforces Caste RBAC', (tester) async {
      final c = AppThemeColors(false);
      final voters = [
        VoterItem(
          id: 'v-1',
          name: 'Rajesh Patil',
          marathiName: 'राजेश पाटील',
          epicId: 'EPIC1',
          age: 48,
          gender: 'M',
          houseNo: '142',
          boothNo: '101',
          phone: '+91 99999 00001',
          classification: 'STRONG_SUPPORTER',
          isVisited: true,
          isImportant: true,
          isKutumbPramukh: true,
        ),
      ];
      final issues = [
        IssueItem(
          id: 'ISS-1',
          title: 'Low pressure',
          citizenName: 'Rajesh Patil',
          category: 'Water Supply & Drainage',
          priority: 'HIGH',
          status: 'NEW',
          boothNo: '101',
          date: 'Today',
        ),
      ];

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: DashboardScreen(
              c: c,
              isDark: false,
              voters: voters,
              issues: issues,
              slipHistory: const [],
              onKpiTap: (_) {},
              onQuickActionTap: (_) {},
            ),
          ),
        ),
      );

      expect(find.text('Assigned Voters'), findsOneWidget);
      expect(find.text('Strong Supporter'), findsOneWidget);
      expect(find.text('Leaning Supporter'), findsOneWidget);
      expect(find.text('Leaning Opposition'), findsOneWidget);
      expect(find.text('Strong Opposition'), findsOneWidget);
      expect(find.text('Kutumb Pramukh'), findsOneWidget);
      expect(find.text('Resolved Issues'), findsOneWidget);
      expect(find.text('Slips Dispatched'), findsOneWidget);
      expect(find.textContaining('Maratha'), findsNothing);
      expect(find.textContaining('Brahmin'), findsNothing);
    });
  });
}
