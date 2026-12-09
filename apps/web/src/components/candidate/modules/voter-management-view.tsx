"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Search,
  User,
  Users,
  Building2,
  Calendar,
  Phone,
  Hash,
  Printer,
  MapPin,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Filter,
  X,
  Check,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  Send,
  RefreshCw,
  Download,
  Copy,
  Eye,
  UserCheck,
  Heart,
  Home,
  Gift,
  AlertCircle,
  ArrowRight,
  Tag,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { useMasterFilterOptions } from "@/lib/master-options";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { VoterProfileDetailView as ContinuousVoterProfileView } from "./voter-profile-detail-view";

// ============================================================================
// DATA MODELS & TAXONOMY
// ============================================================================

export interface CommunityAllocation {
  id: string;
  electorId: string;
  category: string;
  groupName: string;
  villageOrLocality: string;
  designation: string;
  allocationDate: string;
  verificationStatus: "VERIFIED" | "UNVERIFIED";
  notes?: string;
  allocatedBy?: string;
}

export interface ElectorRecord {
  id: string;
  voterCode: string;
  epicNumber: string;
  partNo: number;
  serialNo: number;
  fullName: string;
  hindiName?: string;
  relativeName: string;
  relativeHindiName?: string;
  relationType: "Father" | "Husband" | "Mother" | "Other";
  gender: "MALE" | "FEMALE" | "OTHER";
  age: number;
  dob: string;
  mobile?: string;
  email?: string;
  address: string;
  newAddress?: string;
  houseNo: string;
  constituency: string;
  constituencyNo: string;
  assemblySegment?: string;
  prabhaag: string;
  ward: string;
  gan: string;
  boothNumber: number;
  pollingStation: string;
  caste?: string;
  occupation?: string;
  qualification?: string;
  bloodGroup?: string;
  photoUrl?: string;
  coverImage?: string;
  alternatePhone?: string;
  employmentStatus?: string;
  incomeTier?: string;
  schemeBeneficiary?: string[];
  politicalLeaning: "STRONG_SUPPORTER" | "LEANING_SUPPORTER" | "NEUTRAL" | "LEANING_OPPOSITION" | "STRONG_OPPOSITION";
  isInfluencer?: boolean;
  influencerScope?: string;
  voterSlipStatus: "DELIVERED" | "PRINTED" | "GENERATED" | "NOT_GENERATED";
  verified: boolean;
  hasVoted: boolean;
  votedAt?: string;
  votedByUserId?: string;
  votedByUserName?: string;
  votingAuditTrail?: {
    id: string;
    previousStatus: "NOT_VOTED" | "VOTED";
    newStatus: "NOT_VOTED" | "VOTED";
    updatedBy: string;
    userId: string;
    timestamp: string;
    reason?: string;
  }[];
  isVisited: boolean;
  isFavorite: boolean;
  isHelped: boolean;
  isDeceased: boolean;
  isOutside: boolean;
  karyakartaName?: string;
  colorCode?: string;
}

export interface CommunityGroupItem {
  id: string;
  label: string;
  shortLabel: string;
}

const COMMUNITY_GROUPS: CommunityGroupItem[] = [
  { id: "Agriculture", label: "Farmers / Farmers' Associations", shortLabel: "Farmers" },
  { id: "Sugar Industry", label: "Sugar Factory Workers / Sugar Cooperative Members", shortLabel: "Sugar Workers" },
  { id: "Childcare & Community Services", label: "Anganwadi / Balwadi Workers", shortLabel: "Anganwadi" },
  { id: "Village Community", label: "Village Community Members", shortLabel: "Village Community" },
  { id: "Local Organisations", label: "Local Stakeholders / Association Members", shortLabel: "Local Stakeholders" },
  { id: "Cooperatives", label: "Cooperative Society Members", shortLabel: "Cooperatives" },
  { id: "Self-Help Groups", label: "Self-Help Group Members", shortLabel: "SHG Members" },
  { id: "Other", label: "Other Community Groups", shortLabel: "Other Groups" },
  { id: "NOT_ASSOCIATED", label: "Not Associated", shortLabel: "Not Associated" },
  { id: "NOT_DISCLOSED", label: "Not Disclosed", shortLabel: "Not Disclosed" },
];

const COMMUNITY_META: Record<string, { dot: string; subtitle: string }> = {
  Agriculture: { dot: "bg-emerald-500", subtitle: "Farmers, Krishi Vikas Sangh, irrigation & farm worker associations" },
  "Sugar Industry": { dot: "bg-amber-500", subtitle: "Sugar mill staff, cane grower societies & seasonal factory personnel" },
  "Childcare & Community Services": { dot: "bg-pink-500", subtitle: "Anganwadi sevikas, helpers, Balwadi teachers & community health volunteers" },
  "Village Community": { dot: "bg-blue-500", subtitle: "Gram Sabha active community elders, youth mandals & village forums" },
  "Local Organisations": { dot: "bg-purple-500", subtitle: "Vyapar mandals, trader guilds, market associations & RWA committees" },
  Cooperatives: { dot: "bg-indigo-500", subtitle: "Patsanstha credit societies, milk dairies & housing cooperative members" },
  "Self-Help Groups": { dot: "bg-teal-500", subtitle: "Mahila Bachat Gat members, women micro-enterprise & cluster networks" },
  Other: { dot: "bg-slate-500", subtitle: "Special interest civic forums, transport unions & voluntary collectives" },
  NOT_ASSOCIATED: { dot: "bg-slate-400", subtitle: "Explicitly audited and confirmed not associated with any group" },
  NOT_DISCLOSED: { dot: "bg-slate-400", subtitle: "Information pending collection or voluntarily withheld" },
};

const SEED_COMMUNITY_ALLOCATIONS: CommunityAllocation[] = [
  {
    id: "cga-001",
    electorId: "46250582",
    category: "Local Organisations",
    groupName: "Local Stakeholders / Association Members",
    villageOrLocality: "Kasba Peth, Pune",
    designation: "Executive Committee Member, Vyapar Mandal",
    allocationDate: "2024-01-15",
    verificationStatus: "VERIFIED",
    notes: "Voluntarily declared during trader forum registration. Holds voting rights in city market guild.",
    allocatedBy: "Vikas M. Patil (Booth Incharge)",
  },
  {
    id: "cga-002",
    electorId: "46250582",
    category: "Cooperatives",
    groupName: "Cooperative Society Members",
    villageOrLocality: "Kasba Peth",
    designation: "Shareholder Member",
    allocationDate: "2024-02-10",
    verificationStatus: "VERIFIED",
    notes: "Member of Kasba Sahakari Patsanstha since 2012.",
    allocatedBy: "Vikas M. Patil",
  },
  {
    id: "cga-003",
    electorId: "46251581",
    category: "Self-Help Groups",
    groupName: "SHG Members",
    villageOrLocality: "Kasba Peth, Ward 12",
    designation: "Treasurer, Janaki Mahila Bachat Gat",
    allocationDate: "2024-02-05",
    verificationStatus: "VERIFIED",
    notes: "Active in monthly micro-savings and government scheme guidance.",
    allocatedBy: "Pooja S. Jadhav (Karyakarta)",
  },
  {
    id: "cga-004",
    electorId: "46251583",
    category: "Sugar Industry",
    groupName: "Sugar Factory Workers / Sugar Cooperative Members",
    villageOrLocality: "Gaothan, Kasba Peth",
    designation: "Maintenance Technician, Cooperative Sugar Mill",
    allocationDate: "2024-03-12",
    verificationStatus: "UNVERIFIED",
    notes: "Self-declared union membership awaiting verification from mill worker registry.",
    allocatedBy: "Self-Declared Field Survey",
  },
  {
    id: "cga-005",
    electorId: "46251584",
    category: "Childcare & Community Services",
    groupName: "Anganwadi Workers / Balwadi Staff",
    villageOrLocality: "Erandwane, Ward 14",
    designation: "Anganwadi Supervisor (ICDS Cluster 4)",
    allocationDate: "2023-11-20",
    verificationStatus: "VERIFIED",
    notes: "Coordinates 8 Balwadis in Erandwane and Deccan areas.",
    allocatedBy: "Central Verification Desk",
  },
  {
    id: "cga-006",
    electorId: "46251584",
    category: "Self-Help Groups",
    groupName: "SHG Members",
    villageOrLocality: "Erandwane",
    designation: "Cluster Mentor",
    allocationDate: "2024-01-08",
    verificationStatus: "VERIFIED",
    notes: "Mentors 3 local women self-help clusters under MAVIM.",
    allocatedBy: "Central Verification Desk",
  },
  {
    id: "cga-007",
    electorId: "46251585",
    category: "Local Organisations",
    groupName: "Local Stakeholders / Association Members",
    villageOrLocality: "Deccan Gymkhana, Ward 14",
    designation: "President, Deccan Resident Welfare Association",
    allocationDate: "2023-08-14",
    verificationStatus: "VERIFIED",
    notes: "Key community convener for civic issues, traffic, and municipal works.",
    allocatedBy: "Asha V. More (BLO Coordinator)",
  },
  {
    id: "cga-008",
    electorId: "v-001",
    category: "Village Community",
    groupName: "Village Community Members",
    villageOrLocality: "Kothrud West, Ward 12",
    designation: "Community Welfare Council Member",
    allocationDate: "2024-01-18",
    verificationStatus: "VERIFIED",
    notes: "Active in neighborhood sanitation and cultural festivals committee.",
    allocatedBy: "Vikas M. Patil",
  },
  {
    id: "cga-009",
    electorId: "v-001",
    category: "Self-Help Groups",
    groupName: "SHG Members",
    villageOrLocality: "Ideal Colony, Kothrud",
    designation: "President, Ideal Mahila Mandal & Bachat Gat",
    allocationDate: "2023-09-01",
    verificationStatus: "VERIFIED",
    notes: "Voluntarily leads 40 women members in micro-credit activities.",
    allocatedBy: "Vikas M. Patil",
  },
  {
    id: "cga-010",
    electorId: "v-006",
    category: "Agriculture",
    groupName: "Farmers / Farmers' Associations",
    villageOrLocality: "Paud Phata / Mulshi Border",
    designation: "Family Farmland Co-holder",
    allocationDate: "2024-02-18",
    verificationStatus: "UNVERIFIED",
    notes: "Self-reported ancestral agricultural plot association awaiting 7/12 sync.",
    allocatedBy: "Field Survey Desk",
  },
  {
    id: "cga-011",
    electorId: "v-006",
    category: "Other",
    groupName: "Other Community Groups",
    villageOrLocality: "Paud Road, Ward 12",
    designation: "Representative, Paud Phata Auto Workers Union",
    allocationDate: "2023-10-10",
    verificationStatus: "VERIFIED",
    notes: "Verified representative for informal transport workforce welfare.",
    allocatedBy: "Ramesh M. More",
  },
  {
    id: "cga-012",
    electorId: "v-008",
    category: "Cooperatives",
    groupName: "Cooperative Society Members",
    villageOrLocality: "Erandwane, Ward 13",
    designation: "Active Member, Hardware Traders Credit Cooperative",
    allocationDate: "2023-12-05",
    verificationStatus: "VERIFIED",
    notes: "Active member with verified passbook entry.",
    allocatedBy: "Pooja S. Jadhav",
  },
];

const SEED_ELECTOR_STATUSES: Record<string, string> = {
  "46251582": "NOT_DISCLOSED",
  "v-002": "NOT_ASSOCIATED",
};

// ============================================================================
// 11 SEED ELECTORS (Matching Reference Design Exactly)
// ============================================================================

