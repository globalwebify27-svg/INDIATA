"use client";

export type Form6Source = "LINK" | "MANUAL";
export type Form6Status = "DRAFT" | "SUBMITTED" | "REVIEWED";

export interface Form6RegistrationRecord {
  id: string;
  applicationNo: string;
  source: Form6Source;
  status: Form6Status;
  firstNameEn: string;
  middleNameEn?: string | null;
  lastNameEn: string;
  firstNameLocal?: string | null;
  middleNameLocal?: string | null;
  lastNameLocal?: string | null;
  relativeType: string;
  relativeName: string;
  dob: string;
  birthVillage?: string | null;
  birthDistrict?: string | null;
  birthState?: string | null;
  gender: string;
  mobile: string;
  email?: string | null;
  contactBelongsTo: string;
  houseNo?: string | null;
  streetLocality?: string | null;
  townVillage?: string | null;
  pincode?: string | null;
  addressDistrict?: string | null;
  addressState?: string | null;
  residingSinceMonth?: string | null;
  residingSinceYear?: string | null;
  hasAadhaar: boolean;
  aadhaarMasked?: string | null;
  hasDisability: boolean;
  disabilityCategory?: string | null;
  disabilityPercentage?: number | null;
  familyMemberName?: string | null;
  familyMemberEpic?: string | null;
  photoFileName?: string | null;
  photoUrl?: string | null;
  ageProofType?: string | null;
  ageProofFileName?: string | null;
  ageProofUrl?: string | null;
  addressProofType?: string | null;
  addressProofFileName?: string | null;
  addressProofUrl?: string | null;
  submittedAt: string;
}

export interface Form6KpiSummary {
  totalNewVoters: number;
  viaLinkCount: number;
  viaLinkPercentage: number;
  manualCount: number;
  thisMonthCount: number;
  todayCount: number;
}

export function getFullNameEn(rec: Form6RegistrationRecord): string {
  return [rec.firstNameEn, rec.middleNameEn, rec.lastNameEn]
    .filter(Boolean)
    .join(" ")
    .trim();
}

export function getFullNameLocal(rec: Form6RegistrationRecord): string {
  return [rec.firstNameLocal, rec.middleNameLocal, rec.lastNameLocal]
    .filter(Boolean)
    .join(" ")
    .trim();
}

export function getRelationShortTag(relativeType: string): string {
  const lower = (relativeType || "").toLowerCase();
  if (lower.includes("husband")) return "W/o";
  if (lower.includes("mother")) return "M/o";
  if (lower.includes("guardian")) return "C/o";
  return "S/o";
}

