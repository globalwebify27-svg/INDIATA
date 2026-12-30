"use client";

import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  IndianRupee,
  TrendingUp,
  CreditCard,
  Clock,
  CheckCircle2,
  Download,
  ArrowUpRight,
  Building,
  Users,
  Search,
  ShieldCheck,
  Wallet,
  Receipt,
  Check,
} from "lucide-react";
import { DistributorLayout } from "../../../distributor/components/distributor-layout";
import { useDistributorAuth } from "../../../distributor/context/distributor-auth-context";
import { useToast } from "@/context/toast-context";
import { apiFetch, type ApiResponse } from "@/lib/api-client";

interface LedgerSummary {
  grossTurnover: number;
  totalCommission: number;
  settledPayouts: number;
  pendingPayouts: number;
  availableBalance: number;
  commissionRatePct: number;
  bankDetails: {
    bankName: string | null;
    bankAccountName: string | null;
    bankAccountNumber: string | null;
    bankIfsc: string | null;
  };
}

interface LedgerTransaction {
  id: string;
  transactionRef: string;
  organizationId: string | null;
  planType: string;
  grossAmount: number;
  commissionAmount: number;
  commissionRatePct: number;
  status: string;
  paymentMethod: string | null;
  utrNumber: string | null;
  createdAt: string;
}

interface LedgerPayout {
  id: string;
  payoutNumber: string;
  amount: number;
  status: string;
  requestedAt: string;
  settledAt: string | null;
  utrNumber: string | null;
}

interface ScopedCandidateIdentity {
  id: string;
  candidateName: string;
  code: string;
  constituency: string | null;
}

const revenueGroups = [
  { label: "Election Module", plans: ["ELECTION_MODULE"], barClass: "h-full bg-blue-600 rounded-full" },
  { label: "Constituency Office", plans: ["OFFICE_1M", "OFFICE_6M", "OFFICE_12M"], barClass: "h-full bg-indigo-600 rounded-full" },
  { label: "Trial Demo", plans: ["TRIAL_5D"], barClass: "h-full bg-purple-600 rounded-full" },
];

function formatAmount(amount: number | null | undefined) {
  return amount == null ? "—" : `₹ ${amount.toLocaleString("en-IN")}`;
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

async function readScopedList<T>(endpoint: string, field: string, signal: AbortSignal) {
  const records: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await apiFetch<Record<string, unknown> & { meta: { totalPages: number } }>(
      `${endpoint}?page=${page}&limit=100`,
      { signal },
    );
    const items = result.data?.[field];
    if (!result.success || !Array.isArray(items) || !Number.isInteger(result.data?.meta?.totalPages)) {
      throw new Error("The server did not return the requested distributor records.");
    }
    records.push(...items);
    totalPages = result.data.meta.totalPages;
    page += 1;
  } while (page <= totalPages);
  return records;
}

