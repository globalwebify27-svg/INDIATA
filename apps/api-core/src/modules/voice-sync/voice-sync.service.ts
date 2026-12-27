import { RedisService } from "../../redis/redis.service";
import { Optional } from "@nestjs/common";
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import {
  AuthenticatedUser,
  UserRole,
  VoiceApplyVoterDto,
  VoiceParseVoterDto,
  VoterClassification,
} from "@rajtantra/common-types";
import { assignManualHead, householdScope } from "../households/household-members";
import { TicketPriority, TicketStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  getKaryakartaExtraPermissions,
  parseWorkforceScope,
} from "../../common/utils/karyakarta-scope.util";
import { getOrganizationEntitlements } from "../../common/utils/feature-entitlements.util";

export interface VoiceParsedFields {
  phone?: string;
  alternatePhone?: string;
  email?: string;
  bloodGroup?: string;
  qualification?: string;
  caste?: string;
  houseNo?: string;
  classification?: VoterClassification;
  familyHead?: boolean;
  employmentStatus?: string;
  occupation?: string;
  incomeTier?: string;
  scheme?: string;
  remarks?: string;
  grievanceCategory?: string;
  grievanceDescription?: string;
}

@Injectable()
export class VoiceSyncService {
  private readonly logger = new Logger(VoiceSyncService.name);

  constructor(private readonly prisma: PrismaService, @Optional() private readonly redis?: RedisService) {}

