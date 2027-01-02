"use client";

import { useUiText } from "@/context/app-language";
import React, { useMemo } from "react";
import { X } from "lucide-react";
import { householdHeadChange, useHouseholdProfile } from "@/hooks/use-household-profile";
import { mapDbVoterToRecord } from "../../utils/map-db-voter";
import { saveTurnout, turnoutTrail } from "@/lib/voter-profile-data";
import {
  VoterProfileDetailView,
  type LinkedFamilyMemberItem,
} from "@/components/candidate/modules/voter-profile-detail-view";
import type { ElectorRecord } from "@/components/candidate/modules/voter-management-view";
import {
  ActivityLogRecord,
  IssueTicket,
  PollingBooth,
  VoterRecord,
  normalizeVoterClassification,
} from "../../types/karyakarta.types";

interface CentralVoterProfileProps {
  voter: VoterRecord | null;
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
  allVoters?: VoterRecord[];
  allBooths?: Pick<PollingBooth, "id" | "boothNumber" | "boothName">[];
  allActivities?: ActivityLogRecord[];
  allIssues?: IssueTicket[];
  onOpenSurvey?: (voter: VoterRecord) => void;
  onPrintSlip?: (voter: VoterRecord) => void;
  onRaiseIssue?: (voter: VoterRecord) => void;
  onToggleImportant?: (voterId: string) => void;
  onSelectFamilyMember?: (voter: VoterRecord) => void;
  onOpenFamilyTree?: (familyId: string) => void;
  onRequestCorrection?: (voter: VoterRecord) => void;
  onToggleTurnout?: (voterId: string, customTimestamp?: string, reason?: string) => void;
  onUpdateVoter?: (updated: VoterRecord) => void;
  onBulkUpdateVoters?: (updatedList: VoterRecord[]) => void;
}

