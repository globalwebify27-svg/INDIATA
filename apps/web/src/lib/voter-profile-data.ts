import { apiFetch } from "@/lib/api-client";

export type Audit = {
  id: string;
  status: "VOTED" | "NOT_VOTED";
  actingUserId?: string;
  actingUserName: string;
  timestamp: string;
  createdAt: string;
  reason?: string;
};

export interface ProfileData {
  marathiName?: string | null;
  relation?: string | null;
  address?: string | null;
  whatsapp?: string | null;
  phone?: string | null;
  boothNumber?: string;
  electoralPart?: string;
  gender?: string;
  boothName?: string;
  booth?: {
    boothName?: string;
    pollingCentre?: string;
    pollingAddress?: string;
    latitude?: string;
    longitude?: string;
    googleMapsUrl?: string;
  };
  latitude?: string;
  longitude?: string;
  constituency?: { name: string; acNo: number };
  tagsJson?: string[];
  quickFlagsJson?: { verified: boolean; heart: boolean };
  historicalTurnoutJson?: string;
  rollVerificationStatus?: string;
  officeVisits?: { date: string; description: string; actor?: string }[];
  lastOfficeVisitAt?: string;
  officeInteractionCount?: number;
  communityGroup?: string;
  notes?: { id: string; authorName: string; text: string; createdAt: string }[];
  surveys?: { id: string; surveyor?: string; createdAt: string; feedbackNotes?: string; citizenDemands?: string; welfareScheme?: string }[];
  tickets?: { id: string; ticketNumber: string; karyakartaName?: string; category: string; description: string; assignedTo?: string; priority: string; createdAt: string; status: string; resolutionNotes?: string }[];
  slipDispatches?: { id: string; channel: string; status: string; dispatchedBy?: { name: string }; dispatchedAt: string }[];
  turnoutAudits?: Audit[];
}

export function turnoutTrail(audits: Audit[] = []) {
  return audits.map((item, index) => ({
    id: item.id,
    previousStatus: audits[index + 1]?.status,
    newStatus: item.status,
    timestamp: new Date(item.createdAt).toLocaleString("en-IN"),
    updatedBy: item.actingUserName,
    userId: item.actingUserId || "—",
    reason: item.reason,
  }));
}

export async function saveTurnout(id: string, isVoted: boolean, reason?: string) {
  const { data } = await apiFetch<{
    id: string; isVoted: boolean; votedAt?: string; votedBy?: string; turnoutAudits: Audit[];
  }>(`/voters/${encodeURIComponent(id)}/turnout`, {
    method: "PATCH", body: JSON.stringify({ isVoted, reason }),
  });
  if (data?.id !== id || data.isVoted !== isVoted) throw new Error("Turnout update was not confirmed.");
  return data;
}

export function turnoutHistory(json?: string) {
  type Entry = { year: string; date: string; status: string };
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((row): row is Entry =>
      row && typeof row === "object" && ["string", "number"].includes(typeof row.year)
      && typeof row.status === "string" && typeof row.date === "string"
    ) : [];
  } catch {
    return [];
  }
}

export function surveySummary(notes?: string) {
  if (!notes) return "";
  try {
    const values = JSON.parse(notes);
    if (!values || typeof values !== "object" || Array.isArray(values)) return notes;
    return Object.entries(values).filter(([, value]) => value !== "" && value !== null)
      .map(([key, value]) => [key.replace(/([A-Z])/g, " $1"), String(value)].join(" · ")).join("\n");
  } catch {
    return notes;
  }
}

export function confirmedWhatsAppUrl(phone: string, message: string, image = false, imageOnly = false, chooseRecipient = false) {
  if (chooseRecipient) {
    if (!message.trim()) return;
    const warning = image ? "\nAttach the downloaded slip manually." : "";
    if (!window.confirm("Choose an authorized recipient in WhatsApp and review before sending.\n\n" + message + warning)) return;
    return "https://wa.me/?text=" + encodeURIComponent(message);
  }
  if (!/^(?:\+|00)?[0-9][0-9() .-]*$/.test(phone.trim())) {
    window.alert("Please check the recipient's phone number.");
    return;
  }
  const digits = phone.replace(/[^0-9]/g, "").replace(/^00/, "").replace(/^0(?=[6-9][0-9]{9}$)/, "");
  const recipient = digits.length === 10 && !/^(?:\+|00)/.test(phone.trim()) ? "91" + digits : digits;
  if (!/^[1-9][0-9]{9,14}$/.test(recipient) || /[a-z]/i.test(phone)) {
    window.alert("A valid recipient phone number is required.");
    return;
  }
  if (!message.trim()) {
    window.alert("There are no details to share.");
    return;
  }
  const preview = [
    `Share voter information with +${recipient} on WhatsApp?`,
    message,
    image ? "The pictured voter slip will be downloaded for manual attachment." : "",
    "Confirm that the recipient is correct and you have permission to share these details.",
  ].filter(Boolean).join("\n\n");
  if (!window.confirm(preview)) return;
  return `https://wa.me/${recipient}?text=${encodeURIComponent(imageOnly ? "Please see the attached voter slip." : message)}`;
}
