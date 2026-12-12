class PortalHttpResponse {
  final int statusCode;
  final String body;
  final Map<String, String> headers;

  const PortalHttpResponse({
    required this.statusCode,
    required this.body,
    this.headers = const {},
  });
}

typedef PortalHttpHandler = Future<PortalHttpResponse> Function(
  String method,
  Uri uri,
  Map<String, String> headers,
  String? body,
);
