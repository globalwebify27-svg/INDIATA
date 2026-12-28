"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  Phone,
  Search,
  MessageCircle,
  User,
  X,
  Send,
  Sparkles,
  PhoneCall,
  PhoneOff,
  Copy,
  Plus,
  Download,
  ChevronDown,
  FileText,
  FileSpreadsheet,
  Smartphone,
  CheckCircle2,
  Link2,
  UserPlus,
} from "lucide-react";
import { useKaryakartaAuth } from "../../../karyakarta/context/karyakarta-auth-context";
import { useKaryakartaLanguage } from "../../../karyakarta/context/karyakarta-language-context";
import { useToast } from "@/context/toast-context";
import { MOCK_SCOPED_VOTERS, MOCK_BOOTHS, MOCK_ACTIVITIES, MOCK_ISSUES } from "../../../karyakarta/data/mock-karyakarta-data";
import {
  VoterRecord,
  VOTER_CLASSIFICATION_META,
  normalizeVoterClassification,
} from "../../../karyakarta/types/karyakarta.types";
import { CentralVoterProfile } from "../../../karyakarta/components/voters/central-voter-profile";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { mapDbVoterToRecord } from "@/karyakarta/utils/map-db-voter";
import {
  exportPhoneBookRows,
  normalizePhoneLast10Digits,
} from "@/lib/phone-book-export";

interface KaryakartaPhoneBookEntry {
  id: string;
  ownerUserId: string;
  familyName?: string;
  notes?: string;
  name: string;
  marathiName?: string;
  phone: string;
  normalizedPhone: string;
  source: "MOBILE_SYNC" | "MANUAL_ADD";
  matchStatus: "MATCHED" | "UNMAPPED";
  linkedVoterId?: string | null;
  linkedEpicId?: string | null;
  boothNumber?: string | null;
  politicalLeaning?: VoterRecord["classification"] | null;
  syncedAt: string;
  linkedVoterRecord?: VoterRecord | null;
}

interface WhatsAppTemplate {
  id: string;
  title: string;
  description: string;
  getText: (entry: KaryakartaPhoneBookEntry, candidateName: string) => string;
}

const WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: "polling-station",
    title: "Polling Station & Booth Info",
    description: "Send official booth location and serial details",
    getText: (entry, cand) =>
      `सादर नमस्कार ${entry.name},\n\nआगामी निवडणुकीसाठी आपली मतदान माहिती खालीलप्रमाणे:\n• नाव: ${entry.name}\n${
        entry.linkedEpicId ? `• EPIC ID: ${entry.linkedEpicId}\n` : ""
      }• मतदान केंद्र: ${entry.boothNumber ? `Booth #${entry.boothNumber.replace(/^#/, "")}` : "Assigned Polling Station"}\n\nकृपया वेळेवर मतदान करा!\n— ${cand} प्रचार कार्यालय व कार्यकर्ता पथक.`,
  },
  {
    id: "greeting",
    title: "Candidate Namaskar & Greetings",
    description: "Personalized constituency greetings from candidate",
    getText: (entry, cand) =>
      `सस्नेह नमस्कार ${entry.name},\n\nआपले उमेदवार ${cand} यांच्या वतीने हार्दिक शुभेच्छा. आपल्या प्रभागातील पाणी, रस्ते, स्वच्छता व शासकीय योजनांच्या मदतीसाठी आम्हाला संपर्क करा.\n\nधन्यवाद,\n${cand} जनसंपर्क कक्ष`,
  },
  {
    id: "visit-followup",
    title: "Doorstep Survey Follow-up",
    description: "Follow up on citizen requests and welfare schemes",
    getText: (entry, cand) =>
      `नमस्कार ${entry.name},\n\nआजच्या भेटीबद्दल मनःपूर्वक आभार. आपल्या सूचनांची नोंद घेतली असून उमेदवार ${cand} यांच्या कार्यालयाकडे पाठवली आहे.\n\n— आपले स्थानिक बूथ कार्यकर्ते.`,
  },
  {
    id: "voter-slip",
    title: "Digital Voter Slip Dispatch",
    description: "Direct voting reminder & booth slip",
    getText: (entry, cand) =>
      `मतदार माहिती स्लिप:\nनाव: ${entry.name}\n${entry.linkedEpicId ? `EPIC: ${entry.linkedEpicId}\n` : ""}बूथ: ${
        entry.boothNumber ? `Booth #${entry.boothNumber.replace(/^#/, "")}` : "Assigned Booth"
      }\n\nमतदानाचा हक्क नक्की बजावा!\n— ${cand} जनसंपर्क कक्ष`,
  },
];

function buildStagingKaryakartaContacts(
  ownerId: string,
  scopedVoters: VoterRecord[],
): KaryakartaPhoneBookEntry[] {
  const matchedEntries: KaryakartaPhoneBookEntry[] = scopedVoters
    .filter((v) => Boolean(v.phone))
    .slice(0, 12)
    .map((v, idx) => ({
      id: `pb-mob-${v.id}`,
      ownerUserId: ownerId,
      name: v.name,
      marathiName: v.marathiName,
      phone: v.phone || "",
      normalizedPhone: normalizePhoneLast10Digits(v.phone),
      source: idx % 3 === 0 ? "MANUAL_ADD" : "MOBILE_SYNC",
      matchStatus: "MATCHED",
      linkedVoterId: v.id,
      linkedEpicId: v.epicId,
      boothNumber: v.boothNumber.replace(/^#/, ""),
      politicalLeaning: v.classification,
      syncedAt: "Today, 09:40 AM",
      linkedVoterRecord: v,
    }));

  const boothFallback = scopedVoters[0]?.boothNumber?.replace(/^#/, "") || "101";
  const unmappedEntries: KaryakartaPhoneBookEntry[] = [
    {
      id: "pb-unmap-1",
      ownerUserId: ownerId,
      name: "Prashant Sawant (Electrician)",
      phone: "+91 98231 55410",
      normalizedPhone: "9823155410",
      source: "MOBILE_SYNC",
      matchStatus: "UNMAPPED",
      linkedVoterId: null,
      linkedEpicId: null,
      boothNumber: boothFallback,
      politicalLeaning: null,
      syncedAt: "Today, 09:40 AM",
      linkedVoterRecord: null,
    },
    {
      id: "pb-unmap-2",
      ownerUserId: ownerId,
      name: "Sunanda Tai (Mahila Mandal)",
      phone: "+91 97654 22190",
      normalizedPhone: "9765422190",
      source: "MOBILE_SYNC",
      matchStatus: "UNMAPPED",
      linkedVoterId: null,
      linkedEpicId: null,
      boothNumber: boothFallback,
      politicalLeaning: null,
      syncedAt: "Today, 09:40 AM",
      linkedVoterRecord: null,
    },
  ];

  return [...matchedEntries, ...unmappedEntries];
}

export default function PhoneBookPage() {
  const ui = useUiText("karyakarta");
  const { user, assignedBooths } = useKaryakartaAuth();
  const { t } = useKaryakartaLanguage();
  const { showToast } = useToast();

  const currentOwnerId = user?.id || (IS_DEV_PREVIEW ? "KAR-2026-001" : "");

  // Booth-scoped voters for profile linking and offline phone matching
  const scopedVoters = useMemo(() => {
    if (!IS_DEV_PREVIEW) return [];
    if (!assignedBooths || assignedBooths.length === 0) return MOCK_SCOPED_VOTERS;
    const norm = new Set(assignedBooths.map((b) => String(b).replace(/^#/, "").trim()));
    return MOCK_SCOPED_VOTERS.filter((v) =>
      norm.has(String(v.boothNumber).replace(/^#/, "").trim()),
    );
  }, [assignedBooths]);

  const [contacts, setContacts] = useState<KaryakartaPhoneBookEntry[]>(() =>
    IS_DEV_PREVIEW ? buildStagingKaryakartaContacts(currentOwnerId, scopedVoters) : [],
  );
  const [lastSyncInfo, setLastSyncInfo] = useState<{
    deviceType: string;
    syncedAt: string;
  } | null>(IS_DEV_PREVIEW ? { deviceType: "ANDROID", syncedAt: "Mobile App Auto-Sync Active" } : null);

  // Filters
  const [phoneBookStatus, setPhoneBookStatus] = useState(IS_DEV_PREVIEW ? "" : "Loading contacts…");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery, 350);
  const [selectedBooth, setSelectedBooth] = useState<string>("ALL");
  const [matchFilter, setMatchFilter] = useState<"ALL" | "MATCHED" | "UNMAPPED">("ALL");
  const [classificationFilter, setClassificationFilter] = useState<string>("ALL");

  // Menus & Modals
  const [isHeaderExportOpen, setIsHeaderExportOpen] = useState(false);
  const [isBarExportOpen, setIsBarExportOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEpicId, setNewEpicId] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [notes, setNotes] = useState("");
  const [newBooth, setNewBooth] = useState(
    assignedBooths?.[0]?.replace(/^#/, "") || (IS_DEV_PREVIEW ? "101" : ""),
  );

  // Voter Profile & WhatsApp Modal
  const [selectedVoterForProfile, setSelectedVoterForProfile] = useState<VoterRecord | null>(null);
  const [waModalEntry, setWaModalEntry] = useState<KaryakartaPhoneBookEntry | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    WHATSAPP_TEMPLATES[0]?.id || "polling-station",
  );
  const [customWaText, setCustomWaText] = useState<string>("");
  const [copiedToast, setCopiedToast] = useState(false);

  // Load real contacts scoped strictly to the logged-in Karyakarta when JWT exists
  const loadMyContacts = useCallback(async (signal?: AbortSignal) => {
    if (IS_DEV_PREVIEW || !currentOwnerId) return;
    try {
      const query = new URLSearchParams({ ownerUserId: currentOwnerId, limit: "200" });
      const ownedContacts = [];
      let data;
      let page = 1;
      let pages = 1;
      do {
        query.set("page", String(page++));
        data = (await apiFetch<any>(`/phone-book?${query}`, { signal })).data;
        if (signal?.aborted) return;
        if (!Array.isArray(data?.contacts)) throw new Error("Invalid contact list.");
        ownedContacts.push(...data.contacts.filter((row: any) => row.ownerUserId === currentOwnerId));
        pages = data.meta?.totalPages ?? 1;
      } while (page <= pages);
      setPhoneBookStatus("");
      const mapped: KaryakartaPhoneBookEntry[] = ownedContacts.map((c: any) => ({
        id: c.id,
        ownerUserId: c.ownerUserId,
        name: c.name,
          familyName: c.familyName, notes: c.notes,
        marathiName: c.linkedVoter?.marathiName || undefined,
        phone: c.phone,
        normalizedPhone: c.normalizedPhone || normalizePhoneLast10Digits(c.phone),
        source: c.source === "MANUAL_ADD" ? "MANUAL_ADD" : "MOBILE_SYNC",
        matchStatus: c.linkedVoterId || c.matchStatus === "MATCHED" ? "MATCHED" : "UNMAPPED",
        linkedVoterId: c.linkedVoterId || null,
        linkedEpicId: c.linkedEpicId || c.linkedVoter?.epicId || null,
        boothNumber: String(c.boothNumber || c.linkedVoter?.boothNumber || "").replace(/^#/, "") || null,
        politicalLeaning: c.linkedVoter?.classification
          ? normalizeVoterClassification(c.linkedVoter.classification)
          : null,
        syncedAt: c.syncedAt
          ? new Date(c.syncedAt).toLocaleString("en-IN", {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "Synced",
        linkedVoterRecord: c.linkedVoter ? mapDbVoterToRecord(c.linkedVoter) : null,
      }));
      setContacts(mapped);
      if (data.lastSync) {
        setLastSyncInfo({
          deviceType: data.lastSync.deviceType || "MOBILE",
          syncedAt: new Date(data.lastSync.syncedAt).toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      } else {
        setLastSyncInfo(null);
      }
    } catch {
      if (signal?.aborted) return;
      setContacts([]);
      setPhoneBookStatus("Unable to load contacts.");
    }
  }, [currentOwnerId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadMyContacts(controller.signal);
    return () => controller.abort();
  }, [loadMyContacts]);

  // Strict RBAC guard on frontend state: show ONLY contacts owned by current Karyakarta
  const myOwnedContacts = useMemo(() => {
    return contacts.filter((contact) => contact.ownerUserId === currentOwnerId);
  }, [contacts, currentOwnerId]);

  const filteredContacts = useMemo(() => {
    return myOwnedContacts.filter((c) => {
      if (selectedBooth !== "ALL") {
        const cleanSel = selectedBooth.replace(/^#/, "").trim();
        if ((c.boothNumber || "").replace(/^#/, "").trim() !== cleanSel) return false;
      }
      if (matchFilter === "MATCHED" && c.matchStatus !== "MATCHED") return false;
      if (matchFilter === "UNMAPPED" && c.matchStatus !== "UNMAPPED") return false;
      if (classificationFilter !== "ALL" && c.politicalLeaning !== classificationFilter) {
        return false;
      }
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase().trim();
        const mName = [c.name, c.familyName, c.notes].some((v) => v?.toLowerCase().includes(q));
        const mMar = c.marathiName ? c.marathiName.toLowerCase().includes(q) : false;
        const mPhone = c.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "")) && q.replace(/\D/g, "").length > 0;
        const mPhoneRaw = c.phone.toLowerCase().includes(q);
        const mEpic = (c.linkedEpicId || "").toLowerCase().includes(q);
        if (!mName && !mMar && !mPhone && !mPhoneRaw && !mEpic) return false;
      }
      return true;
    });
  }, [myOwnedContacts, selectedBooth, matchFilter, classificationFilter, debouncedSearch]);

  const totalCount = myOwnedContacts.length;
  const matchedCount = myOwnedContacts.filter((c) => c.matchStatus === "MATCHED").length;
  const unmappedCount = totalCount - matchedCount;

  const handleOpenWhatsAppModal = (entry: KaryakartaPhoneBookEntry) => {
    setWaModalEntry(entry);
    const tmpl = WHATSAPP_TEMPLATES[0];
    if (tmpl) {
      setSelectedTemplateId(tmpl.id);
      setCustomWaText(tmpl.getText(entry, user?.candidateName || "Anand Shinde"));
    }
  };

  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (waModalEntry) {
      const tmpl = WHATSAPP_TEMPLATES.find((t) => t.id === templateId);
      if (tmpl) {
        setCustomWaText(tmpl.getText(waModalEntry, user?.candidateName || "Anand Shinde"));
      }
    }
  };

  const handleSendWhatsApp = () => {
    if (!waModalEntry?.phone) return;
    const cleanPhone = waModalEntry.phone.replace(/[^0-9]/g, "");
    const encoded = encodeURIComponent(customWaText);
    window.open(`https://wa.me/${cleanPhone}?text=${encoded}`, "_blank", "noopener,noreferrer");
    setWaModalEntry(null);
  };

  const handleCopyMessage = () => {
    navigator.clipboard.writeText(customWaText);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2000);
  };

  const handleAddManualContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizePhoneLast10Digits(newPhone);
    if (!newName.trim() || digits.length < 7) {
      showToast("error", ui("Invalid Contact"), ui("Enter a valid contact name and mobile number."));
      return;
    }

    setIsSavingContact(true);
    const hasToken =
      typeof window !== "undefined" && Boolean(localStorage.getItem("rajtantra_access_token"));

    if (hasToken || !IS_DEV_PREVIEW) {
      try {
        const result = await apiFetch("/phone-book", {
          method: "POST",
          body: JSON.stringify({
            name: newName.trim(),
            phone: newPhone.trim(),
            familyName: familyName.trim(),
            notes: notes.trim(),
            linkedEpicId: newEpicId.trim().toUpperCase() || undefined,
            boothNumber: newBooth.trim() || undefined,
          }),
        });
        if (!result.success) throw new Error("The server did not confirm the contact.");
        await loadMyContacts();
        showToast("success", ui("Contact Added"), "\"" + String(newName.trim()) + ui("\" saved to your phone book."));
        setIsSavingContact(false);
        setIsAddModalOpen(false);
        setNewName("");
        setFamilyName("");
        setNotes("");
        setNewPhone("");
        setNewEpicId("");
        return;
      } catch (err: any) {
        showToast("error", ui("Add Contact Failed"), err?.message || "Could not save contact.");
        setIsSavingContact(false);
        return;
      }
    }

    // Offline / Demo Mode local save + voter match
    const matched = scopedVoters.find(
      (v) =>
        (newEpicId.trim() && v.epicId.toLowerCase() === newEpicId.trim().toLowerCase()) ||
        (digits.length === 10 && normalizePhoneLast10Digits(v.phone) === digits),
    );

    const newEntry: KaryakartaPhoneBookEntry = {
      id: `pb-manual-${Date.now()}`,
      ownerUserId: currentOwnerId,
      name: newName.trim(),
      marathiName: matched?.marathiName,
      phone: newPhone.trim(),
      normalizedPhone: digits,
      source: "MANUAL_ADD",
      matchStatus: matched ? "MATCHED" : "UNMAPPED",
      linkedVoterId: matched?.id || null,
      linkedEpicId: matched?.epicId || newEpicId.trim() || null,
      boothNumber: (matched?.boothNumber || newBooth || "101").replace(/^#/, ""),
      politicalLeaning: matched?.classification || null,
      syncedAt: "Just now",
      linkedVoterRecord: matched || null,
    };

    setContacts((prev) => [
      newEntry,
      ...prev.filter((c) => c.normalizedPhone !== digits),
    ]);
    showToast("success", ui("Contact Added"), "\"" + String(newEntry.name) + ui("\" added to your personal directory."));
    setIsSavingContact(false);
    setIsAddModalOpen(false);
    setNewName("");
    setNewPhone("");
    setNewEpicId("");
  };

  const handleExport = async (
    format: "CSV" | "EXCEL" | "VCF",
    scope: "FILTERED" | "ALL",
  ) => {
    const rowsToExport = scope === "ALL" ? myOwnedContacts : filteredContacts;
    const filename = exportPhoneBookRows(
      rowsToExport.map((c) => ({
        name: c.name,
        phone: c.phone,
        boothNumber: c.boothNumber,
        linkedEpicId: c.linkedEpicId,
        matchStatus:
          c.matchStatus === "MATCHED"
            ? `Matched: EPIC ${c.linkedEpicId || "-"}`
            : "Unmapped Phone Contact",
        politicalLeaning: c.politicalLeaning
          ? VOTER_CLASSIFICATION_META[c.politicalLeaning]?.label || c.politicalLeaning
          : "Unmapped",
        source: c.source,
      })),
      format,
      {
        reportTitle: `My_Phone_Book_${user?.name || "Karyakarta"}`,
        filterSummary:
          scope === "ALL"
            ? "Full Own Phone Book (Strict Karyakarta Scope)"
            : `Filtered (${rowsToExport.length} contacts) • Booth: ${selectedBooth} • Status: ${matchFilter}`,
        includeOwnerColumn: false,
      },
    );
    setIsHeaderExportOpen(false);
    setIsBarExportOpen(false);
    showToast("success", ui("Export Downloaded"), ui("Exported") + " " + String(rowsToExport.length) + " " + ui("contacts to") + " " + String(filename) + ".");
  };

  const handleOpenVoterProfile = async (entry: KaryakartaPhoneBookEntry) => {
    if (!IS_DEV_PREVIEW && entry.linkedEpicId) {
      try {
        const query = new URLSearchParams({ q: entry.linkedEpicId, limit: "20" });
        const result = await apiFetch<{ voters: Array<{ id: string; epicId: string }> }>(`/voters?${query}`);
        const voter = result.success && result.data?.voters?.find((row) =>
          row.epicId === entry.linkedEpicId && (!entry.linkedVoterId || row.id === entry.linkedVoterId),
        );
        if (!voter) throw new Error("The linked voter is unavailable in your assigned roll.");
        setSelectedVoterForProfile(mapDbVoterToRecord(voter));
      } catch (error) {
        showToast("error", ui("Voter Profile Unavailable"), error instanceof Error ? error.message : "Unable to load the linked voter.");
      }
      return;
    }
    if (IS_DEV_PREVIEW && entry.linkedVoterRecord) {
      setSelectedVoterForProfile(entry.linkedVoterRecord);
      return;
    }
    const found = scopedVoters.find(
      (v) =>
        (entry.linkedVoterId && v.id === entry.linkedVoterId) ||
        (entry.linkedEpicId && v.epicId.toLowerCase() === entry.linkedEpicId.toLowerCase()),
    );
    if (found) {
      setSelectedVoterForProfile(found);
    } else {
      showToast(
        "info",
        ui("Unmapped Phone Contact"),
        ui("This mobile contact is not linked to an ECI voter roll entry yet."),
      );
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {phoneBookStatus && <p role="status" className="text-sm">{phoneBookStatus}</p>}
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400">
              {ui("My Mobile Synced Directory")}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <Smartphone className="w-3 h-3" />
              <span>{lastSyncInfo ? `${lastSyncInfo.deviceType} • ${lastSyncInfo.syncedAt}` : ui("Mobile App Sync")}</span>
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Phone className="w-6 h-6 text-[#2087fe]" />
            {t("phonebook.title", "Constituency Phone Book & Outreach")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Read-only web directory of contacts synced from your Karyakarta mobile app and contacts you manually added. Contacts from other workers remain hidden.")}
          </p>
        </div>

        {/* Header Actions: + Add Contact & Export Dropdown + Stats */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            <span>{ui("+ Add Contact")}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={myOwnedContacts.length === 0}
              onClick={() => setIsHeaderExportOpen((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2087fe] hover:bg-blue-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{ui("Export (CSV / Excel / VCF)")}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {isHeaderExportOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-30 py-1.5 text-xs">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800 mb-1">
                  {ui("Export Full My Phone Book (")}{myOwnedContacts.length})
                </div>
                <button
                  type="button"
                  onClick={() => handleExport("CSV", "ALL")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span>{ui("Export CSV (.csv)")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("EXCEL", "ALL")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{ui("Export Excel (.xls)")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("VCF", "ALL")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-purple-600" />
                  <span>{ui("Export vCard (.vcf)")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip + Mobile-First Notice */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{ui("My Synced Contacts")}</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">{totalCount}</div>
          </div>
          <Smartphone className="w-6 h-6 text-blue-500 opacity-80" />
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">{ui("Matched in Voter Roll")}</div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono">{matchedCount}</div>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-500 opacity-80" />
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">{ui("Unmapped Contacts")}</div>
            <div className="text-2xl font-black text-amber-700 dark:text-amber-400 font-mono">{unmappedCount}</div>
          </div>
          <Link2 className="w-6 h-6 text-amber-500 opacity-80" />
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ui("Search contact name, Marathi name, mobile number, or linked EPIC ID...")}
              className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#2087fe]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Booth Selector */}
          <select
            value={selectedBooth}
            onChange={(e) => setSelectedBooth(e.target.value)}
            className="px-3 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
          >
            <option value="ALL">{ui("All Assigned Booths")}</option>
            {assignedBooths?.map((b) => {
              const clean = b.replace(/^#/, "");
              return (
                <option key={b} value={clean}>
                  {ui("Booth #")}{clean}
                </option>
              );
            })}
          </select>

          {/* Match Status Filter */}
          <select
            value={matchFilter}
            onChange={(e) => setMatchFilter(e.target.value as "ALL" | "MATCHED" | "UNMAPPED")}
            className="px-3 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
          >
            <option value="ALL">{ui("All Match Statuses")}</option>
            <option value="MATCHED">{ui("Voter Roll Matched")}</option>
            <option value="UNMAPPED">{ui("Unmapped Phone Contacts")}</option>
          </select>

          {/* Political Leaning Filter */}
          <select
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value)}
            className="px-3 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
          >
            <option value="ALL">{ui("All Leanings")}</option>
            <option value="STRONG_SUPPORTER">{ui("Strong Supporter")}</option>
            <option value="LEANING_SUPPORTER">{ui("Leaning Supporter")}</option>
            <option value="NEUTRAL">{ui("Neutral / Undecided")}</option>
            <option value="LEANING_OPPOSITION">{ui("Leaning Opposition")}</option>
            <option value="STRONG_OPPOSITION">{ui("Strong Opposition")}</option>
          </select>

          {/* Filter Bar Export Button */}
          <div className="relative">
            <button
              type="button"
              disabled={filteredContacts.length === 0}
              onClick={() => setIsBarExportOpen((p) => !p)}
              className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>{ui("Export Filtered (")}{filteredContacts.length})</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {isBarExportOpen && (
              <div className="absolute right-0 mt-1.5 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-30 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleExport("CSV", "FILTERED")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {ui("Filtered CSV (.csv)")}
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("EXCEL", "FILTERED")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {ui("Filtered Excel (.xls)")}
                </button>
                <button
                  type="button"
                  onClick={() => handleExport("VCF", "FILTERED")}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {ui("Filtered vCard (.vcf)")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Summary Counter */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            {ui("Showing")} <strong className="text-slate-800 dark:text-slate-200">{filteredContacts.length}</strong> {ui("of")} {totalCount} {ui("personal contacts")}
          </span>
          {(selectedBooth !== "ALL" || matchFilter !== "ALL" || classificationFilter !== "ALL" || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedBooth("ALL");
                setMatchFilter("ALL");
                setClassificationFilter("ALL");
                setSearchQuery("");
              }}
              className="text-[#2087fe] font-semibold hover:underline cursor-pointer"
            >
              {ui("Reset Filters")}
            </button>
          )}
        </div>
      </div>

      {/* Synced Phone Book Directory Web Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">{ui("Contact Name")}</th>
                <th className="py-3 px-4">{ui("Mobile Number")}</th>
                <th className="py-3 px-4">{ui("Voter Roll Match Status")}</th>
                <th className="py-3 px-4">{ui("Assigned Booth")}</th>
                <th className="py-3 px-4">{ui("Political Leaning")}</th>
                <th className="py-3 px-4 text-right">{ui("Quick Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <PhoneOff className="w-8 h-8 mx-auto mb-2 opacity-60" />
                    <div className="font-semibold text-slate-600 dark:text-slate-300">
                      {ui("No synced phone contacts match your filter criteria.")}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredContacts.map((c) => {
                  const leaningMeta = c.politicalLeaning
                    ? VOTER_CLASSIFICATION_META[c.politicalLeaning]
                    : null;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {(c.familyName || c.notes) && (
          <p className="text-xs text-slate-500 whitespace-pre-wrap break-words">{[c.familyName, c.notes].filter(Boolean).join(" · ")}</p>
        )}
        {c.marathiName && (
                            <span className="text-[11px] text-slate-500 font-devanagari">
                              {c.marathiName}
                            </span>
                          )}
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                              c.source === "MANUAL_ADD"
                                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {c.source === "MANUAL_ADD" ? ui("Manual Add") : ui("Mobile Sync")}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {c.phone}
                      </td>

                      <td className="py-3 px-4">
                        {c.matchStatus === "MATCHED" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{ui("Matched: EPIC")} {c.linkedEpicId || ui("Linked")}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {ui("Unmapped Phone Contact")}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {c.boothNumber ? (
                          <span className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-mono font-bold border border-blue-200 dark:border-blue-900/50">
                            {ui("Booth #")}{c.boothNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {leaningMeta ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${leaningMeta.badgeClass}`}
                          >
                            {leaningMeta.label}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">{ui("Unmapped")}</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs"
                            title={ui("Call contact")}
                          >
                            <PhoneCall className="w-3 h-3" />
                            <span>{ui("Call")}</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleOpenWhatsAppModal(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs cursor-pointer"
                            title={ui("WhatsApp outreach")}
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>{ui("WhatsApp")}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenVoterProfile(c)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              c.matchStatus === "MATCHED"
                                ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
                                : "bg-slate-50 dark:bg-slate-900 text-slate-400 border border-slate-200 dark:border-slate-800"
                            }`}
                            title={ui("Open linked voter profile")}
                          >
                            <User className="w-3 h-3" />
                            <span>{ui("Profile")}</span>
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

      {/* + Add Manual Contact Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {ui("Add Contact to Phone Book")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddManualContact} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Contact Name")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder={ui("e.g. Ramesh Kulkarni")}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Mobile Number")} <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98220 11223"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {ui("Linked EPIC / Voter ID")}
          <label className="block font-bold text-slate-700 dark:text-slate-300">
            Family Name
            <input value={familyName} maxLength={150} onChange={(e) => setFamilyName(e.target.value)}
              className="mt-1 w-full p-2.5 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </label>
          <label className="block font-bold text-slate-700 dark:text-slate-300">
            Notes
            <textarea value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full p-2.5 rounded-xl border dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
          </label>
                  </label>
                  <input
                    type="text"
                    placeholder={ui("e.g. WXE4829102")}
                    value={newEpicId}
                    onChange={(e) => setNewEpicId(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {ui("Booth No.")}
                  </label>
                  <input
                    type="text"
                    placeholder="101"
                    value={newBooth}
                    onChange={(e) => setNewBooth(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSavingContact}
                  className="px-4 py-2 rounded-xl bg-[#2087fe] hover:bg-blue-600 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {isSavingContact ? ui("Saving...") : ui("Save Contact")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp Template Dispatch Modal */}
      {waModalEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ui("Send WhatsApp Campaign Message")}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ui("To:")} {waModalEntry.name} ({waModalEntry.phone})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWaModalEntry(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {ui("Select Pre-Approved Marathi / English Message Template:")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {WHATSAPP_TEMPLATES.map((tmpl) => {
                    const active = selectedTemplateId === tmpl.id;
                    return (
                      <button
                        key={tmpl.id}
                        type="button"
                        onClick={() => handleSelectTemplate(tmpl.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-emerald-50/80 dark:bg-emerald-950/60 border-emerald-500 shadow-xs"
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {ui(tmpl.title)}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {ui(tmpl.description)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {ui("Message Preview (Personalized):")}
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedToast ? ui("Copied!") : ui("Copy Text")}
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={customWaText}
                  onChange={(e) => setCustomWaText(e.target.value)}
                  className="w-full p-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {ui("Clicking")} <strong>{ui("Open WhatsApp")}</strong> {ui("launches WhatsApp with this pre-filled message.")}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setWaModalEntry(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {ui("Open WhatsApp")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Central Voter Profile Modal */}
      {selectedVoterForProfile && (
        <CentralVoterProfile
          isOpen={!!selectedVoterForProfile}
          voter={selectedVoterForProfile}
          onClose={() => setSelectedVoterForProfile(null)}
          allVoters={scopedVoters}
          allBooths={IS_DEV_PREVIEW ? MOCK_BOOTHS : []}
          allActivities={IS_DEV_PREVIEW ? MOCK_ACTIVITIES : []}
          allIssues={IS_DEV_PREVIEW ? MOCK_ISSUES : []}
        />
      )}
    </div>
  );
}
