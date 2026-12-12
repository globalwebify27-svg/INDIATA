import '../../design_system/portal_tokens.dart';
import '../portal_api_client.dart';

/// Singleton registry holding shared live API client + repositories across Candidate & Karyakarta portals.
class PortalRepositoryRegistry {
  static final PortalRepositoryRegistry _instance =
      PortalRepositoryRegistry._internal();
  factory PortalRepositoryRegistry() => _instance;

  PortalRepositoryRegistry._internal()
      : apiClient = PortalApiClient() {
    _rebuildRepos();
  }

  PortalApiClient apiClient;
  late AuthRepository auth;
  late VoterRepository voters;
  late PollingRepository polling;
  late OperationsRepository operations;

  void configure({
    required String baseUrl,
    required bool liveApiEnabled,
    String? accessToken,
    String? refreshToken,
  }) {
    apiClient.config.baseUrl = PortalApiConfig.normalizeBaseUrl(baseUrl);
    apiClient.config.liveApiEnabled = liveApiEnabled;
    if (accessToken != null) {
      apiClient.setSession(
        accessToken: accessToken,
        refreshToken: refreshToken,
      );
    }
    _rebuildRepos();
  }

  void _rebuildRepos() {
    auth = AuthRepository(apiClient);
    voters = VoterRepository(apiClient);
    polling = PollingRepository(apiClient);
    operations = OperationsRepository(apiClient);
  }
}

/// Auth endpoints mapped 1:1 to `apps/api-core/src/modules/auth/auth.controller.ts`.
class AuthRepository {
  final PortalApiClient client;
  const AuthRepository(this.client);

  Future<Map<String, dynamic>> login({
    required String identifier,
    required String password,
  }) async {
    final res = await client.post(
      '/auth/login',
      body: {
        'identifier': identifier,
        'password': password,
      },
      skipAuth: true,
    );
    final payload = Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
    final accessToken = payload['accessToken']?.toString() ??
        payload['tokens']?['accessToken']?.toString();
    final refreshToken = payload['refreshToken']?.toString() ??
        payload['tokens']?['refreshToken']?.toString();
    if (accessToken != null && accessToken.isNotEmpty) {
      client.setSession(accessToken: accessToken, refreshToken: refreshToken);
    }
    return payload;
  }

  Future<Map<String, dynamic>> activateKaryakarta({
    required String activationCode,
    String? deviceId,
  }) async {
    final res = await client.post(
      '/auth/karyakarta/activate',
      body: {
        'activationCode': activationCode,
        if (deviceId != null) 'deviceId': deviceId,
      },
      skipAuth: true,
    );
    final payload = Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
    final accessToken = payload['accessToken']?.toString();
    final refreshToken = payload['refreshToken']?.toString();
    if (accessToken != null && accessToken.isNotEmpty) {
      client.setSession(accessToken: accessToken, refreshToken: refreshToken);
    }
    return payload;
  }

  Future<Map<String, dynamic>> fetchMe() async {
    final res = await client.get('/auth/me');
    return Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
  }

  Future<void> logout() async {
    final refresh = client.refreshToken;
    if (refresh != null && refresh.isNotEmpty && client.config.liveApiEnabled) {
      try {
        await client.post(
          '/auth/logout',
          body: {'refreshToken': refresh},
          skipAuth: true,
        );
      } catch (_) {
        // Proceed with local token clear even if offline.
      }
    }
    client.clearSession();
  }

  Future<bool> checkHealth() async {
    try {
      final res = await client.get('/health', skipAuth: true);
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return false;
    }
  }
}

/// Voter & Kutumb endpoints mapped 1:1 to `apps/api-core/src/modules/voters/voters.controller.ts`.
class VoterRepository {
  final PortalApiClient client;
  const VoterRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchVoters({
    String? search,
    String? boothNumber,
    String? classification,
    int page = 1,
    int limit = 50,
  }) {
    final query = <String, String>{
      'page': '$page',
      'limit': '$limit',
      if (search != null && search.trim().isNotEmpty) 'q': search.trim(),
      if (boothNumber != null && boothNumber != 'All')
        'boothNumber': boothNumber,
      if (classification != null && classification != 'All')
        'classification': PortalSentimentTokens.normalizeCode(classification),
    };
    return client.get('/voters', queryParams: query);
  }

