"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  X,
  ThumbsUp,
  HelpCircle,
  ThumbsDown,
  Scale,
  MapPin,
  Save,
  Navigation,
  FileText,
  Tag,
} from "lucide-react";
import { VoterRecord, VoterClassification } from "../../types/karyakarta.types";
import { useKaryakartaAuth } from "../../context/karyakarta-auth-context";

interface IndividualSurveyModalProps {
  voter: VoterRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedVoter: VoterRecord) => void;
}

const COMMON_SCHEMES = [
  "Mukhyamantri Ladki Bahin Yojana",
  "Pradhan Mantri Awas Yojana (PMAY)",
  "PM-KISAN Samman Nidhi",
  "Ayushman Bharat / Mahatma Phule Jan Arogya",
  "Student Free Bus Pass Scheme",
  "Senior Citizen Travel Concession",
  "Ujjwala Gas Yojana",
  "Svanidhi Street Vendor Loan",
];

const COMMON_DEMANDS = [
  "Road repaving and pothole fixing",
  "Low water pressure / irregular supply timing",
  "Stormwater drain cleaning & desilting",
  "Streetlights installation / maintenance",
  "Garbage collection frequency increase",
  "Senior citizen garden / walking track",
  "Youth sports ground / library facility",
];

const OCCUPATION_OPTIONS = [
  "Retail Trader / Merchant",
  "IT Professional / Software Engineer",
  "Government Employee / Officer",
  "Homemaker & Self-Help Group",
  "College Student",
  "Retired Professional",
  "Healthcare / Doctor / Nurse",
  "Small Business Owner",
  "Daily Wage / Construction",
  "Transport / Auto / Cab Driver",
];