export const SEED_ELECTORS: ElectorRecord[] = [
  {
    id: "46250582",
    voterCode: "46250582",
    epicNumber: "WXE4829102",
    partNo: 325,
    serialNo: 1,
    fullName: "Rajesh Kumar Verma",
    hindiName: "राजेश कुमार वर्मा",
    relativeName: "Ramesh Verma",
    relativeHindiName: "रमेश वर्मा",
    relationType: "Father",
    gender: "MALE",
    age: 42,
    dob: "1982-06-14",
    mobile: "+91 98221 44001",
    email: "rajesh.verma@example.com",
    address: "Plot 14, Lane 3, Kasba Peth, Pune 411011",
    houseNo: "Plot 14",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 12",
    ward: "Ward 12 (Kasba Peth)",
    gan: "Gan 8",
    boothNumber: 101,
    pollingStation: "PMC School No. 12, Kasba Peth",
    caste: "Maratha",
    occupation: "Business",
    qualification: "Graduate",
    bloodGroup: "O+",
    schemeBeneficiary: ["Ayushman Bharat", "PM Awas Yojana"],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: true,
    influencerScope: "Vyapar Mandal Committee Member",
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: true,
    isHelped: true,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Vikas M. Patil",
    colorCode: "Blue",
  },
  {
    id: "46251581",
    voterCode: "46251581",
    epicNumber: "WXE0821443",
    partNo: 325,
    serialNo: 2,
    fullName: "Sunita Rajesh Verma",
    hindiName: "सुनीता राजेश वर्मा",
    relativeName: "Rajesh Verma",
    relativeHindiName: "राजेश वर्मा",
    relationType: "Husband",
    gender: "FEMALE",
    age: 38,
    dob: "1986-09-22",
    mobile: "+91 98221 44002",
    email: "sunita.verma@example.com",
    address: "Plot 14, Lane 3, Kasba Peth, Pune 411011",
    houseNo: "Plot 14",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 12",
    ward: "Ward 12 (Kasba Peth)",
    gan: "Gan 8",
    boothNumber: 101,
    pollingStation: "PMC School No. 12, Kasba Peth",
    caste: "Maratha",
    occupation: "Homemaker",
    qualification: "Post Graduate",
    bloodGroup: "B+",
    schemeBeneficiary: ["Majhi Ladki Bahin Yojana"],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: false,
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: false,
    isHelped: true,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Vikas M. Patil",
    colorCode: "Blue",
  },
  {
    id: "46251582",
    voterCode: "46251582",
    epicNumber: "WXE3109244",
    partNo: 325,
    serialNo: 3,
    fullName: "Pooja Santosh Deshmukh",
    hindiName: "पूजा संतोष देशमुख",
    relativeName: "Santosh Deshmukh",
    relativeHindiName: "संतोष देशमुख",
    relationType: "Father",
    gender: "FEMALE",
    age: 21,
    dob: "2003-03-11",
    mobile: "+91 97654 32110",
    address: "Flat 402, Shiv Plaza, Kasba Peth, Pune 411011",
    houseNo: "Flat 402",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 12",
    ward: "Ward 12 (Kasba Peth)",
    gan: "Gan 8",
    boothNumber: 107,
    pollingStation: "Navin Marathi Shala, Shanipar",
    caste: "Maratha",
    occupation: "Student",
    qualification: "Undergraduate",
    bloodGroup: "A+",
    schemeBeneficiary: ["Youth Apprenticeship Scheme"],
    politicalLeaning: "NEUTRAL",
    isInfluencer: false,
    voterSlipStatus: "PRINTED",
    verified: true,
    hasVoted: false,
    isVisited: true,
    isFavorite: false,
    isHelped: false,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Ramesh M. More",
    colorCode: "Orange",
  },
  {
    id: "46251583",
    voterCode: "46251583",
    epicNumber: "WXE1290384",
    partNo: 325,
    serialNo: 4,
    fullName: "Amit Baban Shinde",
    hindiName: "अमित बबन शिंदे",
    relativeName: "Baban Shinde",
    relativeHindiName: "बबन शिंदे",
    relationType: "Father",
    gender: "MALE",
    age: 29,
    dob: "1995-11-05",
    mobile: "+91 99900 12345",
    email: "amit.shinde95@gmail.com",
    address: "House 88, Gaothan, Kasba Peth, Pune 411011",
    newAddress: "Apt 902, Mont Vert, Baner, Pune 411045",
    houseNo: "House 88",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 12",
    ward: "Ward 14 (Sadashiv Peth)",
    gan: "Gan 8",
    boothNumber: 106,
    pollingStation: "Shri Shivaji Maratha High School",
    caste: "OBC",
    occupation: "Private Service",
    qualification: "Graduate",
    bloodGroup: "O-",
    schemeBeneficiary: ["PM Mudra Loan"],
    politicalLeaning: "LEANING_SUPPORTER",
    isInfluencer: false,
    voterSlipStatus: "GENERATED",
    verified: true,
    hasVoted: false,
    isVisited: false,
    isFavorite: true,
    isHelped: false,
    isDeceased: false,
    isOutside: true,
    karyakartaName: "Ganesh K. Kulkarni",
    colorCode: "Yellow",
  },
  {
    id: "46251584",
    voterCode: "46251584",
    epicNumber: "WXE7765109",
    partNo: 325,
    serialNo: 5,
    fullName: "Kavita Ashok Patil",
    hindiName: "कविता अशोक पाटील",
    relativeName: "Ashok Patil",
    relativeHindiName: "अशोक पाटील",
    relationType: "Father",
    gender: "FEMALE",
    age: 54,
    dob: "1970-08-19",
    mobile: "+91 98230 99887",
    email: "kavita.patil@edu-pune.gov.in",
    address: "Bldg 3, Erandwane, Pune 411004",
    houseNo: "Bldg 3",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 14",
    ward: "Ward 14 (Erandwane)",
    gan: "Gan 4",
    boothNumber: 108,
    pollingStation: "Garware Commerce College",
    caste: "Maratha",
    occupation: "Teacher",
    qualification: "Post Graduate",
    bloodGroup: "AB+",
    schemeBeneficiary: ["Jan Arogya Yojana", "Majhi Ladki Bahin Yojana"],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: true,
    influencerScope: "Anganwadi Supervisor",
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: true,
    isHelped: true,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Pooja S. Jadhav",
    colorCode: "Green",
  },
  {
    id: "46251585",
    voterCode: "46251585",
    epicNumber: "WXE5544321",
    partNo: 325,
    serialNo: 6,
    fullName: "Surendra Mohan Joshi",
    hindiName: "सुरेंद्र मोहन जोशी",
    relativeName: "Mohan Joshi",
    relativeHindiName: "मोहन जोशी",
    relationType: "Father",
    gender: "MALE",
    age: 67,
    dob: "1957-01-30",
    mobile: "+91 99221 00398",
    email: "sm.joshi.ret@gmail.com",
    address: "Bungalow 7, Deccan, Pune 411004",
    houseNo: "Bungalow 7",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 14",
    ward: "Ward 14 (Deccan)",
    gan: "Gan 4",
    boothNumber: 108,
    pollingStation: "Garware Commerce College",
    caste: "Brahmin",
    occupation: "Retired",
    qualification: "Doctorate",
    bloodGroup: "O+",
    schemeBeneficiary: ["Senior Citizen Concession"],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: true,
    influencerScope: "Resident Welfare President",
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: false,
    isHelped: false,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Asha V. More",
    colorCode: "Purple",
  },
  {
    id: "v-001",
    voterCode: "46251586",
    epicNumber: "MH34089211",
    partNo: 101,
    serialNo: 42,
    fullName: "Sunita Ramesh Deshmukh",
    hindiName: "सुनीता रमेश देशमुख",
    relativeName: "Ramesh Deshmukh",
    relativeHindiName: "रमेश देशमुख",
    relationType: "Husband",
    gender: "FEMALE",
    age: 46,
    dob: "1978-04-12",
    mobile: "+91 98224 55102",
    address: "Flat 402, Shivshankar Heights, Near Ideal Colony, Kothrud, Pune 411038",
    houseNo: "Flat 402",
    constituency: "34 - Pune",
    constituencyNo: "214",
    assemblySegment: "214 - Kothrud",
    prabhaag: "Prabhaag 12 - Kothrud West",
    ward: "Ward 12 (Kothrud West)",
    gan: "Gan 8",
    boothNumber: 101,
    pollingStation: "Navbharat High School, Room 1",
    caste: "Maratha",
    occupation: "School Teacher",
    qualification: "Post Graduate",
    bloodGroup: "B+",
    schemeBeneficiary: ["Majhi Ladki Bahin Yojana", "Mahatma Phule Jan Arogya"],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: true,
    influencerScope: "President, Ideal Colony Mahila Mandal",
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: true,
    isHelped: true,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Vikas M. Patil",
    colorCode: "Blue",
  },
  {
    id: "v-002",
    voterCode: "46251587",
    epicNumber: "MH34089212",
    partNo: 101,
    serialNo: 43,
    fullName: "Ramesh Vasantrao Deshmukh",
    hindiName: "रमेश वसंतराव देशमुख",
    relativeName: "Vasantrao Deshmukh",
    relativeHindiName: "वसंतराव देशमुख",
    relationType: "Father",
    gender: "MALE",
    age: 52,
    dob: "1972-09-25",
    mobile: "+91 98224 55101",
    address: "Flat 402, Shivshankar Heights, Near Ideal Colony, Kothrud, Pune 411038",
    houseNo: "Flat 402",
    constituency: "34 - Pune",
    constituencyNo: "214",
    assemblySegment: "214 - Kothrud",
    prabhaag: "Prabhaag 12 - Kothrud West",
    ward: "Ward 12 (Kothrud West)",
    gan: "Gan 8",
    boothNumber: 101,
    pollingStation: "Navbharat High School, Room 1",
    caste: "Maratha",
    occupation: "Senior Electrical Engineer, MSEDCL",
    qualification: "Engineering Graduate",
    bloodGroup: "O+",
    schemeBeneficiary: [],
    politicalLeaning: "STRONG_SUPPORTER",
    isInfluencer: false,
    voterSlipStatus: "DELIVERED",
    verified: true,
    hasVoted: true,
    votedAt: "10:24 AM, 20 Nov",
    votedByUserName: "Vikas M. Patil (Booth Agent #101)",
    votedByUserId: "CADRE-101-01",
    votingAuditTrail: [
      {
        id: "aud-init-01",
        previousStatus: "NOT_VOTED",
        newStatus: "VOTED",
        updatedBy: "Vikas M. Patil (Booth Agent #101)",
        userId: "CADRE-101-01",
        timestamp: "10:24 AM, 20 Nov",
        reason: "Polling Booth Queue Verification & Slip Handover",
      },
    ],
    isVisited: true,
    isFavorite: true,
    isHelped: false,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Vikas M. Patil",
    colorCode: "Blue",
  },
  {
    id: "v-006",
    voterCode: "46251588",
    epicNumber: "MH34015670",
    partNo: 103,
    serialNo: 112,
    fullName: "Prashant Bhimrao Kamble",
    hindiName: "प्रशांत भीमराव कांबळे",
    relativeName: "Bhimrao Kamble",
    relativeHindiName: "भीमराव कांबळे",
    relationType: "Father",
    gender: "MALE",
    age: 38,
    dob: "1986-03-10",
    mobile: "+91 97645 22019",
    address: "House 45, Paud Road Basti, Pune 411038",
    houseNo: "House 45",
    constituency: "34 - Pune",
    constituencyNo: "214",
    assemblySegment: "214 - Kothrud",
    prabhaag: "Prabhaag 12 - Kothrud West",
    ward: "Ward 12 (Paud Road)",
    gan: "Gan 8",
    boothNumber: 103,
    pollingStation: "Dr. Babasaheb Ambedkar Samaj Mandir",
    caste: "SC (Neo-Buddhist)",
    occupation: "Auto Rickshaw Driver",
    qualification: "Secondary (10th)",
    bloodGroup: "AB+",
    schemeBeneficiary: ["PM Awas Yojana", "Ayushman Bharat"],
    politicalLeaning: "NEUTRAL",
    isInfluencer: true,
    influencerScope: "Paud Phata Rickshaw Union Rep",
    voterSlipStatus: "GENERATED",
    verified: true,
    hasVoted: false,
    isVisited: true,
    isFavorite: false,
    isHelped: true,
    isDeceased: false,
    isOutside: false,
    karyakartaName: "Ramesh M. More",
    colorCode: "Yellow",
  },
  {
    id: "v-008",
    voterCode: "46251589",
    epicNumber: "MH34029810",
    partNo: 104,
    serialNo: 205,
    fullName: "Mohammad Irfan Shaikh",
    hindiName: "मोहम्मद इरफान शेख",
    relativeName: "Abdul Ghaffar Shaikh",
    relativeHindiName: "अब्दुल गफ्फार शेख",
    relationType: "Father",
    gender: "MALE",
    age: 44,
    dob: "1980-05-19",
    mobile: "+91 99220 33451",
    address: "Plot 12, Gulmohar Lane, Erandwane, Pune 411004",
    newAddress: "Shop 4, Market Yard, Gultekdi, Pune 411037",
    houseNo: "Plot 12",
    constituency: "34 - Pune",
    constituencyNo: "214",
    assemblySegment: "214 - Kothrud",
    prabhaag: "Prabhaag 13 - Erandwane",
    ward: "Ward 13 (Erandwane)",
    gan: "Gan 2",
    boothNumber: 104,
    pollingStation: "Pune Municipal Primary School No. 18",
    caste: "Muslim (OBC)",
    occupation: "Hardware Store Owner",
    qualification: "Higher Secondary (12th)",
    bloodGroup: "B-",
    schemeBeneficiary: ["PM Mudra Loan"],
    politicalLeaning: "LEANING_OPPOSITION",
    isInfluencer: false,
    voterSlipStatus: "NOT_GENERATED",
    verified: true,
    hasVoted: false,
    isVisited: false,
    isFavorite: false,
    isHelped: false,
    isDeceased: false,
    isOutside: true,
    karyakartaName: "Pooja S. Jadhav",
    colorCode: "Red",
  },
  {
    id: "46251590",
    voterCode: "46251590",
    epicNumber: "MH34098124",
    partNo: 325,
    serialNo: 15,
    fullName: "Late Shantaram Govind Kulkarni",
    hindiName: "कै. शांताराम गोविंद कुलकर्णी",
    relativeName: "Govind Kulkarni",
    relativeHindiName: "गोविंद कुलकर्णी",
    relationType: "Father",
    gender: "MALE",
    age: 82,
    dob: "1942-02-18",
    mobile: "",
    address: "Old Wada 4, Shanipar, Kasba Peth, Pune 411011",
    houseNo: "Old Wada 4",
    constituency: "34 - Pune",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: "Prabhaag 12",
    ward: "Ward 12 (Kasba Peth)",
    gan: "Gan 8",
    boothNumber: 107,
    pollingStation: "Navin Marathi Shala, Shanipar",
    caste: "Brahmin",
    occupation: "Retired",
    qualification: "Undergraduate",
    bloodGroup: "O+",
    schemeBeneficiary: [],
    politicalLeaning: "NEUTRAL",
    isInfluencer: false,
    voterSlipStatus: "NOT_GENERATED",
    verified: false,
    hasVoted: false,
    isVisited: false,
    isFavorite: false,
    isHelped: false,
    isDeceased: true,
    isOutside: false,
    karyakartaName: "Ramesh M. More",
    colorCode: "Slate",
  },
];

// ============================================================================
// COMMUNITY MULTI-SELECT DROPDOWN COMPONENT
// ============================================================================

interface CommunitySelectProps {
  selectedGroups: string[];
  onToggleGroup: (groupId: string) => void;
  onClearAll: () => void;
  onSelectAll: () => void;
  align?: "left" | "right" | "full";
}

