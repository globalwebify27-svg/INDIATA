"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Users,
  Vote,
  MapPin,
  CreditCard,
  FileQuestion,
  Edit,
  Image as ImageIcon,
  Smartphone,
  Phone,
  Building,
  Sparkles,
  ShieldCheck,
  Database,
  Calendar,
  CheckCircle2,
  Lock,
  Check,
} from "lucide-react";
import { DistributorLayout } from "../../../../distributor/components/distributor-layout";
import {
  candidateStore,
  CandidateProfile,
  CandidateAccessPermissions,
  DEFAULT_CANDIDATE_ACCESS_PERMISSIONS,
} from "../../../../distributor/data/candidate-store";
import { mockScopedEnquiries, ScopedEnquiry } from "../../../../distributor/data/mock-distributor-data";
import { EditCandidateModal } from "../../../../distributor/components/edit-candidate-modal";
import { CandidateImageManager } from "../../../../distributor/components/candidate-image-manager";
import { CandidateAppPreview } from "../../../../distributor/components/candidate-app-preview";
import { Badge } from "@rajtantra/ui/feedback";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import {
  CandidateEntitlementsEditor,
  type ScopedKaryakartaSummary,
} from "../../../../distributor/components/candidate-entitlements-editor";
import {
  DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
  KARYAKARTA_ACCESS_MODULES,
  type CandidateFeatureEntitlements,
} from "@rajtantra/common-types";

interface LiveCandidate {
  id: string;
  code: string;
  name: string;
  constituency: string;
  district: string;
  electionType: string;
  planType: string;
  hasAiMode?: boolean;
  status: string;
  totalVoters: number;
  totalUsers: number;
  users: { id: string; name: string; role: string; status: string }[];
  karyakartas?: ScopedKaryakartaSummary[];
  featureEntitlements?: CandidateFeatureEntitlements;
  defaultKaryakartaPermissions?: string[];
}

function buildModuleAccessMap(
  karyakartas: ScopedKaryakartaSummary[],
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const mod of KARYAKARTA_ACCESS_MODULES) {
    map[mod.code] = karyakartas
      .filter((k) => k.extraPermissions.includes(mod.code))
      .map((k) => k.id);
  }
  return map;
}

