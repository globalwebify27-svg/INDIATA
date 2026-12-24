import type { ExcelVoterRowDto } from "@rajtantra/common-types";
import * as XLSX from "xlsx";

const ROWS_PER_WINDOW = 5_000;

const HEADERS = {
  acNo: ["AC_NO", "acNo"],
  partNo: ["PART_NO", "partNo", "BoothNo"],
  slnoInPart: ["SLNOINPART", "serialNo", "SrNo"],
  sectionNo: ["section_no", "sectionNo"],
  firstName: ["APPLICANT_FIRST_NAME", "firstName"],
  lastName: ["APPLICANT_LAST_NAME", "lastName"],
  fullName: ["fullName", "name", "VoterName", "ENGLISH_NAME", "Applicant Full Name in English"],
  firstNameLocal: ["APPLICANT_FIRST_NAME_L1", "firstNameLocal"],
  lastNameLocal: ["APPLICANT_LAST_NAME_L1", "lastNameLocal"],
  marathiName: ["marathiName", "MARATHI_NAME", "LOCAL_NAME", "Applicant Full Name Marathi"],
  age: ["AGE"],
  epicId: ["EPIC_NUMBER", "epicId", "EPIC_NO", "epicNo"],
  relation: ["RELATION_TYPE", "relation"],
  relativeName: ["RELATION_NAME", "relativeName"],
  relativeNameLocal: ["RELATION_NAME_L1", "relativeNameLocal"],
  relativeLastName: ["RELATION_L_NAME", "relativeLastName"],
  relativeLastNameLocal: ["RLN_L_NM_V1", "relativeLastNameLocal"],
  gender: ["GENDER", "SEX"],
  houseNo: ["hno", "HOUSE_NO", "houseNo"],
  address: ["v_address_en", "address", "ADDRESS_EN"],
  marathiAddress: ["v_address", "marathiAddress", "ADDRESS_L1"],
  boothName: ["EnglishBoothAddress", "boothName", "BOOTH_NAME"],
  boothNameMarathi: ["BoothName", "boothNameMarathi"],
  pollingAddress: ["EnglishBoothAddress", "pollingAddress"],
  ward: ["ward"],
  prabhaag: ["prabhaag"],
  phone: ["phone", "mobile"],
};

type SheetColumns = Record<keyof typeof HEADERS, string[]>;
type RawSheetRow = Record<string, unknown> & { __rowNum__: number };

export type ElectoralWorkbookMessage =
  | { type: "rows"; rows: ExcelVoterRowDto[] }
  | { type: "complete"; sheetName: string }
  | { type: "error"; message: string };

