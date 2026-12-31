"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import { useImageUpload, imageSource } from "@/hooks/use-image-upload";
import React, { useState, useEffect, useMemo } from "react";
import { Camera, Check, Edit3, Image as ImageIcon, RotateCcw, Trash2, Upload, X } from "lucide-react";
import type { ElectorRecord } from "../voter-management-view";
import { useMasterFilterOptions } from "@/lib/master-options";

export type EditSectionMode =
  | "hero_profile"
  | "roll_details"
  | "personal_info"
  | "occupation_welfare";

export type EditVoterSectionPayload =
  | {
      section: "hero_profile";
      values: {
        photoUrl?: string;
        coverImage?: string;
        fullName: string;
        age: number;
        gender: "MALE" | "FEMALE" | "OTHER";
        mobile: string;
      };
    }
  | {
      section: "roll_details";
      values: {
        fullName: string;
        epicNumber: string;
        partNo: number;
        serialNo: number;
        houseNo: string;
        prabhaag: string;
        assemblySegment: string;
        address: string;
      };
    }
  | {
      section: "personal_info";
      values: {
        fullName: string;
        relativeName: string;
        gender: "MALE" | "FEMALE" | "OTHER";
        bloodGroup: string;
        dob: string;
        age: number;
        mobile: string;
        alternateContact: string;
        email: string;
        qualification: string;
        caste: string;
      };
    }
  | {
      section: "occupation_welfare";
      values: {
        occupation: string;
        employmentStatus: string;
        incomeTier: string;
        welfareSchemes: string[];
      };
    };

export const DEFAULT_HERO_COVER_GRADIENT =
  "linear-gradient(135deg, #070B14 0%, #0F172A 50%, #0B132B 100%)";

const COVER_PRESETS = [
  { label: "Midnight Navy", value: DEFAULT_HERO_COVER_GRADIENT },
  { label: "Royal Indigo", value: "linear-gradient(135deg, #1E1B4B 0%, #312E81 55%, #0F172A 100%)" },
  { label: "Emerald Civic", value: "linear-gradient(135deg, #022C22 0%, #064E3B 55%, #0F172A 100%)" },
  { label: "Saffron Slate", value: "linear-gradient(135deg, #431407 0%, #7C2D12 50%, #0F172A 100%)" },
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function cleanPlaceholder(value?: string | null): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed || /^(not\s+available|n\/a|na|—|-)$/i.test(trimmed)) return "";
  return trimmed;
}

const SECTION_META: Record<EditSectionMode, { title: string; subtitle: string }> = {
  hero_profile: {
    title: "Edit Profile Photo, Cover & Personal Summary",
    subtitle: "Updates only the voter hero card image, cover banner, and personal summary",
  },
  roll_details: {
    title: "Edit Electoral Roll & Address Details",
    subtitle: "Updates only official EPIC roll numbers, part/serial, and residential address",
  },
  personal_info: {
    title: "Edit Basic & Personal Identification",
    subtitle: "Updates only personal identification, contact numbers, qualification, and caste cluster",
  },
  occupation_welfare: {
    title: "Edit Occupation & Welfare Schemes",
    subtitle: "Updates only occupation, employment status, income tier, and welfare scheme records",
  },
};

interface EditVoterProfileModalProps {
  isOpen: boolean;
  section: EditSectionMode;
  onClose: () => void;
  voter: ElectorRecord;
  photoUrl?: string;
  coverImage?: string;
  alternateContact: string;
  employmentStatus: string;
  incomeTier: string;
  welfareSchemes: string[];
  onSave: (payload: EditVoterSectionPayload) => Promise<boolean>;
}

