import 'package:flutter/material.dart';

class KaryakartaAppConfig {
  String themeColorHex;
  String campaignHeaderTitle;
  String dailyMissionNotice;
  bool enableDoorstepSurveys;
  bool enableVoterSlips;
  bool enableGpsVerification;
  bool enablePublicIssues;
  bool enableDeceasedVoterFlagging;
  bool enableOfflineCaching;

  KaryakartaAppConfig({
    this.themeColorHex = '#0F2744',
    this.campaignHeaderTitle = 'Adv. Vikram Patil Official Campaign',
    this.dailyMissionNotice =
        'Kasba Peth Vijay Sankalp: Focus on morning wada surveys between 7 AM and 11 AM!',
    this.enableDoorstepSurveys = true,
    this.enableVoterSlips = true,
    this.enableGpsVerification = true,
    this.enablePublicIssues = true,
    this.enableDeceasedVoterFlagging = true,
    this.enableOfflineCaching = true,
  });

  Color get themeColor {
    final hex = themeColorHex.replaceAll('#', '');
    return Color(int.parse('FF$hex', radix: 16));
  }
}

class NotificationModuleRow {
  final String key;
  final String label;
  final String description;
  bool webPortal;
  bool mobileWhatsApp;

  NotificationModuleRow({
    required this.key,
    required this.label,
    required this.description,
    required this.webPortal,
    required this.mobileWhatsApp,
  });

  Map<String, dynamic> toJson() => {
        'key': key,
        'label': label,
        'description': description,
        'webPortal': webPortal,
        'mobileWhatsApp': mobileWhatsApp,
      };

  factory NotificationModuleRow.fromJson(Map<String, dynamic> m) =>
      NotificationModuleRow(
        key: (m['key'] ?? '').toString(),
        label: (m['label'] ?? '').toString(),
        description: (m['description'] ?? '').toString(),
        webPortal: m['webPortal'] != false,
        mobileWhatsApp: m['mobileWhatsApp'] != false,
      );
}

/// Web-matched settings model matching `apps/web/src/lib/portal-settings-store.ts`
/// and `apps/api-core/src/modules/settings/settings.dto.ts`.
class PortalProfileSettingsData {
  int configVersion;
  String candidateNameEn;
  String candidateNameLocal;
  bool showPersonFields;
  String partyNameEn;
  String partyNameLocal;
  String votingSymbolEn;
  String primaryWhatsAppPhone;
  String supportHelplinePhone;
  String officialEmail;
  String headOfficeAddress;
  String electionType;
  String constituencyGeography;
  String electionNameEn;
  String pollingStartTime;
  String pollingEndTime;
  String portalLanguage;
  String slipPrintLanguage;
  bool aiCopilotEnabled;
  bool twoFactorEnabled;

  // Tab 2: Notifications Matrix
  List<NotificationModuleRow> moduleNotifications;

  // Tab 3: Voter Slip Designer & Channels
  String printerPreset; // '58mm' | '80mm' | 'A6'
  int slipWidthMm;
  bool showOuterBorder;
  bool showCandidatePhotoSymbol;
  bool showPollingTimings;
  bool showQrBarcode;
  bool showKaryakartaFooter;
  bool showBilingualDetails;
  String slipUrl;
  String whatsappBusinessNumber;
  int dailyThrottleLimit;
  bool autoStopOnStopReply;
  String smsDltEntityId;
  String smsSenderId;
  bool smsUnicodeEnabled;
  bool smsDndFilterEnabled;
  String voiceCallerId;
  String voiceProfile;
  String voiceAllowedWindow;

  // Tab 4: Karyakarta Mobile App & APK Builder
  String appName;
  String appTheme; // Orange | Blue | Green | Saffron | Purple
  String accountType; // SALE | DEMO
  String electionProject;
  bool pdfExcelImport;
  bool allowImage;
  String lastBuildStatus;
  String lastApkDownloadUrl;

