"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useEffect, useCallback } from "react";
import {
  CreditCard,
  Key,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Store,
  Phone,
  Save,
  RotateCcw,
  ExternalLink,
  X,
  Inbox,
  Edit3,
  Trash2,
  Package,
  Bot,
} from "lucide-react";
import { OrganizationPlanType } from "@rajtantra/common-types";
import { superAdminApi } from "../../services/superadmin-api";
import { useToast } from "@/context/toast-context";
import { LicenseRecord } from "@/app/api/superadmin/store";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import {
  loadSubscriptionRequests,
  decideSubscriptionRequestAsSuperAdmin,
  loadPartnerStoreConfig,
  savePartnerStoreConfig,
  DEFAULT_PARTNER_STORE_CONFIG,
  SUBSCRIPTION_UPDATED_EVENT,
  type SubscriptionRequestRecord,
  type PartnerStoreConfig,
} from "@/lib/subscription-requests";

type SubAdminTab = "requests" | "plans" | "store" | "licenses";

type LiveSubscriptionRequest = Omit<SubscriptionRequestRecord, "submittedAt" | "decisionAt"> & {
  createdAt: string;
  reviewedAt: string | null;
};

interface SubscriptionPlanItem {
  id: string;
  code: string;
  name: string;
  category: "TRIAL" | "OFFICE" | "ELECTION";
  planType: string;
  durationDays: number;
  priceInr: number;
  maxKaryakartas: number;
  aiIncluded: boolean;
  aiCreditsPool: number;
  aiSeatsLimit: number;
  features: string[];
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
}

