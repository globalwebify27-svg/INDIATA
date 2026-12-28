"use client";

export interface NotificationModuleRowConfig {
  key: string;
  label: string;
  description: string;
  webPortal: boolean;
  mobileWhatsApp: boolean;
}

export interface PanelPersonEntry {
  id: string;
  name: string;
  roleLabel: string;
  photoDataUrl?: string;
}

export interface VoterSlipDesignerConfig {
  printerPreset: "58mm" | "80mm" | "A6";
  slipWidthMm: number;
  slipHeightAuto: boolean;
  slipHeightMm: number;
  slipUrl: string;
  showOuterBorder: boolean;
  borderWidthPx: 0 | 1 | 2 | 3;
  borderStyle: "solid" | "dashed" | "double";
  paddingTopMm: number;
  paddingBottomMm: number;
  paddingLeftMm: number;
  paddingRightMm: number;
  showCandidatePhotoSymbol: boolean;
  showPollingTimings: boolean;
  showQrBarcode: boolean;
  showKaryakartaFooter: boolean;
  showBilingualDetails: boolean;
}

export interface PortalProfileSettings {
  // Metadata
  configVersion: number;

  // Tab 1: General & Constituency
  candidateNameEn: string;
  candidateNameLocal: string;
  showPersonFields: boolean;
  panelPersons: PanelPersonEntry[];
  partyNameEn: string;
  partyNameLocal: string;
  votingSymbolEn: string;
  votingSymbolLocal: string;
  votingSymbolImage: string;
  primaryWhatsAppPhone: string;
  isPhoneVerified: boolean;
  supportHelplinePhone: string;
  officialEmail: string;
  headOfficeAddress: string;
  facebookUrl: string;
  instagramUrl: string;

  // Election & Constituency Scope (Synced with Subscription)
  electionType: string;
  electionSubPart: string;
  constituencyGeography: string;
  electionNameEn: string;
  electionNameLocal: string;
  pollingStartTime: string;
  pollingEndTime: string;

  // Language & Account Security
  portalLanguage: "English" | "मराठी (Marathi)" | "हिन्दी (Hindi)";
  slipPrintLanguage: "Bilingual (English + Local)" | "Local Language Only" | "English Only";
  aiCopilotEnabled: boolean;
  twoFactorEnabled: boolean;

  // Tab 2: Notifications
  moduleNotifications: NotificationModuleRowConfig[];

  // Tab 3: Voter Slip & Campaigns
  slipConfig: VoterSlipDesignerConfig;
  whatsappSettings: {
    businessNumber: string;
    defaultAttachment: "IMAGE" | "PDF";
    dailyThrottleLimit: number;
    autoStopOnStopReply: boolean;
  };
  smsSettings: {
    dltEntityId: string;
    senderId: string;
    unicodeEnabled: boolean;
    dndFilterEnabled: boolean;
  };
  voiceSettings: {
    outboundCallerId: string;
    voiceProfile: string;
    allowedWindow: string;
    maxRetries: 0 | 1 | 2;
    dtmfMapping: string;
  };

  // Tab 4: Karyakarta Mobile App
  mobileApkConfig: {
    applicationName: string;
    theme: "Orange" | "Blue" | "Green" | "Saffron" | "Purple";
    accountType: "SALE" | "DEMO";
    electionProject: string;
    pdfExcelImport: boolean;
    allowImage: boolean;
    buildApkChecked: boolean;
    lastBuildStatus: "IDLE" | "READY";
    lastApkDownloadUrl: string;
    lastApkBuiltAt: string;
  };
  mobileImageAssets: {
    splashScreenUrl: string;
    appIconUrl: string;
    whatsappSplashUrl: string;
    printerSplashBwUrl: string;
  };
  mobileCoreModules: {
    warRoomDashboard: boolean;
    totalVotersSearch: boolean;
    fieldSurveyEntry: boolean;
    voterSlipDeliveryPrint: boolean;
    officeGrievanceVisitors: boolean;
    strictBoothSerialEnforcement: boolean;
    offlineBoothCaching: boolean;
    autoSyncInterval: "Real-Time" | "Every 5 Mins" | "Every 15 Mins" | "Manual Only";
  };
  mobileSlipTools: {
    bluetoothThermalPrinter: boolean;
    directWhatsAppSlipShare: boolean;
    maxReprintsPerVoter: "Unlimited" | "Max 1 Reprint" | "Max 2 Reprints";
    allowKaryakartaLanguageSwitch: boolean;
  };
  mobileSecurityPrivacy: {
    instantDeactivationKickOut: boolean;
    singlePhoneDeviceLock: boolean;
    maskVoterMobiles: boolean;
    screenshotBlocker: boolean;
    autoLogoutIdle: "12 Hours" | "24 Hours" | "Every Midnight" | "Never";
  };
  mobileFieldPolling: {
    mandatoryGpsGeoTagging: boolean;
    liveFieldMapTracking: boolean;
    householdBulkSurveyMode: boolean;
    pollingDayMarkVotedSos: boolean;
  };
}

