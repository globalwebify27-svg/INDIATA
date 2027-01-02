"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "./api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { useAuth } from "@/context/auth-context";

export type MasterFilterCategory =
  | "Political Interest / Orientation"
  | "Community & Stakeholder Groups"
  | "Primary Occupation"
  | "Employment Status"
  | "Estimated Income Tier"
  | "Government Welfare Schemes"
  | "Residency Status"
  | "Caste / Social Category"
  | "Educational Qualification"
  | "Custom Segmentation Tags"
  | "Grievance / Issue Category"
  | "Custom Values";

export interface MasterFilterOptionRecord {
  id: string;
  category: MasterFilterCategory;
  name: string;
  code: string;
  usageCount: number;
  description: string;
  isActive: boolean;
  sortOrder: number;
}

export const MASTER_CATEGORIES_LIST: MasterFilterCategory[] = [
  "Political Interest / Orientation",
  "Community & Stakeholder Groups",
  "Primary Occupation",
  "Employment Status",
  "Estimated Income Tier",
  "Government Welfare Schemes",
  "Residency Status",
  "Caste / Social Category",
  "Educational Qualification",
  "Custom Segmentation Tags",
  "Grievance / Issue Category",
  "Custom Values",
];

export const CATEGORY_SYNC_MAP: Record<MasterFilterCategory, string> = {
  "Political Interest / Orientation":
    "Conduct Survey dropdown • Voter Profile Political Interest • Total Voters & War Room",
  "Community & Stakeholder Groups":
    "Conduct Survey multi-select • Voter Profile Community card • Total Voters filter",
  "Primary Occupation":
    "Conduct Survey Occupation • Voter Profile & Edit Profile • Total Voters Occupation filter",
  "Employment Status":
    "Conduct Survey Employment Status • Voter Profile Employment field",
  "Estimated Income Tier":
    "Conduct Survey Income Tier • Voter Profile Income field",
  "Government Welfare Schemes":
    "Conduct Survey Schemes multi-select • Voter Profile badges • Total Voters Schemes filter",
  "Residency Status":
    "Conduct Survey Residency Status • Total Voters Outside & Deceased counts",
  "Caste / Social Category":
    "Voter Profile Demographic Details • Total Voters Cast filter",
  "Educational Qualification":
    "Voter Profile Education field • Total Voters Qualification filter",
  "Custom Segmentation Tags":
    "Voter Profile Custom Segmentation Tags (+ Add Custom Tag) • Campaign Squads",
  "Grievance / Issue Category":
    "Central Voter Profile Create Ticket dropdown • Office Desk Issues table",
  "Custom Values":
    "General-purpose custom classification tags across Candidate Portal & Karyakarta App",
};

export const MASTER_OPTIONS_STORAGE_KEY = "rajtantra_master_filter_options_v1";
const MASTER_OPTIONS_EVENT = "rajtantra:master-options-changed";