function normalizeBooth(booth?: string | null): string {
  return (booth || "").trim().replace(/^#/, "");
}

function mapVoterToElector(voter: VoterRecord, boothInfo?: Pick<PollingBooth, "boothName">): ElectorRecord {
  const numericBooth = Number(normalizeBooth(voter.boothNumber)) || 0;
  const partMatch = voter.electoralPart?.match(/\d+/);
  const partNo = partMatch ? Number(partMatch[0]) : 0;
  const genderNormalized: ElectorRecord["gender"] =
    voter.gender === "M"
      ? "MALE"
      : voter.gender === "F"
        ? "FEMALE"
        : "OTHER";
  const relationType: ElectorRecord["relationType"] =
    voter.relation === "W/o"
      ? "Husband"
      : voter.relation === "S/o" || voter.relation === "D/o"
        ? "Father"
        : "Other";

  return {
    profileData: voter.profileData,
    householdBooth: normalizeBooth(voter.boothNumber),
    votingAuditTrail: turnoutTrail(voter.profileData?.turnoutAudits),
    id: voter.id,
    voterCode: voter.id,
    epicNumber: voter.epicId,
    partNo,
    serialNo: voter.serialNumber ?? 0,
    fullName: voter.name,
    lastName: voter.lastName,
    familyId: voter.familyId || undefined,
    familyHead: voter.familyHead,
    kutumbPramukhSource: voter.kutumbPramukhSource,
    kutumbPramukhLocked: voter.kutumbPramukhLocked,
    hindiName: voter.marathiName,
    relativeName: voter.relativeName,
    relationType,
    gender: genderNormalized,
    age: voter.age,
    dob: voter.dob,
    mobile: voter.phone || undefined,
    alternatePhone: voter.alternatePhone || undefined,
    email: voter.email || undefined,
    address: voter.address,
    houseNo: voter.houseNo,
    constituency: voter.profileData?.constituency?.name || "",
    constituencyNo: String(voter.profileData?.constituency?.acNo ?? ""),
    prabhaag: voter.prabhaag,
    ward: voter.ward,
    gan: voter.village || voter.ward,
    boothNumber: numericBooth,
    pollingStation: voter.profileData?.booth?.pollingCentre || voter.boothName || boothInfo?.boothName || "",
    caste: voter.caste,
    occupation: voter.occupation,
    qualification: voter.qualification,
    bloodGroup: voter.bloodGroup || undefined,
    employmentStatus: voter.employmentStatus || undefined,
    incomeTier: voter.incomeTier || undefined,
    schemeBeneficiary: voter.scheme ? voter.scheme.split(",").map((s) => s.trim()).filter(Boolean) : [],
    politicalLeaning: normalizeVoterClassification(voter.classification),
    isInfluencer: voter.isImportant,
    voterSlipStatus: voter.profileData?.slipDispatches?.[0]?.status as ElectorRecord["voterSlipStatus"] || "NOT_GENERATED",
    verified: Boolean(voter.profileData?.quickFlagsJson?.verified),
    hasVoted: voter.isVoted || Boolean(voter.hasVoted),
    votedAt: voter.votedAt,
    votedByUserName: voter.votedBy,
    isVisited: voter.isVisited,
    isFavorite: voter.isFavourite,
    isHelped: voter.familyHead || voter.isImportant,
    isDeceased: voter.isDeceased,
    isOutside: voter.isOutside,
  };
}

export function CentralVoterProfile({
  voter: selectedVoter,
  isOpen,
  onClose,
  embedded = false,
  allVoters = [],
  allBooths = [],
  onSelectFamilyMember,
  onUpdateVoter,
  onBulkUpdateVoters,
}: CentralVoterProfileProps) {
  const ui = useUiText("karyakarta");
  const profile = useHouseholdProfile(isOpen ? selectedVoter : null, allVoters, mapDbVoterToRecord);
  const { voter, members: linkedVoters } = profile;
  const boothInfo = useMemo(() => {
    if (!voter) return undefined;
    return allBooths.find(
      (b) => normalizeBooth(b.boothNumber) === normalizeBooth(voter.boothNumber),
    );
  }, [allBooths, voter]);

  const familyMemberItems: LinkedFamilyMemberItem[] = useMemo(() => {
    return linkedVoters.map((m) => ({
      id: m.id,
      name: m.name,
      marathiName: m.marathiName,
      epicId: m.epicId,
      serialNumber: m.serialNumber,
      age: m.age,
      gender: m.gender,
      relation: m.relation,
      phone: m.phone,
      boothNumber: normalizeBooth(m.boothNumber),
      familyHead: m.familyHead,
      kutumbPramukhSource: m.kutumbPramukhSource ?? null,
      kutumbPramukhLocked: m.kutumbPramukhLocked,
      classification: m.classification,
    }));
  }, [linkedVoters]);

  const electorRecord = useMemo(() => {
    if (!voter) return null;
    return mapVoterToElector(voter, boothInfo);
  }, [voter, boothInfo]);

  if (!isOpen || !voter || !electorRecord) return null;

  const updateHousehold = (change: (row: VoterRecord) => VoterRecord) => {
    const updated = profile.updateMembers(change);
    const visible = new Map(allVoters.map((member) => [member.id, member]));
    onBulkUpdateVoters?.(updated.map((member) => {
      const row = visible.get(member.id);
      return row ? change({ ...row, familyId: member.familyId }) : member;
    }));
    const current = updated.find((m) => m.id === voter.id);
    if (current) onUpdateVoter?.(current);
  };

  const handleToggleKutumbPramukh = (voterId: string, nextValue: boolean) => {
    updateHousehold((row) => householdHeadChange(row, voterId, nextValue, Boolean(voter.familyId)));
  };

  const handleVoterUpdated = (partial: Partial<ElectorRecord> & { id: string }) => {
    updateHousehold((row) => row.id === partial.id ? {
      ...row,
      ...(partial.isFavorite !== undefined ? { isFavourite: partial.isFavorite } : {}),
      ...(partial.profileData ? { profileData: partial.profileData } : {}),
      ...(partial.politicalLeaning ? { classification: normalizeVoterClassification(partial.politicalLeaning) } : {}),
      ...(partial.houseNo !== undefined ? { houseNo: partial.houseNo } : {}),
      ...(partial.mobile !== undefined ? { phone: partial.mobile } : {}),
      ...(partial.schemeBeneficiary ? { scheme: partial.schemeBeneficiary.join(", ") } : {}),
    } : row);
  };

  const confirmTurnout = async (id: string, _time?: string, reason?: string) => {
    if (id !== voter.id) throw new Error("The selected voter changed.");
    const data = await saveTurnout(id, !electorRecord.hasVoted, reason);
    updateHousehold((row) => row.id === id ? {
      ...row, isVoted: data.isVoted, hasVoted: data.isVoted,
      votedAt: data.votedAt ?? undefined, votedBy: data.votedBy ?? undefined,
      profileData: { ...row.profileData, turnoutAudits: data.turnoutAudits },
    } : row);
  };

  const profileContent = (
    <VoterProfileDetailView
      key={voter.id}
      householdLoading={profile.loading}
      householdError={profile.failed}
      householdNeedsRegrouping={profile.needsRegrouping}
      voter={electorRecord}
      portalMode="KARYAKARTA"
      onBack={onClose}
      backLabel={embedded ? "Back to Search Voter" : "Close Profile"}
      familyId={voter.familyId}
      familyMembers={familyMemberItems}
      isKutumbPramukh={voter.familyHead}
      kutumbPramukhSource={voter.kutumbPramukhSource}
      kutumbPramukhLocked={Boolean(voter.kutumbPramukhLocked)}
      onToggleKutumbPramukh={handleToggleKutumbPramukh}
      onSelectFamilyMember={(memberId) => {
        const target =
          linkedVoters.find((m) => m.id === memberId) ||
          allVoters.find((m) => m.id === memberId);
        if (target && onSelectFamilyMember) {
          onSelectFamilyMember(target);
        }
      }}
      onApplyFamilySentiment={(_id, classification, memberIds) => {
        const ids = new Set(memberIds);
        updateHousehold((row) => ids.has(row.id) ? { ...row, classification } : row);
      }}
      onToggleTurnout={confirmTurnout}
      onVoterUpdated={handleVoterUpdated}
    />
  );

  if (embedded) {
    return profileContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="max-w-7xl mx-auto bg-slate-50 dark:bg-[#0B101A] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden relative p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={ui("Close voter profile")}
          className="fixed top-6 right-6 z-40 p-2 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 shadow-lg cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        {profileContent}
      </div>
    </div>
  );
}
