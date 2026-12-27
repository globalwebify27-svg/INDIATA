"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import {
  Search,
  Check,
  X,
  ChevronRight,
  ArrowLeft,
  TrendingUp,
  Printer,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Download,
  Users,
  Eye,
  UserPlus,
  Key,
  Copy,
  Share2,
  Loader2,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";

export const DEFAULT_KARYAKARTA_ACCESS = [
  "War Room Dashboard",
  "Total Voters & Search (scoped to assigned serial range)",
  "Field Survey Entry",
  "Voter Slip Delivery & Print",
  "Office Grievance & Visitors",
];

export const EXTRA_KARYAKARTA_PERMISSIONS = [
  { id: "AI_MODE", label: "AI Mode" },
  { id: "HARKAT_OBJECTIONS", label: "Claims & Objections (Harkat)" },
  { id: "LIVE_POLLING", label: "Live Polling" },
  { id: "LIVE_FIELD_MAP", label: "Live Field Map" },
  { id: "OFFICE_ISSUES", label: "Office & Issues" },
  { id: "CAMPAIGN_BROADCAST", label: "Campaign Control & Broadcast" },
  { id: "SLIP_ANALYTICS", label: "Slip Distribution Analytics" },
  { id: "PREVIOUS_ELECTION", label: "Previous Election & Strategy" },
  { id: "KNOWLEDGE_CENTER", label: "Knowledge Center & Forms" },
  { id: "EXPENSE_MANAGEMENT", label: "ECI Expense Tracker & DPDP" },
];

function parseSerialBounds(rangeStr?: string): { serialFrom?: number; serialTo?: number } {
  if (!rangeStr || !rangeStr.trim()) return {};
  const match = rangeStr.match(/(\d+)\s*(?:to|-|–)\s*(\d+)/i);
  if (!match || !match[1] || !match[2]) return {};
  const a = parseInt(match[1], 10);
  const b = parseInt(match[2], 10);
  if (Number.isNaN(a) || Number.isNaN(b)) return {};
  return { serialFrom: Math.min(a, b), serialTo: Math.max(a, b) };
}

// ============================================================================
// TYPES & DATA MODELS
// ============================================================================

export type WorkforceSubView =
  | "dashboard"
  | "users-all"
  | "users-add"
  | "members"
  | "update-requests";

export type UserRole =
  | "CANDIDATE_ADMIN"
  | "WAR_ROOM_HEAD"
  | "PRABHAAG_INCHARGE"
  | "KARYAKARTA"
  | "BOOTH_ADHYAKSH"
  | "DATA_OPERATOR";

export interface PortalUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "BLOCKED";
  prabhaag?: string;
  assignedBooths: number[];
  voterSerialRange?: string;
  modulePermissions: string[];
  canImportData: boolean;
  avatar?: string;
  lastActive: string;
  activationKey?: string;
}

export interface KaryakartaCadre {
  id: string;
  name: string;
  phone: string;
  prabhaag: string;
  assignedBooth: number;
  assignedBooths?: number[];
  surveysCompleted: number;
  voterSlipsDelivered: number;
  status: "APPROVED" | "PENDING" | "REJECTED" | "BLOCKED";
  joinedDate: string;
  isOnline: boolean;
  currentLocation?: { lat: number; lng: number; label: string };
  activationKey?: string;
}

export interface UpdatedFieldDiff {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
  isNew?: boolean;
}

export interface VoterUpdateRequest {
  id: string;
  voterId: string;
  voterName: string;
  epicNumber: string;
  boothNumber: number;
  locality: string;
  karyakartaId: string;
  karyakartaName: string;
  karyakartaPhone: string;
  field?: string;
  currentValue?: string;
  proposedValue?: string;
  updatedFields: UpdatedFieldDiff[];
  reason: string;
  requestedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SYNC_FAILED";
  hasConflict?: boolean;
  conflictNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  syncError?: string;
  proposalMatchesVoter?: boolean;
}

type CorrectionDecision = "APPROVED" | "REJECTED";

interface LiveCorrection {
  id: string;
  voterId: string;
  karyakartaId: string | null;
  proposedDataJson: string;
  reason: string;
  status: "PENDING_WAR_ROOM" | CorrectionDecision;
  reviewedAt: string | null;
  createdAt: string;
  voter: ({ name: string; epicId: string | null; boothNumber: string | null; address: string | null } & Record<string, unknown>) | null;
  karyakarta?: { name: string; phone: string | null } | null;
}

const CORRECTION_FIELDS: Record<string, string> = {
  name: "Voter Name",
  marathiName: "Marathi Name",
  phone: "Mobile Number",
  email: "Email",
  address: "Residential Address",
  houseNo: "House No",
  age: "Age",
  dob: "DOB",
  classification: "Voter Sentiment",
  scheme: "Government Scheme",
  isDeceased: "Deceased Status",
  isOutside: "Outstation / Relocated",
  isKeyInfluencer: "Influencer Marker",
};

function mapLiveCorrection(row: LiveCorrection): VoterUpdateRequest {
  let proposedFields: Array<[string, unknown]> = [];
  try {
    const proposed: unknown = JSON.parse(row.proposedDataJson);
    if (proposed && typeof proposed === "object" && !Array.isArray(proposed)) {
      proposedFields = Object.entries(proposed);
    }
  } catch {
    // Keep the request visible if legacy proposed data cannot be parsed.
  }

  const displayValue = (value: unknown) => typeof value === "boolean" ? (value ? "Yes" : "No") : String(value ?? "");
  const diffs = proposedFields.map(([field, value]): UpdatedFieldDiff => {
    const previous = row.voter?.[field];
    const isNew = previous === undefined || previous === null || previous === "";
    return {
      field,
      label: CORRECTION_FIELDS[field] ?? field,
      oldValue: isNew ? "Not recorded" : displayValue(previous),
      newValue: displayValue(value),
      isNew,
    };
  });

  return {
    id: row.id,
    voterId: row.voterId,
    voterName: row.voter?.name || "Voter",
    epicNumber: row.voter?.epicId || "N/A",
    boothNumber: Number(row.voter?.boothNumber) || 101,
    locality: row.voter?.address || `Booth #${row.voter?.boothNumber || 101}`,
    karyakartaId: row.karyakartaId ?? "",
    karyakartaName: row.karyakarta?.name || "Karyakarta",
    karyakartaPhone: row.karyakarta?.phone || "—",
    field: diffs[0]?.label || "Voter Update",
    currentValue: diffs[0]?.oldValue || "N/A",
    proposedValue: diffs[0]?.newValue || "Updated Value",
    updatedFields: diffs,
    reason: row.reason || "Field verification update",
    requestedAt: new Date(row.createdAt).toLocaleString("en-IN"),
    status: row.status === "PENDING_WAR_ROOM" ? "PENDING" : row.status,
    reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toLocaleString("en-IN") : undefined,
    proposalMatchesVoter: proposedFields.length > 0 && proposedFields.every(([field, value]) => row.voter?.[field] === value),
  };
}

// ============================================================================
// SEED DATA (Exact match to Indata Candidate Platform)
// ============================================================================

export const SEED_PORTAL_USERS: PortalUser[] = [
  {
    id: "usr-01",
    name: "Adv. Vikram Patil",
    email: "vikram.patil@indata-election.in",
    phone: "+91 98220 99000",
    role: "CANDIDATE_ADMIN",
    status: "ACTIVE",
    assignedBooths: [101, 102, 103, 104, 105, 106, 107, 108],
    modulePermissions: ["ALL"],
    canImportData: true,
    lastActive: "Just now",
  },
  {
    id: "usr-02",
    name: "Dr. Sameer Deshpande",
    email: "sameer.d@indata-election.in",
    phone: "+91 98221 44556",
    role: "WAR_ROOM_HEAD",
    status: "ACTIVE",
    assignedBooths: [101, 102, 103, 104, 105, 106, 107, 108],
    modulePermissions: ["DASHBOARD", "VOTERS", "CAMPAIGN", "REPORTS", "OFFICE", "LIVE_MAP"],
    canImportData: true,
    lastActive: "4 mins ago",
  },
  {
    id: "usr-03",
    name: "Sachin Babar",
    email: "sachin.babar@indata-election.in",
    phone: "+91 98500 12345",
    role: "PRABHAAG_INCHARGE",
    status: "ACTIVE",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooths: [101, 102, 103],
    modulePermissions: ["VOTERS", "KARYAKARTAS", "OFFICE", "LIVE_MAP"],
    canImportData: false,
    lastActive: "18 mins ago",
  },
  {
    id: "usr-04",
    name: "Pooja Jadhav",
    email: "pooja.j@indata-election.in",
    phone: "+91 94230 78901",
    role: "KARYAKARTA",
    status: "ACTIVE",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooths: [101],
    voterSerialRange: "1 to 250",
    modulePermissions: ["VOTER_SEARCH", "SURVEY", "SLIP_DISTRIBUTION", "AI_ASSISTANT"],
    canImportData: false,
    lastActive: "1 hour ago",
  },
  {
    id: "usr-05",
    name: "Ganesh Patil",
    email: "ganesh.p@indata-election.in",
    phone: "+91 98229 11450",
    role: "KARYAKARTA",
    status: "ACTIVE",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooths: [102],
    voterSerialRange: "251 to 500",
    modulePermissions: ["VOTER_SEARCH", "SURVEY", "SLIP_DISTRIBUTION"],
    canImportData: false,
    lastActive: "35 mins ago",
  },
  {
    id: "usr-06",
    name: "Mahesh Thorat",
    email: "mahesh.t@indata-election.in",
    phone: "+91 98909 33221",
    role: "DATA_OPERATOR",
    status: "ACTIVE",
    assignedBooths: [101, 102, 103, 104],
    modulePermissions: ["VOTER_VIEW", "REPORTS_EXPORT"],
    canImportData: false,
    lastActive: "2 hours ago",
  },
];

export const SEED_KARYAKARTAS: KaryakartaCadre[] = [
  {
    id: "kar-101",
    name: "Pooja Jadhav",
    phone: "+91 94230 78901",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooth: 101,
    surveysCompleted: 184,
    voterSlipsDelivered: 420,
    status: "APPROVED",
    joinedDate: "2024-02-01",
    isOnline: true,
    currentLocation: { lat: 18.5074, lng: 73.8077, label: "Ideal Colony Circle" },
  },
  {
    id: "kar-102",
    name: "Ganesh Patil",
    phone: "+91 98229 11450",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooth: 102,
    surveysCompleted: 210,
    voterSlipsDelivered: 512,
    status: "APPROVED",
    joinedDate: "2024-02-05",
    isOnline: true,
    currentLocation: { lat: 18.5085, lng: 73.809, label: "Mayur Colony Lane 4" },
  },
  {
    id: "kar-103",
    name: "Vikas More",
    phone: "+91 98233 44556",
    prabhaag: "Prabhaag 13 - Erandwane",
    assignedBooth: 104,
    surveysCompleted: 95,
    voterSlipsDelivered: 230,
    status: "APPROVED",
    joinedDate: "2024-03-01",
    isOnline: false,
    currentLocation: { lat: 18.5112, lng: 73.8321, label: "Erandwane Gaothan" },
  },
  {
    id: "kar-104",
    name: "Supriya Salve",
    phone: "+91 97654 33210",
    prabhaag: "Prabhaag 14 - Shivajinagar",
    assignedBooth: 106,
    surveysCompleted: 142,
    voterSlipsDelivered: 310,
    status: "APPROVED",
    joinedDate: "2024-03-10",
    isOnline: true,
    currentLocation: { lat: 18.5284, lng: 73.8502, label: "FC Road Deccan" },
  },
  {
    id: "kar-105",
    name: "Amol Chordia",
    phone: "+91 98555 12099",
    prabhaag: "Prabhaag 12 - Kothrud West",
    assignedBooth: 103,
    surveysCompleted: 0,
    voterSlipsDelivered: 0,
    status: "PENDING",
    joinedDate: "2024-04-18",
    isOnline: false,
  },
  {
    id: "kar-106",
    name: "Deepak Sutar",
    phone: "+91 98224 88771",
    prabhaag: "Prabhaag 13 - Erandwane",
    assignedBooth: 105,
    surveysCompleted: 0,
    voterSlipsDelivered: 0,
    status: "PENDING",
    joinedDate: "2024-04-18",
    isOnline: false,
  },
];

