"use client";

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
  onSave: (payload: EditVoterSectionPayload) => void;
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
  const [heroPhotoUrl, setHeroPhotoUrl] = useState(photoUrl || "");
  const [heroCoverImage, setHeroCoverImage] = useState(coverImage || "");
  const [imageError, setImageError] = useState<string | null>(null);

  // Shared / section-specific form states (initialized strictly on open)
  const [fullName, setFullName] = useState(voter.fullName || "");
  const [relativeName, setRelativeName] = useState(voter.relativeName || "");
  const [age, setAge] = useState(String(voter.age || 35));
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">(voter.gender || "MALE");
  const [bloodGroup, setBloodGroup] = useState(voter.bloodGroup || "A+");
  const [dob, setDob] = useState(voter.dob || "2003-03-11");
  const [mobile, setMobile] = useState(voter.mobile || "+91 97654 32110");
  const [altPhone, setAltPhone] = useState(alternateContact || "+91 94220 88123");
  const [email, setEmail] = useState(voter.email || "rajesh.verma@example.com");
  const [qualification, setQualification] = useState(voter.qualification || "Graduate");
  const [caste, setCaste] = useState(voter.caste || "Maratha");

  // Roll & address states
  const [epicNumber, setEpicNumber] = useState(voter.epicNumber || "");
  const [partNo, setPartNo] = useState(String(voter.partNo || 325));
  const [serialNo, setSerialNo] = useState(String(voter.serialNo || 1));
  const [houseNo, setHouseNo] = useState(voter.houseNo || "Flat 402");
  const [prabhaag, setPrabhaag] = useState(voter.prabhaag || "Prabhaag 12");
  const [assemblySegment, setAssemblySegment] = useState(voter.assemblySegment || "215 - Kasba Peth");
  const [address, setAddress] = useState(voter.address || "");

  // Occupation & welfare states
  const [occupation, setOccupation] = useState(voter.occupation || "Business");
  const [empStatus, setEmpStatus] = useState(employmentStatus || "Self-Employed / Business Owner");
  const [estIncomeTier, setEstIncomeTier] = useState(incomeTier || "Middle Income Tier (MIG)");
  const [selectedSchemes, setSelectedSchemes] = useState<string[]>(welfareSchemes || []);

  useEffect(() => {
    if (!isOpen) return;
    setImageError(null);
    setHeroPhotoUrl(photoUrl || voter.photoUrl || "");
    setHeroCoverImage(coverImage || voter.coverImage || "");
    setFullName(voter.fullName || "");
    setRelativeName(voter.relativeName || "");
    setAge(String(voter.age || 35));
    setGender(voter.gender || "MALE");
    setBloodGroup(voter.bloodGroup || "A+");
    setDob(voter.dob || "2003-03-11");
    setMobile(voter.mobile || "+91 97654 32110");
    setAltPhone(alternateContact || voter.alternatePhone || "+91 94220 88123");
    setEmail(voter.email || "rajesh.verma@example.com");
    setQualification(voter.qualification || qualificationOptions[0] || "Graduate");
    setCaste(voter.caste || casteOptions[0] || "Maratha");

    setEpicNumber(voter.epicNumber || "");
    setPartNo(String(voter.partNo || 325));
    setSerialNo(String(voter.serialNo || 1));
    setHouseNo(voter.houseNo || "Flat 402");
    setPrabhaag(voter.prabhaag || "Prabhaag 12");
    setAssemblySegment(voter.assemblySegment || "215 - Kasba Peth");
    setAddress(voter.address || "");

    setOccupation(voter.occupation || occupationOptions[0] || "Business");
    setEmpStatus(employmentStatus || employmentOptions[0] || "Self-Employed / Business Owner");
    setEstIncomeTier(incomeTier || incomeOptions[0] || "Middle Income Tier (MIG)");
    setSelectedSchemes(welfareSchemes || voter.schemeBeneficiary || []);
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

  const images = useImageUpload();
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (images.busy) return;
    if ([heroPhotoUrl, heroCoverImage].some(value => /^\s*(data|blob):/i.test(value))) { setImageError("Please upload an image or enter its HTTPS URL."); return; }
    const parsedAge = Math.max(18, Math.min(120, Number(age) || voter.age || 35));

    if (section === "hero_profile") {
      onSave({
        section: "hero_profile",
        values: {
          photoUrl: heroPhotoUrl.trim() || undefined,
          coverImage: heroCoverImage.trim() || undefined,
          fullName: fullName.trim() || voter.fullName,
          age: parsedAge,
          gender,
          mobile: mobile.trim(),
        },
      });
    } else if (section === "roll_details") {
      onSave({
        section: "roll_details",
        values: {
          fullName: fullName.trim() || voter.fullName,
          epicNumber: epicNumber.trim() || voter.epicNumber,
          partNo: Math.max(1, Number(partNo) || voter.partNo || 1),
          serialNo: Math.max(1, Number(serialNo) || voter.serialNo || 1),
          houseNo: houseNo.trim(),
          prabhaag: prabhaag.trim(),
          assemblySegment: assemblySegment.trim(),
          address: address.trim(),
        },
      });
    } else if (section === "personal_info") {
      onSave({
        section: "personal_info",
        values: {
          fullName: fullName.trim() || voter.fullName,
          relativeName: relativeName.trim() || voter.relativeName,
          gender,
          bloodGroup: bloodGroup.trim() || "A+",
          dob: dob.trim() || voter.dob,
          age: parsedAge,
          mobile: mobile.trim(),
          alternateContact: altPhone.trim(),
          email: email.trim(),
          qualification: qualification.trim(),
          caste: caste.trim(),
        },
      });
    } else {
      onSave({
        section: "occupation_welfare",
        values: {
          occupation: occupation.trim(),
          employmentStatus: empStatus.trim(),
          incomeTier: estIncomeTier.trim(),
          welfareSchemes: selectedSchemes,
        },
      });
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
                      : {
                          backgroundImage: `linear-gradient(135deg, rgba(7,11,20,0.70), rgba(15,23,42,0.78)), url(${images.previews.cover || imageSource(heroCoverImage)})`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }
                    : { background: DEFAULT_HERO_COVER_GRADIENT }
                }
              >
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-slate-800 border-2 border-white/20 overflow-hidden flex flex-col items-center justify-center shrink-0">
                    {images.previews.photo || heroPhotoUrl ? (
                      <img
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
