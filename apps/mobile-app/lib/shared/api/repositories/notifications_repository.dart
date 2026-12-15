import '../portal_api_client.dart';

/// Candidate -> Karyakarta Directives & Receipt Tracking repository.
class NotificationsRepository {
  final PortalApiClient client;
  const NotificationsRepository(this.client);

  Future<PortalApiResponse<dynamic>> fetchSentNotifications() =>
      client.get('/karyakarta-notifications');

  Future<PortalApiResponse<dynamic>> createNotification({
    required String title,
    required String message,
    required String category, // CANDIDATE_ORDER | CAMPAIGN_ANNOUNCEMENT | BOOTH_REMINDER
    required String screenShortcut,
    bool requireAcknowledgment = true,
    List<int>? targetBooths,
  }) =>
      client.post(
        '/karyakarta-notifications',
        body: {
          'title': title.trim(),
          'message': message.trim(),
          'category': category,
          'screenShortcut': screenShortcut,
          'requireAcknowledgment': requireAcknowledgment,
          if (targetBooths != null && targetBooths.isNotEmpty)
            'targetBooths': targetBooths,
        },
      );

  Future<PortalApiResponse<dynamic>> fetchReceipts(String notificationId) =>
      client.get('/karyakarta-notifications/$notificationId/receipts');
}