const rawSeed: Omit<MasterFilterOptionRecord, "isActive" | "sortOrder">[] = [
  // 1. Political Interest / Orientation
  { id: "mo-pi-1", category: "Political Interest / Orientation", name: "Strong Supporter", code: "STRONG_SUPPORTER", usageCount: 48200, description: "Committed core campaign supporter" },
  { id: "mo-pi-2", category: "Political Interest / Orientation", name: "Leaning Supporter", code: "LEANING_SUPPORTER", usageCount: 31400, description: "Favorable voter inclination" },
  { id: "mo-pi-3", category: "Political Interest / Orientation", name: "Neutral / Undecided", code: "NEUTRAL", usageCount: 28900, description: "Swing / undecided voter needing outreach" },
  { id: "mo-pi-4", category: "Political Interest / Orientation", name: "Leaning Opposition", code: "LEANING_OPPOSITION", usageCount: 14100, description: "Leaning toward opposition candidate" },
  { id: "mo-pi-5", category: "Political Interest / Orientation", name: "Strong Opposition", code: "STRONG_OPPOSITION", usageCount: 11200, description: "Hardline opposition alignment" },

  // 2. Community & Stakeholder Groups
  { id: "mo-cg-1", category: "Community & Stakeholder Groups", name: "Anganwadi Workers / Balwadi Staff", code: "CG_ANGANWADI", usageCount: 1420, description: "ICDS Anganwadi & Balwadi staff" },
  { id: "mo-cg-2", category: "Community & Stakeholder Groups", name: "SHG Members", code: "CG_SHG", usageCount: 6840, description: "Mahila Bachat Gat & self-help clusters" },
  { id: "mo-cg-3", category: "Community & Stakeholder Groups", name: "Local Stakeholders / Association Members", code: "CG_LOCAL", usageCount: 4310, description: "Resident welfare associations & civic forums" },
  { id: "mo-cg-4", category: "Community & Stakeholder Groups", name: "Cooperative Society Members", code: "CG_COOP", usageCount: 5120, description: "Credit, housing & dairy cooperative members" },
  { id: "mo-cg-5", category: "Community & Stakeholder Groups", name: "Trade / Vyapar Mandal Members", code: "CG_TRADE", usageCount: 3890, description: "Merchants, shopkeeper & trader guilds" },
  { id: "mo-cg-6", category: "Community & Stakeholder Groups", name: "Farmers / Farmers' Associations", code: "CG_AGRI", usageCount: 2950, description: "Krishi Vikas Sangh & farm groups" },
  { id: "mo-cg-7", category: "Community & Stakeholder Groups", name: "Not Associated", code: "NOT_ASSOCIATED", usageCount: 1200, description: "Independent elector with no group affiliation" },
  { id: "mo-cg-8", category: "Community & Stakeholder Groups", name: "Not Disclosed", code: "NOT_DISCLOSED", usageCount: 980, description: "Opted out of community group disclosure" },

  // 3. Primary Occupation
  { id: "mo-oc-1", category: "Primary Occupation", name: "Business", code: "OCC_BIZ", usageCount: 24500, description: "Business owners, shopkeepers & traders" },
  { id: "mo-oc-2", category: "Primary Occupation", name: "Salaried / Private", code: "OCC_PVT", usageCount: 38400, description: "Private sector & corporate employees" },
  { id: "mo-oc-3", category: "Primary Occupation", name: "Govt. Service", code: "OCC_GOV", usageCount: 16700, description: "Government, PSU & municipal personnel" },
  { id: "mo-oc-4", category: "Primary Occupation", name: "Agriculture / Farmer", code: "OCC_AGRI", usageCount: 11200, description: "Agricultural cultivators & allied workers" },
  { id: "mo-oc-5", category: "Primary Occupation", name: "Student", code: "OCC_STU", usageCount: 42100, description: "College students & young voters" },
  { id: "mo-oc-6", category: "Primary Occupation", name: "Homemaker", code: "OCC_HMK", usageCount: 51200, description: "Household decision makers" },
  { id: "mo-oc-7", category: "Primary Occupation", name: "Retired", code: "OCC_RET", usageCount: 29000, description: "Senior citizens & pensioners" },
  { id: "mo-oc-8", category: "Primary Occupation", name: "Daily Wage / Other", code: "OCC_DAILY", usageCount: 19300, description: "Informal & skilled trade workers" },

  // 4. Employment Status
  { id: "mo-em-1", category: "Employment Status", name: "Self-Employed / Business Owner", code: "EMP_SELF", usageCount: 31200, description: "Independent proprietors & freelancers" },
  { id: "mo-em-2", category: "Employment Status", name: "Full-Time Employed", code: "EMP_FULL", usageCount: 56400, description: "Salaried full-time workforce" },
  { id: "mo-em-3", category: "Employment Status", name: "Unemployed / Job Seeker", code: "EMP_UNEMP", usageCount: 12400, description: "Youth seeking employment opportunities" },
  { id: "mo-em-4", category: "Employment Status", name: "Retired", code: "EMP_RET", usageCount: 29000, description: "Retired from active service" },

  // 5. Estimated Income Tier
  { id: "mo-in-1", category: "Estimated Income Tier", name: "EWS / Low Income", code: "INC_EWS", usageCount: 28100, description: "Economically weaker section households" },
  { id: "mo-in-2", category: "Estimated Income Tier", name: "Lower Middle (LIG)", code: "INC_LIG", usageCount: 44300, description: "Lower middle income households" },
  { id: "mo-in-3", category: "Estimated Income Tier", name: "Middle Income Tier (MIG)", code: "INC_MIG", usageCount: 68200, description: "Urban middle-class households" },
  { id: "mo-in-4", category: "Estimated Income Tier", name: "Upper Middle / High (HIG)", code: "INC_HIG", usageCount: 21500, description: "Affluent & high income households" },

  // 6. Government Welfare Schemes
  { id: "mo-sc-1", category: "Government Welfare Schemes", name: "Ladki Bahin Yojana", code: "SCH_LBY", usageCount: 38900, description: "Direct monthly financial assistance for women" },
  { id: "mo-sc-2", category: "Government Welfare Schemes", name: "Ayushman Bharat Golden Card", code: "SCH_ABGC", usageCount: 29400, description: "Health coverage up to ₹5 Lakh" },
  { id: "mo-sc-3", category: "Government Welfare Schemes", name: "PM Awas Yojana", code: "SCH_PMAY", usageCount: 8200, description: "Affordable housing & urban shelter" },
  { id: "mo-sc-4", category: "Government Welfare Schemes", name: "PM Mudra Loan Scheme", code: "SCH_MUDRA", usageCount: 11500, description: "Micro-enterprise & small vendor loans" },
  { id: "mo-sc-5", category: "Government Welfare Schemes", name: "Sanjay Gandhi Niradhar Yojana", code: "SCH_SGNY", usageCount: 6500, description: "Senior, widow & differently-abled pension" },
  { id: "mo-sc-6", category: "Government Welfare Schemes", name: "Mahatma Phule Jan Arogya", code: "SCH_MPJA", usageCount: 19800, description: "State health assurance scheme" },

  // 7. Residency Status
  { id: "mo-rs-1", category: "Residency Status", name: "Living at Address", code: "RES_LOCAL", usageCount: 241000, description: "Confirmed resident at listed polling address" },
  { id: "mo-rs-2", category: "Residency Status", name: "Shifted / Outside Constituency", code: "RES_OUTSIDE", usageCount: 1860, description: "Updates Outside Constituency filter count" },
  { id: "mo-rs-3", category: "Residency Status", name: "Deceased", code: "RES_DECEASED", usageCount: 320, description: "Updates Deceased voter filter count" },

  // 8. Caste / Social Category
  { id: "mo-cs-1", category: "Caste / Social Category", name: "Maratha", code: "CST_MRT", usageCount: 48210, description: "Major agrarian & urban community" },
  { id: "mo-cs-2", category: "Caste / Social Category", name: "Brahmin", code: "CST_BRH", usageCount: 22400, description: "Predominant in Kothrud, Deccan & Erandwane" },
  { id: "mo-cs-3", category: "Caste / Social Category", name: "OBC", code: "CST_OBC", usageCount: 31200, description: "OBC artisan & backward class clusters" },
  { id: "mo-cs-4", category: "Caste / Social Category", name: "SC (Neo-Buddhist)", code: "CST_SC", usageCount: 19800, description: "Scheduled caste & Neo-Buddhist pockets" },
  { id: "mo-cs-5", category: "Caste / Social Category", name: "Muslim (OBC)", code: "CST_MSL", usageCount: 14200, description: "Minority pockets across wards" },

  // 9. Educational Qualification
  { id: "mo-ql-1", category: "Educational Qualification", name: "Below 10th", code: "QLF_B10", usageCount: 14200, description: "Primary & middle schooling" },
  { id: "mo-ql-2", category: "Educational Qualification", name: "Secondary (10th)", code: "QLF_SSC", usageCount: 28400, description: "Matriculation completed" },
  { id: "mo-ql-3", category: "Educational Qualification", name: "Higher Secondary (12th)", code: "QLF_HSC", usageCount: 34900, description: "Junior college completed" },
  { id: "mo-ql-4", category: "Educational Qualification", name: "Graduate", code: "QLF_GRD", usageCount: 58200, description: "Bachelor degree holder" },
  { id: "mo-ql-5", category: "Educational Qualification", name: "Post Graduate", code: "QLF_PG", usageCount: 24100, description: "Master degree / professional" },
  { id: "mo-ql-6", category: "Educational Qualification", name: "Doctorate", code: "QLF_PHD", usageCount: 3400, description: "Doctoral research scholars" },

  // 10. Custom Segmentation Tags
  { id: "mo-tg-1", category: "Custom Segmentation Tags", name: "Core Supporter", code: "TAG_CORE", usageCount: 41200, description: "Verified priority household" },
  { id: "mo-tg-2", category: "Custom Segmentation Tags", name: "Senior Citizen Head", code: "TAG_SNR", usageCount: 18400, description: "Senior citizen household influencer" },
  { id: "mo-tg-3", category: "Custom Segmentation Tags", name: "Ladki Bahin Beneficiary", code: "TAG_LBY", usageCount: 26300, description: "Linked to state women welfare DB" },
  { id: "mo-tg-4", category: "Custom Segmentation Tags", name: "Vyapar Mandal", code: "TAG_VYP", usageCount: 8900, description: "Local merchant guild segment" },

  // 11. Grievance / Issue Category
  { id: "mo-iss-1", category: "Grievance / Issue Category", name: "Water Supply", code: "ISS_WATER", usageCount: 420, description: "Pipeline pressure, tanker & municipal water" },
  { id: "mo-iss-2", category: "Grievance / Issue Category", name: "Roads & Infrastructure", code: "ISS_ROADS", usageCount: 310, description: "Potholes, footpaths & street paving" },
  { id: "mo-iss-3", category: "Grievance / Issue Category", name: "Pension", code: "ISS_PENSION", usageCount: 195, description: "Senior citizen & widow pension grievances" },
  { id: "mo-iss-4", category: "Grievance / Issue Category", name: "Electricity", code: "ISS_ELEC", usageCount: 260, description: "Streetlights & feeder maintenance" },
  { id: "mo-iss-5", category: "Grievance / Issue Category", name: "Sanitation", code: "ISS_SANI", usageCount: 280, description: "Garbage collection & drainage cleaning" },
  { id: "mo-iss-6", category: "Grievance / Issue Category", name: "Ration & Civil Supplies", code: "ISS_RATION", usageCount: 140, description: "PDS ration card & food security" },
  { id: "mo-iss-7", category: "Grievance / Issue Category", name: "Healthcare", code: "ISS_HEALTH", usageCount: 175, description: "Clinic access & Ayushman card support" },

  // 12. Custom Values
  { id: "mo-cv-1", category: "Custom Values", name: "Society Committee Member", code: "CST_RWA", usageCount: 4200, description: "RWA chairpersons & apartment council" },
  { id: "mo-cv-2", category: "Custom Values", name: "Youth Club / Ganesh Mandal Worker", code: "CST_MND", usageCount: 8900, description: "Grassroots youth & cultural organizers" },
];

