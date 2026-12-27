"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useRef } from "react";
import { ClipboardCheck, HelpCircle, MapPin, Plus, X, WifiOff, CloudUpload } from "lucide-react";
import type { ElectorRecord } from "../voter-management-view";
import { useMasterFilterOptions } from "@/lib/master-options";

export interface ConductSurveySubmission {
  surveyId: string;
  timestamp: string;
  gpsTag: string;
  surveyorName: string;
  mobile: string;
  residencyStatus: string;
  confirmedFamilyVotes: number;
  primaryOccupation: string;
  employmentStatus: string;
  incomeTier: string;
  welfareSchemes: string[];
  needsSchemeHelp: boolean;
  communityGroups: string[];
  politicalLeaning:
    | "STRONG_SUPPORTER"
    | "LEANING_SUPPORTER"
    | "NEUTRAL"
    | "LEANING_OPPOSITION"
    | "STRONG_OPPOSITION";
  politicalOrientationLabel: string;
  estimatedVoteInfluenceCount?: number;
  psychologyNote?: string;
  saveOfflineOnly: boolean;
}

interface ConductSurveyModalProps {
  isOpen: boolean;
  onClose: () => void;
  voter: ElectorRecord;
  surveyorName?: string;
  initialPoliticalLeaning:
    | "STRONG_SUPPORTER"
    | "LEANING_SUPPORTER"
    | "NEUTRAL"
    | "LEANING_OPPOSITION"
    | "STRONG_OPPOSITION";
  initialSchemes: string[];
  initialCommunityGroups: string[];
  onSubmitSurvey: (submission: ConductSurveySubmission) => void;
}

const ORIENTATION_LABEL_TO_CODE: Record<
  string,
  ConductSurveySubmission["politicalLeaning"]
> = {
  "Strong Supporter": "STRONG_SUPPORTER",
  "Leaning Supporter": "LEANING_SUPPORTER",
  "Neutral / Undecided": "NEUTRAL",
  "Leaning Opposition": "LEANING_OPPOSITION",
  "Strong Opposition": "STRONG_OPPOSITION",
};

const CODE_TO_ORIENTATION_LABEL: Record<
  ConductSurveySubmission["politicalLeaning"],
  string
> = {
  STRONG_SUPPORTER: "Strong Supporter",
  LEANING_SUPPORTER: "Leaning Supporter",
  NEUTRAL: "Neutral / Undecided",
  LEANING_OPPOSITION: "Leaning Opposition",
  STRONG_OPPOSITION: "Strong Opposition",
};

function FieldLabelWithTooltip({ label, tip }: { label: string; tip: string }) {
  return (
    <div className="flex items-center gap-1.5 mb-1.5">
      <span className="font-bold text-slate-700 dark:text-slate-300 text-xs">{label}</span>
      <span
        title={tip}
        className="inline-flex items-center text-slate-400 hover:text-blue-600 cursor-help"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </span>
    </div>
  );
}

