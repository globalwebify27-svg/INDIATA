"use client";

export type ReportModuleKey =
  | "WAR_ROOM"
  | "LIVE_POLLING"
  | "OFFICE_ISSUES"
  | "TOTAL_VOTERS"
  | "PHONE_BOOK"
  | "KARYAKARTAS"
  | "BLO_INFO"
  | "AUDIT_TRAILS"
  | "CAMPAIGNS"
  | "VOTER_SLIPS";

export type ExportFormatOption = "EXCEL" | "PDF" | "DOCX" | "CSV";

export interface GlobalReportFilters {
  prabhaag: string;
  booth: string;
  karyakarta: string;
  dateRange: string;
}

export interface ReportDataset {
  reportTitle: string;
  subtitle: string;
  generatedAt: string;
  filterSummary: string;
  headers: string[];
  rows: string[][];
}

const SAMPLE_BOOTH_ROWS = [
  ["Booth #101", "Prabhaag 15 - Kasba Peth", "Rohit Shinde", "1,180", "912 (77.3%)", "Grade A"],
  ["Booth #102", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "1,095", "794 (72.5%)", "Grade A"],
  ["Booth #103", "Prabhaag 14 - Deccan", "Ganesh Patil", "1,240", "818 (66.0%)", "Grade B"],
  ["Booth #104", "Prabhaag 14 - Deccan", "Sandeep Kulkarni", "980", "602 (61.4%)", "Grade B"],
  ["Booth #105", "Prabhaag 16 - Shaniwar Peth", "Anjali Pawar", "1,310", "988 (75.4%)", "Grade A"],
  ["Booth #106", "Prabhaag 24 - Kothrud", "Rohit Shinde", "1,150", "598 (52.0%)", "Grade C"],
  ["Booth #107", "Prabhaag 24 - Kothrud", "Pooja Jadhav", "1,040", "688 (66.2%)", "Grade B"],
  ["Booth #108", "Prabhaag 15 - Kasba Peth", "Ganesh Patil", "1,220", "890 (73.0%)", "Grade A"],
];

const SAMPLE_VOTER_ROWS = [
  ["MH34089211", "Rajesh Kumar Verma", "Male / 42", "Booth #101", "Prabhaag 15 - Kasba Peth", "Rohit Shinde", "Strong Supporter", "VOTED"],
  ["WXE7765109", "Kavita Ashok Patil", "Female / 54", "Booth #108", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "Leaning Supporter", "NOT_VOTED"],
  ["MH34091104", "Narayan Govind Joshi", "Male / 61", "Booth #102", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "Neutral / Undecided", "VOTED"],
  ["MH34089240", "Sunita Ramesh Deshmukh", "Female / 38", "Booth #103", "Prabhaag 14 - Deccan", "Ganesh Patil", "Strong Supporter", "NOT_VOTED"],
  ["MH34090518", "Suresh Laxman Shinde", "Male / 47", "Booth #104", "Prabhaag 14 - Deccan", "Sandeep Kulkarni", "Leaning Opposition", "NOT_VOTED"],
  ["MH34092231", "Meenakshi Vijay Kale", "Female / 29", "Booth #105", "Prabhaag 16 - Shaniwar Peth", "Anjali Pawar", "Strong Supporter", "VOTED"],
];