export default function DistributorEarningsDashboardPage() {
  const ui = useUiText("distributor");
  const { distributor } = useDistributorAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<"overview" | "candidates" | "pricing" | "transactions">("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const delayedSearchTerm = useDebouncedValue(searchTerm, 300);
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [isRequestingPayout, setIsRequestingPayout] = useState(false);
  const [ledgerSummary, setLedgerSummary] = useState<LedgerSummary | null>(null);
  const [transactions, setTransactions] = useState<LedgerTransaction[] | null>(null);
  const [payouts, setPayouts] = useState<LedgerPayout[] | null>(null);
  const [candidateIdentities, setCandidateIdentities] = useState<ScopedCandidateIdentity[] | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [ledgerError, setLedgerError] = useState(false);
  const ledgerLoad = useRef<AbortController | null>(null);

  const loadLedgerData = useCallback(async () => {
    ledgerLoad.current?.abort();
    const controller = new AbortController();
    ledgerLoad.current = controller;
    const { signal } = controller;
    setLedgerLoading(true);
    setLedgerError(false);
    const [sumRes, transactionRes, payoutRes, candidateRes] = await Promise.allSettled([
      apiFetch<LedgerSummary>("/distributor/ledger/summary", { signal }),
      readScopedList<LedgerTransaction>("/distributor/ledger/transactions", "transactions", signal),
      readScopedList<LedgerPayout>("/distributor/payouts", "payouts", signal),
      readScopedList<ScopedCandidateIdentity>("/distributor/candidates", "candidates", signal),
    ]);
    if (signal.aborted) return false;

    const summary = sumRes.status === "fulfilled" && sumRes.value.success ? sumRes.value.data : null;
    setLedgerSummary(summary);
    setTransactions(transactionRes.status === "fulfilled" ? transactionRes.value : null);
    setPayouts(payoutRes.status === "fulfilled" ? payoutRes.value : null);
    setCandidateIdentities(candidateRes.status === "fulfilled" ? candidateRes.value : null);
    const complete = Boolean(summary) && [transactionRes, payoutRes, candidateRes].every((result) => result.status === "fulfilled");
    setLedgerError(!complete);
    setLedgerLoading(false);
    return complete;
  }, []);

  useEffect(() => {
    void loadLedgerData();
    return () => ledgerLoad.current?.abort();
  }, [loadLedgerData]);

  const bankDetails = ledgerSummary?.bankDetails;
  const maskedAccount = bankDetails?.bankAccountNumber
    ? `•••• •••• ${bankDetails.bankAccountNumber.slice(-4)}`
    : "—";
  const commissionRate = ledgerSummary ? `${ledgerSummary.commissionRatePct}%` : "—";
  const pendingPayoutBalance = ledgerSummary?.availableBalance;

  const candidatesById = useMemo(
    () => new Map((candidateIdentities ?? []).map((candidate) => [candidate.id, candidate])),
    [candidateIdentities],
  );
  const candidateEarnings = React.useMemo(() => (transactions ?? []).flatMap((txn) => {
    const candidate = txn.organizationId ? candidatesById.get(txn.organizationId) : undefined;
    if (!candidate) return [];
    return [{
      ...txn,
      candidateId: candidate.id,
      candidateName: candidate.candidateName,
      candidateCode: candidate.code,
      constituency: candidate.constituency || "—",
      planName: txn.planType.replaceAll("_", " "),
    }];
  }), [transactions, candidatesById]);
  const search = delayedSearchTerm.trim().toLowerCase();
  const filteredCandidateEarnings = React.useMemo(() => candidateEarnings.filter((candidate) =>
    [candidate.candidateName, candidate.candidateCode, candidate.constituency]
      .some((value) => value.toLowerCase().includes(search)),
  ), [candidateEarnings, search]);
  const candidateCount = new Set(candidateEarnings.filter(item => item.status === "COMPLETED").map(item => item.candidateId)).size;
  const recentCandidates = new Map<string, (typeof candidateEarnings)[number]>();
  for (const earning of candidateEarnings) {
    if (earning.status !== "COMPLETED") continue;
    if (!recentCandidates.has(earning.candidateId)) recentCandidates.set(earning.candidateId, earning);
    if (recentCandidates.size === 4) break;
  }
  const recentCandidateEarnings = Array.from(recentCandidates.values());

  const completedTransactions = (transactions ?? []).filter((txn) => txn.status === "COMPLETED");
  const now = new Date();
  const monthStart = (offset: number) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1);
  const monthlyTurnover = (start: number, end: number) =>
    completedTransactions.reduce((total, txn) => {
      const date = Date.parse(txn.createdAt);
      return date >= start && date < end ? total + txn.grossAmount : total;
    }, 0);
  const currentMonthTurnover = monthlyTurnover(monthStart(0), monthStart(1));
  const previousMonthTurnover = monthlyTurnover(monthStart(-1), monthStart(0));
  const turnoverChange = previousMonthTurnover > 0
    ? ((currentMonthTurnover - previousMonthTurnover) / previousMonthTurnover) * 100
    : null;

  const ledgerRows = [
    ...(transactions ?? []).map((txn) => {
      const candidate = txn.organizationId ? candidatesById.get(txn.organizationId) : undefined;
      const plan = txn.planType.replaceAll("_", " ");
      return {
        key: `transaction-${txn.id}`,
        reference: txn.transactionRef,
        date: txn.createdAt,
        description: candidate ? `${plan} — ${candidate.candidateName}` : plan,
        method: txn.paymentMethod,
        utr: txn.utrNumber,
        amount: txn.commissionAmount,
        status: txn.status,
      };
    }),
    ...(payouts ?? []).map((payout) => ({
      key: `payout-${payout.id}`,
      reference: payout.payoutNumber,
      date: payout.settledAt || payout.requestedAt,
      description: "Commission payout",
      method: null,
      utr: payout.utrNumber,
      amount: payout.amount,
      status: payout.status,
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const openPayoutModal = () => {
    setPayoutAmount(pendingPayoutBalance ? String(pendingPayoutBalance) : "");
    setIsPayoutModalOpen(true);
  };

  const handleRequestPayout = async () => {
    if (isRequestingPayout) return;
    const amount = Number(payoutAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("error", ui("Payout Request Failed"), ui("Enter a valid withdrawal amount."));
      return;
    }

    setIsRequestingPayout(true);
    try {
      const response = await apiFetch<never>("/distributor/payouts/request", {
        method: "POST",
        body: JSON.stringify({
          amount,
          remarks: "Franchise commission payout withdrawal",
        }),
      }) as ApiResponse<never> & { payout?: { id: string; amount: number } };
      if (!response.success || !response.payout?.id || typeof response.payout.amount !== "number") {
        throw new Error("The server did not confirm the payout request.");
      }

      showToast(
        "success",
        ui("Payout Request Submitted"),
        ui("Withdrawal request for ₹") + " " + String(response.payout.amount.toLocaleString("en-IN")) + " " + ui("submitted to Super Admin Treasury."),
      );
      setIsPayoutModalOpen(false);
      const ledgerRefreshed = await loadLedgerData().catch(() => false);
      if (!ledgerRefreshed) {
        showToast("warning", ui("Ledger Refresh Failed"), ui("The payout request was submitted. Reload the page to see the updated balance."));
      }
    } catch (error) {
      showToast("error", ui("Payout Request Failed"), error instanceof Error ? error.message : "Unable to submit the payout request.");
    } finally {
      setIsRequestingPayout(false);
    }
  };

  const handleDownloadInvoice = () => {
    showToast("info", ui("Download Unavailable"), ui("A verified document is currently unavailable for download."));
  };

  return (
    <DistributorLayout
      title={ui("Price & Earnings Command Center")}
      subtitle={ui("Comprehensive revenue oversight, pricing matrix, candidate commission breakdowns, and transaction settlements.")}
    >
      <div className="space-y-6">
        <div role="status" hidden={!ledgerLoading && !ledgerError}>
          {ledgerLoading ? ui("Loading earnings…") : ui("Some earnings records could not be loaded.")}
        </div>
        {/* =================================================================== */}
        {/* TOP HERO KPI OVERVIEW CARDS                                         */}
        {/* =================================================================== */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Gross Franchise Turnover */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-slate-500 dark:text-[#94A3B8]">
              <span className="text-xs font-semibold">{ui("Total Territory Turnover")}</span>
              <Building className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-[#F8FAFC] font-tabular">
              {formatAmount(ledgerSummary?.grossTurnover)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8] flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-semibold text-emerald-600">{turnoverChange == null ? "—" : `${turnoverChange > 0 ? "+" : ""}${turnoverChange.toFixed(1)}%`}</span>
              <span>{ui("vs previous month")}</span>
            </div>
          </div>

          {/* Card 2: Total Commission Earned (20%) */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-blue-200 dark:border-blue-900/50 shadow-xs space-y-2 bg-gradient-to-br from-blue-500/5 to-transparent">
            <div className="flex items-center justify-between text-blue-600 dark:text-blue-400">
              <span className="text-xs font-semibold">{ui("Distributor Share (")}{commissionRate})</span>
              <IndianRupee className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-blue-600 dark:text-blue-400 font-tabular">
              {formatAmount(ledgerSummary?.totalCommission)}
            </div>
            <div className="text-[11px] text-blue-600/80 dark:text-blue-400/80 font-bold">{ui("Current franchise commission rate")}</div>
          </div>

          {/* Card 3: Disbursed Settled Amount */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-emerald-200 dark:border-emerald-900/50 shadow-xs space-y-2 bg-gradient-to-br from-emerald-500/5 to-transparent">
            <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
              <span className="text-xs font-semibold">{ui("Disbursed / Received")}</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-tabular">
              {formatAmount(ledgerSummary?.settledPayouts)}
            </div>
            <div className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 font-bold">{ui("Transferred directly to bank account")}</div>
          </div>

          {/* Card 4: Pending Payout Balance */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-amber-200 dark:border-amber-900/50 shadow-xs space-y-2 bg-gradient-to-br from-amber-500/5 to-transparent">
            <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
              <span className="text-xs font-semibold">{ui("Available for Payout")}</span>
              <Wallet className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-tabular">
              {formatAmount(pendingPayoutBalance)}
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-slate-400 dark:text-[#94A3B8]">{formatAmount(ledgerSummary?.pendingPayouts)} {ui("pending payout")}</span>
              <button
                onClick={openPayoutModal}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                <span>{ui("Request Payout")}</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/* NAVIGATION TABS BAR                                                 */}
        {/* =================================================================== */}
        <div className="flex flex-wrap items-center gap-2 p-1 bg-slate-100 dark:bg-[#1B2638] rounded-2xl border border-slate-200 dark:border-[#29364A] max-w-fit">
          <button
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "overview"
                ? "bg-white dark:bg-[#151E2D] text-blue-600 dark:text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{ui("Overview & Breakdown")}</span>
          </button>

          <button
            onClick={() => setActiveTab("candidates")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "candidates"
                ? "bg-white dark:bg-[#151E2D] text-blue-600 dark:text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{ui("Earnings by Candidate (")}{transactions && candidateIdentities ? candidateCount : "—"})</span>
          </button>

          <button
            onClick={() => setActiveTab("pricing")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "pricing"
                ? "bg-white dark:bg-[#151E2D] text-blue-600 dark:text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]"
            }`}
          >
            <IndianRupee className="w-3.5 h-3.5" />
            <span>{ui("Commercial Pricing Matrix")}</span>
          </button>

          <button
            onClick={() => setActiveTab("transactions")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "transactions"
                ? "bg-white dark:bg-[#151E2D] text-blue-600 dark:text-[#2087FE] shadow-xs"
                : "text-slate-600 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F8FAFC]"
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>{ui("Payouts & Transactions Ledger")}</span>
          </button>
        </div>

        {/* =================================================================== */}
        {/* TAB 1: OVERVIEW & BREAKDOWN                                         */}
        {/* =================================================================== */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Revenue Progress & Candidate Quick List */}
            <div className="lg:col-span-2 space-y-6">
              <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#29364A]">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Active Franchise Performance")}</h3>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("Completed ledger revenue split by subscription type.")}</p>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                    {ui("Territory:")} {distributor?.territory || "—"}
                  </span>
                </div>

                <div className="space-y-3">
                  {revenueGroups.map((group) => {
                    const entries = completedTransactions.filter((txn) => group.plans.includes(txn.planType));
                    const accounts = new Set(entries.flatMap((txn) => txn.organizationId ? [txn.organizationId] : [])).size;
                    const gross = entries.reduce((total, txn) => total + txn.grossAmount, 0);
                    const commission = entries.reduce((total, txn) => total + txn.commissionAmount, 0);
                    const turnover = ledgerSummary?.grossTurnover;
                    const share = turnover ? Math.min(100, gross / turnover * 100) : 0;
                    return (
                      <div key={group.label}>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="text-slate-700 dark:text-slate-300">{ui(group.label)} ({transactions ? `${accounts} Accounts` : "—"})</span>
                          <span className="text-slate-900 dark:text-[#F8FAFC] font-bold font-tabular">{transactions ? `${formatAmount(gross)} (Earned: ${formatAmount(commission)})` : "—"}</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-[#0B101A] overflow-hidden">
                          <div className={group.barClass} style={{ width: `${share}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick candidate list */}
              <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Recent Candidate Earnings")}</h3>
                  <button
                    onClick={() => setActiveTab("candidates")}
                    className="text-xs font-bold text-blue-600 dark:text-[#2087FE] hover:underline"
                  >
                    {ui("View All →")}
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-[#29364A]">
                  {transactions && candidateIdentities && recentCandidateEarnings.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("No candidate earnings recorded.")}</p>
                  )}
                  {recentCandidateEarnings.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">{c.candidateName}</div>
                        <div className="text-[11px] text-slate-400 dark:text-[#94A3B8]">{c.constituency} • {c.planName}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-emerald-600 dark:text-emerald-400 font-tabular">+ ₹ {c.commissionAmount.toLocaleString("en-IN")}</div>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          c.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border dark:border-emerald-800"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:border dark:border-amber-800"
                        }`}>
                          {c.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 1 Col: Payout Information & Bank Vitals */}
            <div className="space-y-6">
        <div role="status" hidden={!ledgerLoading && !ledgerError}>
          {ledgerLoading ? ui("Loading earnings…") : ui("Some earnings records could not be loaded.")}
        </div>
              <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-[#29364A]">
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Franchise Bank Settlement")}</h3>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#1B2638] border border-slate-200 dark:border-[#29364A] text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Bank Name:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{bankDetails?.bankName || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Account No:")}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-[#F8FAFC]">{maskedAccount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("IFSC Code:")}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-[#F8FAFC]">{bankDetails?.bankIfsc || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Beneficiary:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{bankDetails?.bankAccountName || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Settlement Cycle:")}</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">{ui("1st & 15th of Every Month")}</span>
                  </div>
                </div>

                <button
                  onClick={openPayoutModal}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Wallet className="w-4 h-4" />
                  <span>{ui("Request Instant Payout (")}{formatAmount(pendingPayoutBalance)})</span>
                </button>
              </div>

              {/* Commission Policy Callout */}
              <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-200">
                  <ShieldCheck className="w-4 h-4 text-[#2087FE]" />
                  <span>{ui("Franchise Commercial Guarantee")}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                  {ui("Every candidate account provisioned in your allocated territory is subject to your franchise commission rate. Commission is credited upon Super Admin clearance.")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 2: CANDIDATE EARNINGS BREAKDOWN                                 */}
        {/* =================================================================== */}
        {activeTab === "candidates" && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#29364A]">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Earnings by Candidate Account")}</h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("Granular accounting of gross license revenue and net distributor commission per candidate.")}</p>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={ui("Search candidate or constituency...")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-slate-50 dark:bg-[#0B101A] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 w-56 sm:w-64"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#29364A]">
              <table className="candidate-table dark-theme-table w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#111A28] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8] border-b border-slate-200 dark:border-[#29364A]">
                  <tr>
                    <th className="py-3 px-3.5">{ui("Candidate / Code")}</th>
                    <th className="py-3 px-3.5">{ui("Constituency")}</th>
                    <th className="py-3 px-3.5">{ui("Package Enrolled")}</th>
                    <th className="py-3 px-3.5">{ui("Transaction Date")}</th>
                    <th className="py-3 px-3.5">{ui("Gross Billing")}</th>
                    <th className="py-3 px-3.5">{ui("Commission")}</th>
                    <th className="py-3 px-3.5 text-right">{ui("Transaction Status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-transparent">
                  {transactions && candidateIdentities && filteredCandidateEarnings.length === 0 && (
                    <tr><td colSpan={7} className="text-xs text-slate-500 dark:text-[#94A3B8] px-4 py-3">
                      {candidateEarnings.length ? ui("No matching candidate earnings.") : ui("No candidate earnings recorded.")}
                    </td></tr>
                  )}
                  {filteredCandidateEarnings.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60 dark:hover:bg-[#202D40] transition-colors border-b border-slate-100 dark:border-white/[0.18]">
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-[#F8FAFC]">{c.candidateName}</div>
                        <div className="font-mono text-[10px] text-slate-400 dark:text-[#94A3B8]">{c.candidateCode}</div>
                      </td>
                      <td className="py-3 px-3.5 text-slate-700 dark:text-slate-300 font-medium">
                        {c.constituency}
                      </td>
                      <td className="py-3 px-3.5">
                        <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{c.planName}</span>
                        <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400">{c.planType}</div>
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 dark:text-slate-400">
                        {formatDate(c.createdAt)}
                      </td>
                      <td className="py-3 px-3.5 font-bold font-tabular text-slate-900 dark:text-[#F8FAFC]">
                        ₹ {c.grossAmount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3.5 font-black font-tabular text-emerald-600 dark:text-emerald-400">
                        {formatAmount(c.commissionAmount)} ({c.commissionRatePct}%)
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                        }`}>
                          {c.status === "COMPLETED" ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          <span>{c.status}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 3: COMMERCIAL PRICING & MARGINS MATRIX                          */}
        {/* =================================================================== */}
        {activeTab === "pricing" && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
            <div className="pb-3 border-b border-slate-100 dark:border-[#29364A]">
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Commercial Pricing & Margins Schedule")}</h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("Reference purchase prices, suggested retail prices, and example margins per package.")}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Plan 1 */}
              <div className="p-4 rounded-2xl border-2 border-blue-500/40 bg-white dark:bg-[#151E2D] shadow-sm space-y-3 relative">
                <span className="absolute top-3 right-3 text-[10px] font-extrabold uppercase bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 px-2 py-0.5 rounded">
                  {ui("Most Popular")}
                </span>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{ui("PLAN-EL-AI")}</div>
                <h4 className="text-base font-black text-slate-900 dark:text-[#F8FAFC] leading-tight">{ui("Election Module with AI Mode")}</h4>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/60 dark:border-[#29364A] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Client Retail:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 1,50,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Distributor Base:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 1,20,000</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-[#29364A] font-bold text-emerald-600 dark:text-emerald-400">
                    <span>{ui("Net Margin (20%):")}</span>
                    <span>{ui("₹ 30,000 / account")}</span>
                  </div>
                </div>
              </div>

              {/* Plan 2 */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] shadow-xs space-y-3">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{ui("PLAN-EL-STD")}</div>
                <h4 className="text-base font-black text-slate-900 dark:text-[#F8FAFC] leading-tight">{ui("Election Module Standard")}</h4>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/60 dark:border-[#29364A] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Client Retail:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 95,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Distributor Base:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 76,000</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-[#29364A] font-bold text-emerald-600 dark:text-emerald-400">
                    <span>{ui("Net Margin (20%):")}</span>
                    <span>{ui("₹ 19,000 / account")}</span>
                  </div>
                </div>
              </div>

              {/* Plan 3 */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] shadow-xs space-y-3">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{ui("PLAN-OFF-12M")}</div>
                <h4 className="text-base font-black text-slate-900 dark:text-[#F8FAFC] leading-tight">{ui("Constituency Office 12-Month")}</h4>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/60 dark:border-[#29364A] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Client Retail:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 1,20,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Distributor Base:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 96,000</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-[#29364A] font-bold text-emerald-600 dark:text-emerald-400">
                    <span>{ui("Net Margin (20%):")}</span>
                    <span>{ui("₹ 24,000 / account")}</span>
                  </div>
                </div>
              </div>

              {/* Plan 4 */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#151E2D] shadow-xs space-y-3">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{ui("PLAN-OFF-6M")}</div>
                <h4 className="text-base font-black text-slate-900 dark:text-[#F8FAFC] leading-tight">{ui("Constituency Office 6-Month")}</h4>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/60 dark:border-[#29364A] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Client Retail:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 40,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Distributor Base:")}</span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">₹ 32,000</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-[#29364A] font-bold text-emerald-600 dark:text-emerald-400">
                    <span>{ui("Net Margin (20%):")}</span>
                    <span>{ui("₹ 8,000 / account")}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================== */}
        {/* TAB 4: PAYOUTS & TRANSACTIONS LEDGER                                */}
        {/* =================================================================== */}
        {activeTab === "transactions" && (
          <div className="p-5 rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-[#29364A]">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Financial Transactions & Payouts Ledger")}</h3>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8]">{ui("Recorded ledger transactions, payout requests, and UTR tracking numbers.")}</p>
              </div>

              <button
                onClick={handleDownloadInvoice}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#3E4F68] bg-white dark:bg-[#243247] text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#1B2638] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-[#94A3B8]" />
                <span>{ui("Export Statement (PDF)")}</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#29364A]">
              <table className="w-full text-left text-xs candidate-table dark-theme-table">
                <thead className="bg-slate-50 dark:bg-[#111A28] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8] border-b border-slate-200 dark:border-[#29364A]">
                  <tr>
                    <th className="py-3 px-3.5">{ui("Txn Reference")}</th>
                    <th className="py-3 px-3.5">{ui("Date")}</th>
                    <th className="py-3 px-3.5">{ui("Description")}</th>
                    <th className="py-3 px-3.5">{ui("Method & UTR")}</th>
                    <th className="py-3 px-3.5">{ui("Commission / Payout Amount")}</th>
                    <th className="py-3 px-3.5">{ui("Status")}</th>
                    <th className="py-3 px-3.5 text-right">{ui("Receipt")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.18]">
                  {transactions && payouts && ledgerRows.length === 0 && (
                    <tr><td colSpan={7} className="text-xs text-slate-500 dark:text-[#94A3B8] px-4 py-3">
                      {ui("No transactions or payouts recorded.")}
                    </td></tr>
                  )}
                  {ledgerRows.map((txn) => (
                    <tr key={txn.key} className="border-b border-slate-100 dark:border-white/[0.18] hover:bg-slate-50/60 dark:hover:bg-[#202D40] transition-colors">
                      <td className="py-3 px-3.5 font-mono font-bold text-blue-600 dark:text-[#38BDF8]">
                        {txn.reference}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                        {formatDate(txn.date)}
                      </td>
                      <td className="py-3 px-3.5 font-medium text-slate-900 dark:text-[#F8FAFC] max-w-xs truncate">
                        {txn.description}
                      </td>
                      <td className="py-3 px-3.5">
                        <span className="font-bold text-slate-800 dark:text-[#F8FAFC]">{txn.method || "—"}</span>
                        <div className="font-mono text-[10px] text-slate-400 dark:text-[#94A3B8]">{txn.utr || "—"}</div>
                      </td>
                      <td className="py-3 px-3.5 font-black font-tabular text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {formatAmount(txn.amount)}
                      </td>
                      <td className="py-3 px-3.5">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          ["COMPLETED", "SETTLED"].includes(txn.status)
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                        }`}>
                          {txn.status}
                        </span>
                      </td>
                      <td className="py-3 px-3.5 text-right">
                        <button
                          type="button"
                          onClick={handleDownloadInvoice}
                          className="p-1 hover:bg-slate-100 dark:hover:bg-[#243247] rounded-lg text-slate-500 dark:text-[#94A3B8] hover:text-blue-600 dark:hover:text-[#38BDF8] cursor-pointer"
                          title={ui("Download Receipt")}
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* REQUEST PAYOUT MODAL                                                */}
      {/* =================================================================== */}
      {isPayoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151E2D] border border-slate-200 dark:border-[#29364A] p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
              <Wallet className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Request Commission Payout")}</h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                {ui("Eligible funds will be transferred to your verified franchise bank account")}
                {bankDetails?.bankName && maskedAccount !== "—" ? ` (${bankDetails.bankName} ${maskedAccount})` : ""}.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200 dark:border-[#29364A] text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Available Balance:")}</span>
                <span className="font-bold text-emerald-600 font-tabular">{formatAmount(pendingPayoutBalance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Transfer Time:")}</span>
                <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">{ui("Same-day RTGS / NEFT")}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-white">
                {ui("Withdrawal Amount (₹)")}
              </label>
              <input
                type="number"
                value={payoutAmount}
                max={pendingPayoutBalance}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-[#29364A] bg-white dark:bg-[#0B101A] text-sm font-bold text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:ring-2 focus:ring-emerald-500 font-tabular"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsPayoutModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#3E4F68] bg-white dark:bg-[#243247] hover:bg-slate-50 dark:hover:bg-[#1B2638] text-slate-700 dark:text-[#F8FAFC] text-xs font-semibold cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleRequestPayout}
                disabled={isRequestingPayout}
                aria-busy={isRequestingPayout}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                {ui("Confirm Withdrawal")}
              </button>
            </div>
          </div>
        </div>
      )}
    </DistributorLayout>
  );
}