export function SubscriptionsView() {
  const ui = useUiText("superadmin");
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<SubAdminTab>("requests");

  // Existing License Governance state
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const delayedSearchTerm = useDebouncedValue(searchTerm, 300);
  const [showGenModal, setShowGenModal] = useState(false);
  const [newCandidateName, setNewCandidateName] = useState("");
  const [newPlanName, setNewPlanName] = useState("Vidhan Sabha Enterprise (12M)");
  const [newAmount, setNewAmount] = useState("₹2,50,000");

  // Multi-Portal Subscription Requests Queue
  const [subRequests, setSubRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "ACTIVE" | "DECLINED">("ALL");
  const [declineTarget, setDeclineTarget] = useState<SubscriptionRequestRecord | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [decidingRequest, setDecidingRequest] = useState(false);

  // Partner Store & Promotional Links Settings Card
  const [storeForm, setStoreForm] = useState<PartnerStoreConfig>(DEFAULT_PARTNER_STORE_CONFIG);
  const [savingStore, setSavingStore] = useState(false);

  // Dynamic Subscription Plans CRUD
  const [plans, setPlans] = useState<SubscriptionPlanItem[]>([]);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: "",
    code: "",
    category: "ELECTION" as "TRIAL" | "OFFICE" | "ELECTION",
    planType: OrganizationPlanType.ELECTION_MODULE as string,
    durationDays: "180",
    priceInr: "95000",
    maxKaryakartas: "250",
    aiIncluded: false,
    aiCreditsPool: "150000",
    aiSeatsLimit: "10",
    featuresText: "Full Voter Roll\nDigital & Thermal Voter Slips\nTurnout Tracker",
    isPopular: false,
    isActive: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    if (IS_DEV_PREVIEW) {
      setSubRequests(loadSubscriptionRequests());
      setStoreForm(loadPartnerStoreConfig());
    }
    try {
      const [subRes, plansRes, storeRes] = await Promise.allSettled([
        superAdminApi.getSubscriptions(),
        superAdminApi.getSubscriptionPlans(),
        IS_DEV_PREVIEW ? Promise.resolve(null) : apiFetch<PartnerStoreConfig>("/subscriptions/store-config"),
      ]);
      if (IS_DEV_PREVIEW && subRes.status === "fulfilled" && subRes.value.success) {
        const raw = Array.isArray(subRes.value.data) ? subRes.value.data : [];
        const normalized = raw.map((item: any, idx: number) => ({
          id: item.id || `lic-${idx}`,
          licenseKey:
            item.licenseKey ||
            item.referenceId ||
            `LIC-${String(item.id || idx).slice(0, 8).toUpperCase()}`,
          candidateName: item.candidateName || "Candidate Office",
          planName: item.planName || "Standard Plan",
          planType: item.planType || "OFFICE_1M",
          amount:
            item.amount ||
            (item.hasAiMode ? "AI Enabled Quote" : "Standard License"),
          issuedDate:
            item.issuedDate ||
            (item.createdAt ? String(item.createdAt).slice(0, 10) : "2026-01-01"),
          expiresAt: item.expiresAt || "12 Months Validity",
          status:
            item.status === "ACTIVE" || item.status === "Active"
              ? "Active"
              : item.status === "PENDING"
                ? "Expiring Soon"
                : item.status || "Active",
          autoRenew: Boolean(item.autoRenew),
        }));
        setLicenses(normalized);
      }
      if (!IS_DEV_PREVIEW) {
        if (subRes.status === "fulfilled" && subRes.value.success && Array.isArray(subRes.value.data)) {
          const liveRequests: LiveSubscriptionRequest[] = subRes.value.data;
          setSubRequests(liveRequests.map(({ createdAt, reviewedAt, ...request }) => ({
            ...request,
            submittedAt: new Date(createdAt).toLocaleString("en-IN"),
            decisionAt: reviewedAt ? new Date(reviewedAt).toLocaleString("en-IN") : undefined,
          })));
        } else {
          setSubRequests([]);
          toast(ui("Failed to load subscription requests."), "error");
        }
        if (storeRes.status === "fulfilled" && storeRes.value?.success && storeRes.value.data) {
          setStoreForm(storeRes.value.data);
        } else {
          toast(ui("Failed to load partner store settings."), "error");
        }
      }
      if (plansRes.status === "fulfilled" && plansRes.value.success && Array.isArray(plansRes.value.data)) {
        setPlans(plansRes.value.data || []);
      } else if (!IS_DEV_PREVIEW) {
        setPlans([]);
        toast(ui("Failed to load subscription plans."), "error");
      }
    } catch {
      toast(ui("Failed to load subscription catalog & licenses."), "error");
    } finally {
      setLoading(false);
    }
  }, [toast, ui]);

  useEffect(() => {
    loadData();
    if (!IS_DEV_PREVIEW) return;
    const sync = () => {
      setSubRequests(loadSubscriptionRequests());
      setStoreForm(loadPartnerStoreConfig());
    };
    window.addEventListener(SUBSCRIPTION_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SUBSCRIPTION_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandidateName.trim()) {
      toast(ui("Please enter a candidate name."), "warning");
      return;
    }
    try {
      const res = await superAdminApi.generateLicense(newCandidateName, newPlanName, newAmount);
      if (res.success) {
        toast(ui("Generated license key:") + " " + String(res.data.licenseKey), "success");
        setShowGenModal(false);
        setNewCandidateName("");
        loadData();
      }
    } catch {
      toast(ui("License generation failed."), "error");
    }
  };

  const handleApproveRequest = async (req: SubscriptionRequestRecord) => {
    if (!IS_DEV_PREVIEW) {
      await decideLiveRequest(req, "APPROVE");
      return;
    }
    const updated = decideSubscriptionRequestAsSuperAdmin(req.id, "APPROVE");
    if (updated) {
      setSubRequests(loadSubscriptionRequests());
      apiFetch(`/subscriptions/admin/requests/${req.id}/decision`, {
        method: "PATCH",
        body: JSON.stringify({ decision: "APPROVE" }),
      }).catch(() => {});
      superAdminApi
        .generateLicense(req.candidateName, req.planName, "Approved Custom Quote")
        .then((res) => {
          if (res.success) loadData();
        })
        .catch(() => {});
      toast(
        ui("Approved & Activated") + " " + String(req.referenceId) + " (" + String(req.candidateName) + " • " + String(req.constituency) + ").",
        "success"
      );
    }
  };

  const decideLiveRequest = async (
    request: SubscriptionRequestRecord,
    decision: "APPROVE" | "DECLINE",
    reason?: string,
  ) => {
    if (decidingRequest) return false;
    setDecidingRequest(true);
    try {
      const response = await apiFetch<LiveSubscriptionRequest>(
        `/subscriptions/admin/requests/${encodeURIComponent(request.id)}/decision`,
        { method: "PATCH", body: JSON.stringify({ decision, reason }) },
      );
      const status = decision === "APPROVE" ? "ACTIVE" : "DECLINED";
      if (!response.success || response.data?.id !== request.id || response.data.status !== status) {
        throw new Error("The server did not confirm the subscription decision.");
      }
      toast(
        String(decision === "APPROVE" ? "Approved" : "Declined") + " " + ui("subscription request") + " " + String(request.referenceId) + ".",
        decision === "APPROVE" ? "success" : "info",
      );
      await loadData();
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : "Subscription decision failed.", "error");
      return false;
    } finally {
      setDecidingRequest(false);
    }
  };

  const handleConfirmDecline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineTarget) return;
    if (!IS_DEV_PREVIEW) {
      const confirmed = await decideLiveRequest(
        declineTarget, "DECLINE", declineReason.trim() || "Declined by Super Admin review",
      );
      if (confirmed) {
        setDeclineTarget(null);
        setDeclineReason("");
      }
      return;
    }
    const updated = decideSubscriptionRequestAsSuperAdmin(
      declineTarget.id,
      "DECLINE",
      undefined,
      declineReason.trim() || "Declined by Super Admin review"
    );
    if (updated) {
      setSubRequests(loadSubscriptionRequests());
      apiFetch(`/subscriptions/admin/requests/${declineTarget.id}/decision`, {
        method: "PATCH",
        body: JSON.stringify({
          decision: "DECLINE",
          reason: declineReason.trim() || "Declined by Super Admin review",
        }),
      }).catch(() => {});
      toast(ui("Declined subscription request") + " " + String(declineTarget.referenceId) + ".", "info");
    }
    setDeclineTarget(null);
    setDeclineReason("");
  };

  const handleSaveStoreConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    if (!IS_DEV_PREVIEW) {
      try {
        const { storeBaseUrl, evmDemoUrl, voterKioskUrl, merchandiseUrl, printerOrderPhone } = storeForm;
        const response = await apiFetch<PartnerStoreConfig>("/subscriptions/store-config", {
          method: "PUT",
          body: JSON.stringify({ storeBaseUrl, evmDemoUrl, voterKioskUrl, merchandiseUrl, printerOrderPhone }),
        });
        if (!response.success || !response.data) throw new Error("The server did not confirm the store settings.");
        setStoreForm(response.data);
        toast(ui("Partner Store settings updated."), "success");
      } catch (error) {
        toast(error instanceof Error ? error.message : "Failed to save partner store settings.", "error");
      } finally {
        setSavingStore(false);
      }
      return;
    }
    const saved = savePartnerStoreConfig({
      ...storeForm,
      updatedBy: "Super Admin",
    });
    setStoreForm(saved);
    apiFetch("/subscriptions/store-config", {
      method: "PUT",
      body: JSON.stringify({
        storeBaseUrl: saved.storeBaseUrl,
        evmDemoUrl: saved.evmDemoUrl,
        voterKioskUrl: saved.voterKioskUrl,
        merchandiseUrl: saved.merchandiseUrl,
        printerOrderPhone: saved.printerOrderPhone,
      }),
    }).catch(() => {});
    setSavingStore(false);
    toast(
      ui("Partner Store URLs & Thermal Printer Phone updated dynamically across all Candidate portals."),
      "success"
    );
  };

  const openCreatePlanModal = () => {
    setEditingPlanId(null);
    setPlanForm({
      name: "",
      code: "",
      category: "ELECTION",
      planType: OrganizationPlanType.ELECTION_MODULE,
      durationDays: "180",
      priceInr: "95000",
      maxKaryakartas: "250",
      aiIncluded: false,
      aiCreditsPool: "150000",
      aiSeatsLimit: "10",
      featuresText: "Full Voter Roll\nDigital & Thermal Slips\nBooth Turnout Monitor",
      isPopular: false,
      isActive: true,
    });
    setShowPlanModal(true);
  };

  const openEditPlanModal = (p: SubscriptionPlanItem) => {
    setEditingPlanId(p.id);
    setPlanForm({
      name: p.name,
      code: p.code,
      category: p.category,
      planType: p.planType,
      durationDays: String(p.durationDays),
      priceInr: String(p.priceInr),
      maxKaryakartas: String(p.maxKaryakartas),
      aiIncluded: p.aiIncluded,
      aiCreditsPool: String(p.aiCreditsPool || 0),
      aiSeatsLimit: String(p.aiSeatsLimit || 0),
      featuresText: (p.features || []).join("\n"),
      isPopular: p.isPopular,
      isActive: p.isActive,
    });
    setShowPlanModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload = {
        name: planForm.name.trim(),
        ...(planForm.code.trim() ? { code: planForm.code.trim().toUpperCase() } : {}),
        category: planForm.category,
        planType: planForm.planType,
        durationDays: Number(planForm.durationDays || 30),
        priceInr: Number(planForm.priceInr || 0),
        maxKaryakartas: Number(planForm.maxKaryakartas || 50),
        aiIncluded: planForm.aiIncluded,
        aiCreditsPool: planForm.aiIncluded ? Number(planForm.aiCreditsPool || 0) : 0,
        aiSeatsLimit: planForm.aiIncluded ? Number(planForm.aiSeatsLimit || 0) : 0,
        features: planForm.featuresText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        isPopular: planForm.isPopular,
        isActive: planForm.isActive,
      };
      if (editingPlanId) {
        const res = await superAdminApi.updateSubscriptionPlan(editingPlanId, payload);
        if (res.success) toast(ui("Updated subscription plan \"") + String(payload.name) + "\".", "success");
      } else {
        const res = await superAdminApi.createSubscriptionPlan(payload);
        if (res.success) toast(ui("Created subscription plan \"") + String(payload.name) + "\".", "success");
      }
      setShowPlanModal(false);
      await loadData();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Failed to save plan.", "error");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeletePlan = async (p: SubscriptionPlanItem) => {
    if (typeof window !== "undefined") {
      const ok = window.confirm(ui("Remove subscription plan \"") + String(p.name) + ui("\"? Existing active candidates are unaffected."));
      if (!ok) return;
    }
    try {
      const res = await superAdminApi.deleteSubscriptionPlan(p.id);
      if (res.success) {
        toast(ui("Removed plan \"") + String(p.name) + "\".", "info");
        await loadData();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Delete failed.", "error");
    }
  };

  const filteredRequests = React.useMemo(() => subRequests.filter((r) => {
    const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
    const q = delayedSearchTerm.toLowerCase().trim();
    const matchesQuery =
      !q ||
      r.referenceId.toLowerCase().includes(q) ||
      r.candidateName.toLowerCase().includes(q) ||
      r.partyName.toLowerCase().includes(q) ||
      r.state.toLowerCase().includes(q) ||
      r.constituency.toLowerCase().includes(q) ||
      r.planName.toLowerCase().includes(q) ||
      (r.distributorName || "").toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  }), [subRequests, delayedSearchTerm, statusFilter]);

  const filteredLicenses = React.useMemo(() => licenses.filter(
    (l) =>
      l.candidateName.toLowerCase().includes(delayedSearchTerm.toLowerCase()) ||
      l.licenseKey.toLowerCase().includes(delayedSearchTerm.toLowerCase()) ||
      l.planName.toLowerCase().includes(delayedSearchTerm.toLowerCase())
  ), [licenses, delayedSearchTerm]);

  const pendingReqCount = subRequests.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-6">
      {/* Header + Sub-Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#2087FE]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {ui("Subscriptions, Approval Queue & Partner Store Controls")}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {ui("Approve or decline candidate subscription requests, configure partner store URLs, and issue license keys.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("requests")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "requests"
                  ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>{ui("Subscription Queue (")}{pendingReqCount} {ui("Pending)")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("plans")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "plans"
                  ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>{ui("Subscription Plans (")}{plans.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("store")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "store"
                  ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>{ui("Partner Store Config")}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("licenses")}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "licenses"
                  ? "bg-white dark:bg-slate-900 text-[#2087FE] shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Key className="w-3.5 h-3.5" />
              <span>{ui("License Ledger (")}{licenses.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* TAB 1: SUBSCRIPTION REQUESTS QUEUE */}
      {activeTab === "requests" && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 shadow-xs">
              <div className="text-xs text-amber-800 dark:text-amber-300 font-semibold">
                {ui("Pending Subscription Approvals")}
              </div>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
                {pendingReqCount} {ui("Requests")}
              </div>
              <p className="text-[11px] text-amber-700/80 dark:text-amber-300/70 mt-1">
                {ui("Exclusive Super Admin approval unlocks electoral roll & tutorials")}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/20 shadow-xs">
              <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                {ui("Approved & Active Subscriptions")}
              </div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                {subRequests.filter((r) => r.status === "ACTIVE").length} {ui("Active")}
              </div>
              <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/70 mt-1">
                {ui("Live synced across Candidate & Distributor portals")}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="text-xs text-slate-500 font-semibold">{ui("Distributor Referred")}</div>
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                {subRequests.filter((r) => Boolean(r.distributorId)).length} {ui("Referred")}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {ui("Read-only tracking auto-enabled for referring franchise")}
              </p>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={ui("Search Ref ID, candidate, state, constituency...")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="ALL">{ui("All Statuses")}</option>
              <option value="PENDING">{ui("Pending Approval")}</option>
              <option value="ACTIVE">{ui("Approved & Active")}</option>
              <option value="DECLINED">{ui("Declined")}</option>
            </select>
          </div>

          {/* Subscription Requests Queue Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">{ui("Reference & Time")}</th>
                    <th className="p-4">{ui("Candidate & Party")}</th>
                    <th className="p-4">{ui("State, Election & Constituency")}</th>
                    <th className="p-4">{ui("Selected Plan")}</th>
                    <th className="p-4">{ui("Referral")}</th>
                    <th className="p-4">{ui("Status")}</th>
                    <th className="p-4 text-right">{ui("Super Admin Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRequests.map((req) => (
                    <tr
                      key={req.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="p-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#2087FE]">{req.referenceId}</div>
                        <div className="text-[10px] text-slate-400">{req.submittedAt}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {req.candidateName}
                        </div>
                        <div className="text-[11px] text-slate-500">{req.partyName}</div>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {req.constituency}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {req.state} {ui("•")} {req.electionType}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-slate-900 dark:text-white">{req.planName}</div>
                        <div className="text-[10px] text-slate-500">
                          {req.durationLabel} {ui("•")} {req.hasAiMode ? ui("AI Mode") : ui("No AI")}
                        </div>
                      </td>
                      <td className="p-4">
                        {req.distributorName ? (
                          <div>
                            <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                              {req.referralCode || req.distributorId}
                            </span>
                            <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[140px]">
                              {req.distributorName}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">{ui("Direct Signup")}</span>
                        )}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            req.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : req.status === "DECLINED"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {req.status === "ACTIVE" && <CheckCircle2 className="w-3 h-3" />}
                          {req.status === "DECLINED" && <XCircle className="w-3 h-3" />}
                          {req.status === "PENDING" && <Clock className="w-3 h-3" />}
                          {req.status}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        {req.status === "PENDING" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApproveRequest(req)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
                            >
                              {ui("Approve & Activate")}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeclineTarget(req);
                                setDeclineReason("");
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                            >
                              {ui("Decline")}
                            </button>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400">
                            {req.reviewedBy ? `By ${req.reviewedBy}` : ui("Processed")}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredRequests.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        {ui("No subscription requests match your filters.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STORE & PROMOTIONAL LINKS SETTINGS CARD */}
      {activeTab === "store" && (
        <form
          onSubmit={handleSaveStoreConfig}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Store className="w-4 h-4 text-amber-600" />
                {ui("Store & Promotional Links Settings Card")}
              </h3>
              <p className="text-slate-500 mt-0.5">
                {ui("Configure external E-Commerce Partner Store links and Bluetooth Thermal Printer order phone number. Updates push live to all Candidate Portals.")}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              {ui("Last updated:")} {storeForm.updatedAt || ui("Today")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("E-Commerce Store Base URL *")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  required
                  value={storeForm.storeBaseUrl}
                  onChange={(e) =>
                    setStoreForm((prev) => ({ ...prev, storeBaseUrl: e.target.value }))
                  }
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
                <a
                  href={storeForm.storeBaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-600"
                  title={ui("Test URL")}
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("EVM Demo Machine — Product URL *")}
              </label>
              <input
                type="url"
                required
                value={storeForm.evmDemoUrl}
                onChange={(e) =>
                  setStoreForm((prev) => ({ ...prev, evmDemoUrl: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Voter Search Kiosk & Mobile App — Product URL *")}
              </label>
              <input
                type="url"
                required
                value={storeForm.voterKioskUrl}
                onChange={(e) =>
                  setStoreForm((prev) => ({ ...prev, voterKioskUrl: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Campaign Merchandise & Kits — Product URL *")}
              </label>
              <input
                type="url"
                required
                value={storeForm.merchandiseUrl}
                onChange={(e) =>
                  setStoreForm((prev) => ({ ...prev, merchandiseUrl: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Bluetooth Thermal Printer Order Phone Number (Phone Order Only) *")}
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-amber-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={storeForm.printerOrderPhone}
                  onChange={(e) =>
                    setStoreForm((prev) => ({ ...prev, printerOrderPhone: e.target.value }))
                  }
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-slate-800 font-mono font-bold text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setStoreForm(DEFAULT_PARTNER_STORE_CONFIG)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {ui("Reset Defaults")}
            </button>
            <button
              type="submit"
              disabled={savingStore}
              className="px-5 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{ui("Save Store & Phone Settings")}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 1B: SUBSCRIPTION PLANS CRUD CATALOG */}
      {activeTab === "plans" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {ui("Platform Subscription Plans Catalog (")}{plans.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {ui("Add, edit, or remove subscription tiers across Trial, Office, and Election Modules. Synced live with Candidate Onboarding & AI Governance.")}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreatePlanModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {ui("Add Subscription Plan")}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs flex flex-col justify-between space-y-4 ${
                  plan.isPopular
                    ? "border-[#2087FE] ring-1 ring-[#2087FE]/30"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {plan.category} • {plan.durationDays} {ui("Days")}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1.5">
                        {plan.name}
                      </h4>
                      <p className="text-[11px] font-mono text-[#2087FE]">{plan.code}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-black text-slate-900 dark:text-white">
                        ₹{plan.priceInr.toLocaleString("en-IN")}
                      </p>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          plan.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {plan.isActive ? ui("Active") : ui("Archived")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-bold">
                      {ui("Max")} {plan.maxKaryakartas} {ui("Karyakartas")}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg font-bold inline-flex items-center gap-1 ${
                        plan.aiIncluded
                          ? "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      {plan.aiIncluded
                        ? `AI: ${plan.aiSeatsLimit} Seats (${plan.aiCreditsPool.toLocaleString("en-IN")} Cr)`
                        : ui("No AI Mode")}
                    </span>
                  </div>

                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {(plan.features || []).map((f, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEditPlanModal(plan)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {ui("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(plan)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {ui("Remove")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LICENSE KEYS & GOVERNANCE (PRESERVED) */}
      {activeTab === "licenses" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="text-xs text-slate-500 font-semibold">{ui("Active War Room Licenses")}</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {licenses.filter((l) => l.status === "Active").length} {ui("Paid")}
              </div>
              <p className="text-[11px] text-emerald-600 font-medium mt-1">
                {ui("92% retention this general election cycle")}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="text-xs text-slate-500 font-semibold">{ui("Expiring Within 30 Days")}</div>
              <div className="text-2xl font-black text-amber-500 mt-1">
                {licenses.filter((l) => l.status === "Expiring Soon").length} {ui("Accounts")}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {ui("Automatic renewal dispatched to campaign leads")}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 font-semibold">{ui("Issue New Key")}</div>
                <p className="text-[11px] text-slate-400 mt-1">{ui("Generate cryptographic license")}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGenModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#2087FE] hover:bg-blue-600 text-white transition shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{ui("Generate Key")}</span>
              </button>
            </div>
          </div>

          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={ui("Search by license key, candidate, plan...")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
            />
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">{ui("License Key")}</th>
                  <th className="p-4">{ui("Candidate / Campaign")}</th>
                  <th className="p-4">{ui("Subscription Plan")}</th>
                  <th className="p-4">{ui("Amount")}</th>
                  <th className="p-4">{ui("Issued Date")}</th>
                  <th className="p-4">{ui("Expires At")}</th>
                  <th className="p-4">{ui("Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLicenses.map((lic) => (
                  <tr key={lic.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="p-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 text-[#2087FE]" />
                        {lic.licenseKey}
                      </div>
                    </td>
                    <td className="p-4 font-bold text-slate-800 dark:text-slate-200">{lic.candidateName}</td>
                    <td className="p-4 font-medium text-slate-700 dark:text-slate-300">{lic.planName}</td>
                    <td className="p-4 font-black text-slate-900 dark:text-white">{lic.amount}</td>
                    <td className="p-4 text-slate-500">{lic.issuedDate}</td>
                    <td className="p-4 text-slate-500">{lic.expiresAt}</td>
                    <td className="p-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          lic.status === "Active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {lic.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Subscription Plan */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Package className="w-5 h-5 text-[#2087FE]" />
                {editingPlanId ? ui("Edit Subscription Plan") : ui("Add New Subscription Plan")}
              </h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">{ui("Plan Name *")}</label>
                  <input
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                    placeholder={ui("e.g. Assembly Election Pro")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">{ui("Plan Code")}</label>
                  <input
                    value={planForm.code}
                    onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })}
                    placeholder={ui("Auto-generated if blank")}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">{ui("Category")}</label>
                  <select
                    value={planForm.category}
                    onChange={(e) =>
                      setPlanForm({
                        ...planForm,
                        category: e.target.value as "TRIAL" | "OFFICE" | "ELECTION",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="TRIAL">{ui("Trial")}</option>
                    <option value="OFFICE">{ui("Office CRM")}</option>
                    <option value="ELECTION">{ui("Election Module")}</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">{ui("Mapped Org Plan Type")}</label>
                  <select
                    value={planForm.planType}
                    onChange={(e) => setPlanForm({ ...planForm, planType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value={OrganizationPlanType.TRIAL_5D}>TRIAL_5D</option>
                    <option value={OrganizationPlanType.OFFICE_1M}>OFFICE_1M</option>
                    <option value={OrganizationPlanType.OFFICE_6M}>OFFICE_6M</option>
                    <option value={OrganizationPlanType.OFFICE_12M}>OFFICE_12M</option>
                    <option value={OrganizationPlanType.ELECTION_MODULE}>ELECTION_MODULE</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">{ui("Price (INR) *")}</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={planForm.priceInr}
                    onChange={(e) => setPlanForm({ ...planForm, priceInr: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">{ui("Duration (Days) *")}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={planForm.durationDays}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, durationDays: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1">{ui("Max Karyakarta Seats *")}</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={planForm.maxKaryakartas}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, maxKaryakartas: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="p-3 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40 space-y-3">
                <label className="inline-flex items-center gap-2 font-bold text-purple-900 dark:text-purple-200">
                  <input
                    type="checkbox"
                    checked={planForm.aiIncluded}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, aiIncluded: e.target.checked })
                    }
                  />
                  {ui("Include Plan-Driven AI Mode")}
                </label>
                {planForm.aiIncluded && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold block mb-1">{ui("AI Credits Pool")}</label>
                      <input
                        type="number"
                        min={1000}
                        step={5000}
                        value={planForm.aiCreditsPool}
                        onChange={(e) =>
                          setPlanForm({ ...planForm, aiCreditsPool: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="font-semibold block mb-1">{ui("AI Karyakarta Slots")}</label>
                      <input
                        type="number"
                        min={1}
                        value={planForm.aiSeatsLimit}
                        onChange={(e) =>
                          setPlanForm({ ...planForm, aiSeatsLimit: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-purple-200 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold block mb-1">
                  {ui("Features (One per line)")}
                </label>
                <textarea
                  rows={3}
                  value={planForm.featuresText}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, featuresText: e.target.value })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={planForm.isPopular}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, isPopular: e.target.checked })
                    }
                  />
                  {ui("Mark as Popular")}
                </label>
                <label className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={planForm.isActive}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, isActive: e.target.checked })
                    }
                  />
                  {ui("Active in Catalog")}
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="px-4 py-2 rounded-xl bg-[#2087FE] text-white font-bold"
                >
                  {savingPlan
                    ? ui("Saving...")
                    : editingPlanId
                      ? ui("Save Changes")
                      : ui("Create Plan")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Decline Subscription Request */}
      {declineTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {ui("Decline Request")} {declineTarget.referenceId}
              </h3>
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmDecline} className="space-y-3 text-xs">
              <p className="text-slate-500">
                {ui("Provide a reason for declining")} <strong>{declineTarget.candidateName}</strong>{ui("'s request (")}{declineTarget.planName}):
              </p>
              <textarea
                rows={3}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder={ui("Reason for decline (visible to candidate)...")}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeclineTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  {ui("Confirm Decline")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Generate License Key */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-scale-up">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-[#2087FE]" />
              {ui("Generate Official License Key")}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {ui("Issue a cryptographically signed tenant license key for candidate activation.")}
            </p>

            <form onSubmit={handleGenerate} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {ui("Candidate Name")}
                </label>
                <input
                  type="text"
                  placeholder={ui("e.g. Adv. Ganesh V. Narvekar")}
                  value={newCandidateName}
                  onChange={(e) => setNewCandidateName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {ui("Plan Tier")}
                </label>
                <select
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
                >
                  <option value="Vidhan Sabha Enterprise (12M)">{ui("Vidhan Sabha Enterprise (12M)")}</option>
                  <option value="Lok Sabha Supreme (Full Cadence)">{ui("Lok Sabha Supreme (Full Cadence)")}</option>
                  <option value="Office 1 Month Standard (1M)">{ui("Office 1 Month Standard (1M)")}</option>
                  <option value="Office 12 Months Annual (12M)">{ui("Office 12 Months Annual (12M)")}</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {ui("Contract Amount")}
                </label>
                <input
                  type="text"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowGenModal(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-[#2087FE] hover:bg-blue-600 text-white font-bold shadow-xs cursor-pointer"
                >
                  {ui("Issue License")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