function normalizeHeader(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function resolveColumns(headers: RawSheetRow): SheetColumns {
  const columnsByHeader = new Map<string, string[]>();
  for (const [column, value] of Object.entries(headers)) {
    const header = normalizeHeader(value);
    if (!header) continue;
    const columns = columnsByHeader.get(header) ?? [];
    columns.push(column);
    columnsByHeader.set(header, columns);
  }

  const columns = {} as SheetColumns;
  for (const field of Object.keys(HEADERS) as (keyof SheetColumns)[]) {
    columns[field] = HEADERS[field].flatMap((alias) => columnsByHeader.get(normalizeHeader(alias)) ?? []);
  }
  return columns;
}

function pickCol(raw: RawSheetRow, columns: string[]): string {
  for (const column of columns) {
    const value = String(raw[column] ?? "").trim();
    if (value) return value;
  }
  return "";
}

function mapRawSheetRow(raw: RawSheetRow, columns: SheetColumns, index: number): ExcelVoterRowDto {
  const acNo = Number(pickCol(raw, columns.acNo)) || 162;
  const partNo = Number(pickCol(raw, columns.partNo)) || 1;
  const slnoInPart = Number(pickCol(raw, columns.slnoInPart)) || index + 1;
  const section = pickCol(raw, columns.sectionNo);
  const firstName = pickCol(raw, columns.firstName);
  const lastName = pickCol(raw, columns.lastName);
  const firstNameLocal = pickCol(raw, columns.firstNameLocal);
  const lastNameLocal = pickCol(raw, columns.lastNameLocal);
  const name = pickCol(raw, columns.fullName) || [firstName, lastName].filter(Boolean).join(" ");
  const marathiName = pickCol(raw, columns.marathiName) ||
    [firstNameLocal, lastNameLocal].filter(Boolean).join(" ");
  const age = Number(pickCol(raw, columns.age));

  return {
    sourceRowNumber: raw.__rowNum__ + 1,
    acNo,
    partNo,
    slnoInPart,
    ...(section ? { sectionNo: Number(section) || 0 } : {}),
    epicId: pickCol(raw, columns.epicId) || null,
    firstName: firstName || null,
    firstNameLocal: firstNameLocal || null,
    lastName: lastName || null,
    lastNameLocal: lastNameLocal || null,
    name: name || null,
    marathiName: marathiName || null,
    relation: pickCol(raw, columns.relation) || null,
    relativeName: pickCol(raw, columns.relativeName) || null,
    relativeNameLocal: pickCol(raw, columns.relativeNameLocal) || null,
    relativeLastName: pickCol(raw, columns.relativeLastName) || null,
    relativeLastNameLocal: pickCol(raw, columns.relativeLastNameLocal) || null,
    age: age && Number.isFinite(age) ? age : null,
    gender: pickCol(raw, columns.gender) || null,
    houseNo: pickCol(raw, columns.houseNo) || null,
    address: pickCol(raw, columns.address) || null,
    marathiAddress: pickCol(raw, columns.marathiAddress) || null,
    boothName: pickCol(raw, columns.boothName) || null,
    boothNameMarathi: pickCol(raw, columns.boothNameMarathi) || null,
    pollingAddress: pickCol(raw, columns.pollingAddress) || null,
    ward: pickCol(raw, columns.ward) || null,
    prabhaag: pickCol(raw, columns.prabhaag) || null,
    phone: pickCol(raw, columns.phone) || null,
  };
}

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    const buffer = await file.arrayBuffer();
    const { SheetNames } = XLSX.read(buffer, { type: "array", bookSheets: true });
    const sheetName = SheetNames.find((name) => normalizeHeader(name) === "query3") ?? SheetNames[0];
    if (!sheetName) throw new Error("No worksheet found in the selected file.");

    const workbook = XLSX.read(buffer, {
      type: "array",
      sheets: sheetName,
      dense: true,
      cellHTML: false,
      cellText: false,
      cellFormula: false,
    });
    const sheet = workbook.Sheets[sheetName];
    if (!sheet?.["!ref"]) throw new Error("The selected worksheet contains no readable cells.");

    const range = XLSX.utils.decode_range(sheet["!ref"]);
    let columns: SheetColumns | undefined;
    let rowCount = 0;
    let constituency: number | undefined;
    for (let start = range.s.r; start <= range.e.r; start += ROWS_PER_WINDOW) {
      // Column letters keep duplicate headers distinct and expose SheetJS's physical row number.
      const rawRows = XLSX.utils.sheet_to_json<RawSheetRow>(sheet, {
        header: "A",
        range: {
          s: { r: start, c: range.s.c },
          e: { r: Math.min(start + ROWS_PER_WINDOW - 1, range.e.r), c: range.e.c },
        },
      });
      const firstRow = rawRows[0];
      if (!firstRow) continue;
      if (!columns) {
        columns = resolveColumns(firstRow);
        rawRows.shift();
      }
      const sheetColumns = columns;
      const rows = rawRows.map((raw) => mapRawSheetRow(raw, sheetColumns, rowCount++));
      constituency ??= rows[0]?.acNo;
      if (rows.some((row) => row.acNo !== constituency)) {
        throw new Error("Upload one assembly constituency per import.");
      }
      if (rows.length) self.postMessage({ type: "rows", rows } satisfies ElectoralWorkbookMessage);
    }

    if (!rowCount) throw new Error("The selected worksheet has no voter rows.");
    self.postMessage({ type: "complete", sheetName } satisfies ElectoralWorkbookMessage);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read Excel/CSV file.";
    self.postMessage({ type: "error", message } satisfies ElectoralWorkbookMessage);
  }
};
