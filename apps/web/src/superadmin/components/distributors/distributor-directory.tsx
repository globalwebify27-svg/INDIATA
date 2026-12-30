"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  KeyRound,
  LocateFixed,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import { DistributorRecord, DistributorRequestItem } from "../../types/superadmin.types";
import {
  DistributorStatus,
  DISTRIBUTOR_KYC_FLAGGABLE_FIELDS,
} from "@rajtantra/common-types";
import { SettlementBatch } from "@/app/api/superadmin/store";
import { INDIA_STATES_AND_UTS } from "../../data/india-geography";

export type DistributorTab = "network" | "add" | "requests" | "settlements";

interface LiveDistributorApplication {
  id: string;
  applicationId: string;
  onboardingType?: string;
  isVisibleInDirectory?: boolean;
  canAccessPortal?: boolean;
  fullName: string;
  email: string;
  phone: string;
  state?: string | null;
  district?: string | null;
  cityTaluka?: string | null;
  pinCode?: string | null;
  fullAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationCapturedAt?: string | null;
  aadhaarMasked?: string | null;
  panNumber?: string | null;
  hasAadhaarFront?: boolean;
  hasAadhaarBack?: boolean;
  hasPanCard?: boolean;
  hasCancelledCheque?: boolean;
  bankName?: string | null;
  bankAccountName?: string | null;
  bankIfsc?: string | null;
  status: string;
  flaggedFields: string[];
  adminRemarks?: string | null;
  rejectionReason?: string | null;
  submittedAt: string;
}

interface CredentialModalPayload {
  distributorId: string;
  applicationId: string;
  name: string;
  email: string;
  phone: string;
  username: string;
  loginUrl: string;
  tempPassword?: string;
  ekycStatus: string;
  sourceLabel: string;
}

interface LoadedDocPreview {
  docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque";
  title: string;
  fileName: string;
  mimeType: string;
  objectUrl: string;
  dataUrl: string;
}

interface DistributorDirectoryProps {
  initialTab?: DistributorTab;
  onNavigateTab?: (tab: "network" | "add" | "requests") => void;
}

const REQUEST_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  PENDING_VERIFICATION: {
    label: "Pending Review",
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    className:
      "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300 border border-sky-200 dark:border-sky-800/50",
  },
  MORE_INFO_REQUIRED: {
    label: "More Info Required",
    className:
      "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300 border border-orange-200 dark:border-orange-800/50",
  },
  APPROVED_ACTIVE: {
    label: "Approved",
    className:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50",
  },
  REJECTED: {
    label: "Rejected",
    className:
      "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50",
  },
  SUSPENDED: {
    label: "Suspended",
    className:
      "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700",
  },
};

