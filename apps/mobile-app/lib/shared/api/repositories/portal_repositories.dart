import 'dart:typed_data';
import '../../design_system/portal_tokens.dart';
import '../portal_api_client.dart';
import 'workforce_repository.dart';
import 'notifications_repository.dart';
import 'dashboard_campaigns_repository.dart';

/// Singleton registry holding shared live API client + repositories across Candidate & Karyakarta portals.
class PortalRepositoryRegistry {
  static final PortalRepositoryRegistry _instance =
      PortalRepositoryRegistry._internal();
  static PortalRepositoryRegistry get instance => _instance;
  factory PortalRepositoryRegistry() => _instance;

  PortalRepositoryRegistry._internal()
      : apiClient = PortalApiClient() {
    _rebuildRepos();
  }

  PortalApiClient apiClient;
  PortalApiClient get client => apiClient;
  late AuthRepository auth;
  late VoterRepository voters;
  late PollingRepository polling;
  late OperationsRepository operations;
  late WorkforceRepository workforce;
  late NotificationsRepository notifications;
  late DashboardCampaignsRepository dashboardCampaigns;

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
    workforce = WorkforceRepository(apiClient);
    notifications = NotificationsRepository(apiClient);
    dashboardCampaigns = DashboardCampaignsRepository(apiClient);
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
    required String activationKey,
    String keyType = 'AUTO',
    String? phone,
    String? deviceUuid,
  }) async {
    final res = await client.post(
      '/auth/karyakarta/activate',
      body: {
        'activationKey': activationKey.trim(),
        'keyType': keyType,
        if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        if (deviceUuid != null && deviceUuid.isNotEmpty)
          'deviceUuid': deviceUuid,
      },
      skipAuth: true,
    );
    final payload = Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
    final tokens = payload['tokens'] is Map
        ? Map<String, dynamic>.from(payload['tokens'] as Map)
        : payload;
    final accessToken = tokens['accessToken']?.toString();
    final refreshToken = tokens['refreshToken']?.toString();
    if (accessToken != null && accessToken.isNotEmpty) {
      client.setSession(accessToken: accessToken, refreshToken: refreshToken);
    }
    return payload;
  }

  Future<Map<String, dynamic>> forgotPassword({
    required String identifier,
  }) async {
    final res = await client.post(
      '/auth/forgot-password',
      body: {'identifier': identifier.trim()},
      skipAuth: true,
    );
    return Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
  }

  Future<Map<String, dynamic>> resetPassword({
    required String identifier,
    required String otp,
    required String newPassword,
  }) async {
    final res = await client.post(
      '/auth/reset-password',
      body: {
        'identifier': identifier.trim(),
        'otp': otp.trim(),
        'newPassword': newPassword,
      },
      skipAuth: true,
    );
    return Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
  }

  Future<Map<String, dynamic>> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    final res = await client.post(
      '/auth/change-password',
      body: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      },
    );
    return Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
  }

  Future<Map<String, dynamic>> fetchKaryakartaAppConfig() async {
    final res = await client.get('/karyakarta/app-config');
    return Map<String, dynamic>.from(
        res.data is Map ? res.data as Map : <String, dynamic>{});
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
          'isVoted': hasVoted,
          if (correctionReason != null && correctionReason.isNotEmpty)
            'reason': correctionReason,
        },
      );

  Future<PortalApiResponse<dynamic>> recordProfileSurvey(
    String voterId, String notes,
  ) =>
      client.post('/surveys', body: {'voterId': voterId, 'feedbackNotes': notes});

  Future<PortalApiResponse<dynamic>> createVoter(Map<String, dynamic> body) =>
      client.post('/voters', body: body);

  Future<PortalApiResponse<dynamic>> updateVoterProfile(
    String voterId,
    Map<String, dynamic> body,
  ) =>
      client.patch('/voters/$voterId', body: body);

  Future<PortalApiResponse<dynamic>> addVoterNote(
    String voterId,
    String note,
  ) =>
      client.post('/voters/$voterId/notes', body: {'text': note});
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

  Future<PortalApiResponse<dynamic>> mobilizeLowCrowdBooth({
    required int boothNumber,
    String? customMessage,
    String channel = 'WHATSAPP',
  }) =>
      client.post(
        '/polling/queue-status/mobilize',
        body: {
          'boothNumber': boothNumber,
          'channel': channel,
          if (customMessage != null && customMessage.trim().isNotEmpty)
            'customMessage': customMessage.trim(),
        },
      );

  Future<PortalApiResponse<dynamic>> reportQueueStatus({
    required int boothNumber,
    required String queueLevel,
    int estimatedWaitMins = 5,
  }) =>
      client.post(
        '/polling/queue-status',
        body: {
          'boothNumber': boothNumber,
          'queueLevel': queueLevel,
          'estimatedWaitMins': estimatedWaitMins,
        },
      );
}

/// Phone Book, Harkat, Tickets & Notifications endpoints mapped to `apps/api-core`.
class OperationsRepository {
  final PortalApiClient client;
  const OperationsRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchPhoneBookContacts({
    int page = 1,
    String? ownerRole,
    String? search,
  }) =>
      client.get(
        '/phone-book',
        queryParams: {
          'limit': '200', 'page': page.toString(),
          if (ownerRole != null && ownerRole != 'ALL') 'ownerRole': ownerRole,
          if (search != null && search.isNotEmpty) 'q': search,
        },
      );

  Future<PortalApiResponse<dynamic>> createManualContact({
    required String name,
    required String phone,
    String? boothNumber,
    String? notes,
    String? familyName,
    String? linkedEpicId,
  }) =>
      client.post(
        '/phone-book',
        body: {
          'name': name,
          'phone': phone,
          if (boothNumber != null && boothNumber.isNotEmpty)
            'boothNumber': boothNumber,
          if (familyName != null) 'familyName': familyName.trim(),
        if (linkedEpicId != null && linkedEpicId.trim().isNotEmpty)
          'linkedEpicId': linkedEpicId.trim().toUpperCase(),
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

  Future<PortalApiResponse<dynamic>> fetchHouseholds() =>
      client.get('/households');

  Future<PortalApiResponse<dynamic>> fetchInfluencers() =>
      client.get('/households/influencers');

  Future<PortalApiResponse<dynamic>> createInfluencer(
    Map<String, dynamic> body,
  ) =>
      client.post('/households/influencers', body: body);

  Future<PortalApiResponse<dynamic>> fetchForm6ShareLink() =>
      client.get('/new-voter-registrations/share-link');

  Future<PortalApiResponse<dynamic>> uploadForm6Document({
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
    String? docType,
  }) =>
      client.uploadMultipartFile(
        '/new-voter-registrations/upload',
        bytes: bytes,
        fileName: fileName,
        mimeType: mimeType,
        queryParams: docType != null && docType.isNotEmpty
            ? {'docType': docType}
            : null,
      );

  Future<PortalApiResponse<dynamic>> submitForm6Registration(
    Map<String, dynamic> body, {
    String? idempotencyKey,
  }) =>
      client.post(
        '/new-voter-registrations',
        body: body,
        extraHeaders: idempotencyKey != null && idempotencyKey.isNotEmpty
            ? {'Idempotency-Key': idempotencyKey}
            : null,
      );
}
