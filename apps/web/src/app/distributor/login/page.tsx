"use client";

import { useUiText } from "@/context/app-language";
import React, { useState } from "react";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  UserPlus,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/context/toast-context";
import { getApiBaseUrl } from "@/lib/api-client";
import { UserRole } from "@rajtantra/common-types";

const API_BASE_URL = getApiBaseUrl();

export default function DistributorLoginPage() {
  const ui = useUiText("distributor");
  const { login } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<"request" | "verify">("request");
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotDevOtp, setForgotDevOtp] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMessage("Please enter your registered email, mobile number, or username.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await login(cleanId, password, UserRole.DISTRIBUTOR);

      if (session.requiresAction && session.distributorGate) {
        const st = session.distributorGate.status;
        if (st === "MORE_INFO_REQUIRED") {
          showToast("info", ui("Additional Info Required"), ui("Please re-upload the flagged eKYC documents."));
          window.location.replace("/distributor/reupload");
          return;
        }
        if (st === "REJECTED" || st === "SUSPENDED" || st === "INACTIVE" || st === "BLOCKED") {
          showToast("error", ui("Access Restricted"), session.distributorGate.message);
          window.location.replace("/distributor/blocked");
          return;
        }
        showToast("info", ui("Application Under Review"), session.distributorGate.message);
        window.location.replace("/distributor/pending-approval");
        return;
      }

      if (session.user.role !== UserRole.DISTRIBUTOR) {
        setErrorMessage("Access denied. This login is restricted to Distributor accounts.");
        return;
      }

      showToast("success", ui("Welcome Back"), ui("Opening your Distributor Portal..."));
      window.location.replace("/distributor/dashboard");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Invalid distributor credentials.";
      setErrorMessage(msg);
      showToast("error", ui("Sign In Failed"), msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotIdentifier.trim()) {
      setForgotError("Enter your registered email, mobile number, or username.");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: forgotIdentifier.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setForgotStep("verify");
        const devOtp = data?.data?.devOtp || data?.devOtp;
        if (devOtp) {
          setForgotDevOtp(devOtp);
          setForgotOtp(devOtp);
        }
        showToast("info", ui("OTP Dispatched"), ui("Enter the 6-digit verification code sent to your contact."));
      } else {
        setForgotError(data?.message || "Unable to find registered distributor account.");
      }
    } catch {
      setForgotError("Could not reach authentication server.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (forgotNewPassword.length < 8) {
      setForgotError("New password must be at least 8 characters.");
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError("Passwords do not match.");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: forgotIdentifier.trim(),
          otp: forgotOtp.trim(),
          newPassword: forgotNewPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast("success", ui("Password Updated"), ui("You can now sign in with your new password."));
        setShowForgotModal(false);
      } else {
        setForgotError(data?.message || "Invalid or expired OTP.");
      }
    } catch {
      setForgotError("Could not reset password.");
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#071426] flex flex-col justify-center items-center py-10 px-4 relative overflow-hidden">
      <div
        className="fixed inset-0 opacity-60 pointer-events-none"
        style={{
          backgroundSize: "36px 36px",
          backgroundImage:
            "linear-gradient(to right, rgba(96, 165, 250, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(96, 165, 250, 0.05) 1px, transparent 1px)",
        }}
      />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white/95 backdrop-blur-2xl rounded-3xl border border-white/80 shadow-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#010627] to-[#2087FE] text-white flex items-center justify-center mx-auto font-black text-xl shadow-md">
              I
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{ui("INDIATA DISTRIBUTOR PORTAL")}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900">
              {ui("Distributor Sign In")}
            </h1>
            <p className="text-xs text-slate-500">
              {ui("Access your partner workspace, candidate onboarding, and commission ledger")}
            </p>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {ui("Registered Email / Mobile / Username")}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={ui("e.g., partner@indiata.in, +919822099881, or dist-req-2026-0001")}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">{ui("Password")}</label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotIdentifier(identifier.trim());
                    setForgotStep("request");
                    setForgotError(null);
                    setShowForgotModal(true);
                  }}
                  className="text-xs font-semibold text-[#2087FE] hover:underline cursor-pointer"
                >
                  {ui("Forgot Password?")}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={ui("Enter your password")}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2087FE]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? ui("Hide password") : ui("Show password")}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#010627] to-[#2087FE] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md transition disabled:opacity-60 cursor-pointer"
            >
              <span>{isSubmitting ? ui("Verifying Account Status...") : ui("Sign In to Distributor Portal")}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 text-center space-y-2.5">
            <p className="text-xs text-slate-500">{ui("New to the INDIATA Distributor Network?")}</p>
            <Link
              href="/distributor/register"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-800 text-xs font-bold transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>{ui("Register as a New Distributor")}</span>
            </Link>
            <div>
              <Link href="/login" className="text-[11px] font-semibold text-slate-400 hover:text-slate-600">
                {ui("Switch to Central Platform Login")}
              </Link>
            </div>
          </div>
        </div>
      </div>

      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">{ui("Reset Distributor Password")}</h3>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {forgotError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {forgotError}
              </div>
            )}

            {forgotStep === "request" ? (
              <form onSubmit={handleForgotRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {ui("Registered Email / Mobile / Username")}
                  </label>
                  <input
                    type="text"
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder={ui("Enter registered email or mobile")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full py-2.5 rounded-xl bg-[#2087FE] text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60"
                >
                  {forgotLoading ? ui("Sending Verification OTP...") : ui("Send OTP / Reset Link")}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotReset} className="space-y-3">
                {forgotDevOtp && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                    {ui("Dev Mode OTP:")} <span className="font-mono font-bold">{forgotDevOtp}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{ui("6-Digit OTP")}</label>
                  <input
                    type="text"
                    value={forgotOtp}
                    onChange={(e) => setForgotOtp(e.target.value)}
                    placeholder={ui("Enter 6-digit OTP")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{ui("New Password")}</label>
                  <input
                    type="password"
                    value={forgotNewPassword}
                    onChange={(e) => setForgotNewPassword(e.target.value)}
                    placeholder={ui("Min 8 characters")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{ui("Confirm Password")}</label>
                  <input
                    type="password"
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder={ui("Re-enter password")}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60"
                >
                  {forgotLoading ? ui("Updating Password...") : ui("Verify OTP & Update Password")}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
