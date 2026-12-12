import 'dart:convert';
import 'dart:io';
import 'portal_http_transport.dart';

Future<PortalHttpResponse> executePlatformHttpRequest(
  String method,
  Uri uri,
  Map<String, String> headers,
  String? body, {
  Duration timeout = const Duration(seconds: 12),
}) async {
  final client = HttpClient()..connectionTimeout = timeout;
  try {
    final request = await client.openUrl(method, uri).timeout(timeout);
    headers.forEach((key, value) => request.headers.set(key, value));
    if (body != null && body.isNotEmpty) {
      final bytes = utf8.encode(body);
      request.contentLength = bytes.length;
      request.add(bytes);
    }
    final response = await request.close().timeout(timeout);
    final responseBody = await utf8.decodeStream(response).timeout(timeout);
    final responseHeaders = <String, String>{};
    response.headers.forEach((name, values) {
      if (values.isNotEmpty) {
        responseHeaders[name] = values.join(', ');
      }
    });
    return PortalHttpResponse(
      statusCode: response.statusCode,
      body: responseBody,
      headers: responseHeaders,
    );
  } finally {
    client.close(force: true);
  }
}