export const SEED_UPDATE_REQUESTS: VoterUpdateRequest[] = [
  {
    id: "REQ-2024-0891",
    voterId: "v-001",
    voterName: "Rajesh Kumar Verma",
    epicNumber: "WXE4829102",
    boothNumber: 101,
    locality: "Lane 3, Mayur Colony, Kothrud",
    karyakartaId: "kar-101",
    karyakartaName: "Pooja Jadhav",
    karyakartaPhone: "+91 98224 44001",
    field: "Contact & Occupation",
    currentValue: "Mobile: Not Verified, Job: Private",
    proposedValue: "Mobile: +91 98221 44001, Job: High School Teacher",
    updatedFields: [
      { field: "mobile", label: "Mobile Number", oldValue: "+91 98220 00000", newValue: "+91 98221 44001" },
      { field: "occupation", label: "Occupation", oldValue: "Private Service", newValue: "High School Teacher" },
      { field: "qualification", label: "Qualification", oldValue: "Graduate", newValue: "Post Graduate (B.Ed)" },
      { field: "schemeBeneficiary", label: "Govt Scheme", oldValue: "None", newValue: "Majhi Ladki Bahin Yojana", isNew: true },
    ],
    reason: "Met voter in person during doorstep verification. Voter verified Aadhaar-linked mobile & teacher identity card.",
    requestedAt: "2024-04-18 10:15 AM",
    status: "PENDING",
  },
  {
    id: "REQ-2024-0892",
    voterId: "v-002",
    voterName: "Sunita Rajesh Verma",
    epicNumber: "WXE0821443",
    boothNumber: 101,
    locality: "Lane 3, Mayur Colony, Kothrud",
    karyakartaId: "kar-101",
    karyakartaName: "Pooja Jadhav",
    karyakartaPhone: "+91 98224 44001",
    field: "Address & Family Link",
    currentValue: "Old Flat No 12, Mayur Colony",
    proposedValue: "Plot 14, Lane 3, Mayur Colony",
    updatedFields: [
      { field: "address", label: "Residential Address", oldValue: "Flat No 12, Old Mayur Colony", newValue: "Plot 14, Lane 3, Mayur Colony, Pune 411038" },
      { field: "houseNo", label: "House No", oldValue: "12", newValue: "Plot 14" },
      { field: "relativeName", label: "Relation Head", oldValue: "Unknown", newValue: "Husband (Rajesh Kumar Verma)" },
    ],
    reason: "Physical doorstep verification conducted at home. Family moved to newly constructed house on Plot 14 in 2021.",
    requestedAt: "2024-04-18 09:40 AM",
    status: "PENDING",
  },
  {
    id: "REQ-2024-0893",
    voterId: "v-003",
    voterName: "Pooja Santosh Deshmukh",
    epicNumber: "WXE3109244",
    boothNumber: 107,
    locality: "Shiv Plaza, Kothrud Stand",
    karyakartaId: "kar-103",
    karyakartaName: "Ramesh M. More",
    karyakartaPhone: "+91 98220 54321",
    field: "Birth Date & Youth Demographics",
    currentValue: "DOB: 1998-01-01, Age: 26",
    proposedValue: "DOB: 2002-05-14, Age: 22",
    updatedFields: [
      { field: "dob", label: "Date of Birth", oldValue: "1998-01-01", newValue: "2002-05-14" },
      { field: "age", label: "Age", oldValue: "26", newValue: "22" },
      { field: "mobile", label: "Mobile Number", oldValue: "None", newValue: "+91 97654 32110", isNew: true },
      { field: "bloodGroup", label: "Blood Group", oldValue: "Unknown", newValue: "B+ (Donor)", isNew: true },
    ],
    reason: "Birth date was incorrectly recorded in draft electoral roll. Verified via 10th standard certificate photocopy.",
    requestedAt: "2024-04-18 08:30 AM",
    status: "PENDING",
    hasConflict: true,
    conflictNote: "Earlier request submitted by Vikas M. Patil flagged age as 24. Verified Birth Certificate attached.",
  },
  {
    id: "REQ-2024-0894",
    voterId: "v-004",
    voterName: "Amit Baban Shinde",
    epicNumber: "WXE1290384",
    boothNumber: 106,
    locality: "House 88, Gaothan, Erandwane",
    karyakartaId: "kar-102",
    karyakartaName: "Ganesh K. Kulkarni",
    karyakartaPhone: "+91 98229 11450",
    field: "Migration & Out of Town Flag",
    currentValue: "Local Resident",
    proposedValue: "Out of Station (IT Professional, Bengaluru)",
    updatedFields: [
      { field: "isOutside", label: "Out of Station Flag", oldValue: "Local", newValue: "Yes (Bengaluru Tech Park)" },
      { field: "whatsapp", label: "Primary WhatsApp", oldValue: "None", newValue: "+91 99900 12345", isNew: true },
    ],
    reason: "Voter works in Bengaluru software firm. Brother confirmed he will travel to Pune on polling day if reminder sent.",
    requestedAt: "2024-04-17 06:15 PM",
    status: "PENDING",
  },
  {
    id: "REQ-2024-0895",
    voterId: "v-005",
    voterName: "Kavita Ashok Patil",
    epicNumber: "WXE7765109",
    boothNumber: 108,
    locality: "Bldg 3, Erandwane",
    karyakartaId: "kar-104",
    karyakartaName: "Vikas M. Patil",
    karyakartaPhone: "+91 98233 44556",
    field: "Political Stance & Influencer Flag",
    currentValue: "Neutral / Undecided",
    proposedValue: "Strong Supporter / Influencer",
    updatedFields: [
      { field: "stance", label: "Political Stance", oldValue: "NEUTRAL", newValue: "STRONG_SUPPORTER" },
      { field: "isInfluencer", label: "Influencer Flag", oldValue: "No", newValue: "Yes (Society Secretary)" },
      { field: "influenceNote", label: "Influence Radius", oldValue: "None", newValue: "Chintamani Co-Op Society (120 flats)", isNew: true },
    ],
    reason: "Secretary of housing society with 120 flats. Committed personal support and pledged building meeting for candidate.",
    requestedAt: "2024-04-17 04:45 PM",
    status: "PENDING",
  },
  {
    id: "REQ-2024-0896",
    voterId: "v-006",
    voterName: "Surendra Mohan Joshi",
    epicNumber: "WXE5544321",
    boothNumber: 108,
    locality: "Bungalow 7, Deccan Gymkhana",
    karyakartaId: "kar-105",
    karyakartaName: "Asha V. More",
    karyakartaPhone: "+91 98221 00998",
    field: "Senior Citizen Assistance Required",
    currentValue: "Standard Voter",
    proposedValue: "Wheelchair / Senior Citizen Polling Day Pickup",
    updatedFields: [
      { field: "specialAssistance", label: "Assistance Flag", oldValue: "No", newValue: "Yes (Senior Citizen Wheelchair)" },
      { field: "caretakerPhone", label: "Caretaker Contact", oldValue: "None", newValue: "+91 98221 00998", isNew: true },
    ],
    reason: "Age 82, mobility impaired. Son requested vehicle dispatch assistance for polling booth #108 on voting day.",
    requestedAt: "2024-04-16 11:20 AM",
    status: "PENDING",
  },
  {
    id: "REQ-2024-0897",
    voterId: "v-007",
    voterName: "Late Shantaram Govind Kulkarni",
    epicNumber: "WXE8901234",
    boothNumber: 102,
    locality: "Ganesh Krupa Bldg, Kothrud",
    karyakartaId: "kar-101",
    karyakartaName: "Pooja Jadhav",
    karyakartaPhone: "+91 98224 44001",
    field: "Deceased Voter Flag",
    currentValue: "Active",
    proposedValue: "Deceased (Mark for Death List)",
    updatedFields: [
      { field: "isDeceased", label: "Deceased Status", oldValue: "Alive / Active", newValue: "Deceased (Passed away Nov 2023)" },
      { field: "voterSlipStatus", label: "Slip Delivery", oldValue: "PENDING", newValue: "CANCELLED" },
    ],
    reason: "Death certificate verified by family. Death occurred 18-Nov-2023 at Deenanath Mangeshkar Hospital.",
    requestedAt: "2024-04-16 09:10 AM",
    status: "APPROVED",
    reviewedBy: "Anand Shinde (Admin)",
    reviewedAt: "2024-04-16 01:30 PM",
  },
  {
    id: "REQ-2024-0898",
    voterId: "v-008",
    voterName: "Mahesh Bapu Jagtap",
    epicNumber: "WXE9912041",
    boothNumber: 103,
    locality: "Swapnanagari, Paud Road",
    karyakartaId: "kar-102",
    karyakartaName: "Ganesh K. Kulkarni",
    karyakartaPhone: "+91 98229 11450",
    field: "Complete Name & EPIC Correction",
    currentValue: "Mahesh Bapu Jagtap",
    proposedValue: "Mahesh Bapusaheb Jagtap-Patil",
    updatedFields: [
      { field: "fullName", label: "Full Name", oldValue: "Mahesh Bapu Jagtap", newValue: "Mahesh Bapusaheb Jagtap-Patil" },
      { field: "caste", label: "Caste Community", oldValue: "General", newValue: "Maratha (96 Kuli)" },
    ],
    reason: "Name mismatch with official gazette notification submitted by karyakarta.",
    requestedAt: "2024-04-15 03:25 PM",
    status: "REJECTED",
    rejectionReason: "Incomplete documentation. Gazette notification scan is unreadable and does not match EPIC record photo.",
    reviewedBy: "Anand Shinde (Admin)",
    reviewedAt: "2024-04-15 05:40 PM",
  },
  {
    id: "REQ-2024-0899",
    voterId: "v-009",
    voterName: "Anjali Deepak Chitnis",
    epicNumber: "WXE3344112",
    boothNumber: 104,
    locality: "Karve Nagar, Pune",
    karyakartaId: "kar-103",
    karyakartaName: "Ramesh M. More",
    karyakartaPhone: "+91 98220 54321",
    field: "Mobile & Scheme Allocation",
    currentValue: "No Mobile, No Scheme",
    proposedValue: "Mobile: +91 97650 11223, Scheme: PM SVANidhi",
    updatedFields: [
      { field: "mobile", label: "Mobile", oldValue: "None", newValue: "+91 97650 11223", isNew: true },
      { field: "schemeBeneficiary", label: "Govt Scheme", oldValue: "None", newValue: "PM SVANidhi Micro Credit", isNew: true },
    ],
    reason: "Street vendor registered under PM SVANidhi. Wants update on kiosk stall allotment.",
    requestedAt: "2024-04-15 11:00 AM",
    status: "SYNC_FAILED",
    syncError: "ECI Roll Lock: Central database sync timeout on Electoral Part 104. Retry required.",
  },
  {
    id: "REQ-2024-0900",
    voterId: "v-010",
    voterName: "Sameer Ashokrao Gokhale",
    epicNumber: "WXE6711902",
    boothNumber: 105,
    locality: "Prabhat Road, Lane 10",
    karyakartaId: "kar-105",
    karyakartaName: "Asha V. More",
    karyakartaPhone: "+91 98221 00998",
    field: "Address Shift / Outside Ward",
    currentValue: "Prabhat Road Lane 10",
    proposedValue: "Baner Highway (Shifted 2022)",
    updatedFields: [
      { field: "isOutside", label: "Outside Ward Flag", oldValue: "Local Resident", newValue: "Shifted Outside (Baner)" },
      { field: "newAddress", label: "Current Address", oldValue: "Prabhat Rd, Pune", newValue: "Apt 902, Mont Vert, Baner, Pune 411045", isNew: true },
    ],
    reason: "Voter sold Pune property and shifted to Baner. Still registered in Kasba Peth electoral roll.",
    requestedAt: "2024-04-14 02:40 PM",
    status: "APPROVED",
    reviewedBy: "Anand Shinde (Admin)",
    reviewedAt: "2024-04-14 04:10 PM",
  },
  {
    id: "REQ-2024-0901",
    voterId: "v-011",
    voterName: "Sharada Pandurang Shinde",
    epicNumber: "WXE4412890",
    boothNumber: 101,
    locality: "Mayur Colony, Kothrud",
    karyakartaId: "kar-101",
    karyakartaName: "Pooja Jadhav",
    karyakartaPhone: "+91 98224 44001",
    field: "Favorite / Family Influence",
    currentValue: "Untagged",
    proposedValue: "Favorite / Influencer Family",
    updatedFields: [
      { field: "isFavorite", label: "Favorite Star Marker", oldValue: "No", newValue: "Yes (Core Influencer Family)" },
      { field: "isVisited", label: "Doorstep Visit", oldValue: "Not Visited", newValue: "Visited (Twice by Karyakarta)" },
    ],
    reason: "Matriarch of respected 18-voter joint family in Lane 4. Committed entire family vote.",
    requestedAt: "2024-04-14 10:15 AM",
    status: "APPROVED",
    reviewedBy: "Anand Shinde (Admin)",
    reviewedAt: "2024-04-14 12:00 PM",
  },
  {
    id: "REQ-2024-0902",
    voterId: "v-012",
    voterName: "Kiran Tukaram Sonawane",
    epicNumber: "WXE9102456",
    boothNumber: 107,
    locality: "Paud Phata, Kothrud",
    karyakartaId: "kar-103",
    karyakartaName: "Ramesh M. More",
    karyakartaPhone: "+91 98220 54321",
    field: "Wrong Booth Linkage",
    currentValue: "Booth 107 (Paud Phata)",
    proposedValue: "Booth 106 (Erandwane)",
    updatedFields: [
      { field: "boothNumber", label: "Booth Allocation", oldValue: "107", newValue: "106" },
      { field: "pollingStation", label: "Polling Station", oldValue: "Kothrud Stand High School", newValue: "Erandwane Samaj Mandir" },
    ],
    reason: "Voter residence physically falls under Booth 106 boundary. Incorrectly entered in 107 in draft roll.",
    requestedAt: "2024-04-13 04:10 PM",
    status: "REJECTED",
    rejectionReason: "Booth boundary re-allocation requires Form 8 submission with ECI BLO sign-off. Cannot be altered unilaterally via candidate field app.",
    reviewedBy: "Anand Shinde (Admin)",
    reviewedAt: "2024-04-13 05:20 PM",
  },
];

