import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'portal_http_transport.dart';
import 'portal_http_transport_http.dart';

/// Runtime environment & live-API configuration matching `apps/web/src/lib/api-client.ts`.
class PortalApiConfig {
  static const String envApiUrl =
      String.fromEnvironment('RAJTANTRA_API_URL', defaultValue: '');

  String baseUrl;
  bool liveApiEnabled;

  PortalApiConfig({
    String? baseUrl,
    bool? liveApiEnabled,
  })  : baseUrl = normalizeBaseUrl(
          baseUrl ??
              (envApiUrl.isNotEmpty ? envApiUrl : defaultBaseUrl()),
        ),
        liveApiEnabled = liveApiEnabled ?? true;

  static String defaultBaseUrl() {
    if (!kIsWeb || kReleaseMode) {
      return 'https://indiata.onrender.com/api/v1';
    }
    return 'http://localhost:4000/api/v1';
  }

  static String normalizeBaseUrl(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return defaultBaseUrl();
    return trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
  }
}

class PortalApiException implements Exception {
  final String message;
  final int statusCode;
  final dynamic payload;

  const PortalApiException(
    this.message, {
    required this.statusCode,
    this.payload,
  });

  @override
  String toString() => 'PortalApiException($statusCode): $message';
}

class PortalApiResponse<T> {
  final bool success;
  final int statusCode;
  final String message;
  final T data;
  final Map<String, dynamic>? meta;

  const PortalApiResponse({
    required this.success,
    required this.statusCode,
    required this.message,
    required this.data,
    this.meta,
  });
}

/// Shared NestJS REST client for Candidate Mobile & Karyakarta Mobile.
/// Supports JWT Bearer injection, envelope unwrapping, and automatic 401 refresh retry.
class PortalApiClient {
  final PortalApiConfig config;
  final PortalHttpHandler _transport;

  String? _accessToken;
  String? _refreshToken;
  Future<bool>? _inFlightRefresh;

  PortalApiClient({
    PortalApiConfig? config,
    PortalHttpHandler? transport,
    String? accessToken,
    String? refreshToken,
  })  : config = config ?? PortalApiConfig(),
        _transport = transport ?? executePlatformHttpRequest,
        _accessToken = accessToken,
        _refreshToken = refreshToken;

  String? get accessToken => _accessToken;
  String? get refreshToken => _refreshToken;
  bool get hasSession => _accessToken != null && _accessToken!.isNotEmpty;

  void setSession({required String? accessToken, String? refreshToken}) {
    _accessToken = accessToken;
    if (refreshToken != null) {
      _refreshToken = refreshToken;
    }
  }

  void clearSession() {
    _accessToken = null;
    _refreshToken = null;
  }

  Uri buildUri(String endpoint, [Map<String, String>? queryParams]) {
    final fullUrl = endpoint.startsWith('http')
        ? endpoint
        : '${config.baseUrl}${endpoint.startsWith('/') ? '' : '/'}$endpoint';
    final uri = Uri.parse(fullUrl);
    if (queryParams == null || queryParams.isEmpty) return uri;
    return uri.replace(
      queryParameters: {
        ...uri.queryParameters,
        ...queryParams,
      },
    );
  }

  Future<PortalApiResponse<dynamic>> get(
    String endpoint, {
    Map<String, String>? queryParams,
    bool skipAuth = false,
  }) =>
      request('GET', endpoint, queryParams: queryParams, skipAuth: skipAuth);

  Future<PortalApiResponse<dynamic>> post(
    String endpoint, {
    Map<String, dynamic>? body,
    Map<String, String>? queryParams,
    Map<String, String>? extraHeaders,
    bool skipAuth = false,
  }) =>
      request(
        'POST',
        endpoint,
        body: body,
        queryParams: queryParams,
        extraHeaders: extraHeaders,
        skipAuth: skipAuth,
      );

  Future<PortalApiResponse<dynamic>> patch(
    String endpoint, {
    Map<String, dynamic>? body,
    Map<String, String>? queryParams,
  }) =>
      request('PATCH', endpoint, body: body, queryParams: queryParams);

  Future<PortalApiResponse<dynamic>> put(
    String endpoint, {
    Map<String, dynamic>? body,
    Map<String, String>? queryParams,
  }) =>
      request('PUT', endpoint, body: body, queryParams: queryParams);

  Future<PortalApiResponse<dynamic>> request(
    String method,
    String endpoint, {
    Map<String, dynamic>? body,
    Map<String, String>? queryParams,
    Map<String, String>? extraHeaders,
    bool skipAuth = false,
    bool allowRetryAfterRefresh = true,
  }) async {
    final uri = buildUri(endpoint, queryParams);
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (extraHeaders != null) ...extraHeaders,
    };
    if (!skipAuth && _accessToken != null && _accessToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }

    final encodedBody = body != null ? jsonEncode(body) : null;
    final res = await _transport(method, uri, headers, encodedBody);

