import { useEffect, useMemo, useState } from "react";
import { groupHouseholds, householdIdentity, type HouseholdVoter } from "@rajtantra/common-types";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

type ProfileRow = HouseholdVoter & {
  familyId?: string;
  householdBooth?: string;
  serialNo?: number;
};

interface ProfileSnapshot<T> {
  voter: T;
  members: T[];
  needsRegrouping: boolean;
}

export function useHouseholdProfile<T extends ProfileRow>(
  selected: T | null,
  candidates: T[],
  mapRecord: (db: HouseholdVoter) => T,
) {
  const id = selected?.id;
  const [snapshot, setSnapshot] = useState<ProfileSnapshot<T> | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  useEffect(() => {
    setSnapshot(null);
    setFailedId(null);
    if (!id || IS_DEV_PREVIEW) return;
    const controller = new AbortController();
    apiFetch<HouseholdVoter & { householdMembers: HouseholdVoter[]; householdNeedsRegrouping?: boolean }>(
      `/voters/${encodeURIComponent(id)}`, { signal: controller.signal },
    ).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (data.id !== id) throw new Error("Profile response belongs to another voter.");
      const voter = mapRecord(data);
      // Older servers omit the selected voter. Include it once, regardless of API ordering.
      const members = [voter, ...(data.householdMembers ?? [])
        .filter((row) => row.id !== id).map(mapRecord)
        .filter((row) => !row.familyId || row.familyId === voter.familyId)
        .map((row) => ({ ...row, familyId: voter.familyId }))];
      setSnapshot({ voter, members, needsRegrouping: Boolean(data.householdNeedsRegrouping) });
    }).catch(() => {
      if (!controller.signal.aborted) setFailedId(id);
    });
    return () => controller.abort();
  }, [id, mapRecord]);

  const detail = snapshot && snapshot.voter.id === id ? snapshot : null;
  const voter = detail?.voter ?? selected;
  const loading = Boolean(id && !IS_DEV_PREVIEW && !detail && failedId !== id);
  const failed = Boolean(id && failedId === id);
  const members = useMemo(() => {
    if (!voter) return [];
    if (loading || failed || detail?.needsRegrouping) return [voter];
    if (voter.familyId && detail) return detail.members;
    // A preview may only compare unassigned voters, or records sharing one demo ID.
    const asRollRow = (row: T) => ({
      ...row,
      original: row,
      boothNumber: row.householdBooth ?? row.boothNumber,
      serialNumber: row.serialNumber ?? row.serialNo,
    });
    const selectedRow = asRollRow(voter);
    const identity = householdIdentity(selectedRow);
    if (!identity) return [voter];
    const rows = [selectedRow];
    for (const candidate of candidates) {
      if (candidate.id === voter.id || (candidate.familyId || undefined) !== (voter.familyId || undefined) ||
        String(candidate.householdBooth ?? candidate.boothNumber ?? "").trim() !== String(selectedRow.boothNumber).trim()) continue;
      const row = asRollRow(candidate);
      if (householdIdentity(row)?.key === identity.key) rows.push(row);
    }
    const group = groupHouseholds(rows).find(({ members }) => members.some((m) => m.id === voter.id));
    return group?.members.map((m) => m.original) ?? [voter];
  }, [voter, candidates, detail, loading, failed]);

  const updateMembers = (change: (row: T) => T) => {
    const updated = members.map(change);
    const current = updated.find((row) => row.id === id);
    if (current) {
      setSnapshot((previous) => {
        if (previous && previous.voter.id !== id) return previous;
        if (!previous) return { voter: current, members: updated, needsRegrouping: false };
        return { ...previous, voter: change(previous.voter), members: previous.members.map(change) };
      });
    }
    return updated;
  };

  return { voter, members, loading, failed, needsRegrouping: detail?.needsRegrouping, updateMembers };
}

export function householdHeadChange<T extends { id: string; familyHead?: boolean; kutumbPramukhLocked?: boolean }>(
  member: T,
  targetId: string,
  enabled: boolean,
  hasSavedFamily: boolean,
) {
  if (member.id !== targetId && (!enabled || !hasSavedFamily)) return member;
  const selected = member.id === targetId && enabled;
  return {
    ...member,
    ...("isImportant" in member && (member.familyHead || selected) ? { isImportant: selected } : {}),
    familyHead: selected,
    kutumbPramukhSource: selected ? "MANUAL" as const : null,
    kutumbPramukhLocked: selected,
  };
}
