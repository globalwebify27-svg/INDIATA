import '../portal_api_client.dart';

/// Workforce, Shared Activation Keys, Booth Assignment & Update Requests repository.
class WorkforceRepository {
  final PortalApiClient client;
  const WorkforceRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchBooths() => client.get('/booths');

  Future<PortalApiResponse<dynamic>> fetchWorkforce() =>
      client.get('/booths/workforce');

  Future<PortalApiResponse<dynamic>> createWorkforceUser(
    Map<String, dynamic> body,
  ) =>
      client.post('/booths/workforce', body: body);

  Future<PortalApiResponse<dynamic>> updateWorkforceUser(
    String id,
    Map<String, dynamic> body,
  ) =>
      client.patch('/booths/workforce/$id', body: body);

  Future<PortalApiResponse<dynamic>> assignBooth({
    required String boothNumber,
    required String karyakartaId,
  }) =>
      client.post(
        '/booths/$boothNumber/assign-karyakarta',
        body: {'karyakartaId': karyakartaId},
      );

  Future<PortalApiResponse<dynamic>> fetchWorkforceKeys() =>
      client.get('/booths/workforce/keys');

  Future<PortalApiResponse<dynamic>> rotateWorkforceKeys({
    String keyType = 'ALL', // 'UNIQUE' | 'REACTIVATION' | 'ALL'
  }) =>
      client.post(
        '/booths/workforce/keys/rotate',
        body: {'keyType': keyType},
      );

  Future<PortalApiResponse<dynamic>> fetchUpdateRequests({int limit = 50}) =>
      client.get('/surveys/corrections', queryParams: {'limit': '$limit'});

  Future<PortalApiResponse<dynamic>> reviewUpdateRequest({
    required String requestId,
    required String decision, // 'APPROVED' | 'REJECTED'
    String? remarks,
  }) =>
      client.patch(
        '/surveys/corrections/$requestId/review',
        body: {
          'decision': decision,
          if (remarks != null && remarks.trim().isNotEmpty)
            'remarks': remarks.trim(),
        },
      );

  Future<PortalApiResponse<dynamic>> proposeCorrection(
    Map<String, dynamic> body,
  ) =>
      client.post('/surveys/corrections/propose', body: body);
}