export function ConductSurveyModal({
  isOpen,
  onClose,
  voter,
  surveyorName = "Anand Shinde (Candidate)",
  initialPoliticalLeaning,
  initialSchemes,
  initialCommunityGroups,
  onSubmitSurvey,
}: ConductSurveyModalProps) {
  const ui = useUiText("voters");
  const { getActiveNames } = useMasterFilterOptions();

  const residencyOptions = getActiveNames("Residency Status");
  const occupationOptions = getActiveNames("Primary Occupation");
  const employmentOptions = getActiveNames("Employment Status");
  const incomeOptions = getActiveNames("Estimated Income Tier");
  const schemeOptions = getActiveNames("Government Welfare Schemes");
  const communityOptions = getActiveNames("Community & Stakeholder Groups");
  const orientationOptions = getActiveNames("Political Interest / Orientation");

  const [surveyId] = useState(() => `#SUR-${Math.floor(10000 + Math.random() * 89999)}`);
  const [timestamp] = useState(() =>
    new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  );

  const [mobile, setMobile] = useState(voter.mobile || "+91 97654 32110");
  const [residencyStatus, setResidencyStatus] = useState("Living at Address");
  const [confirmedFamilyVotes, setConfirmedFamilyVotes] = useState(4);
  const [primaryOccupation, setPrimaryOccupation] = useState(
    voter.occupation || occupationOptions[0] || "Business"
  );
  const [employmentStatus, setEmploymentStatus] = useState(
    employmentOptions[0] || "Self-Employed / Business Owner"
  );
  const [incomeTier, setIncomeTier] = useState(incomeOptions[2] || "Middle Income Tier (MIG)");
  const [selectedSchemes, setSelectedSchemes] = useState<string[]>(initialSchemes);
  const [needsSchemeHelp, setNeedsSchemeHelp] = useState(false);
  const [selectedCommunities, setSelectedCommunities] = useState<string[]>(
    initialCommunityGroups.length > 0 ? initialCommunityGroups : ["Not Disclosed"]
  );
  const [communityToAdd, setCommunityToAdd] = useState("");
  const [orientationLabel, setOrientationLabel] = useState(
    CODE_TO_ORIENTATION_LABEL[initialPoliticalLeaning] || "Neutral / Undecided"
  );
  const [estimatedVoteInfluenceCount, setEstimatedVoteInfluenceCount] = useState("");
  const [psychologyNote, setPsychologyNote] = useState("");

  const prevOpenRef = useRef(false);
  const prevVoterIdRef = useRef(voter.id);

  useEffect(() => {
    const justOpened = isOpen && !prevOpenRef.current;
    const voterChangedWhileOpen = isOpen && prevVoterIdRef.current !== voter.id;

    if (justOpened || voterChangedWhileOpen) {
      setMobile(voter.mobile || "+91 97654 32110");
      setResidencyStatus(
        voter.isDeceased
          ? "Deceased"
          : voter.isOutside
          ? "Shifted / Outside Constituency"
          : residencyOptions[0] || "Living at Address"
      );
      setConfirmedFamilyVotes(4);
      setPrimaryOccupation(voter.occupation || occupationOptions[0] || "Business");
      setEmploymentStatus(employmentOptions[0] || "Self-Employed / Business Owner");
      setIncomeTier(incomeOptions[2] || "Middle Income Tier (MIG)");
      setSelectedSchemes(initialSchemes);
      setNeedsSchemeHelp(false);
      setSelectedCommunities(
        initialCommunityGroups.length > 0 ? initialCommunityGroups : ["Not Disclosed"]
      );
      setCommunityToAdd("");
      setOrientationLabel(
        CODE_TO_ORIENTATION_LABEL[initialPoliticalLeaning] || "Neutral / Undecided"
      );
      setEstimatedVoteInfluenceCount("");
      setPsychologyNote("");
    }

    prevOpenRef.current = isOpen;
    prevVoterIdRef.current = voter.id;
    // Only reset local draft state when opening the modal or switching voters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, voter.id]);

  if (!isOpen) return null;

  const toggleScheme = (name: string) => {
    setSelectedSchemes((prev) =>
      prev.includes(name) ? prev.filter((s) => s !== name) : [...prev, name]
    );
  };

  const handleAddCommunity = (value: string) => {
    if (!value) return;
    if (value === "Not Associated" || value === "Not Disclosed") {
      setSelectedCommunities([value]);
    } else {
      setSelectedCommunities((prev) => {
        const filtered = prev.filter(
          (g) => g !== "Not Associated" && g !== "Not Disclosed"
        );
        return filtered.includes(value) ? filtered : [...filtered, value];
      });
    }
    setCommunityToAdd("");
  };

  const handleSave = (saveOfflineOnly: boolean) => {
    const mappedCode =
      ORIENTATION_LABEL_TO_CODE[orientationLabel] ||
      (orientationLabel.toLowerCase().includes("strong supporter")
        ? "STRONG_SUPPORTER"
        : orientationLabel.toLowerCase().includes("leaning supporter")
        ? "LEANING_SUPPORTER"
        : orientationLabel.toLowerCase().includes("leaning opposition")
        ? "LEANING_OPPOSITION"
        : orientationLabel.toLowerCase().includes("strong opposition")
        ? "STRONG_OPPOSITION"
        : "NEUTRAL");

    const parsedInfluenceCount =
      estimatedVoteInfluenceCount.trim() === ""
        ? undefined
        : Math.max(0, Number.parseInt(estimatedVoteInfluenceCount, 10) || 0);
    const trimmedPsychologyNote = psychologyNote.trim() || undefined;

    onSubmitSurvey({
      surveyId,
      timestamp,
      gpsTag: "18.5089° N, 73.8152° E",
      surveyorName,
      mobile: mobile.trim(),
      residencyStatus,
      confirmedFamilyVotes,
      primaryOccupation,
      employmentStatus,
      incomeTier,
      welfareSchemes: selectedSchemes,
      needsSchemeHelp,
      communityGroups: selectedCommunities,
      politicalLeaning: mappedCode,
      politicalOrientationLabel: orientationLabel,
      estimatedVoteInfluenceCount: parsedInfluenceCount,
      psychologyNote: trimmedPsychologyNote,
      saveOfflineOnly,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-scaleUp">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Conduct Voter Survey")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {ui("Dropdown options synced live from Sidebar → Filters & Master Options")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* 1. Auto-Populated Header & Session Context */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {ui("Target Voter")}
                </span>
                <span className="font-black text-sm text-slate-900 dark:text-white">
                  {voter.fullName}
                </span>{" "}
                <span className="font-mono text-blue-600 dark:text-blue-400 font-bold">
                  ({voter.epicNumber})
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {ui("Booth #")}{voter.boothNumber}
                </span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {ui("Part")} {voter.partNo}
                </span>
                <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {ui("Sr #")}{voter.serialNo}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-500">
              <span>
                {ui("Surveyor:")} <strong className="text-slate-700 dark:text-slate-200">{surveyorName}</strong> {ui("•")}{" "}
                <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{surveyId}</span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <MapPin className="w-3 h-3 text-emerald-500" />
                {timestamp} {ui("• 18.5089° N, 73.8152° E")}
              </span>
            </div>
          </div>

          {/* Section A: Contact & Household Status */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-black text-[11px] uppercase tracking-wider text-slate-500">
              {ui("A. Contact & Household Status")}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabelWithTooltip
                  label={ui("Mobile No.")}
                  tip="Pre-filled from electoral roll; updating this modifies the voter's primary phone number."
                />
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                />
              </div>

              <div>
                <FieldLabelWithTooltip
                  label={ui("Residency Status")}
                  tip="Selecting Shifted/Outside or Deceased updates Outside and Deceased voter counts."
                />
                <select
                  value={residencyStatus}
                  onChange={(e) => setResidencyStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  {residencyOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabelWithTooltip
                  label={ui("Confirmed Family Votes")}
                  tip="Total confirmed votes from this voter's household."
                />
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={confirmedFamilyVotes}
                  onChange={(e) => setConfirmedFamilyVotes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Section B: Occupation & Welfare Schemes */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-black text-[11px] uppercase tracking-wider text-slate-500">
              {ui("B. Occupation & Welfare Schemes")}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabelWithTooltip
                  label={ui("Primary Occupation")}
                  tip="Managed centrally under Sidebar → Filters & Master Options."
                />
                <select
                  value={primaryOccupation}
                  onChange={(e) => setPrimaryOccupation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  {occupationOptions.map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabelWithTooltip
                  label={ui("Employment Status")}
                  tip="Managed centrally under Sidebar → Filters & Master Options."
                />
                <select
                  value={employmentStatus}
                  onChange={(e) => setEmploymentStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  {employmentOptions.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabelWithTooltip
                  label={ui("Estimated Income Tier")}
                  tip="Managed centrally under Sidebar → Filters & Master Options."
                />
                <select
                  value={incomeTier}
                  onChange={(e) => setIncomeTier(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
                >
                  {incomeOptions.map((inc) => (
                    <option key={inc} value={inc}>
                      {inc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-1">
              <FieldLabelWithTooltip
                label={ui("Availing Government Welfare Schemes")}
                tip="Select all welfare schemes currently received by this voter/household."
              />
              <div className="flex flex-wrap gap-2">
                {schemeOptions.map((scheme) => {
                  const active = selectedSchemes.includes(scheme);
                  return (
                    <button
                      key={scheme}
                      type="button"
                      onClick={() => toggleScheme(scheme)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        active
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {scheme}
                    </button>
                  );
                })}
              </div>
              <label className="inline-flex items-center gap-2 mt-2.5 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needsSchemeHelp}
                  onChange={(e) => setNeedsSchemeHelp(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                {ui("Needs Scheme Help (flag household for Karyakarta scheme assistance desk)")}
              </label>
            </div>
          </div>

          {/* Section C: Community & Stakeholder Groups */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-black text-[11px] uppercase tracking-wider text-slate-500">
              {ui("C. Community & Stakeholder Groups")}
            </h4>
            <FieldLabelWithTooltip
              label={ui("Community & Stakeholder Groups")}
              tip="Voluntarily declared or directly validated memberships only; never inferred from elector name, caste, religion, or address."
            />
            <div className="flex flex-wrap gap-2">
              {selectedCommunities.map((grp) => (
                <span
                  key={grp}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 font-bold text-[11px]"
                >
                  {grp}
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCommunities((prev) => prev.filter((item) => item !== grp))
                    }
                    className="hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <select
                value={communityToAdd}
                onChange={(e) => handleAddCommunity(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold cursor-pointer"
              >
                <option value="">{ui("+ Select Community / Stakeholder Group...")}</option>
                {communityOptions.map((cg) => (
                  <option key={cg} value={cg}>
                    {cg}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => communityToAdd && handleAddCommunity(communityToAdd)}
                className="px-3 py-2 rounded-xl bg-teal-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {ui("Add")}
              </button>
            </div>
          </div>

          {/* Section D: Political Interest & Grassroots Orientation (Role-Restricted) */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-1.5">
              <h4 className="font-black text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {ui("D. Political Interest & Grassroots Orientation")}{" "}
                <span className="font-semibold normal-case text-slate-400">
                  {ui("(Role-Restricted)")}
                </span>
              </h4>
              <span
                title={ui("Role-restricted field recorded only from explicit field survey interactions.")}
                className="inline-flex items-center text-slate-400 hover:text-blue-600 cursor-help"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <FieldLabelWithTooltip
                  label={ui("Political Orientation")}
                  tip="Role-restricted field recorded only from explicit field survey interactions."
                />
                <select
                  value={orientationLabel}
                  onChange={(e) => setOrientationLabel(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold cursor-pointer"
                >
                  {orientationOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabelWithTooltip
                  label={ui("Estimated Vote Influence Count")}
                  tip="Estimated number of household or neighborhood votes this voter can influence."
                />
                <input
                  type="number"
                  min={0}
                  value={estimatedVoteInfluenceCount}
                  onChange={(e) => setEstimatedVoteInfluenceCount(e.target.value)}
                  placeholder="e.g. 20"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                />
              </div>
            </div>

            <div>
              <FieldLabelWithTooltip
                label={ui("Personality & Voter Psychology Note")}
                tip="Field observation on voter influence, civic priorities, and local sentiment."
              />
              <textarea
                rows={2}
                value={psychologyNote}
                onChange={(e) => setPsychologyNote(e.target.value)}
                placeholder={ui("Respected elder in society block. Values civic delivery and water pipeline maintenance. Direct influence on 20-25 shopkeeper families in lane 3.")}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium resize-y"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            {ui("Cancel")}
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <WifiOff className="w-3.5 h-3.5" />
            {ui("Save Offline")}
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {ui("Save & Sync to Master DB")}
          </button>
        </div>
      </div>
    </div>
  );
}
