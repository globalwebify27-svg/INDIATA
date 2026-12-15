import 'package:flutter_test/flutter_test.dart';
import 'package:rajtantra_mobile_app/candidate_experience/features/settings/models/karyakarta_app_config_model.dart';
import 'package:rajtantra_mobile_app/shared/api/portal_api_client.dart';
import 'package:rajtantra_mobile_app/shared/auth/unified_session_controller.dart';

void main() {
  group('Phase 1 Unified Role-Based Auth & API Config Tests', () {
    test('PortalApiConfig enables live API by default', () {
      final cfg = PortalApiConfig();
      expect(cfg.liveApiEnabled, true);
      expect(cfg.baseUrl.endsWith('/api/v1'), true);
    });

    test('UnifiedUserSession parses Candidate Admin role and active status', () {
      final session = UnifiedUserSession.fromPayload({
        'user': {
          'id': 'u-cand-1',
          'name': 'Adv. Vikram Patil',
          'email': 'vikram@indiata.in',
          'phone': '9876543210',
          'role': 'CANDIDATE_ADMIN',
          'status': 'ACTIVE',
          'organizationId': 'org-215',
        },
        'constituencyName': '215 - Kasba Peth',
      });

      expect(session.isCandidate, true);
      expect(session.isKaryakarta, false);
      expect(session.isActive, true);
      expect(session.isPending, false);
      expect(session.isBlocked, false);
      expect(session.constituencyName, '215 - Kasba Peth');
    });

    test('UnifiedUserSession parses Karyakarta booths, permissions, and gates', () {
      final session = UnifiedUserSession.fromPayload({
        'user': {
          'id': 'u-kar-1',
          'name': 'Sachin Mane',
          'phone': '9822001122',
          'role': 'KARYAKARTA',
          'status': 'PENDING_APPROVAL',
          'extraPermissions': ['HARKAT_OBJECTIONS', 'EXPENSE_MANAGEMENT'],
          'hasAiSeat': true,
        },
        'assignedBooths': [101, 102],
        'constituencyName': '215 - Kasba Peth',
      });

      expect(session.isKaryakarta, true);
      expect(session.isCandidate, false);
      expect(session.isPending, true);
      expect(session.isActive, false);
      expect(session.assignedBooths, [101, 102]);
      expect(session.hasHarkatAccess, true);
      expect(session.hasExpenseAccess, true);
      expect(session.hasAiAccess, true);
    });

    test('PortalProfileSettingsData matches Central DB settings schema round-trip', () {
      final parsed = PortalProfileSettingsData.fromBackend({
        'configVersion': 4,
        'apkBuildStatus': 'READY',
        'settings': {
          'candidateNameEn': 'Adv. Rajesh Shinde',
          'slipConfig': {'printerPreset': '80mm', 'slipWidthMm': 80},
          'mobileSecurityPrivacy': {'maskVoterMobiles': true},
        },
      });

      expect(parsed.configVersion, 4);
      expect(parsed.candidateNameEn, 'Adv. Rajesh Shinde');
      expect(parsed.printerPreset, '80mm');
      expect(parsed.secMaskVoterMobiles, true);

      final encoded = parsed.toJson();
      expect((encoded['slipConfig'] as Map)['printerPreset'], '80mm');
      expect((encoded['mobileSecurityPrivacy'] as Map)['maskVoterMobiles'], true);
    });
  });
}
