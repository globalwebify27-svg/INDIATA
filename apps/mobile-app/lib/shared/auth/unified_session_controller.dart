import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../api/portal_api_client.dart';
import '../api/repositories/portal_repositories.dart';

class UnifiedUserSession {
  final String id;
  final String name;
  final String email;
  final String phone;
  final String role;
  final String status;
  final String? organizationId;
  final String constituencyName;
  final List<int> assignedBooths;
  final List<String> extraPermissions;
  final bool hasAiSeat;
  final Map<String, dynamic> karyakartaAppConfig;

  const UnifiedUserSession({
    required this.id,
    required this.name,
    required this.email,
    required this.phone,
    required this.role,
    required this.status,
    this.organizationId,
    this.constituencyName = '',
    this.assignedBooths = const [],
    this.extraPermissions = const [],
    this.hasAiSeat = false,
    this.karyakartaAppConfig = const {},
  });

  bool get isCandidate =>
      role.toUpperCase() == 'CANDIDATE_ADMIN' ||
      role.toUpperCase() == 'CANDIDATE';

  bool get isKaryakarta => role.toUpperCase() == 'KARYAKARTA';

  bool get isActive => status.toUpperCase() == 'ACTIVE';

  bool get isPending => status.toUpperCase() == 'PENDING_APPROVAL';

  bool get isBlocked =>
      status.toUpperCase() == 'SUSPENDED' ||
      status.toUpperCase() == 'REJECTED' ||
      status.toUpperCase() == 'INACTIVE';

  bool hasPermission(String permission) =>
      extraPermissions.contains(permission);

  bool get hasHarkatAccess => hasPermission('HARKAT_OBJECTIONS');
  bool get hasExpenseAccess => hasPermission('EXPENSE_MANAGEMENT');
  bool get hasAiAccess => hasAiSeat || hasPermission('AI_MODE');

  factory UnifiedUserSession.fromPayload(
    Map<String, dynamic> payload, {
    Map<String, dynamic> appConfig = const {},
  }) {
    final user = payload['user'] is Map
        ? Map<String, dynamic>.from(payload['user'] as Map)
        : payload;

    final rawBooths = payload['assignedBooths'] ?? user['assignedBooths'];
    final booths = <int>[];
    if (rawBooths is List) {
      for (final b in rawBooths) {
        final parsed = int.tryParse(b.toString());
        if (parsed != null) booths.add(parsed);
      }
    }

    final rawPerms = user['extraPermissions'] ?? payload['extraPermissions'];
    final perms = <String>[];
    if (rawPerms is List) {
      for (final p in rawPerms) {
        perms.add(p.toString());
      }
    }

    return UnifiedUserSession(
      id: (user['id'] ?? '').toString(),
      name: (user['name'] ?? user['fullName'] ?? 'User').toString(),
      email: (user['email'] ?? '').toString(),
      phone: (user['phone'] ?? '').toString(),
      role: (user['role'] ?? 'CANDIDATE_ADMIN').toString(),
      status: (user['status'] ?? 'ACTIVE').toString(),
      organizationId: user['organizationId']?.toString(),
      constituencyName:
          (payload['constituencyName'] ?? user['constituencyName'] ?? '')
              .toString(),
      assignedBooths: booths,
      extraPermissions: perms,
      hasAiSeat: user['hasAiSeat'] == true || payload['hasAiSeat'] == true,
      karyakartaAppConfig: appConfig,
    );
  }

  UnifiedUserSession copyWith({
    Map<String, dynamic>? karyakartaAppConfig,
  }) {
    return UnifiedUserSession(
      id: id,
      name: name,
      email: email,
      phone: phone,
      role: role,
      status: status,
      organizationId: organizationId,
      constituencyName: constituencyName,
      assignedBooths: assignedBooths,
      extraPermissions: extraPermissions,
      hasAiSeat: hasAiSeat,
      karyakartaAppConfig: karyakartaAppConfig ?? this.karyakartaAppConfig,
    );
  }
}

/// Central single-app session controller managing JWT persistence,
/// `/auth/me` hydration, role-based routing, and permission flags.
class UnifiedSessionController extends ChangeNotifier {
  static final UnifiedSessionController instance =
      UnifiedSessionController._internal();

  UnifiedSessionController._internal();

  static const _kAccessTokenKey = 'rajtantra_access_token';
  static const _kRefreshTokenKey = 'rajtantra_refresh_token';
  static const _kDeviceUuidKey = 'rajtantra_device_uuid';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final PortalRepositoryRegistry _repos = PortalRepositoryRegistry.instance;

  UnifiedUserSession? _session;
  bool _isBootstrapping = true;
  bool _isLoading = false;
  String? _errorMessage;