  bool modDashboard;
  bool modVotersSearch;
  bool modFieldSurvey;
  bool modSlipPrint;
  bool modOfficeIssues;
  bool modStrictBoothEnforcement;
  bool modOfflineCaching;
  bool toolBluetoothPrinter;
  bool toolWhatsAppShare;
  bool secInstantKickout;
  bool secMaskVoterMobiles;
  bool secScreenshotBlocker;
  bool fieldMandatoryGps;
  bool fieldLiveMap;
  bool fieldBulkSurvey;
  bool fieldMarkVotedSos;

  PortalProfileSettingsData({
    this.configVersion = 1,
    this.candidateNameEn = 'Adv. Vikram Patil',
    this.candidateNameLocal = 'ॲड. विक्रम पाटील',
    this.showPersonFields = false,
    this.partyNameEn = 'Rashtravadi Mahayuti',
    this.partyNameLocal = 'राष्ट्रवादी महायुती',
    this.votingSymbolEn = 'Rising Sun',
    this.primaryWhatsAppPhone = '+91 98220 99999',
    this.supportHelplinePhone = '+91 20 2445 0000',
    this.officialEmail = 'warroom@kasba215.in',
    this.headOfficeAddress = '142 Shaniwar Peth, Near Kelkar Museum, Pune',
    this.electionType = 'Vidhan Sabha (Assembly)',
    this.constituencyGeography = '215 - Kasba Peth, Pune',
    this.electionNameEn = 'Maharashtra Assembly Election',
    this.pollingStartTime = '07:00 AM',
    this.pollingEndTime = '06:00 PM',
    this.portalLanguage = 'English',
    this.slipPrintLanguage = 'Bilingual (English + Local)',
    this.aiCopilotEnabled = true,
    this.twoFactorEnabled = true,
    List<NotificationModuleRow>? moduleNotifications,
    this.printerPreset = '58mm',
    this.slipWidthMm = 58,
    this.showOuterBorder = true,
    this.showCandidatePhotoSymbol = true,
    this.showPollingTimings = true,
    this.showQrBarcode = true,
    this.showKaryakartaFooter = true,
    this.showBilingualDetails = true,
    this.slipUrl = 'https://indiata.in/slip',
    this.whatsappBusinessNumber = '+91 98220 99999',
    this.dailyThrottleLimit = 10000,
    this.autoStopOnStopReply = true,
    this.smsDltEntityId = '1701168900001234',
    this.smsSenderId = 'INDVOT',
    this.smsUnicodeEnabled = true,
    this.smsDndFilterEnabled = true,
    this.voiceCallerId = '+91 20 7117 2150',
    this.voiceProfile = 'Marathi Female Warm',
    this.voiceAllowedWindow = '09:00 AM - 08:00 PM',
    this.appName = 'Kasba215 Karyakarta',
    this.appTheme = 'Blue',
    this.accountType = 'SALE',
    this.electionProject = 'Kasba Peth Assembly',
    this.pdfExcelImport = true,
    this.allowImage = true,
    this.lastBuildStatus = 'IDLE',
    this.lastApkDownloadUrl = '',
    this.modDashboard = true,
    this.modVotersSearch = true,
    this.modFieldSurvey = true,
    this.modSlipPrint = true,
    this.modOfficeIssues = true,
    this.modStrictBoothEnforcement = true,
    this.modOfflineCaching = true,
    this.toolBluetoothPrinter = true,
    this.toolWhatsAppShare = true,
    this.secInstantKickout = true,
    this.secMaskVoterMobiles = false,
    this.secScreenshotBlocker = true,
    this.fieldMandatoryGps = true,
    this.fieldLiveMap = true,
    this.fieldBulkSurvey = true,
    this.fieldMarkVotedSos = true,
  }) : moduleNotifications = moduleNotifications ??
            [
              NotificationModuleRow(
                key: 'voter_profile_survey',
                label: 'Voter Profile & Survey Updates',
                description: 'Field survey submissions & voter profile edits',
                webPortal: true,
                mobileWhatsApp: true,
              ),
              NotificationModuleRow(
                key: 'voter_slip_delivery',
                label: 'Voter Slip & WhatsApp Delivery',
                description: 'Slip generation, thermal prints & WhatsApp share',
                webPortal: true,
                mobileWhatsApp: true,
              ),
              NotificationModuleRow(
                key: 'grievance_tickets',
                label: 'Office & Citizen Grievances',
                description: 'New ticket creation, escalations & resolutions',
                webPortal: true,
                mobileWhatsApp: true,
              ),
              NotificationModuleRow(
                key: 'harkat_objections',
                label: 'Harkat & Form 7/8 Objections',
                description: 'Duplicate / shifted voter objections raised by cadre',
                webPortal: true,
                mobileWhatsApp: false,
              ),
              NotificationModuleRow(
                key: 'live_polling_alerts',
                label: 'Poll-Day Low Crowd & Turnout Alerts',
                description: 'Hourly booth turnout & queue mobilization triggers',
                webPortal: true,
                mobileWhatsApp: true,
              ),
            ];

