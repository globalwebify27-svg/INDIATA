import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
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

Future<PortalHttpResponse> executePlatformMultipartRequest(
  Uri uri,
  Map<String, String> headers, {
  required String fieldName,
  required Uint8List bytes,
  required String fileName,
  required String mimeType,
  Duration timeout = const Duration(seconds: 60),
}) async {
  final request = http.MultipartRequest('POST', uri);
  request.headers.addAll(headers);
  final parts = mimeType.split('/');
  final mediaType = parts.length == 2
      ? MediaType(parts[0], parts[1])
      : MediaType('application', 'octet-stream');

  request.files.add(
    http.MultipartFile.fromBytes(
      fieldName,
      bytes,
      filename: fileName,
      contentType: mediaType,
    ),
  );

  final streamedResponse = await request.send().timeout(timeout);
  final response = await http.Response.fromStream(streamedResponse).timeout(timeout);

  return PortalHttpResponse(
    statusCode: response.statusCode,
    body: response.body,
    headers: response.headers,
  );
}
