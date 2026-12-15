import 'package:flutter/foundation.dart';
import '../../../../shared/api/repositories/portal_repositories.dart';
import '../../../../shared/auth/unified_session_controller.dart';
import '../models/candidate_user.dart';

class CandidateAuthService extends ChangeNotifier {
  static final CandidateAuthService _instance = CandidateAuthService._internal();
  factory CandidateAuthService() => _instance;
  CandidateAuthService._internal();

  // Preset Demo Accounts retained for reference/tests
  static final CandidateUser demoActive = CandidateUser(
    id: "cand-active-001",
    name: "Adv. Vikram Patil",
    candidateNameMr: "ॲड. विक्रम पाटील",
    mobile: "9876543210",
    email: "vikram.patil@rajtantra.in",
    constituencyCode: "215",
    constituencyName: "Kasba Peth",
    constituencyNameMr: "२१५ - कसबा पेठ",
    partyName: "Rashtravadi Mahayuti",
    partyNameMr: "राष्ट्रवादी महायुती",
    role: CandidateRole.candidate,
    status: CandidateAccountStatus.active,
    token: "jwt_token_active_vikram_215",
    lastLoginAt: DateTime.now(),
    organizationId: "org-pune-215",
  );

  static final CandidateUser demoPending = CandidateUser(
    id: "cand-pending-002",
    name: "Smt. Priya Sharma",
    candidateNameMr: "श्रीमती प्रिया शर्मा",
    mobile: "9823012345",
    email: "priya.sharma@rajtantra.in",
    constituencyCode: "214",
    constituencyName: "Pune Cantonment",
    constituencyNameMr: "२१४ - पुणे छावणी",
    partyName: "Independent Coalition",
    partyNameMr: "अपक्ष आघाडी",
    role: CandidateRole.candidate,
    status: CandidateAccountStatus.pendingApproval,
    token: "jwt_token_pending_priya_214",
    lastLoginAt: DateTime.now().subtract(const Duration(hours: 3)),
    organizationId: "org-pune-214",
  );

  static final CandidateUser demoSuspended = CandidateUser(
    id: "cand-suspended-003",
    name: "Shri. Ramesh Shinde",
    candidateNameMr: "श्री. रमेश शिंदे",
    mobile: "9812345678",
    email: "ramesh.shinde@rajtantra.in",
    constituencyCode: "216",
    constituencyName: "Kothrud",
    constituencyNameMr: "२१६ - कोथरूड",
    partyName: "Democratic Front",
    partyNameMr: "लोकशाही आघाडी",
    role: CandidateRole.candidate,
    status: CandidateAccountStatus.suspended,
    token: "jwt_token_suspended_ramesh_216",
    lastLoginAt: DateTime.now().subtract(const Duration(days: 2)),
    organizationId: "org-pune-216",
  );

  CandidateUser? _currentUser;
  bool _isLoading = false;
  String? _pendingMobileForOtp;

  CandidateUser? get currentUser {
    final s = UnifiedSessionController.instance.session;
    if (s != null && s.isCandidate) {
      return CandidateUser(
        id: s.id,
        name: s.name,
        candidateNameMr: s.name,
        mobile: s.phone,
        email: s.email,
        constituencyCode: '',
        constituencyName: s.constituencyName.isNotEmpty ? s.constituencyName : 'Constituency',
        constituencyNameMr: s.constituencyName,
        partyName: 'INDIATA',
        role: CandidateRole.candidate,
        status: s.isPending
            ? CandidateAccountStatus.pendingApproval
            : (s.isBlocked
                ? CandidateAccountStatus.suspended
                : CandidateAccountStatus.active),
        token: PortalRepositoryRegistry.instance.client.accessToken ?? '',
        lastLoginAt: DateTime.now(),
        organizationId: s.organizationId ?? '',
      );
    }
    return _currentUser;
  }

  bool get isAuthenticated => currentUser != null;
  bool get isLoading => _isLoading;
  String? get pendingMobileForOtp => _pendingMobileForOtp;

  void initializeWithUser(CandidateUser user) {
    _currentUser = user;
    notifyListeners();
  }

  Future<bool> login({
    required String mobileOrEmail,
    required String password,
  }) async {
    _isLoading = true;
    notifyListeners();

    final ok = await UnifiedSessionController.instance.loginCandidate(
      identifier: mobileOrEmail.trim(),
      password: password,
    );
    if (ok) {
      _currentUser = currentUser;
    }

    _isLoading = false;
    notifyListeners();
    return ok;
  }

  void prepareOtpVerification(String mobile) {
    _pendingMobileForOtp = mobile;
    notifyListeners();
  }

  Future<bool> verifyOtp(String otp) async {
    return otp.length == 6;
  }

  Future<void> refreshApprovalStatus() async {
    _isLoading = true;
    notifyListeners();
    await UnifiedSessionController.instance.refreshProfile();
    _isLoading = false;
    notifyListeners();
  }

  void switchAccount(CandidateUser account) {
    _currentUser = account;
    notifyListeners();
  }

  Future<void> logout() async {
    await UnifiedSessionController.instance.logout();
    _currentUser = null;
    _pendingMobileForOtp = null;
    notifyListeners();
  }
}