export const INITIAL_NOTIFICATION_ROWS: NotificationModuleRowConfig[] = [
  {
    key: "voter_profile_survey",
    label: "Voter Profile & Survey Updates",
    description: "Field survey submissions & voter profile edits",
    webPortal: true,
    mobileWhatsApp: true,
  },
  {
    key: "voter_slip_delivery",
    label: "Voter Slip & WhatsApp Delivery",
    description: "Bulk slip dispatch completions & delivery failures",
    webPortal: true,
    mobileWhatsApp: true,
  },
  {
    key: "karyakarta_activity",
    label: "Karyakarta Provisioning & Activity",
    description: "Karyakarta logins, status changes & field check-ins",
    webPortal: true,
    mobileWhatsApp: false,
  },
  {
    key: "master_filters",
    label: "Master Filters & Dropdown Changes",
    description: "Updates made in Filters & Master Options",
    webPortal: true,
    mobileWhatsApp: false,
  },
  {
    key: "campaign_broadcasts",
    label: "Campaign Broadcasts (WhatsApp / SMS / AI Voice)",
    description: "Campaign start, completion & voter reply spikes",
    webPortal: true,
    mobileWhatsApp: true,
  },
  {
    key: "data_exports",
    label: "Data Exports & Report Downloads",
    description: "Every CSV/Excel/PDF/Word report download",
    webPortal: true,
    mobileWhatsApp: false,
  },
  {
    key: "live_polling",
    label: "Election-Day & Live Polling Edits",
    description: "Hourly turnout milestones & polling overrides",
    webPortal: true,
    mobileWhatsApp: true,
  },
  {
    key: "office_grievances",
    label: "Office Grievances & Visitor Logs",
    description: "New citizen complaints & overdue tickets",
    webPortal: true,
    mobileWhatsApp: true,
  },
];

export const DEFAULT_PORTAL_SETTINGS: PortalProfileSettings = {
  configVersion: 1,
  candidateNameEn: "Adv. Vikram Patil",
  candidateNameLocal: "अॅड. विक्रम पाटील",
  showPersonFields: false,
  panelPersons: [
    { id: "pp-1", name: "Sunita Deshmukh", roleLabel: "Ward Coordinator (Prabhaag 15)" },
  ],
  partyNameEn: "Rashtriya Vikas Morcha",
  partyNameLocal: "राष्ट्रीय विकास मोर्चा",
  votingSymbolEn: "Sun & Wheel",
  votingSymbolLocal: "सूर्य आणि चक्र",
  votingSymbolImage: "",
  primaryWhatsAppPhone: "+91 98220 99000",
  isPhoneVerified: true,
  supportHelplinePhone: "+91 98230 99887",
  officialEmail: "vikram.patil@indiata-election.in",
  headOfficeAddress: "Shivaji Nagar, Kasba Peth Campaign Office, Pune 411005",
  facebookUrl: "https://facebook.com/vikrampatilindiata",
  instagramUrl: "https://instagram.com/vikrampatilindiata",

  electionType: "Lok Sabha General Elections",
  electionSubPart: "Maharashtra Parliamentary",
  constituencyGeography: "34 - Pune Parliamentary Constituency",
  electionNameEn: "Lok Sabha General Elections 2024",
  electionNameLocal: "लोकसभा सार्वत्रिक निवडणूक २०२४",
  pollingStartTime: "07:00",
  pollingEndTime: "18:00",

  portalLanguage: "English",
  slipPrintLanguage: "Bilingual (English + Local)",
  aiCopilotEnabled: true,
  twoFactorEnabled: false,

  moduleNotifications: INITIAL_NOTIFICATION_ROWS,

  slipConfig: {
    printerPreset: "58mm",
    slipWidthMm: 58,
    slipHeightAuto: true,
    slipHeightMm: 115,
    slipUrl: "https://indiata.app/slip",
    showOuterBorder: true,
    borderWidthPx: 1,
    borderStyle: "dashed",
    paddingTopMm: 4,
    paddingBottomMm: 4,
    paddingLeftMm: 4,
    paddingRightMm: 4,
    showCandidatePhotoSymbol: true,
    showPollingTimings: true,
    showQrBarcode: true,
    showKaryakartaFooter: true,
    showBilingualDetails: true,
  },
  whatsappSettings: {
    businessNumber: "+91 98220 99000",
    defaultAttachment: "PDF",
    dailyThrottleLimit: 25000,
    autoStopOnStopReply: true,
  },
  smsSettings: {
    dltEntityId: "110716894021908",
    senderId: process.env.NEXT_PUBLIC_SMS_SENDER_ID || "INDATA",
    unicodeEnabled: true,
    dndFilterEnabled: true,
  },
  voiceSettings: {
    outboundCallerId: "+91 20 6789 4400",
    voiceProfile: "Candidate Cloned Marathi Voice (v2)",
    allowedWindow: "09:00 AM - 08:30 PM",
    maxRetries: 1,
    dtmfMapping: "1: Support Pledge • 2: Callback • 9: Opt-Out",
  },

  mobileApkConfig: {
    applicationName: "INDIATA Karyakarta",
    theme: "Blue",
    accountType: "SALE",
    electionProject: "Maharashtra Election",
    pdfExcelImport: true,
    allowImage: true,
    buildApkChecked: false,
    lastBuildStatus: "IDLE",
    lastApkDownloadUrl: "",
    lastApkBuiltAt: "",
  },
  mobileImageAssets: {
    splashScreenUrl: "",
    appIconUrl: "",
    whatsappSplashUrl: "",
    printerSplashBwUrl: "",
  },
  mobileCoreModules: {
    warRoomDashboard: true,
    totalVotersSearch: true,
    fieldSurveyEntry: true,
    voterSlipDeliveryPrint: true,
    officeGrievanceVisitors: true,
    strictBoothSerialEnforcement: true,
    offlineBoothCaching: true,
    autoSyncInterval: "Every 5 Mins",
  },
  mobileSlipTools: {
    bluetoothThermalPrinter: true,
    directWhatsAppSlipShare: true,
    maxReprintsPerVoter: "Max 2 Reprints",
    allowKaryakartaLanguageSwitch: true,
  },
  mobileSecurityPrivacy: {
    instantDeactivationKickOut: true,
    singlePhoneDeviceLock: true,
    maskVoterMobiles: false,
    screenshotBlocker: true,
    autoLogoutIdle: "Every Midnight",
  },
  mobileFieldPolling: {
    mandatoryGpsGeoTagging: true,
    liveFieldMapTracking: true,
    householdBulkSurveyMode: true,
    pollingDayMarkVotedSos: true,
  },
};