export function DistributorDirectory({
  initialTab = "network",
  onNavigateTab,
}: DistributorDirectoryProps) {
  const ui = useUiText("distributor");
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<DistributorTab>(initialTab);
  const [distributors, setDistributors] = useState<DistributorRecord[]>([]);
  const [requests, setRequests] = useState<DistributorRequestItem[]>([]);
  const [liveApplications, setLiveApplications] = useState<LiveDistributorApplication[]>([]);
  const [settlements, setSettlements] = useState<SettlementBatch[]>([]);
  const [loading, setLoading] = useState(true);

  // Directory filters
  const [searchTerm, setSearchTerm] = useState("");
  const delayedSearchTerm = useDebouncedValue(searchTerm, 300);
  const [stateFilter, setStateFilter] = useState("ALL");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [onboardingFilter, setOnboardingFilter] = useState("ALL");
  const [ekycFilter, setEkycFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Requests filter
  const [requestStatusFilter, setRequestStatusFilter] = useState<string>("ALL");

  // Add Distributor form state (minimal, no eKYC)
  const [addForm, setAddForm] = useState({
    fullName: "",
    username: "",
    phone: "",
    email: "",
    state: "Maharashtra",
    district: "Pune",
    cityTaluka: "",
    commissionRatePct: "18",
    status: "Active" as "Active" | "Suspended",
  });
  const [addingBusy, setAddingBusy] = useState(false);

  // Post-Creation / Resend Credential Modal
  const [credentialModal, setCredentialModal] =
    useState<CredentialModalPayload | null>(null);
  const [showTempPassword, setShowTempPassword] = useState(true);
  const [sendingCredsChannel, setSendingCredsChannel] = useState<
    "whatsapp" | "email" | "both" | null
  >(null);

  // View Profile Modal
  const [profileDistributor, setProfileDistributor] =
    useState<DistributorRecord | null>(null);

  // Live eKYC Review Modal & Side-by-Side Viewer
  const [reviewingApp, setReviewingApp] =
    useState<LiveDistributorApplication | null>(null);
  const [flaggedSelection, setFlaggedSelection] = useState<string[]>([]);
  const [reviewRemarks, setReviewRemarks] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [loadedDocs, setLoadedDocs] = useState<
    Partial<Record<"aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque", LoadedDocPreview>>
  >({});
  const [loadingDocType, setLoadingDocType] = useState<string | null>(null);
  const [fullscreenDoc, setFullscreenDoc] = useState<LoadedDocPreview | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const switchTab = (tab: DistributorTab) => {
    setActiveTab(tab);
    if (tab !== "settlements" && onNavigateTab) {
      onNavigateTab(tab);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [distRes, reqRes, appRes, settleRes] = await Promise.allSettled([
        superAdminApi.getDistributors(),
        IS_DEV_PREVIEW
          ? superAdminApi.getDistributorRequests()
          : Promise.resolve({ success: true, data: [] }),
        !IS_DEV_PREVIEW
          ? superAdminApi.getDistributorApplications()
          : Promise.resolve({ success: true, data: [] }),
        superAdminApi.getSettlements(),
      ]);

      if (distRes.status === "fulfilled" && distRes.value.success) {
        setDistributors(distRes.value.data || []);
      }
      if (reqRes.status === "fulfilled" && reqRes.value.success) {
        setRequests(reqRes.value.data || []);
      }
      if (appRes.status === "fulfilled" && appRes.value.success) {
        setLiveApplications(appRes.value.data || []);
      }
      if (settleRes.status === "fulfilled" && settleRes.value.success) {
        setSettlements(settleRes.value.data || []);
      }
      if (
        [distRes, reqRes, appRes, settleRes].some(
          (result) => result.status === "rejected",
        )
      ) {
        toast(ui("Some distributor records could not be loaded."), "error");
      }
    } catch {
      toast(ui("Failed to load distributor data."), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Revoke document preview object URLs when modal closes
  const clearLoadedDocs = () => {
    Object.values(loadedDocs).forEach((doc) => {
      if (doc?.objectUrl) URL.revokeObjectURL(doc.objectUrl);
    });
    setLoadedDocs({});
    setFullscreenDoc(null);
  };

  const closeReviewModal = () => {
    clearLoadedDocs();
    setReviewingApp(null);
    setFlaggedSelection([]);
    setReviewRemarks("");
  };

  // Cascading districts for Add Distributor
  const selectedStateDistricts = useMemo(() => {
    const found = INDIA_STATES_AND_UTS.find((s) => s.name === addForm.state);
    return found?.districts || [];
  }, [addForm.state]);

  // Auto-generate username from full name
  const handleAutoGenerateUsername = () => {
    const base = addForm.fullName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const suffix = Math.floor(100 + Math.random() * 900);
    setAddForm((prev) => ({
      ...prev,
      username: `${base || "partner"}_${suffix}`,
    }));
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast(ui("Geolocation is unavailable in this browser."), "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`;
        setAddForm((prev) => ({
          ...prev,
          cityTaluka: prev.cityTaluka || `GPS (${coords})`,
        }));
        toast(ui("Location coordinates captured (") + String(coords) + ").", "success");
      },
      () => {
        toast(ui("Unable to capture GPS location. Enter City / Taluka manually."), "error");
      },
    );
  };

  const handleCreateDistributor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = addForm.phone.replace(/\D/g, "");
    if (!addForm.fullName.trim()) {
      toast(ui("Full Name (English) is required."), "error");
      return;
    }
    if (cleanPhone.length < 10) {
      toast(ui("Enter a valid 10-digit mobile number."), "error");
      return;
    }
    if (!addForm.email.trim() || !addForm.email.includes("@")) {
      toast(ui("Enter a valid Email ID for credential delivery."), "error");
      return;
    }

    setAddingBusy(true);
    try {
      const normalizedPhone =
        cleanPhone.length === 10 ? `+91${cleanPhone}` : `+${cleanPhone}`;
      const res = await superAdminApi.addDistributor({
        fullName: addForm.fullName.trim(),
        companyName: addForm.fullName.trim(),
        username: addForm.username.trim() || undefined,
        phone: normalizedPhone,
        email: addForm.email.trim().toLowerCase(),
        state: addForm.state,
        district: addForm.district,
        cityTaluka: addForm.cityTaluka.trim() || addForm.district,
        commissionRatePct: Number(addForm.commissionRatePct || 18),
        status: addForm.status,
      });

      if (!res.success || !res.data) {
        throw new Error(res.message || "Distributor onboarding failed.");
      }

      const d = res.data;
      toast(
        ui("Distributor") + " " + String(addForm.fullName.trim()) + " " + ui("onboarded directly (eKYC bypassed)."),
        "success",
      );

      setCredentialModal({
        distributorId: d.id,
        applicationId: d.applicationId || `DIST-${String(d.id).slice(0, 6).toUpperCase()}`,
        name: d.contactName || addForm.fullName.trim(),
        email: d.email || addForm.email.trim().toLowerCase(),
        phone: d.phone || normalizedPhone,
        username: d.username || addForm.username.trim() || d.email,
        loginUrl: d.loginUrl || "/distributor/login",
        tempPassword: d.tempPassword,
        ekycStatus: d.ekycStatus || "Admin Bypassed",
        sourceLabel: "Admin Onboarded — Credentials Ready",
      });
      setShowTempPassword(true);

      setAddForm({
        fullName: "",
        username: "",
        phone: "",
        email: "",
        state: "Maharashtra",
        district: "Pune",
        cityTaluka: "",
        commissionRatePct: "18",
        status: "Active",
      });
      await loadData();
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Failed to onboard distributor.",
        "error",
      );
    } finally {
      setAddingBusy(false);
    }
  };

  const handleDispatchCredentials = async (
    channel: "whatsapp" | "email" | "both",
    payload?: CredentialModalPayload,
  ) => {
    const target = payload || credentialModal;
    if (!target) return;

    setSendingCredsChannel(channel);
    try {
      const res = await superAdminApi.resendDistributorCredentials(
        target.distributorId,
        channel,
      );
      if (res.success && res.data) {
        const updatedModal: CredentialModalPayload = {
          ...target,
          username: res.data.username || target.username,
          loginUrl: res.data.loginUrl || target.loginUrl,
          tempPassword: res.data.tempPassword || target.tempPassword,
        };
        setCredentialModal(updatedModal);

        const loginFull =
          typeof window !== "undefined"
            ? `${window.location.origin}${updatedModal.loginUrl}`
            : updatedModal.loginUrl;
        const msgText = [
          `Welcome to Raj-Tantra Distributor Portal!`,
          `Partner ID: ${updatedModal.applicationId}`,
          `Login URL: ${loginFull}`,
          `Username: ${updatedModal.username}`,
          updatedModal.tempPassword
            ? `Temp Password: ${updatedModal.tempPassword}`
            : `Password: Use your set password or freshly dispatched reset link.`,
        ].join("\n");

        if (channel === "whatsapp" || channel === "both") {
          const digits = target.phone.replace(/\D/g, "");
          if (digits && typeof window !== "undefined") {
            window.open(
              `https://wa.me/${digits}?text=${encodeURIComponent(msgText)}`,
              "_blank",
              "noopener,noreferrer",
            );
          }
        }
        toast(
          ui("Credentials queued & logged via") + " " + String(channel.toUpperCase()) + " " + ui("for") + " " + String(target.name) + ".",
          "success",
        );
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Failed to dispatch credentials.",
        "error",
      );
    } finally {
      setSendingCredsChannel(null);
    }
  };

  const handleOpenResendCredentials = async (dist: DistributorRecord) => {
    setCredentialModal({
      distributorId: dist.id,
      applicationId: dist.applicationId || `DIST-${dist.id.slice(0, 6).toUpperCase()}`,
      name: dist.name,
      email: dist.email,
      phone: dist.phone,
      username: dist.username || dist.email,
      loginUrl: "/distributor/login",
      ekycStatus: dist.ekycStatus || "Verified",
      sourceLabel: "Resend Distributor Portal Credentials",
    });
  };

  const handleToggleStatus = async (id: string) => {
    try {
      const res = await superAdminApi.toggleDistributorStatus(id);
      if (res.success) {
        toast(ui("Distributor account status updated to") + " " + String(res.data.status) + ".", "success");
        loadData();
      }
    } catch {
      toast(ui("Status update failed."), "error");
    }
  };

  const handleRequestAction = async (id: string, action: "approve" | "decline") => {
    try {
      const res = await superAdminApi.handleDistributorRequest(id, action);
      if (res.success) {
        toast(
          ui("Partner application") + " " + String(action === "approve" ? "Approved & Onboarded" : "Declined") + ".",
          "success",
        );
        loadData();
      }
    } catch {
      toast(ui("Action failed."), "error");
    }
  };

  const handleVerifySettlement = async (id: string) => {
    try {
      const res = await superAdminApi.verifySettlement(id);
      if (res.success) {
        toast(ui("Settlement batch verified for disbursement."), "success");
        loadData();
      }
    } catch {
      toast(ui("Verification failed."), "error");
    }
  };

  const fetchKycDoc = async (
    appId: string,
    docType: "aadhaarFront" | "aadhaarBack" | "panCard" | "cancelledCheque",
  ) => {
    if (loadedDocs[docType]) return loadedDocs[docType];
    const labelMap: Record<typeof docType, string> = {
      aadhaarFront: "Aadhaar Front",
      aadhaarBack: "Aadhaar Back",
      panCard: "PAN Card",
      cancelledCheque: "Cancelled Cheque",
    };
    setLoadingDocType(docType);
    try {
      const res = await superAdminApi.getDistributorKycFile(appId, docType);
      if (!res.success || !res.data?.dataUrl) {
        throw new Error(res.message || "Unable to load KYC document");
      }
      const { fileName, mimeType, dataUrl } = res.data;
      const base64Part = dataUrl.split(",")[1] || "";
      const binary = atob(base64Part);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      const loaded: LoadedDocPreview = {
        docType,
        title: labelMap[docType],
        fileName,
        mimeType,
        objectUrl,
        dataUrl,
      };
      setLoadedDocs((prev) => ({ ...prev, [docType]: loaded }));
      return loaded;
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Could not open KYC document.",
        "error",
      );
      return null;
    } finally {
      setLoadingDocType(null);
    }
  };

  const handleOpenReviewModal = async (app: LiveDistributorApplication) => {
    clearLoadedDocs();
    setReviewingApp(app);
    setFlaggedSelection(app.flaggedFields || []);
    setReviewRemarks(app.adminRemarks || "");
    // Preload side-by-side primary KYC documents automatically if available
    if (app.hasAadhaarFront) void fetchKycDoc(app.id, "aadhaarFront");
    if (app.hasAadhaarBack) void fetchKycDoc(app.id, "aadhaarBack");
    if (app.hasPanCard) void fetchKycDoc(app.id, "panCard");
  };

  const handleLiveReview = async (
    app: LiveDistributorApplication,
    action: "APPROVE" | "UNDER_REVIEW" | "MORE_INFO_REQUIRED" | "REJECT",
  ) => {
    if (action === "MORE_INFO_REQUIRED" && flaggedSelection.length === 0) {
      toast(ui("Select at least one flagged item before requesting re-upload."), "error");
      return;
    }
    if (action === "REJECT" && !reviewRemarks.trim()) {
      toast(ui("Rejection reason is mandatory before rejecting an application."), "error");
      return;
    }

    setReviewBusy(true);
    try {
      const res = await superAdminApi.reviewDistributorApplication(app.id, {
        action,
        flaggedFields: action === "MORE_INFO_REQUIRED" ? flaggedSelection : undefined,
        adminRemarks: reviewRemarks.trim() || undefined,
        reason: reviewRemarks.trim() || undefined,
      });
      if (res.success) {
        toast(ui("Application") + " " + String(app.applicationId) + " " + ui("updated to") + " " + String(action) + ".", "success");
        const approvedTarget =
          action === "APPROVE"
            ? {
                distributorId: app.id,
                applicationId: app.applicationId,
                name: app.fullName,
                email: app.email,
                phone: app.phone,
                username: app.email,
                loginUrl: "/distributor/login",
                ekycStatus: "Verified",
                sourceLabel: "Application Approved — Share Portal Credentials",
              }
            : null;
        closeReviewModal();
        await loadData();
        if (approvedTarget) {
          setCredentialModal(approvedTarget);
        }
      }
    } catch (err: unknown) {
      toast(
        err instanceof Error ? err.message : "Review update failed.",
        "error",
      );
    } finally {
      setReviewBusy(false);
    }
  };

  // Summary counters for Requests tab
  const requestStats = useMemo(() => {
    if (IS_DEV_PREVIEW) {
      return {
        total: requests.length,
        pending: requests.filter((r) => r.status === "Pending").length,
        moreInfo: 0,
        approved: requests.filter((r) => r.status === "Approved").length,
        rejected: requests.filter((r) => r.status === "Declined").length,
      };
    }
    return {
      total: liveApplications.length,
      pending: liveApplications.filter((a) =>
        ["PENDING_VERIFICATION", "UNDER_REVIEW"].includes(a.status),
      ).length,
      moreInfo: liveApplications.filter((a) => a.status === "MORE_INFO_REQUIRED")
        .length,
      approved: liveApplications.filter((a) => a.status === "APPROVED_ACTIVE")
        .length,
      rejected: liveApplications.filter((a) => a.status === "REJECTED").length,
    };
  }, [liveApplications, requests]);

  // Directory dynamic filter options
  const availableStates = useMemo(() => {
    const s = new Set(distributors.map((d) => d.state).filter(Boolean));
    return Array.from(s).sort();
  }, [distributors]);

  const availableDistricts = useMemo(() => {
    const s = new Set(
      distributors
        .filter((d) => stateFilter === "ALL" || d.state === stateFilter)
        .map((d) => d.district || d.city)
        .filter(Boolean),
    );
    return Array.from(s).sort();
  }, [distributors, stateFilter]);

  const filteredDistributors = useMemo(() => {
    return distributors.filter((d) => {
      const q = delayedSearchTerm.trim().toLowerCase();
      if (q) {
        const matchQ =
          d.name.toLowerCase().includes(q) ||
          d.contactPerson.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          d.phone.toLowerCase().includes(q) ||
          d.city.toLowerCase().includes(q) ||
          (d.district || "").toLowerCase().includes(q) ||
          (d.applicationId || "").toLowerCase().includes(q) ||
          (d.username || "").toLowerCase().includes(q);
        if (!matchQ) return false;
      }
      if (stateFilter !== "ALL" && d.state !== stateFilter) return false;
      if (
        districtFilter !== "ALL" &&
        (d.district || d.city) !== districtFilter
      ) {
        return false;
      }
      if (
        onboardingFilter !== "ALL" &&
        (d.onboardingType || "Admin Onboarded") !== onboardingFilter
      ) {
        return false;
      }
      if (
        ekycFilter !== "ALL" &&
        (d.ekycStatus || "Verified") !== ekycFilter
      ) {
        return false;
      }
      if (statusFilter !== "ALL") {
        const isActive =
          d.uiStatus === "Active" || d.status === DistributorStatus.ACTIVE;
        if (statusFilter === "Active" && !isActive) return false;
        if (statusFilter === "Suspended" && isActive) return false;
      }
      return true;
    });
  }, [
    distributors,
    delayedSearchTerm,
    stateFilter,
    districtFilter,
    onboardingFilter,
    ekycFilter,
    statusFilter,
  ]);

  const filteredLiveApplications = useMemo(() => {
    const q = delayedSearchTerm.trim().toLowerCase();
    return liveApplications.filter((app) => {
      if (requestStatusFilter === "PENDING") {
        if (!["PENDING_VERIFICATION", "UNDER_REVIEW"].includes(app.status)) {
          return false;
        }
      } else if (requestStatusFilter !== "ALL" && app.status !== requestStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        app.fullName.toLowerCase().includes(q) ||
        app.applicationId.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        (app.state || "").toLowerCase().includes(q) ||
        (app.district || "").toLowerCase().includes(q) ||
        (app.cityTaluka || "").toLowerCase().includes(q)
      );
    });
  }, [liveApplications, requestStatusFilter, delayedSearchTerm]);

  const pendingActionCount = requestStats.pending + requestStats.moreInfo;

  return (
    <div className="space-y-6">
      {/* Header & 3-View + Settlements Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-[#010627] dark:text-[#F5F6F6]">
              {ui("Distributor Franchise Network & Onboarding")}
            </h2>
          </div>
          <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
            {ui("Add direct partners, review incoming self-registered eKYC requests, manage directory access, and verify settlements.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F5F9] dark:bg-[#041827] p-1 rounded-xl border border-[#E2E8F0] dark:border-[#0e3554]">
          <button
            onClick={() => switchTab("network")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "network"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {ui("All Distributors (")}{distributors.length})
          </button>
          <button
            onClick={() => switchTab("add")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "add"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            {ui("Add Distributor")}
          </button>
          <button
            onClick={() => switchTab("requests")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "requests"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {ui("Approval Requests (")}{pendingActionCount})
          </button>
          <button
            onClick={() => switchTab("settlements")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === "settlements"
                ? "bg-white dark:bg-[#062237] text-[#2087FE] shadow-xs"
                : "text-[#717785] dark:text-[#94A3B8] hover:text-[#010627] dark:hover:text-white"
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            {ui("Settlements (")}{settlements.length})
          </button>
        </div>
      </div>

      {/* VIEW 1: ADD DISTRIBUTOR (MINIMAL ADMIN ONBOARDING, eKYC BYPASSED) */}
      {activeTab === "add" && (
        <div className="max-w-3xl rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#0e3554]">
            <div>
              <h3 className="text-base font-bold text-[#010627] dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#2087FE]" />
                {ui("Direct Admin Distributor Onboarding")}
              </h3>
              <p className="text-xs text-[#717785] dark:text-[#94A3B8] mt-1">
                {ui("Fast-track partner creation with instant portal credentials. Aadhaar, PAN, and bank eKYC are bypassed for Super Admin onboarded partners.")}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-[#2087FE] dark:bg-[#2087FE]/15 dark:text-blue-300 border border-[#2087FE]/30 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {ui("eKYC Bypassed")}
            </span>
          </div>

          <form onSubmit={handleCreateDistributor} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Full Name (English) *")}
                </label>
                <input
                  type="text"
                  required
                  value={addForm.fullName}
                  onChange={(e) =>
                    setAddForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  placeholder={ui("e.g., Rajeshwar Kulkarni")}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Unique Username")}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={addForm.username}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                    placeholder={ui("e.g., rajeshwar_pune")}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
                  />
                  <button
                    type="button"
                    onClick={handleAutoGenerateUsername}
                    className="px-2.5 py-2 rounded-lg text-[11px] font-bold bg-[#F1F5F9] dark:bg-[#041827] border border-[#ACB9D1] dark:border-[#0e3554] text-[#2087FE] hover:bg-blue-50 dark:hover:bg-[#0e3554] flex items-center gap-1 shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {ui("Auto")}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Mobile Number (WhatsApp & Login) *")}
                </label>
                <input
                  type="tel"
                  required
                  value={addForm.phone}
                  onChange={(e) =>
                    setAddForm((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder={ui("10-digit mobile e.g., 9822011223")}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Email ID (Credential Delivery) *")}
                </label>
                <input
                  type="email"
                  required
                  value={addForm.email}
                  onChange={(e) =>
                    setAddForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  placeholder={ui("partner@domain.in")}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
                />
              </div>
            </div>

            {/* Operating Location */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#010627] dark:text-white flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2087FE]" />
                  {ui("Operating Location")}
                </p>
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  className="text-[11px] font-bold text-[#2087FE] hover:underline flex items-center gap-1"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {ui("Use Current Location")}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#717785] mb-1">
                    {ui("State / UT")}
                  </label>
                  <select
                    value={addForm.state}
                    onChange={(e) => {
                      const nextState = e.target.value;
                      const found = INDIA_STATES_AND_UTS.find(
                        (s) => s.name === nextState,
                      );
                      setAddForm((prev) => ({
                        ...prev,
                        state: nextState,
                        district: found?.districts[0] || "",
                      }));
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#010627] dark:text-white"
                  >
                    {INDIA_STATES_AND_UTS.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#717785] mb-1">
                    {ui("District")}
                  </label>
                  <select
                    value={addForm.district}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, district: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#010627] dark:text-white"
                  >
                    {selectedStateDistricts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#717785] mb-1">
                    {ui("City / Taluka")}
                  </label>
                  <input
                    type="text"
                    value={addForm.cityTaluka}
                    onChange={(e) =>
                      setAddForm((prev) => ({ ...prev, cityTaluka: e.target.value }))
                    }
                    placeholder={ui("e.g., Baramati")}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#010627] dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Account Status")}
                </label>
                <select
                  value={addForm.status}
                  onChange={(e) =>
                    setAddForm((prev) => ({
                      ...prev,
                      status: e.target.value as "Active" | "Suspended",
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                >
                  <option value="Active">{ui("Active (Immediate Portal Access)")}</option>
                  <option value="Suspended">{ui("Suspended (Created Paused)")}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#475569] dark:text-slate-300 uppercase mb-1.5">
                  {ui("Commission Rate (%)")}
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={addForm.commissionRatePct}
                  onChange={(e) =>
                    setAddForm((prev) => ({
                      ...prev,
                      commissionRatePct: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0] dark:border-[#0e3554]">
              <button
                type="button"
                onClick={() => switchTab("network")}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-[#ACB9D1] dark:border-[#0e3554] text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#041827]"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={addingBusy}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#2087FE] text-white hover:bg-[#166FE0] shadow-xs flex items-center gap-2 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                {addingBusy ? ui("Creating Partner...") : ui("Create & Share Credentials")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 2: APPROVAL REQUESTS (SELF-REGISTERED eKYC) */}
      {activeTab === "requests" && (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              {
                key: "ALL",
                label: "Total Requests",
                count: requestStats.total,
                accent: "border-[#ACB9D1] dark:border-[#0e3554]",
                text: "text-[#010627] dark:text-white",
              },
              {
                key: "PENDING",
                label: "Pending Review",
                count: requestStats.pending,
                accent: "border-amber-300 dark:border-amber-700/50",
                text: "text-amber-600 dark:text-amber-400",
              },
              {
                key: "MORE_INFO_REQUIRED",
                label: "More Info Required",
                count: requestStats.moreInfo,
                accent: "border-orange-300 dark:border-orange-700/50",
                text: "text-orange-600 dark:text-orange-400",
              },
              {
                key: "APPROVED_ACTIVE",
                label: "Approved",
                count: requestStats.approved,
                accent: "border-emerald-300 dark:border-emerald-700/50",
                text: "text-emerald-600 dark:text-emerald-400",
              },
              {
                key: "REJECTED",
                label: "Rejected",
                count: requestStats.rejected,
                accent: "border-rose-300 dark:border-rose-700/50",
                text: "text-rose-600 dark:text-rose-400",
              },
            ].map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setRequestStatusFilter(card.key)}
                className={`p-3.5 rounded-xl bg-white dark:bg-[#062237] border text-left transition-all ${
                  card.accent
                } ${
                  requestStatusFilter === card.key
                    ? "ring-2 ring-[#2087FE]"
                    : "hover:border-[#2087FE]/60"
                }`}
              >
                <p className="text-[11px] font-semibold text-[#717785] dark:text-[#94A3B8]">
                  {ui(card.label)}
                </p>
                <p className={`text-xl font-extrabold mt-0.5 ${card.text}`}>
                  {card.count}
                </p>
              </button>
            ))}
          </div>

          {/* Search & Refresh */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-[#717785] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={ui("Search Application ID, applicant, mobile, location...")}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
              />
            </div>
            <button
              onClick={loadData}
              className="px-3 py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-xs font-semibold text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {ui("Refresh Queue")}
            </button>
          </div>

          {/* Applications Table */}
          {IS_DEV_PREVIEW ? (
            <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-hidden shadow-xs">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                  <tr>
                    <th className="py-3 px-4">{ui("Applicant")}</th>
                    <th className="py-3 px-4">{ui("Region")}</th>
                    <th className="py-3 px-4">{ui("Submitted")}</th>
                    <th className="py-3 px-4">{ui("Status")}</th>
                    <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-bold text-[#010627] dark:text-white">
                        {r.agencyName} ({r.contactPerson})
                        <p className="text-[11px] font-normal text-[#717785]">
                          {r.email} • {r.phone}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#475569] dark:text-slate-300">
                        {r.city}, {r.state}
                      </td>
                      <td className="py-3 px-4 text-[#717785]">{r.submittedAt}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        {r.status === "Pending" && (
                          <>
                            <button
                              onClick={() => handleRequestAction(r.id, "approve")}
                              className="px-2.5 py-1 rounded-lg bg-[#2087FE] text-white text-[11px] font-bold"
                            >
                              {ui("Approve")}
                            </button>
                            <button
                              onClick={() => handleRequestAction(r.id, "decline")}
                              className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-[11px] font-bold"
                            >
                              {ui("Reject")}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {requests.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#717785]">
                        {ui("No demo applications in queue.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                  <tr>
                    <th className="py-3 px-4">{ui("Application ID")}</th>
                    <th className="py-3 px-4">{ui("Applicant Name")}</th>
                    <th className="py-3 px-4">{ui("Mobile & Email")}</th>
                    <th className="py-3 px-4">{ui("Location + GPS Pin")}</th>
                    <th className="py-3 px-4">{ui("Submitted On")}</th>
                    <th className="py-3 px-4">{ui("eKYC Status")}</th>
                    <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                  {filteredLiveApplications.map((app) => {
                    const meta = REQUEST_STATUS_META[app.status] || {
                      label: app.status.replace(/_/g, " "),
                      className: "bg-slate-100 text-slate-700",
                    };
                    const mapsUrl =
                      app.latitude != null && app.longitude != null
                        ? `https://maps.google.com/?q=${app.latitude},${app.longitude}`
                        : null;
                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-[#F8FAFC] dark:hover:bg-[#041827]/70 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono font-bold text-[#2087FE]">
                          {app.applicationId}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#010627] dark:text-white">
                            {app.fullName}
                          </p>
                          <p className="text-[11px] text-[#717785]">
                            {ui("PAN:")} {app.panNumber || ui("Pending")} {ui("• Aadhaar:")} {app.aadhaarMasked || ui("Masked")}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-[#010627] dark:text-slate-200 font-medium">
                            {app.phone}
                          </p>
                          <p className="text-[11px] text-[#717785]">{app.email}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-[#010627] dark:text-slate-200">
                            {[app.cityTaluka, app.district, app.state]
                              .filter(Boolean)
                              .join(", ") || ui("India")}
                          </p>
                          {mapsUrl ? (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2087FE] hover:underline mt-0.5"
                            >
                              <MapPin className="w-3 h-3" />
                              {ui("Open in Google Maps")}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ) : (
                            <span className="text-[10px] text-[#717785]">
                              {ui("No GPS coordinates")}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#717785]">
                          {new Date(app.submittedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleOpenReviewModal(app)}
                            className="px-3 py-1.5 rounded-lg bg-[#2087FE] text-white hover:bg-[#166FE0] text-[11px] font-bold inline-flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {ui("Review eKYC")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLiveApplications.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-xs text-[#717785]"
                      >
                        {ui("No self-registered distributor applications match the selected filter.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: ALL DISTRIBUTORS DIRECTORY */}
      {activeTab === "network" && (
        <div className="space-y-4">
          {/* Search + Multi-Filter Bar */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Search Distributors")}
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#717785] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={ui("ID, Name, Username, Phone, Email...")}
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2087FE]/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("State")}
              </label>
              <select
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setDistrictFilter("ALL");
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All States")}</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("District / City")}
              </label>
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Districts")}</option>
                {availableDistricts.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Onboarding / eKYC")}
              </label>
              <select
                value={`${onboardingFilter}|${ekycFilter}`}
                onChange={(e) => {
                  const parts = e.target.value.split("|");
                  setOnboardingFilter(parts[0] || "ALL");
                  setEkycFilter(parts[1] || "ALL");
                }}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL|ALL">{ui("All Types & eKYC")}</option>
                <option value="Self-Registered|ALL">{ui("Self-Registered")}</option>
                <option value="Admin Onboarded|ALL">{ui("Admin Onboarded")}</option>
                <option value="ALL|Verified">{ui("eKYC: Verified")}</option>
                <option value="ALL|Admin Bypassed">{ui("eKYC: Admin Bypassed")}</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-[#717785] mb-1">
                {ui("Account Status")}
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
              >
                <option value="ALL">{ui("All Statuses")}</option>
                <option value="Active">{ui("Active")}</option>
                <option value="Suspended">{ui("Suspended")}</option>
              </select>
            </div>
          </div>

          {/* Unified Directory Table */}
          <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
                <tr>
                  <th className="py-3 px-4">{ui("Distributor ID")}</th>
                  <th className="py-3 px-4">{ui("Name & Username")}</th>
                  <th className="py-3 px-4">{ui("Mobile / Email")}</th>
                  <th className="py-3 px-4">{ui("Location")}</th>
                  <th className="py-3 px-4">{ui("Onboarding Type")}</th>
                  <th className="py-3 px-4">{ui("eKYC Status")}</th>
                  <th className="py-3 px-4 text-center">{ui("Mapped Candidates")}</th>
                  <th className="py-3 px-4">{ui("Status")}</th>
                  <th className="py-3 px-4 text-right">{ui("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
                {filteredDistributors.map((d) => {
                  const isActive =
                    d.uiStatus === "Active" || d.status === DistributorStatus.ACTIVE;
                  const onboardingLabel = d.onboardingType || "Admin Onboarded";
                  const ekycLabel = d.ekycStatus || "Verified";
                  return (
                    <tr
                      key={d.id}
                      className="hover:bg-[#F8FAFC] dark:hover:bg-[#041827]/70 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-[#2087FE]">
                        {d.applicationId || `DIST-${d.id.slice(0, 6).toUpperCase()}`}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-[#010627] dark:text-white">
                          {d.name}
                        </p>
                        <p className="text-[11px] text-[#717785] font-mono">
                          @{d.username || d.email.split("@")[0]}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-[#010627] dark:text-slate-200 font-medium">
                          {d.phone}
                        </p>
                        <p className="text-[11px] text-[#717785]">{d.email}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#475569] dark:text-slate-300">
                        <p>{[d.city, d.district].filter(Boolean).join(", ")}</p>
                        <p className="text-[11px] text-[#717785]">{d.state}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            onboardingLabel === "Self-Registered"
                              ? "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300"
                              : "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                          }`}
                        >
                          {onboardingLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ekycLabel === "Verified"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {ekycLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-0.5 rounded-lg bg-[#F1F5F9] dark:bg-[#041827] font-bold text-[#010627] dark:text-white">
                          {d.candidateCount}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isActive
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300"
                          }`}
                        >
                          {isActive ? ui("Active") : ui("Suspended")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setProfileDistributor(d)}
                            title={ui("View Profile")}
                            className="px-2.5 py-1 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] text-[#010627] dark:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#041827] text-[11px] font-semibold"
                          >
                            {ui("View Profile")}
                          </button>
                          <button
                            onClick={() => handleOpenResendCredentials(d)}
                            title={ui("Resend Credentials")}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-[#2087FE]/15 text-[#2087FE] border border-[#2087FE]/30 hover:bg-blue-100 text-[11px] font-semibold flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" />
                            {ui("Resend Creds")}
                          </button>
                          <button
                            onClick={() => handleToggleStatus(d.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                              isActive
                                ? "bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40"
                                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40"
                            }`}
                          >
                            {isActive ? ui("Suspend") : ui("Reactivate")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredDistributors.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-xs text-[#717785]"
                    >
                      {ui("No approved distributors match your active search or filters.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: COMMERCIAL SETTLEMENTS (PRESERVED) */}
      {activeTab === "settlements" && (
        <div className="rounded-2xl bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] overflow-x-auto shadow-xs">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="bg-[#F8FAFC] dark:bg-[#041827] border-b border-[#E2E8F0] dark:border-[#0e3554] text-[11px] font-bold uppercase text-[#717785]">
              <tr>
                <th className="py-3 px-4">{ui("Batch ID")}</th>
                <th className="py-3 px-4">{ui("Distributor")}</th>
                <th className="py-3 px-4">{ui("Candidates")}</th>
                <th className="py-3 px-4">{ui("Commission Payout")}</th>
                <th className="py-3 px-4">{ui("Period")}</th>
                <th className="py-3 px-4">{ui("Status")}</th>
                <th className="py-3 px-4 text-right">{ui("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#0e3554] text-xs">
              {settlements.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4 font-mono font-bold text-[#2087FE]">
                    {s.id}
                  </td>
                  <td className="py-3 px-4 font-bold text-[#010627] dark:text-white">
                    {s.distributorName}
                  </td>
                  <td className="py-3 px-4">
                    {s.candidatesCount} {ui("Candidates")}
                  </td>
                  <td className="py-3 px-4 font-bold text-emerald-600">
                    {s.amount}
                  </td>
                  <td className="py-3 px-4 text-[#717785]">{s.batchPeriod}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        s.status === "Disbursed"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {s.status === "Pending Review" && (
                      <button
                        onClick={() => handleVerifySettlement(s.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#2087FE] text-white text-[11px] font-bold"
                      >
                        {ui("Verify Payout")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {settlements.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-xs text-[#717785]"
                  >
                    {ui("No commission settlement batches queued.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL 1: COMPREHENSIVE eKYC REVIEW + SIDE-BY-SIDE VIEWER */}
      {reviewingApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white dark:bg-[#062237] border-b border-[#E2E8F0] dark:border-[#0e3554]">
              <div>
                <h3 className="text-base font-bold text-[#010627] dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#2087FE]" />
                  {ui("eKYC Review —")} {reviewingApp.applicationId} ({reviewingApp.fullName})
                </h3>
                <p className="text-xs text-[#717785] mt-0.5">
                  {ui("Verify identity documents, GPS coordinates, and optional banking proof before onboarding.")}
                </p>
              </div>
              <button
                onClick={closeReviewModal}
                className="p-1.5 rounded-lg text-[#717785] hover:bg-[#F1F5F9] dark:hover:bg-[#041827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Personal, Location + GPS, Optional Bank Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2 text-xs">
                  <p className="text-[11px] font-bold uppercase text-[#717785]">
                    {ui("Personal & GPS Location")}
                  </p>
                  <p className="font-bold text-sm text-[#010627] dark:text-white">
                    {reviewingApp.fullName}
                  </p>
                  <p className="text-[#475569] dark:text-slate-300 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#2087FE]" />
                    {reviewingApp.phone}
                    <span className="mx-1">•</span>
                    <Mail className="w-3.5 h-3.5 text-[#2087FE]" />
                    {reviewingApp.email}
                  </p>
                  <p className="text-[#475569] dark:text-slate-300">
                    {ui("Address:")}{" "}
                    {reviewingApp.fullAddress ||
                      [
                        reviewingApp.cityTaluka,
                        reviewingApp.district,
                        reviewingApp.state,
                        reviewingApp.pinCode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span>
                      {ui("Aadhaar:")} <strong>{reviewingApp.aadhaarMasked || ui("Not supplied")}</strong>
                    </span>
                    <span>
                      {ui("PAN:")} <strong>{reviewingApp.panNumber || ui("Not supplied")}</strong>
                    </span>
                  </div>
                  {reviewingApp.latitude != null && reviewingApp.longitude != null && (
                    <a
                      href={`https://maps.google.com/?q=${reviewingApp.latitude},${reviewingApp.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-[#2087FE]/15 text-[#2087FE] font-bold text-[11px] hover:underline mt-1"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      {ui("Open in Google Maps (")}{reviewingApp.latitude.toFixed(4)},{" "}
                      {reviewingApp.longitude.toFixed(4)})
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase text-[#717785]">
                      {ui("Bank & Settlement Proof (Optional)")}
                    </p>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[#475569] dark:text-slate-300 font-semibold">
                      {ui("Optional")}
                    </span>
                  </div>
                  <p className="text-[#475569] dark:text-slate-300">
                    {ui("Bank Name:")} <strong>{reviewingApp.bankName || ui("Not provided")}</strong>
                  </p>
                  <p className="text-[#475569] dark:text-slate-300">
                    {ui("Account Holder:")}{" "}
                    <strong>{reviewingApp.bankAccountName || ui("Not provided")}</strong>
                  </p>
                  <p className="text-[#475569] dark:text-slate-300">
                    {ui("IFSC Code:")} <strong className="font-mono">{reviewingApp.bankIfsc || "N/A"}</strong>
                  </p>
                  {reviewingApp.hasCancelledCheque && (
                    <button
                      type="button"
                      onClick={async () => {
                        const doc = await fetchKycDoc(reviewingApp.id, "cancelledCheque");
                        if (doc) setFullscreenDoc(doc);
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] text-[11px] font-bold text-[#2087FE]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {ui("View Cancelled Cheque")}
                    </button>
                  )}
                </div>
              </div>

              {/* Side-by-Side Document Viewer: Aadhaar Front, Aadhaar Back, PAN Card */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#010627] dark:text-white">
                  {ui("Side-by-Side Identity Document Inspection")}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(
                    [
                      {
                        key: "aadhaarFront",
                        label: "Aadhaar Card (Front)",
                        hasDoc: Boolean(reviewingApp.hasAadhaarFront),
                      },
                      {
                        key: "aadhaarBack",
                        label: "Aadhaar Card (Back)",
                        hasDoc: Boolean(reviewingApp.hasAadhaarBack),
                      },
                      {
                        key: "panCard",
                        label: "PAN Card",
                        hasDoc: Boolean(reviewingApp.hasPanCard),
                      },
                    ] as const
                  ).map((docDef) => {
                    const loaded = loadedDocs[docDef.key];
                    const isFlagged = flaggedSelection.includes(docDef.key);
                    return (
                      <div
                        key={docDef.key}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                          isFlagged
                            ? "border-orange-400 bg-orange-50/40 dark:bg-orange-950/20"
                            : "border-[#E2E8F0] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#010627] dark:text-white">
                            {docDef.label}
                          </span>
                          <label className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-700 dark:text-orange-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isFlagged}
                              onChange={() =>
                                setFlaggedSelection((prev) =>
                                  prev.includes(docDef.key)
                                    ? prev.filter((x) => x !== docDef.key)
                                    : [...prev, docDef.key],
                                )
                              }
                            />
                            {ui("Flag Issue")}
                          </label>
                        </div>

                        <div className="h-40 rounded-lg border border-dashed border-[#ACB9D1] dark:border-[#0e3554] bg-white dark:bg-[#062237] flex items-center justify-center overflow-hidden">
                          {!docDef.hasDoc ? (
                            <span className="text-[11px] text-[#717785]">
                              {ui("Not uploaded")}
                            </span>
                          ) : loaded ? (
                            loaded.mimeType === "application/pdf" ? (
                              <button
                                type="button"
                                onClick={() => setFullscreenDoc(loaded)}
                                className="flex flex-col items-center gap-1.5 text-xs font-bold text-[#2087FE]"
                              >
                                <FileText className="w-8 h-8" />
                                {ui("Open PDF (")}{loaded.fileName})
                              </button>
                            ) : (
                              <img
                                src={loaded.dataUrl}
                                alt={docDef.label}
                                onClick={() => setFullscreenDoc(loaded)}
                                className="w-full h-full object-contain cursor-zoom-in"
                              />
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={loadingDocType === docDef.key}
                              onClick={() => fetchKycDoc(reviewingApp.id, docDef.key)}
                              className="px-3 py-1.5 rounded-lg bg-[#2087FE]/10 text-[#2087FE] text-[11px] font-bold"
                            >
                              {loadingDocType === docDef.key
                                ? ui("Loading...")
                                : ui("Load Document")}
                            </button>
                          )}
                        </div>

                        {loaded && (
                          <button
                            type="button"
                            onClick={() => setFullscreenDoc(loaded)}
                            className="text-[10px] font-semibold text-[#2087FE] hover:underline self-end"
                          >
                            {ui("Expand Preview")}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Additional Flaggable Fields + Admin Remarks */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-[#010627] dark:text-white">
                  {ui("Flag Additional Fields for Re-upload")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {DISTRIBUTOR_KYC_FLAGGABLE_FIELDS.map((field) => {
                    const active = flaggedSelection.includes(field.key);
                    return (
                      <button
                        key={field.key}
                        type="button"
                        onClick={() =>
                          setFlaggedSelection((prev) =>
                            prev.includes(field.key)
                              ? prev.filter((x) => x !== field.key)
                              : [...prev, field.key],
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                          active
                            ? "bg-orange-100 border-orange-400 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200"
                            : "bg-white dark:bg-[#041827] border-[#ACB9D1] dark:border-[#0e3554] text-[#475569] dark:text-slate-300"
                        }`}
                      >
                        {field.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#010627] dark:text-white mb-1.5">
                  {ui("Admin Remarks / Flag or Rejection Reason")}
                </label>
                <textarea
                  rows={2}
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder={ui("Enter instructions for re-upload or mandatory reason for rejection...")}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] bg-[#F8FAFC] dark:bg-[#041827] text-[#010627] dark:text-white"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0] dark:border-[#0e3554]">
                <button
                  type="button"
                  disabled={reviewBusy}
                  onClick={() => handleLiveReview(reviewingApp, "REJECT")}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  {ui("Reject")}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleLiveReview(reviewingApp, "UNDER_REVIEW")}
                    className="px-3.5 py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] text-[#475569] dark:text-slate-200 text-xs font-bold"
                  >
                    {ui("Mark Under Review")}
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() =>
                      handleLiveReview(reviewingApp, "MORE_INFO_REQUIRED")
                    }
                    className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {ui("Request Re-upload")}
                  </button>
                  <button
                    type="button"
                    disabled={reviewBusy}
                    onClick={() => handleLiveReview(reviewingApp, "APPROVE")}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <UserCheck className="w-4 h-4" />
                    {ui("Approve & Onboard")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: FULLSCREEN KYC DOC ZOOM */}
      {fullscreenDoc && (
        <div className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] rounded-2xl max-w-4xl w-full p-4 space-y-3 border border-[#ACB9D1] dark:border-[#0e3554]">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#010627] dark:text-white">
                {fullscreenDoc.title} — {fullscreenDoc.fileName}
              </p>
              <button
                onClick={() => setFullscreenDoc(null)}
                className="p-1.5 rounded-lg text-[#717785] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex items-center justify-center bg-[#F8FAFC] dark:bg-[#041827] rounded-xl p-2">
              {fullscreenDoc.mimeType === "application/pdf" ? (
                <iframe
                  src={fullscreenDoc.objectUrl}
                  title={fullscreenDoc.title}
                  className="w-full h-[70vh] rounded-lg"
                />
              ) : (
                <img
                  src={fullscreenDoc.dataUrl}
                  alt={fullscreenDoc.title}
                  className="max-h-[70vh] object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: POST-CREATION / POST-APPROVAL / RESEND CREDENTIAL SHARING MODAL */}
      {credentialModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#2087FE]">
                  {credentialModal.applicationId} • {credentialModal.ekycStatus}
                </p>
                <h3 className="text-base font-bold text-[#010627] dark:text-white mt-0.5">
                  {credentialModal.sourceLabel}
                </h3>
                <p className="text-xs text-[#717785] mt-1">
                  {ui("Share portal access credentials for")} <strong>{credentialModal.name}</strong>.
                </p>
              </div>
              <button
                onClick={() => setCredentialModal(null)}
                className="p-1.5 rounded-lg text-[#717785] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554] space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#717785]">{ui("Portal Login URL")}</span>
                <span className="font-mono font-bold text-[#2087FE]">
                  {credentialModal.loginUrl}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#717785]">{ui("Username")}</span>
                <span className="font-mono font-bold text-[#010627] dark:text-white">
                  {credentialModal.username}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#717785]">{ui("Temp Password")}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-[#010627] dark:text-white">
                    {credentialModal.tempPassword
                      ? showTempPassword
                        ? credentialModal.tempPassword
                        : "••••••••••"
                      : ui("Generated on Send")}
                  </span>
                  {credentialModal.tempPassword && (
                    <button
                      type="button"
                      onClick={() => setShowTempPassword((p) => !p)}
                      className="text-[#717785] hover:text-[#2087FE]"
                    >
                      {showTempPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={sendingCredsChannel !== null}
                onClick={() => handleDispatchCredentials("whatsapp")}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <MessageSquare className="w-4 h-4" />
                {sendingCredsChannel === "whatsapp"
                  ? ui("Preparing WhatsApp Dispatch...")
                  : ui("Send via WhatsApp")}
              </button>
              <button
                type="button"
                disabled={sendingCredsChannel !== null}
                onClick={() => handleDispatchCredentials("email")}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2087FE] hover:bg-[#166FE0] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Mail className="w-4 h-4" />
                {sendingCredsChannel === "email"
                  ? ui("Dispatching Email...")
                  : ui("Send via Email")}
              </button>
              <button
                type="button"
                disabled={sendingCredsChannel !== null}
                onClick={() => handleDispatchCredentials("both")}
                className="w-full py-2.5 px-4 rounded-xl bg-[#080D16] hover:bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {sendingCredsChannel === "both"
                  ? ui("Sending Both Channels...")
                  : ui("Send via WhatsApp + Email")}
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] dark:border-[#0e3554]">
              <button
                type="button"
                onClick={() => {
                  const summary = `Distributor Portal Login\nURL: ${window.location.origin}${credentialModal.loginUrl}\nUsername: ${credentialModal.username}${
                    credentialModal.tempPassword
                      ? `\nPassword: ${credentialModal.tempPassword}`
                      : ""
                  }`;
                  void navigator.clipboard?.writeText(summary);
                  toast(ui("Credentials copied to clipboard."), "success");
                }}
                className="text-xs font-bold text-[#2087FE] hover:underline flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                {ui("Copy Details")}
              </button>
              <button
                type="button"
                onClick={() => setCredentialModal(null)}
                className="text-xs font-bold text-[#717785] hover:text-[#010627] dark:hover:text-white"
              >
                {ui("Done")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: VIEW DISTRIBUTOR PROFILE */}
      {profileDistributor && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#062237] border border-[#ACB9D1] dark:border-[#0e3554] rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-mono font-bold text-[#2087FE]">
                  {profileDistributor.applicationId ||
                    `DIST-${profileDistributor.id.slice(0, 6).toUpperCase()}`}
                </p>
                <h3 className="text-base font-bold text-[#010627] dark:text-white">
                  {profileDistributor.name}
                </h3>
                <p className="text-xs text-[#717785]">
                  @{profileDistributor.username || profileDistributor.email.split("@")[0]}
                </p>
              </div>
              <button
                onClick={() => setProfileDistributor(null)}
                className="p-1.5 rounded-lg text-[#717785] hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#041827] border border-[#E2E8F0] dark:border-[#0e3554]">
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("Onboarding Type")}
                </p>
                <p className="font-bold text-[#010627] dark:text-white mt-0.5">
                  {profileDistributor.onboardingType || ui("Admin Onboarded")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("eKYC Status")}
                </p>
                <p className="font-bold text-[#010627] dark:text-white mt-0.5">
                  {profileDistributor.ekycStatus || ui("Verified")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("Mobile")}
                </p>
                <p className="font-semibold text-[#010627] dark:text-white mt-0.5">
                  {profileDistributor.phone}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("Email")}
                </p>
                <p className="font-semibold text-[#010627] dark:text-white mt-0.5 break-all">
                  {profileDistributor.email}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("Operating Region")}
                </p>
                <p className="font-semibold text-[#010627] dark:text-white mt-0.5">
                  {[
                    profileDistributor.city,
                    profileDistributor.district,
                    profileDistributor.state,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-bold text-[#717785]">
                  {ui("Mapped Candidates / Comm %")}
                </p>
                <p className="font-bold text-[#2087FE] mt-0.5">
                  {profileDistributor.candidateCount} {ui("Candidates •")}{" "}
                  {profileDistributor.commissionRatePct ?? 18}%
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const target = profileDistributor;
                  setProfileDistributor(null);
                  void handleOpenResendCredentials(target);
                }}
                className="px-4 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {ui("Resend Credentials")}
              </button>
              <button
                type="button"
                onClick={() => setProfileDistributor(null)}
                className="px-4 py-2 rounded-xl border border-[#ACB9D1] dark:border-[#0e3554] text-xs font-bold text-[#475569] dark:text-slate-300"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
