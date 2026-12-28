enum VoterSentiment {
  strongSupporter, // STRONG_SUPPORTER (Emerald)
  leaningSupporter, // LEANING_SUPPORTER (Teal)
  neutral, // NEUTRAL (Amber)
  leaningOpposition, // LEANING_OPPOSITION (Orange)
  strongOpposition, // STRONG_OPPOSITION (Rose)
}

extension VoterSentimentX on VoterSentiment {
  String get code {
    switch (this) {
      case VoterSentiment.strongSupporter:
        return 'STRONG_SUPPORTER';
      case VoterSentiment.leaningSupporter:
        return 'LEANING_SUPPORTER';
      case VoterSentiment.neutral:
        return 'NEUTRAL';
      case VoterSentiment.leaningOpposition:
        return 'LEANING_OPPOSITION';
      case VoterSentiment.strongOpposition:
        return 'STRONG_OPPOSITION';
    }
  }

  String get label {
    switch (this) {
      case VoterSentiment.strongSupporter:
        return 'Strong Supporter';
      case VoterSentiment.leaningSupporter:
        return 'Leaning Supporter';
      case VoterSentiment.neutral:
        return 'Neutral';
      case VoterSentiment.leaningOpposition:
        return 'Leaning Opposition';
      case VoterSentiment.strongOpposition:
        return 'Strong Opposition';
    }
  }

  static VoterSentiment fromCode(String raw) {
    switch (raw.trim().toUpperCase()) {
      case 'STRONG_SUPPORTER':
      case 'SUPPORTER':
      case 'FAVORABLE':
        return VoterSentiment.strongSupporter;
      case 'LEANING_SUPPORTER':
        return VoterSentiment.leaningSupporter;
      case 'LEANING_OPPOSITION':
        return VoterSentiment.leaningOpposition;
      case 'STRONG_OPPOSITION':
      case 'OPPONENT':
      case 'OPPOSITION':
        return VoterSentiment.strongOpposition;
      case 'NEUTRAL':
      case 'DOUBTFUL':
      case 'UNDECIDED':
      case 'SWING':
      default:
        return VoterSentiment.neutral;
    }
  }
}

enum VoterGender {
  male,
  female,
  other,
}

class FamilyMember {
  final String id;
  final String name;
  final String nameMr;
  final String relation;
  final int age;
  final VoterGender gender;
  final VoterSentiment sentiment;
  final bool isHead;
  final String epic;

  const FamilyMember({
    required this.id,
    required this.name,
    required this.nameMr,
    required this.relation,
    required this.age,
    required this.gender,
    required this.sentiment,
    this.isHead = false,
    required this.epic,
  });

  FamilyMember copyWith({
    VoterSentiment? sentiment,
    bool? isHead,
  }) {
    return FamilyMember(
      id: id,
      name: name,
      nameMr: nameMr,
      relation: relation,
      age: age,
      gender: gender,
      sentiment: sentiment ?? this.sentiment,
      isHead: isHead ?? this.isHead,
      epic: epic,
    );
  }
}

class WelfareSchemeItem {
  final String schemeName;
  final String schemeNameMr;
  final String status;
  final String benefitDetails;

  const WelfareSchemeItem({
    required this.schemeName,
    required this.schemeNameMr,
    required this.status,
    required this.benefitDetails,
  });
}

class CivicGrievanceItem {
  final String ticketId;
  final String title;
  final String category;
  final String priority;
  final String status;
  final String reportedDate;

  const CivicGrievanceItem({
    required this.ticketId,
    required this.title,
    required this.category,
    required this.priority,
    required this.status,
    required this.reportedDate,
  });
}

class CampaignOutreachItem {
  final String channel; // WhatsApp, SMS, AI Voice, Doorstep
  final String title;
  final String date;
  final String status;

  const CampaignOutreachItem({
    required this.channel,
    required this.title,
    required this.date,
    required this.status,
  });
}

class VoterModel {
  // 1. Personal Identification
  final String id;
  final String epic;
  final String serialNumber;
  final int boothNumber;
  final String constituency;
  final String name;
  final String nameMr;

  // 2. Demographic Profile
  final int age;
  final VoterGender gender;
  final String dob;
  final String guardianName;
  final String guardianRelation;

  // 3. Contact Details
  final String mobile;
  final String whatsapp;
  final String alternatePhone;
  final String email;
  final bool isPhoneVerified;

  // 4. Residence & Locus
  final String houseNumber;
  final String buildingOrChawl;
  final String street;
  final String area;
  final String landmark;
  final String pincode;

  // 5. Sociological & Community
  final String communityGroup; // Maratha, Brahmin, OBC, SC, ST, Minority
  final String subCaste;
  final String primaryLanguage;

  // 6. Political Alignment & Stance
  final VoterSentiment sentiment;
  final String historicalTrend;
  final int votingLikelihoodPct;
  final bool isKeyInfluencer;

  // 7. Family Hierarchy & Kutumb Pramukh
  final String familyId;
  final bool isHeadOfFamily;
  final String kutumbPramukhSource; // AUTO | MANUAL
  final bool kutumbPramukhLocked;
  final List<FamilyMember> familyMembers;

  // 8. Doorstep Survey History
  final bool isSurveyed;
  final String? surveyDate;
  final String? surveyorKaryakarta;
  final String? surveyorContact;
  final String? surveyGpsCoordinates;
  final String? surveyorNotes;

  // 9. Government Welfare Schemes
  final List<WelfareSchemeItem> welfareSchemes;

  // 10. Civic Grievances
  final List<CivicGrievanceItem> grievances;

  // 11. Campaign Outreach Ledger
  final List<CampaignOutreachItem> outreachHistory;

