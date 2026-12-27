"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Printer,
  Copy,
  Vote,
  RotateCcw,
  Lock,
  Clock,
  Phone,
  MessageCircle,
  Share2,
  Star,
  Heart,
  Check,
  Zap,
  Edit3,
  Mic,
  Sparkles,
  Loader2,
  ClipboardCheck,
  AlertCircle,
  FileText,
  QrCode,
  MapPin,
  UserCheck,
  Eye,
  EyeOff,
  ExternalLink,
  Building2,
  Users,
  Shield,
  ShieldCheck,
  Tag,
  Plus,
  X,
  PhoneCall,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { useAuth } from "@/context/auth-context";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { useMasterFilterOptions } from "@/lib/master-options";
import type { ElectorRecord, CommunityAllocation } from "./voter-management-view";
import {
  DEFAULT_HERO_COVER_GRADIENT,
  EditVoterProfileModal,
  type EditSectionMode,
  type EditVoterSectionPayload,
} from "./voter-profile/edit-voter-profile-modal";
import {
  CreateTicketModal,
  type VoterTicketItem,
} from "./voter-profile/create-ticket-modal";
import { AddVoterNoteModal } from "./voter-profile/add-voter-note-modal";
import {
  ConductSurveyModal,
  type ConductSurveySubmission,
} from "./voter-profile/conduct-survey-modal";
import {
  VoterSlipPreviewModal,
  type SlipModalFlowMode,
} from "./voter-profile/voter-slip-preview-modal";
import {
  type PrintSlipOption,
  type SlipFamilyTarget,
  type WhatsAppSlipOption,
  dataUrlToFile,
  triggerDataUrlDownload,
} from "@/lib/voter-slip-generator";

export interface LinkedFamilyMemberItem {
  id: string;
  name: string;
  marathiName?: string;
  epicId: string;
  serialNumber?: number;
  age: number;
  gender: string;
  relation: string;
  phone?: string | null;
  boothNumber: string;
  familyHead: boolean;
  kutumbPramukhSource?: "AUTO" | "MANUAL" | null;
  kutumbPramukhLocked?: boolean;
  classification: string;
}

export interface VoterProfileDetailViewProps {
  voter: ElectorRecord;
  onBack: () => void;
  backLabel?: string;
  communityAllocations?: CommunityAllocation[];
  electorStatus?: string;
  isElectionActive?: boolean;
  onToggleTurnout?: (voterId: string, customTimestamp?: string, reason?: string) => void;
  onToggleElectionActive?: () => void;
  portalMode?: "CANDIDATE" | "KARYAKARTA";
  onVoterUpdated?: (updated: Partial<ElectorRecord> & { id: string }) => void;
  familyMembers?: LinkedFamilyMemberItem[];
  householdLoading?: boolean;
  householdError?: boolean;
  householdNeedsRegrouping?: boolean;
  familyId?: string;
  isKutumbPramukh?: boolean;
  kutumbPramukhSource?: "AUTO" | "MANUAL" | null;
  kutumbPramukhLocked?: boolean;
  onToggleKutumbPramukh?: (voterId: string, nextValue: boolean) => Promise<void> | void;
  onSelectFamilyMember?: (memberId: string) => void;
  onApplyFamilySentiment?: (
    familyId: string,
    nextClassification: ElectorRecord["politicalLeaning"],
    memberIds: string[],
  ) => Promise<void> | void;
  onOpenExternalSurvey?: () => void;
  onOpenExternalIssue?: () => void;
  onOpenExternalSlip?: () => void;
}