    if (res.statusCode == 401 &&
        !skipAuth &&
        allowRetryAfterRefresh &&
        _refreshToken != null &&
        _refreshToken!.isNotEmpty) {
      final refreshed = await _refreshSessionSingleFlight();
      if (refreshed) {
        return request(
          method,
          endpoint,
          body: body,
          queryParams: queryParams,
          extraHeaders: extraHeaders,
          skipAuth: false,
          allowRetryAfterRefresh: false,
        );
      }
    }

    dynamic decoded;
    if (res.body.trim().isNotEmpty) {
      try {
        decoded = jsonDecode(res.body);
      } catch (_) {
        decoded = res.body;
      }
    }

    if (res.statusCode < 200 || res.statusCode >= 300) {
      final msg = decoded is Map<String, dynamic>
          ? (decoded['message']?.toString() ??
              'HTTP ${res.statusCode} API Error')
          : 'HTTP ${res.statusCode} API Error';
      throw PortalApiException(
        msg,
        statusCode: res.statusCode,
        payload: decoded,
      );
    }

    if (decoded is Map<String, dynamic> && decoded.containsKey('data')) {
      return PortalApiResponse<dynamic>(
        success: decoded['success'] as bool? ?? true,
        statusCode: decoded['statusCode'] as int? ?? res.statusCode,
        message: decoded['message']?.toString() ?? 'OK',
        data: decoded['data'],
        meta: decoded['meta'] is Map<String, dynamic>
            ? decoded['meta'] as Map<String, dynamic>
            : null,
      );
    }

    return PortalApiResponse<dynamic>(
      success: true,
      statusCode: res.statusCode,
      message: 'OK',
      data: decoded,
    );
  }

  Future<PortalApiResponse<dynamic>> uploadMultipartFile(
    String endpoint, {
    required Uint8List bytes,
    required String fileName,
    required String mimeType,
    String fieldName = 'file',
    Map<String, String>? queryParams,
    bool skipAuth = false,
    bool allowRetryAfterRefresh = true,
  }) async {
    final uri = buildUri(endpoint, queryParams);
    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (!skipAuth && _accessToken != null && _accessToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }

    final res = await executePlatformMultipartRequest(
      uri,
      headers,
      fieldName: fieldName,
      bytes: bytes,
      fileName: fileName,
      mimeType: mimeType,
    );

    if (res.statusCode == 401 &&
        !skipAuth &&
        allowRetryAfterRefresh &&
        _refreshToken != null &&
        _refreshToken!.isNotEmpty) {
      final refreshed = await _refreshSessionSingleFlight();
      if (refreshed) {
        return uploadMultipartFile(
          endpoint,
          bytes: bytes,
          fileName: fileName,
          mimeType: mimeType,
          fieldName: fieldName,
          queryParams: queryParams,
          skipAuth: false,
          allowRetryAfterRefresh: false,
        );
      }
    }

    dynamic decoded;
    if (res.body.trim().isNotEmpty) {
      try {
        decoded = jsonDecode(res.body);
      } catch (_) {
        decoded = res.body;
      }
    }

    if (res.statusCode < 200 || res.statusCode >= 300) {
      final msg = decoded is Map<String, dynamic>
          ? (decoded['message']?.toString() ??
              'HTTP ${res.statusCode} Upload Error')
          : 'HTTP ${res.statusCode} Upload Error';
      throw PortalApiException(
        msg,
        statusCode: res.statusCode,
        payload: decoded,
      );
    }

    if (decoded is Map<String, dynamic> && decoded.containsKey('data')) {
      return PortalApiResponse<dynamic>(
        success: decoded['success'] as bool? ?? true,
        statusCode: decoded['statusCode'] as int? ?? res.statusCode,
        message: decoded['message']?.toString() ?? 'OK',
        data: decoded['data'],
        meta: decoded['meta'] is Map<String, dynamic>
            ? decoded['meta'] as Map<String, dynamic>
            : null,
      );
    }

    return PortalApiResponse<dynamic>(
      success: true,
      statusCode: res.statusCode,
      message: 'OK',
      data: decoded,
    );
  }

  Future<bool> _refreshSessionSingleFlight() async {
    if (_inFlightRefresh != null) {
      return _inFlightRefresh!;
    }
    final completer = Completer<bool>();
    _inFlightRefresh = completer.future;

    try {
      final res = await request(
        'POST',
        '/auth/refresh',
        body: {'refreshToken': _refreshToken},
        skipAuth: true,
        allowRetryAfterRefresh: false,
      );
      if (res.data is Map<String, dynamic>) {
        final map = res.data as Map<String, dynamic>;
        final newAccess = map['accessToken']?.toString();
        final newRefresh = map['refreshToken']?.toString();
        if (newAccess != null && newAccess.isNotEmpty) {
          setSession(accessToken: newAccess, refreshToken: newRefresh);
          completer.complete(true);
          return true;
        }
      }
      clearSession();
      completer.complete(false);
      return false;
    } catch (_) {
      clearSession();
      completer.complete(false);
      return false;
    } finally {
      _inFlightRefresh = null;
    }
  }
}
