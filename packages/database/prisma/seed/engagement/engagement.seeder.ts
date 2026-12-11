import {
  PrismaClient,
  TurnoutStatus,
  SlipChannel,
  SlipStatus,
  TicketPriority,
  TicketStatus,
  CorrectionStatus,
  BroadcastScope,
  InfluencerCategory,
  OutreachChannel,
  OutreachSentiment,
  VoterClassification,
  HarkatObjectionType,
  EciFormType,
  HarkatObjectionStatus,
  KnowledgeCategory,
  KnowledgeElectionTier,
  BoothQueueLevel,
  QueueAlertChannel,
  TurnoutAlertStatus,
  ExpenseCategory,
  ExpensePaymentMode,
  ExpenseApprovalStatus,
  DpdpRequestType,
  DpdpRequestStatus,
  SchemeEligibilityStatus,
  GrievanceStatus,
  GrievanceNotifyChannel,
} from "@prisma/client";
import { SeedLogger } from "../shared/logger";
import { SeedOptions, SeedResult } from "../shared/types";
import { SYSTEM_USER_IDS } from "../shared/constants";

export async function seedEngagement(
  prisma: PrismaClient,
  options?: SeedOptions
): Promise<SeedResult> {
  const logger = new SeedLogger("engagement", options?.verbose ?? false);
  logger.info("Seeding Engagement Domain (Surveys, Turnout Audits, Hourly Logs, Slips, Tickets, Broadcasts)...");

  try {
    const org = await prisma.organization.findUnique({
      where: { slug: "kasba-peth-2026" },
    });

    if (!org) {
      logger.error("Organization 'kasba-peth-2026' not found. Cannot seed engagement.");
      return logger.toResult(false, "Organization missing");
    }

    // Retrieve references
    const booth101 = await prisma.pollingBooth.findUnique({
      where: { organizationId_boothNumber: { organizationId: org.id, boothNumber: "101" } },
    });
    const booth102 = await prisma.pollingBooth.findUnique({
      where: { organizationId_boothNumber: { organizationId: org.id, boothNumber: "102" } },
    });

    const karyakarta1 = await prisma.user.findUnique({
      where: { id: SYSTEM_USER_IDS.KARYAKARTA_1 },
    });
    const candidateAdmin = await prisma.user.findUnique({
      where: { id: SYSTEM_USER_IDS.CANDIDATE_ADMIN_KASBA },
    });

    const voterPatil = await prisma.voter.findUnique({ where: { id: "voter-kasba-001" } });
    const voterVerma = await prisma.voter.findUnique({ where: { id: "voter-kasba-004" } });
    const voterDeshmukh = await prisma.voter.findUnique({ where: { id: "voter-kasba-006" } });

    // -------------------------------------------------------------
    // 1. Voter Doorstep Survey Records (With GPS Geo-tagging)
    // -------------------------------------------------------------
    const surveys = [
      {
        id: "survey-kasba-001",
        voterId: voterPatil ? voterPatil.id : "voter-kasba-001",
        karyakartaId: karyakarta1?.id,
        welfareScheme: "PM Awas Yojana & Ladki Bahin Yojana",
        feedbackNotes: "Warm reception. Strongly committed to candidate following infrastructure development in Shaniwar Peth.",
        citizenDemands: "Pipeline pressure issues during early morning hours.",
        gpsLat: 18.52043,
        gpsLng: 73.85674,
        isGeotagged: true,
        organizationId: org.id,
      },
      {
        id: "survey-kasba-002",
        voterId: voterVerma ? voterVerma.id : "voter-kasba-004",
        karyakartaId: karyakarta1?.id,
        welfareScheme: "PM Mudra Scheme / Vyapari Vikas Yojana",
        feedbackNotes: "Traders association seeking easing of parking restrictions in Mandai zone.",
        citizenDemands: "Designated commercial loading/unloading bays on Main Mandai Road.",
        gpsLat: 18.5218,
        gpsLng: 73.8552,
        isGeotagged: true,
        organizationId: org.id,
      },
    ];

    for (const s of surveys) {
      const existing = await prisma.voterSurveyRecord.findUnique({
        where: { id: s.id },
      });
      if (!existing) {
        await prisma.voterSurveyRecord.create({ data: s });
        logger.recordInserted("VoterSurveyRecord", s.id);
      } else {
        logger.recordSkipped("VoterSurveyRecord", s.id, "Survey exists");
      }
    }

    // -------------------------------------------------------------
    // 2. Live Polling Turnout Audits (LPIANE)
    // -------------------------------------------------------------
    const turnoutAudits = [
      {
        id: "turnout-kasba-001",
        voterId: voterPatil ? voterPatil.id : "voter-kasba-001",
        boothNumber: "101",
        status: TurnoutStatus.VOTED,
        actingUserId: karyakarta1?.id,
        actingUserName: karyakarta1 ? karyakarta1.name : "Karyakarta Suresh Patil",
        timestamp: "Today, 08:45 AM",
        reason: "Polling Booth ECI Slip Verification",
        organizationId: org.id,
      },
      {
        id: "turnout-kasba-002",
        voterId: "voter-kasba-002",
        boothNumber: "101",
        status: TurnoutStatus.VOTED,
        actingUserId: karyakarta1?.id,
        actingUserName: karyakarta1 ? karyakarta1.name : "Karyakarta Suresh Patil",
        timestamp: "Today, 08:46 AM",
        reason: "Family Turnout Verification",
        organizationId: org.id,
      },
      {
        id: "turnout-kasba-003",
        voterId: "voter-kasba-008",
        boothNumber: "106",
        status: TurnoutStatus.VOTED,
        actingUserId: karyakarta1?.id,
        actingUserName: "Self / Field Cadre",
        timestamp: "Today, 09:30 AM",
        reason: "Morning Cadre Turnout",
        organizationId: org.id,
      },
    ];

    for (const ta of turnoutAudits) {
      const existing = await prisma.voterTurnoutAudit.findUnique({
        where: { id: ta.id },
      });
      if (!existing) {
        await prisma.voterTurnoutAudit.create({ data: ta });
        logger.recordInserted("VoterTurnoutAudit", ta.id);
      } else {
        logger.recordSkipped("VoterTurnoutAudit", ta.id, "Turnout audit exists");
      }
    }

    // -------------------------------------------------------------
    // 3. Polling Booth Hourly Turnout Logs
    // -------------------------------------------------------------
    if (booth101) {
      const hourlyLogs = [
        {
          id: "hourly-101-01",
          boothId: booth101.id,
          boothNumber: "101",
          timeSlot: "07:00 - 09:00",
          maleVoted: 110,
          femaleVoted: 85,
          totalVoted: 195,
          cumulativePct: 17.1,
          organizationId: org.id,
        },
        {
          id: "hourly-101-02",
          boothId: booth101.id,
          boothNumber: "101",
          timeSlot: "09:00 - 11:00",
          maleVoted: 180,
          femaleVoted: 145,
          totalVoted: 325,
          cumulativePct: 45.5,
          organizationId: org.id,
        },
        {
          id: "hourly-101-03",
          boothId: booth101.id,
          boothNumber: "101",
          timeSlot: "11:00 - 01:00",
          maleVoted: 120,
          femaleVoted: 105,
          totalVoted: 225,
          cumulativePct: 65.2,
          organizationId: org.id,
        },
      ];

      for (const hl of hourlyLogs) {
        const existing = await prisma.boothHourlyTurnoutLog.findUnique({
          where: { id: hl.id },
        });
        if (!existing) {
          await prisma.boothHourlyTurnoutLog.create({ data: hl });
          logger.recordInserted("BoothHourlyTurnoutLog", `${hl.boothNumber} [${hl.timeSlot}]`);
        } else {
          logger.recordSkipped("BoothHourlyTurnoutLog", `${hl.boothNumber} [${hl.timeSlot}]`, "Log exists");
        }
      }
    }

    // -------------------------------------------------------------
    // 4. ECI Voter Slip Dispatches
    // -------------------------------------------------------------
    const slips = [
      {
        id: "slip-kasba-001",
        voterId: voterPatil ? voterPatil.id : "voter-kasba-001",
        channel: SlipChannel.WHATSAPP_DIGITAL,
        status: SlipStatus.DELIVERED,
        dispatchedById: karyakarta1?.id,
        organizationId: org.id,
      },
      {
        id: "slip-kasba-002",
        voterId: voterVerma ? voterVerma.id : "voter-kasba-004",
        channel: SlipChannel.PHYSICAL_DELIVERY,
        status: SlipStatus.PRINTED,
        dispatchedById: karyakarta1?.id,
        organizationId: org.id,
      },
      {
        id: "slip-kasba-003",
        voterId: voterDeshmukh ? voterDeshmukh.id : "voter-kasba-006",
        channel: SlipChannel.THERMAL_58MM,
        status: SlipStatus.GENERATED,
        dispatchedById: karyakarta1?.id,
        organizationId: org.id,
      },
    ];

    for (const sl of slips) {
      const existing = await prisma.voterSlipDispatch.findUnique({
        where: { id: sl.id },
      });
      if (!existing) {
        await prisma.voterSlipDispatch.create({ data: sl });
        logger.recordInserted("VoterSlipDispatch", sl.id);
      } else {
        logger.recordSkipped("VoterSlipDispatch", sl.id, "Slip exists");
      }
    }

    // -------------------------------------------------------------
    // 5. Civic Grievance Tickets
    // -------------------------------------------------------------
    const tickets = [
      {
        ticketNumber: "TCK-2026-001",
        voterId: voterPatil ? voterPatil.id : "voter-kasba-001",
        voterName: voterPatil ? voterPatil.name : "Suresh R. Patil",
        voterPhone: voterPatil ? voterPatil.phone : "+91 98220 11223",
        voterBooth: "101",
        category: "Municipal / Water Supply",
        title: "Low Water Pressure in Lane 4",
        description: "Drinking water pipeline pressure drops significantly between 7 AM and 9 AM.",
        priority: TicketPriority.HIGH,
        status: TicketStatus.IN_PROGRESS,
        location: "Near Wada Gate, Shaniwar Peth",
        assignedTo: "Karyakarta Suresh Patil",
        karyakartaId: karyakarta1?.id,
        karyakartaName: karyakarta1 ? karyakarta1.name : "Suresh Patil",
        organizationId: org.id,
      },
      {
        ticketNumber: "TCK-2026-002",
        voterId: voterVerma ? voterVerma.id : "voter-kasba-004",
        voterName: "Rajesh Kumar Verma",
        voterPhone: "+91 98220 33001",
        voterBooth: "101",
        category: "Infrastructure / Roads",
        title: "Pothole repair required near Mandai Chowk",
        description: "Deep potholes causing severe traffic congestion during evening market hours.",
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.RESOLVED,
        location: "Main Mandai Road, Kasba Peth",
        assignedTo: "Karyakarta Suresh Patil",
        resolutionNotes: "PMC road contractor patched the trench yesterday. Verified with complainant.",
        karyakartaId: karyakarta1?.id,
        karyakartaName: karyakarta1 ? karyakarta1.name : "Suresh Patil",
        organizationId: org.id,
      },
    ];

    for (const t of tickets) {
      const existing = await prisma.issueTicket.findUnique({
        where: { ticketNumber: t.ticketNumber },
      });
      if (!existing) {
        await prisma.issueTicket.create({ data: t });
        logger.recordInserted("IssueTicket", t.ticketNumber);
      } else {
        logger.recordSkipped("IssueTicket", t.ticketNumber, "Ticket exists");
      }
    }

    // -------------------------------------------------------------
    // 6. Voter Quarantine / Correction Requests
    // -------------------------------------------------------------
    const correctionRequests = [
      {
        id: "corr-kasba-001",
        voterId: "voter-kasba-003",
        karyakartaId: karyakarta1?.id,
        proposedDataJson: JSON.stringify({
          phone: "+91 98220 11999",
          qualification: "B.Tech Graduate",
          isPhoneVerified: true,
        }),
        reason: "Voter updated mobile number during doorstep verification visit.",
        status: CorrectionStatus.PENDING_WAR_ROOM,
        organizationId: org.id,
      },
    ];

    for (const cr of correctionRequests) {
      const existing = await prisma.voterCorrectionRequest.findUnique({
        where: { id: cr.id },
      });
      if (!existing) {
        await prisma.voterCorrectionRequest.create({ data: cr });
        logger.recordInserted("VoterCorrectionRequest", cr.id);
      } else {
        logger.recordSkipped("VoterCorrectionRequest", cr.id, "Correction request exists");
      }
    }

    // -------------------------------------------------------------
    // 7. War Room Broadcast Notifications
    // -------------------------------------------------------------
    const broadcasts = [
      {
        id: "bcast-kasba-001",
        organizationId: org.id,
        senderId: candidateAdmin?.id,
        title: "Morning Cadre Turnout Target: 50% by 12:00 PM",
        message: "All booth in-charges are requested to accelerate senior citizen and homemaker mobilization before noon.",
        scope: BroadcastScope.ALL_CADRE,
        priority: "HIGH",
        sentAt: new Date("2026-11-20T08:00:00Z"),
      },
      {
        id: "bcast-kasba-002",
        organizationId: org.id,
        senderId: candidateAdmin?.id,
        title: "Booth #101 Thermal Slip Printer Paper Rolls Available",
        message: "Additional 58mm thermal rolls have been delivered to Navbharat High School coordination counter.",
        scope: BroadcastScope.BOOTH_SPECIFIC,
        targetBoothNumber: "101",
        priority: "NORMAL",
        sentAt: new Date("2026-11-20T09:15:00Z"),
      },
    ];

    for (const bc of broadcasts) {
      const existing = await prisma.broadcastNotification.findUnique({
        where: { id: bc.id },
      });
      if (!existing) {
        await prisma.broadcastNotification.create({ data: bc });
        logger.recordInserted("BroadcastNotification", bc.title);
      } else {
        logger.recordSkipped("BroadcastNotification", bc.title, "Broadcast exists");
      }
    }

    // -------------------------------------------------------------
    // 8. Phase 1: Local Influencers, Outreach Logs & Harkat Objections
    // -------------------------------------------------------------
    const influencers = [
      {
        id: "inf-kasba-001",
        organizationId: org.id,
        voterId: voterPatil?.id ?? null,
        createdById: candidateAdmin?.id ?? null,
        name: "Sunita Kale",
        marathiName: "सुनीता काळे",
        phone: "+91 98220 44110",
        category: InfluencerCategory.SHG_HEAD,
        organizationName: "Savitribai Mahila Bachat Gat (Shaniwar Peth)",
        ward: "Ward 18",
        boothNumber: "101",
        estimatedReach: 180,
        supportLeaning: VoterClassification.STRONG_SUPPORTER,
        outreachCount: 1,
        lastContactedAt: new Date("2026-11-12T10:30:00Z"),
        notes: "Coordinates 12 women self-help groups in Booth 101.",
      },
      {
        id: "inf-kasba-002",
        organizationId: org.id,
        voterId: null,
        createdById: candidateAdmin?.id ?? null,
        name: "Dr. Milind Joshi",
        marathiName: "डॉ. मिलिंद जोशी",
        phone: "+91 98220 55221",
        category: InfluencerCategory.SOCIETY_SECRETARY,
        organizationName: "Lokmanya Co-op Housing Society Federation",
        ward: "Ward 18",
        boothNumber: "102",
        estimatedReach: 240,
        supportLeaning: VoterClassification.NEUTRAL,
        outreachCount: 0,
        lastContactedAt: null,
        notes: "High priority society federation secretary — pending candidate visit.",
      },
    ];

    for (const inf of influencers) {
      const existing = await prisma.localInfluencer.findUnique({ where: { id: inf.id } });
      if (!existing) {
        await prisma.localInfluencer.create({ data: inf });
        logger.recordInserted("LocalInfluencer", inf.name);
      } else {
        logger.recordSkipped("LocalInfluencer", inf.name, "Influencer exists");
      }
    }

    const existingOutreach = await prisma.influencerOutreachLog.findUnique({
      where: { id: "outreach-kasba-001" },
    });
    if (!existingOutreach) {
      await prisma.influencerOutreachLog.create({
        data: {
          id: "outreach-kasba-001",
          organizationId: org.id,
          influencerId: "inf-kasba-001",
          contactedById: candidateAdmin?.id ?? null,
          contactedByName: candidateAdmin?.name || "Candidate Admin",
          channel: OutreachChannel.IN_PERSON_VISIT,
          sentiment: OutreachSentiment.POSITIVE,
          summary: "Discussed Mahila Bachat Gat micro-credit camp & voter outreach.",
          contactedAt: new Date("2026-11-12T10:30:00Z"),
        },
      });
      logger.recordInserted("InfluencerOutreachLog", "outreach-kasba-001");
    }

    const objections = [
      {
        id: "hrk-kasba-001",
        objectionNumber: "HRK-2026-100001",
        organizationId: org.id,
        voterId: voterDeshmukh?.id ?? null,
        flaggedById: karyakarta1?.id ?? null,
        flaggedByName: karyakarta1?.name || "Booth Karyakarta 101",
        voterName: "Ramesh V. Deshmukh (Duplicate Entry)",
        epicId: "MH/12/215/009911",
        boothNumber: "101",
        partNo: 101,
        slnoInPart: 88,
        objectionType: HarkatObjectionType.DUPLICATE_DUBAR,
        eciFormType: EciFormType.FORM_7,
        status: HarkatObjectionStatus.SUBMITTED_BY_BLA,
        reason: "Voter appears in Booth 101 Sl #88 and Booth 104 Sl #212 with same EPIC.",
        proofUrlsJson: JSON.stringify(["https://example.com/proofs/dubar-101-104.jpg"]),
      },
      {
        id: "hrk-kasba-002",
        objectionNumber: "HRK-2026-100002",
        organizationId: org.id,
        voterId: voterVerma?.id ?? null,
        flaggedById: karyakarta1?.id ?? null,
        flaggedByName: karyakarta1?.name || "Booth Karyakarta 101",
        voterName: "Prakash S. Verma",
        epicId: "MH/12/215/004412",
        boothNumber: "102",
        partNo: 102,
        slnoInPart: 31,
        objectionType: HarkatObjectionType.WRONG_BOOTH,
        eciFormType: EciFormType.FORM_8,
        status: HarkatObjectionStatus.VERIFIED_BY_LEGAL,
        reason: "Resides in Lane 2 (Booth 101) but wrongly allotted to Booth 102.",
        proofUrlsJson: JSON.stringify([]),
      },
    ];

    for (const obj of objections) {
      const existing = await prisma.voterObjection.findUnique({ where: { id: obj.id } });
      if (!existing) {
        await prisma.voterObjection.create({ data: obj });
        logger.recordInserted("VoterObjection", obj.objectionNumber);
      } else {
        logger.recordSkipped("VoterObjection", obj.objectionNumber, "Objection exists");
      }
    }

    // -------------------------------------------------------------
    // 9. Phase 2: Candidate Knowledge Center & Official Forms Hub
    // -------------------------------------------------------------
    const knowledgeItems = [
      {
        id: "kr-global-form2b",
        organizationId: null,
        title: "Form 2B — Vidhan Sabha Nomination Paper & Checklist",
        titleLocal: "नमुना २ब — विधानसभा निवडणूक नामनिर्देशन पत्र",
        category: KnowledgeCategory.ECI_FORM,
        electionTier: KnowledgeElectionTier.ASSEMBLY,
        formCode: "FORM-2B",
        summary: "Official nomination paper format and proposer rules for State Assembly elections.",
        contentMarkdown:
          "1. Recognized Party Candidate: Requires 1 proposer from the constituency.\n2. Independent / Unrecognized Party: Requires 10 proposers registered in the constituency roll.\n3. Attach certified electoral roll extract if contesting from another AC.\n4. Deposit: Rs. 10,000 (Rs. 5,000 for SC/ST) via Treasury Challan or cash receipt before RO.\n5. Submit Form A & Form B (for party symbol) before 3:00 PM on last date of filing.",
        fileUrl: "https://eci.gov.in",
        isOfficialForm: true,
        sortOrder: 10,
      },
      {
        id: "kr-global-form2a",
        organizationId: null,
        title: "Form 2A — Lok Sabha Parliamentary Nomination Guide",
        titleLocal: "नमुना २अ — लोकसभा नामनिर्देशन मार्गदर्शक",
        category: KnowledgeCategory.NOMINATION_GUIDE,
        electionTier: KnowledgeElectionTier.LOK_SABHA,
        formCode: "FORM-2A",
        summary: "Parliamentary constituency nomination procedure, security deposit (Rs. 25,000), and proposer rules.",
        contentMarkdown:
          "1. Security Deposit: Rs. 25,000 (Rs. 12,500 for SC/ST).\n2. Maximum 4 sets of nomination papers can be filed.\n3. Separate Bank Account must be opened at least 1 day before nomination filing for all election expenses.",
        fileUrl: "https://eci.gov.in",
        isOfficialForm: true,
        sortOrder: 20,
      },
      {
        id: "kr-global-form26",
        organizationId: null,
        title: "Form 26 — Candidate Criminal, Asset & Liability Affidavit",
        titleLocal: "नमुना २६ — उमेदवार प्रतिज्ञापत्र तपासणी यादी",
        category: KnowledgeCategory.AFFIDAVIT_CHECKLIST,
        electionTier: KnowledgeElectionTier.ALL,
        formCode: "FORM-26",
        summary: "Mandatory notarized affidavit rules — leaving any column blank risks rejection.",
        contentMarkdown:
          "1. Never leave any field blank — write 'NIL' or 'Not Applicable'.\n2. Declare PAN, last 5 years ITR, movable/immovable assets for self, spouse & dependents.\n3. Pending criminal cases must be published in newspapers/TV 3 times as per ECI timeline.\n4. Verify Notary / First-Class Magistrate stamp on every page.",
        fileUrl: "https://eci.gov.in",
        isOfficialForm: true,
        sortOrder: 30,
      },
      {
        id: "kr-global-form678",
        organizationId: null,
        title: "ECI Forms 6, 7 & 8 — Roll Addition, Deletion (Harkat) & Correction",
        titleLocal: "नमुना ६, ७ व ८ — मतदार यादी दुरुस्ती व हरकत अर्ज",
        category: KnowledgeCategory.ECI_FORM,
        electionTier: KnowledgeElectionTier.ALL,
        formCode: "FORM-6/7/8",
        summary: "Quick reference for adding new voters (Form 6), objecting to duplicate/dead entries (Form 7), and shifting/corrections (Form 8).",
        contentMarkdown:
          "• Form 6: New voter registration (Age 18+).\n• Form 7: Objection / deletion of Duplicate (Dubar), Shifted, or Deceased voters.\n• Form 8: Correction of EPIC details, address change, or booth transfer.\nTip: Export compiled dossiers directly from the Claims & Objections (Harkat) module.",
        fileUrl: "https://voters.eci.gov.in",
        isOfficialForm: true,
        sortOrder: 40,
      },
      {
        id: "kr-global-form10",
        organizationId: null,
        title: "Form 10 & Form 18 — Polling & Counting Agent Appointment Letters",
        titleLocal: "नमुना १० व १८ — मतदान व मतमोजणी प्रतिनिधी नेमणूक पत्र",
        category: KnowledgeCategory.ECI_FORM,
        electionTier: KnowledgeElectionTier.ALL,
        formCode: "FORM-10/18",
        summary: "Appoint authorized Booth-Level Polling Agents (1 + 2 relief) and Counting Table Agents.",
        contentMarkdown:
          "1. Polling Agent (Form 10) must be a registered voter in that booth or neighboring booth with valid EPIC.\n2. Agent should reach polling station at least 60 minutes before polling for Mock Poll.\n3. Counting Agent (Form 18) photos & list must be submitted to Returning Officer 3 days before counting.",
        fileUrl: "https://eci.gov.in",
        isOfficialForm: true,
        sortOrder: 50,
      },
      {
        id: "kr-global-vehicle-perm",
        organizationId: null,
        title: "Vehicle, Loudspeaker & Rally Permission (Suvidha Format)",
        titleLocal: "वाहन, ध्वनीक्षेपक व प्रचार सभा परवानगी नमुना",
        category: KnowledgeCategory.PERMISSION_FORMAT,
        electionTier: KnowledgeElectionTier.MUNICIPAL_CORP,
        formCode: "SUVIDHA-PERM",
        summary: "Single-window checklist for campaign vehicle passes, loudspeaker timings (6 AM–10 PM), and ward rallies.",
        contentMarkdown:
          "1. Apply at least 48 hours prior via Suvidha / Ward RO Desk.\n2. Attach Vehicle RC, Insurance, Driver License, and Fire NOC (for pandals).\n3. Loudspeaker permitted only between 6:00 AM and 10:00 PM.\n4. Log all approved vehicle & rally expenses in the ECI Expense Ledger.",
        fileUrl: "https://suvidha.eci.gov.in",
        isOfficialForm: false,
        sortOrder: 60,
      },
      {
        id: "kr-global-mcc",
        organizationId: null,
        title: "Model Code of Conduct (MCC) — Campaign Dos & Don'ts",
        titleLocal: "आदर्श आचारसंहिता (MCC) — काय करावे व काय टाळावे",
        category: KnowledgeCategory.MCC_RULE,
        electionTier: KnowledgeElectionTier.ALL,
        formCode: "MCC-GUIDE",
        summary: "Essential compliance playbook to avoid MCC notices during campaigning and silence period.",
        contentMarkdown:
          "DOs:\n• Print publisher/printer name and quantity on all pamphlets & posters (Sec 127A).\n• Obtain prior media certification (MCMC) for TV/radio/social-media paid ads.\nDON'Ts:\n• No campaigning inside religious places or using government machinery.\n• Complete halt of public meetings & bulk SMS/voice campaigns 48 hours before poll close (Silence Period).",
        fileUrl: null,
        isOfficialForm: false,
        sortOrder: 70,
      },
      {
        id: "kr-global-zp-guide",
        organizationId: null,
        title: "Zilla Parishad & Panchayat Samiti Nomination & Counting Rules",
        titleLocal: "जिल्हा परिषद व पंचायत समिती निवडणूक नियम मार्गदर्शिका",
        category: KnowledgeCategory.COUNTING_RULE,
        electionTier: KnowledgeElectionTier.ZILLA_PARISHAD,
        formCode: "SEC-ZP-RULES",
        summary: "State Election Commission rules for Zilla Parishad wards, caste validity certificate norms & counting.",
        contentMarkdown:
          "1. For reserved seats, attach Caste Certificate and Caste Validity Certificate (or receipt as permitted by SEC).\n2. Two-child norm declaration & property tax/house tax No-Dues certificate from Gram Panchayat.\n3. Verify Form 17C (Account of Votes Recorded) at every booth before signing off on EVM seal.",
        fileUrl: null,
        isOfficialForm: false,
        sortOrder: 80,
      },
    ];

    for (const kr of knowledgeItems) {
      const existing = await prisma.knowledgeResource.findUnique({ where: { id: kr.id } });
      if (!existing) {
        await prisma.knowledgeResource.create({ data: kr });
        logger.recordInserted("KnowledgeResource", kr.title);
      } else {
        logger.recordSkipped("KnowledgeResource", kr.title, "Resource exists");
      }
    }

    // -------------------------------------------------------------
    // 10. Phase 3: Live Queue Alerts & Micro-Issue Briefings
    // -------------------------------------------------------------
    if (booth101 && booth102) {
      const queueLogs = [
        {
          id: "qlog-kasba-101-low",
          organizationId: org.id,
          boothId: booth101.id,
          boothNumber: booth101.boothNumber,
          queueLevel: BoothQueueLevel.LOW,
          estimatedWaitMins: 5,
          crowdNotes: "Morning rush cleared; zero line near Gate A for senior citizens.",
          reportedById: karyakarta1?.id ?? null,
          reportedByName: karyakarta1?.name ?? "Ramesh Kulkarni",
          autoAlertTriggered: true,
          notifiedSupportersCount: 4,
        },
        {
          id: "qlog-kasba-102-heavy",
          organizationId: org.id,
          boothId: booth102.id,
          boothNumber: booth102.boothNumber,
          queueLevel: BoothQueueLevel.HEAVY,
          estimatedWaitMins: 35,
          crowdNotes: "Queue backed up outside Nutan Marathi Vidyalaya; shade & water needed.",
          reportedById: karyakarta1?.id ?? null,
          reportedByName: karyakarta1?.name ?? "Ramesh Kulkarni",
          autoAlertTriggered: false,
          notifiedSupportersCount: 0,
        },
      ];

      for (const ql of queueLogs) {
        const existing = await prisma.boothQueueStatusLog.findUnique({ where: { id: ql.id } });
        if (!existing) {
          await prisma.boothQueueStatusLog.create({ data: ql });
          logger.recordInserted("BoothQueueStatusLog", `Booth #${ql.boothNumber} (${ql.queueLevel})`);
        } else {
          logger.recordSkipped("BoothQueueStatusLog", `Booth #${ql.boothNumber}`, "Log exists");
        }
      }

      const supporterAlertId = "sqa-kasba-101-01";
      const existingSqa = await prisma.supporterQueueAlert.findUnique({ where: { id: supporterAlertId } });
      if (!existingSqa) {
        await prisma.supporterQueueAlert.create({
          data: {
            id: supporterAlertId,
            organizationId: org.id,
            queueLogId: "qlog-kasba-101-low",
            boothNumber: booth101.boothNumber,
            channel: QueueAlertChannel.WHATSAPP,
            targetSegment: "UNVOTED_SENIORS_AND_WORKING",
            recipientCount: 4,
            messageText:
              "नमस्कार! बूथ क्र. 101 वर सध्या गर्दी खूप कमी आहे (अंदाजे 5 मिनिटे प्रतीक्षा). कृपया त्वरित मतदान करून लोकशाही बळकट करा!",
            sampleRecipientsJson: JSON.stringify([
              { id: voterPatil?.id ?? "voter-kasba-001", name: voterPatil?.fullName ?? "Suresh Patil", age: 62 },
              { id: voterVerma?.id ?? "voter-kasba-004", name: voterVerma?.fullName ?? "Rajesh Verma", age: 42 },
            ]),
          },
        });
        logger.recordInserted("SupporterQueueAlert", "Booth #101 Low-Queue Alert");
      } else {
        logger.recordSkipped("SupporterQueueAlert", "Booth #101 Low-Queue Alert", "Alert exists");
      }

      const turnoutAlertId = "twa-kasba-102-11am";
      const existingTwa = await prisma.turnoutWarRoomAlert.findUnique({ where: { id: turnoutAlertId } });
      if (!existingTwa) {
        await prisma.turnoutWarRoomAlert.create({
          data: {
            id: turnoutAlertId,
            organizationId: org.id,
            boothNumber: booth102.boothNumber,
            boothName: booth102.boothName,
            checkpointLabel: "11:00 AM",
            actualTurnoutPct: 24.5,
            expectedTurnoutPct: 45.0,
            gapPct: 20.5,
            status: TurnoutAlertStatus.OPEN,
            vehiclesDispatched: 1,
            actionNotes: "1 e-rickshaw dispatched for senior voters along Kumthekar Road.",
          },
        });
        logger.recordInserted("TurnoutWarRoomAlert", "Booth #102 Lag Alert");
      } else {
        logger.recordSkipped("TurnoutWarRoomAlert", "Booth #102 Lag Alert", "Turnout alert exists");
      }
    }

    const briefings = [
      {
        id: "brief-kasba-ward12",
        organizationId: org.id,
        wardCode: "Ward 12",
        areaName: "Ward 12 • Kasba Peth North (Ganesh Mandir Belt)",
        latitude: 18.5196,
        longitude: 73.8553,
        radiusMeters: 500,
        totalVoters: 1420,
        householdsCount: 410,
        firstTimeYouthCount: 185,
        seniorCitizensCount: 230,
        topIssueCategory: "WATER_SUPPLY",
        topIssueSharePct: 58.0,
        issueBreakdownJson: JSON.stringify([
          { category: "WATER_SUPPLY", count: 14, sharePct: 58 },
          { category: "SANITATION", count: 6, sharePct: 25 },
          { category: "PARKING", count: 4, sharePct: 17 },
        ]),
        briefingSummary:
          "Approaching Ward 12 (Kasba Peth North): 1,420 voters (410 households), 185 youth & 230 seniors. 58% of recorded issues cite morning low-pressure water supply near Tambat Ali.",
      },
      {
        id: "brief-kasba-ward18",
        organizationId: org.id,
        wardCode: "Ward 18",
        areaName: "Ward 18 • Shaniwar Peth & Narayan Peth",
        latitude: 18.5162,
        longitude: 73.8498,
        radiusMeters: 500,
        totalVoters: 1680,
        householdsCount: 495,
        firstTimeYouthCount: 260,
        seniorCitizensCount: 310,
        topIssueCategory: "ROADS_AND_TRAFFIC",
        topIssueSharePct: 46.0,
        issueBreakdownJson: JSON.stringify([
          { category: "ROADS_AND_TRAFFIC", count: 11, sharePct: 46 },
          { category: "REDEVELOPMENT_NOC", count: 8, sharePct: 33 },
          { category: "STREETLIGHTS", count: 5, sharePct: 21 },
        ]),
        briefingSummary:
          "Approaching Ward 18 (Shaniwar Peth): 1,680 voters (495 households), 260 first-time/youth voters & 310 seniors. Focus on narrow lane traffic congestion & old wada redevelopment NOC delays.",
      },
    ];

    for (const card of briefings) {
      const existing = await prisma.candidateBriefingCard.findUnique({ where: { id: card.id } });
      if (!existing) {
        await prisma.candidateBriefingCard.create({ data: card });
        logger.recordInserted("CandidateBriefingCard", card.wardCode);
      } else {
        logger.recordSkipped("CandidateBriefingCard", card.wardCode, "Briefing exists");
      }
    }

    const notifLogId = "bnl-kasba-ward12-01";
    const existingBnl = await prisma.briefingNotificationLog.findUnique({ where: { id: notifLogId } });
    if (!existingBnl) {
      await prisma.briefingNotificationLog.create({
        data: {
          id: notifLogId,
          organizationId: org.id,
          briefingCardId: "brief-kasba-ward12",
          candidateUserId: candidateAdmin?.id ?? null,
          latitude: 18.5199,
          longitude: 73.8551,
          distanceMeters: 42,
          messageText:
            "Geofence Briefing [Ward 12 • 42m away]: 58% voters flagged morning water-pressure drops; 230 senior citizens & 185 youth registered.",
        },
      });
      logger.recordInserted("BriefingNotificationLog", "Ward 12 Geofence Ping");
    } else {
      logger.recordSkipped("BriefingNotificationLog", "Ward 12 Geofence Ping", "Notification log exists");
    }

    // -------------------------------------------------------------
    // 11. Phase 4: ECI Expense Tracker & DPDP Compliance Guardrails
    // -------------------------------------------------------------
    const existingExpCfg = await prisma.campaignExpenseConfig.findUnique({
      where: { organizationId: org.id },
    });
    if (!existingExpCfg) {
      await prisma.campaignExpenseConfig.create({
        data: {
          id: "cec-kasba-2026",
          organizationId: org.id,
          electionTier: "ASSEMBLY",
          statutoryLimitInr: 4000000.0,
          alertThresholdPct: 80,
          bankAccountLast4: "4821",
          roSubmissionDesk: "Kasba Peth Assembly RO Office, Pune",
          updatedById: candidateAdmin?.id ?? null,
        },
      });
      logger.recordInserted("CampaignExpenseConfig", "Kasba Peth 40L Cap");
    } else {
      logger.recordSkipped("CampaignExpenseConfig", "Kasba Peth 40L Cap", "Config exists");
    }

    const expenseEntries = [
      {
        id: "cee-kasba-01",
        organizationId: org.id,
        category: ExpenseCategory.RALLY_STAGE,
        title: "Janashirwad Kickoff Sabha Stage, Pandal & Sound",
        vendorName: "Sahyadri Mandap & Acoustics Pvt Ltd",
        amountInr: 1250000.0,
        expenseDate: new Date("2026-12-01"),
        paymentMode: ExpensePaymentMode.ELECTION_BANK_ACCOUNT,
        invoiceNumber: "INV-2026-014",
        mccApproved: true,
        boothNumber: "101",
        notes: "Suvidha RO approval attached (#SUV-2026-881).",
        approvalStatus: ExpenseApprovalStatus.VERIFIED_FOR_ECI,
        loggedById: candidateAdmin?.id ?? null,
        loggedByName: candidateAdmin?.name ?? "Anand Shinde",
        verifiedById: candidateAdmin?.id ?? null,
      },
      {
        id: "cee-kasba-02",
        organizationId: org.id,
        category: ExpenseCategory.BANNERS_POSTERS,
        title: "Eco-Friendly Cloth Hoardings & Booth Flex Kits",
        vendorName: "Deccan Print & Signage Works",
        amountInr: 820000.0,
        expenseDate: new Date("2026-12-03"),
        paymentMode: ExpensePaymentMode.CHEQUE,
        invoiceNumber: "DEC-2026-409",
        mccApproved: true,
        boothNumber: null,
        notes: "Sec 127A printer name & quantity printed on all units.",
        approvalStatus: ExpenseApprovalStatus.VERIFIED_FOR_ECI,
        loggedById: candidateAdmin?.id ?? null,
        loggedByName: candidateAdmin?.name ?? "Anand Shinde",
        verifiedById: candidateAdmin?.id ?? null,
      },
      {
        id: "cee-kasba-03",
        organizationId: org.id,
        category: ExpenseCategory.VEHICLES_FUEL,
        title: "12 Campaign E-Autos & Padyatra Publicity Vans",
        vendorName: "Pune Mobility Campaign Fleet",
        amountInr: 560000.0,
        expenseDate: new Date("2026-12-05"),
        paymentMode: ExpensePaymentMode.ELECTION_BANK_ACCOUNT,
        invoiceNumber: "PMC-902",
        mccApproved: true,
        boothNumber: "102",
        notes: "RO vehicle permit passes displayed on windshields.",
        approvalStatus: ExpenseApprovalStatus.RECORDED,
        loggedById: karyakarta1?.id ?? null,
        loggedByName: karyakarta1?.name ?? "Ramesh Kulkarni",
        verifiedById: null,
      },
      {
        id: "cee-kasba-04",
        organizationId: org.id,
        category: ExpenseCategory.SOCIAL_MEDIA_ADS,
        title: "MCMC Certified Marathi Video & Local Reels Boost",
        vendorName: "Lokmat Digital Campaign Desk",
        amountInr: 320000.0,
        expenseDate: new Date("2026-12-07"),
        paymentMode: ExpensePaymentMode.UPI,
        invoiceNumber: "LD-7721",
        mccApproved: true,
        boothNumber: null,
        notes: "MCMC pre-certification #MCMC-PUNE-312 approved.",
        approvalStatus: ExpenseApprovalStatus.VERIFIED_FOR_ECI,
        loggedById: candidateAdmin?.id ?? null,
        loggedByName: candidateAdmin?.name ?? "Anand Shinde",
        verifiedById: candidateAdmin?.id ?? null,
      },
    ];

    for (const exp of expenseEntries) {
      const existing = await prisma.campaignExpenseEntry.findUnique({ where: { id: exp.id } });
      if (!existing) {
        await prisma.campaignExpenseEntry.create({ data: exp });
        logger.recordInserted("CampaignExpenseEntry", exp.title);
      } else {
        logger.recordSkipped("CampaignExpenseEntry", exp.title, "Expense exists");
      }
    }

    const existingDpdpCfg = await prisma.dpdpComplianceSetting.findUnique({
      where: { organizationId: org.id },
    });
    if (!existingDpdpCfg) {
      await prisma.dpdpComplianceSetting.create({
        data: {
          id: "dpdp-cfg-kasba-2026",
          organizationId: org.id,
          encryptionStandard: "AES-256-GCM / TLS 1.3",
          maskPhoneInExports: true,
          requireConsentForSurveys: true,
          retentionDaysPostPoll: 180,
          dpoName: "Adv. M. V. Deshmukh",
          dpoEmail: "dpo.kasba@rajtantra-campaign.in",
          dpoPhone: "+91 20 2445 0011",
          privacyNoticeText:
            "Citizen phone numbers and civic grievance records are collected strictly with verbal/digital notice under the Digital Personal Data Protection (DPDP) Act, 2023, encrypted using TLS 1.3 & AES-256-GCM, masked on exports, and retained for 180 days post-election.",
          lastSecurityAuditAt: new Date(),
          updatedById: candidateAdmin?.id ?? null,
        },
      });
      logger.recordInserted("DpdpComplianceSetting", "Kasba Peth DPDP Policy");
    } else {
      logger.recordSkipped("DpdpComplianceSetting", "Kasba Peth DPDP Policy", "Policy exists");
    }

    const dpdpLogs = [
      {
        id: "dpdp-req-kasba-01",
        organizationId: org.id,
        requestType: DpdpRequestType.CONSENT_CAPTURE,
        citizenName: voterPatil?.fullName ?? "Suresh R. Patil",
        epicId: voterPatil?.epicNumber ?? "WXE4829100",
        phoneMasked: "******1223",
        purposeLabel: "Door-to-door civic welfare & voter slip outreach",
        status: DpdpRequestStatus.GRANTED,
        resolutionNotes: "Opted-in to WhatsApp polling booth updates.",
        recordedById: karyakarta1?.id ?? null,
        recordedByName: karyakarta1?.name ?? "Ramesh Kulkarni",
      },
      {
        id: "dpdp-req-kasba-02",
        organizationId: org.id,
        requestType: DpdpRequestType.DATA_ERASURE,
        citizenName: voterVerma?.fullName ?? "Rajesh Verma",
        epicId: voterVerma?.epicNumber ?? "WXE4829102",
        phoneMasked: "******3001",
        purposeLabel: "Withdraw mobile contact from campaign SMS list",
        status: DpdpRequestStatus.PENDING_REVIEW,
        resolutionNotes: null,
        recordedById: karyakarta1?.id ?? null,
        recordedByName: karyakarta1?.name ?? "Ramesh Kulkarni",
      },
    ];

    for (const log of dpdpLogs) {
      const existing = await prisma.dpdpConsentAndRequestLog.findUnique({ where: { id: log.id } });
      if (!existing) {
        await prisma.dpdpConsentAndRequestLog.create({ data: log });
        logger.recordInserted("DpdpConsentAndRequestLog", log.citizenName);
      } else {
        logger.recordSkipped("DpdpConsentAndRequestLog", log.citizenName, "DPDP log exists");
      }
    }

    // -------------------------------------------------------------
    // 12. Phase 6: Post-Election Constituency PR Office CRM
    // -------------------------------------------------------------
    const schemes = [
      {
        id: "sch-global-ladki-bahin",
        organizationId: null,
        schemeCode: "LADKI-BAHIN",
        name: "Mukhyamantri Majhi Ladki Bahin Yojana",
        nameLocal: "मुख्यमंत्री माझी लाडकी बहीण योजना",
        department: "Women & Child Development Dept (Maharashtra)",
        benefitSummary: "₹1,500 / month Direct Benefit Transfer (DBT) financial assistance",
        minAge: 21,
        maxAge: 65,
        targetGender: "F",
        maxAnnualIncomeInr: 250000,
        occupationKeywords: null,
        requiredDocsJson: JSON.stringify([
          "Aadhaar Card",
          "Ration Card / Income Certificate (≤ ₹2.5L)",
          "Aadhaar-Seeded Bank Passbook",
          "Domicile / Voter Roll Extract",
        ]),
        isActive: true,
      },
      {
        id: "sch-global-pm-kisan",
        organizationId: null,
        schemeCode: "PM-KISAN",
        name: "PM-Kisan & Namo Shetkari Mahasanman Nidhi",
        nameLocal: "पीएम-किसान व नमो शेतकरी सन्मान निधी",
        department: "Agriculture & Farmer Welfare Dept",
        benefitSummary: "₹12,000 / year combined farmer income support in 3 installments",
        minAge: 18,
        maxAge: null,
        targetGender: null,
        maxAnnualIncomeInr: 300000,
        occupationKeywords: "farmer,agri,shetkari,agriculture,farming",
        requiredDocsJson: JSON.stringify([
          "7/12 & 8A Land Extract",
          "Aadhaar e-KYC",
          "Bank Account Linked with NPCI",
        ]),
        isActive: true,
      },
      {
        id: "sch-global-niradhar",
        organizationId: null,
        schemeCode: "SGNY-PENSION",
        name: "Sanjay Gandhi Niradhar Anudan Yojana",
        nameLocal: "संजय गांधी निराधार अनुदान योजना",
        department: "Social Justice & Special Assistance Dept",
        benefitSummary: "₹1,500 / month pension for destitute seniors, widows & differently-abled",
        minAge: 60,
        maxAge: null,
        targetGender: null,
        maxAnnualIncomeInr: 50000,
        occupationKeywords: "retired,pension,homemaker,widow,senior",
        requiredDocsJson: JSON.stringify([
          "Age Proof / EPIC Card",
          "Income Certificate (Tehsildar)",
          "Residence Proof (15 yrs)",
        ]),
        isActive: true,
      },
      {
        id: "sch-global-mjpjay",
        organizationId: null,
        schemeCode: "MJPJAY-HEALTH",
        name: "Mahatma Jyotirao Phule Jan Arogya & Ayushman Yojana",
        nameLocal: "महात्मा ज्योतिराव फुले जन आरोग्य योजना",
        department: "Public Health Department",
        benefitSummary: "Cashless health cover up to ₹5,00,000 per family per year",
        minAge: 18,
        maxAge: null,
        targetGender: null,
        maxAnnualIncomeInr: 400000,
        occupationKeywords: null,
        requiredDocsJson: JSON.stringify([
          "Yellow / Orange / Antyodaya Ration Card",
          "Aadhaar Card",
        ]),
        isActive: true,
      },
    ];

    for (const sch of schemes) {
      const existing = await prisma.governmentScheme.findUnique({ where: { id: sch.id } });
      if (!existing) {
        await prisma.governmentScheme.create({ data: sch });
        logger.recordInserted("GovernmentScheme", sch.schemeCode);
      } else {
        logger.recordSkipped("GovernmentScheme", sch.schemeCode, "Scheme exists");
      }
    }

    if (voterVerma) {
      const matchId1 = "sbm-kasba-01";
      const existingM1 = await prisma.schemeBeneficiaryMatch.findUnique({ where: { id: matchId1 } });
      if (!existingM1) {
        await prisma.schemeBeneficiaryMatch.create({
          data: {
            id: matchId1,
            organizationId: org.id,
            schemeId: "sch-global-ladki-bahin",
            voterId: voterVerma.id,
            voterName: voterVerma.name ?? "Sunita Verma",
            voterPhone: voterVerma.phone ?? "9822033001",
            boothNumber: voterVerma.boothNumber ?? "101",
            ward: voterVerma.ward ?? "Ward 12",
            age: voterVerma.age ?? 38,
            gender: voterVerma.gender ?? "F",
            occupation: voterVerma.occupation ?? "Homemaker",
            annualIncomeInr: 180000,
            matchScore: 95,
            matchReasons: "Gender: F • Age 38 yrs • Income cap ≤ ₹2,50,000",
            status: SchemeEligibilityStatus.APPLIED,
            applicationRefNo: "LADKI-PNQ-44821",
            handledById: karyakarta1?.id ?? null,
            handledByName: karyakarta1?.name ?? "Ramesh Kulkarni",
          },
        });
        logger.recordInserted("SchemeBeneficiaryMatch", "Ladki Bahin Sample");
      }
    }

    if (voterPatil) {
      const matchId2 = "sbm-kasba-02";
      const existingM2 = await prisma.schemeBeneficiaryMatch.findUnique({ where: { id: matchId2 } });
      if (!existingM2) {
        await prisma.schemeBeneficiaryMatch.create({
          data: {
            id: matchId2,
            organizationId: org.id,
            schemeId: "sch-global-mjpjay",
            voterId: voterPatil.id,
            voterName: voterPatil.name ?? "Suresh R. Patil",
            voterPhone: voterPatil.phone ?? "9822011223",
            boothNumber: voterPatil.boothNumber ?? "101",
            ward: voterPatil.ward ?? "Ward 12",
            age: voterPatil.age ?? 62,
            gender: voterPatil.gender ?? "M",
            occupation: voterPatil.occupation ?? "Trader",
            annualIncomeInr: 220000,
            matchScore: 88,
            matchReasons: "Age 62 yrs • Family healthcare eligibility ≤ ₹4,00,000",
            status: SchemeEligibilityStatus.ELIGIBLE_UNAPPLIED,
            handledById: karyakarta1?.id ?? null,
            handledByName: karyakarta1?.name ?? "Ramesh Kulkarni",
          },
        });
        logger.recordInserted("SchemeBeneficiaryMatch", "MJPJAY Health Sample");
      }
    }

    const grievances = [
      {
        id: "cg-kasba-01",
        organizationId: org.id,
        grievanceNumber: "GRV-2026-1001",
        voterId: voterPatil?.id ?? null,
        citizenName: voterPatil?.name ?? "Suresh R. Patil",
        citizenPhone: voterPatil?.phone ?? "9822011223",
        ward: "Ward 12",
        boothNumber: "101",
        category: "WATER_PIPELINE",
        subject: "Low morning water pressure in Tambat Ali lane",
        description: "Residents in Shree Ganesh Krupa lane receive muddy, low-pressure water after 7 AM.",
        departmentName: "PMC Water Supply Dept",
        officialName: "Shri V. K. Sawant",
        officialDesignation: "Executive Engineer (Kasba Zone)",
        officialPhone: "+91 20 2550 1122",
        officialRefNo: "PMC-WSD-2026-412",
        forwardedAt: new Date(),
        status: GrievanceStatus.FORWARDED_TO_OFFICIAL,
        notifyChannel: GrievanceNotifyChannel.SMS,
        handledById: candidateAdmin?.id ?? null,
        handledByName: candidateAdmin?.name ?? "Anand Shinde",
      },
      {
        id: "cg-kasba-02",
        organizationId: org.id,
        grievanceNumber: "GRV-2026-1002",
        voterId: voterDeshmukh?.id ?? null,
        citizenName: voterDeshmukh?.name ?? "Madhuri Deshmukh",
        citizenPhone: voterDeshmukh?.phone ?? "9822044556",
        ward: "Ward 18",
        boothNumber: "102",
        category: "ELECTRICITY_MSEB",
        subject: "4 Streetlight poles non-functional near Nutan Vidyalaya",
        description: "Evening commuters and senior citizens face dark stretches along the school lane.",
        departmentName: "PMC Electrical Dept",
        officialName: "Smt. P. Kulkarni",
        officialDesignation: "Junior Engineer",
        officialRefNo: "PMC-EL-2026-198",
        forwardedAt: new Date(),
        status: GrievanceStatus.RESOLVED,
        resolutionSummary: "All 4 LED fixtures replaced and timer relay calibrated on 09-Dec.",
        resolvedAt: new Date(),
        autoSmsSent: true,
        smsNotificationText:
          "Namaskar Madhuri Deshmukh! Your grievance GRV-2026-1002 (4 Streetlight poles non-functional near Nutan Vidyalaya) is RESOLVED: All 4 LED fixtures replaced and timer relay calibrated on 09-Dec. - Kasba Peth PR Desk",
        smsSentAt: new Date(),
        notifyChannel: GrievanceNotifyChannel.SMS,
        handledById: candidateAdmin?.id ?? null,
        handledByName: candidateAdmin?.name ?? "Anand Shinde",
      },
    ];

    for (const grv of grievances) {
      const existing = await prisma.constituencyGrievance.findUnique({ where: { id: grv.id } });
      if (!existing) {
        await prisma.constituencyGrievance.create({ data: grv });
        logger.recordInserted("ConstituencyGrievance", grv.grievanceNumber);
      } else {
        logger.recordSkipped("ConstituencyGrievance", grv.grievanceNumber, "Grievance exists");
      }
    }

    logger.info("✓ Engagement domain seeder finished.");
    logger.printSummary();
    return logger.toResult(true);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logger.error("Engagement seeder encountered a failure", error);
    logger.printSummary();
    return logger.toResult(false, errMsg);
  }
}