  private async checkAiAccess(
    organizationId: string,
    user: AuthenticatedUser,
  ): Promise<{ allowed: boolean; reason?: string }> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, hasAiMode: true, name: true },
    });

    if (!org || !org.hasAiMode) {
      return {
        allowed: false,
        reason:
          "Voice Auto-Fill requires an active AI Mode subscription for this candidate workspace.",
      };
    }

    const entitlements = await getOrganizationEntitlements(
      this.prisma,
      organizationId,
      org.hasAiMode,
    );
    if (!entitlements.aiMode.enabled || !entitlements.aiMode.voiceAutofill) {
      return {
        allowed: false,
        reason:
          "Central voter voice information autofill is disabled in candidate feature entitlements.",
      };
    }

    if (user.role === UserRole.KARYAKARTA) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { hasAiSeat: true },
      });
      const extraPerms = await getKaryakartaExtraPermissions(this.prisma, user);
      const hasPermission =
        Boolean(dbUser?.hasAiSeat) ||
        Boolean(user.hasAiSeat) ||
        extraPerms.includes("AI_MODE");

      if (!hasPermission) {
        return {
          allowed: false,
          reason:
            "AI Field Assistant / Voice Auto-Fill permission has not been granted by your candidate administrator.",
        };
      }
    }

    return { allowed: true };
  }

  private async assertAiAccess(organizationId: string, user: AuthenticatedUser) {
    const access = await this.checkAiAccess(organizationId, user);
    if (!access.allowed) {
      throw new ForbiddenException(access.reason);
    }
  }

  async getEligibility(organizationId: string, user: AuthenticatedUser) {
    const access = await this.checkAiAccess(organizationId, user);
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
    return {
      enabled: access.allowed,
      reason: access.reason ?? null,
      engine: hasGeminiKey ? "gemini-env-ready" : "local-nlp-parser",
      geminiConfigured: hasGeminiKey,
    };
  }

  /**
   * Future-ready Gemini abstraction + deterministic Marathi/Hindi/English NLP parser
   * for testing-friendly zero-key execution until live GEMINI_API_KEY integration.
   */
  private extractEntitiesFromTranscript(transcript: string): {
    parsed: VoiceParsedFields;
    detectedTags: Array<{ label: string; value: string; field: string }>;
  } {
    const text = transcript.trim();
    const lower = text.toLowerCase();
    const parsed: VoiceParsedFields = {};
    const detectedTags: Array<{ label: string; value: string; field: string }> = [];

    // 1. Mobile number extraction (handles spaces inside 10-digit Indian mobile numbers like 98221 44001)
    const compactNumbers = Array.from(
      text.matchAll(/(?:\+?91[\s-]?)?([6-9](?:[\s-]?\d){9})\b/g),
    ).map((m) => (m[1] ?? "").replace(/\D/g, ""));
    const validPhones = Array.from(
      new Set(compactNumbers.filter((d) => d.length === 10)),
    );
    if (validPhones[0]) {
      parsed.phone = validPhones[0];
      detectedTags.push({ label: "Mobile", value: validPhones[0], field: "phone" });
    }
    if (validPhones[1]) {
      parsed.alternatePhone = validPhones[1];
      detectedTags.push({
        label: "Alt Mobile",
        value: validPhones[1],
        field: "alternatePhone",
      });
    }

    // 2. Email extraction
    const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch) {
      parsed.email = emailMatch[0].toLowerCase();
      detectedTags.push({ label: "Email", value: parsed.email, field: "email" });
    }

    // 3. Blood Group extraction
    const bgMatch = text.match(/\b(AB|A|B|O)\s*(\+ve|\-ve|\+|\-|positive|negative)\b/i);
    if (bgMatch && bgMatch[1] && bgMatch[2]) {
      const sign = /-|negative/i.test(bgMatch[2]) ? "-" : "+";
      parsed.bloodGroup = `${bgMatch[1].toUpperCase()}${sign}`;
      detectedTags.push({ label: "Blood Group", value: parsed.bloodGroup, field: "bloodGroup" });
    }

    // 4. Voter Sentiment / Classification (English + Marathi + Hindi cues)
    if (
      /(strong supporter|kattar|pakka|our favor|in favor|definitely vote|firm supporter|कट्टर|पक्का समर्थक|आमच्या बाजूने|बाजूने)/i.test(
        text,
      )
    ) {
      parsed.classification = VoterClassification.STRONG_SUPPORTER;
      detectedTags.push({
        label: "Sentiment",
        value: "Strong Supporter",
        field: "classification",
      });
    } else if (
      /(opponent|against|anti|virodhi|opposition|विरोधी|विरुद्ध)/i.test(text)
    ) {
      parsed.classification = VoterClassification.STRONG_OPPOSITION;
      detectedTags.push({ label: "Sentiment", value: "Opponent", field: "classification" });
    } else if (
      /(leaning|positive|soft support|may vote|सकारात्मक|समर्थन)/i.test(text)
    ) {
      parsed.classification = VoterClassification.LEANING_SUPPORTER;
      detectedTags.push({
        label: "Sentiment",
        value: "Leaning Supporter",
        field: "classification",
      });
    } else if (/(swing|undecided|neutral|confused|तटस्थ|विचार)/i.test(text)) {
      parsed.classification = VoterClassification.NEUTRAL;
      detectedTags.push({ label: "Sentiment", value: "Neutral / Swing", field: "classification" });
    }

    // 5. Household Head cue
    if (
      /(household head|family head|kutumb pramukh|mukhiya|कुटुंब प्रमुख|घर प्रमुख)/i.test(
        text,
      )
    ) {
      parsed.familyHead = true;
      detectedTags.push({
        label: "Household",
        value: "Household Head",
        field: "familyHead",
      });
    }

    // 6. Civic Grievance / Issue Ticket extraction
    const issuePatterns: Array<{ category: string; regex: RegExp }> = [
      {
        category: "Water Supply",
        regex: /(water supply|water issue|drinking water|tap water|pipeline|पाणी|पाण्याची समस्या|जल)/i,
      },
      {
        category: "Roads & Potholes",
        regex: /(road|pothole|street repair|footpath|रस्ता|खड्डे|सडक)/i,
      },
      {
        category: "Drainage & Sanitation",
        regex: /(drainage|gutter|sewage|garbage|cleanliness|swachh|गटार|कचरा|स्वच्छता)/i,
      },
      {
        category: "Electricity & Streetlight",
        regex: /(electricity|power cut|streetlight|transformer|light issue|वीज|लाईट|पथदिवे)/i,
      },
      {
        category: "Ration & Documents",
        regex: /(ration card|aadhar|pan card|certificate|रेशन|दस्तावेज)/i,
      },
      {
        category: "Health & Medical",
        regex: /(hospital|clinic|medicine|health|dengue|आरोग्य|दवाखाना)/i,
      },
    ];

    for (const item of issuePatterns) {
      if (item.regex.test(text)) {
        parsed.grievanceCategory = item.category;
        parsed.grievanceDescription = text;
        detectedTags.push({
          label: "Ticket",
          value: item.category,
          field: "grievanceCategory",
        });
        break;
      }
    }

    // 7. Government Scheme extraction
    const schemePatterns: Array<{ name: string; regex: RegExp }> = [
      { name: "PM Awas Yojana", regex: /(pm awas|awas yojana|gharkul|घरकुल|आवास योजना)/i },
      { name: "Ladki Bahin Yojana", regex: /(ladki bahin|लाडकी बहीण|ladli behna)/i },
      { name: "Ayushman Bharat", regex: /(ayushman|pmjay|health card|आयुष्मान)/i },
      { name: "Ujjwala Yojana", regex: /(ujjwala|gas connection|उज्ज्वला)/i },
      { name: "PM Kisan", regex: /(pm kisan|kisan samman|किसान)/i },
      { name: "Senior Citizen Pension", regex: /(pension|vriddha|पेन्शन|निवृत्तीवेतन)/i },
    ];

    for (const s of schemePatterns) {
      if (s.regex.test(text)) {
        parsed.scheme = s.name;
        detectedTags.push({ label: "Scheme", value: s.name, field: "scheme" });
        break;
      }
    }

    // 8. House Number cue
    const houseMatch = text.match(/(?:house\s*(?:no|number)?|flat|room)\s*[:#-]?\s*([A-Z0-9\/-]{1,20})/i);
    if (houseMatch && houseMatch[1]) {
      parsed.houseNo = houseMatch[1].toUpperCase();
      detectedTags.push({ label: "House No", value: parsed.houseNo, field: "houseNo" });
    }

    // 9. Occupation / Employment cue
    if (/(business|shopkeeper|vyapari|merchant)/i.test(lower)) {
      parsed.occupation = "Business / Self-Employed";
      parsed.employmentStatus = "Self Employed";
    } else if (/(farmer|shetkari|agriculture)/i.test(lower)) {
      parsed.occupation = "Agriculture";
    } else if (/(retired|pensioner)/i.test(lower)) {
      parsed.employmentStatus = "Retired";
    } else if (/(student|college)/i.test(lower)) {
      parsed.employmentStatus = "Student";
    } else if (/(government job|govt service|sarkari)/i.test(lower)) {
      parsed.employmentStatus = "Government Service";
    } else if (/(private job|it engineer|salaried)/i.test(lower)) {
      parsed.employmentStatus = "Private Sector";
    }

    if (parsed.occupation || parsed.employmentStatus) {
      detectedTags.push({
        label: "Occupation",
        value: parsed.occupation || parsed.employmentStatus || "",
        field: parsed.occupation ? "occupation" : "employmentStatus",
      });
    }

    parsed.remarks = text;

    return { parsed, detectedTags };
  }

  async parseTranscript(
    organizationId: string,
    user: AuthenticatedUser,
    dto: VoiceParseVoterDto,
  ) {
    await this.assertAiAccess(organizationId, user);

    const voter = await this.prisma.voter.findFirst({
      where: { id: dto.voterId, organizationId },
      select: { id: true, name: true, boothNumber: true },
    });

    if (!voter) {
      throw new NotFoundException(`Voter '${dto.voterId}' not found in workspace.`);
    }

    if (user.role === UserRole.KARYAKARTA) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { assignedBooths: true },
      });
      const booths = parseWorkforceScope(dbUser?.assignedBooths).booths;
      if (booths.length > 0 && voter.boothNumber && !booths.includes(voter.boothNumber)) {
        throw new ForbiddenException(
          `Voter is in Booth #${voter.boothNumber}, outside your assigned booth scope.`,
        );
      }
    }

    // Future Gemini API integration point (kept non-blocking for testing without API key)
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const { parsed, detectedTags } = this.extractEntitiesFromTranscript(dto.transcript);

    return {
      voterId: voter.id,
      voterName: voter.name,
      transcript: dto.transcript,
      languageHint: dto.languageHint,
      engine: geminiConfigured ? "gemini-ready-nlp" : "local-nlp",
      parsed,
      detectedTags,
    };
  }

  async applyVoiceUpdates(
    organizationId: string,
    user: AuthenticatedUser,
    dto: VoiceApplyVoterDto,
  ) {
    await this.assertAiAccess(organizationId, user);

    const voter = await this.prisma.voter.findFirst({
      where: { id: dto.voterId, organizationId },
    });

    if (!voter) {
      throw new NotFoundException(`Voter '${dto.voterId}' not found in workspace.`);
    }

    if (user.role === UserRole.KARYAKARTA) {
      const dbUser = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { assignedBooths: true },
      });
      const booths = parseWorkforceScope(dbUser?.assignedBooths).booths;
      if (booths.length > 0 && voter.boothNumber && !booths.includes(voter.boothNumber)) {
        throw new ForbiddenException(
          `Voter is in Booth #${voter.boothNumber}, outside your assigned booth scope.`,
        );
      }
    }

    const updateData: Record<string, any> = {
      isVisited: true,
      lastVisitDate: new Date().toISOString().split("T")[0],
    };
    const appliedFields: string[] = [];

    const scalarFields = [
      "phone",
      "alternatePhone",
      "email",
      "bloodGroup",
      "qualification",
      "caste",
      "houseNo",
      "classification",
      "employmentStatus",
      "occupation",
      "incomeTier",
      "scheme",
      "remarks",
    ] as const;

    for (const field of scalarFields) {
      const value = dto[field];
      if (value !== undefined && value !== "") {
        updateData[field] = value;
        appliedFields.push(field);
      }
    }

    const scope = dto.familyHead === undefined ? {} : await householdScope(this.prisma, user);
    if (dto.familyHead !== undefined) appliedFields.push("familyHead");

    const hasIssue = Boolean(dto.grievanceCategory?.trim());
    const result = await this.prisma.$transaction(async (tx) => {
      if (dto.familyHead !== undefined) {
        await assignManualHead(tx, organizationId, voter, scope, dto.familyHead, true);
      }
      const updatedVoter = await tx.voter.update({
        where: { ...scope, id: voter.id, organizationId },
        data: updateData,
      });

      let ticketCreated = null;
      if (hasIssue) {
        const year = new Date().getFullYear();
        const rand = Math.floor(100000 + Math.random() * 900000);
        ticketCreated = await tx.issueTicket.create({
          data: {
            id: randomUUID(),
            ticketNumber: `TKT-${year}-${rand}`,
            voterId: voter.id,
            voterName: voter.name,
            voterPhone: dto.phone || voter.phone,
            voterBooth: voter.boothNumber,
            category: dto.grievanceCategory!.trim(),
            title: `${dto.grievanceCategory!.trim()} - ${voter.name}`,
            description:
              dto.grievanceDescription?.trim() ||
              dto.transcript?.trim() ||
              `Voice-logged issue for ${voter.name}`,
            priority: TicketPriority.MEDIUM,
            status: TicketStatus.NEW,
            location: voter.address || undefined,
            organizationId,
            karyakartaId: user.id,
            karyakartaName: user.name || user.phone || "Voice AI Assistant",
          },
        });
        appliedFields.push("issueTicket");
      }

      return { updatedVoter, ticketCreated };
    });

    await this.redis?.invalidatePrefix(`stats:${organizationId}:`);
    this.logger.log(
      `Applied voice auto-fill updates (${appliedFields.join(", ")}) for voter ${voter.id}`,
    );

    return {
      voter: result.updatedVoter,
      ticketCreated: result.ticketCreated,
      appliedFields,
    };
  }
}