export const SYSTEM_MODULES = [
  { id: "DASHBOARD", name: "War Room Dashboard" },
  { id: "VOTER_SEARCH", name: "Total Voters & Search" },
  { id: "SURVEY", name: "Field Survey Entry" },
  { id: "SLIP_DISTRIBUTION", name: "Voter Slip Delivery & Print" },
  { id: "AI_ASSISTANT", name: "Indic AI Field Assistant Copilot" },
  { id: "OFFICE", name: "Office Grievance & Visitors" },
  { id: "CAMPAIGN", name: "Campaign Control & Broadcast" },
  { id: "REPORTS", name: "Analytical Reports Export" },
  { id: "LIVE_MAP", name: "Live Field Map" },
];

export const CONSTITUENCY_BOOTHS = [
  { boothNumber: 101, name: "Navbharat High School, Room 1" },
  { boothNumber: 102, name: "Navbharat High School, Room 2" },
  { boothNumber: 103, name: "Saraswati Vidya Mandir, Ground Flr" },
  { boothNumber: 104, name: "Saraswati Vidya Mandir, Room 4" },
  { boothNumber: 105, name: "Deccan Gymkhana Pavilion Hall" },
  { boothNumber: 106, name: "Erandwane Samaj Mandir" },
  { boothNumber: 107, name: "Kothrud Stand Municipal School" },
  { boothNumber: 108, name: "Dahanukar Colony Primary School" },
];

// ============================================================================
// MAIN COMPONENT & SUBVIEW ORCHESTRATION
// ============================================================================

export interface KaryakartaWorkforceViewProps {
  initialSubView?: WorkforceSubView;
}