function CommunityGroupDropdown({
  selectedGroups,
  onToggleGroup,
  onClearAll,
  onSelectAll,
  align = "left",
}: CommunitySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return COMMUNITY_GROUPS;
    const q = searchQuery.toLowerCase().trim();
    return COMMUNITY_GROUPS.filter(
      (g) => g.label.toLowerCase().includes(q) || g.shortLabel.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className={`relative ${isOpen ? "z-50" : "z-10"}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-left cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="text-slate-700 dark:text-slate-300 font-medium truncate text-xs">
            {selectedGroups.length === 0
              ? "Select community / stakeholder groups..."
              : selectedGroups
                  .map((id) => COMMUNITY_GROUPS.find((g) => g.id === id)?.shortLabel || id)
                  .join(", ")}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {selectedGroups.length > 0 && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                onClearAll();
              }}
              className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md text-slate-400 hover:text-red-500 cursor-pointer"
              title="Clear all selected groups"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
        </div>
      </button>

      {isOpen && (
        <div
          className={`absolute top-full mt-1.5 z-[100] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 space-y-3 animate-fade-in ${
            align === "right"
              ? "right-0 w-[340px] sm:w-[460px] max-w-[calc(100vw-2rem)]"
              : align === "full"
              ? "left-0 right-0 w-full"
              : "left-0 w-full sm:w-[480px] max-w-[calc(100vw-2rem)]"
          }`}
        >
          {/* Search & Actions */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search community groups..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onSelectAll}
              className="px-2.5 py-1 text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="px-2 py-1 text-[11px] font-bold text-slate-500 hover:text-red-500 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              Clear
            </button>
          </div>

          {/* Group Items List */}
          <div className="max-h-64 overflow-y-auto space-y-1 pr-1 divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredGroups.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">No matching community groups found.</div>
            ) : (
              filteredGroups.map((group) => {
                const isSelected = selectedGroups.includes(group.id);
                const meta = COMMUNITY_META[group.id];
                return (
                  <div
                    key={group.id}
                    onClick={() => onToggleGroup(group.id)}
                    className={`pt-1.5 first:pt-0 flex items-start justify-between gap-3 p-2 rounded-xl text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-teal-50/80 dark:bg-teal-950/40 text-teal-950 dark:text-teal-100 font-medium"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? "bg-teal-600 border-teal-600 text-white"
                            : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${meta?.dot || "bg-slate-400"}`} />
                          <span className="font-semibold text-xs truncate">{group.label}</span>
                        </div>
                        {meta?.subtitle && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed line-clamp-1">
                            {meta.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 shrink-0 mt-0.5">
                        Selected
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-700 dark:text-slate-200">{selectedGroups.length}</span> of{" "}
              {COMMUNITY_GROUPS.length} groups selected
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold shrink-0 shadow-xs transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>

          {/* Selected Tags */}
          {selectedGroups.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap max-h-16 overflow-y-auto pt-1">
              {selectedGroups.map((id) => {
                const grp = COMMUNITY_GROUPS.find((g) => g.id === id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 text-[10px] font-bold"
                  >
                    <span>{grp?.shortLabel || id}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleGroup(id);
                      }}
                      className="hover:text-red-500 ml-0.5 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// CONTINUOUS SINGLE-PAGE VOTER PROFILE COMPONENT (Delegated to VoterProfileDetailView)
// ============================================================================

function mapDbVoterToElector(db: any): ElectorRecord {
  const leaningMap: Record<string, ElectorRecord["politicalLeaning"]> = {
    SUPPORTER: "STRONG_SUPPORTER",
    OPPONENT: "STRONG_OPPOSITION",
    DOUBTFUL: "NEUTRAL",
    NEUTRAL: "NEUTRAL",
  };

  const id = String(db.id || Math.random());
  const serialNo = Number(db.serialNumber) || 1;
  const boothNum = parseInt(String(db.boothNumber || "101").replace(/\D/g, "") || "101", 10);
  const partNo = parseInt(String(db.electoralPart || "101").replace(/\D/g, "") || "101", 10);

  return {
    id,
    voterCode: id,
    epicNumber: db.epicId || `MH/12/215/${String(serialNo).padStart(6, "0")}`,
    partNo,
    serialNo,
    fullName: db.name || "Elector",
    hindiName: db.marathiName || db.name || "",
    relativeName: db.relativeName || "N/A",
    relativeHindiName: db.relativeName || "N/A",
    relationType: (db.relation || "Father") as any,
    gender: (String(db.gender || "M").toUpperCase().startsWith("F") ? "FEMALE" : String(db.gender || "M").toUpperCase().startsWith("O") ? "OTHER" : "MALE"),
    age: Number(db.age) || 35,
    dob: db.dob || "1985-01-01",
    mobile: db.phone || "",
    email: db.email || "",
    address: db.address || `${db.houseNo || ""}, ${db.area || ""}, Pune 411030`,
    houseNo: db.houseNo || "",
    constituency: "Kasba Peth",
    constituencyNo: "215",
    assemblySegment: "215 - Kasba Peth",
    prabhaag: db.prabhaag || "Prabhaag 12",
    ward: db.ward || "Ward 18",
    gan: "Gan 8",
    boothNumber: boothNum,
    pollingStation: db.boothName || `Polling Station Room ${boothNum}`,
    caste: db.caste || "General",
    occupation: db.occupation || "N/A",
    qualification: db.qualification || "Graduate",
    bloodGroup: db.bloodGroup || undefined,
    photoUrl: db.photoUrl || undefined,
    coverImage: db.coverImage || undefined,
    alternatePhone: db.alternatePhone || undefined,
    employmentStatus: db.employmentStatus || undefined,
    incomeTier: db.incomeTier || undefined,
    schemeBeneficiary: db.scheme ? String(db.scheme).split(",").map((s: string) => s.trim()).filter(Boolean) : [],
    politicalLeaning: leaningMap[db.classification] || "NEUTRAL",
    isInfluencer: !!db.isKeyInfluencer,
    influencerScope: db.strategyNotes || "",
    voterSlipStatus: Array.isArray(db.slipDispatches) && db.slipDispatches.length > 0 ? "PRINTED" : "DELIVERED",
    verified: true,
    hasVoted: !!db.isVoted,
    votedAt: db.votedAt || undefined,
    votedByUserName: db.votedBy || undefined,
    isVisited: !!db.isVisited,
    isFavorite: !!db.isFavourite,
    isHelped: Boolean(db.candidateHelp && String(db.candidateHelp).trim() !== ""),
    isDeceased: !!db.isDeceased,
    isOutside: !!db.isOutside,
    newAddress: db.newAddress || undefined,
    karyakartaName: db.assignedKaryakarta?.name || db.karyakartaName || undefined,
    colorCode: db.colorCode || undefined,
  };
}

export interface VoterManagementViewProps {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
  assignedBooths?: string[] | number[];
  cadreUserName?: string;
  cadreUserId?: string;
  onNavigateBack?: () => void;
}

export function VoterManagementView({
  portalMode = "CANDIDATE",
  assignedBooths,
  cadreUserName,
  cadreUserId,
}: VoterManagementViewProps = {}) {
  const { showToast } = useToast();
  const { getActiveNames } = useMasterFilterOptions();

  // Local state of electors for reactive updates (defaults to seed, replaced by live DB)
  const [electors, setElectors] = useState<ElectorRecord[]>(SEED_ELECTORS);
  const [liveStats, setLiveStats] = useState<any>(null);

  // Load Live Database Voters from Backend
  useEffect(() => {
    let active = true;
    async function loadLiveVoters() {
      try {
        const [votersRes, statsRes] = await Promise.allSettled([
          apiFetch<any>("/voters?limit=500"),
          apiFetch<any>("/voters/stats"),
        ]);

        let rawList: any[] = [];
        if (votersRes.status === "fulfilled" && votersRes.value) {
          const val = votersRes.value as any;
          if (Array.isArray(val.data?.voters)) {
            rawList = val.data.voters;
          } else if (Array.isArray(val.data)) {
            rawList = val.data;
          } else if (Array.isArray(val.voters)) {
            rawList = val.voters;
          } else if (Array.isArray(val)) {
            rawList = val;
          }
        }

        if (rawList.length > 0) {
          const liveList = rawList.map(mapDbVoterToElector);
          if (active) {
            setElectors(liveList);
          }
        } else if (votersRes.status === "rejected") {
          console.error("Voters API call rejected:", (votersRes as any).reason);
        }

        if (
          statsRes.status === "fulfilled" &&
          statsRes.value?.success &&
          statsRes.value.data
        ) {
          if (active) {
            setLiveStats(statsRes.value.data);
          }
        }
      } catch (err) {
        console.warn("Backend not reached, using local seed electors", err);
      }
    }
    loadLiveVoters();
    return () => {
      active = false;
    };
  }, []);

  // Active Election Day State (Client requirement: turnout control active during polling days)
  const [isElectionDayActive, setIsElectionDayActive] = useState<boolean>(true);

  // Selected Voter for Profile View (Continuous full-page view)
  const [selectedVoter, setSelectedVoter] = useState<ElectorRecord | null>(null);

  // Open voter profile and ensure it scrolls directly to the top
  const handleOpenVoterProfile = (elector: ElectorRecord) => {
    setSelectedVoter(elector);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  };

  // Toggle Turnout Handler (Enhanced with LPIANE Timestamps & Audit Logs)
  const handleToggleTurnout = (voterId: string, customTimestamp?: string, reason?: string) => {
    if (!isElectionDayActive) {
      showToast("warning", "Election Concluded", "Voter turnout recording is restricted to active election polling days only.");
      return;
    }
    const currentTimestamp =
      customTimestamp ||
      new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) +
        ", " +
        new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

    const actorName =
      cadreUserName ||
      (portalMode === "KARYAKARTA" ? "Sachin D. Mane (Booth Agent #101)" : "Candidate Admin (Anand Shinde)");
    const actorId =
      cadreUserId || (portalMode === "KARYAKARTA" ? "CADRE-101-01" : "USR-CADMIN-01");

    setElectors((prev) =>
      prev.map((e) => {
        if (e.id === voterId) {
          const nextVoted = !e.hasVoted;

          // Sync live turnout to backend database
          apiFetch(`/voters/${voterId}/turnout`, {
            method: "PATCH",
            body: JSON.stringify({
              isVoted: nextVoted,
              votedAt: currentTimestamp,
              votedBy: actorName,
            }),
          }).catch((err) => console.warn("Live DB turnout sync warning:", err));

          const auditEntry = {
            id: `aud-${Date.now()}`,
            previousStatus: (e.hasVoted ? "VOTED" : "NOT_VOTED") as "VOTED" | "NOT_VOTED",
            newStatus: (nextVoted ? "VOTED" : "NOT_VOTED") as "VOTED" | "NOT_VOTED",
            updatedBy: actorName,
            userId: actorId,
            timestamp: currentTimestamp,
            reason: reason || (nextVoted ? "Polling Booth Turnout Verification" : "Authorized Status Correction"),
          };
          const nextAudit = [...(e.votingAuditTrail || []), auditEntry];

          appendCandidateAuditEvent({
            module: "Live Polling",
            action: nextVoted ? "MARK_VOTER_VOTED" : "REVERT_VOTER_TURNOUT",
            operationDescription: `${nextVoted ? "Marked VOTED" : "Corrected to NOT_VOTED"} for ${e.fullName} (${e.epicNumber})`,
            relatedRecord: `EPIC ${e.epicNumber} • Booth #${e.boothNumber}`,
            auditType: "ELECTION_LIVE_POLLING",
            sourceCategory: portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
            isKaryakartaAppUnsynced: portalMode === "KARYAKARTA",
            beforeAfter: [
              { field: "Turnout Status", before: auditEntry.previousStatus, after: auditEntry.newStatus },
            ],
            details: auditEntry.reason || "Election-day turnout tracking update.",
            feedTag: "SYSTEM",
            feedLocation: `Booth #${e.boothNumber}`,
          });

          showToast(
            nextVoted ? "success" : "info",
            nextVoted ? "Voter Turnout Confirmed" : "Turnout Status Reverted",
            `${e.fullName} has been marked as ${
              nextVoted
                ? "VOTED at " + currentTimestamp + " (Booth #" + e.boothNumber + ")"
                : "NOT VOTED (" + (reason || "Clerical correction") + ")"
            }.`
          );
          return {
            ...e,
            hasVoted: nextVoted,
            votedAt: nextVoted ? currentTimestamp : undefined,
            votedByUserName: nextVoted ? actorName : undefined,
            votedByUserId: nextVoted ? actorId : undefined,
            votingAuditTrail: nextAudit,
          };
        }
        return e;
      })
    );
    if (selectedVoter && selectedVoter.id === voterId) {
      setSelectedVoter((prev) => {
        if (!prev) return null;
        const nextVoted = !prev.hasVoted;
        const auditEntry = {
          id: `aud-${Date.now()}`,
          previousStatus: (prev.hasVoted ? "VOTED" : "NOT_VOTED") as "VOTED" | "NOT_VOTED",
          newStatus: (nextVoted ? "VOTED" : "NOT_VOTED") as "VOTED" | "NOT_VOTED",
          updatedBy: actorName,
          userId: actorId,
          timestamp: currentTimestamp,
          reason: reason || (nextVoted ? "Polling Booth Turnout Verification" : "Authorized Status Correction"),
        };
        return {
          ...prev,
          hasVoted: nextVoted,
          votedAt: nextVoted ? currentTimestamp : undefined,
          votedByUserName: nextVoted ? actorName : undefined,
          votedByUserId: nextVoted ? actorId : undefined,
          votingAuditTrail: [...(prev.votingAuditTrail || []), auditEntry],
        };
      });
    }
  };

  // Quick Filters State (Karyakarta legacy + Candidate 23-card open sub-panels)
  const [activeQuickFilter, setActiveQuickFilter] = useState<string>("total");
  const [openSubPanels, setOpenSubPanels] = useState<string[]>([]);
  const [activeSubDropdown, setActiveSubDropdown] = useState<string | null>(null);
  const [subPanelSearch, setSubPanelSearch] = useState({
    prabhaag: "",
    gan: "",
    parts: "",
    karyakarta: "",
    booth: "",
    surname: "",
  });

  // Global Search State
  const [globalSearch, setGlobalSearch] = useState<string>("");

  // Advanced Filters State (Collapsed by default in Candidate Portal per client spec)
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState<boolean>(
    portalMode !== "CANDIDATE"
  );
  const [filterMode, setFilterMode] = useState<"ADVANCED" | "LESS">("ADVANCED");

  // Collapsible Categories
  const [categoryCollapsed, setCategoryCollapsed] = useState<Record<string, boolean>>({
    recordStatus: false,
    personalInfo: false,
    nameFilters: false,
    locationIdentity: false,
    communityRecords: false,
  });

  // Filter Form Values (Unified across all 23 Statistic Cards & 9 Advanced Filter Groups)
  const [filters, setFilters] = useState({
    deceased: "ALL",
    hasMobile: "ALL",
    hasEmail: "ALL",
    hasNewAddress: "ALL",
    gender: "ALL",
    ageMin: "",
    ageMax: "",
    agePreset: "ALL",
    voterName: "",
    constituencyNo: "ALL",
    boothNo: "ALL",
    serialNo: "",
    houseNumber: "",
    epicNumber: "",
    boothStation: "ALL",
    ward: "ALL",
    communityGroups: [] as string[],
    // Candidate 23-card + Mastermind Advanced Filter fields
    nameAlphabet: "", // "" | "ALL" (sort A-Z) | "A".."Z"
    prabhaags: [] as string[],
    gans: [] as string[],
    parts: [] as string[],
    hasKaryakarta: false,
    karyakarta: "",
    booths: [] as string[],
    dobMonth: "", // "" | "ALL" (has DOB) | "1".."12"
    surname: "", // "" | "ALL" (sort by surname) | specific surname
    votedStatus: "ALL" as "ALL" | "VOTED" | "NON_VOTED",
    visited: false,
    favorites: false,
    helped: false,
    outside: false,
    printed: false,
    hasHouseNo: false,
    hasScheme: false,
    caste: "ALL",
    occupation: "ALL",
    colorCode: "ALL",
    scheme: "ALL",
    qualification: "ALL",
    bloodGroup: "ALL",
  });

  // Selection & Pagination
  const [selectedElectors, setSelectedElectors] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(6);

  // Modals
  const [isAddVoterOpen, setIsAddVoterOpen] = useState<boolean>(false);
  const [isSmsModalOpen, setIsSmsModalOpen] = useState<boolean>(false);
  const [smsTemplate, setSmsTemplate] = useState<string>(
    "Namaskar, please cast your vote for Adv. Vikram Patil in the upcoming elections at your assigned booth."
  );

  // New Elector Form State
  const INITIAL_NEW_ELECTOR = {
    fullName: "",
    hindiName: "",
    relativeName: "",
    relativeHindiName: "",
    relationType: "Father" as "Father" | "Husband" | "Mother" | "Other",
    gender: "MALE" as "MALE" | "FEMALE" | "OTHER",
    age: "",
    epicNumber: "",
    mobile: "",
    constituencyNo: "215",
    boothNumber: "101",
    ward: "Ward 12 (Kasba Peth)",
    pollingStation: "PMC School No. 12, Kasba Peth",
    address: "",
  };

  const [newElector, setNewElector] = useState(INITIAL_NEW_ELECTOR);
  const [isSavingElector, setIsSavingElector] = useState(false);

  const handleRegisterElector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newElector.fullName.trim()) {
      showToast("error", "Validation Error", "Full Name is required.");
      return;
    }

    setIsSavingElector(true);
    try {
      const ageNum = parseInt(newElector.age, 10);

      const payload: Record<string, any> = {
        name: newElector.fullName.trim(),
        marathiName: newElector.hindiName.trim() || undefined,
        relativeName: newElector.relativeName.trim() || undefined,
        relation: newElector.relationType || undefined,
        gender: newElector.gender,
        age: !isNaN(ageNum) && ageNum >= 18 ? ageNum : 35,
        epicId: newElector.epicNumber.trim().toUpperCase() || undefined,
        phone: newElector.mobile.trim() || undefined,
        address: newElector.address.trim() || undefined,
        ward: newElector.ward || undefined,
        boothNumber: String(newElector.boothNumber || "101").trim(),
        boothName: newElector.pollingStation || undefined,
        electoralPart: String(newElector.constituencyNo || "215").trim(),
      };

      const res = await apiFetch<any>("/voters", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (res.success && res.data) {
        const createdElector = mapDbVoterToElector(res.data);
        setElectors((prev) => [createdElector, ...prev]);
        setIsAddVoterOpen(false);
        setNewElector(INITIAL_NEW_ELECTOR);
        showToast(
          "success",
          "Saved to Database",
          `Elector ${createdElector.fullName} permanently saved to MySQL database.`
        );
      } else {
        showToast(
          "error",
          "Database Error",
          res.message || "Failed to save elector to database."
        );
      }
    } catch (err: any) {
      console.error("Save elector error:", err);
      showToast(
        "error",
        "Failed to Save to Database",
        err.message || "Could not reach database. Please log in first."
      );
    } finally {
      setIsSavingElector(false);
    }
  };

  // Community allocations helpers
  const getAllocationsForElector = (electorId: string): CommunityAllocation[] => {
    return SEED_COMMUNITY_ALLOCATIONS.filter((a) => a.electorId === electorId);
  };

  const getElectorCommunityStatus = (electorId: string): string | undefined => {
    return SEED_ELECTOR_STATUSES[electorId];
  };

  // Toggle Category Accordion
  const toggleCategory = (key: string) => {
    setCategoryCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllCategories = () => {
    setCategoryCollapsed({
      recordStatus: false,
      personalInfo: false,
      nameFilters: false,
      locationIdentity: false,
      communityRecords: false,
    });
  };

  const collapseAllCategories = () => {
    setCategoryCollapsed({
      recordStatus: true,
      personalInfo: true,
      nameFilters: true,
      locationIdentity: true,
      communityRecords: true,
    });
  };

  // Community Group Multi-Select Handlers
  const handleToggleCommunityGroup = (groupId: string) => {
    setFilters((prev) => {
      const exists = prev.communityGroups.includes(groupId);
      const next = exists
        ? prev.communityGroups.filter((g) => g !== groupId)
        : [...prev.communityGroups, groupId];
      return { ...prev, communityGroups: next };
    });
    setCurrentPage(1);
  };

  const handleSelectAllCommunityGroups = () => {
    setFilters((prev) => ({ ...prev, communityGroups: COMMUNITY_GROUPS.map((g) => g.id) }));
    setCurrentPage(1);
  };

  const handleClearCommunityGroups = () => {
    setFilters((prev) => ({ ...prev, communityGroups: [] }));
    setCurrentPage(1);
  };

  // Reset All Filters
  const handleResetAll = () => {
    setFilters({
      deceased: "ALL",
      hasMobile: "ALL",
      hasEmail: "ALL",
      hasNewAddress: "ALL",
      gender: "ALL",
      ageMin: "",
      ageMax: "",
      agePreset: "ALL",
      voterName: "",
      constituencyNo: "ALL",
      boothNo: "ALL",
      serialNo: "",
      houseNumber: "",
      epicNumber: "",
      boothStation: "ALL",
      ward: "ALL",
      communityGroups: [],
      nameAlphabet: "",
      prabhaags: [],
      gans: [],
      parts: [],
      hasKaryakarta: false,
      karyakarta: "",
      booths: [],
      dobMonth: "",
      surname: "",
      votedStatus: "ALL",
      visited: false,
      favorites: false,
      helped: false,
      outside: false,
      printed: false,
      hasHouseNo: false,
      hasScheme: false,
      caste: "ALL",
      occupation: "ALL",
      colorCode: "ALL",
      scheme: "ALL",
      qualification: "ALL",
      bloodGroup: "ALL",
    });
    if (portalMode !== "CANDIDATE") {
      setGlobalSearch("");
    }
    setActiveQuickFilter("total");
    setActiveSubDropdown(null);
    setCurrentPage(1);
    showToast("info", "Filters Cleared", "All statistic and advanced voter filters have been cleared.");
  };

  // Clear Everything Including Search
  const handleClearAllIncludingSearch = () => {
    setGlobalSearch("");
    handleResetAll();
  };

  // Apply Filters CTA
  const handleApplyFilters = () => {
    setCurrentPage(1);
    showToast("success", "Filters Applied", `Showing ${filteredElectors.length} matching electors.`);
  };

  // Sync Roll CTA
  const handleSyncRoll = async () => {
    try {
      const [votersRes, statsRes] = await Promise.allSettled([
        apiFetch<any>("/voters?limit=200"),
        apiFetch<any>("/voters/stats"),
      ]);
      if (votersRes.status === "fulfilled" && votersRes.value) {
        const val = votersRes.value as any;
        const rawList = val.data?.voters || val.data || val.voters || (Array.isArray(val) ? val : []);
        if (Array.isArray(rawList) && rawList.length > 0) {
          setElectors(rawList.map(mapDbVoterToElector));
        }
      }
      if (statsRes.status === "fulfilled" && statsRes.value?.success && statsRes.value.data) {
        setLiveStats(statsRes.value.data);
      }
    } catch {
      // Retain local records cleanly if offline
    }
    showToast("info", "Electoral Roll", "Voter statistics and roll synchronized.");
  };

  // Copy EPIC ID
  const handleCopyEpic = (epic: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(epic);
      showToast("info", "EPIC Copied", `EPIC ID ${epic} copied to clipboard!`);
    }
  };

  // Select All Checkbox
  const handleSelectAll = () => {
    if (selectedElectors.length === paginatedElectors.length && paginatedElectors.length > 0) {
      setSelectedElectors([]);
    } else {
      setSelectedElectors(paginatedElectors.map((e) => e.id));
    }
  };

  const handleToggleElector = (id: string) => {
    setSelectedElectors((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Export CSV
  const handleExportCSV = () => {
    const listToExport = selectedElectors.length > 0
      ? filteredElectors.filter((e) => selectedElectors.includes(e.id))
      : filteredElectors;

    const headers = [
      "Constituency No",
      "Booth No",
      "Sr No",
      "Elector Name",
      "Hindi Name",
      "Relative Name",
      "Relative Hindi Name",
      "EPIC ID",
      "Age",
      "Sex",
      "Deceased",
      "Has Mobile",
      "Has Email",
      "Has New Address",
      "House No",
      "Booth Station",
      "Ward",
      "Community Groups",
      "Contact",
    ];

    const rows = listToExport.map((e) => {
      const allocs = getAllocationsForElector(e.id || e.voterCode);
      const status = getElectorCommunityStatus(e.id || e.voterCode);
      const communityStr =
        allocs.length > 0
          ? allocs.map((a) => `${a.category}: ${a.groupName} (${a.verificationStatus})`).join("; ")
          : status === "NOT_ASSOCIATED"
          ? "Not Associated"
          : status === "NOT_DISCLOSED"
          ? "Not Disclosed"
          : "None";

      return [
        `"${e.constituencyNo || "215"}"`,
        e.boothNumber,
        e.serialNo,
        `"${e.fullName}"`,
        `"${e.hindiName || ""}"`,
        `"${e.relativeName}"`,
        `"${e.relativeHindiName || ""}"`,
        `"${e.epicNumber}"`,
        e.age,
        e.gender,
        e.isDeceased ? '"Yes"' : '"No"',
        e.mobile && e.mobile.trim() !== "" ? '"Yes"' : '"No"',
        e.email && e.email.trim() !== "" ? '"Yes"' : '"No"',
        e.newAddress && e.newAddress.trim() !== "" ? '"Yes"' : '"No"',
        `"${e.houseNo || ""}"`,
        `"${e.pollingStation}"`,
        `"${e.ward || e.prabhaag || ""}"`,
        `"${communityStr}"`,
        `"${e.mobile || ""}"`,
      ];
    });

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Total_Voters_Export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    appendCandidateAuditEvent({
      module: "Analytical Reports",
      action: "EXPORT_VOTER_LIST_CSV",
      operationDescription: `Exported ${listToExport.length} voters from Total Voters to CSV`,
      relatedRecord: `Total_Voters_Export (${listToExport.length} rows)`,
      auditType: "DATA_EXPORT_REPORT",
      sourceCategory: portalMode === "KARYAKARTA" ? "KARYAKARTA_APP" : "CANDIDATE_PORTAL",
      isKaryakartaAppUnsynced: portalMode === "KARYAKARTA",
      details: `Downloaded Total Voters CSV export with ${listToExport.length} elector record(s).`,
      feedTag: "SYSTEM",
    });
    showToast("success", "Export Complete", `Exported ${listToExport.length} voters to CSV successfully.`);
  };

  const getBirthMonthNumber = (dob?: string): number | null => {
    if (!dob || !dob.trim()) return null;
    const trimmed = dob.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(trimmed)) {
      const monthPart = trimmed.split("-")[1] ?? "";
      const m = parseInt(monthPart, 10);
      return m >= 1 && m <= 12 ? m : null;
    }
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(trimmed)) {
      const parts = trimmed.split(/[/-]/);
      const monthPart = parts[1] ?? "";
      const m = parseInt(monthPart, 10);
      return m >= 1 && m <= 12 ? m : null;
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return parsed.getMonth() + 1;
    return null;
  };

  const getSurname = (fullName: string): string => {
    const cleaned = fullName.replace(/^Late\s+/i, "").trim();
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    return tokens.length > 0 ? (tokens[tokens.length - 1] ?? "") : "";
  };

  // Dynamic Option Counts for Sub-Panels & Advanced Filters
  const prabhaagOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      const val = e.prabhaag?.trim();
      if (val) map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [electors]);

  const ganOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      const val = e.gan?.trim();
      if (val) map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [electors]);

  const partOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      if (e.partNo !== undefined && e.partNo !== null && !isNaN(e.partNo)) {
        const key = String(e.partNo);
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return Array.from(map.entries())
      .map(([partNo, count]) => ({ partNo, count }))
      .sort((a, b) => Number(a.partNo) - Number(b.partNo));
  }, [electors]);

  const karyakartaOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      const val = e.karyakartaName?.trim();
      if (val) map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [electors]);

  const boothOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      if (e.boothNumber) {
        const key = String(e.boothNumber);
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return Array.from(map.entries())
      .map(([boothNumber, count]) => ({ boothNumber, count }))
      .sort((a, b) => Number(a.boothNumber) - Number(b.boothNumber));
  }, [electors]);

  const surnameOptions = useMemo(() => {
    const map = new Map<string, number>();
    electors.forEach((e) => {
      const s = getSurname(e.fullName);
      if (s) map.set(s, (map.get(s) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([surname, count]) => ({ surname, count }))
      .sort((a, b) => b.count - a.count || a.surname.localeCompare(b.surname));
  }, [electors]);

  const masterCastes = getActiveNames("Caste / Social Category");
  const masterOccupations = getActiveNames("Primary Occupation");
  const masterSchemes = getActiveNames("Government Welfare Schemes");
  const masterQualifications = getActiveNames("Educational Qualification");

  const uniqueCastes = useMemo(() => {
    const s = new Set<string>([...masterCastes, "Agri", "Kunbi", "Koli"]);
    electors.forEach((e) => {
      if (e.caste?.trim()) s.add(e.caste.trim());
    });
    return Array.from(s);
  }, [electors, masterCastes]);

  const uniqueOccupations = useMemo(() => {
    const s = new Set<string>(masterOccupations);
    electors.forEach((e) => {
      if (e.occupation?.trim() && e.occupation !== "N/A") s.add(e.occupation.trim());
    });
    return Array.from(s);
  }, [electors, masterOccupations]);

  const uniqueColors = useMemo(() => {
    const s = new Set<string>(["Green", "Red", "Yellow", "Grey", "Blue", "Orange", "Purple", "Slate"]);
    electors.forEach((e) => {
      if (e.colorCode?.trim()) s.add(e.colorCode.trim());
    });
    return Array.from(s);
  }, [electors]);

  const uniqueSchemes = useMemo(() => {
    const s = new Set<string>(masterSchemes);
    electors.forEach((e) => {
      e.schemeBeneficiary?.forEach((sc) => {
        if (sc.trim()) s.add(sc.trim());
      });
    });
    return Array.from(s);
  }, [electors, masterSchemes]);

  const uniqueQualifications = useMemo(() => {
    const s = new Set<string>(masterQualifications);
    electors.forEach((e) => {
      if (e.qualification?.trim()) s.add(e.qualification.trim());
    });
    return Array.from(s);
  }, [electors, masterQualifications]);

  const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
  const BIRTH_MONTHS = [
    { id: "1", label: "Jan" },
    { id: "2", label: "Feb" },
    { id: "3", label: "Mar" },
    { id: "4", label: "Apr" },
    { id: "5", label: "May" },
    { id: "6", label: "Jun" },
    { id: "7", label: "Jul" },
    { id: "8", label: "Aug" },
    { id: "9", label: "Sep" },
    { id: "10", label: "Oct" },
    { id: "11", label: "Nov" },
    { id: "12", label: "Dec" },
  ];

  // Dynamic Counts Derived From Active Roll Dataset (Uses liveStats totals if DB exceeds loaded page)
  const cardCounts = useMemo(() => {
    const useLiveHeadline = Boolean(liveStats && liveStats.totalElectors > electors.length);
    const total = useLiveHeadline ? liveStats.totalElectors : electors.length;
    const voted = useLiveHeadline ? liveStats.votedCount : electors.filter((e) => e.hasVoted).length;
    return {
      total,
      male: useLiveHeadline ? liveStats.maleCount : electors.filter((e) => e.gender === "MALE").length,
      female: useLiveHeadline ? liveStats.femaleCount : electors.filter((e) => e.gender === "FEMALE").length,
      alphabets: 26,
      prabhaag: prabhaagOptions.length,
      gan: ganOptions.length,
      parts: partOptions.length,
      karyakarta: karyakartaOptions.length,
      booth: boothOptions.length,
      mobile: electors.filter((e) => Boolean(e.mobile && e.mobile.trim() !== "")).length,
      dob: electors.filter((e) => getBirthMonthNumber(e.dob) !== null).length,
      voted,
      non_voted: useLiveHeadline ? Math.max(0, total - voted) : electors.filter((e) => !e.hasVoted).length,
      visited: useLiveHeadline ? liveStats.visitedCount : electors.filter((e) => e.isVisited).length,
      favorites: electors.filter((e) => e.isFavorite).length,
      helped: electors.filter((e) => e.isHelped).length,
      address: electors.filter((e) => Boolean(e.newAddress && e.newAddress.trim() !== "")).length,
      outside: electors.filter((e) => e.isOutside).length,
      printed: electors.filter(
        (e) => e.voterSlipStatus === "PRINTED" || e.voterSlipStatus === "DELIVERED"
      ).length,
      deceased: electors.filter((e) => e.isDeceased).length,
      house: electors.filter((e) => Boolean(e.houseNo && e.houseNo.trim() !== "")).length,
      schemes: electors.filter((e) => Boolean(e.schemeBeneficiary && e.schemeBeneficiary.length > 0)).length,
    };
  }, [electors, liveStats, prabhaagOptions.length, ganOptions.length, partOptions.length, karyakartaOptions.length, boothOptions.length]);

  // 23 Quick Filter / Voter Statistic Cards (Mastermind Reference Spec + Live Counts)
  const quickFilterCards = [
    { id: "total", label: "Total Voters", subtitle: "Total registered voters", count: cardCounts.total.toLocaleString("en-IN"), icon: Users, badgeBg: "bg-blue-500", iconBg: "bg-blue-50 dark:bg-blue-950/50", iconColor: "text-blue-600 dark:text-blue-400", kind: "STATIC" as const },
    { id: "male", label: "Male", subtitle: "Male voters", count: cardCounts.male.toLocaleString("en-IN"), icon: User, badgeBg: "bg-blue-600", iconBg: "bg-indigo-50 dark:bg-indigo-950/50", iconColor: "text-indigo-600 dark:text-indigo-400", kind: "DIRECT" as const },
    { id: "female", label: "Female", subtitle: "Female voters", count: cardCounts.female.toLocaleString("en-IN"), icon: User, badgeBg: "bg-pink-500", iconBg: "bg-pink-50 dark:bg-pink-950/50", iconColor: "text-pink-600 dark:text-pink-400", kind: "DIRECT" as const },
    { id: "alphabets", label: "Alphabets", subtitle: "Filter by name alphabets A-Z", count: "26", icon: Hash, badgeBg: "bg-slate-500", iconBg: "bg-purple-50 dark:bg-purple-950/50", iconColor: "text-purple-600 dark:text-purple-400", kind: "SUBPANEL" as const },
    { id: "prabhaag", label: "Prabhaag", subtitle: "Filter by prabhaag", count: cardCounts.prabhaag.toLocaleString("en-IN"), icon: Building2, badgeBg: "bg-teal-500", iconBg: "bg-cyan-50 dark:bg-cyan-950/50", iconColor: "text-cyan-600 dark:text-cyan-400", kind: "SUBPANEL" as const },
    { id: "gan", label: "Gan", subtitle: "Filter by gan", count: cardCounts.gan.toLocaleString("en-IN"), icon: Users, badgeBg: "bg-amber-500", iconBg: "bg-amber-50 dark:bg-amber-950/50", iconColor: "text-amber-600 dark:text-amber-400", kind: "SUBPANEL" as const },
    { id: "parts", label: "Parts", subtitle: "Filter by electoral parts", count: cardCounts.parts.toLocaleString("en-IN"), icon: MapPin, badgeBg: "bg-stone-500", iconBg: "bg-blue-50 dark:bg-blue-950/50", iconColor: "text-blue-600 dark:text-blue-400", kind: "SUBPANEL" as const },
    { id: "karyakarta", label: "Karyakarta", subtitle: "Filter by karyakarta", count: cardCounts.karyakarta.toLocaleString("en-IN"), icon: UserCheck, badgeBg: "bg-indigo-500", iconBg: "bg-purple-50 dark:bg-purple-950/50", iconColor: "text-purple-600 dark:text-purple-400", kind: "SUBPANEL" as const },
    { id: "booth", label: "Booth No", subtitle: "Filter by booth number", count: cardCounts.booth.toLocaleString("en-IN"), icon: Building2, badgeBg: "bg-sky-500", iconBg: "bg-blue-50 dark:bg-blue-950/50", iconColor: "text-blue-600 dark:text-blue-400", kind: "SUBPANEL" as const },
    { id: "mobile", label: "With Mobile", subtitle: "Voters with mobile numbers", count: cardCounts.mobile.toLocaleString("en-IN"), icon: Phone, badgeBg: "bg-cyan-500", iconBg: "bg-cyan-50 dark:bg-cyan-950/50", iconColor: "text-cyan-600 dark:text-cyan-400", kind: "DIRECT" as const },
    { id: "dob", label: "DOB (Month)", subtitle: "Filter by birth months", count: cardCounts.dob.toLocaleString("en-IN"), icon: Calendar, badgeBg: "bg-red-600", iconBg: "bg-rose-50 dark:bg-rose-950/50", iconColor: "text-rose-600 dark:text-rose-400", kind: "SUBPANEL" as const },
    { id: "surname", label: "Surname", subtitle: "Filter by surnames", count: "", icon: User, badgeBg: "bg-neutral-500", iconBg: "bg-indigo-50 dark:bg-indigo-950/50", iconColor: "text-indigo-600 dark:text-indigo-400", kind: "SUBPANEL" as const },
    { id: "voted", label: "Voted", subtitle: "Voters who have voted", count: cardCounts.voted.toLocaleString("en-IN"), icon: CheckCircle2, badgeBg: "bg-emerald-500", iconBg: "bg-blue-50 dark:bg-blue-950/50", iconColor: "text-blue-600 dark:text-blue-400", kind: "DIRECT" as const },
    { id: "non_voted", label: "Non Voted", subtitle: "Voters who have NOT voted", count: cardCounts.non_voted.toLocaleString("en-IN"), icon: XCircle, badgeBg: "bg-rose-500", iconBg: "bg-rose-50 dark:bg-rose-950/50", iconColor: "text-rose-600 dark:text-rose-400", kind: "DIRECT" as const },
    { id: "visited", label: "Visited", subtitle: "Voters who have been visited", count: cardCounts.visited.toLocaleString("en-IN"), icon: Eye, badgeBg: "bg-indigo-500", iconBg: "bg-cyan-50 dark:bg-cyan-950/50", iconColor: "text-cyan-600 dark:text-cyan-400", kind: "DIRECT" as const },
    { id: "favorites", label: "Favorites", subtitle: "Favorite voters", count: cardCounts.favorites.toLocaleString("en-IN"), icon: Heart, badgeBg: "bg-red-500", iconBg: "bg-rose-50 dark:bg-rose-950/50", iconColor: "text-rose-600 dark:text-rose-400", kind: "DIRECT" as const },
    { id: "helped", label: "Helped", subtitle: "Voters who have been helped", count: cardCounts.helped.toLocaleString("en-IN"), icon: UserCheck, badgeBg: "bg-teal-500", iconBg: "bg-amber-50 dark:bg-amber-950/50", iconColor: "text-amber-600 dark:text-amber-400", kind: "DIRECT" as const },
    { id: "address", label: "Address", subtitle: "Voters with new address", count: cardCounts.address.toLocaleString("en-IN"), icon: Home, badgeBg: "bg-lime-500", iconBg: "bg-cyan-50 dark:bg-cyan-950/50", iconColor: "text-cyan-600 dark:text-cyan-400", kind: "DIRECT" as const },
    { id: "outside", label: "Outside", subtitle: "Voters outside constituency", count: cardCounts.outside.toLocaleString("en-IN"), icon: MapPin, badgeBg: "bg-orange-500", iconBg: "bg-amber-50 dark:bg-amber-950/50", iconColor: "text-amber-600 dark:text-amber-400", kind: "DIRECT" as const },
    { id: "printed", label: "Printed", subtitle: "Voters with printed cards", count: cardCounts.printed.toLocaleString("en-IN"), icon: Printer, badgeBg: "bg-purple-800", iconBg: "bg-purple-50 dark:bg-purple-950/50", iconColor: "text-purple-600 dark:text-purple-400", kind: "DIRECT" as const },
    { id: "deceased", label: "Deceased", subtitle: "Deceased voters", count: cardCounts.deceased.toLocaleString("en-IN"), icon: AlertCircle, badgeBg: "bg-gray-500", iconBg: "bg-slate-100 dark:bg-slate-800", iconColor: "text-slate-600 dark:text-slate-400", kind: "DIRECT" as const },
    { id: "house", label: "House No", subtitle: "Voters with house numbers", count: cardCounts.house.toLocaleString("en-IN"), icon: Hash, badgeBg: "bg-yellow-600", iconBg: "bg-amber-50 dark:bg-amber-950/50", iconColor: "text-amber-600 dark:text-amber-400", kind: "DIRECT" as const },
    { id: "schemes", label: "Schemes", subtitle: "Filter by government schemes", count: cardCounts.schemes.toLocaleString("en-IN"), icon: Gift, badgeBg: "bg-green-600", iconBg: "bg-blue-50 dark:bg-blue-950/50", iconColor: "text-blue-600 dark:text-blue-400", kind: "DIRECT" as const },
  ];

  // Distinct Filter Option Sets
  const uniqueConstituencies = useMemo(() => {
    const s = new Set<string>();
    electors.forEach((e) => {
      if (e.constituencyNo) s.add(e.constituencyNo);
    });
    return Array.from(s).sort();
  }, [electors]);

  const uniqueBooths = useMemo(() => {
    const s = new Set<number>();
    electors.forEach((e) => {
      if (e.boothNumber) s.add(e.boothNumber);
    });
    return Array.from(s).sort((a, b) => a - b);
  }, [electors]);

  const uniqueStations = useMemo(() => {
    const s = new Set<string>();
    electors.forEach((e) => {
      if (e.pollingStation) s.add(e.pollingStation);
    });
    return Array.from(s).sort();
  }, [electors]);

  const uniqueWards = useMemo(() => {
    const s = new Set<string>();
    electors.forEach((e) => {
      if (e.ward) s.add(e.ward);
      else if (e.prabhaag) s.add(e.prabhaag);
    });
    return Array.from(s).sort();
  }, [electors]);

  // Filter & Sort Electors (AND combination across all 23 Statistic Cards + Advanced Filters)
  const filteredElectors = useMemo(() => {
    const list = electors.filter((e) => {
      // 1. Legacy Single Quick Filter (Karyakarta mode only)
      if (portalMode !== "CANDIDATE") {
        if (activeQuickFilter === "male" && e.gender !== "MALE") return false;
        if (activeQuickFilter === "female" && e.gender !== "FEMALE") return false;
        if (activeQuickFilter === "mobile" && (!e.mobile || e.mobile.trim() === "")) return false;
        if (activeQuickFilter === "voted" && !e.hasVoted) return false;
        if (activeQuickFilter === "non_voted" && e.hasVoted) return false;
        if (activeQuickFilter === "visited" && !e.isVisited) return false;
        if (activeQuickFilter === "favorites" && !e.isFavorite) return false;
        if (activeQuickFilter === "helped" && !e.isHelped) return false;
        if (activeQuickFilter === "deceased" && !e.isDeceased) return false;
        if (activeQuickFilter === "outside" && !e.isOutside) return false;
        if (activeQuickFilter === "printed" && e.voterSlipStatus !== "PRINTED" && e.voterSlipStatus !== "DELIVERED") return false;
        if (activeQuickFilter === "schemes" && (!e.schemeBeneficiary || e.schemeBeneficiary.length === 0)) return false;
      }

      // 2. Global Search
      if (globalSearch.trim() !== "") {
        const q = globalSearch.toLowerCase().trim();
        const matchesName = e.fullName.toLowerCase().includes(q);
        const matchesHindi = e.hindiName?.toLowerCase().includes(q);
        const matchesRelative = e.relativeName.toLowerCase().includes(q);
        const matchesRelativeHindi = e.relativeHindiName?.toLowerCase().includes(q);
        const matchesEpic = e.epicNumber.toLowerCase().includes(q);
        const matchesPhone = e.mobile?.replace(/\s+/g, "").includes(q.replace(/\s+/g, ""));
        const matchesBooth = e.boothNumber.toString().includes(q);
        const matchesSr = e.serialNo.toString().includes(q);
        const matchesConstituency = e.constituencyNo.includes(q) || e.assemblySegment?.toLowerCase().includes(q);
        const matchesStation = e.pollingStation.toLowerCase().includes(q);
        const matchesWard = (e.ward || e.prabhaag || "").toLowerCase().includes(q);
        const matchesAddress = (e.houseNo || e.address || "").toLowerCase().includes(q);
        const matchesKaryakarta = (e.karyakartaName || "").toLowerCase().includes(q);

        if (
          !matchesName &&
          !matchesHindi &&
          !matchesRelative &&
          !matchesRelativeHindi &&
          !matchesEpic &&
          !matchesPhone &&
          !matchesBooth &&
          !matchesSr &&
          !matchesConstituency &&
          !matchesStation &&
          !matchesWard &&
          !matchesAddress &&
          !matchesKaryakarta
        ) {
          return false;
        }
      }

      // 3. Multi-Filter Card & Status Filters
      if (filters.deceased === "YES" && !e.isDeceased) return false;
      if (filters.deceased === "NO" && e.isDeceased) return false;
      if (filters.hasMobile === "YES" && (!e.mobile || e.mobile.trim() === "")) return false;
      if (filters.hasMobile === "NO" && e.mobile && e.mobile.trim() !== "") return false;
      if (filters.hasEmail === "YES" && (!e.email || e.email.trim() === "")) return false;
      if (filters.hasEmail === "NO" && e.email && e.email.trim() !== "") return false;
      if (filters.hasNewAddress === "YES" && (!e.newAddress || e.newAddress.trim() === "")) return false;
      if (filters.hasNewAddress === "NO" && e.newAddress && e.newAddress.trim() !== "") return false;
      if (filters.votedStatus === "VOTED" && !e.hasVoted) return false;
      if (filters.votedStatus === "NON_VOTED" && e.hasVoted) return false;
      if (filters.visited && !e.isVisited) return false;
      if (filters.favorites && !e.isFavorite) return false;
      if (filters.helped && !e.isHelped) return false;
      if (filters.outside && !e.isOutside) return false;
      if (filters.printed && e.voterSlipStatus !== "PRINTED" && e.voterSlipStatus !== "DELIVERED") return false;
      if (filters.hasHouseNo && (!e.houseNo || e.houseNo.trim() === "")) return false;
      if (filters.hasScheme && (!e.schemeBeneficiary || e.schemeBeneficiary.length === 0)) return false;

      // 4. Alphabet / Surname Sub-Filters
      if (filters.nameAlphabet && filters.nameAlphabet !== "ALL") {
        const cleanedName = e.fullName.replace(/^Late\s+/i, "").trim().toUpperCase();
        if (!cleanedName.startsWith(filters.nameAlphabet.toUpperCase())) return false;
      }
      if (filters.surname && filters.surname !== "ALL") {
        const s = getSurname(e.fullName).toLowerCase();
        if (s !== filters.surname.toLowerCase()) return false;
      }

      // 5. Geographical & Cadre Sub-Panel Multi-Selects
      if (filters.prabhaags.length > 0 && !filters.prabhaags.includes(e.prabhaag)) return false;
      if (filters.gans.length > 0 && !filters.gans.includes(e.gan)) return false;
      if (filters.parts.length > 0 && !filters.parts.includes(String(e.partNo))) return false;
      if (filters.booths.length > 0 && !filters.booths.includes(String(e.boothNumber))) return false;
      if (filters.hasKaryakarta && (!e.karyakartaName || e.karyakartaName.trim() === "")) return false;
      if (filters.karyakarta && (e.karyakartaName || "") !== filters.karyakarta) return false;

      // 6. DOB Month Sub-Filter
      if (filters.dobMonth) {
        const m = getBirthMonthNumber(e.dob);
        if (filters.dobMonth === "ALL") {
          if (m === null) return false;
        } else if (m !== Number(filters.dobMonth)) {
          return false;
        }
      }

      // 7. Personal Information
      if (filters.gender !== "ALL" && e.gender !== filters.gender) return false;
      if (filters.ageMin !== "") {
        const min = parseInt(filters.ageMin, 10);
        if (!isNaN(min) && e.age < min) return false;
      }
      if (filters.ageMax !== "") {
        const max = parseInt(filters.ageMax, 10);
        if (!isNaN(max) && e.age > max) return false;
      }
      if (filters.agePreset !== "ALL") {
        if (filters.agePreset === "18-25" && (e.age < 18 || e.age > 25)) return false;
        if (filters.agePreset === "26-40" && (e.age < 26 || e.age > 40)) return false;
        if (filters.agePreset === "41-60" && (e.age < 41 || e.age > 60)) return false;
        if (filters.agePreset === "60+" && e.age < 60) return false;
      }

      // 8. Name Filters
      if (filters.voterName.trim() !== "") {
        const nq = filters.voterName.toLowerCase().trim();
        const m1 = e.fullName.toLowerCase().includes(nq);
        const m2 = e.hindiName?.toLowerCase().includes(nq);
        const m3 = e.relativeName.toLowerCase().includes(nq);
        const m4 = e.relativeHindiName?.toLowerCase().includes(nq);
        if (!m1 && !m2 && !m3 && !m4) return false;
      }

      // 9. Location & Identity
      if (filters.constituencyNo !== "ALL" && e.constituencyNo !== filters.constituencyNo) return false;
      if (filters.boothNo !== "ALL" && e.boothNumber.toString() !== filters.boothNo) return false;
      if (filters.serialNo.trim() !== "" && !e.serialNo.toString().includes(filters.serialNo.trim())) return false;
      if (filters.houseNumber.trim() !== "") {
        const hq = filters.houseNumber.toLowerCase().trim();
        const mh = e.houseNo.toLowerCase().includes(hq) || e.address.toLowerCase().includes(hq);
        if (!mh) return false;
      }
      if (filters.epicNumber.trim() !== "" && !e.epicNumber.toLowerCase().includes(filters.epicNumber.toLowerCase().trim())) return false;
      if (filters.boothStation !== "ALL" && e.pollingStation !== filters.boothStation) return false;
      if (filters.ward !== "ALL" && (e.ward || e.prabhaag || "") !== filters.ward) return false;

      // 10. Cast, Occupation, Color, Scheme, Qualification, Blood Group
      if (filters.caste !== "ALL" && (e.caste || "") !== filters.caste) return false;
      if (filters.occupation !== "ALL" && (e.occupation || "") !== filters.occupation) return false;
      if (filters.colorCode !== "ALL" && (e.colorCode || "") !== filters.colorCode) return false;
      if (filters.scheme !== "ALL" && !(e.schemeBeneficiary || []).includes(filters.scheme)) return false;
      if (filters.qualification !== "ALL" && (e.qualification || "") !== filters.qualification) return false;
      if (filters.bloodGroup !== "ALL" && (e.bloodGroup || "") !== filters.bloodGroup) return false;

      // 11. Community Groups
      if (filters.communityGroups.length > 0) {
        const allocs = getAllocationsForElector(e.id || e.voterCode);
        const st = getElectorCommunityStatus(e.id || e.voterCode);
        const hasMatch = filters.communityGroups.some((gid) => {
          if (gid === "NOT_ASSOCIATED") return st === "NOT_ASSOCIATED";
          if (gid === "NOT_DISCLOSED") return st === "NOT_DISCLOSED";
          return allocs.some((a) => a.category === gid);
        });
        if (!hasMatch) return false;
      }

      return true;
    });

    if (filters.surname === "ALL") {
      return [...list].sort((a, b) => getSurname(a.fullName).localeCompare(getSurname(b.fullName)));
    }
    if (filters.nameAlphabet) {
      return [...list].sort((a, b) =>
        a.fullName.replace(/^Late\s+/i, "").localeCompare(b.fullName.replace(/^Late\s+/i, ""))
      );
    }
    return list;
  }, [electors, portalMode, activeQuickFilter, globalSearch, filters]);

  // Total pages and Paginated Slice
  const totalPages = Math.ceil(filteredElectors.length / rowsPerPage) || 1;
  const paginatedElectors = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredElectors.slice(start, start + rowsPerPage);
  }, [filteredElectors, currentPage, rowsPerPage]);

  // Active Filter Chips List (Matching Reference + Dismissible Individually)
  const activeChips = useMemo(() => {
    const chips: { id: string; category: string; label: string; value: string; onClear: () => void }[] = [];

    if (portalMode !== "CANDIDATE" && globalSearch.trim() !== "") {
      chips.push({
        id: "globalSearch",
        category: "Search",
        label: "Global Search",
        value: `"${globalSearch}"`,
        onClear: () => setGlobalSearch(""),
      });
    }

    if (filters.gender !== "ALL") {
      chips.push({
        id: "gender",
        category: "Demographics",
        label: "Gender",
        value: filters.gender === "MALE" ? "Male" : filters.gender === "FEMALE" ? "Female" : filters.gender,
        onClear: () => setFilters((prev) => ({ ...prev, gender: "ALL" })),
      });
    }

    if (filters.nameAlphabet) {
      chips.push({
        id: "nameAlphabet",
        category: "Alphabet",
        label: filters.nameAlphabet === "ALL" ? "Names" : "Names starting",
        value: filters.nameAlphabet === "ALL" ? "A-Z" : filters.nameAlphabet,
        onClear: () => setFilters((prev) => ({ ...prev, nameAlphabet: "" })),
      });
    }

    filters.prabhaags.forEach((p) => {
      chips.push({
        id: `prabhaag_${p}`,
        category: "Location",
        label: "Prabhaag",
        value: p,
        onClear: () =>
          setFilters((prev) => ({ ...prev, prabhaags: prev.prabhaags.filter((x) => x !== p) })),
      });
    });

    filters.gans.forEach((g) => {
      chips.push({
        id: `gan_${g}`,
        category: "Location",
        label: "Gan",
        value: g,
        onClear: () => setFilters((prev) => ({ ...prev, gans: prev.gans.filter((x) => x !== g) })),
      });
    });

    filters.parts.forEach((pt) => {
      chips.push({
        id: `part_${pt}`,
        category: "Location",
        label: "Part",
        value: pt,
        onClear: () =>
          setFilters((prev) => ({ ...prev, parts: prev.parts.filter((x) => x !== pt) })),
      });
    });

    if (filters.hasKaryakarta) {
      chips.push({
        id: "hasKaryakarta",
        category: "Cadre",
        label: "hasKaryakarta",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, hasKaryakarta: false })),
      });
    }

    if (filters.karyakarta) {
      chips.push({
        id: "karyakarta",
        category: "Cadre",
        label: "Karyakarta",
        value: filters.karyakarta,
        onClear: () => setFilters((prev) => ({ ...prev, karyakarta: "" })),
      });
    }

    filters.booths.forEach((b) => {
      chips.push({
        id: `booths_${b}`,
        category: "Location",
        label: "Booth",
        value: `#${b}`,
        onClear: () =>
          setFilters((prev) => ({ ...prev, booths: prev.booths.filter((x) => x !== b) })),
      });
    });

    if (filters.dobMonth) {
      const mObj = BIRTH_MONTHS.find((bm) => bm.id === filters.dobMonth);
      chips.push({
        id: "dobMonth",
        category: "DOB",
        label: filters.dobMonth === "ALL" ? "dob" : "Birth Month",
        value: filters.dobMonth === "ALL" ? "true" : mObj?.label || filters.dobMonth,
        onClear: () => setFilters((prev) => ({ ...prev, dobMonth: "" })),
      });
    }

    if (filters.surname) {
      chips.push({
        id: "surname",
        category: "Name",
        label: "Surname",
        value: filters.surname === "ALL" ? "ALL" : `"${filters.surname}"`,
        onClear: () => setFilters((prev) => ({ ...prev, surname: "" })),
      });
    }

    if (filters.votedStatus !== "ALL") {
      chips.push({
        id: "votedStatus",
        category: "Status",
        label: filters.votedStatus === "VOTED" ? "Voted" : "Non Voted",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, votedStatus: "ALL" })),
      });
    }

    if (filters.visited) {
      chips.push({
        id: "visited",
        category: "Status",
        label: "Visited",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, visited: false })),
      });
    }

    if (filters.favorites) {
      chips.push({
        id: "favorites",
        category: "Status",
        label: "Favorite",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, favorites: false })),
      });
    }

    if (filters.helped) {
      chips.push({
        id: "helped",
        category: "Status",
        label: "Helped",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, helped: false })),
      });
    }

    if (filters.outside) {
      chips.push({
        id: "outside",
        category: "Location",
        label: "Outside Constituency",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, outside: false })),
      });
    }

    if (filters.printed) {
      chips.push({
        id: "printed",
        category: "Slip",
        label: "Printed Cards",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, printed: false })),
      });
    }

    if (filters.hasHouseNo) {
      chips.push({
        id: "hasHouseNo",
        category: "Location",
        label: "House No",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, hasHouseNo: false })),
      });
    }

    if (filters.hasScheme) {
      chips.push({
        id: "hasScheme",
        category: "Schemes",
        label: "Scheme",
        value: "true",
        onClear: () => setFilters((prev) => ({ ...prev, hasScheme: false })),
      });
    }

    if (filters.deceased !== "ALL") {
      chips.push({
        id: "deceased",
        category: "Record Status",
        label: "Deceased",
        value: filters.deceased === "YES" ? "Yes" : "No",
        onClear: () => setFilters((prev) => ({ ...prev, deceased: "ALL" })),
      });
    }

    if (filters.hasMobile !== "ALL") {
      chips.push({
        id: "hasMobile",
        category: "Record Status",
        label: "Has Mobile",
        value: filters.hasMobile === "YES" ? "Yes" : "No",
        onClear: () => setFilters((prev) => ({ ...prev, hasMobile: "ALL" })),
      });
    }

    if (filters.hasEmail !== "ALL") {
      chips.push({
        id: "hasEmail",
        category: "Record Status",
        label: "Has Email",
        value: filters.hasEmail === "YES" ? "Yes" : "No",
        onClear: () => setFilters((prev) => ({ ...prev, hasEmail: "ALL" })),
      });
    }

    if (filters.hasNewAddress !== "ALL") {
      chips.push({
        id: "hasNewAddress",
        category: "Record Status",
        label: "Has New Address",
        value: filters.hasNewAddress === "YES" ? "Yes" : "No",
        onClear: () => setFilters((prev) => ({ ...prev, hasNewAddress: "ALL" })),
      });
    }

    if (filters.ageMin !== "" || filters.ageMax !== "") {
      chips.push({
        id: "ageBounds",
        category: "Demographics",
        label: "Age",
        value: `${filters.ageMin || "18"} - ${filters.ageMax || "120"}`,
        onClear: () => setFilters((prev) => ({ ...prev, ageMin: "", ageMax: "" })),
      });
    }

    if (filters.agePreset !== "ALL") {
      chips.push({
        id: "agePreset",
        category: "Demographics",
        label: "Age Group",
        value: filters.agePreset,
        onClear: () => setFilters((prev) => ({ ...prev, agePreset: "ALL" })),
      });
    }

    if (filters.voterName.trim() !== "") {
      chips.push({
        id: "voterName",
        category: "Name",
        label: "Voter Name",
        value: `"${filters.voterName}"`,
        onClear: () => setFilters((prev) => ({ ...prev, voterName: "" })),
      });
    }

    if (filters.boothNo !== "ALL") {
      chips.push({
        id: "boothNo",
        category: "Location",
        label: "Booth",
        value: `#${filters.boothNo}`,
        onClear: () => setFilters((prev) => ({ ...prev, boothNo: "ALL" })),
      });
    }

    if (filters.serialNo.trim() !== "") {
      chips.push({
        id: "serialNo",
        category: "Location",
        label: "Sr. No.",
        value: filters.serialNo,
        onClear: () => setFilters((prev) => ({ ...prev, serialNo: "" })),
      });
    }

    if (filters.houseNumber.trim() !== "") {
      chips.push({
        id: "houseNumber",
        category: "Location",
        label: "House No.",
        value: `"${filters.houseNumber}"`,
        onClear: () => setFilters((prev) => ({ ...prev, houseNumber: "" })),
      });
    }

    if (filters.epicNumber.trim() !== "") {
      chips.push({
        id: "epicNumber",
        category: "Identity",
        label: "EPIC ID",
        value: filters.epicNumber.toUpperCase(),
        onClear: () => setFilters((prev) => ({ ...prev, epicNumber: "" })),
      });
    }

    if (filters.caste !== "ALL") {
      chips.push({
        id: "caste",
        category: "Demographics",
        label: "Caste",
        value: filters.caste,
        onClear: () => setFilters((prev) => ({ ...prev, caste: "ALL" })),
      });
    }

    if (filters.occupation !== "ALL") {
      chips.push({
        id: "occupation",
        category: "Demographics",
        label: "Occupation",
        value: filters.occupation,
        onClear: () => setFilters((prev) => ({ ...prev, occupation: "ALL" })),
      });
    }

    if (filters.colorCode !== "ALL") {
      chips.push({
        id: "colorCode",
        category: "Tag",
        label: "Color",
        value: filters.colorCode,
        onClear: () => setFilters((prev) => ({ ...prev, colorCode: "ALL" })),
      });
    }

    if (filters.scheme !== "ALL") {
      chips.push({
        id: "scheme",
        category: "Schemes",
        label: "Scheme",
        value: filters.scheme,
        onClear: () => setFilters((prev) => ({ ...prev, scheme: "ALL" })),
      });
    }

    if (filters.qualification !== "ALL") {
      chips.push({
        id: "qualification",
        category: "Education",
        label: "Qualification",
        value: filters.qualification,
        onClear: () => setFilters((prev) => ({ ...prev, qualification: "ALL" })),
      });
    }

    if (filters.bloodGroup !== "ALL") {
      chips.push({
        id: "bloodGroup",
        category: "Health",
        label: "Blood Group",
        value: filters.bloodGroup,
        onClear: () => setFilters((prev) => ({ ...prev, bloodGroup: "ALL" })),
      });
    }

    filters.communityGroups.forEach((gid) => {
      const g = COMMUNITY_GROUPS.find((cg) => cg.id === gid);
      chips.push({
        id: `comm_${gid}`,
        category: "Community Groups",
        label: "Group",
        value: g?.shortLabel || gid,
        onClear: () => handleToggleCommunityGroup(gid),
      });
    });

    return chips;
  }, [filters, globalSearch, portalMode]);

  const activeFiltersCount = activeChips.length;

  // Candidate 23-Card Helpers (Direct Toggle & Simultaneous Sub-Panels)
  const toggleSubPanel = (panelId: string) => {
    setOpenSubPanels((prev) =>
      prev.includes(panelId) ? prev.filter((id) => id !== panelId) : [...prev, panelId]
    );
  };

  const isCardActive = (cardId: string): boolean => {
    if (portalMode !== "CANDIDATE") return activeQuickFilter === cardId;
    switch (cardId) {
      case "male":
        return filters.gender === "MALE";
      case "female":
        return filters.gender === "FEMALE";
      case "alphabets":
        return Boolean(filters.nameAlphabet) || openSubPanels.includes("alphabets");
      case "prabhaag":
        return filters.prabhaags.length > 0 || openSubPanels.includes("prabhaag");
      case "gan":
        return filters.gans.length > 0 || openSubPanels.includes("gan");
      case "parts":
        return filters.parts.length > 0 || openSubPanels.includes("parts");
      case "karyakarta":
        return filters.hasKaryakarta || Boolean(filters.karyakarta) || openSubPanels.includes("karyakarta");
      case "booth":
        return filters.booths.length > 0 || openSubPanels.includes("booth");
      case "mobile":
        return filters.hasMobile === "YES";
      case "dob":
        return Boolean(filters.dobMonth) || openSubPanels.includes("dob");
      case "surname":
        return Boolean(filters.surname) || openSubPanels.includes("surname");
      case "voted":
        return filters.votedStatus === "VOTED";
      case "non_voted":
        return filters.votedStatus === "NON_VOTED";
      case "visited":
        return filters.visited;
      case "favorites":
        return filters.favorites;
      case "helped":
        return filters.helped;
      case "address":
        return filters.hasNewAddress === "YES";
      case "outside":
        return filters.outside;
      case "printed":
        return filters.printed;
      case "deceased":
        return filters.deceased === "YES";
      case "house":
        return filters.hasHouseNo;
      case "schemes":
        return filters.hasScheme;
      default:
        return false;
    }
  };

  const handleCandidateCardClick = (cardId: string) => {
    if (cardId === "total") return; // Non-clickable display metric per reference
    if (["alphabets", "prabhaag", "gan", "parts", "karyakarta", "booth", "dob", "surname"].includes(cardId)) {
      toggleSubPanel(cardId);
      setActiveSubDropdown(null);
      return;
    }

    setCurrentPage(1);
    setFilters((prev) => {
      switch (cardId) {
        case "male":
          return { ...prev, gender: prev.gender === "MALE" ? "ALL" : "MALE" };
        case "female":
          return { ...prev, gender: prev.gender === "FEMALE" ? "ALL" : "FEMALE" };
        case "mobile":
          return { ...prev, hasMobile: prev.hasMobile === "YES" ? "ALL" : "YES" };
        case "voted":
          return { ...prev, votedStatus: prev.votedStatus === "VOTED" ? "ALL" : "VOTED" };
        case "non_voted":
          return { ...prev, votedStatus: prev.votedStatus === "NON_VOTED" ? "ALL" : "NON_VOTED" };
        case "visited":
          return { ...prev, visited: !prev.visited };
        case "favorites":
          return { ...prev, favorites: !prev.favorites };
        case "helped":
          return { ...prev, helped: !prev.helped };
        case "address":
          return { ...prev, hasNewAddress: prev.hasNewAddress === "YES" ? "ALL" : "YES" };
        case "outside":
          return { ...prev, outside: !prev.outside };
        case "printed":
          return { ...prev, printed: !prev.printed };
        case "deceased":
          return { ...prev, deceased: prev.deceased === "YES" ? "ALL" : "YES" };
        case "house":
          return { ...prev, hasHouseNo: !prev.hasHouseNo };
        case "schemes":
          return { ...prev, hasScheme: !prev.hasScheme };
        default:
          return prev;
      }
    });
  };

  // Render continuous profile if an elector is selected
  if (selectedVoter) {
    return (
      <ContinuousVoterProfileView
        voter={selectedVoter}
        portalMode={portalMode}
        onBack={() => {
          setSelectedVoter(null);
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
          }
        }}
        communityAllocations={getAllocationsForElector(selectedVoter.id || selectedVoter.voterCode)}
        electorStatus={getElectorCommunityStatus(selectedVoter.id || selectedVoter.voterCode)}
        isElectionActive={isElectionDayActive}
        onToggleTurnout={handleToggleTurnout}
        onToggleElectionActive={() => setIsElectionDayActive((prev) => !prev)}
        onVoterUpdated={(updated) => {
          setElectors((prev) =>
            prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row))
          );
          setSelectedVoter((prev) =>
            prev && prev.id === updated.id ? { ...prev, ...updated } : prev
          );
        }}
      />
    );
  }

  return (
    <div className="space-y-4 pb-12 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* ===================================================================== */}
      {/* HEADER SECTION (Breadcrumb, Title, KPI, Actions)                      */}
      {/* ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded uppercase tracking-wider border border-blue-200 dark:border-blue-900/40">
              {portalMode === "KARYAKARTA" ? "Field Cadre Operations" : "Voter Intelligence"}
            </span>
            <span className="text-slate-400 text-xs">/</span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {portalMode === "KARYAKARTA" ? "Search Voter" : "Total Voters"}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {portalMode === "KARYAKARTA" ? "Search Voter Roll (मतदार यादी शोध)" : "Total Voters"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {portalMode === "KARYAKARTA"
              ? `Instant search across name, Marathi spelling, EPIC, mobile number, or house number. Scoped to Booths: ${assignedBooths?.join(", ") || "101, 102"}`
              : "Electoral roll records with multi-attribute filtering, polling station locators, and unified profiles."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Refresh Button */}
          <button
            onClick={handleSyncRoll}
            className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs border border-slate-200 dark:border-slate-800 transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Refresh</span>
          </button>

          {/* Send SMS Button */}
          <button
            onClick={() => setIsSmsModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs border border-slate-200 dark:border-slate-800 transition-colors shadow-xs cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Send SMS</span>
          </button>

          {/* Export CSV Button */}
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs border border-slate-200 dark:border-slate-800 transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Export CSV</span>
          </button>

          {/* Add Voter Button */}
          <button
            onClick={() => setIsAddVoterOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2563EB] hover:bg-blue-700 active:scale-95 text-white font-bold rounded-xl text-xs transition-all shadow-xs cursor-pointer"
          >
            <span>+ Add Voter</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ACTIVE ELECTION DAY TURNOUT WINDOW BANNER                             */}
      {/* ===================================================================== */}
      <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-all ${
        isElectionDayActive
          ? "bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border-emerald-200 dark:border-emerald-800/80"
          : "bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
      }`}>
        <div className="flex items-center gap-3">
          <span className={`w-3 h-3 rounded-full shrink-0 ${isElectionDayActive ? "bg-emerald-500 animate-ping" : "bg-slate-400"}`} />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-900 dark:text-white">
                {isElectionDayActive ? "Active Election Day Polling Turnout Window" : "Election Concluded • Polling Stations Closed"}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                isElectionDayActive
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400"
              }`}>
                {isElectionDayActive ? "POLLS ACTIVE (07:00 AM - 06:00 PM)" : "READ-ONLY ARCHIVE"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isElectionDayActive
                ? "Real-time voter turnout recording enabled across all booths. Open any central voter profile to verify & toggle turnout status."
                : "Polling has ended. Central voter profile turnout controls are locked in read-only audit mode."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsElectionDayActive((prev) => !prev);
              showToast("info", "Election Mode Switched", !isElectionDayActive ? "Election day mode activated: Polling window opened." : "Election concluded mode: Polling window closed.");
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            {isElectionDayActive ? "Simulate: Close Polls" : "Simulate: Open Polls"}
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: VOTER STATISTICS (23 INTERACTIVE CARDS + SUB-PANELS)       */}
      {/* ===================================================================== */}
      {portalMode === "CANDIDATE" ? (
        <div className="space-y-3">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  Voter Statistics
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click on any statistic to filter voters
                </p>
              </div>
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="text-xs text-[#F98800] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Clear All Filters ({activeChips.length})</span>
                </button>
              )}
            </div>

            {/* 23 Statistic Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 sm:gap-3">
              {quickFilterCards.map((card) => {
                const Icon = card.icon;
                const isStatic = card.kind === "STATIC";
                const isActive = isCardActive(card.id);

                if (isStatic) {
                  return (
                    <div
                      key={card.id}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 shadow-xs flex flex-col justify-between min-h-[108px]"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                          {card.label}
                        </span>
                        <span className={`p-1.5 rounded-full ${card.badgeBg} text-white shrink-0 shadow-2xs`}>
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div className="mt-2">
                        <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums tracking-tight leading-tight">
                          {card.count}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                          {card.subtitle}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleCandidateCardClick(card.id)}
                    className={`group rounded-xl border p-3 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between min-h-[108px] ${
                      isActive
                        ? "ring-2 ring-[#F98800] bg-[#F98800]/5 dark:bg-[#F98800]/10 border-[#F98800] shadow-sm"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-[#F98800]/40 hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                        {card.label}
                      </span>
                      <span className={`p-1.5 rounded-full ${card.badgeBg} text-white shrink-0 shadow-2xs group-hover:scale-105 transition-transform`}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                    </div>

                    <div className="w-full mt-1.5">
                      {card.count !== "" && (
                        <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums tracking-tight leading-tight">
                          {card.count}
                        </div>
                      )}
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {card.subtitle}
                      </p>
                      <span
                        className={`inline-block mt-2 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isActive
                            ? "bg-[#F98800] text-white border-[#F98800]"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        {isActive ? "Active Filter" : "Click to Filter"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expandable Sub-Panels for Interactive Cards */}
          {/* 1. Alphabets Sub-Panel */}
          {openSubPanels.includes("alphabets") && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Filter by Name Starting With:
                  </span>
                  {filters.nameAlphabet && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F98800]/10 text-[#F98800] border border-[#F98800]/30">
                      {filters.nameAlphabet === "ALL" ? "All Alphabets (A-Z)" : `Letter: ${filters.nameAlphabet}`}
                    </span>
                  )}
                </div>
                {filters.nameAlphabet && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, nameAlphabet: "" }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    {filters.nameAlphabet === "ALL" ? "Clear Sort" : "Clear Filter"}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFilters((prev) => ({
                      ...prev,
                      nameAlphabet: prev.nameAlphabet === "ALL" ? "" : "ALL",
                    }));
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    filters.nameAlphabet === "ALL"
                      ? "bg-[#F98800] text-white border-[#F98800]"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#F98800]"
                  }`}
                >
                  ALL
                </button>
                {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({
                        ...prev,
                        nameAlphabet: prev.nameAlphabet === letter ? "" : letter,
                      }));
                      setCurrentPage(1);
                    }}
                    className={`w-7 h-7 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      filters.nameAlphabet === letter
                        ? "bg-[#F98800] text-white border-[#F98800]"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#F98800]"
                    }`}
                  >
                    {letter}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {filters.nameAlphabet === "ALL"
                  ? "Showing all voters sorted alphabetically (A-Z)"
                  : filters.nameAlphabet
                  ? `Showing voters whose names start with ${filters.nameAlphabet}`
                  : "Click a letter to filter, or click ALL to sort all voters A-Z"}
              </p>
            </div>
          )}

          {/* 2. Prabhaag Sub-Panel (Teal-Tinted Multi-Select) */}
          {openSubPanels.includes("prabhaag") && (
            <div className="bg-teal-50/60 dark:bg-teal-950/20 rounded-xl border border-teal-200 dark:border-teal-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
                    Filter by Prabhaag:
                  </span>
                  {filters.prabhaags.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-600 text-white">
                      {filters.prabhaags.length} prabhaag(s) selected
                    </span>
                  )}
                </div>
                {filters.prabhaags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, prabhaags: [] }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="relative max-w-md">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSubDropdown((d) => (d === "prabhaag" ? null : "prabhaag"))
                  }
                  className="w-full flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 rounded-lg text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span className="truncate">
                    {filters.prabhaags.length > 0
                      ? filters.prabhaags.join(", ")
                      : "Select prabhaags to filter..."}
                  </span>
                  <ChevronDown className="w-4 h-4 text-teal-600 shrink-0" />
                </button>
                {activeSubDropdown === "prabhaag" && (
                  <div className="absolute left-0 right-0 mt-1 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-2">
                    <input
                      type="text"
                      placeholder="Search prabhaags..."
                      value={subPanelSearch.prabhaag}
                      onChange={(e) =>
                        setSubPanelSearch((p) => ({ ...p, prabhaag: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {prabhaagOptions
                        .filter((o) =>
                          o.name.toLowerCase().includes(subPanelSearch.prabhaag.toLowerCase())
                        )
                        .map((o) => {
                          const checked = filters.prabhaags.includes(o.name);
                          return (
                            <label
                              key={o.name}
                              className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setFilters((prev) => ({
                                      ...prev,
                                      prabhaags: checked
                                        ? prev.prabhaags.filter((x) => x !== o.name)
                                        : [...prev.prabhaags, o.name],
                                    }));
                                    setCurrentPage(1);
                                  }}
                                  className="rounded text-teal-600"
                                />
                                <span className="font-medium">{o.name}</span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {o.count} voters
                              </span>
                            </label>
                          );
                        })}
                      {prabhaagOptions.filter((o) =>
                        o.name.toLowerCase().includes(subPanelSearch.prabhaag.toLowerCase())
                      ).length === 0 && (
                        <p className="text-center py-3 text-xs text-slate-400">No options found</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Gan Sub-Panel (Amber-Tinted Multi-Select) */}
          {openSubPanels.includes("gan") && (
            <div className="bg-amber-50/60 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    Filter by Gan:
                  </span>
                  {filters.gans.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-600 text-white">
                      {filters.gans.length} gan(s) selected
                    </span>
                  )}
                </div>
                {filters.gans.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, gans: [] }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="relative max-w-md">
                <button
                  type="button"
                  onClick={() => setActiveSubDropdown((d) => (d === "gan" ? null : "gan"))}
                  className="w-full flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span className="truncate">
                    {filters.gans.length > 0 ? filters.gans.join(", ") : "Select gans to filter..."}
                  </span>
                  <ChevronDown className="w-4 h-4 text-amber-600 shrink-0" />
                </button>
                {activeSubDropdown === "gan" && (
                  <div className="absolute left-0 right-0 mt-1 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-2">
                    <input
                      type="text"
                      placeholder="Search gans..."
                      value={subPanelSearch.gan}
                      onChange={(e) =>
                        setSubPanelSearch((p) => ({ ...p, gan: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {ganOptions
                        .filter((o) =>
                          o.name.toLowerCase().includes(subPanelSearch.gan.toLowerCase())
                        )
                        .map((o) => {
                          const checked = filters.gans.includes(o.name);
                          return (
                            <label
                              key={o.name}
                              className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setFilters((prev) => ({
                                      ...prev,
                                      gans: checked
                                        ? prev.gans.filter((x) => x !== o.name)
                                        : [...prev.gans, o.name],
                                    }));
                                    setCurrentPage(1);
                                  }}
                                  className="rounded text-amber-600"
                                />
                                <span className="font-medium">{o.name}</span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {o.count} voters
                              </span>
                            </label>
                          );
                        })}
                      {ganOptions.filter((o) =>
                        o.name.toLowerCase().includes(subPanelSearch.gan.toLowerCase())
                      ).length === 0 && (
                        <p className="text-center py-3 text-xs text-slate-400">No options found</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. Electoral Parts Sub-Panel */}
          {openSubPanels.includes("parts") && (
            <div className="bg-stone-50 dark:bg-slate-900 rounded-xl border border-stone-200 dark:border-slate-800 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Filter by Electoral Parts:
                  </span>
                  {filters.parts.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-700 text-white">
                      {filters.parts.length} part(s) selected
                    </span>
                  )}
                </div>
                {filters.parts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, parts: [] }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="relative max-w-md">
                <button
                  type="button"
                  onClick={() => setActiveSubDropdown((d) => (d === "parts" ? null : "parts"))}
                  className="w-full flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <span className="truncate">
                    {filters.parts.length > 0
                      ? filters.parts.map((pt) => `Part ${pt}`).join(", ")
                      : "Select parts to filter..."}
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                </button>
                {activeSubDropdown === "parts" && (
                  <div className="absolute left-0 right-0 mt-1 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-2">
                    <input
                      type="text"
                      placeholder="Search..."
                      value={subPanelSearch.parts}
                      onChange={(e) =>
                        setSubPanelSearch((p) => ({ ...p, parts: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                    />
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {partOptions
                        .filter((o) =>
                          `Part ${o.partNo}`.toLowerCase().includes(subPanelSearch.parts.toLowerCase())
                        )
                        .map((o) => {
                          const checked = filters.parts.includes(o.partNo);
                          return (
                            <label
                              key={o.partNo}
                              className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-xs cursor-pointer"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setFilters((prev) => ({
                                      ...prev,
                                      parts: checked
                                        ? prev.parts.filter((x) => x !== o.partNo)
                                        : [...prev.parts, o.partNo],
                                    }));
                                    setCurrentPage(1);
                                  }}
                                  className="rounded text-[#F98800]"
                                />
                                <span className="font-medium">Part {o.partNo}</span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {o.count} voters
                              </span>
                            </label>
                          );
                        })}
                    </div>
                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">{filters.parts.length} selected</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({ ...prev, parts: [] }));
                          setCurrentPage(1);
                        }}
                        className="font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. Karyakarta Sub-Panel */}
          {openSubPanels.includes("karyakarta") && (
            <div className="bg-indigo-50/50 dark:bg-indigo-950/20 rounded-xl border border-indigo-200 dark:border-indigo-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                  Filter by Karyakarta:
                </span>
                {(filters.hasKaryakarta || filters.karyakarta) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, hasKaryakarta: false, karyakarta: "" }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFilters((prev) => ({ ...prev, hasKaryakarta: !prev.hasKaryakarta }));
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filters.hasKaryakarta
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50"
                  }`}
                >
                  {filters.hasKaryakarta ? "All with Karyakarta ✓" : "Show all voters with Karyakarta"}
                </button>

                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    Or select a specific karyakarta:
                  </span>
                  <select
                    value={filters.karyakarta}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, karyakarta: e.target.value }));
                      setCurrentPage(1);
                    }}
                    className="flex-1 px-2.5 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    <option value="">Select karyakarta to filter...</option>
                    {karyakartaOptions.map((k) => (
                      <option key={k.name} value={k.name}>
                        {k.name} ({k.count})
                      </option>
                    ))}
                  </select>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  Total Karyakartas: {karyakartaOptions.length}
                </span>
              </div>
            </div>
          )}

          {/* 6. Booth No Sub-Panel */}
          {openSubPanels.includes("booth") && (
            <div className="bg-sky-50/50 dark:bg-sky-950/20 rounded-xl border border-sky-200 dark:border-sky-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-sky-950 dark:text-sky-200">
                  Booth No Filter
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={handleSyncRoll}
                    className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 font-semibold text-sky-700 dark:text-sky-300 cursor-pointer"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={boothOptions.length === 0}
                    onClick={() => {
                      setFilters((prev) => ({
                        ...prev,
                        booths: boothOptions.map((b) => b.boothNumber),
                      }));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 rounded bg-sky-600 text-white font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Select All ({boothOptions.length})
                  </button>
                  <button
                    type="button"
                    disabled={filters.booths.length === 0}
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, booths: [] }));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Deselect All
                  </button>
                  <span className="text-slate-500 font-semibold">
                    Total: {boothOptions.length} booths
                  </span>
                </div>
              </div>
              <input
                type="text"
                placeholder="Search booth number..."
                value={subPanelSearch.booth}
                onChange={(e) =>
                  setSubPanelSearch((p) => ({ ...p, booth: e.target.value }))
                }
                className="w-full max-w-sm px-3 py-1.5 bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 rounded-lg text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {boothOptions
                  .filter((b) =>
                    b.boothNumber.toLowerCase().includes(subPanelSearch.booth.toLowerCase())
                  )
                  .map((b) => {
                    const selected = filters.booths.includes(b.boothNumber);
                    return (
                      <button
                        key={b.boothNumber}
                        type="button"
                        onClick={() => {
                          setFilters((prev) => ({
                            ...prev,
                            booths: selected
                              ? prev.booths.filter((x) => x !== b.boothNumber)
                              : [...prev.booths, b.boothNumber],
                          }));
                          setCurrentPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          selected
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-sky-200 dark:border-sky-800 hover:border-sky-400"
                        }`}
                      >
                        Booth #{b.boothNumber} ({b.count})
                      </button>
                    );
                  })}
                {boothOptions.length === 0 && (
                  <p className="text-xs text-slate-400">No booth numbers found</p>
                )}
              </div>
            </div>
          )}

          {/* 7. DOB (Birth Month) Sub-Panel */}
          {openSubPanels.includes("dob") && (
            <div className="bg-rose-50/40 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-rose-950 dark:text-rose-200">
                    Filter by Birth Month:
                  </span>
                  {filters.dobMonth && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                      {filters.dobMonth === "ALL"
                        ? "Has DOB"
                        : `Month: ${
                            BIRTH_MONTHS.find((bm) => bm.id === filters.dobMonth)?.label ||
                            filters.dobMonth
                          }`}
                    </span>
                  )}
                </div>
                {filters.dobMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, dobMonth: "" }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFilters((prev) => ({
                      ...prev,
                      dobMonth: prev.dobMonth === "ALL" ? "" : "ALL",
                    }));
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filters.dobMonth === "ALL"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-rose-200 dark:border-rose-800 hover:border-rose-400"
                  }`}
                >
                  All
                </button>
                {BIRTH_MONTHS.map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({
                        ...prev,
                        dobMonth: prev.dobMonth === bm.id ? "" : bm.id,
                      }));
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      filters.dobMonth === bm.id
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-rose-200 dark:border-rose-800 hover:border-rose-400"
                    }`}
                  >
                    {bm.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 8. Surname Sub-Panel (Blue-Tinted) */}
          {openSubPanels.includes("surname") && (
            <div className="bg-blue-50/50 dark:bg-blue-950/20 rounded-xl border border-blue-200 dark:border-blue-800/60 p-4 shadow-xs space-y-2.5 animate-fade-in">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-blue-950 dark:text-blue-200">
                    Filter by Surname:
                  </span>
                  {filters.surname && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                      {filters.surname === "ALL" ? "All Surnames" : filters.surname}
                    </span>
                  )}
                </div>
                {filters.surname && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, surname: "" }));
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFilters((prev) => ({
                      ...prev,
                      surname: prev.surname === "ALL" ? "" : "ALL",
                    }));
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filters.surname === "ALL"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 hover:bg-blue-50"
                  }`}
                >
                  {filters.surname === "ALL" ? "All Surnames ✓" : "Show All Surnames"}
                </button>

                <div className="relative flex-1 max-w-md">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveSubDropdown((d) => (d === "surname" ? null : "surname"))
                    }
                    className="w-full flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-lg text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <span className="truncate">
                      {filters.surname && filters.surname !== "ALL"
                        ? filters.surname
                        : "Or select a specific surname..."}
                    </span>
                    <ChevronDown className="w-4 h-4 text-blue-600 shrink-0" />
                  </button>
                  {activeSubDropdown === "surname" && (
                    <div className="absolute left-0 right-0 mt-1 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-2">
                      <input
                        type="text"
                        placeholder="Search surnames..."
                        value={subPanelSearch.surname}
                        onChange={(e) =>
                          setSubPanelSearch((p) => ({ ...p, surname: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                      />
                      <div className="max-h-48 overflow-y-auto space-y-1">
                        {surnameOptions
                          .filter((s) =>
                            s.surname.toLowerCase().includes(subPanelSearch.surname.toLowerCase())
                          )
                          .map((s) => (
                            <button
                              key={s.surname}
                              type="button"
                              onClick={() => {
                                setFilters((prev) => ({ ...prev, surname: s.surname }));
                                setActiveSubDropdown(null);
                                setCurrentPage(1);
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                                filters.surname === s.surname
                                  ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                              }`}
                            >
                              <span>{s.surname}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500">
                                {s.count}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Active Filters Banner + Individual Removable Chips */}
          {activeChips.length > 0 && (
            <div className="bg-[#F98800]/5 dark:bg-[#F98800]/10 rounded-xl border border-[#F98800]/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    Active Filters: Showing {filteredElectors.length.toLocaleString()} of{" "}
                    {electors.length.toLocaleString()} voters
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F98800] text-white text-[10px] font-bold">
                    {activeChips.length} filter(s) applied
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#F98800]/40 text-[#F98800] text-[11px] font-bold hover:bg-[#F98800] hover:text-white transition-colors cursor-pointer"
                >
                  Clear All Filters
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {activeChips.map((chip) => (
                  <span
                    key={chip.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium shadow-2xs"
                  >
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {chip.label}:
                    </span>
                    <span className="font-bold text-[#F98800]">{chip.value}</span>
                    <button
                      type="button"
                      onClick={() => {
                        chip.onClear();
                        setCurrentPage(1);
                      }}
                      className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 cursor-pointer"
                      title={`Remove ${chip.label}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Quick Filters</h2>
              <span className="text-[11px] text-slate-400 hidden sm:inline">Click any card to instantly segment voters.</span>
            </div>

            {activeQuickFilter !== "total" && (
              <button
                onClick={() => {
                  setActiveQuickFilter("total");
                  setCurrentPage(1);
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reset Quick Filter</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5 sm:gap-3">
            {quickFilterCards.map((card) => {
              const Icon = card.icon;
              const isActive = activeQuickFilter === card.id;
              return (
                <button
                  key={card.id}
                  onClick={() => {
                    setActiveQuickFilter(card.id);
                    setCurrentPage(1);
                    showToast("info", "Quick Filter", `Filtered by ${card.label}.`);
                  }}
                  title={`${card.label}: ${card.count}`}
                  className={`group relative flex flex-col justify-between p-2.5 sm:p-3 rounded-2xl border text-left transition-all duration-200 cursor-pointer overflow-hidden min-h-[92px] ${
                    isActive
                      ? "border-blue-600 bg-gradient-to-b from-blue-50/95 to-blue-50/50 dark:from-blue-950/80 dark:to-blue-950/40 shadow-xs ring-2 ring-blue-500/30"
                      : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-700 hover:bg-slate-50/80 dark:hover:bg-slate-800/60 hover:shadow-2xs hover:-translate-y-0.5"
                  }`}
                >
                  {/* Top Row: Icon + Active Status Badge */}
                  <div className="flex items-center justify-between w-full mb-1.5">
                    <div className={`w-7 h-7 rounded-lg ${card.iconBg} ${card.iconColor} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-2xs`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-2xs">
                        <Check className="w-2.5 h-2.5 stroke-[3]" /> Active
                      </span>
                    )}
                  </div>

                  {/* Bottom Rows: Prominent Count + Clear Label */}
                  <div className="w-full min-w-0">
                    <div
                      className="text-sm sm:text-base xl:text-[17px] font-black text-slate-900 dark:text-white font-mono tracking-tight leading-tight tabular-nums truncate"
                      title={card.count}
                    >
                      {card.count}
                    </div>
                    <div
                      className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1 group-hover:text-slate-800 dark:group-hover:text-slate-200 transition-colors"
                      title={card.label}
                    >
                      {card.label}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: SEARCH & FILTER CONTROLS BAR                              */}
      {/* ===================================================================== */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        {/* Global Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder={
              portalMode === "CANDIDATE"
                ? "Search voters..."
                : "Global Search: Elector Name, Hindi Name, EPIC ID, Contact, Booth No., or Sr. No..."
            }
            value={globalSearch}
            onChange={(e) => {
              setGlobalSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-9 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs placeholder:text-slate-400 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
          />
          {globalSearch && (
            <button
              onClick={() => {
                setGlobalSearch("");
                setCurrentPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {portalMode === "CANDIDATE" ? (
          /* Single Full-Width "Advanced Filters" Toggle Button (replaces all 3 previous buttons) */
          <button
            type="button"
            onClick={() => setIsFilterPanelOpen((prev) => !prev)}
            className={`w-full sm:w-[370px] lg:w-[400px] flex items-center justify-between px-4 py-2 border rounded-xl text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer ${
              isFilterPanelOpen
                ? "bg-[#2563EB] border-[#2563EB] text-white"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Advanced Filters</span>
              {activeFiltersCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isFilterPanelOpen
                      ? "bg-white text-[#2563EB]"
                      : "bg-[#F98800] text-white"
                  }`}
                >
                  {activeFiltersCount} active
                </span>
              )}
            </span>
            {isFilterPanelOpen ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>
        ) : (
          <>
            {/* Advanced vs Less Filters Switcher (Karyakarta Portal) */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFilterMode("ADVANCED");
                  if (!isFilterPanelOpen) setIsFilterPanelOpen(true);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isFilterPanelOpen && filterMode === "ADVANCED"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Advanced Filters</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterMode("LESS");
                  if (!isFilterPanelOpen) setIsFilterPanelOpen(true);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isFilterPanelOpen && filterMode === "LESS"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Less Filters</span>
              </button>
            </div>

            {/* Expand / Collapse Filters Button */}
            <button
              onClick={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
              className={`flex items-center gap-1.5 px-3.5 py-2 border rounded-xl text-xs font-semibold shadow-xs transition-colors shrink-0 cursor-pointer ${
                isFilterPanelOpen
                  ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-900/60 text-blue-700 dark:text-blue-300"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{isFilterPanelOpen ? "Collapse Filters" : "Expand Filters"}</span>
              <span className="w-4 h-4 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center justify-center">
                {activeFiltersCount}
              </span>
            </button>
          </>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SECTION 3: ADVANCED VOTER FILTERS                                     */}
      {/* ===================================================================== */}
      {isFilterPanelOpen && portalMode === "CANDIDATE" ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-5 animate-fade-in">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[#F98800]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Advanced Filters
              </h3>
              {activeFiltersCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F98800]/15 text-[#F98800]">
                  {activeFiltersCount} active
                </span>
              )}
            </div>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          {/* 1. Status Filters (8 Checkboxes Synced Bidirectionally with Statistic Cards) */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Status Filters
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.deceased === "YES"}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, deceased: e.target.checked ? "YES" : "ALL" }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Deceased</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.votedStatus === "VOTED"}
                  onChange={(e) => {
                    setFilters((prev) => ({
                      ...prev,
                      votedStatus: e.target.checked ? "VOTED" : "ALL",
                    }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Voted</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.visited}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, visited: e.target.checked }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Visited</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.favorites}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, favorites: e.target.checked }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Favorite</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.helped}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, helped: e.target.checked }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Helped</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.hasMobile === "YES"}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, hasMobile: e.target.checked ? "YES" : "ALL" }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Has Mobile</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.hasEmail === "YES"}
                  onChange={(e) => {
                    setFilters((prev) => ({ ...prev, hasEmail: e.target.checked ? "YES" : "ALL" }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">Has Email</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.hasNewAddress === "YES"}
                  onChange={(e) => {
                    setFilters((prev) => ({
                      ...prev,
                      hasNewAddress: e.target.checked ? "YES" : "ALL",
                    }));
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-[#F98800] focus:ring-[#F98800] cursor-pointer"
                />
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Has New Address
                </span>
              </label>
            </div>
          </div>

          {/* 2. Personal Information & 3. Age Range */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Personal Information — Gender
              </h4>
              <select
                value={filters.gender}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, gender: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Genders</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Age Range — Minimum Age
              </h4>
              <input
                type="number"
                placeholder="Min age"
                value={filters.ageMin}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, ageMin: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Age Range — Maximum Age
              </h4>
              <input
                type="number"
                placeholder="Max age"
                value={filters.ageMax}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, ageMax: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* 4. Name Filters & 5. Location & Identity */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Name Filters — Voter Name
              </h4>
              <input
                type="text"
                placeholder="Search voter name..."
                value={filters.voterName}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, voterName: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Location &amp; Identity — House No
              </h4>
              <input
                type="text"
                placeholder="House number..."
                value={filters.houseNumber}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, houseNumber: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">
                Location &amp; Identity — EPIC
              </h4>
              <input
                type="text"
                placeholder="EPIC number..."
                value={filters.epicNumber}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, epicNumber: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 uppercase font-mono"
              />
            </div>
          </div>

          {/* 6. Cast & Occupation + 7. Color */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Cast</h4>
              <select
                value={filters.caste}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, caste: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Casts</option>
                {uniqueCastes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Occupation</h4>
              <select
                value={filters.occupation}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, occupation: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Occupations</option>
                {uniqueOccupations.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Color</h4>
              <select
                value={filters.colorCode}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, colorCode: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Colors</option>
                {uniqueColors.map((cl) => (
                  <option key={cl} value={cl}>
                    {cl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 8. Government Scheme & 9. Qualification & Blood Group */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Government Scheme</h4>
              <select
                value={filters.scheme}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, scheme: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Schemes</option>
                {uniqueSchemes.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Qualification</h4>
              <select
                value={filters.qualification}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, qualification: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Qualifications</option>
                {uniqueQualifications.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-700 dark:text-slate-300">Blood Group</h4>
              <select
                value={filters.bloodGroup}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, bloodGroup: e.target.value }));
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="ALL">All Blood Groups</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Community / Stakeholder Groups (Preserved from INDIATA) */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
            <h4 className="font-bold text-slate-700 dark:text-slate-300">
              Community / Stakeholder Groups
            </h4>
            <CommunityGroupDropdown
              selectedGroups={filters.communityGroups}
              onToggleGroup={handleToggleCommunityGroup}
              onClearAll={handleClearCommunityGroups}
              onSelectAll={handleSelectAllCommunityGroups}
              align="full"
            />
          </div>
        </div>
      ) : isFilterPanelOpen ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 animate-fade-in">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {filterMode === "ADVANCED"
                      ? "ADVANCED VOTER FILTERS (5 CATEGORIES)"
                      : "COMMONLY USED FILTERS (LESS FILTERS)"}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/40">
                    {activeFiltersCount} Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {filterMode === "ADVANCED"
                    ? "Record Status, Demographics, Name, Electoral Roll Location & Identity, and Community Stakeholder Groups."
                    : "Displaying only commonly used filters for rapid verification."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filterMode === "ADVANCED" && (
                <div className="flex items-center gap-1 mr-1">
                  <button
                    type="button"
                    onClick={expandAllCategories}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Expand All
                  </button>
                  <span className="text-slate-300 dark:text-slate-700 text-xs">|</span>
                  <button
                    type="button"
                    onClick={collapseAllCategories}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Collapse All
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleResetAll}
                className="flex items-center gap-1 px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3 text-slate-400" />
                <span>Reset All</span>
              </button>

              <button
                type="button"
                onClick={handleApplyFilters}
                className="flex items-center gap-1 px-3 py-1 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Check className="w-3 h-3" />
                <span>Apply Filters ({filteredElectors.length})</span>
              </button>
            </div>
          </div>

          {/* Active Chips Row */}
          {activeChips.length > 0 && (
            <div className="pt-1 pb-2 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[11px] font-bold text-slate-400 mr-1">
                Active Filter Chips ({activeChips.length}):
              </span>
              {activeChips.map((chip) => (
                <span
                  key={chip.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-medium shadow-2xs"
                >
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{chip.category}:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{chip.label}</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400">{chip.value}</span>
                  <button
                    type="button"
                    onClick={chip.onClear}
                    className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full text-slate-400 hover:text-red-500 transition-colors ml-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={handleResetAll}
                className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline px-2 py-0.5 ml-1 cursor-pointer"
              >
                Clear All ({activeChips.length})
              </button>
            </div>
          )}

          {/* Category Accordions */}
          <div className="space-y-3.5 text-xs">
            {/* CATEGORY 1: RECORD STATUS FILTERS */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/40 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => toggleCategory("recordStatus")}
                className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    1. RECORD STATUS FILTERS
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Deceased verification, contact availability &amp; address shifts)
                  </span>
                </div>
                {categoryCollapsed.recordStatus ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
              </button>

              {!categoryCollapsed.recordStatus && (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 animate-fade-in">
                  {/* Deceased Status */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Deceased Status</label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {filters.deceased === "ALL" ? "All Records" : filters.deceased === "YES" ? "Deceased Only" : "Active Only"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs">
                      {(["ALL", "YES", "NO"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, deceased: opt }));
                            setCurrentPage(1);
                          }}
                          className={`py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            filters.deceased === opt
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-2xs"
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {opt === "ALL" ? "All" : opt === "YES" ? "Yes" : "No"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Has Mobile */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Has Mobile</label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {filters.hasMobile === "ALL" ? "All Records" : filters.hasMobile === "YES" ? "With Phone" : "No Phone"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs">
                      {(["ALL", "YES", "NO"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, hasMobile: opt }));
                            setCurrentPage(1);
                          }}
                          className={`py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            filters.hasMobile === opt
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-2xs"
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {opt === "ALL" ? "All" : opt === "YES" ? "Yes" : "No"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Has Email */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Has Email</label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {filters.hasEmail === "ALL" ? "All Records" : filters.hasEmail === "YES" ? "With Email" : "No Email"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs">
                      {(["ALL", "YES", "NO"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, hasEmail: opt }));
                            setCurrentPage(1);
                          }}
                          className={`py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            filters.hasEmail === opt
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-2xs"
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {opt === "ALL" ? "All" : opt === "YES" ? "Yes" : "No"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Has New Address */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">Has New Address</label>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {filters.hasNewAddress === "ALL" ? "All Records" : filters.hasNewAddress === "YES" ? "Shifted" : "Standard"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-center text-xs">
                      {(["ALL", "YES", "NO"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, hasNewAddress: opt }));
                            setCurrentPage(1);
                          }}
                          className={`py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            filters.hasNewAddress === opt
                              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-2xs"
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {opt === "ALL" ? "All" : opt === "YES" ? "Yes" : "No"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CATEGORY 2: PERSONAL INFORMATION */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/40 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => toggleCategory("personalInfo")}
                className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    2. PERSONAL INFORMATION
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Gender selection, numeric age bounds &amp; age presets)
                  </span>
                </div>
                {categoryCollapsed.personalInfo ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
              </button>

              {!categoryCollapsed.personalInfo && (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 space-y-3 animate-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {/* Gender */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Gender</label>
                      <select
                        value={filters.gender}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, gender: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="ALL">All Genders</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other / As Recorded</option>
                      </select>
                    </div>

                    {/* Age Range */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Age Range (Years)</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          placeholder="Min Age (e.g. 18)"
                          value={filters.ageMin}
                          onChange={(e) => {
                            setFilters((prev) => ({ ...prev, ageMin: e.target.value }));
                            setCurrentPage(1);
                          }}
                          className="w-1/2 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <span className="text-slate-400 text-xs font-bold">-</span>
                        <input
                          type="number"
                          placeholder="Max Age (e.g. 100)"
                          value={filters.ageMax}
                          onChange={(e) => {
                            setFilters((prev) => ({ ...prev, ageMax: e.target.value }));
                            setCurrentPage(1);
                          }}
                          className="w-1/2 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Age Group Preset */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Age Group Preset</label>
                      <select
                        value={filters.agePreset}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, agePreset: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="ALL">All Age Groups</option>
                        <option value="18-25">18 - 25 yrs (Youth)</option>
                        <option value="26-40">26 - 40 yrs (Working)</option>
                        <option value="41-60">41 - 60 yrs (Middle Age)</option>
                        <option value="60+">60+ yrs (Senior Citizen)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CATEGORY 3: NAME FILTERS */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/40 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => toggleCategory("nameFilters")}
                className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    3. NAME FILTERS
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Search voter name in English or Hindi, partial matching &amp; case-insensitive)
                  </span>
                </div>
                {categoryCollapsed.nameFilters ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
              </button>

              {!categoryCollapsed.nameFilters && (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 animate-fade-in">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Search Voter Name (English or Hindi / Marathi)
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search voter name..."
                        value={filters.voterName}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, voterName: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full pl-9 pr-8 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 placeholder:text-slate-400"
                      />
                      {filters.voterName && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilters((prev) => ({ ...prev, voterName: "" }));
                            setCurrentPage(1);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Matches against elector full name, Hindi name (e.g. राजेश), relative name, or relative Hindi name with partial substring support.
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* CATEGORY 4: LOCATION & IDENTITY */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/40 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => toggleCategory("locationIdentity")}
                className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    4. LOCATION &amp; IDENTITY
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Constituency, Booth, Sr. No., House No., EPIC ID, Polling Station, Ward)
                  </span>
                </div>
                {categoryCollapsed.locationIdentity ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
              </button>

              {!categoryCollapsed.locationIdentity && (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 space-y-3 animate-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                    {/* Constituency Number */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Constituency Number</label>
                      <select
                        value={filters.constituencyNo}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, constituencyNo: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="ALL">All Constituencies</option>
                        {uniqueConstituencies.map((c) => (
                          <option key={c} value={c}>Constituency #{c}</option>
                        ))}
                      </select>
                    </div>

                    {/* Booth Number */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Booth Number</label>
                      <select
                        value={filters.boothNo}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, boothNo: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="ALL">All Booths</option>
                        {uniqueBooths.map((b) => (
                          <option key={b} value={b.toString()}>Booth #{b}</option>
                        ))}
                      </select>
                    </div>

                    {/* Serial Number */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Serial Number (Sr. No.)</label>
                      <input
                        type="text"
                        placeholder="e.g. 1, 42, 105"
                        value={filters.serialNo}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, serialNo: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* House Number */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">House Number</label>
                      <input
                        type="text"
                        placeholder="Enter house number..."
                        value={filters.houseNumber}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, houseNumber: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {/* EPIC Number */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">EPIC Number</label>
                      <input
                        type="text"
                        placeholder="ENTER EPIC NUMBER..."
                        value={filters.epicNumber}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, epicNumber: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 uppercase font-mono"
                      />
                    </div>

                    {/* Booth Station */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Booth Station</label>
                      <select
                        value={filters.boothStation}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, boothStation: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 truncate cursor-pointer"
                      >
                        <option value="ALL">All Polling Stations</option>
                        {uniqueStations.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    {/* Ward */}
                    <div>
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">Ward</label>
                      <select
                        value={filters.ward}
                        onChange={(e) => {
                          setFilters((prev) => ({ ...prev, ward: e.target.value }));
                          setCurrentPage(1);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 truncate cursor-pointer"
                      >
                        <option value="ALL">All Wards</option>
                        {uniqueWards.map((w) => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CATEGORY 5: COMMUNITY / STAKEHOLDER GROUPS */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => toggleCategory("communityRecords")}
                className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors rounded-t-xl cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    5. COMMUNITY / STAKEHOLDER GROUPS
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (Searchable Multi Select Dropdown for Farmers, Sugar Workers, Anganwadi, SHGs &amp; Co-ops)
                  </span>
                </div>
                {categoryCollapsed.communityRecords ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
              </button>

              {!categoryCollapsed.communityRecords && (
                <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900 space-y-3 animate-fade-in rounded-b-xl">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Community / Stakeholder Groups
                    </label>
                    <CommunityGroupDropdown
                      selectedGroups={filters.communityGroups}
                      onToggleGroup={handleToggleCommunityGroup}
                      onClearAll={handleClearCommunityGroups}
                      onSelectAll={handleSelectAllCommunityGroups}
                    />
                  </div>

                  {/* Privacy & Compliance Safeguard Notice */}
                  <div className="p-3 rounded-xl bg-teal-50/50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-teal-900 dark:text-teal-200">Privacy &amp; Compliance Safeguard:</strong>{" "}
                      Community group records are sourced strictly from voluntary disclosure in the Elector Central Profile or verified field audits. Group affiliations are never inferred from caste, religion, name, or address.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* ===================================================================== */}
      {/* SECTION 4: TABLE HEADER & TOOLBAR                                    */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Showing {filteredElectors.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} to{" "}
              {Math.min(currentPage * rowsPerPage, filteredElectors.length)} of {filteredElectors.length.toLocaleString()} matching electors
            </span>
            {selectedElectors.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[11px] font-bold">
                {selectedElectors.length} selected
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Rows Selector */}
            <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Rows:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value={6}>6</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            {/* Sync Button */}
            <button
              onClick={handleSyncRoll}
              className="flex items-center gap-1 px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-slate-400" />
              <span>Sync</span>
            </button>

            {/* SMS Button */}
            <button
              onClick={() => setIsSmsModalOpen(true)}
              className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-300 text-xs font-bold rounded-lg border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer"
            >
              <Send className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span>SMS {selectedElectors.length > 0 ? `(${selectedElectors.length})` : ""}</span>
            </button>

            {/* Export Button */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1 px-2.5 py-1 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3 h-3 text-slate-300" />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* SECTION 5: ELECTORS DATA TABLE                                       */}
        {/* ===================================================================== */}
        {portalMode === "CANDIDATE" ? (
          <div className="w-full overflow-x-hidden">
            <table className="w-full table-auto text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-2.5">ID</th>
                  <th className="py-3 px-2.5">Voter Name</th>
                  <th className="py-3 px-2">Age</th>
                  <th className="py-3 px-2">Gender</th>
                  <th className="py-3 px-2.5">EPIC</th>
                  <th className="py-3 px-2.5">Mobile</th>
                  <th className="py-3 px-2">Booth No</th>
                  <th className="py-3 px-2.5">Karyakarta</th>
                  <th className="py-3 px-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-medium">
                {paginatedElectors.length > 0 ? (
                  paginatedElectors.map((elector) => {
                    const allocs = getAllocationsForElector(elector.id || elector.voterCode);
                    const commStatus = getElectorCommunityStatus(elector.id || elector.voterCode);

                    return (
                      <tr
                        key={elector.id}
                        className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* ID */}
                        <td className="py-2.5 px-2.5 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {elector.voterCode || elector.id}
                        </td>

                        {/* Voter Name (with Part, Sr, Rel & Community badges) */}
                        <td className="py-2.5 px-2.5">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleOpenVoterProfile(elector)}
                                className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left transition-colors cursor-pointer"
                              >
                                {elector.fullName}
                              </button>
                              {elector.hindiName && (
                                <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                  {elector.hindiName}
                                </span>
                              )}
                            </div>

                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                                Part: {elector.partNo}
                              </span>
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                                Sr: {elector.serialNo}
                              </span>
                              <span>
                                Rel: {elector.relativeName}
                              </span>
                            </div>

                            {allocs.length > 0 ? (
                              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                {allocs.map((a) => (
                                  <span
                                    key={a.id}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                                  >
                                    <Users className="w-2.5 h-2.5" />
                                    <span>{a.groupName.split("/")[0]?.trim()}</span>
                                  </span>
                                ))}
                              </div>
                            ) : commStatus === "NOT_ASSOCIATED" ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold text-amber-700 bg-amber-50 border border-amber-200">
                                Not Associated
                              </span>
                            ) : commStatus === "NOT_DISCLOSED" ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-medium text-slate-500 bg-slate-100 border border-slate-200">
                                Not Disclosed
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* Age */}
                        <td className="py-2.5 px-2 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {elector.age}
                        </td>

                        {/* Gender */}
                        <td className="py-2.5 px-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              elector.gender === "MALE"
                                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50"
                                : elector.gender === "FEMALE"
                                ? "bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-400 border border-pink-200 dark:border-pink-900/50"
                                : "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-900/50"
                            }`}
                          >
                            {elector.gender === "MALE" ? "Male" : elector.gender === "FEMALE" ? "Female" : "Other"}
                          </span>
                        </td>

                        {/* EPIC */}
                        <td className="py-2.5 px-2.5">
                          <div className="inline-flex items-center gap-1">
                            <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded">
                              {elector.epicNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyEpic(elector.epicNumber)}
                              className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                              title="Copy EPIC ID"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        {/* Mobile */}
                        <td className="py-2.5 px-2.5">
                          {elector.mobile ? (
                            <a
                              href={`tel:${elector.mobile}`}
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              <span>{elector.mobile}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400 text-[11px]">No mobile</span>
                          )}
                        </td>

                        {/* Booth No */}
                        <td className="py-2.5 px-2">
                          <span className="inline-flex items-center font-mono text-[11px] font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/50 px-1.5 py-0.5 rounded">
                            #{elector.boothNumber}
                          </span>
                        </td>

                        {/* Karyakarta */}
                        <td className="py-2.5 px-2.5 text-[11px] text-slate-700 dark:text-slate-300">
                          {elector.karyakartaName || "-"}
                        </td>

                        {/* Actions */}
                        <td className="py-2.5 px-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenVoterProfile(elector)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F98800] hover:bg-[#e57c00] text-white font-bold rounded-lg text-[11px] transition-colors shadow-xs cursor-pointer"
                            title="View complete voter profile"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="font-semibold text-xs text-slate-700 dark:text-slate-200">
                        No voters found matching your filters
                      </p>
                      <button
                        type="button"
                        onClick={handleClearAllIncludingSearch}
                        className="mt-3 px-3 py-1 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                      >
                        Clear All Filters
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-3 w-8 text-center">
                  <input
                    type="checkbox"
                    checked={selectedElectors.length === paginatedElectors.length && paginatedElectors.length > 0}
                    onChange={handleSelectAll}
                    className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3 w-28 whitespace-nowrap">1. CONSTITUENCY NO.</th>
                <th className="py-3 px-3 w-24 whitespace-nowrap">2. BOOTH NO.</th>
                <th className="py-3 px-3 w-20 whitespace-nowrap">3. SR. NO.</th>
                <th className="py-3 px-3 min-w-[220px]">4. ELECTOR NAME &amp; RELATIVE</th>
                <th className="py-3 px-3 w-32 whitespace-nowrap">5. EPIC ID</th>
                <th className="py-3 px-3 w-28 whitespace-nowrap">6. AGE / SEX</th>
                <th className="py-3 px-3 min-w-[200px]">7. BOOTH STATION &amp; WARD</th>
                <th className="py-3 px-3 w-32 whitespace-nowrap">8. CONTACT</th>
                <th className="py-3 px-3 text-right w-28 whitespace-nowrap">9. VIEW PROFILE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-medium">
              {paginatedElectors.length > 0 ? (
                paginatedElectors.map((elector) => {
                  const isChecked = selectedElectors.includes(elector.id);
                  const allocs = getAllocationsForElector(elector.id || elector.voterCode);
                  const commStatus = getElectorCommunityStatus(elector.id || elector.voterCode);

                  return (
                    <tr
                      key={elector.id}
                      className={`hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors ${
                        isChecked ? "bg-blue-50/40 dark:bg-blue-950/30" : ""
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleElector(elector.id)}
                          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* 1. Constituency No */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono font-tabular text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded">
                          AC-{elector.constituencyNo}
                        </span>
                      </td>

                      {/* 2. Booth No */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-mono font-tabular text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900/50 px-2 py-0.5 rounded">
                          #{elector.boothNumber}
                        </span>
                      </td>

                      {/* 3. Sr. No */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-tabular text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded">
                          #{elector.serialNo}
                        </span>
                      </td>

                      {/* 4. Elector Name & Relative */}
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => handleOpenVoterProfile(elector)}
                              className="font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left transition-colors cursor-pointer"
                              title="Click to view complete voter profile"
                            >
                              {elector.fullName}
                            </button>
                            {elector.hindiName && (
                              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                {elector.hindiName}
                              </span>
                            )}
                          </div>

                          {/* Relative Info */}
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-wrap">
                            <span>
                              {elector.relationType === "Father"
                                ? "S/o"
                                : elector.relationType === "Husband"
                                ? "W/o"
                                : elector.relationType === "Mother"
                                ? "D/o"
                                : "R/o"}{" "}
                              {elector.relativeName}
                            </span>
                            {elector.relativeHindiName && (
                              <span className="text-slate-400">({elector.relativeHindiName})</span>
                            )}
                          </div>

                          {/* Community Groups Badges */}
                          {allocs.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {allocs.map((a) => (
                                <span
                                  key={a.id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                                >
                                  <Users className="w-2.5 h-2.5" />
                                  <span>{a.groupName.split("/")[0]?.trim()}</span>
                                  {a.verificationStatus === "VERIFIED" && (
                                    <Check className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400 stroke-[3]" />
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : commStatus === "NOT_ASSOCIATED" ? (
                            <div className="pt-0.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800">
                                Not Associated
                              </span>
                            </div>
                          ) : commStatus === "NOT_DISCLOSED" ? (
                            <div className="pt-0.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                Not Disclosed
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </td>

                      {/* 5. EPIC ID */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-mono font-tabular text-[11px] font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded tracking-wide">
                            {elector.epicNumber}
                          </span>
                          <button
                            onClick={() => handleCopyEpic(elector.epicNumber)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors cursor-pointer"
                            title="Copy EPIC ID"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* 6. Age / Sex */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-xs">
                          <span className="font-mono font-tabular font-bold text-slate-800 dark:text-slate-200">
                            {elector.age} yrs
                          </span>
                          <span className="text-slate-400">/</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              elector.gender === "MALE"
                                ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50"
                                : elector.gender === "FEMALE"
                                ? "bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-400 border border-pink-200 dark:border-pink-900/50"
                                : "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-900/50"
                            }`}
                          >
                            {elector.gender === "MALE" ? "Male" : elector.gender === "FEMALE" ? "Female" : "Other"}
                          </span>
                        </div>
                      </td>

                      {/* 7. Booth Station & Ward */}
                      <td className="py-3 px-3">
                        <div className="max-w-[240px]">
                          <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 block truncate" title={elector.pollingStation}>
                            {elector.pollingStation}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{elector.ward || elector.prabhaag}</span>
                          </span>
                        </div>
                      </td>

                      {/* 8. Contact */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {elector.mobile ? (
                          <a
                            href={`tel:${elector.mobile}`}
                            className="inline-flex items-center gap-1 font-mono font-tabular text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                            title="Call elector"
                          >
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{elector.mobile}</span>
                          </a>
                        ) : (
                          <span className="text-slate-400 text-xs font-mono font-tabular">—</span>
                        )}
                      </td>

                      {/* 9. View Profile */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleOpenVoterProfile(elector)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-all shadow-xs shrink-0 cursor-pointer group"
                          title="Open Central Voter Profile"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Profile</span>
                          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="font-semibold text-xs text-slate-700 dark:text-slate-200">No electors found matching criteria</p>
                    <p className="text-[11px] text-slate-400 mt-1">Try clearing filters or adjusting your global search query.</p>
                    <button
                      onClick={handleResetAll}
                      className="mt-3 px-3 py-1 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-lg text-xs font-bold hover:bg-blue-100 transition-colors cursor-pointer"
                    >
                      Clear All Filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        )}

        {/* ===================================================================== */}
        {/* SECTION 6: PAGINATION BAR                                            */}
        {/* ===================================================================== */}
        <div className="p-3 bg-slate-50/70 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Showing {filteredElectors.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} to{" "}
            {Math.min(currentPage * rowsPerPage, filteredElectors.length)} of {filteredElectors.length.toLocaleString()} entries
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className="p-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </button>

            {Array.from({ length: Math.min(3, totalPages) }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                onClick={() => setCurrentPage(pg)}
                className={`w-7 h-7 rounded text-xs font-bold transition-all cursor-pointer ${
                  currentPage === pg
                    ? "bg-[#2563EB] text-white"
                    : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                }`}
              >
                {pg}
              </button>
            ))}

            {totalPages > 4 && <span className="px-1 text-slate-400">...</span>}

            {totalPages > 3 && (
              <button
                onClick={() => setCurrentPage(totalPages)}
                className={`w-7 h-7 rounded text-xs font-bold transition-all cursor-pointer ${
                  currentPage === totalPages
                    ? "bg-[#2563EB] text-white"
                    : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                }`}
              >
                {totalPages.toLocaleString()}
              </button>
            )}

            <button
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="p-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800 hover:bg-slate-50 disabled:opacity-40 transition-colors cursor-pointer"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ADD VOTER MODAL                                                       */}
      {/* ===================================================================== */}
      {isAddVoterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">Register New Elector</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add verified voter information into the electoral roll register.
                </p>
              </div>
              <button
                onClick={() => setIsAddVoterOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleRegisterElector}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Full Name (English) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Narayan Joshi"
                    value={newElector.fullName}
                    onChange={(e) => setNewElector({ ...newElector, fullName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Hindi / Local Name</label>
                  <input
                    type="text"
                    placeholder="e.g. रमेश नारायण जोशी"
                    value={newElector.hindiName}
                    onChange={(e) => setNewElector({ ...newElector, hindiName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Relative Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="Father / Husband Name"
                    value={newElector.relativeName}
                    onChange={(e) => setNewElector({ ...newElector, relativeName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Relation Type</label>
                  <select
                    value={newElector.relationType}
                    onChange={(e) => setNewElector({ ...newElector, relationType: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="Father">Father (S/o)</option>
                    <option value="Husband">Husband (W/o)</option>
                    <option value="Mother">Mother (D/o)</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Sex / Gender</label>
                  <select
                    value={newElector.gender}
                    onChange={(e) => setNewElector({ ...newElector, gender: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white cursor-pointer"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Age *</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 35"
                    value={newElector.age}
                    onChange={(e) => setNewElector({ ...newElector, age: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">EPIC Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. WXE8921029"
                    value={newElector.epicNumber}
                    onChange={(e) => setNewElector({ ...newElector, epicNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Constituency No.</label>
                  <input
                    type="text"
                    placeholder="e.g. 215"
                    value={newElector.constituencyNo}
                    onChange={(e) => setNewElector({ ...newElector, constituencyNo: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Assigned Booth</label>
                  <select
                    value={newElector.boothNumber}
                    onChange={(e) => setNewElector({ ...newElector, boothNumber: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white cursor-pointer"
                  >
                    {uniqueBooths.map((b) => (
                      <option key={b} value={b.toString()}>Booth #{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Contact Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98220 00000"
                    value={newElector.mobile}
                    onChange={(e) => setNewElector({ ...newElector, mobile: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Residential Address</label>
                <textarea
                  rows={2}
                  placeholder="Plot/Flat no, Lane, Locality, Area"
                  value={newElector.address}
                  onChange={(e) => setNewElector({ ...newElector, address: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddVoterOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingElector}
                  className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingElector ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving to DB...</span>
                    </>
                  ) : (
                    <span>Save Elector</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BROADCAST CAMPAIGN SMS MODAL                                         */}
      {/* ===================================================================== */}
      {isSmsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 dark:text-white text-base">Broadcast Campaign SMS</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Target: {selectedElectors.length > 0 ? `${selectedElectors.length} Selected Voters` : `${filteredElectors.length.toLocaleString()} Filtered Voters`}
                </p>
              </div>
              <button
                onClick={() => setIsSmsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">SMS Template / Content</label>
                <textarea
                  rows={4}
                  value={smsTemplate}
                  onChange={(e) => setSmsTemplate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                />
                <span className="text-[10px] text-slate-400 block mt-1">
                  Supports voter tags: {"{VoterName}"}, {"{BoothNo}"}, {"{PollingStation}"}
                </span>
              </div>

              <div className="p-3 bg-blue-50/60 dark:bg-blue-950/40 rounded-xl border border-blue-100 dark:border-blue-900/60 flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-[11px] text-blue-800 dark:text-blue-300">
                  Estimated delivery cost: ₹
                  {((selectedElectors.length > 0 ? selectedElectors.length : filteredElectors.length) * 0.12).toFixed(2)}{" "}
                  via DLT SMS Gateway.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSmsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const count = selectedElectors.length > 0 ? selectedElectors.length : filteredElectors.length;
                    setIsSmsModalOpen(false);
                    showToast("success", "SMS Queued", `Campaign SMS broadcast queued for ${count} voters.`);
                  }}
                  className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
                >
                  Broadcast SMS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
