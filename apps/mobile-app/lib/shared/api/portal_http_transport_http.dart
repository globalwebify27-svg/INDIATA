import 'package:http/http.dart' as http;
import 'portal_http_transport.dart';

Future<PortalHttpResponse> executePlatformHttpRequest(
  String method,
  Uri uri,
  Map<String, String> headers,
  String? body, {
  Duration timeout = const Duration(seconds: 45),
}) async {
  final request = http.Request(method.toUpperCase(), uri);
  request.headers.addAll(headers);
  if (body != null && body.isNotEmpty) {
    request.body = body;
  }

  final streamedResponse = await request.send().timeout(timeout);
  final response = await http.Response.fromStream(streamedResponse).timeout(timeout);

  return PortalHttpResponse(
    statusCode: response.statusCode,
    body: response.body,
    headers: response.headers,
  );
}
