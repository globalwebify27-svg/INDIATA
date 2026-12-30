"use client";

import { LazyImage } from "@/components/ui/lazy-image";
import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import {
  X,
  Download,
  FileText,
  Image as ImageIcon,
  Maximize2,
  User,
  MapPin,
} from "lucide-react";
import {
  type Form6RegistrationRecord,
  calculateAgeYears,
  formatSubmittedDate,
  getFullAddress,
  getFullNameEn,
  getFullNameLocal,
  getRelationShortTag,
  resolveUploadUrl,
} from "./types";

interface ApplicantDetailDrawerProps {
  applicant: Form6RegistrationRecord | null;
  onClose: () => void;
  onDownloadPdf: (rec: Form6RegistrationRecord) => void;
  onDownloadZip: (rec: Form6RegistrationRecord) => void;
  onEditDraft?: (rec: Form6RegistrationRecord) => void;
}

export function ApplicantDetailDrawer({
  applicant,
  onClose,
  onDownloadPdf,
  onDownloadZip,
  onEditDraft,
}: ApplicantDetailDrawerProps) {
  const ui = useUiText("voters");
  const [activeTab, setActiveTab] = useState<"INFO" | "DOCS">("INFO");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [lightboxDoc, setLightboxDoc] = useState<{
    title: string;
    fileName: string;
    dataUrl?: string | null;
    isImage?: boolean;
  } | null>(null);

  if (!applicant) return null;

  const fullNameEn = getFullNameEn(applicant);
  const fullNameLocal = getFullNameLocal(applicant);
  const initials = `${applicant.firstNameEn[0] || "A"}${applicant.lastNameEn[0] || "V"}`.toUpperCase();

  const docCards = [
    {
      title: "Passport-Size Photograph",
      subtitle: "4.5 cm x 3.5 cm color photo",
      fileName: applicant.photoFileName || "passport_photo.jpg",
      dataUrl: resolveUploadUrl(applicant.photoUrl),
      isImage: true,
    },
    {
      title: "Proof of Age / Date of Birth",
      subtitle: applicant.ageProofType || "Age Verification Document",
      fileName: applicant.ageProofFileName || "age_proof.pdf",
      dataUrl: resolveUploadUrl(applicant.ageProofUrl),
      isImage: /\.(png|jpe?g|webp)$/i.test(applicant.ageProofFileName || applicant.ageProofUrl || ""),
    },
    {
      title: "Proof of Address / Ordinary Residence",
      subtitle: applicant.addressProofType || "Address Verification Document",
      fileName: applicant.addressProofFileName || "address_proof.pdf",
      dataUrl: resolveUploadUrl(applicant.addressProofUrl),
      isImage: /\.(png|jpe?g|webp)$/i.test(applicant.addressProofFileName || applicant.addressProofUrl || ""),
    },
  ];

  const handleDownloadLightbox = (doc: {
    fileName: string;
    dataUrl?: string | null;
  }) => {
    if (doc.dataUrl) {
      const a = document.createElement("a");
      a.href = doc.dataUrl;
      a.download = doc.fileName;
      a.click();
    } else {
      onDownloadZip(applicant);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end animate-fade-in">
        <div className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col">
          {/* Drawer Header */}
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-900">
            <div className="flex items-center gap-3.5 min-w-0">
              {applicant.photoUrl ? (
                <LazyImage
                  src={resolveUploadUrl(applicant.photoUrl)}
                  alt={fullNameEn}
                  className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-black text-lg flex items-center justify-center shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                    {fullNameEn}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      applicant.source === "LINK"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {applicant.source === "LINK" ? ui("Via Link") : ui("Manual")}
                  </span>
                </div>
                {fullNameLocal && (
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {fullNameLocal}
                  </p>
                )}
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                  {applicant.applicationNo} {ui("• Submitted")}{" "}
                  {formatSubmittedDate(applicant.submittedAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 relative">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{ui("Export Record")}</span>
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-1.5 z-50 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        onDownloadPdf(applicant);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {ui("Download Form Summary (PDF)")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        onDownloadZip(applicant);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {ui("Download Complete Packet (ZIP)")}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Drawer Tabs */}
          <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab("INFO")}
              className={`pb-2.5 border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "INFO"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{ui("Personal & Address Info")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("DOCS")}
              className={`pb-2.5 border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === "DOCS"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{ui("Uploaded Documents (3)")}</span>
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 text-xs space-y-4">
            {activeTab === "INFO" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    label: "Date of Birth & Age",
                    value: `${applicant.dob || "—"} (${calculateAgeYears(
                      applicant.dob
                    )} yrs)`,
                  },
                  {
                    label: "Gender",
                    value: applicant.gender,
                  },
                  {
                    label: "Place of Birth",
                    value:
                      [
                        applicant.birthVillage,
                        applicant.birthDistrict,
                        applicant.birthState,
                      ]
                        .filter(Boolean)
                        .join(", ") || "—",
                  },
                  {
                    label: "Relative's Details",
                    value: `${applicant.relativeName} (${getRelationShortTag(
                      applicant.relativeType
                    )} / ${applicant.relativeType})`,
                  },
                  {
                    label: "Mobile & Contact Owner",
                    value: `${applicant.mobile} (${applicant.contactBelongsTo})`,
                  },
                  {
                    label: "Email ID",
                    value: applicant.email || "—",
                  },
                  {
                    label: "Present Residential Address",
                    value: getFullAddress(applicant) || "—",
                    full: true,
                  },
                  {
                    label: "Residing Since",
                    value:
                      [applicant.residingSinceMonth, applicant.residingSinceYear]
                        .filter(Boolean)
                        .join(" ") || "—",
                  },
                  {
                    label: "Masked Aadhaar Status",
                    value: applicant.hasAadhaar
                      ? applicant.aadhaarMasked || "Provided"
                      : "No Aadhaar Card",
                  },
                  {
                    label: "Disability Info",
                    value: applicant.hasDisability
                      ? `${applicant.disabilityCategory || "Yes"} (${
                          applicant.disabilityPercentage ?? 0
                        }%)`
                      : "None",
                  },
                  {
                    label: "Family Member EPIC",
                    value:
                      applicant.familyMemberName || applicant.familyMemberEpic
                        ? `${applicant.familyMemberName || "—"} (${
                            applicant.familyMemberEpic || "—"
                          })`
                        : "—",
                    full: true,
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 ${
                      item.full ? "sm:col-span-2" : ""
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {ui(item.label)}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-100 mt-0.5 block">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {docCards.map((doc, idx) => (
                  <div
                    key={idx}
                    onClick={() => setLightboxDoc(doc)}
                    className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-blue-400 transition cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {doc.isImage && doc.dataUrl ? (
                        <LazyImage
                          src={doc.dataUrl}
                          alt={doc.title}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 flex items-center justify-center shrink-0">
                          {doc.isImage ? (
                            <ImageIcon className="w-5 h-5" />
                          ) : (
                            <FileText className="w-5 h-5" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {ui(doc.title)}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {doc.subtitle} {ui("•")}{" "}
                          <span className="font-mono">{doc.fileName}</span>
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-blue-600 shrink-0">
                      <Maximize2 className="w-3 h-3" />
                      {ui("Preview")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{ui("Form 6 Application Record")}</span>
            </span>
            <div className="flex items-center gap-2">
              {applicant.status === "DRAFT" && onEditDraft && (
                <button
                  type="button"
                  onClick={() => onEditDraft(applicant)}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
                >
                  {ui("Resume Draft")}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Lightbox Preview */}
      {lightboxDoc && (
        <div className="fixed inset-0 z-[60] bg-slate-950/90 flex flex-col items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-4xl flex items-center justify-between text-white mb-4">
            <div>
              <h4 className="font-bold text-sm">{lightboxDoc.title}</h4>
              <p className="text-xs text-slate-400 font-mono">
                {lightboxDoc.fileName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadLightbox(lightboxDoc)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{ui("Download File")}</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxDoc(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="w-full max-w-3xl max-h-[80vh] bg-slate-900 border border-slate-700 rounded-2xl p-6 flex items-center justify-center overflow-auto">
            {lightboxDoc.dataUrl ? (
              lightboxDoc.isImage || lightboxDoc.dataUrl.startsWith("data:image/") ? (
                <LazyImage
                  src={lightboxDoc.dataUrl}
                  alt={lightboxDoc.title}
                  className="max-h-[70vh] rounded-xl object-contain"
                />
              ) : (
                <iframe
                  src={lightboxDoc.dataUrl}
                  title={lightboxDoc.title}
                  className="w-full h-[70vh] rounded-xl bg-white"
                />
              )
            ) : (
              <div className="text-center text-slate-300 space-y-3 py-12">
                <FileText className="w-12 h-12 text-blue-400 mx-auto" />
                <div className="font-bold text-sm">{lightboxDoc.fileName}</div>
                <p className="text-xs text-slate-400 max-w-md">
                  {ui("Document metadata verified on record. Click “Download File” to download the complete Form 6 verification packet.")}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