  Future<PortalApiResponse<dynamic>> fetchStats() =>
      client.get('/voters/stats');

  Future<PortalApiResponse<dynamic>> fetchDossier(String voterId) =>
      client.get('/voters/$voterId');

  Future<PortalApiResponse<dynamic>> updateClassification({
    required String voterId,
    required String classificationCode,
  }) =>
      client.patch(
        '/voters/$voterId/classification',
        body: {
          'classification':
              PortalSentimentTokens.normalizeCode(classificationCode),
        },
      );

  Future<PortalApiResponse<dynamic>> setKutumbPramukh({
    required String voterId,
    required bool isKutumbPramukh,
    bool locked = true,
  }) =>
      client.patch(
        '/voters/$voterId/kutumb-pramukh',
        body: {
          'isKutumbPramukh': isKutumbPramukh,
          'kutumbPramukhSource': 'MANUAL',
          'kutumbPramukhLocked': locked,
        },
      );

  Future<PortalApiResponse<dynamic>> updateTurnout({
    required String voterId,
    required bool hasVoted,
    String? correctionReason,
  }) =>
      client.patch(
        '/voters/$voterId/turnout',
        body: {
          'hasVoted': hasVoted,
          if (correctionReason != null && correctionReason.isNotEmpty)
            'reason': correctionReason,
        },
      );
}

/// Live Polling & Queue endpoints mapped to `polling.controller.ts` & `polling-queue.controller.ts`.
class PollingRepository {
  final PortalApiClient client;
  const PollingRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchLiveTelemetry() =>
      client.get('/polling/live');

  Future<PortalApiResponse<dynamic>> fetchBoothTurnoutList({String? search}) =>
      client.get(
        '/polling/booths',
        queryParams: search != null && search.isNotEmpty
            ? {'search': search}
            : null,
      );

  Future<PortalApiResponse<dynamic>> fetchQueueStatus() =>
      client.get('/polling/queue-status');

  Future<PortalApiResponse<dynamic>> sendLowCrowdAlert({
    required List<String> voterIds,
    required String flowType, // 'ONE_ON_ONE' | 'BULK_API'
  }) =>
      client.post(
        '/polling/low-crowd-alert',
        body: {
          'voterIds': voterIds,
          'flowType': flowType,
        },
      );
}

/// Phone Book, Harkat, Tickets & Notifications endpoints mapped to `apps/api-core`.
class OperationsRepository {
  final PortalApiClient client;
  const OperationsRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchPhoneBookContacts({
    String? ownerRole,
    String? search,
  }) =>
      client.get(
        '/phone-book',
        queryParams: {
          if (ownerRole != null && ownerRole != 'ALL') 'ownerRole': ownerRole,
          if (search != null && search.isNotEmpty) 'q': search,
        },
      );

  Future<PortalApiResponse<dynamic>> createManualContact({
    required String name,
    required String phone,
    String? boothNumber,
    String? notes,
  }) =>
      client.post(
        '/phone-book',
        body: {
          'name': name,
          'phone': phone,
          if (boothNumber != null && boothNumber.isNotEmpty)
            'boothNumber': boothNumber,
          if (notes != null && notes.isNotEmpty) 'notes': notes,
        },
      );

  Future<PortalApiResponse<dynamic>> fetchHarkatObjections() =>
      client.get('/harkat/objections');

  Future<PortalApiResponse<dynamic>> flagHarkatObjection({
    required String voterName,
    required String objectionType,
    required String reason,
    String? epicId,
    String? boothNumber,
  }) =>
      client.post(
        '/harkat/objections',
        body: {
          'voterName': voterName,
          'objectionType': objectionType,
          'reason': reason,
          if (epicId != null && epicId.isNotEmpty) 'epicId': epicId,
          if (boothNumber != null && boothNumber.isNotEmpty)
            'boothNumber': boothNumber,
        },
      );

  Future<PortalApiResponse<dynamic>> fetchNotificationsInbox() =>
      client.get('/karyakarta-notifications/my-inbox');

  Future<PortalApiResponse<dynamic>> markNotificationSeen(String receiptId) =>
      client.patch('/karyakarta-notifications/receipts/$receiptId/seen');

  Future<PortalApiResponse<dynamic>> acknowledgeNotification(
          String receiptId) =>
      client.patch('/karyakarta-notifications/receipts/$receiptId/acknowledge');
}
