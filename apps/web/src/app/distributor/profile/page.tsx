"use client";

import { useUiText } from "@/context/app-language";
import React, { useEffect, useState } from "react";
import { MapPin, LogOut, Landmark, CheckCircle2, AlertCircle } from "lucide-react";
import { DistributorLayout } from "../../../distributor/components/distributor-layout";
import { useDistributorAuth } from "../../../distributor/context/distributor-auth-context";
import { Badge } from "@rajtantra/ui/feedback";
import { ChangePasswordCard } from "@/components/auth/change-password-card";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

export default function DistributorProfilePage() {
  const ui = useUiText("distributor");
  const { distributor, logout } = useDistributorAuth();

  const [profileExtra, setProfileExtra] = useState<any>(null);
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [bankSuccess, setBankSuccess] = useState<string | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);

  useEffect(() => {
    if (IS_DEV_PREVIEW) return;
    apiFetch<any>("/distributor/profile")
      .then((res) => {
        if (res.success && res.data) {
          setProfileExtra(res.data);
          setBankAccountName(res.data.bankDetails?.bankAccountName || "");
          setBankName(res.data.bankDetails?.bankName || "");
          setBankAccountNumber(res.data.bankDetails?.bankAccountNumber || "");
          setBankIfsc(res.data.bankDetails?.bankIfsc || "");
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankError(null);
    setBankSuccess(null);

    if (bankAccountName.trim().length < 3 || bankName.trim().length < 3 || bankAccountNumber.trim().length < 6) {
      setBankError("Please complete Account Holder Name, Bank Name, and Account Number.");
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc.trim().toUpperCase())) {
      setBankError("Valid IFSC code required (e.g. HDFC0000123).");
      return;
    }

    setSavingBank(true);
    try {
      const res = await apiFetch<any>("/distributor/profile/bank-details", {
        method: "PATCH",
        body: JSON.stringify({
          bankAccountName: bankAccountName.trim(),
          bankName: bankName.trim(),
          accountNumber: undefined,
          bankAccountNumber: bankAccountNumber.trim(),
          bankIfsc: bankIfsc.trim().toUpperCase(),
        }),
      });
      if (res.success) {
        setBankSuccess("Payout bank details updated successfully.");
      }
    } catch (err: unknown) {
      setBankError(err instanceof Error ? err.message : "Unable to update bank details.");
    } finally {
      setSavingBank(false);
    }
  };

  const displayName =
    profileExtra?.displayName || distributor?.name || distributor?.contactName || "Distributor Partner";
  const isIndividual = profileExtra?.onboardingType === "SELF_REGISTERED";

  return (
    <DistributorLayout
      title={ui("Distributor Profile & Security Credentials")}
      subtitle={ui("Manage partner details, eKYC status, payout bank account, and password")}
    >
      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Banner */}
        <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#010627] to-[#1D61E0] text-white flex items-center justify-center font-black text-xl shrink-0">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">{displayName}</h2>
                <Badge variant="success" size="md">
                  {distributor?.status || ui("APPROVED_ACTIVE")}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                <span className="font-mono font-bold text-blue-600 dark:text-[#38BDF8]">
                  {ui("ID:")} {profileExtra?.applicationId || distributor?.distributorCode || ui("DIS-101")}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {profileExtra?.cityTaluka && profileExtra?.state
                      ? `${profileExtra.cityTaluka}, ${profileExtra.state}`
                      : distributor?.territory || ui("Maharashtra")}
                  </span>
                </span>
                {profileExtra?.maskedAadhaar && (
                  <>
                    <span>•</span>
                    <span className="font-mono">{ui("Aadhaar:")} {profileExtra.maskedAadhaar}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{ui("Sign Out Session")}</span>
          </button>
        </div>

        {/* Partner Records */}
        <div className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] pb-2 border-b border-slate-100 dark:border-[#29364A]">
            {isIndividual ? ui("Individual Distributor Records") : ui("Partner Records")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/80 dark:border-[#29364A]">
              <span className="text-slate-500">{ui("Full Name:")}</span>
              <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">{displayName}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/80 dark:border-[#29364A]">
              <span className="text-slate-500">{ui("Location:")}</span>
              <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">
                {[profileExtra?.cityTaluka, profileExtra?.district, profileExtra?.state].filter(Boolean).join(", ") ||
                  distributor?.territory ||
                  "—"}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/80 dark:border-[#29364A]">
              <span className="text-slate-500">{ui("Registered Email:")}</span>
              <div className="font-bold text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">
                {profileExtra?.email || distributor?.email}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B101A] border border-slate-200/80 dark:border-[#29364A]">
              <span className="text-slate-500">{ui("Registered Mobile:")}</span>
              <div className="font-bold font-mono text-slate-900 dark:text-[#F8FAFC] text-sm mt-0.5">
                {profileExtra?.phone || distributor?.phone}
              </div>
            </div>
          </div>
        </div>

        {/* Payout Bank Details (Add/Edit later from Profile Settings) */}
        <form
          onSubmit={handleSaveBank}
          className="bg-white dark:bg-[#151E2D] rounded-3xl p-6 border border-slate-200 dark:border-[#29364A] shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-[#29364A] pb-2">
            <Landmark className="w-4 h-4 text-[#2087FE]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
              {ui("Payout Bank Details")}
            </h3>
          </div>

          {bankError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bankError}</span>
            </div>
          )}
          {bankSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{bankSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Account Holder Name")}
              </label>
              <input
                type="text"
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                placeholder={ui("Account Holder Name")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Bank Name")}
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder={ui("e.g., HDFC Bank")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("Account Number")}
              </label>
              <input
                type="text"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder={ui("Bank Account Number")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                {ui("IFSC Code")}
              </label>
              <input
                type="text"
                value={bankIfsc}
                onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                placeholder={ui("HDFC0000123")}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono uppercase"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingBank}
              className="px-4 py-2 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              {savingBank ? ui("Saving Bank Details...") : ui("Save Payout Bank Details")}
            </button>
          </div>
        </form>

        <ChangePasswordCard />
      </div>
    </DistributorLayout>
  );
}
