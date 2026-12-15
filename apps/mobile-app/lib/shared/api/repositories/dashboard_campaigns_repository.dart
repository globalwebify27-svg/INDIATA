import '../portal_api_client.dart';

/// Organization, Dashboard Stats, Tickets, Campaigns, Reports, Briefings & Settings repository.
class DashboardCampaignsRepository {
  final PortalApiClient client;
  const DashboardCampaignsRepository(this.client);

  // Organization & Dashboard
  Future<PortalApiResponse<dynamic>> fetchCurrentOrganization() =>
      client.get('/organizations/current');

  Future<PortalApiResponse<dynamic>> fetchSettingsProfile() =>
      client.get('/settings/profile');

  Future<PortalApiResponse<dynamic>> updateSettingsProfile(
    Map<String, dynamic> body,
  ) =>
      client.put('/settings/profile', body: body);

  Future<PortalApiResponse<dynamic>> triggerKaryakartaApkBuild(
    Map<String, dynamic> body,
  ) =>
      client.post('/karyakarta/build-apk', body: body);

  // Surveys
  Future<PortalApiResponse<dynamic>> submitSurvey(Map<String, dynamic> body) =>
      client.post('/surveys', body: body);

  Future<PortalApiResponse<dynamic>> fetchSurveys() => client.get('/surveys');

  // Tickets / Office & Issues
  Future<PortalApiResponse<dynamic>> fetchTickets() => client.get('/tickets');

  Future<PortalApiResponse<dynamic>> createTicket(Map<String, dynamic> body) =>
      client.post('/tickets', body: body);

  Future<PortalApiResponse<dynamic>> updateTicket(
    String id,
    Map<String, dynamic> body,
  ) =>
      client.patch('/tickets/$id', body: body);

  // Campaigns & Credits
  Future<PortalApiResponse<dynamic>> fetchCampaigns() =>
      client.get('/campaigns');

  Future<PortalApiResponse<dynamic>> fetchCredits() =>
      client.get('/campaigns/credits');

  Future<PortalApiResponse<dynamic>> fetchQuotaRequests() =>
      client.get('/campaigns/quota-requests');

  Future<PortalApiResponse<dynamic>> createQuotaRequest(
    Map<String, dynamic> body,
  ) =>
      client.post('/campaigns/quota-requests', body: body);

  Future<PortalApiResponse<dynamic>> estimateAudience(
    Map<String, dynamic> body,
  ) =>
      client.post('/campaigns/audience/estimate', body: body);

  Future<PortalApiResponse<dynamic>> fetchTemplates() =>
      client.get('/campaigns/templates');

  Future<PortalApiResponse<dynamic>> createCampaign(Map<String, dynamic> body) =>
      client.post('/campaigns', body: body);

  Future<PortalApiResponse<dynamic>> launchCampaign(String id) =>
      client.post('/campaigns/$id/launch');

  Future<PortalApiResponse<dynamic>> updateCampaignStatus(
    String id,
    String status,
  ) =>
      client.patch('/campaigns/$id/status', body: {'status': status});

  // Briefings, Reports, Subscriptions
  Future<PortalApiResponse<dynamic>> fetchBriefings() =>
      client.get('/briefings');

  Future<PortalApiResponse<dynamic>> generateBriefing(
    Map<String, dynamic> body,
  ) =>
      client.post('/briefings/generate', body: body);

  Future<PortalApiResponse<dynamic>> geoCheckBriefing(
    Map<String, dynamic> body,
  ) =>
      client.post('/briefings/geo-check', body: body);

  Future<PortalApiResponse<dynamic>> exportReport(Map<String, dynamic> body) =>
      client.post('/reports/export', body: body);

  Future<PortalApiResponse<dynamic>> fetchSubscriptionStoreConfig() =>
      client.get('/subscriptions/store-config');

  Future<PortalApiResponse<dynamic>> fetchSubscriptionRequests() =>
      client.get('/subscriptions/requests');

  Future<PortalApiResponse<dynamic>> createSubscriptionRequest(
    Map<String, dynamic> body,
  ) =>
      client.post('/subscriptions/requests', body: body);
}