export function IndividualSurveyModal({
  voter,
  isOpen,
  onClose,
  onSave,
}: IndividualSurveyModalProps) {
  const ui = useUiText("karyakarta");
  const { user } = useKaryakartaAuth();

  if (!isOpen || !voter) return null;

  // Form states initialized with voter current attributes
  const [classification, setClassification] = useState<VoterClassification>(
    voter.classification || "NEUTRAL"
  );
  const [isVisited, setIsVisited] = useState<boolean>(true); // default true upon survey submission
  const [caste, setCaste] = useState<string>(voter.caste || "");
  const [occupation, setOccupation] = useState<string>(voter.occupation || "");
  const [selectedSchemes, setSelectedSchemes] = useState<string[]>(
    voter.scheme ? voter.scheme.split(", ").filter(Boolean) : []
  );
  const [demand, setDemand] = useState<string>(voter.demand || "");
  const [candidateHelp, setCandidateHelp] = useState<string>(voter.candidateHelp || "");
  const [remarks, setRemarks] = useState<string>(voter.remarks || "");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isCapturingGps, setIsCapturingGps] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const toggleScheme = (sch: string) => {
    setSelectedSchemes((prev) =>
      prev.includes(sch) ? prev.filter((s) => s !== sch) : [...prev, sch]
    );
  };

  const handleCaptureGps = () => {
    setIsCapturingGps(true);
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsCoords({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          });
          setIsCapturingGps(false);
        },
        () => {
          // Fallback simulation for booth #101 coordinates
          setGpsCoords({ lat: 18.520432, lng: 73.856743 });
          setIsCapturingGps(false);
        },
        { timeout: 3000 }
      );
    } else {
      setGpsCoords({ lat: 18.520432, lng: 73.856743 });
      setIsCapturingGps(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const now = new Date();
    const formattedDate = now.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const updated: VoterRecord = {
      ...voter,
      classification,
      isVisited,
      caste: caste.trim(),
      occupation: occupation.trim(),
      scheme: selectedSchemes.join(", "),
      demand: demand.trim(),
      candidateHelp: candidateHelp.trim(),
      remarks: remarks.trim(),
      lastVisitDate: formattedDate,
      lastUpdated: `${formattedDate}, ${now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`,
      assignedKaryakartaId: user?.id || voter.assignedKaryakartaId,
    };

    setTimeout(() => {
      onSave(updated);
      setIsSubmitting(false);
      onClose();
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-400/30">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold leading-tight">
                  {ui("Doorstep Survey:")} {voter.name}
                </h3>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-cyan-300 border border-white/20">
                  {voter.epicId}
                </span>
              </div>
              <p className="text-xs text-purple-200 mt-0.5 font-marathi">
                {voter.marathiName} {ui("• Booth")} {voter.boothNumber} ({voter.boothName})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Section 1: Political Leaning / Classification */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
              {ui("Voter Leaning & Sentiment Classification")} <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setClassification("STRONG_SUPPORTER")}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  classification === "STRONG_SUPPORTER"
                    ? "border-2 border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                <ThumbsUp className="w-4 h-4 text-emerald-600" />
                <span className="text-[11px] font-bold">{ui("Strong Supporter")}</span>
              </button>

              <button
                type="button"
                onClick={() => setClassification("LEANING_SUPPORTER")}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  classification === "LEANING_SUPPORTER"
                    ? "border-2 border-teal-500 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                <ThumbsUp className="w-4 h-4 text-teal-600" />
                <span className="text-[11px] font-bold">{ui("Leaning Supporter")}</span>
              </button>

              <button
                type="button"
                onClick={() => setClassification("NEUTRAL")}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  classification === "NEUTRAL"
                    ? "border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                <Scale className="w-4 h-4 text-amber-600" />
                <span className="text-[11px] font-bold">{ui("Neutral / Undecided")}</span>
              </button>

              <button
                type="button"
                onClick={() => setClassification("LEANING_OPPOSITION")}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  classification === "LEANING_OPPOSITION"
                    ? "border-2 border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                <HelpCircle className="w-4 h-4 text-orange-600" />
                <span className="text-[11px] font-bold">{ui("Leaning Opposition")}</span>
              </button>

              <button
                type="button"
                onClick={() => setClassification("STRONG_OPPOSITION")}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                  classification === "STRONG_OPPOSITION"
                    ? "border-2 border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                <ThumbsDown className="w-4 h-4 text-rose-600" />
                <span className="text-[11px] font-bold">{ui("Strong Opposition")}</span>
              </button>
            </div>
          </div>

          {/* Section 2: Visit Confirmation & GPS */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isVisited}
                onChange={(e) => setIsVisited(e.target.checked)}
                className="w-4 h-4 text-[#2087FE] rounded border-slate-300 focus:ring-[#2087FE]"
              />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {ui("Mark as Visited (Doorstep completed)")}
              </span>
            </label>

            <div className="flex items-center gap-2">
              {gpsCoords ? (
                <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 rounded border border-emerald-200 flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  <span>{gpsCoords.lat}, {gpsCoords.lng}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={isCapturingGps}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                >
                  <Navigation className={`w-3.5 h-3.5 text-cyan-600 ${isCapturingGps ? "animate-spin" : ""}`} />
                  <span>{isCapturingGps ? ui("Capturing...") : ui("Pin GPS Location")}</span>
                </button>
              )}
            </div>
          </div>

          {/* Section 3: Caste & Occupation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Caste / Community")}
              </label>
              <input
                type="text"
                value={caste}
                onChange={(e) => setCaste(e.target.value)}
                placeholder={ui("e.g. Maratha, Brahmin, OBC, etc.")}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-purple-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Occupation / Profession")}
              </label>
              <select
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-purple-500 focus:outline-none font-medium"
              >
                <option value="">{ui("Select or leave blank")}</option>
                {OCCUPATION_OPTIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {ui(occ)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Section 4: Government Schemes Availed */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#2087FE]" />
              <span>{ui("Government Schemes Availed / Requested")}</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SCHEMES.map((sch) => {
                const isSelected = selectedSchemes.includes(sch);
                return (
                  <button
                    key={sch}
                    type="button"
                    onClick={() => toggleScheme(sch)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                      isSelected
                        ? "bg-purple-100 text-purple-900 border-purple-300 font-bold dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800"
                        : "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800/40 dark:text-slate-300 dark:border-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {isSelected ? "✓ " : "+ "}
                    {ui(sch)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 5: Specific Civic Demands */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
              <span>{ui("Specific Citizen Demand / Local Area Issue")}</span>
              <span className="text-[10px] text-slate-400 font-normal">{ui("Click suggestion to autofill")}</span>
            </label>
            <div className="flex flex-wrap gap-1 mb-2">
              {COMMON_DEMANDS.slice(0, 4).map((cd) => (
                <button
                  key={cd}
                  type="button"
                  onClick={() => setDemand(cd)}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                >
                  + {cd}
                </button>
              ))}
            </div>
            <textarea
              value={demand}
              onChange={(e) => setDemand(e.target.value)}
              placeholder={ui("Record local grievance, drainage, street, water, or housing query...")}
              rows={2}
              className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-purple-500 focus:outline-none"
            />
          </div>

          {/* Section 6: Candidate Past Help & Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Candidate Help Provided in Past")}
              </label>
              <input
                type="text"
                value={candidateHelp}
                onChange={(e) => setCandidateHelp(e.target.value)}
                placeholder={ui("e.g. Medical aid, school admission, ration card")}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-[#2087FE] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Cadre Remarks / Follow-up Notes")}
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={ui("e.g. Influential in Somwar Ali, visit again")}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:ring-2 focus:ring-[#2087FE] focus:outline-none"
              />
            </div>
          </div>

          {/* Actions Footer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#2087FE] to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 cursor-pointer transition-all disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? ui("Saving Survey...") : ui("Save Doorstep Survey")}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
