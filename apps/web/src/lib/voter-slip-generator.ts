"use client";

import type { ElectorRecord } from "@/components/candidate/modules/voter-management-view";
import type { LinkedFamilyMemberItem } from "@/components/candidate/modules/voter-profile-detail-view";
import type { PortalProfileSettings } from "@/lib/portal-settings-store";

export type WhatsAppSlipOption = "FAMILY" | "TEXT" | "IMAGE" | "TEXT_IMAGE";
export type PrintSlipOption = "INDIVIDUAL" | "FAMILY";

export interface SlipFamilyTarget {
  id: string;
  fullName: string;
  hindiName?: string;
  epicNumber: string;
  partNo: number;
  serialNo: number;
  age: number;
  gender: string;
  relativeName: string;
  relativeHindiName?: string;
  boothNumber: number;
  pollingStation: string;
  constituency: string;
  constituencyNo: string;
  karyakartaName?: string;
  mobile?: string;
}

export function normalizeSlipTargets(
  primaryVoter: ElectorRecord,
  familyMembers?: LinkedFamilyMemberItem[]
): SlipFamilyTarget[] {
  const baseTarget: SlipFamilyTarget = {
    id: primaryVoter.id,
    fullName: primaryVoter.fullName,
    hindiName: primaryVoter.hindiName,
    epicNumber: primaryVoter.epicNumber,
    partNo: primaryVoter.partNo || 0,
    serialNo: primaryVoter.serialNo || 0,
    age: primaryVoter.age,
    gender: primaryVoter.gender,
    relativeName: primaryVoter.relativeName || "N/A",
    relativeHindiName: primaryVoter.relativeHindiName,
    boothNumber: primaryVoter.boothNumber,
    pollingStation: primaryVoter.pollingStation,
    constituency: primaryVoter.constituency || "—",
    constituencyNo: primaryVoter.constituencyNo || "—",
    karyakartaName: primaryVoter.karyakartaName,
    mobile: primaryVoter.mobile,
  };

  if (!familyMembers || familyMembers.length === 0) {
    return [baseTarget];
  }

  const seen = new Set<string>();
  const targets: SlipFamilyTarget[] = [];

  for (const m of familyMembers) {
    const key = m.id || m.epicId;
    if (!key || seen.has(key)) continue;
    seen.add(key);

    if (m.id === primaryVoter.id) {
      targets.push(baseTarget);
    } else {
      targets.push({
        id: m.id,
        fullName: m.name,
        hindiName: m.marathiName,
        epicNumber: m.epicId,
        partNo: Number(m.boothNumber) === primaryVoter.boothNumber ? primaryVoter.partNo || 0 : 0,
        serialNo: m.serialNumber || 0,
        age: m.age,
        gender: m.gender,
        relativeName: "—",
        boothNumber: Number(m.boothNumber) || 0,
        pollingStation: Number(m.boothNumber) === primaryVoter.boothNumber ? primaryVoter.pollingStation : "—",
        constituency: primaryVoter.constituency || "—",
        constituencyNo: primaryVoter.constituencyNo || "—",
        karyakartaName: primaryVoter.karyakartaName,
        mobile: m.phone || undefined,
      });
    }
  }

  if (!seen.has(primaryVoter.id)) {
    targets.unshift(baseTarget);
  }

  return targets;
}

export function buildIndividualWhatsAppText(
  voter: SlipFamilyTarget,
  settings: PortalProfileSettings
): string {
  const lines = [
    `*${settings.partyNameLocal || settings.partyNameEn} — Voter Information Slip / मतदाता पर्ची*`,
    `Candidate: *${settings.candidateNameEn}*${settings.candidateNameLocal ? ` (${settings.candidateNameLocal})` : ""}`,
    ``,
    `Name / नाव: *${voter.fullName || "—"}*${voter.hindiName ? ` (${voter.hindiName})` : ""}`,
    `EPIC No.: *${voter.epicNumber || "—"}*`,
    `Assembly: ${voter.constituencyNo} - ${voter.constituency}`,
    `Part No.: *${voter.partNo || "—"}* | Serial No.: *${voter.serialNo || "—"}*`,
    `Age / Gender: ${voter.age || "—"} yrs • ${voter.gender || "—"}`,
    `Relative: ${voter.relativeName || "—"}`,
    `Polling Booth: *Booth #${voter.boothNumber || "—"}* — ${voter.pollingStation || "—"}`,
    `Voting Time: ${settings.pollingStartTime || "07:00 AM"} to ${settings.pollingEndTime || "06:00 PM"}`,
  ];

  if (settings.slipConfig?.slipUrl) {
    lines.push(`Digital Slip: ${settings.slipConfig.slipUrl}`);
  }
  lines.push(
    `Assistance: ${voter.karyakartaName || "Booth Team"} (${settings.supportHelplinePhone || settings.primaryWhatsAppPhone || "—"})`
  );

  return lines.join("\n");
}