  UnifiedUserSession? get session => _session;
  bool get isBootstrapping => _isBootstrapping;
  bool get isLoading => _isLoading;
  bool get isAuthenticated => _session != null;
  String? get errorMessage => _errorMessage;

  void clearError() {
    if (_errorMessage != null) {
      _errorMessage = null;
      notifyListeners();
    }
  }

  Future<String> getOrCreateDeviceUuid() async {
    try {
      final existing = await _storage.read(key: _kDeviceUuidKey);
      if (existing != null && existing.isNotEmpty) return existing;
      final rand = Random.secure();
      final bytes = List<int>.generate(16, (_) => rand.nextInt(256));
      final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
      final uuid =
          '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
      await _storage.write(key: _kDeviceUuidKey, value: uuid);
      return uuid;
    } catch (_) {
      return 'mobile-device-uuid';
    }
  }

  Future<void> bootstrap() async {
    _isBootstrapping = true;
    notifyListeners();

    try {
      final access = await _storage.read(key: _kAccessTokenKey);
      final refresh = await _storage.read(key: _kRefreshTokenKey);
      if (access != null && access.isNotEmpty) {
        _repos.client.setSession(accessToken: access, refreshToken: refresh);
        final mePayload = await _repos.auth.fetchMe();
        var nextSession = UnifiedUserSession.fromPayload(mePayload);
        if (nextSession.isKaryakarta) {
          nextSession = await _hydrateKaryakartaConfig(nextSession);
        }
        _session = nextSession;
      } else {
        _session = null;
      }
    } catch (_) {
      await _clearTokens();
      _session = null;
    } finally {
      _isBootstrapping = false;
      notifyListeners();
    }
  }

  Future<bool> loginCandidate({
    required String identifier,
    required String password,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final payload = await _repos.auth.login(
        identifier: identifier,
        password: password,
      );
      await _persistTokensFromClient();
      var nextSession = UnifiedUserSession.fromPayload(payload);
      if (nextSession.isKaryakarta) {
        nextSession = await _hydrateKaryakartaConfig(nextSession);
      }
      _session = nextSession;
      return true;
    } on PortalApiException catch (e) {
      _errorMessage = e.message;
      return false;
    } catch (e) {
      final url = _repos.client.config.baseUrl;
      _errorMessage =
          'Unable to connect to $url. Check internet or wait a few seconds if server is waking up.';
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<bool> activateKaryakarta({
    required String activationKey,
    String keyType = 'AUTO',
    String? phone,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final deviceUuid = await getOrCreateDeviceUuid();
      final payload = await _repos.auth.activateKaryakarta(
        activationKey: activationKey,
        keyType: keyType,
        phone: phone,
        deviceUuid: deviceUuid,
      );
      await _persistTokensFromClient();
      var nextSession = UnifiedUserSession.fromPayload(payload);
      nextSession = await _hydrateKaryakartaConfig(nextSession);
      _session = nextSession;
      return true;
    } on PortalApiException catch (e) {
      _errorMessage = e.message;
      return false;
    } catch (_) {
      final url = _repos.client.config.baseUrl;
      _errorMessage = 'Activation failed connecting to $url. Verify key and internet.';
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> refreshProfile() async {
    try {
      final mePayload = await _repos.auth.fetchMe();
      var nextSession = UnifiedUserSession.fromPayload(mePayload);
      if (nextSession.isKaryakarta) {
        nextSession = await _hydrateKaryakartaConfig(nextSession);
      }
      _session = nextSession;
      notifyListeners();
    } catch (_) {
      // Keep current session on transient network error
    }
  }

  Future<void> logout() async {
    _isLoading = true;
    notifyListeners();
    try {
      await _repos.auth.logout();
    } finally {
      await _clearTokens();
      _session = null;
      _errorMessage = null;
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<UnifiedUserSession> _hydrateKaryakartaConfig(
    UnifiedUserSession base,
  ) async {
    try {
      final cfg = await _repos.auth.fetchKaryakartaAppConfig();
      return base.copyWith(karyakartaAppConfig: cfg);
    } catch (_) {
      return base;
    }
  }

  Future<void> _persistTokensFromClient() async {
    final access = _repos.client.accessToken;
    final refresh = _repos.client.refreshToken;
    if (access != null && access.isNotEmpty) {
      await _storage.write(key: _kAccessTokenKey, value: access);
    }
    if (refresh != null && refresh.isNotEmpty) {
      await _storage.write(key: _kRefreshTokenKey, value: refresh);
    }
  }

  Future<void> _clearTokens() async {
    _repos.client.clearSession();
    try {
      await _storage.delete(key: _kAccessTokenKey);
      await _storage.delete(key: _kRefreshTokenKey);
    } catch (_) {}
  }
}