  // 12. Voter Slip Status
  final bool isSlipGenerated;
  final bool isSlipDistributed;
  final String? slipDistributedAt;
  final String? slipDistributedBy;

  // 13. Candidate Private Notes & Tags
  final String strategyNotes;
  final List<String> tags;

  // 14. Polling Day Turnout & Audit Trail
  final bool hasVoted;
  final String? votedAt;
  final List<Map<String, String>> votingAuditTrail;

  // Convenience getters for profile & UI
  bool get isStarVoter => isKeyInfluencer;
  bool get isKutumbPramukh => isHeadOfFamily;
  String get address => "$houseNumber, $buildingOrChawl, $street, $area";
  String get caste => communityGroup.isNotEmpty ? communityGroup : subCaste;
  String get occupation => "Not Available";
  bool get isVoted => hasVoted;

  const VoterModel({
    required this.id,
    required this.epic,
    required this.serialNumber,
    required this.boothNumber,
    this.constituency = "215 - Kasba Peth",
    required this.name,
    required this.nameMr,
    required this.age,
    required this.gender,
    this.dob = "12/04/1978",
    required this.guardianName,
    this.guardianRelation = "Father",
    required this.mobile,
    required this.whatsapp,
    this.alternatePhone = "",
    this.email = "",
    this.isPhoneVerified = true,
    required this.houseNumber,
    required this.buildingOrChawl,
    required this.street,
    required this.area,
    required this.landmark,
    this.pincode = "411011",
    required this.communityGroup,
    required this.subCaste,
    this.primaryLanguage = "Marathi",
    required this.sentiment,
    this.historicalTrend = "Consistent Lok Sabha & Vidhan Sabha voter",
    this.votingLikelihoodPct = 95,
    this.isKeyInfluencer = false,
    required this.familyId,
    this.isHeadOfFamily = false,
    this.kutumbPramukhSource = "AUTO",
    this.kutumbPramukhLocked = false,
    this.familyMembers = const [],
    required this.isSurveyed,
    this.surveyDate,
    this.surveyorKaryakarta,
    this.surveyorContact,
    this.surveyGpsCoordinates,
    this.surveyorNotes,
    this.welfareSchemes = const [],
    this.grievances = const [],
    this.outreachHistory = const [],
    this.isSlipGenerated = true,
    this.isSlipDistributed = false,
    this.slipDistributedAt,
    this.slipDistributedBy,
    this.strategyNotes = "",
    this.tags = const [],
    this.hasVoted = false,
    this.votedAt,
    this.votingAuditTrail = const [],
  });

  VoterModel copyWith({
    String? name,
    String? nameMr,
    int? age,
    String? mobile,
    String? whatsapp,
    String? communityGroup,
    VoterSentiment? sentiment,
    bool? isHeadOfFamily,
    String? kutumbPramukhSource,
    bool? kutumbPramukhLocked,
    List<FamilyMember>? familyMembers,
    bool? isSurveyed,
    String? surveyDate,
    String? surveyorNotes,
    bool? isSlipDistributed,
    String? slipDistributedAt,
    String? strategyNotes,
    List<String>? tags,
    bool? hasVoted,
    String? votedAt,
    List<Map<String, String>>? votingAuditTrail,
  }) {
    return VoterModel(
      id: id,
      epic: epic,
      serialNumber: serialNumber,
      boothNumber: boothNumber,
      constituency: constituency,
      name: name ?? this.name,
      nameMr: nameMr ?? this.nameMr,
      age: age ?? this.age,
      gender: gender,
      dob: dob,
      guardianName: guardianName,
      guardianRelation: guardianRelation,
      mobile: mobile ?? this.mobile,
      whatsapp: whatsapp ?? this.whatsapp,
      alternatePhone: alternatePhone,
      email: email,
      isPhoneVerified: isPhoneVerified,
      houseNumber: houseNumber,
      buildingOrChawl: buildingOrChawl,
      street: street,
      area: area,
      landmark: landmark,
      pincode: pincode,
      communityGroup: communityGroup ?? this.communityGroup,
      subCaste: subCaste,
      primaryLanguage: primaryLanguage,
      sentiment: sentiment ?? this.sentiment,
      historicalTrend: historicalTrend,
      votingLikelihoodPct: votingLikelihoodPct,
      isKeyInfluencer: isKeyInfluencer,
      familyId: familyId,
      isHeadOfFamily: isHeadOfFamily ?? this.isHeadOfFamily,
      kutumbPramukhSource: kutumbPramukhSource ?? this.kutumbPramukhSource,
      kutumbPramukhLocked: kutumbPramukhLocked ?? this.kutumbPramukhLocked,
      familyMembers: familyMembers ?? this.familyMembers,
      isSurveyed: isSurveyed ?? this.isSurveyed,
      surveyDate: surveyDate ?? this.surveyDate,
      surveyorKaryakarta: surveyorKaryakarta,
      surveyorContact: surveyorContact,
      surveyGpsCoordinates: surveyGpsCoordinates,
      surveyorNotes: surveyorNotes ?? this.surveyorNotes,
      welfareSchemes: welfareSchemes,
      grievances: grievances,
      outreachHistory: outreachHistory,
      isSlipGenerated: isSlipGenerated,
      isSlipDistributed: isSlipDistributed ?? this.isSlipDistributed,
      slipDistributedAt: slipDistributedAt ?? this.slipDistributedAt,
      slipDistributedBy: slipDistributedBy,
      strategyNotes: strategyNotes ?? this.strategyNotes,
      tags: tags ?? this.tags,
      hasVoted: hasVoted ?? this.hasVoted,
      votedAt: hasVoted == false ? null : votedAt ?? this.votedAt,
      votingAuditTrail: votingAuditTrail ?? this.votingAuditTrail,
    );
  }
}
