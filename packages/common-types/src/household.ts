/** Canonical ECI fields used by both the stored grouping and profile previews. */
export interface HouseholdVoter {
  id: string;
  name?: string | null;
  fullName?: string | null;
  lastName?: string | null;
  relativeName?: string | null;
  address?: string | null;
  buildingChawl?: string | null;
  street?: string | null;
  houseNo?: string | null;
  boothNumber?: string | number | null;
  serialNumber?: number | null;
  sectionNo?: number | null;
}

export function normalizeHouseholdText(value?: string | number | null): string {
  const text = String(value ?? "").normalize("NFKC").trim().toUpperCase().replace(/^#+\s*/, "");
  if (/^(?:N[\s./-]*A\.?|NONE|NULL|NIL|UNKNOWN|NOT AVAILABLE|HOUSE\s*#?\s*N\/A)$/u.test(text)) return "";
  // Keep Marathi letters and combining marks. Preserve numeric separators (1/2 vs 12).
  return text.replace(/[^\p{L}\p{M}\p{N}/-]+/gu, " ")
    .replace(/\s*([/-])\s*/g, "$1").trim().replace(/^[-/]+$/, "");
}

export function extractSurname(voter: Pick<HouseholdVoter, "name" | "fullName" | "lastName" | "relativeName">): string {
  const explicit = normalizeHouseholdText(voter.lastName);
  if (explicit) return explicit === "FAMILY" ? "" : explicit;

  const name = normalizeHouseholdText(voter.name || voter.fullName).replace(/^LATE\s+/, "");
  const tokens = name.split(" ");
  if (tokens.length < 2) return "";
  const last = tokens[tokens.length - 1]!;
  const relative = normalizeHouseholdText(voter.relativeName);
  const surnameFirst = tokens.length >= 3 && relative &&
    (relative === last || relative.startsWith(last + " ") || name.endsWith(" " + relative));
  const surname = surnameFirst ? tokens[0]! : last;
  return surname === "FAMILY" ? "" : surname;
}

export function householdAddress(voter: Pick<HouseholdVoter, "address" | "buildingChawl" | "street">): string {
  if (normalizeHouseholdText(voter.address)) return voter.address!.trim();
  return [voter.buildingChawl, voter.street].filter((part) => normalizeHouseholdText(part))
    .map((part) => part!.trim()).join(" ");
}

export function householdIdentity(voter: HouseholdVoter) {
  const booth = normalizeHouseholdText(voter.boothNumber);
  const address = normalizeHouseholdText(householdAddress(voter));
  const surname = extractSurname(voter);
  if (!booth || !address || !surname) return null;
  const house = normalizeHouseholdText(voter.houseNo).replace(/\s*-\s*/g, " ");
  // Structured keys cannot collide through delimiters or truncated address prefixes.
  return { booth, address, surname, house, key: JSON.stringify([booth, address, surname, house]) };
}

export const MAX_UNNUMBERED_HOUSEHOLD = 12;

function bucketsBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const token = key(row);
    if (!token) continue;
    const group = groups.get(token);
    if (group) group.push(row);
    else groups.set(token, [row]);
  }
  return groups;
}

function splitLocality<T extends HouseholdVoter>(rows: T[]): T[][] {
  const families: T[][] = [];
  for (const section of bucketsBy(rows, (row) => String(row.sectionNo ?? "unknown")).values()) {
    // A known section can separate a street when the roll carries no other evidence.
    if (section[0]?.sectionNo != null && section.length >= 2 && section.length <= MAX_UNNUMBERED_HOUSEHOLD &&
        section.every((m) => !m.serialNumber && !normalizeHouseholdText(m.relativeName))) {
      families.push(section);
      continue;
    }
    const linked = new Set<string>();
    const relatives = bucketsBy(section, (row) => normalizeHouseholdText(row.relativeName));
    for (const group of relatives.values()) {
      if (group.length < 2 || group.length > MAX_UNNUMBERED_HOUSEHOLD) continue;
      families.push(group);
      for (const member of group) linked.add(member.id);
    }

    const remaining = section.filter((v) => !linked.has(v.id) && (v.serialNumber ?? 0) > 0)
      .sort((a, b) => a.serialNumber! - b.serialNumber! || a.id.localeCompare(b.id));
    let run: T[] = [];
    for (const row of remaining) {
      const previous = run[run.length - 1];
      // Bound the whole span as well as each gap to avoid chaining an entire street.
      if (previous && (row.serialNumber! - previous.serialNumber! > 2 ||
        row.serialNumber! - run[0]!.serialNumber! >= MAX_UNNUMBERED_HOUSEHOLD ||
        run.length >= MAX_UNNUMBERED_HOUSEHOLD)) {
        if (run.length >= 2) families.push(run);
        run = [];
      }
      run.push(row);
    }
    if (run.length >= 2) families.push(run);
  }
  return families;
}

export function groupHouseholds<T extends HouseholdVoter>(voters: T[]) {
  const families: Array<{ key: string; members: T[] }> = [];
  const buckets = bucketsBy(voters, (voter) => householdIdentity(voter)?.key ?? "");
  for (const [key, members] of buckets) {
    if (members.length < 2) continue;
    if (members.length <= MAX_UNNUMBERED_HOUSEHOLD || householdIdentity(members[0]!)?.house) {
      families.push({ key, members });
      continue;
    }
    for (const subset of splitLocality(members)) {
      const firstId = subset.map((row) => row.id).sort()[0];
      families.push({ key: JSON.stringify([key, firstId]), members: subset });
    }
  }
  return families;
}