export function VoterProfileDetailView({
  voter,
  onBack,
  backLabel,
  communityAllocations = [],
  electorStatus,
  isElectionActive = true,
  onToggleTurnout,
  onToggleElectionActive,
  portalMode = "CANDIDATE",
  onVoterUpdated,
  familyMembers,
  householdLoading,
  householdError,
  householdNeedsRegrouping,
  familyId,
  isKutumbPramukh,
  kutumbPramukhSource,
  kutumbPramukhLocked,
  onToggleKutumbPramukh,
  onSelectFamilyMember,
  onApplyFamilySentiment,
  onOpenExternalSurvey,
  onOpenExternalIssue,
  onOpenExternalSlip,
}: VoterProfileDetailViewProps) {
  const ui = useUiText("voters");
  const { showToast } = useToast();
  const { user } = useAuth();
  const isVoiceAutofillAllowed =
    user?.featureEntitlements?.aiMode?.enabled !== false &&
    user?.featureEntitlements?.aiMode?.voiceAutofill !== false;
  const { getActiveNames } = useMasterFilterOptions();
  const masterCustomTags = getActiveNames("Custom Segmentation Tags");
  const masterPoliticalOptions = getActiveNames("Political Interest / Orientation");

  // Ensure view opens from top whenever profile is opened or active elector changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      const el = document.getElementById("voter-profile-root");
      if (el) {
        el.scrollIntoView({ behavior: "instant", block: "start" });
      }
    }
  }, [voter.id, voter.voterCode, voter.epicNumber]);

  // Active top navigation tab (Overview, Actions, Personal, Address, Election, Occupation)
  const [activeTab, setActiveTab] = useState<string>("Overview");

  // Masked documents reveal toggles
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [showPan, setShowPan] = useState(false);

  // Quick Flags states
  const [isStarFlagged, setIsStarFlagged] = useState<boolean>(Boolean(voter.isFavorite));
  const [isVerifiedFlagged, setIsVerifiedFlagged] = useState<boolean>(Boolean(voter.verified ?? true));
  const [isHeartFlagged, setIsHeartFlagged] = useState<boolean>(false);

  // Political Leaning state (Local interactive switcher)
  const [politicalLeaning, setPoliticalLeaning] = useState<
    "STRONG_SUPPORTER" | "LEANING_SUPPORTER" | "NEUTRAL" | "LEANING_OPPOSITION" | "STRONG_OPPOSITION"
  >(voter.politicalLeaning || "NEUTRAL");

  // Kutumb Pramukh state (Candidate & Karyakarta)
  const [kutumbPramukhState, setKutumbPramukhState] = useState<boolean>(
    Boolean(isKutumbPramukh ?? voter.familyHead),
  );
  const [kutumbSourceState, setKutumbSourceState] = useState<"AUTO" | "MANUAL" | null>(
    kutumbPramukhSource ?? null,
  );
  const [kutumbLockedState, setKutumbLockedState] = useState<boolean>(
    Boolean(kutumbPramukhLocked),
  );
  const [isUpdatingKutumb, setIsUpdatingKutumb] = useState(false);
  const [bulkFamilySentiment, setBulkFamilySentiment] = useState<
    "STRONG_SUPPORTER" | "LEANING_SUPPORTER" | "NEUTRAL" | "LEANING_OPPOSITION" | "STRONG_OPPOSITION"
  >(voter.politicalLeaning || "STRONG_SUPPORTER");
  const [isApplyingFamilySentiment, setIsApplyingFamilySentiment] = useState(false);

  // Custom tags state
  const [tags, setTags] = useState<string[]>([
    "Core Supporter",
    "Senior Citizen Head",
    "Ladki Bahin Beneficiary",
    "Vyapar Mandal",
    "Door-to-Door Visited",
  ]);
  const [newTagInput, setNewTagInput] = useState("");
  const [isAddingTag, setIsAddingTag] = useState(false);

  // Timeline Filter State
  const [timelineFilter, setTimelineFilter] = useState<"ALL" | "SURVEY" | "TICKET" | "COMMUNICATION" | "OFFICE" | "SYSTEM">("ALL");

  // Modals & Interactive Operational State
  const [activeEditSection, setActiveEditSection] = useState<EditSectionMode | null>(null);
  const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] = useState(false);
  const [isAddNoteModalOpen, setIsAddNoteModalOpen] = useState(false);
  const [isConductSurveyModalOpen, setIsConductSurveyModalOpen] = useState(false);
  const [isSlipPreviewOpen, setIsSlipPreviewOpen] = useState(false);
  const [slipModalFlow, setSlipModalFlow] = useState<SlipModalFlowMode>("WHATSAPP");

  // Voice Auto-Fill Assistant State (Testing-friendly + future GEMINI_API_KEY ready)
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isVoiceLockedModalOpen, setIsVoiceLockedModalOpen] = useState(false);
  const [voiceLockReason, setVoiceLockReason] = useState("");
  const [voiceTranscript, setVoiceTranscript] = useState(
    "Mobile 98221 44001, strong supporter, water supply issue in lane, availing PM Awas Yojana"
  );
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [isVoiceParsing, setIsVoiceParsing] = useState(false);
  const [isVoiceApplying, setIsVoiceApplying] = useState(false);
  const [voiceParsed, setVoiceParsed] = useState<Record<string, any> | null>(null);
  const [voiceDetectedTags, setVoiceDetectedTags] = useState<
    Array<{ label: string; value: string; field: string }>
  >([]);

  const handleOpenVoiceAutoFill = async () => {
    try {
      const res = await apiFetch<any>("/voice-sync/eligibility");
      const elig = res?.data ?? res;
      if (elig && elig.enabled === false) {
        setVoiceLockReason(
          elig.reason ||
            "Voice Auto-Fill requires an active Candidate AI Mode subscription and Karyakarta AI permission."
        );
        setIsVoiceLockedModalOpen(true);
        return;
      }
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("ai") || msg.toLowerCase().includes("forbidden")) {
        setVoiceLockReason(msg);
        setIsVoiceLockedModalOpen(true);
        return;
      }
    }
    setIsVoiceModalOpen(true);
    handleParseVoiceTranscript(voiceTranscript);
  };

  const handleParseVoiceTranscript = async (textOverride?: string) => {
    const text = (textOverride ?? voiceTranscript).trim();
    if (text.length < 2) return;
    setIsVoiceParsing(true);
    try {
      const res = await apiFetch<any>("/voice-sync/parse", {
        method: "POST",
        body: JSON.stringify({
          voterId: voter.id,
          transcript: text,
          languageHint: "auto",
        }),
      });
      const payload = res?.data ?? res;
      if (payload?.parsed) {
        setVoiceParsed(payload.parsed);
        setVoiceDetectedTags(payload.detectedTags || []);
        return;
      }
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("subscription") || msg.toLowerCase().includes("permission")) {
        setIsVoiceModalOpen(false);
        setVoiceLockReason(msg);
        setIsVoiceLockedModalOpen(true);
        return;
      }
    } finally {
      setIsVoiceParsing(false);
    }
  };

  const handleStartBrowserMic = () => {
    if (typeof window === "undefined") return;
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setIsVoiceListening((prev) => !prev);
      showToast(
        "info",
        ui("Voice Simulation Mode"),
        ui("Browser SpeechRecognition unavailable — edit the dictation box and click Parse.")
      );
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = "mr-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    setIsVoiceListening(true);
    recognition.onresult = (event: any) => {
      const transcriptText = Array.from(event.results)
        .map((r: any) => r[0]?.transcript || "")
        .join(" ");
      if (transcriptText) {
        setVoiceTranscript(transcriptText);
      }
    };
    recognition.onerror = () => setIsVoiceListening(false);
    recognition.onend = () => {
      setIsVoiceListening(false);
      handleParseVoiceTranscript();
    };
    recognition.start();
  };

  const handleApplyVoiceAutoFill = async () => {
    if (!voiceParsed) return;
    setIsVoiceApplying(true);
    try {
      const res = await apiFetch<any>("/voice-sync/apply", {
        method: "POST",
        body: JSON.stringify({
          voterId: voter.id,
          transcript: voiceTranscript.trim(),
          ...voiceParsed,
        }),
      });
      const applied = res?.data;
      if (voiceParsed.classification) {
        setPoliticalLeaning(voiceParsed.classification);
      }
      if (voiceParsed.familyHead !== undefined) {
        await onToggleKutumbPramukh?.(voter.id, voiceParsed.familyHead);
        setKutumbPramukhState(Boolean(voiceParsed.familyHead));
        setKutumbSourceState(voiceParsed.familyHead ? "MANUAL" : null);
        setKutumbLockedState(Boolean(voiceParsed.familyHead));
      }
      if (voiceParsed.scheme && !welfareSchemes.includes(voiceParsed.scheme)) {
        setWelfareSchemes((prev) => [voiceParsed.scheme, ...prev]);
      }
      if (voiceParsed.employmentStatus) {
        setEmploymentStatus(voiceParsed.employmentStatus);
      }
      onVoterUpdated?.({
        id: voter.id,
        ...(voiceParsed.phone ? { mobile: voiceParsed.phone } : {}),
        ...(voiceParsed.classification ? { politicalLeaning: voiceParsed.classification } : {}),

        ...(voiceParsed.houseNo ? { houseNo: voiceParsed.houseNo } : {}),
        ...(voiceParsed.occupation ? { occupation: voiceParsed.occupation } : {}),
      });
      showToast(
        "success",
        ui("Voice Auto-Fill Applied"),
        applied?.ticketCreated
          ? "Saved profile fields and logged an Office & Issues ticket automatically."
          : "Voter profile updated from Voice Auto-Fill."
      );
      setIsVoiceModalOpen(false);
    } catch (err) {
      showToast(
        "error",
        ui("Apply Failed"),
        err instanceof Error ? err.message : "Could not save voice updates"
      );
    } finally {
      setIsVoiceApplying(false);
    }
  };

  // Local reactive profile attributes updated via modals
  const [photoUrlState, setPhotoUrlState] = useState(voter.photoUrl || "");
  const [coverImageState, setCoverImageState] = useState(voter.coverImage || "");
  const [alternatePhoneState, setAlternatePhoneState] = useState(
    voter.alternatePhone || "+91 94220 88123"
  );
  const [employmentStatus, setEmploymentStatus] = useState(
    voter.employmentStatus || "Self-Employed / Business Owner"
  );
  const [incomeTier, setIncomeTier] = useState(
    voter.incomeTier || "Middle Income Tier (MIG)"
  );
  const [welfareSchemes, setWelfareSchemes] = useState<string[]>(
    voter.schemeBeneficiary && voter.schemeBeneficiary.length > 0
      ? voter.schemeBeneficiary
      : [
          "Ladki Bahin Yojana",
          "Ayushman Bharat Golden Card",
          "PM Awas Yojana",
          "PM Mudra Loan Scheme",
        ]
  );

  useEffect(() => {
    setPhotoUrlState(voter.photoUrl || "");
    setCoverImageState(voter.coverImage || "");
    setAlternatePhoneState(voter.alternatePhone || "+91 94220 88123");
    setEmploymentStatus(voter.employmentStatus || "Self-Employed / Business Owner");
    setIncomeTier(voter.incomeTier || "Middle Income Tier (MIG)");
    setPoliticalLeaning(voter.politicalLeaning || "NEUTRAL");
    setKutumbPramukhState(Boolean(isKutumbPramukh ?? voter.familyHead));
    setKutumbSourceState(kutumbPramukhSource ?? null);
    setKutumbLockedState(Boolean(kutumbPramukhLocked));
    setWelfareSchemes(
      voter.schemeBeneficiary && voter.schemeBeneficiary.length > 0
        ? voter.schemeBeneficiary
        : [
            "Ladki Bahin Yojana",
            "Ayushman Bharat Golden Card",
            "PM Awas Yojana",
            "PM Mudra Loan Scheme",
          ]
    );
  }, [voter.id, voter.politicalLeaning, voter.familyHead, isKutumbPramukh, kutumbPramukhSource, kutumbPramukhLocked]);

  const savedFamily = familyId?.trim();
  const householdReady = Boolean(savedFamily && !householdLoading && !householdError && !householdNeedsRegrouping);
  const handleToggleKutumbPramukhSwitch = async () => {
    if (householdLoading || householdError || householdNeedsRegrouping) return;
    const nextValue = !kutumbPramukhState;
    setIsUpdatingKutumb(true);
    try {
      if (!IS_DEV_PREVIEW) {
        const response = await apiFetch<{ id: string; familyHead: boolean }>(
          `/voters/${encodeURIComponent(voter.id)}/kutumb-pramukh`,
          {
            method: "PATCH",
            body: JSON.stringify({
              isKutumbPramukh: nextValue, lockOverride: nextValue, expectedFamilyId: savedFamily ?? null,
            }),
          },
        );
        if (!response.success || response.data?.id !== voter.id || response.data.familyHead !== nextValue) {
          throw new Error("The server did not confirm the household head update.");
        }
      }
      await onToggleKutumbPramukh?.(voter.id, nextValue);
      setKutumbPramukhState(nextValue);
      setKutumbSourceState(nextValue ? "MANUAL" : null);
      setKutumbLockedState(nextValue);

      showToast(
        "success",
        nextValue ? "Marked as Household Head" : "Household Head Removed",
        nextValue
          ? "Voter marked as Household Head (Kutumb Pramukh) & locked."
          : "Household Head assignment released.",
      );
    } catch (error) {
      showToast("error", ui("Household Head Update Failed"), error instanceof Error ? error.message : "Unable to update the household head.");
    } finally {
      setIsUpdatingKutumb(false);
    }
  };

  const handleBulkApplyFamilySentiment = async () => {
    if (!householdReady || !savedFamily || !familyMembers || familyMembers.length < 2) {
      showToast("warning", ui("No saved household"), ui("Group this booth before applying a family sentiment."));
      return;
    }
    setIsApplyingFamilySentiment(true);
    try {
      let memberIds = familyMembers.map((m) => m.id);
      if (!IS_DEV_PREVIEW) {
        const { data } = await apiFetch<{ familyId: string; memberIds: string[]; updatedCount: number }>(
          `/households/${encodeURIComponent(savedFamily)}/sentiment`, {
            method: "PATCH",
            body: JSON.stringify({ classification: bulkFamilySentiment, voterId: voter.id }),
          },
        );
        if (data.familyId !== savedFamily || !data.memberIds.includes(voter.id) ||
          data.updatedCount !== data.memberIds.length) {
          throw new Error("Household membership changed. Reopen this profile to refresh it.");
        }
        memberIds = data.memberIds;
      }
      await onApplyFamilySentiment?.(savedFamily, bulkFamilySentiment, memberIds);
      setPoliticalLeaning(bulkFamilySentiment);
      showToast("success", ui("Family Sentiment Updated"),
        ui("Applied") + " " + String(bulkFamilySentiment.replace(/_/g, " ")) + " " + ui("to") + " " + String(memberIds.length) + " " + ui("household members."));
    } catch (error) {
      showToast("error", ui("Family Sentiment Update Failed"),
        error instanceof Error ? error.message : "Unable to update the household.");
    } finally {
      setIsApplyingFamilySentiment(false);
    }
  };
  const [localCommunityGroups, setLocalCommunityGroups] = useState<string[]>([]);
  const [residencyLabel, setResidencyLabel] = useState(
    voter.isDeceased
      ? "Deceased"
      : voter.isOutside
      ? "Shifted / Outside Constituency"
      : "Living at Address"
  );
  const [surveyRecords, setSurveyRecords] = useState([
    {
      surveyor: "Ganesh Patil (Karyakarta #104)",
      status: "COMPLETED",
      date: "2024-04-10",
      grievance: "Morning water pressure problem in 4th floor flats",
      opinion: "Highly positive due to work on Kothrud flyover and streetlights",
      likelihood: "Definite (10/10)",
      note: "Whole family confirmed support. Requested candidate to attend society festival.",
    },
    {
      surveyor: "Pooja Jadhav (Karyakarta #109)",
      status: "COMPLETED",
      date: "2024-02-14",
      grievance: "Need pedestrian crossing near Navbharat School",
      opinion: "Favorable",
      likelihood: "Definite (9/10)",
      note: "Follow-up required on pedestrian crossing request.",
    },
  ]);
  const [voterTickets, setVoterTickets] = useState<VoterTicketItem[]>([
    {
      id: "TKT-8491",
      category: "Water Supply",
      priority: "HIGH",
      assignedTo: "PMC Water Engineering Team",
      description: "Low water pressure reported during 6:00 AM - 8:00 AM supply slot.",
      status: "RESOLVED",
      createdAt: "2024-03-22",
      resolution: "PMC water engineering team inspected line 3; valve adjusted on 26 March 2024.",
    },
    {
      id: "TKT-9204",
      category: "Roads & Infrastructure",
      priority: "MEDIUM",
      assignedTo: "PMC Traffic Department",
      description: "Speed breaker requested near Ideal Colony Gate 2 for school pedestrian safety.",
      status: "IN_PROGRESS",
      createdAt: "2024-04-05",
      resolution: "Submitted to PMC Traffic Department. Work order scheduled for next budget cycle.",
    },
  ]);
  const [dynamicTimelineItems, setDynamicTimelineItems] = useState<
    {
      id: string;
      title: string;
      tag: "SLIP" | "SURVEY" | "TICKET" | "NOTE";
      timestamp: string;
      description: string;
      actor: string;
      dotColor: string;
    }[]
  >([]);

  // LPIANE Modal states
  const [isConfirmVoteOpen, setIsConfirmVoteOpen] = useState(false);
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("Wrong EPIC identity verified at booth");
  const [correctionCustomNote, setCorrectionCustomNote] = useState("");

  // Helpers
  const handleCopy = (text: string, label: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      showToast("info", ui("Copied"), String(label) + " " + ui("copied to clipboard!"));
    }
  };

  const scrollToSection = (id: string, tabName: string) => {
    setActiveTab(tabName);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleConfirmVote = () => {
    const timeStr =
      new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) +
      ", " +
      new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    if (onToggleTurnout) {
      onToggleTurnout(voter.id, timeStr);
    }
    showToast("success", ui("Turnout Recorded"), String(voter.fullName) + " " + ui("has been marked as VOTED."));
    setIsConfirmVoteOpen(false);
  };

  const handleExecuteCorrection = () => {
    const finalReason = correctionCustomNote.trim()
      ? `${correctionReason} — ${correctionCustomNote.trim()}`
      : correctionReason;
    if (onToggleTurnout) {
      onToggleTurnout(voter.id, undefined, finalReason);
    }
    showToast("warning", ui("Status Corrected"), ui("Reverted turnout status for") + " " + String(voter.fullName) + ".");
    setIsCorrectionOpen(false);
    setCorrectionCustomNote("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
    showToast("info", ui("Tag Removed"), ui("Removed \"") + String(tagToRemove) + ui("\" tag."));
  };

  const handleAddTag = () => {
    if (newTagInput.trim() && !tags.includes(newTagInput.trim())) {
      setTags((prev) => [...prev, newTagInput.trim()]);
      setNewTagInput("");
      setIsAddingTag(false);
      showToast("success", ui("Tag Added"), ui("Added tag \"") + String(newTagInput.trim()) + "\".");
    }
  };

  // Safe fallback voter properties
  const initials = voter.fullName
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "PS";

  const primaryPhone = voter.mobile || "+91 97654 32110";
  const alternatePhone = alternatePhoneState;
  const emailAddr = voter.email || "rajesh.verma@example.com";
  const boothNumber = voter.boothNumber || 107;
  const partNumber = voter.partNo || 325;
  const serialNumber = voter.serialNo || 3;
  const constituencyName = voter.constituency || "Pune";
  const constituencyNo = voter.constituencyNo || "34";
  const pollingStation = voter.pollingStation || "Navin Marathi Shala, Shanipar";

  const handleSaveEditSection = async (payload: EditVoterSectionPayload) => {
    const nowLabel = new Date().toLocaleString("en-IN");
    const actorName =
      portalMode === "KARYAKARTA" ? "Booth Karyakarta" : "Candidate Admin (Anand Shinde)";
    const sourceCat = portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL";

    const syncVoterPatchToApi = (body: Record<string, unknown>) => {
      if (portalMode === "KARYAKARTA") return;
      apiFetch(`/voters/${voter.id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }).catch(() => undefined);
    };

    if (payload.section === "hero_profile") {
      const v = payload.values;
      if (portalMode !== "KARYAKARTA" && !IS_DEV_PREVIEW) {
        try {
          await apiFetch(`/voters/${voter.id}`, { method: "PATCH", body: JSON.stringify({
            name: v.fullName, age: v.age, gender: v.gender, phone: v.mobile,
            photoUrl: v.photoUrl || null, coverImage: v.coverImage || null,
          }) });
        } catch (error) {
          showToast("error", ui("Profile update failed"), error instanceof Error ? error.message : "Try again.");
          return;
        }
      }
      setPhotoUrlState(v.photoUrl || "");
      setCoverImageState(v.coverImage || "");
      onVoterUpdated?.({
        id: voter.id,
        photoUrl: v.photoUrl,
        coverImage: v.coverImage,
        fullName: v.fullName,
        age: v.age,
        gender: v.gender,
        mobile: v.mobile,
      });
      setDynamicTimelineItems((prev) => [
        {
          id: `tl-hero-${Date.now()}`,
          title: "Profile Media & Summary Updated",
          tag: "NOTE",
          timestamp: nowLabel,
          description: `Updated hero profile details for ${v.fullName}${
            v.photoUrl ? " (photo updated)" : ""
          }${v.coverImage ? " (cover banner updated)" : ""}.`,
          actor: actorName,
          dotColor: "bg-blue-600",
        },
        ...prev,
      ]);
      appendCandidateAuditEvent({
        module: "Total Voters",
        action: "UPDATE_VOTER_HERO_PROFILE",
        operationDescription: `Updated Hero Profile/Media for ${v.fullName} (${voter.epicNumber})`,
        relatedRecord: `Voter #${voter.epicNumber} (${v.fullName})`,
        auditType: "VOTER_PROFILE_SURVEY",
        sourceCategory: sourceCat,
        beforeAfter: [
          { field: "Full Name", before: voter.fullName, after: v.fullName },
          { field: "Mobile", before: voter.mobile || "N/A", after: v.mobile },
        ],
        details: `Updated hero profile photo, cover theme, and personal summary for ${v.fullName}.`,
        feedTag: "SURVEY",
        feedLocation: `Booth #${boothNumber}`,
      });
      showToast("success", ui("Profile Updated"), ui("Updated profile photo, cover, and summary for") + " " + String(v.fullName) + ".");
      return;
    }

    if (payload.section === "roll_details") {
      const v = payload.values;
      onVoterUpdated?.({
        id: voter.id,
        fullName: v.fullName,
        epicNumber: v.epicNumber,
        partNo: v.partNo,
        serialNo: v.serialNo,
        houseNo: v.houseNo,
        prabhaag: v.prabhaag,
        assemblySegment: v.assemblySegment,
        address: v.address,
      });
      syncVoterPatchToApi({
        name: v.fullName,
        epicId: v.epicNumber,
        electoralPart: String(v.partNo),
        serialNumber: v.serialNo,
        houseNo: v.houseNo,
        prabhaag: v.prabhaag,
        address: v.address,
      });
      setDynamicTimelineItems((prev) => [
        {
          id: `tl-roll-${Date.now()}`,
          title: "Electoral Roll & Address Updated",
          tag: "NOTE",
          timestamp: nowLabel,
          description: `Updated roll info (EPIC ${v.epicNumber}, Part ${v.partNo}, Sr #${v.serialNo}) and residence address.`,
          actor: actorName,
          dotColor: "bg-blue-600",
        },
        ...prev,
      ]);
      appendCandidateAuditEvent({
        module: "Total Voters",
        action: "UPDATE_VOTER_ROLL_DETAILS",
        operationDescription: `Edited Roll & Address Info for ${v.fullName} (${v.epicNumber})`,
        relatedRecord: `Voter #${v.epicNumber} (${v.fullName})`,
        auditType: "VOTER_PROFILE_SURVEY",
        sourceCategory: sourceCat,
        beforeAfter: [
          { field: "EPIC Number", before: voter.epicNumber, after: v.epicNumber },
          { field: "Address", before: voter.address || "N/A", after: v.address },
        ],
        details: `Updated ECI roll metadata & address details for ${v.fullName}.`,
        feedTag: "SURVEY",
        feedLocation: `Booth #${boothNumber}`,
      });
      showToast("success", ui("Roll Details Updated"), ui("Saved electoral roll & address details for") + " " + String(v.fullName) + ".");
      return;
    }

    if (payload.section === "personal_info") {
      const v = payload.values;
      setAlternatePhoneState(v.alternateContact);
      onVoterUpdated?.({
        id: voter.id,
        fullName: v.fullName,
        relativeName: v.relativeName,
        gender: v.gender,
        bloodGroup: v.bloodGroup,
        dob: v.dob,
        age: v.age,
        mobile: v.mobile,
        alternatePhone: v.alternateContact,
        email: v.email,
        qualification: v.qualification,
        caste: v.caste,
      });
      syncVoterPatchToApi({
        name: v.fullName,
        relativeName: v.relativeName,
        gender: v.gender,
        dob: v.dob,
        age: v.age,
        phone: v.mobile,
        email: v.email || "",
        qualification: v.qualification,
        caste: v.caste,
      });
      setDynamicTimelineItems((prev) => [
        {
          id: `tl-personal-${Date.now()}`,
          title: "Basic & Personal Identification Updated",
          tag: "NOTE",
          timestamp: nowLabel,
          description: `Updated personal identification, contacts, qualification (${v.qualification}), and caste cluster (${v.caste}).`,
          actor: actorName,
          dotColor: "bg-blue-600",
        },
        ...prev,
      ]);
      appendCandidateAuditEvent({
        module: "Total Voters",
        action: "UPDATE_VOTER_PERSONAL_INFO",
        operationDescription: `Edited Personal Identification for ${v.fullName} (${voter.epicNumber})`,
        relatedRecord: `Voter #${voter.epicNumber} (${v.fullName})`,
        auditType: "VOTER_PROFILE_SURVEY",
        sourceCategory: sourceCat,
        beforeAfter: [
          { field: "Full Name", before: voter.fullName, after: v.fullName },
          { field: "Mobile", before: voter.mobile || "N/A", after: v.mobile },
          { field: "Qualification", before: voter.qualification || "N/A", after: v.qualification },
        ],
        details: `Updated basic & personal identification attributes for ${v.fullName}.`,
        feedTag: "SURVEY",
        feedLocation: `Booth #${boothNumber}`,
      });
      showToast("success", ui("Information Updated"), ui("Saved basic & personal identification for") + " " + String(v.fullName) + ".");
      return;
    }

    // payload.section === "occupation_welfare"
    const v = payload.values;
    setEmploymentStatus(v.employmentStatus);
    setIncomeTier(v.incomeTier);
    setWelfareSchemes(v.welfareSchemes);
    onVoterUpdated?.({
      id: voter.id,
      occupation: v.occupation,
      employmentStatus: v.employmentStatus,
      incomeTier: v.incomeTier,
      schemeBeneficiary: v.welfareSchemes,
    });
    syncVoterPatchToApi({
      occupation: v.occupation,
      scheme: v.welfareSchemes.join(", "),
    });
    setDynamicTimelineItems((prev) => [
      {
        id: `tl-occ-${Date.now()}`,
        title: "Occupation & Welfare Profile Updated",
        tag: "NOTE",
        timestamp: nowLabel,
        description: `Updated occupation (${v.occupation}), employment (${v.employmentStatus}), income tier (${v.incomeTier}), and ${v.welfareSchemes.length} welfare scheme(s).`,
        actor: actorName,
        dotColor: "bg-teal-600",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Total Voters",
      action: "UPDATE_VOTER_OCCUPATION_WELFARE",
      operationDescription: `Edited Occupation & Welfare Profile for ${voter.fullName} (${voter.epicNumber})`,
      relatedRecord: `Voter #${voter.epicNumber} (${voter.fullName})`,
      auditType: "VOTER_PROFILE_SURVEY",
      sourceCategory: sourceCat,
      beforeAfter: [
        { field: "Occupation", before: voter.occupation || "N/A", after: v.occupation },
        { field: "Income Tier", before: incomeTier, after: v.incomeTier },
      ],
      details: `Updated socio-economic occupation & welfare schemes for ${voter.fullName}.`,
      feedTag: "SURVEY",
      feedLocation: `Booth #${boothNumber}`,
    });
    showToast("success", ui("Occupation & Welfare Updated"), ui("Saved socio-economic and scheme details for") + " " + String(voter.fullName) + ".");
  };

  const handleCreateTicket = (ticket: VoterTicketItem) => {
    setVoterTickets((prev) => [ticket, ...prev]);
    apiFetch("/tickets", {
      method: "POST",
      body: JSON.stringify({
        visitorName: voter.fullName,
        visitorPhone: primaryPhone,
        voterEpic: voter.epicNumber,
        category: ticket.category,
        priority: ticket.priority,
        assignedTo: ticket.assignedTo,
        description: ticket.description,
      }),
    }).catch(() => undefined);

    setDynamicTimelineItems((prev) => [
      {
        id: `tl-tkt-${Date.now()}`,
        title: `Grievance Ticket Created (${ticket.id} - ${ticket.category})`,
        tag: "TICKET",
        timestamp: new Date().toLocaleString("en-IN"),
        description: `${ticket.description} (Assigned to ${ticket.assignedTo})`,
        actor: portalMode === "KARYAKARTA" ? "Booth Karyakarta" : "Candidate Admin (Anand Shinde)",
        dotColor: "bg-rose-600",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Office & Issues",
      action: "CREATE_VOTER_TICKET",
      operationDescription: `Logged Grievance ${ticket.id} (${ticket.category}) from Voter Profile`,
      relatedRecord: `${ticket.id} (${voter.fullName})`,
      auditType: "OFFICE_GRIEVANCE",
      sourceCategory: portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      details: `${ticket.priority} priority ${ticket.category} ticket assigned to ${ticket.assignedTo}: ${ticket.description}`,
      feedTag: "OFFICE",
      feedLocation: `Booth #${boothNumber}`,
    });
    showToast("success", ui("Ticket Created"), ui("Grievance") + " " + String(ticket.id) + " (" + String(ticket.category) + ui(") logged."));
  };

  const handleSaveOperationalNote = (noteText: string) => {
    setDynamicTimelineItems((prev) => [
      {
        id: `tl-note-${Date.now()}`,
        title: "Operational Field Note Added",
        tag: "NOTE",
        timestamp: new Date().toLocaleString("en-IN"),
        description: noteText,
        actor: portalMode === "KARYAKARTA" ? "Booth Karyakarta" : "Candidate Admin (Anand Shinde)",
        dotColor: "bg-pink-600",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Total Voters",
      action: "ADD_VOTER_NOTE",
      operationDescription: `Added operational field note for ${voter.fullName} (${voter.epicNumber})`,
      relatedRecord: `Voter #${voter.epicNumber}`,
      auditType: "VOTER_PROFILE_SURVEY",
      sourceCategory: portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      details: noteText,
      feedTag: "SURVEY",
      feedLocation: `Booth #${boothNumber}`,
    });
    showToast("success", ui("Note Saved"), ui("Operational note appended to") + " " + String(voter.fullName) + ui("'s timeline."));
  };

  const handleSubmitConductSurvey = (sub: ConductSurveySubmission) => {
    setPoliticalLeaning(sub.politicalLeaning);
    setEmploymentStatus(sub.employmentStatus);
    setIncomeTier(sub.incomeTier);
    setWelfareSchemes(sub.welfareSchemes);
    setLocalCommunityGroups(sub.communityGroups);
    setResidencyLabel(sub.residencyStatus);

    const isOutsideNext = sub.residencyStatus.toLowerCase().includes("outside");
    const isDeceasedNext = sub.residencyStatus.toLowerCase().includes("deceased");

    onVoterUpdated?.({
      id: voter.id,
      mobile: sub.mobile,
      occupation: sub.primaryOccupation,
      schemeBeneficiary: sub.welfareSchemes,
      politicalLeaning: sub.politicalLeaning,
      isOutside: isOutsideNext,
      isDeceased: isDeceasedNext,
    });

    setSurveyRecords((prev) => [
      {
        surveyor: sub.surveyorName,
        status: sub.saveOfflineOnly ? "OFFLINE QUEUED" : "COMPLETED",
        date: new Date().toISOString().slice(0, 10),
        grievance: sub.needsSchemeHelp
          ? `Requested scheme assistance (${sub.welfareSchemes.join(", ") || "General"})`
          : `Income: ${sub.incomeTier} • Residency: ${sub.residencyStatus}`,
        opinion: sub.politicalOrientationLabel,
        likelihood: `${sub.confirmedFamilyVotes} Confirmed Family Vote(s)${
          sub.estimatedVoteInfluenceCount !== undefined
            ? ` • Est. Influence: ${sub.estimatedVoteInfluenceCount}`
            : ""
        }`,
        note: [
          `Survey ${sub.surveyId} • GPS ${sub.gpsTag}`,
          sub.psychologyNote ? `Note: ${sub.psychologyNote}` : null,
        ]
          .filter(Boolean)
          .join(" • "),
      },
      ...prev,
    ]);

    setDynamicTimelineItems((prev) => [
      {
        id: `tl-sur-${Date.now()}`,
        title: `Field Survey ${sub.surveyId} (${sub.politicalOrientationLabel})`,
        tag: "SURVEY",
        timestamp: sub.timestamp,
        description: `Recorded ${sub.confirmedFamilyVotes} confirmed family vote(s)${
          sub.estimatedVoteInfluenceCount !== undefined
            ? `, est. vote influence: ${sub.estimatedVoteInfluenceCount}`
            : ""
        }, ${sub.primaryOccupation}, ${sub.welfareSchemes.length} welfare scheme(s).${
          sub.psychologyNote ? ` Note: ${sub.psychologyNote}` : ""
        }`,
        actor: sub.surveyorName,
        dotColor: "bg-purple-600",
      },
      ...prev,
    ]);

    const unsynced = sub.saveOfflineOnly || portalMode === "KARYAKARTA";
    appendCandidateAuditEvent({
      module: "Total Voters",
      action: "SUBMIT_CONDUCT_SURVEY",
      operationDescription: `Conducted voter survey ${sub.surveyId} for ${voter.fullName} (${sub.politicalOrientationLabel})`,
      relatedRecord: `Voter #${voter.epicNumber} (${voter.fullName})`,
      auditType: "VOTER_PROFILE_SURVEY",
      sourceCategory: unsynced ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      isKaryakartaAppUnsynced: unsynced,
      beforeAfter: [
        { field: "Political Orientation", before: voter.politicalLeaning, after: sub.politicalOrientationLabel },
        { field: "Residency Status", before: residencyLabel, after: sub.residencyStatus },
      ],
      details: `Survey ${sub.surveyId} saved ${sub.saveOfflineOnly ? "offline (pending sync)" : "to master DB"}${
        sub.estimatedVoteInfluenceCount !== undefined
          ? ` • Influence: ${sub.estimatedVoteInfluenceCount}`
          : ""
      }${sub.psychologyNote ? ` • Note recorded` : ""}.`,
      feedTag: "SURVEY",
      feedLocation: `Booth #${boothNumber}`,
    });

    showToast(
      sub.saveOfflineOnly ? "warning" : "success",
      sub.saveOfflineOnly ? "Saved Offline (Pending Sync)" : "Survey Synced to Master DB",
      ui("Survey") + " " + String(sub.surveyId) + " " + ui("recorded for") + " " + String(voter.fullName) + "."
    );
  };

  const recordSlipDispatchCount = async (
    targets: SlipFamilyTarget[],
    channel: "WHATSAPP_DIGITAL" | "THERMAL_58MM",
    status: "DELIVERED" | "PRINTED"
  ) => {
    const ids = targets.map((t) => t.id).filter(Boolean);
    if (ids.length === 0) return;

    try {
      if (ids.length > 1) {
        await apiFetch("/slips/dispatch-bulk", {
          method: "POST",
          body: JSON.stringify({ voterIds: ids, channel, status }),
        });
      } else {
        await apiFetch("/slips/dispatch", {
          method: "POST",
          body: JSON.stringify({ voterId: ids[0], channel, status }),
        });
      }
    } catch {
      // Offline / mock fallback remains functional
    }
  };

  const handleSlipWhatsAppSend = async (
    option: WhatsAppSlipOption,
    targets: SlipFamilyTarget[],
    payload: { textMessage?: string; imageDataUrl?: string }
  ) => {
    const dispatchCount = targets.length;
    await recordSlipDispatchCount(targets, "WHATSAPP_DIGITAL", "DELIVERED");

    const digits = (primaryPhone || "").replace(/[^0-9]/g, "");
    const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;

    if (typeof window !== "undefined") {
      if ((option === "IMAGE" || option === "TEXT_IMAGE") && payload.imageDataUrl) {
        const file = await dataUrlToFile(
          payload.imageDataUrl,
          `voter-slip-${voter.epicNumber}.png`
        );
        const nav = navigator as Navigator & {
          canShare?: (data?: ShareData) => boolean;
        };
        if (file && nav.share && nav.canShare?.({ files: [file] })) {
          try {
            await nav.share({
              files: [file],
              title: `Voter Slip - ${voter.fullName}`,
              text: payload.textMessage,
            });
          } catch {
            triggerDataUrlDownload(
              payload.imageDataUrl,
              `voter-slip-${voter.epicNumber}.png`
            );
          }
        } else {
          triggerDataUrlDownload(
            payload.imageDataUrl,
            `voter-slip-${voter.epicNumber}.png`
          );
          if (normalizedPhone) {
            const textParam = payload.textMessage
              ? `?text=${encodeURIComponent(payload.textMessage)}`
              : "";
            window.open(`https://wa.me/${normalizedPhone}${textParam}`, "_blank");
          }
        }
      } else if (payload.textMessage && normalizedPhone) {
        window.open(
          `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(payload.textMessage)}`,
          "_blank"
        );
      }
    }

    const modeLabel =
      option === "FAMILY"
        ? `Family Slip Generation (${dispatchCount} members)`
        : option === "TEXT"
        ? "Text Slip Generation"
        : option === "IMAGE"
        ? "Image Slip Generation"
        : "Text & Image Slip Generation";

    setDynamicTimelineItems((prev) => [
      {
        id: `tl-slip-${Date.now()}`,
        title: `WhatsApp Voter Slip Sent (${modeLabel})`,
        tag: "SLIP",
        timestamp: new Date().toLocaleString("en-IN"),
        description: `${modeLabel} sent to ${primaryPhone}. Slips distributed count incremented by +${dispatchCount}.`,
        actor:
          portalMode === "KARYAKARTA"
            ? "Karyakarta WhatsApp Dispatch"
            : "WhatsApp Campaign Dispatch",
        dotColor: "bg-emerald-600",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Total Voters",
      action: "SEND_VOTER_SLIP_WHATSAPP",
      operationDescription: `Sent ${modeLabel} on WhatsApp for ${voter.fullName} (${primaryPhone})`,
      relatedRecord: `EPIC ${voter.epicNumber} • +${dispatchCount} slip(s)`,
      auditType: "VOTER_SLIP_WHATSAPP",
      sourceCategory:
        portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      details: `${modeLabel} delivered to ${primaryPhone}. Distributed count +${dispatchCount}.`,
      feedTag: "SLIP",
      feedLocation: `Booth #${boothNumber}`,
    });
    showToast(
      "success",
      ui("Slip Sent on WhatsApp"),
      String(modeLabel) + " " + ui("delivered (+") + String(dispatchCount) + " " + ui("slip") + String(dispatchCount > 1 ? "s" : "") + " " + ui("counted).")
    );
    setIsSlipPreviewOpen(false);
  };

  const handlePrintVoterSlip = async (
    option: PrintSlipOption,
    targets: SlipFamilyTarget[]
  ) => {
    const printCount = targets.length;
    await recordSlipDispatchCount(targets, "THERMAL_58MM", "PRINTED");
    if (typeof window !== "undefined") {
      window.print();
    }

    const modeLabel =
      option === "FAMILY"
        ? `Print Family Slips (${printCount} members)`
        : "Print Individual Slip";

    setDynamicTimelineItems((prev) => [
      {
        id: `tl-print-${Date.now()}`,
        title: `Voter Slip Printed (${modeLabel})`,
        tag: "SLIP",
        timestamp: new Date().toLocaleString("en-IN"),
        description: `${modeLabel} for Booth #${boothNumber} (+${printCount} slip(s)).`,
        actor:
          portalMode === "KARYAKARTA"
            ? "Karyakarta Slip Print"
            : "Candidate Portal Print",
        dotColor: "bg-blue-600",
      },
      ...prev,
    ]);
    appendCandidateAuditEvent({
      module: "Total Voters",
      action: "PRINT_VOTER_SLIP",
      operationDescription: `${modeLabel} for ${voter.fullName}`,
      relatedRecord: `EPIC ${voter.epicNumber} • +${printCount} slip(s)`,
      auditType: "VOTER_SLIP_WHATSAPP",
      sourceCategory:
        portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      details: `${modeLabel} printed from Central Voter Profile.`,
      feedTag: "SLIP",
      feedLocation: `Booth #${boothNumber}`,
    });
    showToast(
      "success",
      ui("Printing Voter Slip"),
      String(modeLabel) + " " + ui("prepared (+") + String(printCount) + " " + ui("slip") + String(printCount > 1 ? "s" : "") + " " + ui("recorded).")
    );
    setIsSlipPreviewOpen(false);
  };

  return (
    <div id="voter-profile-root" className="space-y-6 animate-fade-in pb-20 text-slate-900 dark:text-slate-100 max-w-7xl mx-auto">
      {/* ===================================================================== */}
      {/* TOP HEADER / ACTION BAR                                               */}
      {/* ===================================================================== */}
      <div className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B101A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 -mx-4 px-4 py-3 sm:-mx-6 sm:px-6 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        {/* Left: Back button & Voter Name */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel || (portalMode === "KARYAKARTA" ? "Back to Voters" : "Back to Total Voters")}</span>
          </button>
          <div className="hidden md:flex items-center gap-2 border-l border-slate-200 dark:border-slate-800 pl-3">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
              {voter.fullName}
            </span>
          </div>
        </div>

        {/* Middle: Anchor Navigation Tabs */}
        <div className="hidden lg:flex items-center gap-1 bg-slate-100 dark:bg-slate-800/60 p-1 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
          {[
            { id: "sec-hero", label: "Overview" },
            { id: "sec-actions", label: "Actions" },
            { id: "sec-personal", label: "Personal" },
            { id: "sec-address", label: "Address" },
            { id: "sec-election", label: "Election" },
            { id: "sec-occupation", label: "Occupation" },
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => scrollToSection(tab.id, tab.label)}
              className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                activeTab === tab.label
                  ? "bg-white dark:bg-slate-900 text-[#1D61E0] dark:text-blue-400 shadow-2xs font-black"
                  : "hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {ui(tab.label)}
            </button>
          ))}
        </div>

        {/* Right: Quick Operational Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`tel:${primaryPhone}`}
            className="p-2 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition shadow-2xs"
            title={ui("Call Voter directly")}
          >
            <Phone className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={() => showToast("info", ui("WhatsApp Web"), ui("Opening WhatsApp chat with") + " " + String(primaryPhone) + "...")}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
            title={ui("Quick message")}
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
          </button>

          {/* Turnout Quick Toggle */}
          {!voter.hasVoted ? (
            <button
              onClick={() => setIsConfirmVoteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
            >
              <Vote className="w-3.5 h-3.5" />
              <span>{ui("Mark as Voted")}</span>
            </button>
          ) : (
            <button
              onClick={() => setIsCorrectionOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{ui("Voted")}</span>
            </button>
          )}

          <button
            onClick={() => showToast("info", ui("Print Slip"), ui("Preparing 80mm thermal voter slip for") + " " + String(voter.fullName) + "...")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white shadow-xs transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{ui("Print Slip")}</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* HERO BANNER CARD (Dark Navy Gradient #0B1220 Aesthetic)                */}
      {/* ===================================================================== */}
      <div
        id="sec-hero"
        className="rounded-3xl p-6 sm:p-7 text-white shadow-xl border border-slate-800 relative overflow-hidden"
        style={
          coverImageState
            ? coverImageState.startsWith("linear-gradient") || coverImageState.startsWith("radial-gradient")
              ? { background: coverImageState }
              : {
                  backgroundImage: `linear-gradient(135deg, rgba(7,11,20,0.72), rgba(15,23,42,0.78)), url(${coverImageState})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
            : { background: DEFAULT_HERO_COVER_GRADIENT }
        }
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          {/* Left: Avatar & Identity Details */}
          <div className="flex items-start sm:items-center gap-5">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-slate-700/80 overflow-hidden flex flex-col items-center justify-center shadow-lg">
                {photoUrlState ? (
                  <img
                    src={photoUrlState}
                    alt={voter.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-1 flex flex-col items-center justify-center">
                    <span className="text-xl font-black text-amber-400 tracking-wider">{initials}</span>
                    <span className="text-[9px] uppercase font-bold text-slate-400 tracking-widest mt-0.5">{ui("ROLL PHOTO")}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveEditSection("hero_profile")}
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-md cursor-pointer border border-white/20"
                title={ui("Edit Profile Photo, Cover & Personal Info")}
                aria-label={ui("Edit Profile Photo, Cover & Personal Info")}
              >
                <Edit3 className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">{voter.fullName}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-blue-900/60 text-blue-300 border border-blue-500/40">
                  {politicalLeaning.replace("_", " ")}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {ui("Verified Roll")}
                </span>
              </div>

              {/* Action pill below name */}
              <div className="pt-0.5">
                {!voter.hasVoted ? (
                  <button
                    onClick={() => setIsConfirmVoteOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-emerald-900/60 hover:bg-emerald-800/80 text-emerald-300 border border-emerald-500/40 transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{ui("Mark as Voted")}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    <Check className="w-3.5 h-3.5" />
                    <span>{ui("Turnout Recorded")}</span>
                  </span>
                )}
              </div>

              {/* Subtitle metadata */}
              <div className="flex items-center gap-2 text-xs text-slate-300 font-medium flex-wrap pt-1">
                <span className="font-mono font-bold text-amber-300 flex items-center gap-1">
                  {ui("EPIC:")} {voter.epicNumber}
                  <button
                    onClick={() => handleCopy(voter.epicNumber, "EPIC Number")}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </span>
                <span>•</span>
                <span>{ui("Part:")} {partNumber}</span>
                <span>•</span>
                <span>{ui("Serial: #")}{serialNumber}</span>
                <span>•</span>
                <span>{voter.age} {ui("Yrs")}</span>
                <span>•</span>
                <span className="uppercase">{voter.gender}</span>
                <span>•</span>
                <span className="font-mono flex items-center gap-1">
                  {ui("Mob:")} {primaryPhone}
                  <button
                    onClick={() => handleCopy(primaryPhone, "Mobile Number")}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </span>
              </div>
            </div>
          </div>

          {/* Right: Quick Booth & Turnout Status Panel */}
          <div className="w-full lg:w-72 bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-white/10 space-y-2.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-medium">{ui("Assigned Booth:")}</span>
              <span className="px-2 py-0.5 rounded-lg font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 font-mono">
                {ui("Booth #")}{boothNumber}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-medium">{ui("Constituency:")}</span>
              <span className="font-semibold text-slate-200">{constituencyNo} - {constituencyName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 font-medium">{ui("Slip Status:")}</span>
              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-blue-600/40 text-blue-200 border border-blue-400/30">
                {voter.voterSlipStatus || ui("PRINTED")}
              </span>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-white/10">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <Vote className="w-3 h-3 text-emerald-400" />
                {ui("Polling Turnout:")}
              </span>
              <button
                onClick={() => (!voter.hasVoted ? setIsConfirmVoteOpen(true) : setIsCorrectionOpen(true))}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition shadow-2xs"
              >
                {voter.hasVoted ? ui("Recorded ✓") : ui("Mark as Voted")}
              </button>
            </div>
            <div className="flex justify-between items-center pt-1 border-t border-white/10">
              <span className="text-slate-400 font-medium">{ui("Quick Flags:")}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsStarFlagged((p) => !p)}
                  className={`p-1 rounded-md transition cursor-pointer ${
                    isStarFlagged ? "text-amber-400 bg-amber-400/20" : "text-slate-500 hover:text-slate-300"
                  }`}
                  title={ui("Toggle Favorite / Star")}
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsVerifiedFlagged((p) => !p)}
                  className={`p-1 rounded-md transition cursor-pointer ${
                    isVerifiedFlagged ? "text-emerald-400 bg-emerald-400/20" : "text-slate-500 hover:text-slate-300"
                  }`}
                  title={ui("Toggle Verified Check")}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsHeartFlagged((p) => !p)}
                  className={`p-1 rounded-md transition cursor-pointer ${
                    isHeartFlagged ? "text-rose-400 bg-rose-400/20" : "text-slate-500 hover:text-slate-300"
                  }`}
                  title={ui("Toggle Priority")}
                >
                  <Heart className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* HOUSEHOLD HEAD CHECKBOX & LINKED FAMILY LIST                          */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-amber-200/90 dark:border-amber-900/50 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Star className={`w-5 h-5 ${kutumbPramukhState ? "fill-amber-500 text-amber-500" : ""}`} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-slate-900 dark:text-white text-sm sm:text-base">
                    {ui("Kutumb Pramukh (Family Decision Maker)")}
                  </h3>
                  {kutumbPramukhState && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        kutumbSourceState === "MANUAL"
                          ? "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                          : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      }`}
                    >
                      {kutumbSourceState === "MANUAL" ? (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>{ui("Manual: Marked by Karyakarta")}</span>
                        </>
                      ) : (
                        <span>
                          {ui("Auto-selected Kutumb Pramukh (")}{familyMembers?.length ?? 1} {ui("members)")}
                        </span>
                      )}
                    </span>
                  )}
                  {kutumbLockedState && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      <Lock className="w-2.5 h-2.5" />
                      <span>{ui("Override Locked")}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {householdLoading ? ui("Loading household members…")
                    : householdError ? ui("Unable to verify household membership. Reopen this profile to retry.")
                    : householdNeedsRegrouping ? ui("This household needs regrouping before it can be updated.")
                    : !savedFamily ? ui("No saved household. The head switch applies only to this voter.")
                    : kutumbLockedState ? ui("Manual head selection is protected during auto-grouping.")
                    : ui("Grouped by booth, address, surname and available house number.")}
                </p>
              </div>
            </div>

            {/* Explicit Household Head Checkbox */}
            <label className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 shrink-0 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={kutumbPramukhState}
                disabled={isUpdatingKutumb || isApplyingFamilySentiment || householdLoading || householdError || householdNeedsRegrouping}
                onChange={handleToggleKutumbPramukhSwitch}
                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
              />
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                {ui("Household Head (Kutumb Pramukh)")}
              </span>
            </label>
          </div>

          {/* Linked Family List & Bulk Family Sentiment */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#1D61E0]" />
                <span>
                  {householdLoading ? ui("Loading family…") : savedFamily ? ui("Linked Family Members") : ui("Possible Matches")} ({familyMembers?.length ?? 1})
                </span>
              </span>

              {householdReady && familyMembers && familyMembers.length >= 2 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={bulkFamilySentiment}
                    disabled={isApplyingFamilySentiment || isUpdatingKutumb}
                    onChange={(e) => setBulkFamilySentiment(e.target.value as ElectorRecord["politicalLeaning"])}
                    aria-label={ui("Apply sentiment to whole family")}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    <option value="STRONG_SUPPORTER">{ui("Strong Supporter")}</option>
                    <option value="LEANING_SUPPORTER">{ui("Leaning Supporter")}</option>
                    <option value="NEUTRAL">{ui("Neutral / Undecided")}</option>
                    <option value="LEANING_OPPOSITION">{ui("Leaning Opposition")}</option>
                    <option value="STRONG_OPPOSITION">{ui("Strong Opposition")}</option>
                  </select>
                  <button
                    type="button"
                    disabled={isApplyingFamilySentiment || isUpdatingKutumb}
                    onClick={handleBulkApplyFamilySentiment}
                    className="px-3 py-1.5 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-60"
                  >
                    {isApplyingFamilySentiment
                      ? ui("Applying...")
                      : `Apply to Family (${familyMembers.length})`}
                  </button>
                </div>
              )}
            </div>

            {familyMembers && familyMembers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {familyMembers.map((member) => {
                  const isCurrent = member.id === voter.id;
                  const isHead = isCurrent ? kutumbPramukhState : member.familyHead;
                  return (
                    <button
                      type="button"
                      key={member.id}
                      onClick={() => {
                        if (!isCurrent) onSelectFamilyMember?.(member.id);
                      }}
                      className={`p-3 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                        isCurrent
                          ? "border-blue-400 bg-blue-50/70 dark:bg-blue-950/30"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-blue-300 cursor-pointer"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {isHead && (
                            <span
                              title={ui("Kutumb Pramukh")}
                              className="text-amber-500 text-sm leading-none shrink-0"
                            >
                              ★
                            </span>
                          )}
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {member.name}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold">
                              {ui("Current")}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {member.relation} • {member.age || "—"} {ui("Yrs •")} {member.gender}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                          {member.classification.replace(/_/g, " ")}
                        </span>
                        {!isCurrent && (
                          <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                            {ui("Open →")}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                {ui("No linked members are available.")}
              </div>
            )}
          </div>
        </div>

      {/* ===================================================================== */}
      {/* SECTION 1: VOTER OPERATIONS & QUICK ACTION HUB (12 Cards Grid)        */}
      {/* ===================================================================== */}
      <div id="sec-actions" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#1D61E0] dark:text-blue-400 flex items-center justify-center font-bold">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Voter Operations & Quick Action Hub")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {portalMode === "KARYAKARTA"
                  ? ui("Essential single-click field cadence & family operations for this voter")
                  : ui("12 essential single-click administrative and field operations for this voter")}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            {portalMode === "KARYAKARTA"
              ? `Role: Field Karyakarta (Booth #${boothNumber})`
              : ui("Role: Authorized Admin")}
          </span>
        </div>

        {/* Live Polling Window Banner */}
        <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Vote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {ui("Election Day Polling Desk - Booth #")}{boothNumber}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  isElectionActive
                    ? "bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200"
                    : "bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200"
                }`}>
                  {isElectionActive ? ui("Live Polling Window") : ui("Polls Closed")}
                </span>
                {onToggleElectionActive && (
                  <button
                    type="button"
                    onClick={onToggleElectionActive}
                    className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {ui("(Toggle Mode)")}
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {ui("Elector is registered in Booth #")}{boothNumber} ({pollingStation}{ui("). Verify voter roll slip and tap below to record vote.")}
              </p>
            </div>
          </div>
          <button
            onClick={() => (!voter.hasVoted ? setIsConfirmVoteOpen(true) : setIsCorrectionOpen(true))}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition shadow-xs cursor-pointer shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>{voter.hasVoted ? ui("Voted (Tap to Correct)") : ui("Mark as Voted")}</span>
          </button>
        </div>

        {/* 12 Quick Action Cards Grid (Reference screenshot 2) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
          {/* 1. Edit Details */}
          <div
            onClick={() => setActiveEditSection("roll_details")}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <Edit3 className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Edit Details")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Update roll info")}</div>
          </div>

          {/* 2. Voice Auto-Fill Button (Marathi / Hindi / English AI Extraction) */}
          {isVoiceAutofillAllowed && (
            <div
              onClick={handleOpenVoiceAutoFill}
              className="relative p-3.5 rounded-2xl border-2 border-purple-400/80 dark:border-purple-600 bg-gradient-to-br from-purple-50 via-white to-indigo-50/60 dark:from-purple-950/30 dark:via-slate-900 dark:to-indigo-950/30 hover:border-purple-500 hover:shadow-md transition cursor-pointer text-center group"
            >
              <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-purple-100 dark:bg-purple-900/70 text-purple-700 dark:text-purple-200 border border-purple-200 dark:border-purple-700">
                <Sparkles className="w-2.5 h-2.5" /> {ui("AI")}
              </span>
              <div className="w-9 h-9 mx-auto rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white flex items-center justify-center mb-2 shadow-sm group-hover:scale-105 transition-transform">
                <Mic className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Voice Auto-Fill")}</div>
              <div className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold mt-0.5">
                {ui("Speak in Marathi / Hindi / English")}
              </div>
            </div>
          )}

          {/* 3. Call Voter */}
          <a
            href={`tel:${primaryPhone}`}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group block"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Call Voter")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Direct outreach")}</div>
          </a>

          {/* 4. WhatsApp */}
          <div
            onClick={() => showToast("info", ui("WhatsApp"), ui("Composing WhatsApp dispatch to") + " " + String(primaryPhone) + "...")}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("WhatsApp")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Quick message")}</div>
          </div>

          {/* 5. Conduct Survey */}
          <div
            onClick={() => (onOpenExternalSurvey ? onOpenExternalSurvey() : setIsConductSurveyModalOpen(true))}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-purple-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Conduct Survey")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Record opinion")}</div>
          </div>

          {/* 6. Create Ticket */}
          <div
            onClick={() => (onOpenExternalIssue ? onOpenExternalIssue() : setIsCreateTicketModalOpen(true))}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Create Ticket")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Log grievance")}</div>
          </div>

          {/* 7. Add Note */}
          <div
            onClick={() => setIsAddNoteModalOpen(true)}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-pink-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-pink-100 dark:bg-pink-950 text-pink-600 dark:text-pink-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <FileText className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Add Note")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Field observation")}</div>
          </div>

          {/* 8. Print Voter Slip */}
          <div
            onClick={() => {
              if (onOpenExternalSlip) {
                onOpenExternalSlip();
              } else {
                setSlipModalFlow("PRINT");
                setIsSlipPreviewOpen(true);
              }
            }}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <Printer className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Print Voter Slip")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Individual / Family")}</div>
          </div>

          {/* 9. Slip on WhatsApp */}
          <div
            onClick={() => {
              setSlipModalFlow("WHATSAPP");
              setIsSlipPreviewOpen(true);
            }}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Slip on WhatsApp")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Family / Text / Image")}</div>
          </div>

          {/* 10. Booth on WhatsApp (Highlighted in warm yellow as shown in screenshot) */}
          <div
            onClick={() => showToast("success", ui("Booth Directions"), ui("Dispatched Google Maps polling booth location to") + " " + String(primaryPhone))}
            className="p-3.5 rounded-2xl border-2 border-amber-300 dark:border-amber-600/80 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition cursor-pointer text-center group shadow-xs"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-amber-500 text-white flex items-center justify-center mb-2 group-hover:scale-105 transition-transform shadow-xs">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="font-black text-xs text-amber-950 dark:text-amber-200">{ui("Booth on WhatsApp")}</div>
            <div className="text-[10px] text-amber-800 dark:text-amber-300 mt-0.5 font-medium">{ui("Map & directions")}</div>
          </div>

          {/* 11. Share Profile */}
          <div
            onClick={() => showToast("info", ui("Share Profile"), ui("Secure encrypted voter snapshot link generated."))}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-cyan-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-cyan-100 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <Share2 className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("Share Profile")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Secure summary")}</div>
          </div>

          {/* 12. View History */}
          <div
            onClick={() => scrollToSection("sec-timeline", "Overview")}
            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-slate-400 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer text-center group"
          >
            <div className="w-9 h-9 mx-auto rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">{ui("View History")}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{ui("Audit timeline")}</div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 2: BASIC & PERSONAL IDENTIFICATION (Reference Screenshot 3)   */}
      {/* ===================================================================== */}
      <div id="sec-personal" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#1D61E0] dark:text-blue-400 flex items-center justify-center font-bold">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Basic & Personal Identification")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Official Electoral Commission roll identification and civil credentials")}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveEditSection("personal_info")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{ui("Edit Information")}</span>
          </button>
        </div>

        {/* 4-Column Attribute Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          {/* Card 1: Full Name */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Full Name (ECI Roll):")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">{voter.fullName}</span>
          </div>

          {/* Card 2: Father's / Relation Name */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Father's Name:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">{voter.relativeName || ui("Santosh Deshmukh")}</span>
          </div>

          {/* Card 3: Gender & Blood Group */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Gender & Blood Group:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm uppercase">
              {voter.gender} {ui("• Blood Group:")} {voter.bloodGroup || "A+"}
            </span>
          </div>

          {/* Card 4: Date of Birth & Age */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Date of Birth & Age:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">
              {voter.dob || "2003-03-11"} ({voter.age} {ui("Years)")}
            </span>
          </div>

          {/* Card 5: Primary Mobile Number */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Primary Mobile Number:")}</span>
              <span className="font-mono font-black text-blue-600 dark:text-blue-400 text-sm">{primaryPhone}</span>
            </div>
            <button
              onClick={() => handleCopy(primaryPhone, "Mobile")}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 6: Alternate Contact */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Alternate Contact Number:")}</span>
            <span className="font-mono font-black text-slate-800 dark:text-slate-200 text-sm">{alternatePhone}</span>
          </div>

          {/* Card 7: Email Address */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Email Address:")}</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs truncate block">{emailAddr}</span>
          </div>

          {/* Card 8: EPIC / Voter ID Number */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("EPIC / Voter ID Number:")}</span>
              <span className="font-mono font-black text-slate-900 dark:text-white text-sm">{voter.epicNumber}</span>
            </div>
            <button
              onClick={() => handleCopy(voter.epicNumber, "EPIC Number")}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 9: Aadhaar (Masked with Reveal Toggle) */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Aadhaar (Masked):")}</span>
              <span className="font-mono font-black text-slate-800 dark:text-slate-200 text-sm">
                <Lock className="w-3 h-3 inline mr-1 text-slate-400" />
                {showAadhaar ? "4829 1042 8812" : "•••• •••• 8812"}
              </span>
            </div>
            <button
              onClick={() => setShowAadhaar((p) => !p)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {showAadhaar ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{showAadhaar ? ui("Hide") : ui("Reveal")}</span>
            </button>
          </div>

          {/* Card 10: PAN Card (Masked with Reveal Toggle) */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("PAN Card (Masked):")}</span>
              <span className="font-mono font-black text-slate-800 dark:text-slate-200 text-sm">
                <Lock className="w-3 h-3 inline mr-1 text-slate-400" />
                {showPan ? ui("ABCDE4921K") : "•••••492K"}
              </span>
            </div>
            <button
              onClick={() => setShowPan((p) => !p)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {showPan ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{showPan ? ui("Hide") : ui("Reveal")}</span>
            </button>
          </div>

          {/* Card 11: Education / Qualification */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Education / Qualification:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">
              {voter.qualification || ui("Undergraduate")}
            </span>
          </div>

          {/* Card 12: Caste Cluster */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Caste Cluster:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">
              {voter.caste || ui("Maratha")}
            </span>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 3: ADDRESS & POLLING STATION COORDINATES (Screenshot 4)       */}
      {/* ===================================================================== */}
      <div id="sec-address" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Address & Polling Station Coordinates")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Residential address, administrative ward boundaries, and verified polling location")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.open(`https://maps.google.com/?q=18.5089,73.8152`, "_blank")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-500" />
              <span>{ui("View on Map")}</span>
            </button>
            <button
              onClick={() => showToast("success", ui("Share Location"), ui("Dispatched Google Maps location via WhatsApp."))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition shadow-2xs cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{ui("Share Location")}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card Left: Residential Registration */}
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
              <span className="font-black text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
                {ui("Residential Registration")}
              </span>
              <span className="text-xs font-bold text-slate-500">{ui("House No:")} {voter.houseNo || ui("Flat 402")}</span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block mb-0.5">{ui("Full Residential Address:")}</span>
              <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                {voter.address || ui("Flat 402, Shiv Plaza, Kasba Peth, Pune 411011")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <span className="text-[11px] text-slate-400 block">{ui("Prabhaag:")}</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">{voter.prabhaag || ui("Prabhaag 12")}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block">{ui("Assembly Segment:")}</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  {voter.assemblySegment || ui("215 - Kasba Peth")}
                </span>
              </div>
            </div>
          </div>

          {/* Card Right: Assigned Polling Centre */}
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
              <span className="font-black text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-500" />
                {ui("Assigned Polling Centre")}
              </span>
              <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-blue-600 text-white font-mono">
                {ui("Booth #")}{boothNumber}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block mb-0.5">{ui("Polling Station & Hall:")}</span>
              <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                {pollingStation}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {ui("Navbharat High School Ground Floor, Hall No 4, Kothrud Depot Road, Pune 411038")}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-between border-t border-slate-200 dark:border-slate-700">
              <span className="text-[11px] font-mono text-slate-500">
                {ui("GPS Coordinates: 18.5089° N, 73.8152° E")}
              </span>
              <a
                href="https://maps.google.com/?q=18.5089,73.8152"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>{ui("Open in Maps")}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 4: ELECTION & ELECTORAL ROLL INFORMATION (Screenshot 5)       */}
      {/* ===================================================================== */}
      <div id="sec-election" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <Vote className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Election & Electoral Roll Information")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Official booth classification, slip generation history, and verified turnout tracking")}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            {ui("Final Roll Publication: Verified")}
          </span>
        </div>

        {/* Historical Turnout Track Record (5 Elections row) */}
        <div className="space-y-2 pt-2">
          <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {ui("Historical Turnout Track Record")}
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            {[
              { year: "2024 Lok Sabha", status: "VOTED", date: "May 2024" },
              { year: "2019 Vidhan Sabha", status: "VOTED", date: "Oct 2019" },
              { year: "2019 Lok Sabha", status: "VOTED", date: "Apr 2019" },
              { year: "2017 PMC Civic", status: "VOTED", date: "Feb 2017" },
              { year: "2014 Lok Sabha", status: "VOTED", date: "Apr 2014" },
            ].map((elec) => (
              <div
                key={elec.year}
                className="p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1"
              >
                <div className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">{ui(elec.year)}</div>
                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {ui(elec.status)}
                </span>
                <div className="text-[10px] text-slate-400">{ui(elec.date)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Election-Day Voting Status Audit Log (Aligned to Image 19 Mockup) */}
        {(() => {
          const auditEntries =
            voter.votingAuditTrail && voter.votingAuditTrail.length > 0
              ? voter.votingAuditTrail
              : [
                  {
                    id: "default-audit-1",
                    previousStatus: "NOT_VOTED" as const,
                    newStatus: voter.hasVoted ? ("VOTED" as const) : ("NOT_VOTED" as const),
                    updatedBy: "Adv. Vikram Patil (Candidate Admin)",
                    userId: "usr-01",
                    timestamp: voter.votedAt || "19 Nov 2024, 09:15 AM",
                    reason: "",
                  },
                ];
          return (
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-slate-400 inline-block" />
                <span>{ui("ELECTION-DAY VOTING STATUS AUDIT LOG (")}{auditEntries.length} {ui("EVENTS)")}</span>
              </div>
              <div className="space-y-2">
                {auditEntries.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>
                          {ui("Status changed:")} {ev.previousStatus} {ui("→")} {ev.newStatus}
                        </span>
                        <span className="font-normal text-[11px] text-slate-400">
                          {ev.timestamp}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        {ui("Updated by")} {ev.updatedBy} {ui("(ID:")} {ev.userId}{ui(") • Booth #")}{boothNumber}
                      </div>
                      {ev.reason && (
                        <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          {ui("Correction Justification:")} {ev.reason}
                        </div>
                      )}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      {ui("Audited")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 5: OCCUPATION, PROFILE & WELFARE SCHEMES (Screenshot 6)       */}
      {/* ===================================================================== */}
      <div id="sec-occupation" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Occupation, Profile & Welfare Schemes")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Socio-economic tier, employment background, and government beneficiary records")}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveEditSection("occupation_welfare")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{ui("Edit Profile")}</span>
          </button>
        </div>

        {/* 3 Socio-Economic Attributes (Communication Preference removed per specification) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Primary Occupation:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">{voter.occupation || ui("Student")}</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Employment Status:")}</span>
            <span className="font-black text-slate-900 dark:text-white text-sm">{employmentStatus}</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-400 block mb-1">{ui("Estimated Income Tier:")}</span>
            <span className="font-black text-blue-600 dark:text-blue-400 text-sm">{incomeTier}</span>
          </div>
        </div>

        {/* Government Welfare Schemes Pill Row */}
        <div className="space-y-2 pt-1">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
            {ui("Availing Government Welfare Schemes:")}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {welfareSchemes.length > 0 ? (
              welfareSchemes.map((scheme) => (
                <span
                  key={scheme}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{scheme}</span>
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400 italic">{ui("No government welfare schemes recorded.")}</span>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 6: COMMUNITY & LOCAL STAKEHOLDER GROUPS (Screenshot 7)        */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-slate-900 dark:text-white text-base">
                  {ui("Community & Local Stakeholder Groups")}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                  {electorStatus || ui("Not Disclosed")}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Voluntary and verified stakeholder memberships across agricultural, cooperative, trade, and grassroots collectives.")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => showToast("info", ui("Not Associated"), ui("Elector recorded as Not Associated."))}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Not Associated")}
            </button>
            <button
              onClick={() => showToast("info", ui("Not Disclosed"), ui("Recorded as Not Disclosed."))}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Not Disclosed")}
            </button>
            <button
              onClick={() => showToast("info", ui("Assign Group"), ui("Community group assigner ready."))}
              className="px-3 py-1 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
            >
              {ui("+ Assign Group")}
            </button>
          </div>
        </div>

        {/* Privacy Policy Banner */}
        <div className="p-3 rounded-2xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/60 dark:border-teal-900/40 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2">
          <Shield className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <p>
            <strong>{ui("Privacy & Voluntary Declaration Policy:")}</strong> {ui("All community associations must be voluntarily declared or directly validated. Group membership is strictly never inferred from elector name, caste, religion, address, or other personal characteristics.")}
          </p>
        </div>

        {/* Content Box: Allocations or No Association Disclosed */}
        {communityAllocations && communityAllocations.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {communityAllocations.map((alloc) => (
              <div
                key={alloc.id}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900 dark:text-white">
                    {alloc.groupName}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200">
                    {alloc.verificationStatus}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {ui("Designation:")} <span className="font-semibold text-slate-800 dark:text-slate-200">{alloc.designation}</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  {ui("Category:")} {alloc.category} {ui("• Locality:")} {alloc.villageOrLocality}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 rounded-2xl bg-slate-50/50 dark:bg-slate-800/30 border border-slate-200/80 dark:border-slate-800 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-100 dark:bg-teal-950 text-teal-600 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <h4 className="font-extrabold text-slate-800 dark:text-slate-200 text-sm">
              {ui("No Voluntary Association Disclosed")}
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {ui("The elector opted not to disclose community or stakeholder affiliations during survey intake.")}
            </p>
            <button
              onClick={() => showToast("info", ui("Assign Association"), ui("Opening voluntary association picker..."))}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer shadow-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{ui("Assign First Group Association")}</span>
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 7: POLITICAL INTEREST (Simplified per Client Spec)            */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Political Interest")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Surveyor-verified political leaning")}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            {ui("Role Restricted Data")}
          </span>
        </div>

        {/* Permissions Notice Box */}
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <p>
            <strong>{ui("Permissions Notice:")}</strong> {ui("Sensitive political information is strictly restricted under candidate administration permissions. Political orientation is recorded only from explicit field survey interactions and is never automatically inferred from personal data.")}
          </p>
        </div>

        {/* Segmented Leaning Buttons (5 Orientation Options + Master Sync) */}
        <div className="space-y-2">
          <label className="font-bold text-xs text-slate-700 dark:text-slate-300 block">
            {ui("Classify Political Orientation (Admin / Surveyor Control)")}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-bold">
            {(masterPoliticalOptions.length > 0
              ? masterPoliticalOptions.slice(0, 5)
              : [
                  "Strong Supporter",
                  "Leaning Supporter",
                  "Neutral / Undecided",
                  "Leaning Opposition",
                  "Strong Opposition",
                ]
            ).map((label) => {
              const mappedId = label.toLowerCase().includes("strong supporter")
                ? "STRONG_SUPPORTER"
                : label.toLowerCase().includes("leaning supporter")
                ? "LEANING_SUPPORTER"
                : label.toLowerCase().includes("leaning opposition")
                ? "LEANING_OPPOSITION"
                : label.toLowerCase().includes("strong opposition")
                ? "STRONG_OPPOSITION"
                : "NEUTRAL";
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setPoliticalLeaning(mappedId);
                    onVoterUpdated?.({ id: voter.id, politicalLeaning: mappedId });
                    showToast("info", ui("Classification Updated"), ui("Set to") + " " + String(label));
                  }}
                  className={`py-2 px-3 rounded-xl border text-center transition cursor-pointer ${
                    politicalLeaning === mappedId
                      ? "bg-[#1D61E0] text-white border-[#1D61E0] shadow-sm font-black"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 8: FAMILY & HOUSEHOLD LINKAGE (Screenshot 9)                  */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#1D61E0] dark:text-blue-400 flex items-center justify-center font-bold">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {savedFamily ? ui("Family & Household Linkage") : ui("Possible household matches")} ({familyMembers?.length ?? 1})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {savedFamily ? ui("Saved household members") : ui("Matching booth, address and surname")}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            {ui("Head of Family:")}{" "}
            {familyMembers?.find((m) => m.familyHead)?.name || ui("Unassigned")}
          </span>
        </div>

        {/* Family Member Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {(familyMembers ?? []).map((m) => ({
                id: m.id,
                name: m.name,
                role: m.familyHead ? `${m.relation} (Kutumb Pramukh ★)` : m.relation,
                epic: m.epicId,
                sr: m.serialNumber ?? 1,
                age: m.age,
                gender: m.gender === "M" ? "Male" : m.gender === "F" ? "Female" : m.gender,
                booth: m.boothNumber.replace(/^#/, ""),
                leaning: m.classification.replace(/_/g, " "),
                color: m.classification.includes("SUPPORTER")
                  ? "text-emerald-600"
                  : m.classification.includes("OPPOSITION")
                    ? "text-rose-600"
                    : "text-amber-600",
              })).map((mem) => (
            <div
              key={mem.id}
              className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">{mem.name}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 shrink-0">
                    {mem.role}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-1">
                  {ui("EPIC:")} {mem.epic} {ui("• Sr #")}{mem.sr}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {mem.age || "—"} {ui("Yrs •")} {mem.gender} {ui("• Booth #")}{mem.booth}
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className={`font-black text-[11px] uppercase ${mem.color}`}>{mem.leaning}</span>
                <button
                  onClick={() => {
                    if (mem.id && onSelectFamilyMember) {
                      onSelectFamilyMember(mem.id);
                    } else {
                      showToast("info", ui("Family Member"), ui("Opening profile for") + " " + String(mem.name) + "...");
                    }
                  }}
                  className="font-bold text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {ui("Open Profile >")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 9: FIELD SURVEY HISTORY (Screenshot 10 & 11)                  */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Field Survey History (2 Records)")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Door-to-door feedback, issue intake, and candidate sentiment tracking")}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsConductSurveyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Conduct New Survey")}</span>
          </button>
        </div>

        <div className="space-y-3">
          {surveyRecords.map((sr, sIdx) => (
            <div key={sIdx} className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-slate-900 dark:text-white">
                    {ui("Surveyor:")} {sr.surveyor}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                      sr.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {sr.status}
                  </span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{sr.date}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="text-slate-400 block mb-0.5">{ui("Key Observation / Status:")}</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200">{sr.grievance}</p>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">{ui("Opinion on Candidate:")}</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200">{sr.opinion}</p>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                <span className="font-black text-blue-600 dark:text-blue-400">{sr.likelihood}</span>
                <span className="text-slate-500 italic">{sr.note}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 10: OFFICE INTERACTION & VISIT HISTORY (Screenshot 12)        */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Office Interaction & Visit History (2 Visits)")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("In-person visits to constituency office, representations, and discussions")}
              </p>
            </div>
          </div>
          <button
            onClick={() => showToast("info", ui("Add Office Visit"), ui("Office visitor logger initialized."))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Add Office Visit")}</span>
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {/* Visit 1 */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-sm text-slate-900 dark:text-white">
                {ui("Grievance Follow-up & PM Awas Yojana verification")}
              </span>
              <span className="font-mono text-slate-400 text-[11px]">{ui("2024-04-02 11:30 AM")}</span>
            </div>
            <p className="text-slate-700 dark:text-slate-300">
              {ui("Discussed water pressure issue resolution and verified PM Awas subsidy acknowledgment documents.")}
            </p>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between text-[11px]">
              <span className="text-slate-500">
                {ui("Staff In-Charge:")} <strong>{ui("Rohit Shinde (Constituency Office Secretary)")}</strong>
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-bold">
                {ui("Follow-up Scheduled: 2024-04-18")}
              </span>
            </div>
          </div>

          {/* Visit 2 */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-sm text-slate-900 dark:text-white">
                {ui("Voter Roll correction acknowledgment & Senior Citizen ID submission")}
              </span>
              <span className="font-mono text-slate-400 text-[11px]">{ui("2024-01-22 04:00 PM")}</span>
            </div>
            <p className="text-slate-700 dark:text-slate-300">
              {ui("Provided application slip for Form 8 address correction. Reassurance given on booth mapping.")}
            </p>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between text-[11px]">
              <span className="text-slate-500">
                {ui("Staff In-Charge:")} <strong>{ui("Priyanka Deshmukh (Public Relations Desk)")}</strong>
              </span>
              <span className="text-slate-400">{ui("Follow-up Scheduled: 2024-02-10")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 11: CONSTITUENCY GRIEVANCE TICKETS (Screenshot 13)            */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Constituency Grievance Tickets (")}{voterTickets.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Civic issues, public works petitions, and resolution tracking")}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsCreateTicketModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Create New Ticket")}</span>
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {voterTickets.map((tkt) => (
            <div
              key={tkt.id}
              className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-sm text-slate-900 dark:text-white">
                    {tkt.id} {tkt.category}
                  </span>
                  <span className="font-mono text-slate-400 text-[11px]">{tkt.createdAt}</span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                    {tkt.priority} {ui("PRIORITY")}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                    tkt.status === "RESOLVED"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                  }`}
                >
                  {tkt.status}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{tkt.description}</p>
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]">
                <strong>{tkt.resolution ? ui("Resolution:") : ui("Assigned To:")}</strong>{" "}
                {tkt.resolution || tkt.assignedTo}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 12: MULTI-CHANNEL OUTREACH & COMMUNICATION (Screenshot 14)    */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Multi-Channel Outreach & Communication History")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Log of automated campaigns, WhatsApp deliveries, and telephonic engagements")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => showToast("info", ui("Send WhatsApp"), ui("Opening WhatsApp composer for") + " " + String(primaryPhone) + "...")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{ui("Send WhatsApp")}</span>
            </button>
            <a
              href={`tel:${primaryPhone}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{ui("Call Voter")}</span>
            </a>
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          {/* Outreach 1 */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono">
                  {ui("WHATSAPP")}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{ui("Voter Slip & Polling Station Card")}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-emerald-600 font-black">{ui("DELIVERED")}</span>
                <span className="text-slate-400 font-mono">{ui("2024-04-15 11:30 AM")}</span>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              {ui("Digital slip image sent with booth location and QR code link.")}
            </p>
          </div>

          {/* Outreach 2 */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-mono">
                  VOICE_CALL
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{ui("Candidate Appeal by Adv. Vikram Patil")}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-blue-600 font-black">{ui("RESPONDED")}</span>
                <span className="text-slate-400 font-mono">{ui("2024-04-12 06:15 PM")}</span>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              {ui("Listened for 42s; selected '1' to confirm voting support.")}
            </p>
          </div>

          {/* Outreach 3 */}
          <div className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-mono">
                  IN_PERSON
                </span>
                <span className="font-bold text-slate-900 dark:text-white">{ui("Door-to-Door Outreach Week 3")}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-amber-600 font-black">{ui("RESPONDED")}</span>
                <span className="text-slate-400 font-mono">{ui("2024-04-08 10:00 AM")}</span>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              {ui("Brochure handed over by local booth team.")}
            </p>
          </div>
        </div>
      </div>

      {/* Document upload section removed completely per client specification (Line 395) */}

      {/* ===================================================================== */}
      {/* SECTION 14: VOTER CLASSIFICATION & CUSTOM SEGMENTATION TAGS (15)      */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Voter Classification & Custom Segmentation Tags")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Segment voters into targeted campaign broadcasts and specialized karyakarta squads")}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAddingTag(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-2xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ui("Add Custom Tag")}</span>
          </button>
        </div>

        {/* Active Tags list */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
            {ui("Active Tags (")}{tags.length})
          </span>
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 shadow-2xs"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  title={ui("Remove Tag")}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {isAddingTag && (
              <div className="inline-flex items-center gap-1 bg-white dark:bg-slate-800 border border-blue-400 rounded-full px-2 py-0.5">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
                  placeholder={ui("Type or select tag...")}
                  list="master-custom-tag-options"
                  className="text-xs bg-transparent outline-none px-1 w-36"
                  autoFocus
                />
                <datalist id="master-custom-tag-options">
                  {masterCustomTags.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <button onClick={handleAddTag} className="text-emerald-600 font-bold text-xs cursor-pointer">
                  {ui("Add")}
                </button>
                <button onClick={() => setIsAddingTag(false)} className="text-slate-400 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 15: CHRONOLOGICAL ACTIVITY TIMELINE (Screenshot 15)           */}
      {/* ===================================================================== */}
      <div id="sec-timeline" className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#1D61E0] dark:text-blue-400 flex items-center justify-center font-bold">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Chronological Activity & Interaction Timeline")}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {ui("Complete audit trail of surveys, office visits, ticket updates, and messaging")}
              </p>
            </div>
          </div>

          {/* Timeline Filter Pills (Reference Screenshot 15) */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold flex-wrap">
            {(["ALL", "SURVEY", "TICKET", "COMMUNICATION", "OFFICE", "SYSTEM"] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setTimelineFilter(filter)}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  timelineFilter === filter
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline Entries */}
        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800 pt-2">
          {dynamicTimelineItems.map((item) => (
            <div key={item.id} className="relative">
              <div className={`absolute -left-[19px] top-1 w-3.5 h-3.5 rounded-full ${item.dotColor} border-2 border-white dark:border-slate-900`} />
              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-sm text-slate-900 dark:text-white">
                      {item.title}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-mono">
                      {item.tag}
                    </span>
                  </div>
                  <span className="font-mono text-slate-400 text-[11px]">{item.timestamp}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{item.description}</p>
                <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                  {ui("Action performed by:")} <strong>{item.actor}</strong>
                </div>
              </div>
            </div>
          ))}
          {/* Item 1: Digital Voter Slip */}
          <div className="relative">
            <div className="absolute -left-[19px] top-1 w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white dark:border-slate-900" />
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-slate-900 dark:text-white">
                    {ui("Digital Voter Slip Delivered via WhatsApp")}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-mono">
                    {ui("SLIP")}
                  </span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{ui("2024-04-15 11:30 AM")}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                {ui("Official digital voter slip sent to")} {primaryPhone} {ui("with verified status.")}
              </p>
              <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                {ui("Action performed by:")} <strong>{ui("WhatsApp Bot Dispatcher")}</strong>
              </div>
            </div>
          </div>

          {/* Item 2: Door-to-Door Survey Completed */}
          <div className="relative">
            <div className="absolute -left-[19px] top-1 w-3.5 h-3.5 rounded-full bg-purple-600 border-2 border-white dark:border-slate-900" />
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-slate-900 dark:text-white">
                    {ui("Door-to-Door Field Survey Completed")}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 font-mono">
                    {ui("SURVEY")}
                  </span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{ui("2024-04-10 03:15 PM")}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                {ui("Karyakarta recorded high intent to vote (10/10) and noted water pipeline grievance.")}
              </p>
              <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                {ui("Action performed by:")} <strong>{ui("Ganesh Patil (Karyakarta #104)")}</strong>
              </div>
            </div>
          </div>

          {/* Item 3: Grievance Ticket Resolved */}
          <div className="relative">
            <div className="absolute -left-[19px] top-1 w-3.5 h-3.5 rounded-full bg-emerald-600 border-2 border-white dark:border-slate-900" />
            <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-black text-sm text-slate-900 dark:text-white">
                    {ui("Grievance Ticket Resolved (TKT-8491)")}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-mono">
                    {ui("TICKET")}
                  </span>
                </div>
                <span className="font-mono text-slate-400 text-[11px]">{ui("2024-03-26 05:00 PM")}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                {ui("PMC engineering team completed pressure regulation on Line 3. Citizen acknowledged resolution.")}
              </p>
              <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                {ui("Action performed by:")} <strong>{ui("Rohit Shinde (Constituency Office Secretary)")}</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODALS: CONFIRM VOTE & AUTHORIZED CORRECTION                          */}
      {/* ===================================================================== */}
      {isConfirmVoteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600">
                <Vote className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-slate-900 dark:text-white text-base">
                  {ui("Confirm Voter Turnout Entry")}
                </h3>
                <p className="text-xs text-slate-500">{ui("Record immutable polling day voting status")}</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300">
              {ui("Are you sure you want to mark")} <strong>{voter.fullName}</strong> {ui("(EPIC:")}{" "}
              <span className="font-mono font-bold text-blue-600">{voter.epicNumber}</span>{ui(") as")}{" "}
              <strong className="text-emerald-600">{ui("VOTED")}</strong> {ui("at Booth #")}{boothNumber}?
            </p>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-500 space-y-1">
              <div>{ui("• Exact voting timestamp will be recorded.")}</div>
              <div>{ui("• Your user identity will be appended to the ECI audit log.")}</div>
              <div>{ui("• Live turnout calculations across the constituency will update immediately.")}</div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmVoteOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmVote}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{ui("Yes, Confirm Voted")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isCorrectionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-slate-900 dark:text-white text-base">
                  {ui("Authorized Turnout Status Correction")}
                </h3>
                <p className="text-xs text-slate-500">{ui("Revert or correct voting record with audit reasoning")}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {ui("Justification for Status Correction *")}
                </label>
                <select
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                >
                  <option value="Wrong EPIC identity verified at booth">{ui("Wrong EPIC identity verified at booth")}</option>
                  <option value="Clerical / accidental double-tap entry">{ui("Clerical / accidental double-tap entry")}</option>
                  <option value="Elector left booth before casting ballot">{ui("Elector left booth before casting ballot")}</option>
                  <option value="Presiding officer audit correction">{ui("Presiding officer audit correction")}</option>
                  <option value="Other administrative adjustment">{ui("Other administrative adjustment")}</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {ui("Additional Audit Notes (Optional)")}
                </label>
                <textarea
                  rows={2}
                  value={correctionCustomNote}
                  onChange={(e) => setCorrectionCustomNote(e.target.value)}
                  placeholder={ui("Provide any specific verification reference or presiding officer note...")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCorrectionOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleExecuteCorrection}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{ui("Revert to Not Voted")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CENTRAL VOTER PROFILE INTERACTIVE MODALS */}
      <EditVoterProfileModal
        isOpen={activeEditSection !== null}
        section={activeEditSection ?? "hero_profile"}
        onClose={() => setActiveEditSection(null)}
        voter={voter}
        photoUrl={photoUrlState}
        coverImage={coverImageState}
        alternateContact={alternatePhone}
        employmentStatus={employmentStatus}
        incomeTier={incomeTier}
        welfareSchemes={welfareSchemes}
        onSave={handleSaveEditSection}
      />

      <CreateTicketModal
        isOpen={isCreateTicketModalOpen}
        onClose={() => setIsCreateTicketModalOpen(false)}
        voterName={voter.fullName}
        onCreateTicket={handleCreateTicket}
      />

      <AddVoterNoteModal
        isOpen={isAddNoteModalOpen}
        onClose={() => setIsAddNoteModalOpen(false)}
        voterName={voter.fullName}
        epicNumber={voter.epicNumber}
        onSaveNote={handleSaveOperationalNote}
      />

      <ConductSurveyModal
        isOpen={isConductSurveyModalOpen}
        onClose={() => setIsConductSurveyModalOpen(false)}
        voter={voter}
        surveyorName={
          portalMode === "KARYAKARTA"
            ? "Booth Karyakarta (#101)"
            : "Anand Shinde (Candidate)"
        }
        initialPoliticalLeaning={politicalLeaning}
        initialSchemes={welfareSchemes}
        initialCommunityGroups={localCommunityGroups}
        onSubmitSurvey={handleSubmitConductSurvey}
      />

      <VoterSlipPreviewModal
        isOpen={isSlipPreviewOpen}
        initialFlow={slipModalFlow}
        onClose={() => setIsSlipPreviewOpen(false)}
        voter={voter}
        familyMembers={familyMembers}
        primaryPhone={primaryPhone}
        onPrintSlip={handlePrintVoterSlip}
        onSendWhatsApp={handleSlipWhatsAppSend}
      />

      {/* VOICE AUTO-FILL ASSISTANT MODAL */}
      {isVoiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-600 flex items-center justify-center">
                  <Mic className="w-4 h-4" />
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  {ui("Voice Auto-Fill Assistant")}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  <Sparkles className="w-3 h-3" /> {ui("Auto-Detect: Marathi / Hindi / English")}
                </span>
                <button
                  type="button"
                  onClick={() => setIsVoiceModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Waveform + Mic Control Bar */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
              <button
                type="button"
                onClick={handleStartBrowserMic}
                className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-md transition-all cursor-pointer ${
                  isVoiceListening
                    ? "bg-rose-600 animate-pulse"
                    : "bg-gradient-to-br from-indigo-600 to-purple-600 hover:scale-105"
                }`}
                title={ui("Start / Stop Voice Dictation")}
              >
                <Mic className="w-4 h-4" />
              </button>
              <div className="flex-1 flex items-center gap-1 h-8 overflow-hidden">
                {[14, 24, 10, 28, 18, 26, 12, 30, 16, 22, 14, 26, 20, 12, 24, 18, 28, 14, 22, 16].map(
                  (h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all ${
                        isVoiceListening ? "bg-purple-600 animate-pulse" : "bg-indigo-400/80"
                      }`}
                      style={{ height: `${h}px` }}
                    />
                  )
                )}
              </div>
              <span className="text-[10px] font-bold text-slate-500 shrink-0">
                {isVoiceListening ? ui("Listening...") : ui("Ready")}
              </span>
            </div>

            {/* Transcript / Test Dictation Box */}
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-600 dark:text-slate-300">
                  {ui("Voice Transcript (editable for testing without API key)")}
                </label>
                <button
                  type="button"
                  onClick={() => handleParseVoiceTranscript()}
                  disabled={isVoiceParsing}
                  className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                >
                  {isVoiceParsing ? ui("Parsing...") : ui("Re-Parse Transcript")}
                </button>
              </div>
              <textarea
                rows={3}
                value={voiceTranscript}
                onChange={(e) => setVoiceTranscript(e.target.value)}
                placeholder={ui("Speak or paste Marathi / Hindi / English field note...")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            {/* AI Detected Entity Preview Chips */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                {ui("AI Detected Profile Updates")}
              </span>
              {voiceDetectedTags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {voiceDetectedTags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                    >
                      <Check className="w-3 h-3" />
                      {tag.label}: {tag.value}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {ui("Click \"Re-Parse Transcript\" to extract mobile, sentiment, scheme, or civic issue tags.")}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                disabled={isVoiceApplying || !voiceParsed}
                onClick={handleApplyVoiceAutoFill}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                {isVoiceApplying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{ui("Apply & Save to Profile")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI SUBSCRIPTION / PERMISSION LOCK MODAL */}
      {isVoiceLockedModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-500" />
                {ui("AI Mode Subscription Required")}
              </h3>
              <button
                type="button"
                onClick={() => setIsVoiceLockedModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {voiceLockReason}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsVoiceLockedModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {ui("Understood")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
