"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, ShieldCheck, Vote } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";
import {
  Form6WizardModal,
  type Form6WizardPayload,
} from "@/components/candidate/modules/new-voter-registration/form6-wizard-modal";
import type { Form6RegistrationRecord } from "@/components/candidate/modules/new-voter-registration/types";

interface PublicCandidateContext {
  id?: string;
  name: string;
  constituencyName: string;
  state?: string;
  district?: string;
}

export default function PublicForm6RegistrationPage() {
  const params = useParams<{ code: string }>();
  const code = params?.code || "";
  const { showToast } = useToast();

  const [context, setContext] = useState<PublicCandidateContext>({
    name: "Candidate Voter Registration Desk",
    constituencyName: "Constituency Form 6 Portal",
  });
  const [submittedAppNo, setSubmittedAppNo] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    apiFetch<PublicCandidateContext>(
      `/new-voter-registrations/public/${encodeURIComponent(code)}`
    )
      .then((res) => {
        if (res?.data?.name) {
          setContext(res.data);
        }
      })
      .catch(() => {
        // Fallback context remains usable for demo/offline links
      });
  }, [code]);

  const handlePublicSubmit = async (payload: Form6WizardPayload) => {
    const appNo = `F6-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    try {
      const res = await apiFetch<Form6RegistrationRecord>(
        `/new-voter-registrations/public/${encodeURIComponent(code)}`,
        {
          method: "POST",
          body: JSON.stringify({ ...payload, status: "SUBMITTED" }),
        }
      );
      if (res?.data?.applicationNo) {
        setSubmittedAppNo(res.data.applicationNo);
        showToast(
          "success",
          "Application Submitted",
          "Your Form 6 voter registration request has been recorded."
        );
        return;
      }
    } catch {
      // Offline / local preview storage fallback
    }

    if (typeof window !== "undefined") {
      try {
        const orgGuess = code.startsWith("cand-")
          ? "org-kasba-peth-2026"
          : context.id || "org-kasba-peth-2026";
        const key = `rajtantra_form6_records_${orgGuess}`;
        const existingRaw = localStorage.getItem(key);
        const existing: Form6RegistrationRecord[] = existingRaw
          ? JSON.parse(existingRaw)
          : [];
        const newRec: Form6RegistrationRecord = {
          ...payload,
          id: `nvr-link-${Date.now()}`,
          applicationNo: appNo,
          source: "LINK",
          status: "SUBMITTED",
          submittedAt: new Date().toISOString(),
        };
        localStorage.setItem(key, JSON.stringify([newRec, ...existing]));
      } catch {
        // ignore storage errors
      }
    }

    setSubmittedAppNo(appNo);
    showToast(
      "success",
      "Application Submitted",
      "Your Form 6 voter registration has been submitted."
    );
  };

  if (submittedAppNo) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center shadow-xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">
            Form 6 Registration Received
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Thank you for submitting your new voter registration application for{" "}
            <strong>{context.constituencyName}</strong>.
          </p>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-bold text-blue-600">
            Reference ID: {submittedAppNo}
          </div>
          <button
            type="button"
            onClick={() => setSubmittedAppNo(null)}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
          >
            Submit Another Application
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4 space-y-6">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Vote className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-black text-slate-900 dark:text-white">
              {context.name} &mdash; New Voter Registration (Form 6)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {context.constituencyName}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold self-start sm:self-center">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Verified Registration Link</span>
        </div>
      </div>

      <Form6WizardModal
        isOpen={true}
        embedded={true}
        allowDraft={false}
        uploadEndpoint={`/new-voter-registrations/public/${encodeURIComponent(code)}/upload`}
        onSubmit={handlePublicSubmit}
      />
    </div>
  );
}