  factory PortalProfileSettingsData.fromBackend(
    Map<String, dynamic> payload,
  ) {
    final raw = payload['settings'] is Map
        ? Map<String, dynamic>.from(payload['settings'] as Map)
        : payload;
    final slip = raw['slipConfig'] is Map
        ? Map<String, dynamic>.from(raw['slipConfig'] as Map)
        : <String, dynamic>{};
    final wa = raw['whatsappSettings'] is Map
        ? Map<String, dynamic>.from(raw['whatsappSettings'] as Map)
        : <String, dynamic>{};
    final sms = raw['smsSettings'] is Map
        ? Map<String, dynamic>.from(raw['smsSettings'] as Map)
        : <String, dynamic>{};
    final voice = raw['voiceSettings'] is Map
        ? Map<String, dynamic>.from(raw['voiceSettings'] as Map)
        : <String, dynamic>{};
    final apk = raw['mobileApkConfig'] is Map
        ? Map<String, dynamic>.from(raw['mobileApkConfig'] as Map)
        : <String, dynamic>{};
    final core = raw['mobileCoreModules'] is Map
        ? Map<String, dynamic>.from(raw['mobileCoreModules'] as Map)
        : <String, dynamic>{};
    final tools = raw['mobileSlipTools'] is Map
        ? Map<String, dynamic>.from(raw['mobileSlipTools'] as Map)
        : <String, dynamic>{};
    final sec = raw['mobileSecurityPrivacy'] is Map
        ? Map<String, dynamic>.from(raw['mobileSecurityPrivacy'] as Map)
        : <String, dynamic>{};
    final fp = raw['mobileFieldPolling'] is Map
        ? Map<String, dynamic>.from(raw['mobileFieldPolling'] as Map)
        : <String, dynamic>{};

    final modRows = (raw['moduleNotifications'] is List)
        ? (raw['moduleNotifications'] as List)
            .whereType<Map>()
            .map((e) =>
                NotificationModuleRow.fromJson(Map<String, dynamic>.from(e)))
            .toList()
        : null;

    return PortalProfileSettingsData(
      configVersion: int.tryParse(
              '${payload['configVersion'] ?? raw['configVersion'] ?? 1}') ??
          1,
      candidateNameEn:
          (raw['candidateNameEn'] ?? 'Adv. Vikram Patil').toString(),
      candidateNameLocal:
          (raw['candidateNameLocal'] ?? 'ॲड. विक्रम पाटील').toString(),
      showPersonFields: raw['showPersonFields'] == true,
      partyNameEn: (raw['partyNameEn'] ?? 'Rashtravadi Mahayuti').toString(),
      partyNameLocal: (raw['partyNameLocal'] ?? 'राष्ट्रवादी महायुती').toString(),
      votingSymbolEn: (raw['votingSymbolEn'] ?? 'Rising Sun').toString(),
      primaryWhatsAppPhone:
          (raw['primaryWhatsAppPhone'] ?? '+91 98220 99999').toString(),
      supportHelplinePhone:
          (raw['supportHelplinePhone'] ?? '+91 20 2445 0000').toString(),
      officialEmail: (raw['officialEmail'] ?? 'warroom@kasba215.in').toString(),
      headOfficeAddress:
          (raw['headOfficeAddress'] ?? '142 Shaniwar Peth, Pune').toString(),
      electionType:
          (raw['electionType'] ?? 'Vidhan Sabha (Assembly)').toString(),
      constituencyGeography:
          (raw['constituencyGeography'] ?? '215 - Kasba Peth, Pune').toString(),
      electionNameEn:
          (raw['electionNameEn'] ?? 'Maharashtra Assembly Election').toString(),
      pollingStartTime: (raw['pollingStartTime'] ?? '07:00 AM').toString(),
      pollingEndTime: (raw['pollingEndTime'] ?? '06:00 PM').toString(),
      portalLanguage: (raw['portalLanguage'] ?? 'English').toString(),
      slipPrintLanguage:
          (raw['slipPrintLanguage'] ?? 'Bilingual (English + Local)').toString(),
      aiCopilotEnabled: raw['aiCopilotEnabled'] != false,
      twoFactorEnabled: raw['twoFactorEnabled'] != false,
      moduleNotifications: modRows,
      printerPreset: (slip['printerPreset'] ?? '58mm').toString(),
      slipWidthMm: int.tryParse('${slip['slipWidthMm'] ?? 58}') ?? 58,
      showOuterBorder: slip['showOuterBorder'] != false,
      showCandidatePhotoSymbol: slip['showCandidatePhotoSymbol'] != false,
      showPollingTimings: slip['showPollingTimings'] != false,
      showQrBarcode: slip['showQrBarcode'] != false,
      showKaryakartaFooter: slip['showKaryakartaFooter'] != false,
      showBilingualDetails: slip['showBilingualDetails'] != false,
      slipUrl: (slip['slipUrl'] ?? 'https://indiata.in/slip').toString(),
      whatsappBusinessNumber:
          (wa['businessNumber'] ?? '+91 98220 99999').toString(),
      dailyThrottleLimit:
          int.tryParse('${wa['dailyThrottleLimit'] ?? 10000}') ?? 10000,
      autoStopOnStopReply: wa['autoStopOnStopReply'] != false,
      smsDltEntityId:
          (sms['dltEntityId'] ?? '1701168900001234').toString(),
      smsSenderId: (sms['senderId'] ?? 'INDVOT').toString(),
      smsUnicodeEnabled: sms['unicodeEnabled'] != false,
      smsDndFilterEnabled: sms['dndFilterEnabled'] != false,
      voiceCallerId: (voice['outboundCallerId'] ?? '+91 20 7117 2150').toString(),
      voiceProfile: (voice['voiceProfile'] ?? 'Marathi Female Warm').toString(),
      voiceAllowedWindow:
          (voice['allowedWindow'] ?? '09:00 AM - 08:00 PM').toString(),
      appName: (apk['applicationName'] ?? 'Kasba215 Karyakarta').toString(),
      appTheme: (apk['theme'] ?? 'Blue').toString(),
      accountType: (apk['accountType'] ?? 'SALE').toString(),
      electionProject:
          (apk['electionProject'] ?? 'Kasba Peth Assembly').toString(),
      pdfExcelImport: apk['pdfExcelImport'] != false,
      allowImage: apk['allowImage'] != false,
      lastBuildStatus:
          (payload['apkBuildStatus'] ?? apk['lastBuildStatus'] ?? 'IDLE')
              .toString(),
      lastApkDownloadUrl:
          (payload['apkDownloadUrl'] ?? apk['lastApkDownloadUrl'] ?? '')
              .toString(),
      modDashboard: core['warRoomDashboard'] != false,
      modVotersSearch: core['totalVotersSearch'] != false,
      modFieldSurvey: core['fieldSurveyEntry'] != false,
      modSlipPrint: core['voterSlipDeliveryPrint'] != false,
      modOfficeIssues: core['officeGrievanceVisitors'] != false,
      modStrictBoothEnforcement: core['strictBoothSerialEnforcement'] != false,
      modOfflineCaching: core['offlineBoothCaching'] != false,
      toolBluetoothPrinter: tools['bluetoothThermalPrinter'] != false,
      toolWhatsAppShare: tools['directWhatsAppSlipShare'] != false,
      secInstantKickout: sec['instantDeactivationKickOut'] != false,
      secMaskVoterMobiles: sec['maskVoterMobiles'] == true,
      secScreenshotBlocker: sec['screenshotBlocker'] != false,
      fieldMandatoryGps: fp['mandatoryGpsGeoTagging'] != false,
      fieldLiveMap: fp['liveFieldMapTracking'] != false,
      fieldBulkSurvey: fp['householdBulkSurveyMode'] != false,
      fieldMarkVotedSos: fp['pollingDayMarkVotedSos'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
        'configVersion': configVersion,
        'candidateNameEn': candidateNameEn,
        'candidateNameLocal': candidateNameLocal,
        'showPersonFields': showPersonFields,
        'partyNameEn': partyNameEn,
        'partyNameLocal': partyNameLocal,
        'votingSymbolEn': votingSymbolEn,
        'primaryWhatsAppPhone': primaryWhatsAppPhone,
        'supportHelplinePhone': supportHelplinePhone,
        'officialEmail': officialEmail,
        'headOfficeAddress': headOfficeAddress,
        'electionType': electionType,
        'constituencyGeography': constituencyGeography,
        'electionNameEn': electionNameEn,
        'pollingStartTime': pollingStartTime,
        'pollingEndTime': pollingEndTime,
        'portalLanguage': portalLanguage,
        'slipPrintLanguage': slipPrintLanguage,
        'aiCopilotEnabled': aiCopilotEnabled,
        'twoFactorEnabled': twoFactorEnabled,
        'moduleNotifications':
            moduleNotifications.map((r) => r.toJson()).toList(),
        'slipConfig': {
          'printerPreset': printerPreset,
          'slipWidthMm': slipWidthMm,
          'showOuterBorder': showOuterBorder,
          'showCandidatePhotoSymbol': showCandidatePhotoSymbol,
          'showPollingTimings': showPollingTimings,
          'showQrBarcode': showQrBarcode,
          'showKaryakartaFooter': showKaryakartaFooter,
          'showBilingualDetails': showBilingualDetails,
          'slipUrl': slipUrl,
        },
        'whatsappSettings': {
          'businessNumber': whatsappBusinessNumber,
          'dailyThrottleLimit': dailyThrottleLimit,
          'autoStopOnStopReply': autoStopOnStopReply,
        },
        'smsSettings': {
          'dltEntityId': smsDltEntityId,
          'senderId': smsSenderId,
          'unicodeEnabled': smsUnicodeEnabled,
          'dndFilterEnabled': smsDndFilterEnabled,
        },
        'voiceSettings': {
          'outboundCallerId': voiceCallerId,
          'voiceProfile': voiceProfile,
          'allowedWindow': voiceAllowedWindow,
        },
        'mobileApkConfig': {
          'applicationName': appName,
          'theme': appTheme,
          'accountType': accountType,
          'electionProject': electionProject,
          'pdfExcelImport': pdfExcelImport,
          'allowImage': allowImage,
          'lastBuildStatus': lastBuildStatus,
          'lastApkDownloadUrl': lastApkDownloadUrl,
        },
        'mobileCoreModules': {
          'warRoomDashboard': modDashboard,
          'totalVotersSearch': modVotersSearch,
          'fieldSurveyEntry': modFieldSurvey,
          'voterSlipDeliveryPrint': modSlipPrint,
          'officeGrievanceVisitors': modOfficeIssues,
          'strictBoothSerialEnforcement': modStrictBoothEnforcement,
          'offlineBoothCaching': modOfflineCaching,
        },
        'mobileSlipTools': {
          'bluetoothThermalPrinter': toolBluetoothPrinter,
          'directWhatsAppSlipShare': toolWhatsAppShare,
        },
        'mobileSecurityPrivacy': {
          'instantDeactivationKickOut': secInstantKickout,
          'maskVoterMobiles': secMaskVoterMobiles,
          'screenshotBlocker': secScreenshotBlocker,
        },
        'mobileFieldPolling': {
          'mandatoryGpsGeoTagging': fieldMandatoryGps,
          'liveFieldMapTracking': fieldLiveMap,
          'householdBulkSurveyMode': fieldBulkSurvey,
          'pollingDayMarkVotedSos': fieldMarkVotedSos,
        },
      };
}
