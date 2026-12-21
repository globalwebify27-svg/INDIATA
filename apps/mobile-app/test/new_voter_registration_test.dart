import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rajtantra_mobile_app/karyakarta_experience/features/new_voter/form6_validators.dart';
import 'package:rajtantra_mobile_app/karyakarta_experience/features/new_voter/new_voter_registration_screen.dart';
import 'package:rajtantra_mobile_app/karyakarta_experience/features/new_voter/share_form_link_sheet.dart';
import 'package:rajtantra_mobile_app/shared/design_system/portal_tokens.dart';

void main() {
  group('Form6Validators', () {
    test('validates age >= 18 from ISO DOB', () {
      final now = DateTime.now();
      expect(
        Form6Validators.calculateAgeFromDob('${now.year - 20}-01-01'),
        greaterThanOrEqualTo(19),
      );
      expect(
        Form6Validators.calculateAgeFromDob('${now.year - 16}-06-15'),
        lessThan(18),
      );
    });

    test('validates 10-digit mobile, 6-digit PIN, and 12-digit optional Aadhaar', () {
      expect(Form6Validators.isValidMobile10('9876543210'), isTrue);
      expect(Form6Validators.isValidMobile10('+91 98765 43210'), isTrue);
      expect(Form6Validators.isValidMobile10('12345'), isFalse);

      expect(Form6Validators.isValidPin6('411030'), isTrue);
      expect(Form6Validators.isValidPin6('4110'), isFalse);

      expect(Form6Validators.formatAadhaar12('432156789012'), '4321-5678-9012');
      expect(Form6Validators.isValidOptionalAadhaar12('', true), isTrue);
      expect(Form6Validators.isValidOptionalAadhaar12('1234', false), isTrue);
      expect(Form6Validators.isValidOptionalAadhaar12('4321-5678-9012', true), isTrue);
      expect(Form6Validators.isValidOptionalAadhaar12('43215', true), isFalse);
      expect(Form6Validators.isValidOptionalAadhaar12('000000000000', true), isFalse);
    });

    test('transliterates common names to Devanagari', () {
      expect(Form6Validators.quickTransliterateToDevanagari('Rahul'), 'राहुल');
      expect(Form6Validators.quickTransliterateToDevanagari('Sharma'), 'शर्मा');
    });
  });

  group('KaryakartaNewVoterScreen & ShareFormLinkSheet', () {
    testWidgets('renders sticky Share Form Link card and 3-step wizard validation',
        (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: KaryakartaNewVoterScreen(
              isDark: false,
              cadreName: 'Rajesh Kumar',
              constituencyName: '215 - Kasba Peth',
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('Share Form Link'), findsOneWidget);
      expect(find.text('Add New Voter (Form 6)'), findsOneWidget);
      expect(find.text('Step 1 of 3'), findsOneWidget);
      expect(find.text('Continue'), findsOneWidget);

      // Tapping Continue with empty required fields triggers Step 1 error
      await tester.tap(find.text('Continue'));
      await tester.pump();
      expect(
        find.text('First Name and Surname (English) are required.'),
        findsOneWidget,
      );
    });

    testWidgets('ShareFormLinkSheet displays WhatsApp, SMS, Copy Link, and Show QR Code',
        (tester) async {
      final tokens = PortalTokens.karyakarta(false);
      const linkData = KaryakartaShareLinkData(
        code: 'rajesh-a1b2c3d4',
        shareUrl: 'https://voters.campaign.in/voter-registration/rajesh-a1b2c3d4',
        constituencyName: '215 - Kasba Peth',
        organizationName: 'Campaign Desk',
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () => showShareFormLinkSheet(
                  context,
                  tokens: tokens,
                  linkData: linkData,
                ),
                child: const Text('Open Share'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('Open Share'));
      await tester.pumpAndSettle();

      expect(find.text('WhatsApp'), findsOneWidget);
      expect(find.text('SMS'), findsOneWidget);
      expect(find.text('Copy Link'), findsOneWidget);
      expect(find.text('Show QR Code'), findsOneWidget);
    });
  });
}