export default function CandidateControlPanelPage() {
  const ui = useUiText("distributor");
  const params = useParams();
  const candidateId = params.id as string;

  const [candidate, setCandidate] = useState<CandidateProfile | null>(null);
  const [liveCandidate, setLiveCandidate] = useState<LiveCandidate | null>(null);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<
    "profile" | "images" | "app_preview" | "users" | "geography" | "subscription" | "enquiries" | "access_control"
  >("profile");

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [accessPermissions, setAccessPermissions] = useState<CandidateAccessPermissions>(
    DEFAULT_CANDIDATE_ACCESS_PERMISSIONS
  );
  const [permissionsSaved, setPermissionsSaved] = useState(false);
  const [liveEntitlements, setLiveEntitlements] = useState<CandidateFeatureEntitlements>(
    DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS
  );
  const [liveKaryakartaAccess, setLiveKaryakartaAccess] = useState<Record<string, string[]>>({});
  const [liveDefaultKaryakartaPerms, setLiveDefaultKaryakartaPerms] = useState<string[]>([]);
  const [liveSavingPermissions, setLiveSavingPermissions] = useState(false);
  const [livePermissionsError, setLivePermissionsError] = useState("");
  const [liveTab, setLiveTab] = useState<"overview" | "access_control">("overview");

  // Subscribe to central candidate store for instant reactivity
  useEffect(() => {
    if (!IS_DEV_PREVIEW) {
      const controller = new AbortController();
      setLiveCandidate(null);
      setLoadError("");
      apiFetch<LiveCandidate>(`/distributor/candidates/${encodeURIComponent(candidateId)}`, { signal: controller.signal })
        .then(({ data }) => {
          if (!controller.signal.aborted) {
            setLiveCandidate(data);
            setLiveEntitlements(
              data.featureEntitlements || DEFAULT_CANDIDATE_FEATURE_ENTITLEMENTS,
            );
            setLiveKaryakartaAccess(buildModuleAccessMap(data.karyakartas || []));
            setLiveDefaultKaryakartaPerms(data.defaultKaryakartaPermissions || []);
          }
        })
        .catch((error) => { if (!controller.signal.aborted) setLoadError(error.message); });
      return () => controller.abort();
    }
    const cand = candidateStore.getCandidateById(candidateId) || null;
    setCandidate(cand);
    if (cand) {
      setAccessPermissions(cand.accessControl ?? DEFAULT_CANDIDATE_ACCESS_PERMISSIONS);
    }

    const unsubscribe = candidateStore.subscribe(() => {
      const updated = candidateStore.getCandidateById(candidateId);
      if (updated) {
        setCandidate(updated);
        setAccessPermissions(updated.accessControl ?? DEFAULT_CANDIDATE_ACCESS_PERMISSIONS);
      }
    });
    return unsubscribe;
  }, [candidateId]);

  if (!IS_DEV_PREVIEW) {
    const handleSaveLivePermissions = async () => {
      if (!liveCandidate) return;
      setLiveSavingPermissions(true);
      setLivePermissionsError("");
      setPermissionsSaved(false);
      try {
        const res = await apiFetch<{
          featureEntitlements: CandidateFeatureEntitlements;
          defaultKaryakartaPermissions: string[];
          karyakartas: ScopedKaryakartaSummary[];
        }>(`/distributor/candidates/${encodeURIComponent(liveCandidate.id)}/permissions`, {
          method: "PATCH",
          body: JSON.stringify({
            featureEntitlements: liveEntitlements,
            karyakartaModuleAccess: liveKaryakartaAccess,
            defaultKaryakartaPermissions: liveDefaultKaryakartaPerms,
          }),
        });
        if (res.data) {
          setLiveCandidate((prev) =>
            prev
              ? {
                  ...prev,
                  featureEntitlements: res.data.featureEntitlements,
                  defaultKaryakartaPermissions: res.data.defaultKaryakartaPermissions,
                  karyakartas: res.data.karyakartas,
                }
              : prev,
          );
          setLiveEntitlements(res.data.featureEntitlements);
          setLiveKaryakartaAccess(buildModuleAccessMap(res.data.karyakartas || []));
          setLiveDefaultKaryakartaPerms(res.data.defaultKaryakartaPermissions || []);
        }
        setPermissionsSaved(true);
        setTimeout(() => setPermissionsSaved(false), 3000);
      } catch (err) {
        setLivePermissionsError(
          err instanceof Error ? err.message : "Failed to save permissions.",
        );
      } finally {
        setLiveSavingPermissions(false);
      }
    };

    return (
      <DistributorLayout
        title={liveCandidate?.name || ui("Candidate Profile")}
        subtitle={
          liveCandidate
            ? `ID: ${liveCandidate.code} • ${liveCandidate.constituency} (${liveCandidate.electionType})`
            : undefined
        }
      >
        <Link href="/distributor/candidates" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white transition">
          <ArrowLeft className="w-4 h-4" />
          <span>{ui("Back to Candidates")}</span>
        </Link>
        {loadError && <p className="py-4 text-sm text-red-600" role="alert">{loadError}</p>}
        {!loadError && !liveCandidate && <p className="py-4 text-sm" role="status">{ui("Loading candidate…")}</p>}
        {liveCandidate && (
          <div className="mt-5 space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#29364A] text-xs font-bold">
              <button
                type="button"
                onClick={() => setLiveTab("overview")}
                className={`flex items-center gap-2 px-4 py-2.5 border-b-2 -mb-px transition cursor-pointer ${
                  liveTab === "overview"
                    ? "border-[#1D61E0] text-[#1D61E0]"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{ui("Candidate Overview")}</span>
              </button>
              <button
                type="button"
                onClick={() => setLiveTab("access_control")}
                className={`flex items-center gap-2 px-4 py-2.5 border-b-2 -mb-px transition cursor-pointer ${
                  liveTab === "access_control"
                    ? "border-[#1D61E0] text-[#1D61E0]"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{ui("Access Control & Karyakarta Permissions")}</span>
              </button>
            </div>

            {liveTab === "overview" && (
              <>
                <dl className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2 dark:border-[#29364A] dark:bg-[#151E2D]">
                  {[
                    ["Candidate ID", liveCandidate.code], ["Status", liveCandidate.status === "PENDING" ? ui("Pending Approval") : liveCandidate.status],
                    ["Constituency", liveCandidate.constituency], ["District", liveCandidate.district],
                    ["Election Type", liveCandidate.electionType], ["Plan", liveCandidate.planType],
                    ["Voters", liveCandidate.totalVoters.toLocaleString()], ["Users", liveCandidate.totalUsers.toLocaleString()],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-slate-500 dark:text-[#94A3B8] text-xs">{label}</dt><dd className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{value || "—"}</dd></div>
                  ))}
                </dl>
                <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-[#29364A] dark:bg-[#151E2D]">
                  <h2 className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{ui("Assigned users")}</h2>
                  {liveCandidate.users.length ? (
                    <ul className="mt-3 space-y-2 text-xs">
                      {liveCandidate.users.map((user) => (
                        <li key={user.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#29364A] last:border-none">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{user.name}</span>
                          <span className="text-slate-500 dark:text-[#94A3B8]">{user.role} · {user.status}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-3 text-slate-500 text-xs">{ui("No users assigned.")}</p>}
                </section>
              </>
            )}

            {liveTab === "access_control" && (
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-5 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#29364A]">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#1D61E0]" />
                      <span>{ui("Feature Entitlements & Candidate-Specific Karyakarta Access")}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                      {ui("Manage candidate-level feature access and assign individual Karyakartas under")} {liveCandidate.name} {ui("to delegated modules.")}
                    </p>
                  </div>
                </div>

                {permissionsSaved && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-bold">{ui("Entitlements and Karyakarta permissions saved!")}</span>
                  </div>
                )}

                {livePermissionsError && (
                  <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                    {livePermissionsError}
                  </div>
                )}

                <CandidateEntitlementsEditor
                  mode="control-panel"
                  featureEntitlements={liveEntitlements}
                  onChangeEntitlements={(next) => {
                    setPermissionsSaved(false);
                    setLiveEntitlements(next);
                  }}
                  karyakartas={liveCandidate.karyakartas || []}
                  karyakartaModuleAccess={liveKaryakartaAccess}
                  onChangeKaryakartaAccess={(next) => {
                    setPermissionsSaved(false);
                    setLiveKaryakartaAccess(next);
                  }}
                  defaultKaryakartaPermissions={liveDefaultKaryakartaPerms}
                  onChangeDefaultKaryakartaPermissions={setLiveDefaultKaryakartaPerms}
                  candidateName={liveCandidate.name}
                />

                <div className="pt-3 border-t border-slate-100 dark:border-[#29364A] flex justify-end">
                  <button
                    type="button"
                    disabled={liveSavingPermissions}
                    onClick={handleSaveLivePermissions}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#1D61E0] hover:bg-blue-600 disabled:opacity-60 shadow-premium-xs transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{liveSavingPermissions ? ui("Saving...") : ui("Save Permissions")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </DistributorLayout>
    );
  }

  if (!candidate) {
    return (
      <DistributorLayout title={ui("Candidate Not Found")}>
        <div className="p-8 text-center text-xs text-slate-500">
          {ui("The requested candidate could not be found or is not assigned to your franchise.")}
        </div>
      </DistributorLayout>
    );
  }

  const candidateEnquiries = mockScopedEnquiries.filter(
    (e: ScopedEnquiry) => e.candidateName.includes(candidate.name) || e.candidateId === candidate.id
  );

  return (
    <DistributorLayout
      title={`Candidate Control Panel: ${candidate.name}`}
      subtitle={`ID: ${candidate.id} • ${candidate.constituency} (${candidate.electionType})`}
    >
      <div className="space-y-6">
        {/* Back navigation & Quick status bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/distributor/candidates"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{ui("Back to Candidates Directory")}</span>
          </Link>

          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                candidate.accountType === "DEMO" || candidate.accountType === "Demo"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
              }`}
            >
              {candidate.accountType} {ui("ACCOUNT")}
            </span>
            <Badge
              variant={
                candidate.status === "ACTIVE"
                  ? "success"
                  : candidate.status === "PENDING_APPROVAL"
                  ? "warning"
                  : "neutral"
              }
              size="md"
            >
              {candidate.status === "PENDING_APPROVAL" ? ui("Pending Approval") : candidate.status.replace("_", " ")}
            </Badge>
          </div>
        </div>

        {/* HERO PROFILE & BRANDING BANNER (Cover Banner Background + Profile Photo) */}
        <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-[#29364A] shadow-premium-sm bg-white dark:bg-[#151E2D]">
          {/* Cover Banner Image with Gradient Overlay */}
          <div className="h-44 sm:h-52 w-full relative bg-slate-900 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={candidate.images.coverBannerUrl}
              alt="Candidate Cover Banner"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />

            {/* Quick Slogan Tag */}
            <div className="absolute bottom-3 left-6 right-6 flex items-center justify-between text-white/90">
              <span className="text-xs font-marathi font-bold tracking-wide truncate max-w-xl">
                {ui("“")}{candidate.slogan}{ui("”")}
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md hidden sm:inline-block">
                {ui("Franchise Managed")}
              </span>
            </div>
          </div>

          {/* Profile Details & Actions Row */}
          <div className="p-6 pt-0 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6 -mt-12 sm:-mt-14">
            {/* Left: Avatar & Candidate Names */}
            <div className="flex items-end gap-4.5">
              {/* Profile Photo */}
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white dark:bg-[#151E2D] p-1.5 shadow-2xl ring-4 ring-[#1D61E0] shrink-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={candidate.images.profilePhotoUrl}
                  alt={candidate.name}
                  className="w-full h-full object-cover rounded-2xl"
                />
              </div>

              {/* Names & Badges */}
              <div className="space-y-1 pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-[#F8FAFC]">
                    {candidate.name}
                  </h2>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-[#1D61E0] border border-blue-200 dark:border-blue-900 flex items-center gap-1.5">
                    <div className="w-4 h-4 rounded bg-white p-0.5 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={candidate.images.partySymbolUrl}
                        alt="Symbol"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span>{candidate.party}</span>
                  </span>
                </div>

                <p className="text-sm font-semibold text-amber-600 dark:text-amber-400 font-marathi">
                  {candidate.marathiName} • {candidate.constituency}
                </p>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-[#94A3B8] pt-1">
                  <span className="flex items-center gap-1 font-mono font-bold text-slate-700 dark:text-[#94A3B8]">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{candidate.mobile}</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{candidate.district}, {candidate.state}</span>
                  </span>
                  <span>•</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {candidate.subscriptionTier}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {/* Edit Candidate Profile Button */}
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#1B2638] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-[#29364A] shadow-sm transition cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5 text-blue-600" />
                <span>{ui("Edit Profile")}</span>
              </button>

              {/* Manage Images Hub Button */}
              <button
                type="button"
                onClick={() => setActiveTab("images")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer ${
                  activeTab === "images"
                    ? "bg-purple-600 text-white"
                    : "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 border border-purple-200 dark:border-purple-900"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{ui("Manage Images")}</span>
              </button>

              {/* Live App Preview Shortcut */}
              <button
                type="button"
                onClick={() => setActiveTab("app_preview")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition shadow-premium-xs cursor-pointer ${
                  activeTab === "app_preview"
                    ? "bg-blue-600 text-white"
                    : "bg-[#1D61E0] hover:bg-blue-600 text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{ui("Candidate App Preview")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation Bar */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-[#29364A] text-xs font-bold overflow-x-auto">
          {[
            { id: "profile", label: "Candidate 360° Profile", icon: Users },
            { id: "images", label: "Major Images & Assets (6)", icon: ImageIcon, badge: "Editable" },
            { id: "app_preview", label: "Live App & Slip Preview", icon: Smartphone, badge: "Real-Time" },
            { id: "users", label: `War Room Staff (${candidate.totalUsers})`, icon: Users },
            { id: "geography", label: "Election & Geography", icon: MapPin },
            { id: "subscription", label: "Subscription & Services", icon: CreditCard },
            {
              id: "enquiries",
              label: `Enquiries (${candidateEnquiries.length})`,
              icon: FileQuestion,
            },
            {
              id: "access_control",
              label: "Access Control",
              icon: Lock,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 transition -mb-px whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-[#1D61E0] text-[#1D61E0]"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[9.5px] px-1.5 py-0.2 rounded-full font-bold ${
                      isActive
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                        : "bg-slate-100 text-slate-600 dark:bg-[#1B2638] dark:text-[#94A3B8]"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* TAB PANELS                                                */}
        {/* ========================================================= */}

        {/* TAB 1: CANDIDATE 360° PROFILE */}
        {activeTab === "profile" && (
          <div className="space-y-6">
            {/* Quick Action Bar inside Profile */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Central Candidate Profile Information")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ui("Synchronized with Candidate Admin credentials and public campaign channels")}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#1D61E0] hover:bg-blue-600 text-white shadow-premium-xs transition cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>{ui("Edit Information")}</span>
              </button>
            </div>

            {/* Profile Information Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              {/* 1. Personal Information */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>{ui("1. Personal Information")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Official English Name:")}</span>
                    <strong className="text-slate-900 dark:text-[#F8FAFC] font-bold">{candidate.name}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Marathi / Devnagari Name:")}</span>
                    <strong className="text-slate-900 dark:text-[#F8FAFC] font-marathi font-bold">{candidate.marathiName}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Gender / Age:")}</span>
                    <span className="text-slate-700 dark:text-[#94A3B8] font-semibold">{candidate.gender} • {candidate.age || 48} {ui("Years")}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Education:")}</span>
                    <span className="text-slate-700 dark:text-[#94A3B8]">{candidate.education || ui("Post Graduate")}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Profession / Occupation:")}</span>
                    <span className="text-slate-700 dark:text-[#94A3B8]">{candidate.occupation || ui("Social Reformer")}</span>
                  </div>
                </div>
              </div>

              {/* 2. Contact & Helpline Information */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <Phone className="w-4 h-4 text-emerald-600" />
                  <span>{ui("2. Contact & Helpline")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Direct Contact Mobile:")}</span>
                    <strong className="font-mono text-slate-900 dark:text-[#F8FAFC] font-bold">{candidate.mobile}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Campaign Email:")}</span>
                    <span className="text-blue-600 font-mono">{candidate.email}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("WhatsApp Citizen Helpline:")}</span>
                    <span className="font-mono text-emerald-600 font-bold">{candidate.whatsappHelpline}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Office Phone:")}</span>
                    <span className="font-mono text-slate-700 dark:text-[#94A3B8]">{candidate.officePhone || "020-25448899"}</span>
                  </div>
                </div>
              </div>

              {/* 3. Political & Party Affiliation */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <Building className="w-4 h-4 text-purple-600" />
                  <span>{ui("3. Political Party & Symbol")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Party Name:")}</span>
                    <strong className="text-slate-900 dark:text-[#F8FAFC] font-bold">{candidate.party}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Party Acronym:")}</span>
                    <span className="font-mono font-bold text-blue-600">{candidate.partyAcronym}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("ECI Election Symbol:")}</span>
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded bg-white p-0.5 border border-slate-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={candidate.images.partySymbolUrl}
                          alt="Symbol"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{ui("Allocated")}</span>
                    </div>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Candidate Role:")}</span>
                    <span className="font-semibold text-slate-700 dark:text-[#94A3B8]">
                      {candidate.candidateType === "MAIN" ? ui("Lead Principal Candidate") : candidate.candidateType}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4. Election Information */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <Vote className="w-4 h-4 text-blue-600" />
                  <span>{ui("4. Election & Schedule")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Election Type:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{candidate.electionType}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Seat Category:")}</span>
                    <span className="font-semibold text-slate-700 dark:text-[#94A3B8]">{candidate.seatCategory || ui("GENERAL")}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Polling Date:")}</span>
                    <strong className="text-emerald-600 dark:text-emerald-400 font-bold">{candidate.pollingDate || ui("20 Nov 2026")}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Election Year:")}</span>
                    <span className="font-mono text-slate-700 dark:text-[#94A3B8]">{candidate.electionYear || "2026"}</span>
                  </div>
                </div>
              </div>

              {/* 5. Constituency Geography */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <MapPin className="w-4 h-4 text-rose-600" />
                  <span>{ui("5. Constituency Geography")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Constituency:")}</span>
                    <strong className="text-slate-900 dark:text-[#F8FAFC] font-bold">{candidate.constituency}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("District & State:")}</span>
                    <span className="text-slate-700 dark:text-[#94A3B8]">{candidate.district}, {candidate.state}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500">{ui("Mapped Polling Booths:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{candidate.totalBooths || 284} {ui("Polling Stations")}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Total Registered Electors:")}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {candidate.totalVoters ? candidate.totalVoters.toLocaleString() : "342,150"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 6. Office Address & Channels */}
              <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-5 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>{ui("6. Campaign Office & Slogan")}</span>
                </h4>
                <div className="space-y-2">
                  <div className="py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500 block mb-0.5">{ui("Campaign Head Office Address:")}</span>
                    <p className="text-slate-800 dark:text-slate-200 font-medium">
                      {candidate.officeAddress}, {candidate.city} - {candidate.pincode}
                    </p>
                  </div>
                  <div className="py-1 border-b border-slate-100 dark:border-[#29364A]">
                    <span className="text-slate-500 block mb-0.5">{ui("Campaign Slogan:")}</span>
                    <p className="text-amber-600 dark:text-amber-400 font-marathi font-bold">
                      {ui("“")}{candidate.slogan}{ui("”")}
                    </p>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">{ui("Public Slip Download:")}</span>
                    <a
                      href={candidate.publicSlipUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 font-mono underline truncate max-w-[200px]"
                    >
                      {candidate.publicSlipUrl}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MAJOR IMAGES & ASSETS HUB (REQ: Client Major Requirement) */}
        {activeTab === "images" && (
          <CandidateImageManager
            candidate={candidate}
            onImagesUpdated={(updated) => setCandidate(updated)}
          />
        )}

        {/* TAB 3: LIVE CANDIDATE APP PREVIEW */}
        {activeTab === "app_preview" && (
          <CandidateAppPreview candidate={candidate} />
        )}

        {/* TAB 4: USERS */}
        {activeTab === "users" && (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Campaign Staff & War Room Seats")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ui("Users authorized to access this candidate's mobile and desktop portal")}
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#1D61E0]">
                {ui("4 of 10 Seats Used")}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {[
                { name: "Rahul Deshmukh", role: "Campaign Manager", mobile: "+91 98220 54321", status: "Active" },
                { name: "Sunil Shinde", role: "Booth Coordinator", mobile: "+91 98220 65432", status: "Active" },
                { name: "Pooja Kulkarni", role: "Social & WhatsApp Lead", mobile: "+91 98220 76543", status: "Active" },
                { name: "Mahesh Jadhav", role: "Field Karyakarta", mobile: "+91 98220 87654", status: "Active" },
              ].map((user, idx) => (
                <div key={idx} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">{user.name}</div>
                    <div className="text-[11px] text-slate-500">{ui(user.role)} • {user.mobile}</div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {ui(user.status)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: GEOGRAPHY & DATA SEGREGATION */}
        {activeTab === "geography" && (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-6 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                {ui("Electoral Geography & Territorial Mapping")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {ui("Administrative constituency boundaries and enforced data partition scope")}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A]">
                <span className="text-slate-400 block text-[10.5px]">{ui("Assembly Constituency")}</span>
                <strong className="text-slate-900 dark:text-[#F8FAFC] text-sm block mt-0.5">{candidate.constituency}</strong>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A]">
                <span className="text-slate-400 block text-[10.5px]">{ui("Parent Parliamentary (PC)")}</span>
                <strong className="text-slate-900 dark:text-[#F8FAFC] text-sm block mt-0.5">{candidate.pcName || ui("34 - Pune")}</strong>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A]">
                <span className="text-slate-400 block text-[10.5px]">{ui("Mapped Booth Stations")}</span>
                <strong className="text-slate-900 dark:text-[#F8FAFC] text-sm block mt-0.5">{candidate.totalBooths || 284} {ui("Polling Booths")}</strong>
              </div>
            </div>

            {/* Electoral Data Partition & Segregation Boundary */}
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-[#29364A] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#1D61E0] text-white flex items-center justify-center font-bold shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {ui("Electoral Data Partition & Segregation Boundary")}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {ui("Enforced structured isolation preventing cross-constituency data leakage")}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  {candidate.dataPartitioning?.isolationBoundaryStatus || ui("ENFORCED")}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A]">
                  <span className="text-slate-500 text-[11px]">{ui("Constituency Partition Key")}</span>
                  <div className="font-mono font-bold text-[#1D61E0] text-sm mt-0.5">
                    {candidate.dataPartitioning?.constituencyPartitionKey || ui("MH-AC214-KOTHRUD")}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A]">
                  <span className="text-slate-500 text-[11px]">{ui("Assigned Booth Range")}</span>
                  <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">
                    {ui("Booth #")}{candidate.dataPartitioning?.boothStart || 1} – #{candidate.dataPartitioning?.boothEnd || 284}
                  </div>
                  <span className="text-[10px] text-emerald-600 font-bold">
                    {candidate.dataPartitioning?.totalAssignedBooths || 284} {ui("Total Booths")}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A]">
                  <span className="text-slate-500 text-[11px]">{ui("Partitioning Strategy")}</span>
                  <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-xs mt-0.5">
                    {candidate.dataPartitioning?.partitionStrategy === "FULL_CONSTITUENCY"
                      ? ui("Full Constituency Roll")
                      : candidate.dataPartitioning?.partitionStrategy === "CLUSTERED_BY_WARD"
                      ? ui("Clustered by Ward")
                      : ui("Prabhaag Segmented")}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A]">
                  <span className="text-slate-500 text-[11px]">{ui("Electoral Roll Cap")}</span>
                  <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">
                    {(candidate.dataPartitioning?.electoralRollCap || 342150).toLocaleString()}
                  </div>
                  <span className="text-[10px] text-slate-500">{ui("Max Voters Ingest")}</span>
                </div>
              </div>

              <div className="pt-1">
                <span className="text-xs font-bold text-slate-700 dark:text-[#94A3B8] block mb-2">
                  {ui("Designated Campaign Segments & Access Wings:")}
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    candidate.dataPartitioning?.campaignCriteria || [
                      "Main Candidate War Room",
                      "Full Electoral Roll Locus",
                      "Verified Mobile Directory",
                    ]
                  ).map((crit, cIdx) => (
                    <span
                      key={cIdx}
                      className="px-2.5 py-1 rounded-xl text-xs font-medium bg-blue-100/70 dark:bg-blue-900/40 text-[#1D61E0] border border-blue-200 dark:border-blue-800 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                      <span>{crit}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SUBSCRIPTION */}
        {activeTab === "subscription" && (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                  {ui("Franchise Subscription & Add-on Modules")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {ui("Official commercial license parameters published on central price book")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {candidate.hasAi && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    {ui("AI Mode Active")}
                  </span>
                )}
                <Badge variant="success" size="md">
                  {candidate.subscriptionTier}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] space-y-2">
                <span className="text-slate-400 block font-bold uppercase tracking-wider text-[10px]">
                  {ui("Subscription Status & License")}
                </span>
                <div className="flex justify-between">
                  <span className="text-slate-500">{ui("Plan Code:")}</span>
                  <span className="font-mono font-bold text-[#1D61E0]">{candidate.subscriptionPlan}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{ui("Validity Period:")}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#1D61E0]" />
                    <span>
                      {candidate.subscriptionPlan.startsWith("ELECTION")
                        ? ui("Election End Date + 15 Days Grace Period")
                        : candidate.subscriptionPlan.startsWith("OFFICE_12M")
                        ? ui("12 Months Continuous Office License")
                        : candidate.subscriptionPlan.startsWith("OFFICE_6M")
                        ? ui("6 Months Continuous Office License")
                        : ui("Strict 5-Day Evaluation Window")}
                    </span>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{ui("Expires At:")}</span>
                  <strong className="text-emerald-600 font-semibold">{candidate.subscriptionExpiresAt}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{ui("Account Type:")}</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{candidate.accountType}</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] space-y-2">
                <span className="text-slate-400 block font-bold uppercase tracking-wider text-[10px]">
                  {ui("Enabled Modules & Entitlements")}
                </span>
                <div className="space-y-1.5 text-slate-700 dark:text-[#94A3B8]">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{ui("Voter Roll PDF Generation & Family Chits")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{ui("Excel Export & Custom Demographic Filters")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{ui("Structured Electoral Data Segregation by Booth Range")}</span>
                  </div>
                  {candidate.hasAi && (
                    <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-medium">
                      <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
                      <span>{ui("AI Family Grouping, Voice Caller DID & Predictive Sentiment")}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: ENQUIRIES */}
        {activeTab === "enquiries" && (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              {ui("Generated Service Enquiries (")}{candidateEnquiries.length})
            </h3>
            {candidateEnquiries.length === 0 ? (
              <p className="text-slate-400 italic">{ui("No enquiries logged for this candidate.")}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {candidateEnquiries.map((enq) => (
                  <div key={enq.id} className="py-3 flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900 dark:text-[#F8FAFC] block">{enq.serviceType}: {enq.requestedPackage}</strong>
                      <span className="text-slate-400">{enq.enquiryNumber} • {enq.requestDate}</span>
                    </div>
                    <div className="text-right">
                      <strong className="text-slate-900 dark:text-[#F8FAFC] block font-bold">{enq.amount}</strong>
                      <span className="text-emerald-600 font-semibold">{enq.paymentStatus}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 8: ACCESS CONTROL */}
        {activeTab === "access_control" && (
          <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-premium-xs space-y-5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#29364A]">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1D61E0]" />
                  <span>{ui("Candidate & Staff Access Control")}</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  {ui("Toggle module permissions for")} {candidate.name}{ui("'s candidate admin and war room staff accounts")}
                </p>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-[#1D61E0] dark:text-[#38BDF8] border border-blue-200 dark:border-blue-900 self-start sm:self-auto">
                {Object.values(accessPermissions).filter(Boolean).length} {ui("of 6 Permissions Enabled")}
              </span>
            </div>

            {permissionsSaved && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold">{ui("Access permissions saved and applied for")} {candidate.name}!</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(
                [
                  {
                    key: "editProfileInfo",
                    label: "Edit Profile & Info",
                    description: "Allow updating candidate personal details, contact info, and campaign slogan",
                  },
                  {
                    key: "manageImagesBanners",
                    label: "Manage Images & Banners",
                    description: "Allow uploading and modifying profile photos, cover banners, symbols, and icons",
                  },
                  {
                    key: "liveAppSlipPreview",
                    label: "Live App & Slip Preview",
                    description: "Allow previewing mobile app branding, digital voter slips, and WhatsApp templates",
                  },
                  {
                    key: "warRoomStaffManagement",
                    label: "War Room Staff Management",
                    description: "Allow adding, removing, and managing campaign staff and booth coordinator seats",
                  },
                  {
                    key: "electionGeographySettings",
                    label: "Election & Geography Settings",
                    description: "Allow modifying constituency boundaries, booth ranges, and partition rules",
                  },
                  {
                    key: "aiModeSubscriptionControls",
                    label: "AI Mode & Subscription Controls",
                    description: "Allow managing AI module toggles, plan upgrades, and add-on service controls",
                  },
                ] as { key: keyof CandidateAccessPermissions; label: string; description: string }[]
              ).map((perm) => {
                const enabled = accessPermissions[perm.key];
                return (
                  <label
                    key={perm.key}
                    className={`flex items-start gap-3 p-4 rounded-2xl border transition cursor-pointer ${
                      enabled
                        ? "bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/70"
                        : "bg-slate-50/70 dark:bg-[#0B101A] border-slate-200 dark:border-[#29364A] hover:border-slate-300 dark:hover:border-[#3E4F68]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => {
                        setPermissionsSaved(false);
                        setAccessPermissions((prev) => ({
                          ...prev,
                          [perm.key]: e.target.checked,
                        }));
                      }}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#1D61E0] focus:ring-[#1D61E0] cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                          {perm.label}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            enabled
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-slate-200/80 text-slate-600 dark:bg-[#1B2638] dark:text-[#94A3B8]"
                          }`}
                        >
                          {enabled ? ui("Allowed") : ui("Restricted")}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-1">
                        {perm.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-[#29364A] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                {ui("Changes apply to candidate ID")} <strong className="font-mono text-slate-700 dark:text-slate-200">{candidate.id}</strong> {ui("upon saving.")}
              </span>
              <button
                type="button"
                onClick={() => {
                  const updated = candidateStore.updateCandidateAccessControl(candidate.id, accessPermissions);
                  if (updated) {
                    setCandidate(updated);
                    setPermissionsSaved(true);
                    setTimeout(() => setPermissionsSaved(false), 3000);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#1D61E0] hover:bg-blue-600 dark:hover:bg-[#2563EB] shadow-premium-xs transition cursor-pointer active:scale-[0.98]"
              >
                <Check className="w-4 h-4" />
                <span>{ui("Save Permissions")}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Candidate Profile Modal */}
      {isEditModalOpen && (
        <EditCandidateModal
          isOpen={isEditModalOpen}
          candidate={candidate}
          onClose={() => setIsEditModalOpen(false)}
          onSaved={(updated) => {
            setCandidate(updated);
          }}
        />
      )}
    </DistributorLayout>
  );
}