export function buildFamilyWhatsAppText(
  primaryVoter: SlipFamilyTarget,
  members: SlipFamilyTarget[],
  settings: PortalProfileSettings
): string {
  const header = [
    `*${settings.partyNameLocal || settings.partyNameEn} — Family Voter Slip (${members.length} Members)*`,
    `Candidate: *${settings.candidateNameEn}*`,
    `Assembly: ${primaryVoter.constituencyNo} - ${primaryVoter.constituency}`,
    `Polling Station: *Booth #${primaryVoter.boothNumber || "—"}* — ${primaryVoter.pollingStation || "—"}`,
    `Voting Time: ${settings.pollingStartTime || "07:00 AM"} to ${settings.pollingEndTime || "06:00 PM"}`,
    `--------------------------------`,
  ];

  const memberBlocks = members.map((m, idx) => {
    const localPart = m.hindiName ? ` (${m.hindiName})` : "";
    return `${idx + 1}. *${m.fullName || "—"}*${localPart}\n   EPIC: *${m.epicNumber || "—"}* | Part: ${m.partNo || "—"} | Sr: *#${m.serialNo || "—"}* | ${m.age || "—"}y ${m.gender || "—"}`;
  });

  const footer = [
    `--------------------------------`,
    `Total Family Slips: *${members.length}*`,
    ...(settings.slipConfig?.slipUrl ? [`Digital Slip Link: ${settings.slipConfig.slipUrl}`] : []),
    `Helpline: ${settings.supportHelplinePhone || settings.primaryWhatsAppPhone || "—"}`,
  ];

  return [...header, ...memberBlocks, ...footer].join("\n");
}

export function generateVoterSlipPngDataUrl(
  voter: SlipFamilyTarget,
  settings: PortalProfileSettings
): string {
  if (typeof document === "undefined") return "";

  const width = 680;
  const height = 880;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  // Outer border
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Header band
  ctx.fillStyle = "#1d4ed8";
  ctx.fillRect(22, 22, width - 44, 120);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(
    `${settings.partyNameLocal || ""} ${settings.partyNameEn || "INDIATA"}`.trim(),
    width / 2,
    62
  );
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("Voter Information Slip / मतदाता पर्ची", width / 2, 96);
  ctx.font = "600 15px sans-serif";
  ctx.fillStyle = "#dbeafe";
  ctx.fillText(`Candidate: ${settings.candidateNameEn}`, width / 2, 124);

  // Voting time banner
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(40, 160, width - 80, 64);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(40, 160, width - 80, 64);
  ctx.setLineDash([]);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText("Official Polling Information", width / 2, 188);
  ctx.font = "600 15px sans-serif";
  ctx.fillStyle = "#334155";
  ctx.fillText(
    `Timings: ${settings.pollingStartTime || "07:00 AM"} - ${settings.pollingEndTime || "06:00 PM"}`,
    width / 2,
    212
  );

  // Voter Details Rows
  const rows: Array<[string, string]> = [
    ["Assembly / विधानसभा", `${voter.constituencyNo} - ${voter.constituency}`],
    ["Part No. / भाग क्र.", String(voter.partNo)],
    ["Serial No. / अनुक्रमांक", String(voter.serialNo)],
    [
      "Voter Name / मतदार नाव",
      `${voter.fullName || "—"}${voter.hindiName ? ` (${voter.hindiName})` : ""}`,
    ],
    ["EPIC No. / ओळखपत्र क्र.", voter.epicNumber],
    ["Age & Gender / वय-लिंग", `${voter.age || "—"} yrs • ${voter.gender || "—"}`],
    ["Relative / नातेवाईक", voter.relativeName || "N/A"],
    ["Polling Booth / मतदान केंद्र", `Booth #${voter.boothNumber || "—"} - ${voter.pollingStation || "—"}`],
    [
      "Karyakarta Help / संपर्क",
      `${voter.karyakartaName || "Booth Team"} • ${settings.supportHelplinePhone || "—"}`,
    ],
  ];

  let y = 256;
  const rowH = 56;
  ctx.textAlign = "left";

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const [label, value] = row;
    ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#f8fafc";
    ctx.fillRect(40, y, width - 80, rowH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(40, y, width - 80, rowH);

    ctx.fillStyle = "#64748b";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText(label, 54, y + 20);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px sans-serif";
    const clipped = value.length > 52 ? `${value.slice(0, 49)}...` : value;
    ctx.fillText(clipped, 54, y + 42);
    y += rowH;
  }

  // Footer note
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "center";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText(
    "कृपया मतदान करताना आपले मतदार ओळखपत्र किंवा अधिकृत ओळखपत्र सोबत ठेवा.",
    width / 2,
    height - 54
  );

  return canvas.toDataURL("image/png");
}

export function triggerDataUrlDownload(dataUrl: string, filename: string) {
  if (typeof document === "undefined" || !dataUrl) return;
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File | null> {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], filename, { type: "image/png" });
  } catch {
    return null;
  }
}
