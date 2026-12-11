"use client";

import { downloadFormattedReport } from "./report-exporter";

export interface ExportablePhoneBookRow {
  name: string;
  phone: string;
  boothNumber?: string | number | null;
  linkedEpicId?: string | null;
  matchStatus?: string | null;
  politicalLeaning?: string | null;
  source?: string | null;
  ownerLabel?: string | null;
}

export function normalizePhoneLast10Digits(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function buildVCardContent(rows: ExportablePhoneBookRow[]): string {
  return rows
    .map((c) => {
      const fn = (c.name || "Voter Contact").replace(/[\r\n;]/g, " ");
      const tel = (c.phone || "").trim();
      const noteParts = [
        c.boothNumber ? `Booth ${String(c.boothNumber).replace(/^#/, "")}` : null,
        c.linkedEpicId ? `EPIC ${c.linkedEpicId}` : null,
        c.politicalLeaning ? `Sentiment: ${c.politicalLeaning}` : null,
        c.ownerLabel ? `Owner: ${c.ownerLabel}` : null,
      ].filter(Boolean);

      return [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `FN:${fn}`,
        tel ? `TEL;TYPE=CELL:${tel}` : null,
        noteParts.length > 0 ? `NOTE:${noteParts.join(" | ")}` : null,
        "END:VCARD",
      ]
        .filter(Boolean)
        .join("\r\n");
    })
    .join("\r\n");
}

export function exportPhoneBookRows(
  rows: ExportablePhoneBookRow[],
  format: "CSV" | "EXCEL" | "VCF",
  options: {
    reportTitle: string;
    filterSummary: string;
    includeOwnerColumn?: boolean;
  },
): string {
  const includeOwner = Boolean(options.includeOwnerColumn);

  if (format === "VCF") {
    const vcfStr = buildVCardContent(rows);
    const filename = `${options.reportTitle.replace(/[^a-zA-Z0-9_-]+/g, "_")}_${new Date()
      .toISOString()
      .slice(0, 10)}.vcf`;
    const blob = new Blob([vcfStr], { type: "text/vcard;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return filename;
  }

  const headers = [
    "Contact Name",
    "Mobile Number",
    "Voter Roll Match Status",
    "EPIC ID",
    "Assigned Booth",
    "Political Leaning",
    "Sync Source",
    ...(includeOwner ? ["Synced From / Owner"] : []),
  ];

  const tableRows = rows.map((r) => [
    r.name || "-",
    r.phone || "No Phone",
    r.matchStatus || (r.linkedEpicId ? "MATCHED" : "UNMAPPED"),
    r.linkedEpicId || "-",
    r.boothNumber ? `#${String(r.boothNumber).replace(/^#/, "")}` : "-",
    r.politicalLeaning || "Unmapped",
    r.source || "MOBILE_SYNC",
    ...(includeOwner ? [r.ownerLabel || "-"] : []),
  ]);

  return downloadFormattedReport(
    {
      reportTitle: options.reportTitle,
      subtitle: `Phone Book Directory (${rows.length} contacts)`,
      generatedAt: new Date().toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      filterSummary: options.filterSummary,
      headers,
      rows: tableRows,
    },
    format,
  );
}
