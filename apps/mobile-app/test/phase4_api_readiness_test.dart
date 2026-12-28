import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:rajtantra_mobile_app/shared/api/portal_api_client.dart';
import 'package:rajtantra_mobile_app/shared/api/portal_http_transport.dart';
import 'package:rajtantra_mobile_app/shared/api/repositories/portal_repositories.dart';

void main() {
  group('Phase 4 Live API Client & NestJS Repository Contract Tests', () {
    test('PortalApiClient injects Bearer token, unwraps NestJS envelope, and handles errors', () async {
      Uri? capturedUri;
      Map<String, String>? capturedHeaders;

      final client = PortalApiClient(
        config: PortalApiConfig(
          baseUrl: 'https://api.indiata.in/api/v1/',
          liveApiEnabled: true,
        ),
        accessToken: 'jwt-initial',
        transport: (method, uri, headers, body) async {
          capturedUri = uri;
          capturedHeaders = headers;
          if (uri.path.endsWith('/voters')) {
            return PortalHttpResponse(
              statusCode: 200,
              body: jsonEncode({
                'success': true,
                'statusCode': 200,
                'message': 'OK',
                'data': [
                  {'id': 'v-1', 'name': 'Rajesh Patil'}
                ],
                'meta': {'page': 1, 'limit': 50, 'totalRecords': 1},
              }),
            );
          }
          return PortalHttpResponse(
            statusCode: 403,
            body: jsonEncode({
              'statusCode': 403,
              'message': 'Forbidden role access',
            }),
          );
        },
      );

      expect(client.config.baseUrl, 'https://api.indiata.in/api/v1');
      final res = await client.get('/voters', queryParams: {'page': '1'});
      expect(capturedUri.toString(), 'https://api.indiata.in/api/v1/voters?page=1');
      expect(capturedHeaders?['Authorization'], 'Bearer jwt-initial');
      expect(res.success, true);
      expect(res.data, isA<List>());
      expect(res.meta?['totalRecords'], 1);

      expect(
        () => client.get('/restricted'),
        throwsA(
          isA<PortalApiException>()
              .having((e) => e.statusCode, 'statusCode', 403)
              .having((e) => e.message, 'message', 'Forbidden role access'),
        ),
      );
    });

    test('PortalApiClient performs automatic 401 token refresh and retries original request', () async {
      final calls = <String>[];
      final client = PortalApiClient(
        config: PortalApiConfig(
          baseUrl: 'http://localhost:4000/api/v1',
          liveApiEnabled: true,
        ),
        accessToken: 'expired-jwt',
        refreshToken: 'valid-refresh',
        transport: (method, uri, headers, body) async {
          calls.add('$method ${uri.path}');
          if (uri.path.endsWith('/auth/refresh')) {
            return PortalHttpResponse(
              statusCode: 200,
              body: jsonEncode({
                'success': true,
                'data': {
                  'accessToken': 'fresh-jwt',
                  'refreshToken': 'fresh-refresh',
                },
              }),
            );
          }
          if (headers['Authorization'] == 'Bearer expired-jwt') {
            return const PortalHttpResponse(
              statusCode: 401,
              body: '{"message":"Unauthorized"}',
            );
          }
          return PortalHttpResponse(
            statusCode: 200,
            body: jsonEncode({'success': true, 'data': {'totalVoters': 1240}}),
          );
        },
      );

      final stats = await VoterRepository(client).fetchStats();
      expect(calls, [
        'GET /api/v1/voters/stats',
        'POST /api/v1/auth/refresh',
        'GET /api/v1/voters/stats',
      ]);
      expect(client.accessToken, 'fresh-jwt');
      expect(client.refreshToken, 'fresh-refresh');
      expect((stats.data as Map)['totalVoters'], 1240);
    });

    test('Repositories match exact NestJS routes & normalized payloads', () async {
      final recorded = <({String method, String path, Map<String, dynamic>? body})>[];

      final client = PortalApiClient(
        config: PortalApiConfig(
          baseUrl: 'http://localhost:4000/api/v1',
          liveApiEnabled: true,
        ),
        transport: (method, uri, headers, body) async {
          recorded.add((
            method: method,
            path: uri.path,
            body: body != null ? jsonDecode(body) as Map<String, dynamic> : null,
          ));
          return PortalHttpResponse(
            statusCode: 200,
            body: jsonEncode({
              'success': true,
              'data': {
                'accessToken': 'tok-1',
                'refreshToken': 'ref-1',
              },
            }),
          );
        },
      );

      final auth = AuthRepository(client);
      await auth.activateKaryakarta(
        activationKey: 'K9X2B7',
        keyType: 'AUTO',
        deviceUuid: 'dev-uuid-1',
      );
      expect(client.accessToken, 'tok-1');

      final voters = VoterRepository(client);
      await voters.updateClassification(voterId: 'v-01', classificationCode: 'Supporter');
      await voters.setKutumbPramukh(voterId: 'v-01', isKutumbPramukh: true, locked: true);
      await voters.updateTurnout(voterId: 'v-01', hasVoted: true);

      final polling = PollingRepository(client);
      await polling.sendLowCrowdAlert(voterIds: ['v-01'], flowType: 'ONE_ON_ONE');

      final ops = OperationsRepository(client);
      await ops.createManualContact(
        name: 'Suresh',
        phone: '+91 98221 00001',
        boothNumber: '101',
        familyName: 'Patil',
        linkedEpicId: ' abc100 ',
        notes: 'Follow up',
      );
      await ops.acknowledgeNotification('rcpt-99');

      expect(recorded[0].path, '/api/v1/auth/karyakarta/activate');
      expect(recorded[0].body?['activationKey'], 'K9X2B7');
      expect(recorded[0].body?['deviceUuid'], 'dev-uuid-1');
      expect(recorded[1].method, 'PATCH');
      expect(recorded[1].path, '/api/v1/voters/v-01/classification');
      expect(recorded[1].body?['classification'], 'STRONG_SUPPORTER');
      expect(recorded[2].path, '/api/v1/voters/v-01/kutumb-pramukh');
      expect(recorded[2].body?['kutumbPramukhSource'], 'MANUAL');
      expect(recorded[3].path, '/api/v1/voters/v-01/turnout');
      expect(recorded[3].body, {'isVoted': true});
      expect(recorded[4].path, '/api/v1/polling/low-crowd-alert');
      expect(recorded[4].body?['flowType'], 'ONE_ON_ONE');
      expect(recorded[5].path, '/api/v1/phone-book');
      expect(recorded[5].body?['familyName'], 'Patil');
      expect(recorded[5].body?['linkedEpicId'], 'ABC100');
      expect(recorded[5].body?['notes'], 'Follow up');
      expect(recorded[6].method, 'PATCH');
      expect(recorded[6].path, '/api/v1/karyakarta-notifications/receipts/rcpt-99/acknowledge');
    });
  });
}