export const INITIAL_MASTER_OPTIONS: MasterFilterOptionRecord[] = !IS_DEV_PREVIEW ? [] : rawSeed.map((item, idx) => ({
  ...item,
  isActive: true,
  sortOrder: idx + 1,
}));

export function loadMasterFilterOptions(): MasterFilterOptionRecord[] {
  if (!IS_DEV_PREVIEW) return [];
  if (typeof window === "undefined") return INITIAL_MASTER_OPTIONS;
  try {
    const raw = window.localStorage.getItem(MASTER_OPTIONS_STORAGE_KEY);
    if (!raw) return INITIAL_MASTER_OPTIONS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const existingCategories = new Set(parsed.map((item) => item?.category));
      const missingSeedItems = INITIAL_MASTER_OPTIONS.filter(
        (seed) => !existingCategories.has(seed.category)
      );
      const merged = missingSeedItems.length > 0 ? [...parsed, ...missingSeedItems] : parsed;
      return [...merged].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    }
    return INITIAL_MASTER_OPTIONS;
  } catch {
    return INITIAL_MASTER_OPTIONS;
  }
}

export function saveMasterFilterOptions(options: MasterFilterOptionRecord[]): void {
  if (!IS_DEV_PREVIEW || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MASTER_OPTIONS_STORAGE_KEY, JSON.stringify(options));
    window.dispatchEvent(new CustomEvent(MASTER_OPTIONS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function getActiveOptionsByCategory(
  options: MasterFilterOptionRecord[],
  category: MasterFilterCategory
): string[] {
  return options
    .filter((o) => o.category === category && o.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((o) => o.name);
}

export function useMasterFilterOptions(enabled = true) {
  const { user } = useAuth();
  const authorized = enabled && (user?.role === "CANDIDATE_ADMIN" || user?.role === "SUPER_ADMIN");
  const [options, setOptions] = useState<MasterFilterOptionRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const sync = useCallback(() => setVersion(n => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setOptions([]);
    setReady(false);
    async function read() {
      try {
        const records = IS_DEV_PREVIEW ? loadMasterFilterOptions() :
          authorized ? (await apiFetch<MasterFilterOptionRecord[]>("/voters/master-options", { signal: controller.signal })).data : [];
        if (controller.signal.aborted) return;
        setOptions(records);
        setError(null);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Failed to load filter options.");
      } finally {
        if (!controller.signal.aborted) setReady(true);
      }
    }
    void read();
    return () => controller.abort();
  }, [authorized, user?.organizationId, user?.id, version]);

  useEffect(() => {

    window.addEventListener(MASTER_OPTIONS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MASTER_OPTIONS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [sync]);

  const updateAndPersist = useCallback(async (next: MasterFilterOptionRecord[]) => {
    if (!IS_DEV_PREVIEW && (!authorized || !ready || error)) throw new Error("Master options are unavailable.");
    const normalized = next.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    if (IS_DEV_PREVIEW) saveMasterFilterOptions(normalized);
    else {
      await apiFetch("/voters/master-options", { method: "PUT", body: JSON.stringify({ options: normalized }) });
      window.dispatchEvent(new CustomEvent(MASTER_OPTIONS_EVENT));
    }
  }, [authorized, ready, error]);

  const activeByCategory = useMemo(() => {
    const map = {} as Record<MasterFilterCategory, string[]>;
    for (const cat of MASTER_CATEGORIES_LIST) {
      map[cat] = getActiveOptionsByCategory(options, cat);
    }
    return map;
  }, [options]);

  const getActiveNames = useCallback(
    (cat: MasterFilterCategory) => activeByCategory[cat] ?? [],
    [activeByCategory]
  );

  return {
    masterOptions: options,
    setMasterOptions: updateAndPersist,
    getActiveNames,
    ready,
    error,
    retry: sync,
  };
}
