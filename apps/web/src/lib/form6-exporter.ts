"use client";

import * as XLSX from "xlsx";
import {
  type Form6RegistrationRecord,
  calculateAgeYears,
  formatSubmittedDate,
  getFullAddress,
  getFullNameEn,
  getFullNameLocal,
  getRelationShortTag,
  resolveUploadUrl,
} from "@/components/candidate/modules/new-voter-registration/types";

export function exportForm6RowsToSheet(
  records: Form6RegistrationRecord[],
  format: "CSV" | "EXCEL"
) {
  const rows = records.map((r) => ({
    "Application ID": r.applicationNo,
    "Full Name (English)": getFullNameEn(r),
    "Full Name (Local)": getFullNameLocal(r),
    "Relative Relation": r.relativeType,
    "Relative Name": r.relativeName,
    DOB: r.dob,
    Age: calculateAgeYears(r.dob),
    Gender: r.gender,
    Mobile: r.mobile,
    Email: r.email || "",
    "Contact Belongs To": r.contactBelongsTo,
    Address: getFullAddress(r),
    "Residing Since": [r.residingSinceMonth, r.residingSinceYear]
      .filter(Boolean)
      .join(" "),
    "Aadhaar Status": r.hasAadhaar
      ? r.aadhaarMasked || "Provided"
      : "No Aadhaar Card",
    "Disability Details": r.hasDisability
      ? `${r.disabilityCategory || "Yes"} (${r.disabilityPercentage ?? 0}%)`
      : "No",
    "Family EPIC": r.familyMemberEpic || "",
    Source: r.source === "LINK" ? "Via Link" : "Manual",
    Status: r.status,
    "Submitted On": formatSubmittedDate(r.submittedAt),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Form 6 Registrations");

  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "CSV") {
    XLSX.writeFile(wb, `new-voter-registrations-${stamp}.csv`, {
      bookType: "csv",
    });
  } else {
    XLSX.writeFile(wb, `new-voter-registrations-${stamp}.xlsx`, {
      bookType: "xlsx",
    });
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length < 2) return null;
    const base64 = parts[1] || "";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function fetchUrlAsBytes(url: string): Promise<Uint8Array | null> {
  try {
    const resolved = resolveUploadUrl(url);
    if (!resolved) return null;
    if (resolved.startsWith("data:")) {
      return dataUrlToUint8Array(resolved);
    }
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function buildSingleJpegPagePdf(
  jpegBytes: Uint8Array,
  imgWidth: number,
  imgHeight: number
): Uint8Array {
  const pageWidth = 595; // A4 pt
  const pageHeight = 842; // A4 pt

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    bytePos += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const markObj = (id: number) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
  };

  // 1: Catalog
  markObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  markObj(2);
  pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  markObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (JPEG)
  markObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Content stream drawing the page image full-bleed inside A4
  const content = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im1 Do\nQ\n`;
  markObj(5);
  pushStr(`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  const xrefOffset = bytePos;
  pushStr(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) {
    const off = String(offsets[i] || 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const result = new Uint8Array(totalLen);
  let ptr = 0;
  for (const c of chunks) {
    result.set(c, ptr);
    ptr += c.length;
  }
  return result;
}

export async function generateForm6PdfBytes(
  rec: Form6RegistrationRecord
): Promise<Uint8Array> {
  const w = 1240;
  const h = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8Array();

  // White paper background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  // Header band
  ctx.fillStyle = "#1e3a8a";
  ctx.fillRect(50, 50, w - 100, 150);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText("ELECTION FORM 6 — NEW VOTER REGISTRATION SUMMARY", 90, 115);
  ctx.font = "600 22px sans-serif";
  ctx.fillStyle = "#bfdbfe";
  ctx.fillText(
    `Application No: ${rec.applicationNo}  •  Source: ${
      rec.source === "LINK" ? "Shareable Link" : "Portal Entry"
    }  •  Submitted: ${formatSubmittedDate(rec.submittedAt)}`,
    90,
    162
  );

  // Applicant Passport Photo Box (top right below header)
  const photoX = w - 290;
  const photoY = 235;
  const photoW = 240;
  const photoH = 290;
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  if (rec.photoUrl) {
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = resolveUploadUrl(rec.photoUrl);
    });
    if (img) {
      ctx.drawImage(img, photoX + 4, photoY + 4, photoW - 8, photoH - 8);
    }
  } else {
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(photoX + 2, photoY + 2, photoW - 4, photoH - 4);
    ctx.fillStyle = "#475569";
    ctx.font = "bold 52px sans-serif";
    ctx.textAlign = "center";
    const initials = `${rec.firstNameEn[0] || "A"}${rec.lastNameEn[0] || "V"}`.toUpperCase();
    ctx.fillText(initials, photoX + photoW / 2, photoY + photoH / 2 + 12);
    ctx.font = "600 18px sans-serif";
    ctx.fillText("Passport Photo", photoX + photoW / 2, photoY + photoH - 28);
    ctx.textAlign = "left";
  }

  // Details Key-Value Grid
  const fullNameEn = getFullNameEn(rec);
  const fullNameLocal = getFullNameLocal(rec);
  const fields: Array<[string, string]> = [
    ["Applicant Full Name (English)", fullNameEn || "—"],
    ["Applicant Name (Official Language)", fullNameLocal || "—"],
    [
      "Relative's Name & Relation",
      `${rec.relativeName} (${getRelationShortTag(rec.relativeType)} / ${rec.relativeType})`,
    ],
    ["Date of Birth & Age", `${rec.dob || "—"} (${calculateAgeYears(rec.dob)} yrs)`],
    ["Gender", rec.gender],
    [
      "Place of Birth",
      [rec.birthVillage, rec.birthDistrict, rec.birthState].filter(Boolean).join(", ") || "—",
    ],
    ["Mobile Number", `${rec.mobile} (${rec.contactBelongsTo})`],
    ["Email ID", rec.email || "—"],
    ["Present Residential Address", getFullAddress(rec) || "—"],
    [
      "Residing Since",
      [rec.residingSinceMonth, rec.residingSinceYear].filter(Boolean).join(" ") || "—",
    ],
    [
      "Aadhaar Number",
      rec.hasAadhaar
        ? rec.aadhaarMasked || "Provided"
        : "Applicant does not have an Aadhaar card",
    ],
    [
      "Disability Details",
      rec.hasDisability
        ? `${rec.disabilityCategory || "Declared"} (${rec.disabilityPercentage ?? 0}%)`
        : "None",
    ],
    [
      "Family Member Enrolled",
      rec.familyMemberName || rec.familyMemberEpic
        ? `${rec.familyMemberName || "—"} (EPIC: ${rec.familyMemberEpic || "—"})`
        : "—",
    ],
    [
      "Proof of Age Document",
      `${rec.ageProofType || "—"} (${rec.ageProofFileName || "Not attached"})`,
    ],
    [
      "Proof of Address Document",
      `${rec.addressProofType || "—"} (${rec.addressProofFileName || "Not attached"})`,
    ],
  ];

  let y = 250;
  for (let i = 0; i < fields.length; i++) {
    const pair = fields[i];
    if (!pair) continue;
    const [label, value] = pair;
    const maxW = i < 5 ? w - 380 : w - 120;

    ctx.fillStyle = i % 2 === 0 ? "#f8fafc" : "#ffffff";
    ctx.fillRect(60, y, maxW, 74);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, y, maxW, 74);

    ctx.fillStyle = "#64748b";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(label.toUpperCase(), 78, y + 26);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 23px sans-serif";
    const clipped = value.length > 68 ? `${value.slice(0, 65)}...` : value;
    ctx.fillText(clipped, 78, y + 58);

    y += 84;
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "600 18px sans-serif";
  ctx.fillText(
    "Generated by INDIATA Candidate Portal — New Voter Registration (Form 6) Module",
    60,
    h - 60
  );

  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.9);
  const jpegBytes = dataUrlToUint8Array(jpegDataUrl);
  if (!jpegBytes) return new Uint8Array();
  return buildSingleJpegPagePdf(jpegBytes, w, h);
}

function downloadUint8Array(bytes: Uint8Array, filename: string, mimeType: string) {
  const safeCopy = new Uint8Array(bytes);
  const blob = new Blob([safeCopy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadForm6SummaryPdf(rec: Form6RegistrationRecord) {
  const pdfBytes = await generateForm6PdfBytes(rec);
  const safeName = getFullNameEn(rec).replace(/[^a-z0-9]/gi, "_") || rec.applicationNo;
  downloadUint8Array(pdfBytes, `Form6_Summary_${safeName}.pdf`, "application/pdf");
}

// Pure TypeScript CRC32 + STORE ZIP builder (standards-compliant PKZIP)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (CRC_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipArchive(
  entries: Array<{ name: string; data: Uint8Array }>
): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of [...localParts, ...centralParts, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export async function downloadForm6CompletePacketZip(
  rec: Form6RegistrationRecord
) {
  const safeName = getFullNameEn(rec).replace(/[^a-z0-9]/gi, "_") || rec.applicationNo;
  const entries: Array<{ name: string; data: Uint8Array }> = [];

  const pdfBytes = await generateForm6PdfBytes(rec);
  entries.push({ name: `Form6_Summary_${safeName}.pdf`, data: pdfBytes });

  const enc = new TextEncoder();

  if (rec.photoUrl) {
    const bytes = await fetchUrlAsBytes(rec.photoUrl);
    if (bytes) {
      entries.push({
        name: rec.photoFileName || `Passport_Photo_${safeName}.jpg`,
        data: bytes,
      });
    }
  }
  if (rec.ageProofUrl) {
    const bytes = await fetchUrlAsBytes(rec.ageProofUrl);
    if (bytes) {
      entries.push({
        name: rec.ageProofFileName || `Age_Proof_${safeName}.pdf`,
        data: bytes,
      });
    }
  } else if (rec.ageProofFileName) {
    entries.push({
      name: `${rec.ageProofFileName}.txt`,
      data: enc.encode(
        `Proof of Age Document: ${rec.ageProofType || "Declared"}\nFile: ${rec.ageProofFileName}\nApplication: ${rec.applicationNo}`
      ),
    });
  }

  if (rec.addressProofUrl) {
    const bytes = await fetchUrlAsBytes(rec.addressProofUrl);
    if (bytes) {
      entries.push({
        name: rec.addressProofFileName || `Address_Proof_${safeName}.pdf`,
        data: bytes,
      });
    }
  } else if (rec.addressProofFileName) {
    entries.push({
      name: `${rec.addressProofFileName}.txt`,
      data: enc.encode(
        `Proof of Address Document: ${rec.addressProofType || "Declared"}\nFile: ${rec.addressProofFileName}\nApplication: ${rec.applicationNo}`
      ),
    });
  }

  const zipBytes = buildZipArchive(entries);
  downloadUint8Array(
    zipBytes,
    `Form6_Packet_${safeName}.zip`,
    "application/zip"
  );
}