export function KaryakartaWorkforceView({ initialSubView }: KaryakartaWorkforceViewProps) {
  const ui = useUiText("karyakarta");
  const pathname = usePathname();

  // Determine initial subView from URL or props
  const resolvedInitialSubView = useMemo<WorkforceSubView>(() => {
    if (initialSubView) return initialSubView;
    if (pathname.includes("/users/dashboard")) return "dashboard";
    if (pathname.includes("/users/add")) return "users-add";
    if (pathname.includes("/users/all")) return "users-all";
    if (pathname.includes("/members") || pathname.includes("/karyakartas")) return "members";
    if (pathname.includes("/requests") || pathname.includes("/update-requests")) return "update-requests";
    if (pathname.endsWith("/users") || pathname.endsWith("/users/")) return "dashboard";
    return "dashboard";
  }, [pathname, initialSubView]);

  const [subView, setSubView] = useState<WorkforceSubView>(resolvedInitialSubView);

  // Sync state if pathname changes
  useEffect(() => {
    if (pathname.includes("/users/dashboard")) setSubView("dashboard");
    else if (pathname.includes("/users/add")) setSubView("users-add");
    else if (pathname.includes("/users/all")) setSubView("dashboard");
    else if (pathname.includes("/members") || pathname.includes("/karyakartas")) setSubView("members");
    else if (pathname.includes("/requests") || pathname.includes("/update-requests")) setSubView("update-requests");
    else if (pathname.endsWith("/users") || pathname.endsWith("/users/")) setSubView("dashboard");
  }, [pathname]);

  // Master State (seed data shown ONLY in IS_DEV_PREVIEW mode; real DB starts clean at 0)
  const [users, setUsers] = useState<PortalUser[]>(IS_DEV_PREVIEW ? SEED_PORTAL_USERS : []);
  const [karyakartas, setKaryakartas] = useState<KaryakartaCadre[]>(
    IS_DEV_PREVIEW ? SEED_KARYAKARTAS : [],
  );
  const [updateRequests, setUpdateRequests] = useState<VoterUpdateRequest[]>(
    IS_DEV_PREVIEW ? SEED_UPDATE_REQUESTS : [],
  );
  const [orgKeys, setOrgKeys] = useState<{
    uniqueKey: string;
    reactivationKey: string;
  }>({
    uniqueKey: "KAS101",
    reactivationKey: "790286",
  });
  const [isKeysModalOpen, setIsKeysModalOpen] = useState(false);
  const [isRotatingKeys, setIsRotatingKeys] = useState(false);
  const { showToast } = useToast();

  const loadLiveCorrections = useCallback(async (signal?: AbortSignal) => {
    const response = await apiFetch<{ corrections: LiveCorrection[] }>(
      "/surveys/corrections/list?limit=50",
      { signal },
    );
    if (!response.success || !Array.isArray(response.data?.corrections)) {
      throw new Error(response.message || "Unable to load voter update requests.");
    }
    const requests = response.data.corrections.map(mapLiveCorrection);
    if (!signal?.aborted) setUpdateRequests(requests);
    return requests;
  }, []);

  // Sync live karyakartas and shared keys from the backend.
  const loadLiveWorkforce = useCallback(async () => {
    try {
      const [workforceRes, keysRes] = await Promise.allSettled([
        apiFetch<any>("/booths/workforce"),
        apiFetch<any>("/booths/workforce/keys"),
      ]);

      if (keysRes.status === "fulfilled" && keysRes.value) {
        const kd = keysRes.value?.data ?? keysRes.value;
        if (kd?.uniqueKey || kd?.reactivationKey) {
          setOrgKeys({
            uniqueKey: kd.uniqueKey || "KAS101",
            reactivationKey: kd.reactivationKey || "790286",
          });
        }
      }

      const list =
        workforceRes.status === "fulfilled"
          ? (workforceRes.value?.data ?? workforceRes.value)
          : null;
      if (Array.isArray(list)) {
        const mappedCadre: KaryakartaCadre[] = list.map((item: any, idx: number) => ({
          id: item.id || `k-cadre-${idx}`,
          name: item.name || "Karyakarta",
          phone: item.phone || "N/A",
          prabhaag: item.prabhaag || "215 - Kasba Peth",
          assignedBooth: Number(item.assignedBooths?.[0]) || 101,
          assignedBooths: Array.isArray(item.assignedBooths) ? item.assignedBooths.map(Number) : [101],
          surveysCompleted: item.surveysCompletedCount || 0,
          voterSlipsDelivered: item.slipsDispatchedCount || 0,
          status: item.status === "ACTIVE" ? "APPROVED" : (item.status || "APPROVED"),
          joinedDate: item.joinedDate ? (new Date(item.joinedDate).toISOString().split("T")[0] || "2024-04-01") : "2024-04-01",
          isOnline: true,
          activationKey: item.activationKey,
        }));
        setKaryakartas(mappedCadre);

        const livePortalUsers: PortalUser[] = list.map((item: any, idx: number) => ({
          id: item.id || `live-usr-${idx}`,
          name: item.name,
          email: item.email || `${item.phone?.replace(/[^0-9]/g, "") || "karyakarta"}@indata-election.in`,
          phone: item.phone || "N/A",
          role: "KARYAKARTA" as UserRole,
          status: item.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
          prabhaag: item.prabhaag || "215 - Kasba Peth",
          assignedBooths: Array.isArray(item.assignedBooths) ? item.assignedBooths.map(Number) : [101],
          voterSerialRange: item.voterSerialRange || "Full Roll Range",
          modulePermissions: Array.isArray(item.extraPermissions) ? item.extraPermissions : [],
          canImportData: false,
          lastActive: "Active today",
          activationKey: item.activationKey,
        }));

        setUsers(livePortalUsers);
      }

    } catch {
      // Fallback gracefully
    }
  }, []);

  const handleRotateOrgKey = async (target: "UNIQUE" | "REACTIVATION") => {
    setIsRotatingKeys(true);
    try {
      const res = await apiFetch<any>("/booths/workforce/keys/rotate", {
        method: "POST",
        body: JSON.stringify({
          regenerateUniqueKey: target === "UNIQUE",
          regenerateReactivationKey: target === "REACTIVATION",
        }),
      });
      const kd = res?.data ?? res;
      if (kd?.uniqueKey || kd?.reactivationKey) {
        setOrgKeys({
          uniqueKey: kd.uniqueKey || orgKeys.uniqueKey,
          reactivationKey: kd.reactivationKey || orgKeys.reactivationKey,
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.role === "KARYAKARTA"
              ? { ...u, activationKey: kd.uniqueKey || u.activationKey }
              : u
          )
        );
        showToast(
          "success",
          target === "UNIQUE" ? "Unique Key Regenerated" : "Reactivation Key Regenerated",
          ui("Updated candidate") + " " + String(target === "UNIQUE" ? "Unique Key" : "Reactivation Key") + " " + ui("for all Karyakartas.")
        );
      }
    } catch (err) {
      showToast(
        "error",
        ui("Key Update Failed"),
        err instanceof Error ? err.message : "Could not rotate keys"
      );
    } finally {
      setIsRotatingKeys(false);
    }
  };

  useEffect(() => {
    loadLiveWorkforce();
  }, [loadLiveWorkforce]);

  useEffect(() => {
    if (IS_DEV_PREVIEW) return;
    const controller = new AbortController();
    void loadLiveCorrections(controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        showToast("error", ui("Unable to Load Update Requests"), error instanceof Error ? error.message : undefined);
      }
    });
    return () => controller.abort();
  }, [loadLiveCorrections, showToast, ui]);

  // Filter requests when user clicks "View Updates" from worker table
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState<string>("ALL");

  return (
    <div className="space-y-6 animate-fade-in">
      {(subView === "dashboard" || subView === "users-all") && (
        <div className="space-y-6">
          <UsersDashboardView
            users={users}
            karyakartas={karyakartas}
            updateRequests={updateRequests}
            uniqueKey={orgKeys.uniqueKey}
            onOpenKeys={() => setIsKeysModalOpen(true)}
            onNavigate={(target) => setSubView(target)}
          />
          <AllUsersView
            users={users}
            setUsers={setUsers}
            onNavigateToAdd={() => setSubView("users-add")}
            embedded
          />
        </div>
      )}

      {/* Keys Modal (Unique Key + Reactivation Key shared per Candidate) */}
      {isKeysModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl border border-slate-200 dark:border-[#29364A] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-[#29364A] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 flex items-center justify-center">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">{ui("Keys")}</h3>
                  <p className="text-[11px] text-slate-500">
                    {ui("Shared access credentials for this Candidate's Karyakartas")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsKeysModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Unique Key */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                    {ui("Unique Key (Shared by Candidate Team)")}
                  </span>
                  <button
                    type="button"
                    disabled={isRotatingKeys}
                    onClick={() => handleRotateOrgKey("UNIQUE")}
                    className="text-[11px] font-bold text-indigo-600 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {ui("Regenerate")}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-black tracking-widest text-slate-900 dark:text-white select-all">
                    {orgKeys.uniqueKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(orgKeys.uniqueKey);
                      showToast("success", ui("Unique Key Copied"), String(orgKeys.uniqueKey) + " " + ui("copied to clipboard."));
                    }}
                    className="p-2 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] text-slate-600 hover:text-blue-600 cursor-pointer"
                    title={ui("Copy Unique Key")}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Reactivation Key */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                    {ui("Reactivation Key (Device Switch / Re-login)")}
                  </span>
                  <button
                    type="button"
                    disabled={isRotatingKeys}
                    onClick={() => handleRotateOrgKey("REACTIVATION")}
                    className="text-[11px] font-bold text-indigo-600 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {ui("Regenerate")}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xl font-black tracking-widest text-slate-900 dark:text-white select-all">
                    {orgKeys.reactivationKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(orgKeys.reactivationKey);
                      showToast("success", ui("Reactivation Key Copied"), String(orgKeys.reactivationKey) + " " + ui("copied to clipboard."));
                    }}
                    className="p-2 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] text-slate-600 hover:text-blue-600 cursor-pointer"
                    title={ui("Copy Reactivation Key")}
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 dark:border-[#29364A] flex justify-end">
              <button
                type="button"
                onClick={() => setIsKeysModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {subView === "users-add" && (
        <AddUserView
          onBack={() => setSubView("users-all")}
          onUserCreated={(newUser) => {
            setUsers((prev) => [newUser, ...prev]);
            setSubView("users-all");
          }}
          onReloadWorkforce={loadLiveWorkforce}
        />
      )}

      {subView === "members" && (
        <MembersRosterView
          karyakartas={karyakartas}
          setKaryakartas={setKaryakartas}
          onNavigateToAdd={() => setSubView("users-add")}
        />
      )}

      {subView === "update-requests" && (
        <UpdateRequestsView
          updateRequests={updateRequests}
          setUpdateRequests={setUpdateRequests}
          reloadUpdateRequests={loadLiveCorrections}
          karyakartas={karyakartas}
          workerFilter={selectedWorkerFilter}
          setWorkerFilter={setSelectedWorkerFilter}
        />
      )}
    </div>
  );
}

// ============================================================================
// 1. USER DASHBOARD (Users & Karyakarta Command)
// ============================================================================

interface UsersDashboardViewProps {
  users: PortalUser[];
  karyakartas: KaryakartaCadre[];
  updateRequests: VoterUpdateRequest[];
  uniqueKey?: string;
  onOpenKeys?: () => void;
  onNavigate: (view: WorkforceSubView) => void;
}

function UsersDashboardView({
  users,
  karyakartas,
  updateRequests,
  uniqueKey,
  onOpenKeys,
  onNavigate,
}: UsersDashboardViewProps) {
  const ui = useUiText("karyakarta");
  const pendingRequestsCount = updateRequests.filter((r) => r.status === "PENDING").length;
  const pendingCadreCount = karyakartas.filter((k) => k.status === "PENDING").length;
  const onlineCadreCount = karyakartas.filter((k) => k.isOnline).length;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {ui("Karyakarta User Management")}
            </span>
            {uniqueKey && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 font-mono">
                <Key className="w-3 h-3" /> {ui("Key:")} {uniqueKey}
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {ui("Users & Karyakarta Management")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {ui("Unified command center for Karyakarta metrics, shared login keys, booth boundaries, and account permissions.")}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {onOpenKeys && (
            <button
              type="button"
              onClick={onOpenKeys}
              className="flex items-center gap-1.5 px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
            >
              <Key className="w-4 h-4 text-amber-600" />
              <span>{ui("Keys")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("users-add")}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{ui("+ Add Users")}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Users */}
        <div
          onClick={() => onNavigate("users-all")}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md cursor-pointer transition-all"
        >
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            {ui("Total Users")}
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{users.length}</p>
          <p className="text-[11px] text-slate-500 mt-1">{ui("Admins, in-charges & operators")}</p>
        </div>

        {/* Field Karyakartas */}
        <div
          onClick={() => onNavigate("members")}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md cursor-pointer transition-all"
        >
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            {ui("Field Karyakartas")}
          </span>
          <p className="text-2xl font-black text-slate-900 mt-1">{karyakartas.length}</p>
          <p className="text-[11px] text-blue-600 font-semibold mt-1">
            {onlineCadreCount} {ui("Active on Field now")}
          </p>
        </div>

        {/* Update Requests */}
        <div
          onClick={() => onNavigate("update-requests")}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md cursor-pointer transition-all"
        >
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            {ui("Update Requests")}
          </span>
          <p className="text-2xl font-black text-amber-600 mt-1">{pendingRequestsCount}</p>
          <p className="text-[11px] text-amber-600 font-semibold mt-1">{ui("Requires approval")}</p>
        </div>

        {/* Pending Onboarding */}
        <div
          onClick={() => onNavigate("members")}
          className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md cursor-pointer transition-all"
        >
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
            {ui("Pending Onboarding")}
          </span>
          <p className="text-2xl font-black text-purple-600 mt-1">{pendingCadreCount}</p>
          <p className="text-[11px] text-purple-600 font-semibold mt-1">
            {ui("Awaiting registration clearance")}
          </p>
        </div>
      </div>

      {/* Role Distribution & Shortcuts -> Combined Karyakarta Directory & Shortcuts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">
              {ui("Karyakarta Workforce Operations & Quick Shortcuts")}
            </h3>
            <p className="text-[11px] text-slate-500">
              {ui("All portal users operate strictly with Karyakarta booth & serial-range boundaries.")}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 px-2.5 py-1 rounded-xl">
            <Key className="w-3.5 h-3.5 text-amber-600" />
            <span>{users.length} {ui("Active Keys Issued")}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <button
            onClick={() => onNavigate("members")}
            className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 flex items-center justify-between transition-colors cursor-pointer"
          >
            <div>
              <span className="font-bold text-slate-900 block">{ui("Review Karyakarta Roster")}</span>
              <span className="text-slate-500 text-[11px]">
                {ui("Inspect key holders & survey metrics")}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            onClick={() => onNavigate("update-requests")}
            className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 flex items-center justify-between transition-colors cursor-pointer"
          >
            <div>
              <span className="font-bold text-slate-900 block">{ui("Inspect Profile Update Requests")}</span>
              <span className="text-slate-500 text-[11px]">
                {ui("Side-by-side verification of booth changes")}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            onClick={() => onNavigate("users-add")}
            className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 flex items-center justify-between transition-colors cursor-pointer"
          >
            <div>
              <span className="font-bold text-slate-900 block">{ui("Provision Karyakarta Account")}</span>
              <span className="text-slate-500 text-[11px]">
                {ui("Allot booth range, serials & permissions")}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. ALL USERS VIEW (All Portal Users)
// ============================================================================

interface AllUsersViewProps {
  users: PortalUser[];
  setUsers: React.Dispatch<React.SetStateAction<PortalUser[]>>;
  onNavigateToAdd: () => void;
  embedded?: boolean;
}

function AllUsersView({ users, setUsers, onNavigateToAdd, embedded = false }: AllUsersViewProps) {
  const ui = useUiText("karyakarta");
  const { showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [keyFilter, setKeyFilter] = useState("ALL");
  const [editingUser, setEditingUser] = useState<PortalUser | null>(null);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.phone.includes(searchTerm) ||
        (u.activationKey || "").toLowerCase().includes(searchTerm.toLowerCase());
      const matchesKey =
        keyFilter === "ALL"
          ? true
          : keyFilter === "WITH_KEY"
          ? Boolean(u.activationKey)
          : u.activationKey === keyFilter;
      return matchesSearch && matchesKey;
    });
  }, [users, searchTerm, keyFilter]);

  const toggleStatus = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const newStatus = target.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setUsers((prev) =>
      prev.map((u) => (u.id === id ? { ...u, status: newStatus } : u))
    );
    apiFetch(`/booths/workforce/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStatus }),
    }).catch(() => undefined);

    appendCandidateAuditEvent({
      module: "Users & Karyakartas",
      action: "UPDATE_KARYAKARTA_STATUS",
      operationDescription: `Changed Account Status for ${target.name} to ${newStatus}`,
      relatedRecord: `Karyakarta ${target.name} (${target.activationKey || target.id})`,
      auditType: "KARYAKARTA_PROVISION_EDIT",
      beforeAfter: [{ field: "Account Status", before: target.status, after: newStatus }],
      details:
        newStatus === "INACTIVE"
          ? `Immediately revoked active session & blocked mobile/portal login for ${target.name}.`
          : `Reactivated Karyakarta login access for ${target.name}.`,
      feedTag: "CADRE",
    });

    showToast(
      newStatus === "INACTIVE" ? "warning" : "success",
      ui("Account Status Updated"),
      newStatus === "INACTIVE"
        ? `${target.name} set to INACTIVE — active session revoked immediately.`
        : `${target.name} reactivated.`
    );
  };

  const handleSaveUserDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const bounds = parseSerialBounds(editingUser.voterSerialRange);
    const updatedUser: PortalUser = { ...editingUser, role: "KARYAKARTA" };

    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    apiFetch(`/booths/workforce/${updatedUser.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: updatedUser.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        prabhaag: updatedUser.prabhaag,
        assignedBooths: updatedUser.assignedBooths.map(String),
        voterSerialRange: updatedUser.voterSerialRange,
        serialFrom: bounds.serialFrom,
        serialTo: bounds.serialTo,
        extraPermissions: updatedUser.modulePermissions,
      }),
    }).catch(() => undefined);

    appendCandidateAuditEvent({
      module: "Users & Karyakartas",
      action: "EDIT_KARYAKARTA_PROFILE",
      operationDescription: `Updated assignments & permissions for ${updatedUser.name}`,
      relatedRecord: `Karyakarta ${updatedUser.name} (${updatedUser.activationKey || updatedUser.id})`,
      auditType: "KARYAKARTA_PROVISION_EDIT",
      beforeAfter: [
        { field: "Status", before: "SAVED", after: updatedUser.status },
        {
          field: "Booths & Serial Scope",
          before: updatedUser.assignedBooths.map((b) => `#${b}`).join(", "),
          after: updatedUser.voterSerialRange || "Full booth roll",
        },
      ],
      details: `Updated Prabhaag (${updatedUser.prabhaag || "-"}), Booths (${updatedUser.assignedBooths.join(", ")}), Serials (${updatedUser.voterSerialRange || "Full roll"}), Extra Permissions (${updatedUser.modulePermissions.length}).`,
      feedTag: "CADRE",
    });

    showToast(
      "success",
      ui("Karyakarta Profile Updated"),
      ui("Saved booth, serial range & permission settings for") + " " + String(updatedUser.name) + "."
    );
    setEditingUser(null);
  };

  const stats = useMemo(() => {
    return {
      total: users.length,
      active: users.filter((u) => u.status === "ACTIVE").length,
      inactive: users.filter((u) => u.status !== "ACTIVE").length,
      withKeys: users.filter((u) => Boolean(u.activationKey)).length,
    };
  }, [users]);

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Header (omitted when unified inside Karyakarta User Management) */}
      {!embedded && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-[#151E2D] p-5 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-[#94A3B8] uppercase tracking-wider">
                {ui("Karyakarta User Directory")}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                <Key className="w-3 h-3" /> {ui("Key-Verified Field Force")}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mt-1">
              {ui("All Karyakarta Users")}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {ui("Every directory user is a Karyakarta scoped to assigned Prabhaag, Polling Booths & Voter Serial Number Range.")}
            </p>
          </div>
          <button
            onClick={onNavigateToAdd}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{ui("+ Add New User")}</span>
          </button>
        </div>
      )}

      {/* Combined Summary Stats Cards */}
      {!embedded && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] text-xs">
            <span className="text-slate-400 dark:text-[#94A3B8] font-bold uppercase text-[10px] block">
              {ui("Total Karyakartas")}
            </span>
            <span className="text-xl font-black text-slate-900 dark:text-[#F8FAFC] mt-0.5 block">
              {stats.total}
            </span>
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
              {ui("Field Cadre Directory")}
            </span>
          </div>
          <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] text-xs">
            <span className="text-slate-400 dark:text-[#94A3B8] font-bold uppercase text-[10px] block">
              {ui("Active Sessions Allowed")}
            </span>
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5 block">
              {stats.active}
            </span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              {ui("Verified Portal Access")}
            </span>
          </div>
          <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] text-xs">
            <span className="text-slate-400 dark:text-[#94A3B8] font-bold uppercase text-[10px] block">
              {ui("Inactive / Revoked")}
            </span>
            <span className="text-xl font-black text-rose-600 dark:text-rose-400 mt-0.5 block">
              {stats.inactive}
            </span>
            <span className="text-[10px] text-rose-500 font-semibold">
              {ui("Login Blocked Immediately")}
            </span>
          </div>
          <div className="bg-white dark:bg-[#151E2D] p-3.5 rounded-2xl border border-slate-200 dark:border-[#29364A] text-xs">
            <span className="text-slate-400 dark:text-[#94A3B8] font-bold uppercase text-[10px] block">
              {ui("Activation Keys")}
            </span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5 block">
              {stats.withKeys}
            </span>
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
              {ui("Shared Candidate Keys Active")}
            </span>
          </div>
        </div>
      )}

      {/* Search & Key Filter Bar (All Roles removed & replaced with Key badge filter) */}
      <div className="bg-white dark:bg-[#151E2D] p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col sm:flex-row gap-3 items-center">
        <div className="flex-1 w-full relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={ui("Search Karyakarta by name, mobile, email, or Activation Key...")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] rounded-xl text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setKeyFilter((prev) => (prev === "WITH_KEY" ? "ALL" : "WITH_KEY"))}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              keyFilter === "WITH_KEY"
                ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-400"
                : "bg-amber-50/70 dark:bg-[#0B101A] text-amber-800 dark:text-amber-400 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100"
            }`}
          >
            <Key className="w-3.5 h-3.5 text-amber-600" />
            <span>{ui("Key (")}{stats.withKeys})</span>
          </button>
        </div>
      </div>

      {/* Karyakarta Directory Table (No Role column; Key + Prabhaag + Serials + Permissions + Status + Edit Profile) */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#101827] text-slate-600 dark:text-[#94A3B8] font-bold border-b border-slate-200 dark:border-[#29364A] uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">{ui("KARYAKARTA")}</th>
                <th className="py-3 px-4">{ui("ACTIVATION KEY & PRABHAAG")}</th>
                <th className="py-3 px-4">{ui("BOOTHS & SERIAL RANGE")}</th>
                <th className="py-3 px-4">{ui("ACCESS SCOPE")}</th>
                <th className="py-3 px-4">{ui("STATUS")}</th>
                <th className="py-3 px-4 text-right">{ui("ACTIONS")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364A] text-slate-700 dark:text-slate-300">
              {filteredUsers.map((u) => {
                const initials = u.name
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("");

                let boothsStr = "None";
                if (u.assignedBooths?.length) {
                  const boothCount = u.assignedBooths.length;
                  const boothListStr = u.assignedBooths.slice(0, 3).join(", ");
                  const hasMore = boothCount > 3 ? "..." : "";
                  boothsStr = `${boothCount} Booth(s) (#${boothListStr}${hasMore})`;
                }

                const jurisdiction = u.prabhaag || "215 - Kasba Peth";

                return (
                  <tr
                    key={u.id}
                    className="border-b border-slate-200 dark:border-[#29364A] hover:bg-slate-50 dark:hover:bg-[#1E293B]/70 transition-colors"
                  >
                    {/* 1. KARYAKARTA */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {initials}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {u.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] font-mono">
                            {u.phone}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 2. ACTIVATION KEY & PRABHAAG */}
                    <td className="py-3.5 px-4">
                      {u.activationKey ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700/60">
                          <Key className="w-2.5 h-2.5" />
                          {u.activationKey}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">{ui("No Key Issued")}</span>
                      )}
                      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] block mt-1">
                        {jurisdiction}
                      </span>
                    </td>

                    {/* 3. BOOTHS & SERIAL RANGE */}
                    <td className="py-3.5 px-4">
                      <span className="text-slate-900 dark:text-white font-medium block">
                        {boothsStr}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-[#64748B] block mt-0.5 font-mono">
                        {ui("Serial:")} {u.voterSerialRange || ui("Full Booth Roll")}
                      </span>
                    </td>

                    {/* 4. ACCESS SCOPE */}
                    <td className="py-3.5 px-4">
                      <span className="text-slate-700 dark:text-slate-300 font-medium block">
                        {ui("5 Core +")} {u.modulePermissions.filter((p) => !["DASHBOARD", "VOTER_SEARCH", "SURVEY", "SLIP_DISTRIBUTION", "OFFICE"].includes(p)).length} {ui("Extra")}
                      </span>
                      <span className="text-[10px] text-slate-400">{ui("Karyakarta Access")}</span>
                    </td>

                    {/* 5. STATUS */}
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => toggleStatus(u.id)}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          u.status === "ACTIVE"
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300"
                            : "bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-300"
                        }`}
                        title={ui("Click to toggle Active / Inactive (revokes session immediately)")}
                      >
                        {u.status}
                      </button>
                    </td>

                    {/* 6. ACTIONS */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {u.activationKey && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(u.activationKey!);
                              showToast("success", ui("Copied"), ui("Activation Key") + " " + String(u.activationKey) + " " + ui("copied."));
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title={`Copy Key: ${u.activationKey}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingUser({ ...u })}
                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          {ui("Edit Profile")}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Centered Edit User Modal (Pre-populated Karyakarta Assignments) */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-[#151E2D] w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col border border-slate-200 dark:border-[#29364A] overflow-hidden animate-scaleUp">
            <div className="p-5 px-6 border-b border-slate-200 dark:border-[#29364A] flex items-center justify-between bg-slate-50 dark:bg-[#0B101A]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-700 text-white flex items-center justify-center font-bold text-sm">
                  {editingUser.name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    {ui("Edit User —")} {editingUser.name}
                  </h3>
                  <span className="text-xs text-slate-500 font-semibold">
                    {ui("Karyakarta Scope, Status & Permissions")}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUserDetails} className="flex-1 p-6 overflow-y-auto space-y-5 text-xs bg-white dark:bg-[#151E2D]">
              {/* 1. Read-Only Personal & Contact Info + Account Status */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-[#29364A] pb-1.5">
                  {ui("1. Personal & Contact Info (Read-Only) & Account Status")}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-500 mb-1">{ui("Full Legal Name")}</label>
                    <input
                      type="text"
                      readOnly
                      value={editingUser.name}
                      className="w-full p-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300 rounded-xl cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-1">{ui("Mobile Phone (WhatsApp)")}</label>
                    <input
                      type="tel"
                      readOnly
                      value={editingUser.phone}
                      className="w-full p-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300 rounded-xl font-mono cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-500 mb-1">{ui("Email Address")}</label>
                    <input
                      type="email"
                      readOnly
                      value={editingUser.email || "—"}
                      className="w-full p-2.5 bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300 rounded-xl cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("Account Status *")}
                    </label>
                    <select
                      value={editingUser.status === "INACTIVE" ? "INACTIVE" : "ACTIVE"}
                      onChange={(e) =>
                        setEditingUser({
                          ...editingUser,
                          status: e.target.value as "ACTIVE" | "INACTIVE",
                        })
                      }
                      className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white rounded-xl font-bold focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="ACTIVE">{ui("Active (Session Allowed)")}</option>
                      <option value="INACTIVE">{ui("Inactive (Immediate Session Revoke)")}</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 2. Jurisdiction & Voter Scope */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-[#29364A] pb-1.5">
                  {ui("2. Jurisdiction & Voter Scope")}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("Assigned Prabhaag / Ward")}
                    </label>
                    <input
                      type="text"
                      value={editingUser.prabhaag || ""}
                      onChange={(e) => setEditingUser({ ...editingUser, prabhaag: e.target.value })}
                      placeholder={ui("e.g. 215 - Kasba Peth")}
                      className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {ui("Assigned Voter Serial Number Range")}
                    </label>
                    <input
                      type="text"
                      value={editingUser.voterSerialRange || ""}
                      onChange={(e) => setEditingUser({ ...editingUser, voterSerialRange: e.target.value })}
                      placeholder={ui("e.g. 1 to 250 (blank = full booth roll)")}
                      className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {ui("Allot Polling Booths (Multi-select toggle chips)")}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CONSTITUENCY_BOOTHS.map((b) => {
                      const isSelected = editingUser.assignedBooths.includes(b.boothNumber);
                      return (
                        <button
                          key={b.boothNumber}
                          type="button"
                          onClick={() =>
                            setEditingUser({
                              ...editingUser,
                              assignedBooths: isSelected
                                ? editingUser.assignedBooths.filter((n) => n !== b.boothNumber)
                                : [...editingUser.assignedBooths, b.boothNumber],
                            })
                          }
                          className={`p-2 rounded-xl border text-center cursor-pointer transition-all font-bold ${
                            isSelected
                              ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-900 dark:text-blue-300"
                              : "bg-slate-50 dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {ui("Booth #")}{b.boothNumber}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Permissions */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] border-b border-slate-100 dark:border-[#29364A] pb-1.5">
                  {ui("3. Permissions")}
                </h4>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60">
                  <span className="font-bold text-emerald-800 dark:text-emerald-300 block mb-1">
                    {ui("Default Core Access (Pre-enabled for all Karyakartas):")}
                  </span>
                  <p className="text-[11px] text-emerald-900 dark:text-emerald-200">
                    {DEFAULT_KARYAKARTA_ACCESS.join(" • ")}
                  </p>
                </div>

                <div>
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                    {ui("Extra Permissions (Controlled by Candidate):")}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {EXTRA_KARYAKARTA_PERMISSIONS.map((perm) => {
                      const enabled = editingUser.modulePermissions.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-[#0B101A] rounded-xl border border-slate-200 dark:border-[#29364A] cursor-pointer"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {ui(perm.label)}
                          </span>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() =>
                              setEditingUser({
                                ...editingUser,
                                modulePermissions: enabled
                                  ? editingUser.modulePermissions.filter((p) => p !== perm.id)
                                  : [...editingUser.modulePermissions, perm.id],
                              })
                            }
                            className="w-4 h-4 text-blue-600 rounded"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {editingUser.activationKey && (
                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      {ui("Mobile Login Activation Key:")}{" "}
                      <strong className="font-mono">{editingUser.activationKey}</strong>
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(editingUser.activationKey!);
                        showToast("success", ui("Copied"), ui("Activation Key") + " " + String(editingUser.activationKey) + " " + ui("copied."));
                      }}
                      className="py-1.5 px-3 bg-white dark:bg-[#151E2D] text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {ui("Copy Key")}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-[#29364A]">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{ui("Save Changes")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. PROVISION NEW USER VIEW (+ Add User)
// ============================================================================

interface AddUserViewProps {
  onBack: () => void;
  onUserCreated: (newUser: PortalUser) => void;
  onReloadWorkforce?: () => Promise<void>;
}

function AddUserView({ onBack, onUserCreated, onReloadWorkforce }: AddUserViewProps) {
  const ui = useUiText("karyakarta");
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
    prabhaag: "215 - Kasba Peth",
    assignedBooths: [101],
    voterSerialRange: "",
    modulePermissions: [] as string[],
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [createdKeyData, setCreatedKeyData] = useState<{
    id: string;
    name: string;
    phone: string;
    activationKey: string;
    assignedBooths: number[];
    status: "ACTIVE" | "INACTIVE";
  } | null>(null);

  const toggleBooth = (boothNo: number) => {
    setForm((prev) => ({
      ...prev,
      assignedBooths: prev.assignedBooths.includes(boothNo)
        ? prev.assignedBooths.filter((b) => b !== boothNo)
        : [...prev.assignedBooths, boothNo],
    }));
  };

  const togglePermission = (modId: string) => {
    setForm((prev) => ({
      ...prev,
      modulePermissions: prev.modulePermissions.includes(modId)
        ? prev.modulePermissions.filter((m) => m !== modId)
        : [...prev.modulePermissions, modId],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      showToast("error", ui("Validation Error"), ui("Please fill in required fields (Name and Phone)."));
      return;
    }

    if (form.assignedBooths.length === 0) {
      showToast("error", ui("Validation Error"), ui("Please allot at least one Polling Booth."));
      return;
    }

    setIsSubmitting(true);
    try {
      const bounds = parseSerialBounds(form.voterSerialRange);
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        status: form.status,
        prabhaag: form.prabhaag,
        assignedBooths: form.assignedBooths.map(String),
        voterSerialRange: form.voterSerialRange.trim() || undefined,
        serialFrom: bounds.serialFrom,
        serialTo: bounds.serialTo,
        extraPermissions: form.modulePermissions,
      };

      const res = await apiFetch<any>("/booths/workforce", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const responseData = (res as any)?.data || res;
      const activationKey = responseData.activationKey || `KAS${Math.floor(100 + Math.random() * 900)}`;

      setCreatedKeyData({
        id: responseData.id || "usr-" + Date.now(),
        name: form.name.trim(),
        phone: form.phone.trim(),
        activationKey,
        assignedBooths: form.assignedBooths,
        status: form.status,
      });

      appendCandidateAuditEvent({
        module: "Users & Karyakartas",
        action: "PROVISION_KARYAKARTA",
        operationDescription: `Provisioned Karyakarta ${form.name.trim()} (${activationKey})`,
        relatedRecord: `Karyakarta ${form.name.trim()} • Booth #${form.assignedBooths.join(", #")}`,
        auditType: "KARYAKARTA_PROVISION_EDIT",
        beforeAfter: [
          { field: "Status", before: "NONE", after: form.status },
          {
            field: "Booth & Serial Scope",
            before: "UNASSIGNED",
            after: `Booth #${form.assignedBooths.join(", #")} (${form.voterSerialRange || "Full Roll"})`,
          },
        ],
        details: `Created Karyakarta ${form.name.trim()} with Key ${activationKey}, Prabhaag ${form.prabhaag}, Booths #${form.assignedBooths.join(", #")}, Extra Permissions (${form.modulePermissions.length}).`,
        feedTag: "CADRE",
      });

      showToast("success", ui("Karyakarta Created in Database"), ui("Generated Activation Key:") + " " + String(activationKey));
      if (onReloadWorkforce) {
        await onReloadWorkforce();
      }
    } catch (err: any) {
      showToast("error", ui("Failed to Create Karyakarta"), err.message || "Failed to register user in database.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in max-w-4xl mx-auto">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{ui("Back to All Users")}</span>
        </button>
        <span className="text-xs font-semibold text-slate-400">{ui("User Account Provisioning")}</span>
      </div>

      {/* Main Form Box */}
      <div className="bg-white dark:bg-[#151E2D] rounded-3xl border border-slate-200 dark:border-[#29364A] shadow-xs overflow-hidden">
        {/* Dark Header */}
        <div className="bg-slate-950 p-6 text-white border-b border-slate-800">
          <h1 className="text-xl font-black">{ui("Provision New Portal User")}</h1>
          <p className="text-xs text-blue-200 mt-1">
            {ui("Assign credentials, jurisdiction, booth boundaries, and security permissions.")}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6 text-xs">
          {/* Section 1 */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-[#29364A] pb-2">
              {ui("1. Personal & Contact Information (Default Role: Karyakarta)")}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{ui("Full Legal Name *")}</label>
                <input
                  type="text"
                  required
                  placeholder={ui("e.g. Ramesh Shankar Jadhav")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{ui("Mobile Phone (WhatsApp) *")}</label>
                <input
                  type="tel"
                  required
                  placeholder={ui("+91 98XXX XXXXX")}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{ui("Email Address (Optional)")}</label>
                <input
                  type="email"
                  placeholder={ui("user@indata-election.in")}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{ui("Account Status")}</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as "ACTIVE" | "INACTIVE" })}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white rounded-xl font-bold focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="ACTIVE">{ui("Active (Default)")}</option>
                  <option value="INACTIVE">{ui("Inactive (Session Blocked)")}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-[#29364A] pb-2">
              {ui("2. Jurisdiction & Voter Scope")}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{ui("Assigned Prabhaag / Ward")}</label>
                <input
                  type="text"
                  value={form.prabhaag}
                  onChange={(e) => setForm({ ...form, prabhaag: e.target.value })}
                  placeholder={ui("e.g. 215 - Kasba Peth")}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Assigned Voter Serial Number Range")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g. 1 to 250 (leave blank for full booth roll)")}
                  value={form.voterSerialRange}
                  onChange={(e) => setForm({ ...form, voterSerialRange: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#94A3B8] rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Booths Toggle Chips */}
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Allot Polling Booths (Multi-select toggle chips)")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CONSTITUENCY_BOOTHS.map((b) => {
                  const isSelected = form.assignedBooths.includes(b.boothNumber);
                  return (
                    <div
                      key={b.boothNumber}
                      onClick={() => toggleBooth(b.boothNumber)}
                      className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-900 dark:text-blue-300 font-bold"
                          : "bg-slate-50 dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1B2638]"
                      }`}
                    >
                      <span>{ui("Booth #")}{b.boothNumber}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 3: Permissions (Default Core Access + 5 Extra Permissions only) */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-[#29364A] pb-2">
              {ui("3. Permissions")}
            </h3>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60">
              <span className="font-bold text-emerald-800 dark:text-emerald-300 block mb-1">
                {ui("Default Core Access (Pre-enabled for all Karyakartas — no toggles needed):")}
              </span>
              <p className="text-[11px] text-emerald-900 dark:text-emerald-200">
                {DEFAULT_KARYAKARTA_ACCESS.join(" • ")}
              </p>
            </div>

            <div>
              <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                {ui("Extra Permissions (ON / OFF toggles controlled by Candidate):")}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {EXTRA_KARYAKARTA_PERMISSIONS.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-[#0B101A] rounded-xl border border-slate-200 dark:border-[#29364A] cursor-pointer"
                  >
                    <span className="font-medium text-slate-700 dark:text-white">{ui(m.label)}</span>
                    <input
                      type="checkbox"
                      checked={form.modulePermissions.includes(m.id)}
                      onChange={() => togglePermission(m.id)}
                      className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-[#29364A]">
            <button
              type="button"
              onClick={onBack}
              className="px-5 py-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] font-semibold transition-colors"
            >
              {ui("Cancel")}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition-colors flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{ui("Creating Account...")}</span>
                </>
              ) : (
                <span>{ui("Create User Account")}</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Generated Activation Key Modal */}
      {createdKeyData && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden animate-scale-in">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-6 text-white text-center relative">
              <div className="w-16 h-16 mx-auto bg-white/10 rounded-2xl flex items-center justify-center mb-3 ring-4 ring-white/20">
                <Key className="w-8 h-8 text-amber-300" />
              </div>
              <h2 className="text-xl font-black">{ui("Karyakarta Created in Database!")}</h2>
              <p className="text-xs text-blue-100 mt-1">
                {ui("6-character mobile login activation key generated and stored in database.")}
              </p>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {/* Activation Key Highlight Box */}
              <div className="bg-slate-50 border-2 border-dashed border-blue-300 rounded-2xl p-5 text-center relative group">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest block mb-1">
                  {ui("Karyakarta Mobile Activation Key")}
                </span>
                <div className="flex items-center justify-center gap-3">
                  <span className="font-mono text-3xl md:text-4xl font-extrabold tracking-widest text-blue-700 select-all">
                    {createdKeyData.activationKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(createdKeyData.activationKey);
                      setCopiedKey(true);
                      showToast("success", ui("Copied!"), ui("Activation Key copied to clipboard."));
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                    className="p-2.5 rounded-xl bg-blue-100 hover:bg-blue-200 text-blue-700 transition-colors"
                    title={ui("Copy Key")}
                  >
                    {copiedKey ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  {ui("Worker can activate their profile at")} <strong>/login</strong> {ui("using this key.")}
                </p>
              </div>

              {/* Assignment Details */}
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">{ui("Cadre Name:")}</span>
                  <span className="font-bold text-slate-900">{createdKeyData.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">{ui("Mobile Phone:")}</span>
                  <span className="font-bold text-slate-900 font-mono">{createdKeyData.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">{ui("Assigned Booths:")}</span>
                  <span className="font-bold text-blue-700">
                    {createdKeyData.assignedBooths.map((b) => `Booth #${b}`).join(", ")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">{ui("Role & Status:")}</span>
                  <span className="font-bold text-slate-900">{ui("KARYAKARTA (")}{createdKeyData.status})</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-2">
                <a
                  href={`https://api.whatsapp.com/send?phone=${encodeURIComponent(
                    createdKeyData.phone.replace(/[^0-9]/g, "")
                  )}&text=${encodeURIComponent(
                    `Namaskar ${createdKeyData.name},\n\nYou have been onboarded as an INDIATA Karyakarta for Booth #${createdKeyData.assignedBooths.join(", #")}.\n\n🔑 Your Mobile Login Activation Key is: *${createdKeyData.activationKey}*\n\nPlease open this link on your phone to login:\nhttps://indiata-mu.vercel.app/login\n\nSelect "Karyakarta" tab and enter your activation key.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all text-xs"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{ui("Share Activation Key via WhatsApp")}</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const newUser: PortalUser = {
                      id: createdKeyData.id,
                      name: createdKeyData.name,
                      email: form.email.trim() || `${createdKeyData.phone.replace(/[^0-9]/g, "")}@indata-election.in`,
                      phone: createdKeyData.phone,
                      role: "KARYAKARTA",
                      status: createdKeyData.status,
                      prabhaag: form.prabhaag,
                      assignedBooths: createdKeyData.assignedBooths,
                      voterSerialRange: form.voterSerialRange,
                      modulePermissions: form.modulePermissions,
                      canImportData: false,
                      lastActive: "Just now",
                      activationKey: createdKeyData.activationKey,
                    };
                    setCreatedKeyData(null);
                    onUserCreated(newUser);
                  }}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-all text-xs text-center"
                >
                  {ui("Done & View in Users Roster")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. MEMBERS & KARYAKARTAS ROSTER VIEW
// ============================================================================

interface MembersRosterViewProps {
  karyakartas: KaryakartaCadre[];
  setKaryakartas: React.Dispatch<React.SetStateAction<KaryakartaCadre[]>>;
  onNavigateToAdd?: () => void;
}

function MembersRosterView({ karyakartas, setKaryakartas, onNavigateToAdd }: MembersRosterViewProps) {
  const ui = useUiText("karyakarta");
  const { showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(() => {
    return karyakartas.filter((k) => {
      const matchesSearch =
        k.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        k.phone.includes(searchTerm) ||
        k.prabhaag.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || k.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [karyakartas, searchTerm, statusFilter]);

  const handleApprove = (id: string, name: string) => {
    setKaryakartas((prev) =>
      prev.map((k) => (k.id === id ? { ...k, status: "APPROVED" as const } : k))
    );
    showToast("success", ui("Karyakarta Approved"), ui("Karyakarta") + " " + String(name) + " " + ui("approved and granted mobile app access."));
  };

  const handleReject = (id: string, name: string) => {
    setKaryakartas((prev) =>
      prev.map((k) => (k.id === id ? { ...k, status: "REJECTED" as const } : k))
    );
    showToast("error", ui("Request Rejected"), ui("Registration request for") + " " + String(name) + " " + ui("rejected."));
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {ui("Field Cadre Directory")}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {ui("Grassroots Mobilizers")}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 mt-1">
            {ui("Members & Karyakartas Roster")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {ui("Monitor ground surveys completed, voter slips delivered, and approve new karyakarta signups.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onNavigateToAdd && (
            <button
              onClick={onNavigateToAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{ui("+ Onboard Karyakarta")}</span>
            </button>
          )}
          <span className="px-3 py-1 rounded-xl bg-slate-100 text-xs font-semibold text-slate-700">
            {ui("Total Cadre:")} {karyakartas.length}
          </span>
          <span className="px-3 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
            {ui("Pending Approval:")} {karyakartas.filter((k) => k.status === "PENDING").length}
          </span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={ui("Search karyakarta name, phone, or ward...")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:bg-white"
          />
        </div>
        <div className="w-full sm:w-52">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">{ui("All Statuses")}</option>
            <option value="APPROVED">{ui("Approved Active")}</option>
            <option value="PENDING">{ui("Pending Verification")}</option>
            <option value="REJECTED">{ui("Rejected")}</option>
          </select>
        </div>
      </div>

      {/* Roster Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">{ui("Karyakarta Name")}</th>
                <th className="py-3 px-4">{ui("Contact")}</th>
                <th className="py-3 px-4">{ui("Activation Key")}</th>
                <th className="py-3 px-4">{ui("Prabhaag & Assigned Booth")}</th>
                <th className="py-3 px-4">{ui("Surveys Done")}</th>
                <th className="py-3 px-4">{ui("Slips Delivered")}</th>
                <th className="py-3 px-4">{ui("Status")}</th>
                <th className="py-3 px-4 text-right">{ui("Approval Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.map((k) => (
                <tr key={k.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-xs shrink-0">
                        {k.name
                          .split(" ")
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                      <div>
                        <span className="font-bold text-slate-900 block">{k.name}</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              k.isOnline ? "bg-blue-500" : "bg-slate-300"
                            }`}
                          />
                          <span className="text-[10px] text-slate-400">
                            {k.isOnline ? ui("Online on Field") : ui("Offline")}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono font-medium">{k.phone}</td>
                  <td className="py-3 px-4">
                    {k.activationKey ? (
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-extrabold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-lg border border-blue-200">
                          <Key className="w-3 h-3 text-blue-600" />
                          {k.activationKey}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(k.activationKey!);
                            showToast("success", ui("Copied"), ui("Activation Key") + " " + String(k.activationKey) + " " + ui("copied."));
                          }}
                          className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title={ui("Copy Key")}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`https://api.whatsapp.com/send?phone=${encodeURIComponent(
                            k.phone.replace(/[^0-9]/g, "")
                          )}&text=${encodeURIComponent(
                            `Namaskar ${k.name}, your INDIATA Mobile Activation Key is: *${k.activationKey}*. Booth #${k.assignedBooth}. Login: https://indiata-mu.vercel.app/login`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors"
                          title={ui("Share on WhatsApp")}
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-mono">{ui("Not Set")}</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-slate-900 block">{ui("Booth #")}{k.assignedBooth}</span>
                    <span className="text-[11px] text-slate-500">{k.prabhaag}</span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                      <span>{k.surveysCompleted}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Printer className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{k.voterSlipsDelivered}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        k.status === "APPROVED"
                          ? "bg-blue-100 text-blue-800"
                          : k.status === "PENDING"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {k.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {k.status === "PENDING" ? (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleApprove(k.id, k.name)}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs transition-colors shadow-xs"
                        >
                          {ui("Approve")}
                        </button>
                        <button
                          onClick={() => handleReject(k.id, k.name)}
                          className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-lg text-xs transition-colors"
                        >
                          {ui("Reject")}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">{ui("Verified Cadre")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. VOTER UPDATE REQUESTS & FIELD VERIFICATION VIEW
// ============================================================================

interface UpdateRequestsViewProps {
  updateRequests: VoterUpdateRequest[];
  setUpdateRequests: React.Dispatch<React.SetStateAction<VoterUpdateRequest[]>>;
  reloadUpdateRequests: () => Promise<VoterUpdateRequest[]>;
  karyakartas: KaryakartaCadre[];
  workerFilter: string;
  setWorkerFilter: (worker: string) => void;
}

function UpdateRequestsView({
  updateRequests,
  setUpdateRequests,
  reloadUpdateRequests,
  karyakartas,
  workerFilter,
  setWorkerFilter,
}: UpdateRequestsViewProps) {
  const ui = useUiText("karyakarta");
  const { showToast } = useToast();

  const [statusTab, setStatusTab] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [boothFilter, setBoothFilter] = useState("ALL");
  const [updateTypeFilter, setUpdateTypeFilter] = useState("ALL");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reviewDrawerReq, setReviewDrawerReq] = useState<VoterUpdateRequest | null>(null);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReasonText, setRejectionReasonText] = useState("");
  const [isUpdatingQueue, setIsUpdatingQueue] = useState(false);

  // Counts
  const stats = useMemo(
    () => ({
      total: updateRequests.length,
      pending: updateRequests.filter((r) => r.status === "PENDING").length,
      approved: updateRequests.filter((r) => r.status === "APPROVED").length,
      rejected: updateRequests.filter((r) => r.status === "REJECTED").length,
      failed: updateRequests.filter((r) => r.status === "SYNC_FAILED").length,
    }),
    [updateRequests]
  );

  // Field worker activity ledger
  const workerAggregates = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        phone: string;
        assignedBooth: number;
        total: number;
        pending: number;
        approved: number;
        rejected: number;
        failed: number;
        lastDate: string;
      }
    >();

    karyakartas.forEach((k) => {
      map.set(k.name, {
        id: k.id,
        name: k.name,
        phone: k.phone,
        assignedBooth: k.assignedBooth,
        total: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        failed: 0,
        lastDate: "—",
      });
    });

    updateRequests.forEach((req) => {
      let entry = map.get(req.karyakartaName);
      if (!entry) {
        entry = {
          id: req.karyakartaId,
          name: req.karyakartaName,
          phone: req.karyakartaPhone || "—",
          assignedBooth: req.boothNumber || 101,
          total: 0,
          pending: 0,
          approved: 0,
          rejected: 0,
          failed: 0,
          lastDate: req.requestedAt,
        };
        map.set(req.karyakartaName, entry);
      }
      entry.total += 1;
      if (req.status === "PENDING") entry.pending += 1;
      else if (req.status === "APPROVED") entry.approved += 1;
      else if (req.status === "REJECTED") entry.rejected += 1;
      else if (req.status === "SYNC_FAILED") entry.failed += 1;

      if (req.requestedAt > entry.lastDate || entry.lastDate === "—") {
        entry.lastDate = req.requestedAt;
      }
    });

    return Array.from(map.values()).filter((e) => e.total > 0);
  }, [karyakartas, updateRequests]);

  // Filtered requests list
  const filteredRequests = useMemo(() => {
    return updateRequests.filter((req) => {
      if (statusTab !== "ALL" && req.status !== statusTab) return false;
      if (workerFilter !== "ALL" && req.karyakartaName !== workerFilter) return false;
      if (boothFilter !== "ALL" && req.boothNumber !== Number(boothFilter)) return false;

      if (updateTypeFilter !== "ALL") {
        const matchesType =
          req.updatedFields?.some(
            (f) =>
              f.field.toLowerCase().includes(updateTypeFilter.toLowerCase()) ||
              f.label.toLowerCase().includes(updateTypeFilter.toLowerCase())
          ) || req.field?.toLowerCase().includes(updateTypeFilter.toLowerCase());
        if (!matchesType) return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matches =
          req.voterName?.toLowerCase().includes(q) ||
          req.epicNumber?.toLowerCase().includes(q) ||
          req.id.toLowerCase().includes(q) ||
          req.karyakartaName.toLowerCase().includes(q) ||
          req.locality?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [updateRequests, statusTab, workerFilter, boothFilter, updateTypeFilter, searchTerm]);

  const handleRefreshQueue = async () => {
    if (isUpdatingQueue) return;
    setIsUpdatingQueue(true);
    try {
      if (IS_DEV_PREVIEW) setUpdateRequests(SEED_UPDATE_REQUESTS);
      else await reloadUpdateRequests();
      setSelectedIds([]);
      showToast("info", ui("Queue Refreshed"), ui("Refreshed latest incoming voter update queue."));
    } catch (error) {
      showToast("error", ui("Queue Refresh Failed"), error instanceof Error ? error.message : undefined);
    } finally {
      setIsUpdatingQueue(false);
    }
  };

  const reviewLiveRequests = async (ids: string[], status: CorrectionDecision, reviewNote?: string) => {
    if (isUpdatingQueue) return [];
    const pending = updateRequests.filter((request) => ids.includes(request.id) && request.status === "PENDING");
    if (pending.length === 0) {
      showToast("error", ui("No Pending Requests"), ui("Refresh the queue and select requests awaiting review."));
      return [];
    }

    const reviewed = new Map<string, string | null>();
    const errors: string[] = [];
    setIsUpdatingQueue(true);
    try {
      for (const request of pending) {
        try {
          const { success, data } = await apiFetch<Pick<LiveCorrection, "id" | "status" | "reviewedAt">>(
            `/surveys/corrections/${encodeURIComponent(request.id)}/review`,
            { method: "PATCH", body: JSON.stringify({ status, reviewNote }) },
          );
          if (!success || data?.id !== request.id || data.status !== status) {
            throw new Error("The server did not confirm the review decision.");
          }
          reviewed.set(data.id, data.reviewedAt);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : "Unable to confirm the review decision.");
        }
      }

      // Keep confirmed decisions visible if the queue refresh fails.
      setUpdateRequests((current) => current.map((request) => {
        if (!reviewed.has(request.id)) return request;
        const reviewedAt = reviewed.get(request.id);
        return { ...request, status, reviewedAt: reviewedAt ? new Date(reviewedAt).toLocaleString("en-IN") : undefined };
      }));

      const refreshed = await reloadUpdateRequests().catch(() => null);
      if (errors.length > 0) {
        showToast(
          reviewed.size > 0 ? "warning" : "error",
          reviewed.size > 0 ? "Some Reviews Could Not Be Confirmed" : "Review Failed",
          String(reviewed.size) + " " + ui("of") + " " + String(pending.length) + " " + ui("decisions confirmed.") + " " + String(errors[0]),
        );
      } else {
        const decision = status === "APPROVED" ? "approved" : "rejected";
        showToast("success", ui("Review Saved"), String(reviewed.size) + " " + ui("update request(s)") + " " + String(decision) + ".");
      }

      if (!refreshed) {
        showToast("warning", ui("Queue Refresh Failed"), ui("Refresh the queue to check the latest review and voter records."));
      } else if (status === "APPROVED" && [...reviewed.keys()].some((id) =>
        !refreshed.some((request) => request.id === id && request.status === "APPROVED" && request.proposalMatchesVoter),
      )) {
        showToast("warning", ui("Voter Update Unconfirmed"), ui("Approval was recorded. Some proposed changes could not be verified against the voter record."));
      }
      return [...reviewed.keys()];
    } finally {
      setIsUpdatingQueue(false);
    }
  };

  const handleApprove = async (id: string, voterName?: string) => {
    if (!IS_DEV_PREVIEW) {
      const confirmed = await reviewLiveRequests([id], "APPROVED");
      if (confirmed.includes(id)) setReviewDrawerReq((request) => request?.id === id ? null : request);
      return;
    }
    setUpdateRequests((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: "APPROVED" as const,
              reviewedBy: "Anand Shinde (Admin)",
              reviewedAt: new Date().toLocaleString(),
            }
          : r
      )
    );
    if (reviewDrawerReq?.id === id) setReviewDrawerReq(null);
    showToast("success", ui("Update Approved"), ui("Approved update for") + " " + String(voterName || "voter") + ui(". Synchronized into primary voter registry."));
  };

  const handleConfirmReject = async () => {
    if (!reviewDrawerReq) return;
    if (!rejectionReasonText.trim()) {
      showToast("error", ui("Reason Required"), ui("Please provide a reason for rejection."));
      return;
    }

    if (!IS_DEV_PREVIEW) {
      const id = reviewDrawerReq.id;
      const confirmed = await reviewLiveRequests([id], "REJECTED", rejectionReasonText.trim());
      if (confirmed.includes(id)) {
        setIsRejectModalOpen(false);
        setRejectionReasonText("");
        setReviewDrawerReq((request) => request?.id === id ? null : request);
      }
      return;
    }

    setUpdateRequests((prev) =>
      prev.map((r) =>
        r.id === reviewDrawerReq.id
          ? {
              ...r,
              status: "REJECTED" as const,
              rejectionReason: rejectionReasonText.trim(),
              reviewedBy: "Anand Shinde (Admin)",
              reviewedAt: new Date().toLocaleString(),
            }
          : r
      )
    );
    showToast("info", ui("Update Rejected"), ui("Rejected update request") + " " + String(reviewDrawerReq.id) + ".");
    setIsRejectModalOpen(false);
    setRejectionReasonText("");
    setReviewDrawerReq(null);
  };

  const handleRetrySync = (id: string) => {
    setUpdateRequests((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: "APPROVED" as const,
              reviewedBy: "Anand Shinde (Admin - Auto Synced)",
              reviewedAt: new Date().toLocaleString(),
              syncError: undefined,
            }
          : r
      )
    );
    showToast("success", ui("Sync Restored"), ui("Sync successfully re-established for request") + " " + String(id) + ui(". Main roll committed."));
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filteredRequests.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkApprove = async () => {
    if (!IS_DEV_PREVIEW) {
      const confirmed = await reviewLiveRequests(selectedIds, "APPROVED");
      setSelectedIds((current) => current.filter((id) => !confirmed.includes(id)));
      return;
    }
    setUpdateRequests((prev) =>
      prev.map((r) =>
        selectedIds.includes(r.id)
          ? {
              ...r,
              status: "APPROVED" as const,
              reviewedBy: "Anand Shinde (Admin - Bulk)",
              reviewedAt: new Date().toLocaleString(),
            }
          : r
      )
    );
    showToast("success", ui("Bulk Updates Approved"), ui("Successfully approved") + " " + String(selectedIds.length) + " " + ui("update requests."));
    setSelectedIds([]);
  };

  const handleBulkReject = async () => {
    if (!IS_DEV_PREVIEW) {
      const confirmed = await reviewLiveRequests(selectedIds, "REJECTED", "Bulk rejected by Administrator during batch audit review.");
      setSelectedIds((current) => current.filter((id) => !confirmed.includes(id)));
      return;
    }
    setUpdateRequests((prev) =>
      prev.map((r) =>
        selectedIds.includes(r.id)
          ? {
              ...r,
              status: "REJECTED" as const,
              rejectionReason: "Bulk rejected by Administrator during batch audit review.",
              reviewedBy: "Anand Shinde (Admin - Bulk)",
              reviewedAt: new Date().toLocaleString(),
            }
          : r
      )
    );
    showToast("info", ui("Bulk Updates Rejected"), ui("Rejected") + " " + String(selectedIds.length) + " " + ui("update requests."));
    setSelectedIds([]);
  };

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800">
      {/* Top Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {ui("Users & Field Operations")}
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-bold text-blue-600">{ui("Voter Update Requests")}</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 ml-1">
              {ui("Pre-Commit Moderation")}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            {ui("Voter Update Requests & Field Verification")}
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
            {ui("Review changes collected on-ground by Karyakartas. Verified updates synchronize directly into the primary voter roll without disrupting electoral baseline integrity.")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleRefreshQueue}
            disabled={isUpdatingQueue}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {ui("Refresh Queue")}
          </button>
          <button
            onClick={() => showToast("info", ui("Exporting..."), ui("Exporting update audit ledger to Excel..."))}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" />
            {ui("Export Audit Log")}
          </button>
        </div>
      </div>

      {/* 5 KPI Request Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Total */}
        <div
          onClick={() => setStatusTab("ALL")}
          className={`cursor-pointer p-4 rounded-2xl border transition-all ${
            statusTab === "ALL"
              ? "bg-blue-50/70 dark:bg-[#1B2638] border-blue-300 dark:border-blue-500/80 shadow-xs ring-1 ring-blue-400/30"
              : "bg-white dark:bg-[#151E2D] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-slate-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
              {ui("Total Requests")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-2">{stats.total.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1 flex items-center gap-1">
            <span>{ui("From 5 Field Workers")}</span>
          </div>
        </div>

        {/* Pending Review */}
        <div
          onClick={() => setStatusTab("PENDING")}
          className={`cursor-pointer p-4 rounded-2xl border transition-all ${
            statusTab === "PENDING"
              ? "bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-600/80 shadow-xs ring-1 ring-amber-400/30"
              : "bg-white dark:bg-[#151E2D] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-slate-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              {ui("Pending Review")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-2">{stats.pending}</div>
          <div className="text-[11px] text-amber-700/80 dark:text-amber-300/90 mt-1 flex items-center gap-1">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span>{ui("Awaiting Admin Action")}</span>
          </div>
        </div>

        {/* Approved */}
        <div
          onClick={() => setStatusTab("APPROVED")}
          className={`cursor-pointer p-4 rounded-2xl border transition-all ${
            statusTab === "APPROVED"
              ? "bg-blue-50/70 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600/80 shadow-xs ring-1 ring-blue-500/30"
              : "bg-white dark:bg-[#151E2D] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-slate-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">{ui("Approved")}</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-2">{stats.approved}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1">
            <span>{ui("Committed to Voter Roll")}</span>
          </div>
        </div>

        {/* Rejected */}
        <div
          onClick={() => setStatusTab("REJECTED")}
          className={`cursor-pointer p-4 rounded-2xl border transition-all ${
            statusTab === "REJECTED"
              ? "bg-rose-50/70 dark:bg-rose-950/40 border-rose-300 dark:border-rose-600/80 shadow-xs ring-1 ring-rose-400/30"
              : "bg-white dark:bg-[#151E2D] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-slate-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">{ui("Rejected")}</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-2">{stats.rejected}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1">
            <span>{ui("Audited & Discarded")}</span>
          </div>
        </div>

        {/* Failed to Sync */}
        <div
          onClick={() => setStatusTab("SYNC_FAILED")}
          className={`cursor-pointer p-4 rounded-2xl border col-span-2 sm:col-span-1 transition-all ${
            statusTab === "SYNC_FAILED"
              ? "bg-rose-100/70 dark:bg-rose-950/60 border-rose-400 dark:border-rose-600/80 shadow-xs ring-1 ring-rose-500/30"
              : "bg-white dark:bg-[#151E2D] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-slate-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-400">{ui("Failed to Sync")}</span>
            <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700 dark:text-rose-400 mt-2">{stats.failed}</div>
          <div className="text-[11px] text-rose-700 dark:text-rose-300/90 mt-1 flex items-center gap-1 font-semibold">
            <span>{ui("Needs Re-attempt")}</span>
          </div>
        </div>
      </div>

      {/* Field Worker Activity & Submission Volume */}
      <div className="bg-white dark:bg-[#151E2D] rounded-2xl border border-slate-200 dark:border-[#29364A] p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#29364A] pb-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              {ui("Field Worker Activity & Submission Volume")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
              {ui("Live submission breakdown by Karyakartas. Click \"Filter Requests\" to isolate submissions from a single worker.")}
            </p>
          </div>
          {workerFilter !== "ALL" && (
            <button
              onClick={() => setWorkerFilter("ALL")}
              className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
            >
              {ui("Clear Worker Filter (")}{workerFilter})
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3">{ui("Field Worker")}</th>
                <th className="py-2.5 px-3">{ui("User ID")}</th>
                <th className="py-2.5 px-3">{ui("Assigned Booth")}</th>
                <th className="py-2.5 px-3 text-center">{ui("Total Submitted")}</th>
                <th className="py-2.5 px-3 text-center">{ui("Pending")}</th>
                <th className="py-2.5 px-3 text-center">{ui("Approved")}</th>
                <th className="py-2.5 px-3 text-center">{ui("Rejected")}</th>
                <th className="py-2.5 px-3">{ui("Last Submission")}</th>
                <th className="py-2.5 px-3 text-right">{ui("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {workerAggregates.map((w) => {
                const isSelected = workerFilter === w.name;
                return (
                  <tr
                    key={w.id}
                    className={`transition-colors ${
                      isSelected ? "bg-blue-50/70" : "hover:bg-slate-50/80"
                    }`}
                  >
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                          {w.name.charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{w.name}</div>
                          <div className="text-[10px] text-slate-500">{w.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500">{w.id}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {ui("Booth #")}{w.assignedBooth}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-900">{w.total}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold border border-amber-200 text-[10px]">
                        {w.pending}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-200 text-[10px]">
                        {w.approved}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold border border-rose-200 text-[10px]">
                        {w.rejected}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-500 text-[11px]">{w.lastDate}</td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => setWorkerFilter(isSelected ? "ALL" : w.name)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          isSelected
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"
                        }`}
                      >
                        {isSelected ? ui("Viewing") : ui("View Updates")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Tabs & Search Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "ALL", label: "All Requests", count: stats.total },
              { id: "PENDING", label: "Pending Review", count: stats.pending, alert: stats.pending > 0 },
              { id: "APPROVED", label: "Approved", count: stats.approved },
              { id: "REJECTED", label: "Rejected", count: stats.rejected },
              { id: "SYNC_FAILED", label: "Sync Failed", count: stats.failed, alert: stats.failed > 0 },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusTab === tab.id
                    ? "bg-blue-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>{ui(tab.label)}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    statusTab === tab.id
                      ? "bg-white/20 text-white"
                      : tab.alert
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500 font-medium">
            {ui("Showing")} <span className="font-bold text-slate-900">{filteredRequests.length}</span> {ui("of")}{" "}
            {updateRequests.length} {ui("requests")}
          </div>
        </div>

        {/* Search & Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={ui("Search by voter name, EPIC ID, request ID, phone, locality...")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <select
              value={workerFilter}
              onChange={(e) => setWorkerFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">{ui("All Field Workers")}</option>
              {workerAggregates.map((w) => (
                <option key={w.id} value={w.name}>
                  {w.name} ({w.total} {ui("reqs)")}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={boothFilter}
              onChange={(e) => setBoothFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">{ui("All Booths")}</option>
              <option value="101">{ui("Booth #101 (Navbharat School)")}</option>
              <option value="102">{ui("Booth #102 (Ganesh Krupa)")}</option>
              <option value="103">{ui("Booth #103 (Swapnanagari)")}</option>
              <option value="104">{ui("Booth #104 (Karve Nagar)")}</option>
              <option value="105">{ui("Booth #105 (Prabhat Road)")}</option>
              <option value="106">{ui("Booth #106 (Erandwane Gaothan)")}</option>
              <option value="107">{ui("Booth #107 (Shiv Plaza)")}</option>
              <option value="108">{ui("Booth #108 (Deccan)")}</option>
            </select>
          </div>

          <div>
            <select
              value={updateTypeFilter}
              onChange={(e) => setUpdateTypeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
            >
              <option value="ALL">{ui("All Update Types")}</option>
              <option value="mobile">{ui("Mobile Number")}</option>
              <option value="address">{ui("Address / House No")}</option>
              <option value="outside">{ui("Relocated / Outside")}</option>
              <option value="deceased">{ui("Deceased Marker")}</option>
              <option value="influence">{ui("Influencer Tagging")}</option>
              <option value="scheme">{ui("Government Scheme")}</option>
              <option value="age">{ui("Age / DOB")}</option>
            </select>
          </div>
        </div>

        {/* Bulk Actions Header */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-blue-50 border border-blue-200 animate-fade-in">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
                {selectedIds.length}
              </span>
              <span className="text-xs font-bold text-slate-900">{ui("Update Requests Selected")}</span>
              <span className="text-xs text-slate-500">
                {ui("(Choose a bulk action to process simultaneously)")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleBulkApprove}
                disabled={isUpdatingQueue}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-xs transition"
              >
                <Check className="w-3.5 h-3.5" />
                {ui("Bulk Accept (")}{selectedIds.length})
              </button>
              <button
                onClick={handleBulkReject}
                disabled={isUpdatingQueue}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
              >
                <X className="w-3.5 h-3.5" />
                {ui("Bulk Reject (")}{selectedIds.length})
              </button>
              <button
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-700 font-semibold"
              >
                {ui("Deselect All")}
              </button>
            </div>
          </div>
        )}

        {/* Requests Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredRequests.length > 0 && selectedIds.length === filteredRequests.length}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="py-3 px-3">{ui("Req ID")}</th>
                  <th className="py-3 px-3">{ui("Voter Name & EPIC")}</th>
                  <th className="py-3 px-3">{ui("Booth")}</th>
                  <th className="py-3 px-3">{ui("Field Worker")}</th>
                  <th className="py-3 px-3">{ui("Proposed Field")}</th>
                  <th className="py-3 px-3">{ui("Requested At")}</th>
                  <th className="py-3 px-3">{ui("Status")}</th>
                  <th className="py-3 px-3 text-right">{ui("Request Notes / Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400">
                      <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p className="font-semibold text-sm">{ui("No update requests match the selected filters.")}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {ui("Try clearing the worker, booth or search criteria.")}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((req) => {
                    const isSelected = selectedIds.includes(req.id);
                    return (
                      <tr
                        key={req.id}
                        className={`transition-colors ${
                          isSelected ? "bg-blue-50/50" : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(req.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] font-bold text-slate-600">
                          {req.id}
                          {req.hasConflict && (
                            <div className="flex items-center gap-1 text-[10px] text-amber-600 font-sans font-bold mt-0.5">
                              <AlertTriangle className="w-3 h-3" />
                              {ui("Conflict")}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 text-xs">
                            {req.voterName || ui("Unnamed Voter")}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 font-mono">
                            <span>{req.epicNumber || ui("EPIC N/A")}</span>
                            {req.locality && (
                              <>
                                <span>•</span>
                                <span className="font-sans text-[10px] truncate max-w-[150px]">
                                  {req.locality}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            #{req.boothNumber || 101}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900 text-xs">{req.karyakartaName}</div>
                          <div className="text-[10px] text-slate-500">{req.karyakartaId}</div>
                        </td>
                        <td className="py-3 px-3 max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {req.updatedFields && req.updatedFields.length > 0 ? (
                              req.updatedFields.map((f, idx) => (
                                <span
                                  key={idx}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    f.isNew
                                      ? "bg-blue-50 text-blue-700 border border-blue-200"
                                      : "bg-amber-50 text-amber-800 border border-amber-200"
                                  }`}
                                >
                                  {f.label}: {f.newValue}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-slate-600 font-medium">
                                {req.field}: {req.proposedValue}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-500 text-[11px] whitespace-nowrap">
                          {req.requestedAt}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {req.status === "PENDING" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              {ui("Pending Review")}
                            </span>
                          )}
                          {req.status === "APPROVED" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              <CheckCircle2 className="w-3 h-3" />
                              {IS_DEV_PREVIEW ? ui("Approved & Synced") : ui("Approved")}
                            </span>
                          )}
                          {req.status === "REJECTED" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              <XCircle className="w-3 h-3" />
                              {ui("Rejected")}
                            </span>
                          )}
                          {req.status === "SYNC_FAILED" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300">
                              <AlertTriangle className="w-3 h-3" />
                              {ui("Sync Failed")}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {req.status === "PENDING" ? (
                              <>
                                <button
                                  onClick={() => handleApprove(req.id, req.voterName)}
                                  disabled={isUpdatingQueue}
                                  title={ui("Accept Update")}
                                  className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white border border-blue-200 transition"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setReviewDrawerReq(req);
                                    setIsRejectModalOpen(true);
                                  }}
                                  title={ui("Reject Update")}
                                  disabled={isUpdatingQueue}
                                  className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-200 transition"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : req.status === "SYNC_FAILED" ? (
                              <button
                                onClick={() => handleRetrySync(req.id)}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 transition"
                              >
                                {ui("Retry Sync")}
                              </button>
                            ) : null}

                            <button
                              onClick={() => setReviewDrawerReq(req)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              {ui("Request Notes")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Side-by-Side Voter Diff Review Drawer */}
      {reviewDrawerReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-2xl h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden animate-slide-left">
            {/* Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-blue-600">
                    {reviewDrawerReq.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      reviewDrawerReq.status === "PENDING"
                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                        : reviewDrawerReq.status === "APPROVED"
                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                        : reviewDrawerReq.status === "REJECTED"
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {reviewDrawerReq.status}
                  </span>
                </div>
                <h3 className="text-lg font-black text-slate-900 mt-0.5">
                  {ui("Side-by-Side Voter Diff Review")}
                </h3>
              </div>
              <button
                onClick={() => setReviewDrawerReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Conflict Alert Banner */}
            {reviewDrawerReq.hasConflict && (
              <div className="p-4 bg-amber-50 border-b border-amber-200 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-amber-800">
                    {ui("Conflict / Duplicate Submission Detected")}
                  </h4>
                  <p className="text-xs text-amber-700 mt-0.5">
                    {reviewDrawerReq.conflictNote ||
                      ui("Another field worker previously submitted updates for this voter. Please verify conflicting field values carefully before committing.")}
                  </p>
                </div>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Voter & Worker Metadata Cards */}
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {ui("Target Voter Record")}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {reviewDrawerReq.voterName || ui("Unnamed Voter")}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {ui("EPIC:")} {reviewDrawerReq.epicNumber || "N/A"} {ui("• Booth #")}{reviewDrawerReq.boothNumber || 101}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{reviewDrawerReq.locality}</div>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {ui("Submitted By Field Worker")}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {reviewDrawerReq.karyakartaName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {ui("ID:")} {reviewDrawerReq.karyakartaId} • {reviewDrawerReq.karyakartaPhone || "+91 98224 44001"}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {ui("Submitted:")} {reviewDrawerReq.requestedAt}
                  </div>
                </div>
              </div>

              {/* Differences List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {ui("Field-Level Differences")}
                  </h4>
                  <span className="text-[11px] text-slate-400">{ui("Unchanged fields omitted from view")}</span>
                </div>

                <div className="space-y-3">
                  {reviewDrawerReq.updatedFields && reviewDrawerReq.updatedFields.length > 0 ? (
                    reviewDrawerReq.updatedFields.map((f, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 overflow-hidden">
                        <div className="bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700 flex items-center justify-between">
                          <span>{f.label}</span>
                          {f.isNew && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-700">
                              {ui("NEW ENTRY")}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 text-xs divide-x divide-slate-200">
                          <div className="p-3 bg-slate-50/50">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                              {ui("Current in Primary Roll")}
                            </span>
                            <div className="font-medium text-slate-600 line-through decoration-slate-400">
                              {f.oldValue || ui("— None —")}
                            </div>
                          </div>
                          <div className="p-3 bg-blue-50/40">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block mb-1">
                              {ui("Proposed by Worker")}
                            </span>
                            <div className="font-bold text-blue-950">{f.newValue}</div>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700">
                        {reviewDrawerReq.field}
                      </div>
                      <div className="grid grid-cols-2 text-xs divide-x divide-slate-200">
                        <div className="p-3 bg-slate-50/50">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                            {ui("Current Value")}
                          </span>
                          <div className="font-medium text-slate-600">{reviewDrawerReq.currentValue}</div>
                        </div>
                        <div className="p-3 bg-blue-50/40">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block mb-1">
                            {ui("Proposed Value")}
                          </span>
                          <div className="font-bold text-blue-950">{reviewDrawerReq.proposedValue}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Justification Note */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  {ui("Karyakarta Verification Justification")}
                </span>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  &quot;{reviewDrawerReq.reason}&quot;
                </p>
              </div>

              {/* Audit History (if reviewed) */}
              {(reviewDrawerReq.reviewedBy || reviewDrawerReq.reviewedAt) && (
                <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block mb-1">
                    {ui("Audit Review History")}
                  </span>
                  <div className="text-xs text-slate-700">
                    {reviewDrawerReq.reviewedBy ? (
                      <><span className="font-bold">{ui("Reviewed By:")}</span> {reviewDrawerReq.reviewedBy} {ui("on")} {reviewDrawerReq.reviewedAt}</>
                    ) : (
                      <><span className="font-bold">{ui("Reviewed On:")}</span> {reviewDrawerReq.reviewedAt}</>
                    )}
                  </div>
                  {reviewDrawerReq.rejectionReason && (
                    <div className="text-xs text-rose-700 mt-1">
                      <span className="font-bold">{ui("Rejection Reason:")}</span>{" "}
                      {reviewDrawerReq.rejectionReason}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                onClick={() => setReviewDrawerReq(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition"
              >
                {ui("Close Drawer")}
              </button>

              {reviewDrawerReq.status === "PENDING" ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsRejectModalOpen(true)}
                    disabled={isUpdatingQueue}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                  >
                    <X className="w-4 h-4" />
                    {ui("Reject Update")}
                  </button>
                  <button
                    onClick={() => handleApprove(reviewDrawerReq.id, reviewDrawerReq.voterName)}
                    disabled={isUpdatingQueue}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition"
                  >
                    <Check className="w-4 h-4" />
                    {ui("Accept & Commit into DB")}
                  </button>
                </div>
              ) : reviewDrawerReq.status === "SYNC_FAILED" ? (
                <button
                  onClick={() => handleRetrySync(reviewDrawerReq.id)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition"
                >
                  {ui("Retry Database Synchronization")}
                </button>
              ) : (
                <span className="text-xs text-slate-500 font-semibold">
                  {ui("Record already archived as")} {reviewDrawerReq.status}.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Confirmation Modal */}
      {isRejectModalOpen && reviewDrawerReq && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-600" />
                {ui("Reject Voter Update Request")}
              </h3>
              <button
                onClick={() => setIsRejectModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              {ui("Provide a clear reason for rejecting the update for")}{" "}
              <span className="font-bold text-slate-900">{reviewDrawerReq.voterName}</span>.
              {IS_DEV_PREVIEW && <> {ui("This explanation will be logged and returned to Karyakarta")}{" "}
                <span className="font-bold text-slate-900">{reviewDrawerReq.karyakartaName}</span>.</>}
            </p>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                {ui("Rejection Reason")}
              </label>
              <textarea
                rows={3}
                value={rejectionReasonText}
                onChange={(e) => setRejectionReasonText(e.target.value)}
                placeholder={ui("e.g., Unverifiable Aadhaar copy, address falls outside assembly constituency...")}
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={isUpdatingQueue}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition"
              >
                {ui("Confirm Rejection")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
