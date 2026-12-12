import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rajtantra_mobile_app/shared/design_system/portal_tokens.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/harkat_objections_module.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/households_influencers_module.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/knowledge_compliance_pr_modules.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/live_polling_module.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/live_queue_module.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/phone_book_module.dart';
import 'package:rajtantra_mobile_app/shared/portal_modules/slip_analytics_module.dart';

void main() {
  group('Phase 3 Low Crowd Alert & Cross-Portal Phone Book Logic', () {
    test('LowCrowdAlertHelper handles 10-digit normalization, 1-to-1 wa.me, and provider-gated Bulk API', () {
      expect(LowCrowdAlertHelper.normalizeIndianMobile10('+91 98221 11221'), '9822111221');
      expect(LowCrowdAlertHelper.normalizeIndianMobile10('09822111222'), '9822111222');
      expect(LowCrowdAlertHelper.normalizeIndianMobile10('12345'), isNull);
      expect(LowCrowdAlertHelper.normalizeIndianMobile10(''), isNull);

      const targets = [
        SharedPollingVoterTarget(
          id: 'v1',
          name: 'Rajesh Patil',
          boothNumber: '101',
          phone: '+91 98221 11221',
          hasVoted: false,
          classificationCode: 'STRONG_SUPPORTER',
        ),
        SharedPollingVoterTarget(
          id: 'v2',
          name: 'No Mobile Voter',
          boothNumber: '101',
          phone: '',
          hasVoted: false,
          classificationCode: 'NEUTRAL',
        ),
      ];

      // Flow 1: 1-to-1 WhatsApp redirect
      final oneOnOne = LowCrowdAlertHelper.evaluateDispatch(
        targets: targets,
        flowType: LowCrowdFlowType.oneOnOne,
      );
      expect(oneOnOne.status, LowCrowdDispatchStatus.redirected);
      expect(oneOnOne.eligibleCount, 1);
      expect(oneOnOne.skippedMissingMobile, 1);
      expect(oneOnOne.redirects.single.waMeUrl, contains('https://wa.me/919822111221?text='));

      // Flow 2 without provider credentials -> must NOT simulate Sent
      final bulkUnconfigured = LowCrowdAlertHelper.evaluateDispatch(
        targets: targets,
        flowType: LowCrowdFlowType.bulkApi,
        providerConfigured: false,
      );
      expect(bulkUnconfigured.status, LowCrowdDispatchStatus.providerNotConfigured);
      expect(bulkUnconfigured.confirmedByProvider, false);

      // Flow 2 with provider configured
      final bulkConfigured = LowCrowdAlertHelper.evaluateDispatch(
        targets: targets,
        flowType: LowCrowdFlowType.bulkApi,
        providerConfigured: true,
      );
      expect(bulkConfigured.status, LowCrowdDispatchStatus.sent);
      expect(bulkConfigured.confirmedByProvider, true);
    });

    test('PhoneBookLogicHelper detects duplicates and formats CSV/VCF exports with optional masking', () {
      const contacts = [
        SharedPhoneBookContact(
          id: '1',
          name: 'Rajesh Patil',
          phone: '+91 98221 11221',
          subtitle: 'Voter Roll',
          category: 'Voter Directory',
          ownerRole: 'KARYAKARTA',
          syncedFrom: 'Voter Roll',
          boothNumber: '101',
        ),
        SharedPhoneBookContact(
          id: '2',
          name: 'Rajesh Coordinator',
          phone: '9822111221',
          subtitle: 'Booth Desk',
          category: 'Booth Presidents',
          ownerRole: 'CANDIDATE',
          syncedFrom: 'Candidate Directory',
          isMappedToVoter: false,
          boothNumber: '101',
        ),
      ];

      final dups = PhoneBookLogicHelper.countDuplicatePhones(contacts);
      expect(dups['9822111221'], 2);

      final maskedCsv = PhoneBookLogicHelper.buildCsvExport(contacts, maskPhones: true);
      expect(maskedCsv, contains('XXXXXX1221'));
      expect(maskedCsv, isNot(contains('98221 11221')));

      final vcf = PhoneBookLogicHelper.buildVcfExport(contacts);
      expect(vcf, contains('BEGIN:VCARD'));
      expect(vcf, contains('FN:Rajesh Patil'));
      expect(vcf, contains('END:VCARD'));
    });

    testWidgets('SharedPhoneBookView renders owner tags, duplicate badge, and filters by owner', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: SharedPhoneBookView(
            tokens: PortalTokens.karyakarta(false),
            isCandidateMode: false,
            initialContacts: const [
              SharedPhoneBookContact(
                id: '1',
                name: 'Voter One',
                phone: '9822111221',
                subtitle: 'H.No 142',
                category: 'Voter Directory',
                ownerRole: 'KARYAKARTA',
                syncedFrom: 'Voter Roll',
              ),
              SharedPhoneBookContact(
                id: '2',
                name: 'Candidate Coord',
                phone: '+91 98221 11221',
                subtitle: 'Booth President',
                category: 'Core Strategy',
                ownerRole: 'CANDIDATE',
                syncedFrom: 'Candidate Directory',
                isMappedToVoter: false,
              ),
            ],
          ),
        ),
      );

      expect(find.text('Voter One'), findsOneWidget);
      expect(find.text('Candidate Coord'), findsOneWidget);
      expect(find.text('2x DUPLICATE'), findsNWidgets(2));

      await tester.tap(find.text('Karyakarta'));
      await tester.pump();
      expect(find.text('Voter One'), findsOneWidget);
      expect(find.text('Candidate Coord'), findsNothing);
    });
  });

  group('Phase 3 Shared Web-Parity Modules Smoke Tests', () {
    testWidgets('LivePolling, LiveQueue, Harkat, Households, SlipAnalytics, Knowledge, Compliance & PR Office render cleanly', (tester) async {
      final candidateTokens = PortalTokens.candidate(false);
      final karyakartaTokens = PortalTokens.karyakarta(true);

      await tester.pumpWidget(MaterialApp(home: LivePollingModuleScreen(tokens: candidateTokens, isCandidateMode: true)));
      expect(find.textContaining('CONSTITUENCY LIVE POLLING DESK'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: LiveQueueModuleScreen(tokens: karyakartaTokens, isCandidateMode: false)));
      expect(find.textContaining('Booth #101'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: HarkatObjectionsModuleScreen(tokens: candidateTokens, isCandidateMode: true)));
      expect(find.textContaining('HRK-2026-101'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: HouseholdsInfluencersModuleScreen(tokens: candidateTokens, isCandidateMode: true)));
      expect(find.textContaining('KUTUMB PRAMUKH'), findsWidgets);

      await tester.pumpWidget(MaterialApp(home: SlipAnalyticsModuleScreen(tokens: karyakartaTokens, isCandidateMode: false)));
      expect(find.textContaining('SLIP DISTRIBUTION COVERAGE'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: KnowledgeCenterModuleScreen(tokens: karyakartaTokens, isCandidateMode: false)));
      expect(find.textContaining('ECI-FORM-7'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: ComplianceGuardrailModuleScreen(tokens: candidateTokens, isCandidateMode: true)));
      expect(find.textContaining('ECI EXPENDITURE CEILING TRACKER'), findsOneWidget);

      await tester.pumpWidget(MaterialApp(home: PrOfficeCrmModuleScreen(tokens: karyakartaTokens, isCandidateMode: false)));
      expect(find.textContaining('Mukhyamantri Majhi Ladki Bahin Yojana'), findsOneWidget);
    });
  });
}