export function EditVoterProfileModal({
  isOpen,
  section,
  onClose,
  voter,
  photoUrl,
  coverImage,
  alternateContact,
  employmentStatus,
  incomeTier,
  welfareSchemes,
  onSave,
}: EditVoterProfileModalProps) {
  const ui = useUiText("voters");
  const { getActiveNames } = useMasterFilterOptions();
  const occupationOptions = getActiveNames("Primary Occupation");
  const employmentOptions = getActiveNames("Employment Status");
  const incomeOptions = getActiveNames("Estimated Income Tier");
  const schemeOptions = getActiveNames("Government Welfare Schemes");
  const qualificationOptions = getActiveNames("Educational Qualification");
  const casteOptions = getActiveNames("Caste / Social Category");

  // Hero profile states
  const [heroPhotoUrl, setHeroPhotoUrl] = useState(cleanPlaceholder(photoUrl));
  const [heroCoverImage, setHeroCoverImage] = useState(cleanPlaceholder(coverImage));
  const [imageError, setImageError] = useState<string | null>(null);
  const images = useImageUpload();

  // Shared / section-specific form states (initialized strictly on open)
  const [fullName, setFullName] = useState(cleanPlaceholder(voter.fullName));
  const [relativeName, setRelativeName] = useState(cleanPlaceholder(voter.relativeName));
  const [age, setAge] = useState(voter.age && voter.age >= 1 ? String(voter.age) : "");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">(voter.gender || "OTHER");
  const [bloodGroup, setBloodGroup] = useState(cleanPlaceholder(voter.bloodGroup));
  const [dob, setDob] = useState(cleanPlaceholder(voter.dob));
  const [mobile, setMobile] = useState(cleanPlaceholder(voter.mobile));
  const [altPhone, setAltPhone] = useState(cleanPlaceholder(alternateContact));
  const [email, setEmail] = useState(cleanPlaceholder(voter.email));
  const [qualification, setQualification] = useState(cleanPlaceholder(voter.qualification));
  const [caste, setCaste] = useState(cleanPlaceholder(voter.caste));

  // Roll & address states
  const [epicNumber, setEpicNumber] = useState(cleanPlaceholder(voter.epicNumber));
  const [partNo, setPartNo] = useState(voter.partNo && voter.partNo > 0 ? String(voter.partNo) : "");
  const [serialNo, setSerialNo] = useState(voter.serialNo && voter.serialNo > 0 ? String(voter.serialNo) : "");
  const [houseNo, setHouseNo] = useState(cleanPlaceholder(voter.houseNo));
  const [prabhaag, setPrabhaag] = useState(cleanPlaceholder(voter.prabhaag));
  const [assemblySegment, setAssemblySegment] = useState(cleanPlaceholder(voter.assemblySegment));
  const [address, setAddress] = useState(cleanPlaceholder(voter.address));

  // Occupation & welfare states
  const [occupation, setOccupation] = useState(cleanPlaceholder(voter.occupation));
  const [empStatus, setEmpStatus] = useState(cleanPlaceholder(employmentStatus));
  const [estIncomeTier, setEstIncomeTier] = useState(cleanPlaceholder(incomeTier));
  const [selectedSchemes, setSelectedSchemes] = useState<string[]>(welfareSchemes || []);

  useEffect(() => {
    if (!isOpen) return;
    setImageError(null);
    setHeroPhotoUrl(cleanPlaceholder(photoUrl) || cleanPlaceholder(voter.photoUrl));
    setHeroCoverImage(cleanPlaceholder(coverImage) || cleanPlaceholder(voter.coverImage));
    setFullName(cleanPlaceholder(voter.fullName));
    setRelativeName(cleanPlaceholder(voter.relativeName));
    setAge(voter.age && voter.age >= 1 ? String(voter.age) : "");
    setGender(voter.gender || "OTHER");
    setBloodGroup(cleanPlaceholder(voter.bloodGroup));
    setDob(cleanPlaceholder(voter.dob));
    setMobile(cleanPlaceholder(voter.mobile));
    setAltPhone(cleanPlaceholder(alternateContact) || cleanPlaceholder(voter.alternatePhone));
    setEmail(cleanPlaceholder(voter.email));
    setQualification(cleanPlaceholder(voter.qualification));
    setCaste(cleanPlaceholder(voter.caste));

    setEpicNumber(cleanPlaceholder(voter.epicNumber));
    setPartNo(voter.partNo && voter.partNo > 0 ? String(voter.partNo) : "");
    setSerialNo(voter.serialNo && voter.serialNo > 0 ? String(voter.serialNo) : "");
    setHouseNo(cleanPlaceholder(voter.houseNo));
    setPrabhaag(cleanPlaceholder(voter.prabhaag));
    setAssemblySegment(cleanPlaceholder(voter.assemblySegment));
    setAddress(cleanPlaceholder(voter.address));

    setOccupation(cleanPlaceholder(voter.occupation));
    setEmpStatus(cleanPlaceholder(employmentStatus));
    setEstIncomeTier(cleanPlaceholder(incomeTier));
    setSelectedSchemes((welfareSchemes || voter.schemeBeneficiary || []).map(cleanPlaceholder).filter(Boolean));
    // Only reset modal form fields when opening or changing active voter/section
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, section, voter.id]);

  const mergedOccupations = useMemo(
    () => Array.from(new Set([occupation, ...occupationOptions].filter(Boolean))),
    [occupation, occupationOptions]
  );
  const mergedEmployment = useMemo(
    () => Array.from(new Set([empStatus, ...employmentOptions].filter(Boolean))),
    [empStatus, employmentOptions]
  );
  const mergedIncome = useMemo(
    () => Array.from(new Set([estIncomeTier, ...incomeOptions].filter(Boolean))),
    [estIncomeTier, incomeOptions]
  );
  const mergedSchemes = useMemo(
    () => Array.from(new Set([...schemeOptions, ...selectedSchemes].filter(Boolean))),
    [schemeOptions, selectedSchemes]
  );
  const mergedQualifications = useMemo(
    () => Array.from(new Set([qualification, ...qualificationOptions].filter(Boolean))),
    [qualification, qualificationOptions]
  );
  const mergedCastes = useMemo(
    () => Array.from(new Set([caste, ...casteOptions].filter(Boolean))),
    [caste, casteOptions]
  );

  if (!isOpen) return null;

  const initials =
    fullName
      .split(" ")
      .map((w) => w[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "VT";

  const handleImageFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "photo" | "cover"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setImageError("Please choose an image smaller than 2 MB.");
      return;
    }
    setImageError(null);
    try {
      const url = await images.upload(target, file, "voters");
      if (url) (target === "photo" ? setHeroPhotoUrl : setHeroCoverImage)(url);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "Image upload failed.");
    }
  };

  const toggleScheme = (schemeName: string) => {
    setSelectedSchemes((prev) =>
      prev.includes(schemeName)
        ? prev.filter((item) => item !== schemeName)
        : [...prev, schemeName]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (images.busy) return;
    if ([heroPhotoUrl, heroCoverImage].some(value => /^\s*(data|blob):/i.test(value))) { setImageError("Please upload an image or enter its HTTPS URL."); return; }
    const rawAge = Number(age);
    const parsedAge = Number.isFinite(rawAge) && rawAge >= 18 && rawAge <= 120 ? Math.round(rawAge) : 0;

    if (section === "hero_profile") {
      if (!await onSave({
        section: "hero_profile",
        values: {
          photoUrl: cleanPlaceholder(heroPhotoUrl) || undefined,
          coverImage: cleanPlaceholder(heroCoverImage) || undefined,
          fullName: cleanPlaceholder(fullName) || cleanPlaceholder(voter.fullName),
          age: parsedAge,
          gender,
          mobile: cleanPlaceholder(mobile),
        },
      })) return;
    } else if (section === "roll_details") {
      if (!await onSave({
        section: "roll_details",
        values: {
          fullName: cleanPlaceholder(fullName) || cleanPlaceholder(voter.fullName),
          epicNumber: cleanPlaceholder(epicNumber) || cleanPlaceholder(voter.epicNumber),
          partNo: Number(partNo) || 0,
          serialNo: Number(serialNo) || 0,
          houseNo: cleanPlaceholder(houseNo),
          prabhaag: cleanPlaceholder(prabhaag),
          assemblySegment: cleanPlaceholder(assemblySegment),
          address: cleanPlaceholder(address),
        },
      })) return;
    } else if (section === "personal_info") {
      if (!await onSave({
        section: "personal_info",
        values: {
          fullName: cleanPlaceholder(fullName) || cleanPlaceholder(voter.fullName),
          relativeName: cleanPlaceholder(relativeName) || cleanPlaceholder(voter.relativeName),
          gender,
          bloodGroup: cleanPlaceholder(bloodGroup),
          dob: cleanPlaceholder(dob) || cleanPlaceholder(voter.dob),
          age: parsedAge,
          mobile: cleanPlaceholder(mobile),
          alternateContact: cleanPlaceholder(altPhone),
          email: cleanPlaceholder(email),
          qualification: cleanPlaceholder(qualification),
          caste: cleanPlaceholder(caste),
        },
      })) return;
    } else {
      if (!await onSave({
        section: "occupation_welfare",
        values: {
          occupation: cleanPlaceholder(occupation),
          employmentStatus: cleanPlaceholder(empStatus),
          incomeTier: cleanPlaceholder(estIncomeTier),
          welfareSchemes: selectedSchemes.map(cleanPlaceholder).filter(Boolean),
        },
      })) return;
    }

    onClose();
  };

  const meta = SECTION_META[section];
  const isGradientCover =
    heroCoverImage.startsWith("linear-gradient") || heroCoverImage.startsWith("radial-gradient");

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-scaleUp max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
              <Edit3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base sm:text-lg leading-tight">
                {meta.title}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ui("Close modal")}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* =============================================================== */}
          {/* MODE 1: HERO PROFILE (Profile Image, Cover Image, Personal Info) */}
          {/* =============================================================== */}
          {section === "hero_profile" && (
            <>
              {/* Live Hero Banner + Avatar Preview */}
              <div
                className="rounded-2xl p-4 border border-slate-800 text-white relative overflow-hidden"
                style={
                  (images.previews.cover || heroCoverImage)
                    ? isGradientCover
                      && !images.previews.cover ? { background: heroCoverImage }
                      : undefined
                      : { background: DEFAULT_HERO_COVER_GRADIENT }
                }
              >
                {(images.previews.cover || (heroCoverImage && !isGradientCover)) && (<>
                  <LazyImage alt="" src={images.previews.cover || imageSource(heroCoverImage)} className="absolute inset-0 w-full h-full object-cover" />
                  <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, rgba(7,11,20,0.70), rgba(15,23,42,0.78))" }} />
                </>)}
                <div className="relative flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800 border-2 border-white/20 overflow-hidden flex flex-col items-center justify-center shrink-0">
                    {images.previews.photo || heroPhotoUrl ? (
                      <LazyImage
                        src={images.previews.photo || imageSource(heroPhotoUrl)}
                        alt={fullName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <span className="text-base font-black text-amber-400">{initials}</span>
                        <span className="text-[8px] uppercase font-bold text-slate-300">
                          {ui("ROLL PHOTO")}
                        </span>
                      </>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-black">{fullName || voter.fullName}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {age || voter.age} {ui("Yrs •")} {gender} • {mobile || ui("No Mobile")}
                    </div>
                  </div>
                </div>
              </div>

              {imageError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
                  {imageError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Profile Image Upload + URL */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      {ui("Profile Image")}
                    </span>
                    {heroPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setHeroPhotoUrl("")}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        {ui("Remove")}
                      </button>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold cursor-pointer hover:bg-blue-50/60 dark:hover:bg-slate-800 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{ui("Upload Profile Photo")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageFileChange(e, "photo")}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={heroPhotoUrl}
                    onChange={(e) => setHeroPhotoUrl(e.target.value)}
                    placeholder={ui("Or paste photo URL (https://...)")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Cover Image Upload + Presets */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                      {ui("Cover Banner")}
                    </span>
                    {heroCoverImage && (
                      <button
                        type="button"
                        onClick={() => setHeroCoverImage("")}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {ui("Reset")}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {COVER_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setHeroCoverImage(preset.value)}
                        title={ui(preset.label)}
                        className={`w-7 h-7 rounded-lg border cursor-pointer transition ${
                          heroCoverImage === preset.value
                            ? "ring-2 ring-blue-500 border-white"
                            : "border-slate-300 dark:border-slate-600"
                        }`}
                        style={{ background: preset.value }}
                      />
                    ))}
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer hover:bg-slate-100">
                      <Upload className="w-3 h-3" />
                      <span>{ui("Upload")}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageFileChange(e, "cover")}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={isGradientCover ? "" : heroCoverImage}
                    onChange={(e) => setHeroCoverImage(e.target.value)}
                    placeholder={ui("Or paste cover image URL...")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Full Name")}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Primary Mobile Number")}
                  </label>
                  <input
                    type="text"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Age")}
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Gender")}
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE" | "OTHER")}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="MALE">{ui("MALE")}</option>
                    <option value="FEMALE">{ui("FEMALE")}</option>
                    <option value="OTHER">{ui("OTHER")}</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* MODE 2: ROLL DETAILS & ADDRESS (Quick Action -> Edit Details)    */}
          {/* =============================================================== */}
          {section === "roll_details" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Full Name (ECI Roll)")}
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("EPIC / Voter ID Number")}
                  </label>
                  <input
                    type="text"
                    required
                    value={epicNumber}
                    onChange={(e) => setEpicNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Part Number")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={partNo}
                    onChange={(e) => setPartNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Serial Number")}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("House Number")}
                  </label>
                  <input
                    type="text"
                    value={houseNo}
                    onChange={(e) => setHouseNo(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Prabhaag / Ward")}
                  </label>
                  <input
                    type="text"
                    value={prabhaag}
                    onChange={(e) => setPrabhaag(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Assembly Segment")}
                </label>
                <input
                  type="text"
                  value={assemblySegment}
                  onChange={(e) => setAssemblySegment(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Full Residential Address")}
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* MODE 3: BASIC & PERSONAL IDENTIFICATION (Section 2 Button)      */}
          {/* =============================================================== */}
          {section === "personal_info" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Full Name (ECI Roll)")}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Father's / Relative's Name")}
                </label>
                <input
                  type="text"
                  required
                  value={relativeName}
                  onChange={(e) => setRelativeName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Gender")}
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE" | "OTHER")}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="MALE">{ui("MALE")}</option>
                  <option value="FEMALE">{ui("FEMALE")}</option>
                  <option value="OTHER">{ui("OTHER")}</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Blood Group")}
                </label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">{ui("Not specified")}</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {ui(bg)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Date of Birth")}
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Age")}
                </label>
                <input
                  type="number"
                  min={18}
                  max={120}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Primary Mobile Number")}
                </label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Alternate Contact Number")}
                </label>
                <input
                  type="text"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Email Address")}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Education / Qualification")}
                </label>
                <select
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">{ui("Not specified")}</option>
                  {mergedQualifications.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {ui("Caste Cluster")}
                </label>
                <select
                  value={caste}
                  onChange={(e) => setCaste(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">{ui("Not specified")}</option>
                  {mergedCastes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* MODE 4: OCCUPATION & WELFARE SCHEMES (Section 5 Button)         */}
          {/* =============================================================== */}
          {section === "occupation_welfare" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Primary Occupation")}
                  </label>
                  <select
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">{ui("Not specified")}</option>
                    {mergedOccupations.map((occ) => (
                      <option key={occ} value={occ}>
                        {occ}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Employment Status")}
                  </label>
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">{ui("Not specified")}</option>
                    {mergedEmployment.map((emp) => (
                      <option key={emp} value={emp}>
                        {emp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Estimated Income Tier")}
                  </label>
                  <select
                    value={estIncomeTier}
                    onChange={(e) => setEstIncomeTier(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">{ui("Not specified")}</option>
                    {mergedIncome.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300">
                  {ui("Availing Government Welfare Schemes (")}{selectedSchemes.length} {ui("selected)")}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {mergedSchemes.map((schemeName) => {
                    const isChecked = selectedSchemes.includes(schemeName);
                    return (
                      <button
                        key={schemeName}
                        type="button"
                        onClick={() => toggleScheme(schemeName)}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left font-bold transition cursor-pointer ${
                          isChecked
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
                            : "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="truncate pr-2">{schemeName}</span>
                        <span
                          className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                            isChecked
                              ? "bg-emerald-600 text-white"
                              : "border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
                          }`}
                        >
                          {isChecked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
            <button
              type="submit"
              disabled={images.busy}
              className="px-5 py-2 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
            >
              {ui("Save Changes")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