export const PORTAL_SETTINGS_STORAGE_KEY = "rajtantra_portal_settings_v2";
export const PORTAL_SETTINGS_EVENT = "rajtantra:portal-settings-updated";

export function loadPortalSettings(): PortalProfileSettings {
  if (typeof window === "undefined") return DEFAULT_PORTAL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(PORTAL_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_PORTAL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PortalProfileSettings>;
    return {
      ...DEFAULT_PORTAL_SETTINGS,
      ...parsed,
      slipConfig: {
        ...DEFAULT_PORTAL_SETTINGS.slipConfig,
        ...(parsed.slipConfig || {}),
      },
      whatsappSettings: {
        ...DEFAULT_PORTAL_SETTINGS.whatsappSettings,
        ...(parsed.whatsappSettings || {}),
      },
      smsSettings: {
        ...DEFAULT_PORTAL_SETTINGS.smsSettings,
        ...(parsed.smsSettings || {}),
      },
      voiceSettings: {
        ...DEFAULT_PORTAL_SETTINGS.voiceSettings,
        ...(parsed.voiceSettings || {}),
      },
      mobileApkConfig: {
        ...DEFAULT_PORTAL_SETTINGS.mobileApkConfig,
        ...(parsed.mobileApkConfig || {}),
      },
      mobileImageAssets: {
        ...DEFAULT_PORTAL_SETTINGS.mobileImageAssets,
        ...(parsed.mobileImageAssets || {}),
      },
      mobileCoreModules: {
        ...DEFAULT_PORTAL_SETTINGS.mobileCoreModules,
        ...(parsed.mobileCoreModules || {}),
      },
      mobileSlipTools: {
        ...DEFAULT_PORTAL_SETTINGS.mobileSlipTools,
        ...(parsed.mobileSlipTools || {}),
      },
      mobileSecurityPrivacy: {
        ...DEFAULT_PORTAL_SETTINGS.mobileSecurityPrivacy,
        ...(parsed.mobileSecurityPrivacy || {}),
      },
      mobileFieldPolling: {
        ...DEFAULT_PORTAL_SETTINGS.mobileFieldPolling,
        ...(parsed.mobileFieldPolling || {}),
      },
      moduleNotifications:
        Array.isArray(parsed.moduleNotifications) && parsed.moduleNotifications.length > 0
          ? parsed.moduleNotifications
          : INITIAL_NOTIFICATION_ROWS,
    };
  } catch {
    return DEFAULT_PORTAL_SETTINGS;
  }
}

export function savePortalSettings(
  next: PortalProfileSettings
): PortalProfileSettings {
  const updated: PortalProfileSettings = {
    ...next,
    configVersion: (next.configVersion || 1) + 1,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PORTAL_SETTINGS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent(PORTAL_SETTINGS_EVENT));
    } catch {
      // ignore quota limits
    }
  }
  return updated;
}