export function buildFilteredReportDataset(
  moduleKey: ReportModuleKey,
  reportTitle: string,
  filters: GlobalReportFilters,
  rowScope?: string
): ReportDataset {
  const generatedAt = new Date().toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const filterParts = [
    `Prabhaag: ${filters.prabhaag === "ALL" ? "All Prabhaags" : filters.prabhaag}`,
    `Booth: ${filters.booth === "ALL" ? "All Booths (#101-#108)" : filters.booth}`,
    `Karyakarta: ${filters.karyakarta === "ALL" ? "All Karyakartas" : filters.karyakarta}`,
    `Range: ${filters.dateRange}`,
    ...(rowScope ? [`Scope: ${rowScope}`] : []),
  ];

  const filterBoothAndWard = (rows: string[][], boothCol: number, wardCol: number, workerCol?: number) =>
    rows.filter((r) => {
      const okBooth = filters.booth === "ALL" || r[boothCol] === filters.booth;
      const okWard = filters.prabhaag === "ALL" || r[wardCol] === filters.prabhaag;
      const okWorker =
        workerCol === undefined ||
        filters.karyakarta === "ALL" ||
        r[workerCol] === filters.karyakarta;
      return okBooth && okWard && okWorker;
    });

  let headers: string[];
  let rows: string[][];

  if (moduleKey === "WAR_ROOM" || moduleKey === "LIVE_POLLING" || moduleKey === "BLO_INFO") {
    headers = ["Booth #", "Prabhaag / Ward", "Karyakarta Lead", "Total Voters", "Turnout / Polled", "Readiness Grade"];
    rows = filterBoothAndWard(SAMPLE_BOOTH_ROWS, 0, 1, 2);
  } else if (moduleKey === "OFFICE_ISSUES") {
    headers = ["Ticket ID", "Category", "Citizen", "Booth #", "Prabhaag / Ward", "Assigned Karyakarta", "Priority / Status"];
    rows = filterBoothAndWard(
      [
        ["TKT-8491", "Water Supply", "Rajesh Verma", "Booth #101", "Prabhaag 15 - Kasba Peth", "Rohit Shinde", "HIGH • RESOLVED"],
        ["TKT-8495", "Roads & Infrastructure", "Anil Joshi", "Booth #103", "Prabhaag 14 - Deccan", "Ganesh Patil", "MEDIUM • IN_PROGRESS"],
        ["TKT-8502", "Pension & Ration", "Kavita Patil", "Booth #108", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "HIGH • NEW"],
      ],
      3,
      4,
      5
    );
  } else if (moduleKey === "CAMPAIGNS") {
    headers = ["Campaign / Channel", "Target Booths", "Prabhaag / Ward", "Coordinator", "Delivered", "Engaged / Replied"];
    rows = filterBoothAndWard(
      [
        ["WhatsApp Voter Slip Blast", "Booth #101", "Prabhaag 15 - Kasba Peth", "Rohit Shinde", "1,142", "968 Read"],
        ["DLT SMS Polling Reminder", "Booth #102", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "1,060", "32 Replies"],
        ["AI Voice Candidate Appeal", "Booth #103", "Prabhaag 14 - Deccan", "Ganesh Patil", "948", "712 Answered (DTMF 1)"],
      ],
      1,
      2,
      3
    );
  } else if (moduleKey === "AUDIT_TRAILS") {
    headers = ["Timestamp", "Action", "Module", "Booth #", "Prabhaag / Ward", "Actor", "Outcome"];
    rows = filterBoothAndWard(
      [
        ["2026-12-08 16:45", "UPDATE_VOTER_PROFILE", "Total Voters", "Booth #101", "Prabhaag 15 - Kasba Peth", "Rohit Shinde", "SUCCESS"],
        ["2026-12-08 15:20", "SEND_VOTER_SLIP_WHATSAPP", "Voter Slips", "Booth #108", "Prabhaag 15 - Kasba Peth", "Pooja Jadhav", "SUCCESS"],
        ["2026-12-08 14:10", "MARK_POLLING_VOTED", "Live Polling", "Booth #103", "Prabhaag 14 - Deccan", "Ganesh Patil", "SUCCESS"],
      ],
      3,
      4,
      5
    );
  } else if (moduleKey === "KARYAKARTAS") {
    headers = ["Karyakarta", "Booth #", "Prabhaag / Ward", "Surveys Done", "Slips Handed", "Live Status"];
    rows = filterBoothAndWard(
      [
        ["Rohit Shinde", "Booth #101", "Prabhaag 15 - Kasba Peth", "312", "845", "ONLINE"],
        ["Pooja Jadhav", "Booth #102", "Prabhaag 15 - Kasba Peth", "288", "790", "ONLINE"],
        ["Ganesh Patil", "Booth #103", "Prabhaag 14 - Deccan", "245", "610", "ONLINE"],
        ["Sandeep Kulkarni", "Booth #104", "Prabhaag 14 - Deccan", "164", "420", "STANDBY"],
        ["Anjali Pawar", "Booth #105", "Prabhaag 16 - Shaniwar Peth", "301", "880", "ONLINE"],
      ],
      1,
      2,
      0
    );
  } else {
    headers = ["EPIC No", "Voter Name", "Gender / Age", "Booth #", "Prabhaag / Ward", "Karyakarta", "Classification", "Turnout"];
    rows = filterBoothAndWard(SAMPLE_VOTER_ROWS, 3, 4, 5);
  }

  return {
    reportTitle,
    subtitle: `INDIATA Candidate Portal • Scope: ${rowScope || "Standard"}`,
    generatedAt,
    filterSummary: filterParts.join(" | "),
    headers,
    rows,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeFilename(title: string): string {
  return title
    .replace(/[^a-zA-Z0-9\s-_]/g, "")
    .trim()
    .replace(/\s+/g, "_");
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function createMinimalPdfBlob(dataset: ReportDataset): Blob {
  const lines: string[] = [
    `INDIATA REPORT: ${dataset.reportTitle}`,
    `Generated: ${dataset.generatedAt}`,
    `Filters: ${dataset.filterSummary}`,
    "------------------------------------------------------------------------",
    dataset.headers.join("  |  "),
    "------------------------------------------------------------------------",
    ...(dataset.rows.length > 0
      ? dataset.rows.map((r) => r.join("  |  "))
      : ["No records match the selected filters."]),
  ];

  const streamCommands = [
    "BT",
    "/F1 11 Tf",
    "40 770 Td",
    `15 TL`,
    ...lines.slice(0, 42).map((line, idx) =>
      idx === 0
        ? `(${escapePdfText(line)}) Tj`
        : `T* (${escapePdfText(line.slice(0, 95))}) Tj`
    ),
    "ET",
  ].join("\n");

  const obj1 = "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n";
  const obj2 = "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n";
  const obj3 =
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n";
  const obj4 = `4 0 obj\n<< /Length ${streamCommands.length} >>\nstream\n${streamCommands}\nendstream\nendobj\n`;
  const obj5 =
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";

  const header = "%PDF-1.4\n";
  const parts = [obj1, obj2, obj3, obj4, obj5];
  let offset = header.length;
  const offsets: number[] = [0];
  for (const part of parts) {
    offsets.push(offset);
    offset += part.length;
  }

  const xrefStart = offset;
  const xrefLines = [
    `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n`,
    ...offsets.slice(1).map((off) => `${String(off).padStart(10, "0")} 00000 n \n`),
  ].join("");

  const trailer = `trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  const pdfString = header + parts.join("") + xrefLines + trailer;
  return new Blob([pdfString], { type: "application/pdf" });
}

export function downloadFormattedReport(
  dataset: ReportDataset,
  format: ExportFormatOption
): string {
  const baseName = `${sanitizeFilename(dataset.reportTitle)}_${new Date()
    .toISOString()
    .slice(0, 10)}`;

  if (format === "CSV") {
    const csvLines = [
      `"Report","${dataset.reportTitle.replace(/"/g, '""')}"`,
      `"Filters","${dataset.filterSummary.replace(/"/g, '""')}"`,
      dataset.headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","),
      ...dataset.rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      ),
    ];
    const filename = `${baseName}.csv`;
    triggerBlobDownload(
      new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" }),
      filename
    );
    return filename;
  }

  if (format === "EXCEL") {
    const tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="utf-8" /></head>
        <body>
          <h3>${escapeHtml(dataset.reportTitle)}</h3>
          <p><strong>Generated:</strong> ${escapeHtml(dataset.generatedAt)}<br/>
             <strong>Filters:</strong> ${escapeHtml(dataset.filterSummary)}</p>
          <table border="1" cellspacing="0" cellpadding="6">
            <thead>
              <tr style="background:#EFF6FF;font-weight:bold;">
                ${dataset.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${dataset.rows
                .map(
                  (r) =>
                    `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`
                )
                .join("")}
            </tbody>
          </table>
        </body>
      </html>`;
    const filename = `${baseName}.xls`;
    triggerBlobDownload(
      new Blob(["\uFEFF" + tableHtml], { type: "application/vnd.ms-excel;charset=utf-8;" }),
      filename
    );
    return filename;
  }

  if (format === "DOCX") {
    const wordHtml = `
      <html xmlns:w="urn:schemas-microsoft-com:office:word">
        <head><meta charset="utf-8" /><title>${escapeHtml(dataset.reportTitle)}</title></head>
        <body style="font-family:Calibri,Arial,sans-serif;padding:24px;">
          <h2 style="color:#1E3A8A;">${escapeHtml(dataset.reportTitle)}</h2>
          <p style="font-size:12px;color:#475569;">
            ${escapeHtml(dataset.subtitle)}<br/>
            <strong>Generated:</strong> ${escapeHtml(dataset.generatedAt)}<br/>
            <strong>Applied Filters:</strong> ${escapeHtml(dataset.filterSummary)}
          </p>
          <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#F1F5F9;">
                ${dataset.headers.map((h) => `<th align="left">${escapeHtml(h)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${dataset.rows
                .map(
                  (r) =>
                    `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`
                )
                .join("")}
            </tbody>
          </table>
        </body>
      </html>`;
    const filename = `${baseName}.doc`;
    triggerBlobDownload(
      new Blob(["\uFEFF" + wordHtml], { type: "application/msword;charset=utf-8;" }),
      filename
    );
    return filename;
  }

  // PDF format
  const filename = `${baseName}.pdf`;
  triggerBlobDownload(createMinimalPdfBlob(dataset), filename);
  return filename;
}