export function calculateAgeYears(dob: string): number {
  if (!dob) return 0;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function formatSubmittedDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function getFullAddress(rec: Form6RegistrationRecord): string {
  return [
    rec.houseNo,
    rec.streetLocality,
    rec.townVillage,
    rec.addressDistrict,
    rec.addressState,
    rec.pincode,
  ]
    .filter(Boolean)
    .join(", ");
}

export function resolveUploadUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
  const origin = apiBase.replace(/\/api\/v1\/?$/, "");
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

export const INITIAL_FORM6_SEED: Form6RegistrationRecord[] = [
  {
    id: "nvr-seed-1",
    applicationNo: "F6-2026-1041",
    source: "LINK",
    status: "SUBMITTED",
    firstNameEn: "Rahul",
    middleNameEn: "Kumar",
    lastNameEn: "Sharma",
    firstNameLocal: "राहुल",
    middleNameLocal: "कुमार",
    lastNameLocal: "शर्मा",
    relativeType: "Father",
    relativeName: "Ramesh Sharma",
    dob: "2005-08-14",
    birthVillage: "Kasba Peth",
    birthDistrict: "Pune",
    birthState: "Maharashtra",
    gender: "Male",
    mobile: "+91 98765 43210",
    email: "rahul.s@email.com",
    contactBelongsTo: "Self",
    houseNo: "Flat 402, Block B",
    streetLocality: "Green Enclave, Kasba Peth",
    townVillage: "Pune",
    pincode: "411011",
    addressDistrict: "Pune",
    addressState: "Maharashtra",
    residingSinceMonth: "Aug",
    residingSinceYear: "2022",
    hasAadhaar: true,
    aadhaarMasked: "XXXX-XXXX-9012",
    hasDisability: false,
    familyMemberName: "Ramesh Sharma",
    familyMemberEpic: "WXE4811209",
    photoFileName: "rahul_photo.jpg",
    ageProofType: "Aadhaar Card",
    ageProofFileName: "aadhaar_proof.pdf",
    addressProofType: "Water/Electricity/Gas Bill (at least 1 year old)",
    addressProofFileName: "utility_bill.pdf",
    submittedAt: "2026-12-18T10:15:00.000Z",
  },
  {
    id: "nvr-seed-2",
    applicationNo: "F6-2026-1040",
    source: "MANUAL",
    status: "SUBMITTED",
    firstNameEn: "Priya",
    middleNameEn: "Manoj",
    lastNameEn: "Patel",
    firstNameLocal: "प्रिया",
    middleNameLocal: "मनोज",
    lastNameLocal: "पटेल",
    relativeType: "Husband",
    relativeName: "Manoj Patel",
    dob: "2002-05-19",
    birthVillage: "Shaniwar Peth",
    birthDistrict: "Pune",
    birthState: "Maharashtra",
    gender: "Female",
    mobile: "+91 98234 56789",
    email: "priya.p@email.com",
    contactBelongsTo: "Self",
    houseNo: "18/A",
    streetLocality: "Tilak Road",
    townVillage: "Pune",
    pincode: "411030",
    addressDistrict: "Pune",
    addressState: "Maharashtra",
    residingSinceMonth: "Jan",
    residingSinceYear: "2023",
    hasAadhaar: true,
    aadhaarMasked: "XXXX-XXXX-4421",
    hasDisability: false,
    photoFileName: "priya_photo.jpg",
    ageProofType: "PAN Card",
    ageProofFileName: "priya_pan.pdf",
    addressProofType: "Registered Rent/Lease Deed",
    addressProofFileName: "rent_deed.pdf",
    submittedAt: "2026-12-17T14:20:00.000Z",
  },
  {
    id: "nvr-seed-3",
    applicationNo: "F6-2026-1039",
    source: "LINK",
    status: "SUBMITTED",
    firstNameEn: "Aarav",
    middleNameEn: "",
    lastNameEn: "Singh",
    firstNameLocal: "आरव",
    middleNameLocal: "",
    lastNameLocal: "सिंग",
    relativeType: "Father",
    relativeName: "Vijay Singh",
    dob: "2007-02-11",
    birthVillage: "Pune",
    birthDistrict: "Pune",
    birthState: "Maharashtra",
    gender: "Male",
    mobile: "+91 91122 33445",
    email: "aarav.s@email.com",
    contactBelongsTo: "Self",
    houseNo: "House 21",
    streetLocality: "Sadashiv Peth",
    townVillage: "Pune",
    pincode: "411030",
    addressDistrict: "Pune",
    addressState: "Maharashtra",
    residingSinceMonth: "Jun",
    residingSinceYear: "2021",
    hasAadhaar: false,
    hasDisability: false,
    photoFileName: "aarav_photo.jpg",
    ageProofType: "Class 10/12 Certificate",
    ageProofFileName: "class12_cert.pdf",
    addressProofType: "Bank/Post Office Passbook",
    addressProofFileName: "passbook.pdf",
    submittedAt: "2026-12-16T09:05:00.000Z",
  },
  {
    id: "nvr-seed-4",
    applicationNo: "F6-2026-1038",
    source: "MANUAL",
    status: "SUBMITTED",
    firstNameEn: "Anjali",
    middleNameEn: "Ramesh",
    lastNameEn: "Gupta",
    firstNameLocal: "अंजली",
    middleNameLocal: "रमेश",
    lastNameLocal: "गुप्ता",
    relativeType: "Father",
    relativeName: "Ramesh Gupta",
    dob: "2008-03-04",
    birthVillage: "Narayan Peth",
    birthDistrict: "Pune",
    birthState: "Maharashtra",
    gender: "Female",
    mobile: "+91 95556 77889",
    email: "anjali.g@email.com",
    contactBelongsTo: "Relative",
    houseNo: "Flat 9",
    streetLocality: "Narayan Peth",
    townVillage: "Pune",
    pincode: "411030",
    addressDistrict: "Pune",
    addressState: "Maharashtra",
    residingSinceMonth: "Mar",
    residingSinceYear: "2020",
    hasAadhaar: true,
    aadhaarMasked: "XXXX-XXXX-7781",
    hasDisability: false,
    photoFileName: "anjali_photo.jpg",
    ageProofType: "Birth Certificate",
    ageProofFileName: "birth_cert.pdf",
    addressProofType: "Aadhaar Card",
    addressProofFileName: "aadhaar_addr.pdf",
    submittedAt: "2026-12-15T16:40:00.000Z",
  },
  {
    id: "nvr-seed-5",
    applicationNo: "F6-2026-1037",
    source: "LINK",
    status: "SUBMITTED",
    firstNameEn: "Mohammed",
    middleNameEn: "",
    lastNameEn: "Farooq",
    firstNameLocal: "मोहम्मद",
    middleNameLocal: "",
    lastNameLocal: "फारूक",
    relativeType: "Father",
    relativeName: "Abdul Farooq",
    dob: "2006-11-22",
    birthVillage: "Camp",
    birthDistrict: "Pune",
    birthState: "Maharashtra",
    gender: "Male",
    mobile: "+91 94432 11009",
    email: "farooq.m@email.com",
    contactBelongsTo: "Self",
    houseNo: "72",
    streetLocality: "MG Road",
    townVillage: "Pune",
    pincode: "411001",
    addressDistrict: "Pune",
    addressState: "Maharashtra",
    residingSinceMonth: "Sep",
    residingSinceYear: "2019",
    hasAadhaar: true,
    aadhaarMasked: "XXXX-XXXX-3108",
    hasDisability: false,
    photoFileName: "farooq_photo.jpg",
    ageProofType: "Indian Passport",
    ageProofFileName: "passport.pdf",
    addressProofType: "Indian Passport",
    addressProofFileName: "passport_addr.pdf",
    submittedAt: "2026-12-14T11:30:00.000Z",
  },
];
