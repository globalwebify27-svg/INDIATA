"use client";

import React, { useMemo } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import {
  VoterProfileDetailView,
  type LinkedFamilyMemberItem,
} from "@/components/candidate/modules/voter-profile-detail-view";
import type { ElectorRecord } from "@/components/candidate/modules/voter-management-view";
import {
  ActivityLogRecord,
  IssueTicket,
  PollingBooth,
  VoterClassification,
  VoterRecord,
  normalizeVoterClassification,
} from "../../types/karyakarta.types";

interface CentralVoterProfileProps {
  voter: VoterRecord | null;
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
  allVoters?: VoterRecord[];
  allBooths?: PollingBooth[];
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

function normalizeSurname(fullName: string): string {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean);
  const last = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return (last ?? "").toUpperCase();
}

function normalizeHouse(houseNo?: string | null): string {
  return (houseNo || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normalizeBooth(booth?: string | null): string {
  return (booth || "").trim().replace(/^#/, "");
}

function mapVoterToElector(voter: VoterRecord, boothInfo?: PollingBooth): ElectorRecord {
  const numericBooth = Number(normalizeBooth(voter.boothNumber)) || 101;
  const partMatch = voter.electoralPart?.match(/\d+/);
  const partNo = partMatch ? Number(partMatch[0]) : numericBooth;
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
    id: voter.id,
    voterCode: voter.id,
    epicNumber: voter.epicId,
    partNo,
    serialNo: voter.serialNumber ?? 1,
    fullName: voter.name,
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
    constituency: "Kasba Peth Assembly",
    constituencyNo: "215",
    prabhaag: voter.prabhaag,
    ward: voter.ward,
    gan: voter.village || voter.ward,
    boothNumber: numericBooth,
    pollingStation: boothInfo?.boothName || voter.boothName || `Booth #${numericBooth}`,
    caste: voter.caste,
    occupation: voter.occupation,
    qualification: voter.qualification,
    bloodGroup: voter.bloodGroup || undefined,
    employmentStatus: voter.employmentStatus || undefined,
    incomeTier: voter.incomeTier || undefined,
    schemeBeneficiary: voter.scheme ? voter.scheme.split(",").map((s) => s.trim()).filter(Boolean) : [],
    politicalLeaning: normalizeVoterClassification(voter.classification),
    isInfluencer: voter.isImportant,
    voterSlipStatus: "GENERATED",
    verified: voter.status !== "Quarantined",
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
  voter,
  isOpen,
  onClose,
  embedded = false,
  allVoters = [],
  allBooths = [],
  onOpenSurvey,
  onPrintSlip,
  onRaiseIssue,
  onToggleImportant,
  onSelectFamilyMember,
  onToggleTurnout,
  onUpdateVoter,
  onBulkUpdateVoters,
}: CentralVoterProfileProps) {
  const boothInfo = useMemo(() => {
    if (!voter) return undefined;
    return allBooths.find(
      (b) => normalizeBooth(b.boothNumber) === normalizeBooth(voter.boothNumber),
    );
  }, [allBooths, voter]);

  // Match linked family members by familyId OR (same booth + normalized houseNo + surname)
  const linkedVoters = useMemo(() => {
    if (!voter) return [];
    const targetHouse = normalizeHouse(voter.houseNo);
    const targetSurname = normalizeSurname(voter.name);
    const targetBooth = normalizeBooth(voter.boothNumber);

    const matched = allVoters.filter((v) => {
      if (voter.familyId && v.familyId === voter.familyId) return true;
      if (
        targetHouse &&
        targetSurname &&
        normalizeBooth(v.boothNumber) === targetBooth &&
        normalizeHouse(v.houseNo) === targetHouse &&
        normalizeSurname(v.name) === targetSurname
      ) {
        return true;
      }
      return v.id === voter.id;
    });

    return matched.length > 0 ? matched : [voter];
  }, [allVoters, voter]);

  // Identify Kutumb Pramukh in household (preserving locked/manual overrides, otherwise auto most-frequent relativeName)
  const resolvedHeadId = useMemo(() => {
    if (!voter) return "";
    const manualLocked = linkedVoters.find((m) => m.kutumbPramukhLocked && m.familyHead);
    if (manualLocked) return manualLocked.id;
    const explicitHead = linkedVoters.find((m) => m.familyHead);
    if (explicitHead) return explicitHead.id;
    if (linkedVoters.length < 2) return "";

    const relCounts = new Map<string, number>();
    for (const m of linkedVoters) {
      const rel = (m.relativeName || "").trim().toUpperCase();
      if (rel) relCounts.set(rel, (relCounts.get(rel) ?? 0) + 1);
    }
    const topRel = Array.from(relCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (topRel) {
      const match = linkedVoters.find((m) =>
        m.name.trim().toUpperCase().includes(topRel.split(" ")[0] || topRel),
      );
      if (match) return match.id;
    }
    return [...linkedVoters].sort((a, b) => b.age - a.age)[0]?.id || "";
  }, [linkedVoters, voter]);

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
      familyHead: m.id === resolvedHeadId || m.familyHead,
      kutumbPramukhSource: m.kutumbPramukhSource ?? (m.familyHead ? "AUTO" : null),
      kutumbPramukhLocked: m.kutumbPramukhLocked,
      classification: m.classification,
    }));
  }, [linkedVoters, resolvedHeadId]);

  const electorRecord = useMemo(() => {
    if (!voter) return null;
    return mapVoterToElector(voter, boothInfo);
  }, [voter, boothInfo]);

  if (!isOpen || !voter || !electorRecord) return null;

  const isCurrentKutumbPramukh =
    voter.familyHead || (voter.id === resolvedHeadId && !voter.kutumbPramukhLocked);
  const currentSource: "AUTO" | "MANUAL" | null =
    voter.kutumbPramukhSource ?? (isCurrentKutumbPramukh ? "AUTO" : null);

  const handleToggleKutumbPramukh = async (voterId: string, nextValue: boolean) => {
    try {
      await apiFetch(`/voters/${voterId}/kutumb-pramukh`, {
        method: "PATCH",
        body: JSON.stringify({ isKutumbPramukh: nextValue, lockOverride: nextValue }),
      });
    } catch {
      // Offline/demo state continues seamlessly via local callbacks
    }

    if (onBulkUpdateVoters && linkedVoters.length > 0) {
      const updatedFamily = linkedVoters.map((m) => {
        if (m.id === voterId) {
          return {
            ...m,
            familyHead: nextValue,
            isImportant: nextValue,
            kutumbPramukhSource: (nextValue ? "MANUAL" : null) as "MANUAL" | null,
            kutumbPramukhLocked: nextValue,
          };
        }
        return nextValue
          ? { ...m, familyHead: false, isImportant: false }
          : m;
      });
      onBulkUpdateVoters(updatedFamily);
    }

    if (onUpdateVoter) {
      onUpdateVoter({
        ...voter,
        familyHead: nextValue,
        isImportant: nextValue,
        kutumbPramukhSource: nextValue ? "MANUAL" : null,
        kutumbPramukhLocked: nextValue,
      });
    } else if (onToggleImportant && voter.isImportant !== nextValue) {
      onToggleImportant(voter.id);
    }
  };

  const handleApplyFamilySentiment = async (familyId: string, nextCls: string) => {
    const normalized = normalizeVoterClassification(nextCls) as VoterClassification;
    try {
      await apiFetch(`/households/${encodeURIComponent(familyId)}/sentiment`, {
        method: "PATCH",
        body: JSON.stringify({ classification: normalized }),
      });
    } catch {
      // Fallback to local update in demo mode
    }

    if (onBulkUpdateVoters && linkedVoters.length > 0) {
      onBulkUpdateVoters(
        linkedVoters.map((m) => ({
          ...m,
          classification: normalized,
        })),
      );
    }
    if (onUpdateVoter) {
      onUpdateVoter({
        ...voter,
        classification: normalized,
      });
    }
  };

  const handleVoterUpdated = async (partial: Partial<ElectorRecord> & { id: string }) => {
    if (partial.politicalLeaning) {
      const nextCls = normalizeVoterClassification(partial.politicalLeaning);
      try {
        await apiFetch(`/voters/${partial.id}/classification`, {
          method: "PATCH",
          body: JSON.stringify({ classification: nextCls }),
        });
      } catch {
        // Offline/demo fallback
      }
      onUpdateVoter?.({
        ...voter,
        classification: nextCls,
      });
    }
  };

  const profileContent = (
    <VoterProfileDetailView
      voter={electorRecord}
      portalMode="KARYAKARTA"
      onBack={onClose}
      backLabel={embedded ? "Back to Search Voter" : "Close Profile"}
      familyId={voter.familyId}
      familyMembers={familyMemberItems}
      isKutumbPramukh={isCurrentKutumbPramukh}
      kutumbPramukhSource={currentSource}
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
      onApplyFamilySentiment={handleApplyFamilySentiment}
      onToggleTurnout={onToggleTurnout}
      onVoterUpdated={handleVoterUpdated}
      onOpenExternalSurvey={onOpenSurvey ? () => onOpenSurvey(voter) : undefined}
      onOpenExternalIssue={onRaiseIssue ? () => onRaiseIssue(voter) : undefined}
      onOpenExternalSlip={onPrintSlip ? () => onPrintSlip(voter) : undefined}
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
          aria-label="Close voter profile"
          className="fixed top-6 right-6 z-40 p-2 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 shadow-lg cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        {profileContent}
      </div>
    </div>
  );
}
