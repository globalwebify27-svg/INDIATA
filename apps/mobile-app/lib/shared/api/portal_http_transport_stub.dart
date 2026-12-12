import 'portal_http_transport.dart';

Future<PortalHttpResponse> executePlatformHttpRequest(
  String method,
  Uri uri,
  Map<String, String> headers,
  String? body, {
  Duration timeout = const Duration(seconds: 12),
}) {
  throw UnsupportedError(
    'Direct dart:io HttpClient is unavailable on this platform; inject a custom PortalHttpHandler for Web or offline demo mode.',
  );
}
