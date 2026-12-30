"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";
import {
  mockScopedCandidates,
  mockScopedEnquiries,
  type ScopedCandidate,
  type ScopedEnquiry,
} from "../data/mock-distributor-data";

function fmtDate(raw?: string | Date | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function mapStatus(raw: string): ScopedCandidate["status"] {
  const s = (raw || "").toUpperCase();
  if (s === "PENDING" || s === "PENDING_APPROVAL") return "PENDING_APPROVAL";
  if (s === "ACTIVE") return "ACTIVE";
  if (s === "SUSPENDED") return "SUSPENDED";
  if (s === "EXPIRED") return "EXPIRED";
  return "SUSPENDED";
}

export function mapDistributorCandidate(org: any, distributorId: string) {
  const plan = String(org.planType || "ELECTION_MODULE") as ScopedCandidate["subscriptionPlan"];
  const status = mapStatus(org.status);
  const expiry = org.subscriptionExpiresAt;
  const name = org.candidateName || org.name;
  const candidate: ScopedCandidate = {
    id: org.id,
    name,
    nameEnglish: name,
    nameMarathi: org.marathiName || "",
    marathiName: org.marathiName || "",
    mobile: org.mobile || "—",
    party: "—",
    partyName: "—",
    partyAcronym: "—",
    electionType: org.electionType || "VIDHAN_SABHA",
    constituency: org.constituency || "—",
    district: org.district || "—",
    state: org.state || "Maharashtra",
    accountType: plan === "TRIAL_5D" ? "DEMO" : "SALE",
    status,
    accountStatus: status === "PENDING_APPROVAL" ? "Pending Approval"
      : status === "ACTIVE" ? "Active" : status === "SUSPENDED" ? "Suspended" : "Inactive",
    subscriptionPlan: plan,
    subscriptionTier: plan.replace(/_/g, " "),
    subscriptionStatus: status === "EXPIRED" ? "Expired" : status === "ACTIVE" ? "Active" : "Pending",
    expiryDate: fmtDate(expiry),
    subscriptionExpiresAt: fmtDate(expiry),
    source: "DISTRIBUTOR",
    distributorId,
    totalUsers: Number(org.totalUsers || 0),
    hasAi: true,
    hasCampaigns: true,
    createdDate: fmtDate(org.createdAt),
    features: { aiVoiceCall: true, whatsappBot: true, familyMapping: true, pdfExport: true },
  };
  return { ...candidate, email: String(org.email || ""), registrationDate: candidate.createdDate };
}

function mapEnquiry(e: any, distributorId: string): ScopedEnquiry {
  const st = String(e.status || "PENDING").toUpperCase();
  const enquiryStatus: ScopedEnquiry["enquiryStatus"] =
    st === "APPROVED" ? "Approved" : st === "REJECTED" ? "Rejected" : "Pending";
  const services: string = e.requestedServices || "";
  const amountMatch = services.match(/₹\s?([\d,]+)/);
  return {
    id: e.id,
    enquiryNumber: e.enquiryNumber,
    candidateId: e.id,
    candidateName: e.candidateName,
    constituency: e.constituency || "—",
    serviceType: "Software Subscription",
    requestedPackage: services.split(" (")[0] || "Service Request",
    planName: services.split(" (")[0] || "Service Request",
    requestDate: fmtDate(e.createdAt),
    createdAt: fmtDate(e.createdAt),
    amount: amountMatch ? `₹ ${amountMatch[1]}` : "—",
    enquiryStatus,
    paymentStatus: enquiryStatus === "Approved" ? "Payment Verified" : "Payment Pending",
    fulfilmentStatus: enquiryStatus === "Approved" ? "In Progress" : "Awaiting Payment",
    notes: e.notes || undefined,
    distributorId,
  };
}

/**
 * Loads distributor-scoped candidates & enquiries from NestJS `/distributor/*` (MySQL).
 * Demo data is loaded only in explicit preview mode.
 */
export function useDistributorLiveData(distributorId = "") {
  const [candidates, setCandidates] = useState<ScopedCandidate[]>(IS_DEV_PREVIEW ? mockScopedCandidates : []);
  const [enquiries, setEnquiries] = useState<ScopedEnquiry[]>(IS_DEV_PREVIEW ? mockScopedEnquiries : []);
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(!IS_DEV_PREVIEW);
  const [error, setError] = useState("");

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (IS_DEV_PREVIEW) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const [candRes, enqRes] = await Promise.allSettled([
      apiFetch<any>("/distributor/candidates?page=1&limit=100", { signal }),
      apiFetch<any>("/distributor/enquiries?page=1&limit=100", { signal }),
    ]);
    if (signal?.aborted) return;

    let live = false;
    if (candRes.status === "fulfilled") {
      const list = candRes.value.data?.candidates;
      if (Array.isArray(list)) {
        setCandidates(list.map((c: any) => mapDistributorCandidate(c, distributorId)));
        live = true;
      }
    }
    if (enqRes.status === "fulfilled") {
      const list = enqRes.value.data?.enquiries;
      if (Array.isArray(list)) {
        setEnquiries(list.map((e: any) => mapEnquiry(e, distributorId)));
        live = true;
      }
    }
    if (candRes.status === "rejected") setCandidates([]);
    if (enqRes.status === "rejected") setEnquiries([]);
    if (candRes.status === "rejected" || enqRes.status === "rejected") {
      setError("Some distributor records could not be loaded. Try again.");
    }
    setIsLive(live);
    setLoading(false);
  }, [distributorId]);

  useEffect(() => {
    const ctrl = new AbortController();
    void refresh(ctrl.signal);
    return () => ctrl.abort();
  }, [refresh]);

  const createEnquiry = useCallback(
    async (input: {
      candidateName: string;
      mobile: string;
      email?: string;
      constituency: string;
      requestedPackage: string;
      amount: number;
      notes?: string;
    }) => {
      const res = await apiFetch<never>("/distributor/enquiries", {
        method: "POST",
        idempotencyKey: `enq-${input.mobile}-${input.requestedPackage}-${Date.now()}`,
        body: JSON.stringify({
          candidateName: input.candidateName,
          mobile: input.mobile,
          email: input.email,
          constituency: input.constituency,
          serviceType: "Software Subscription",
          requestedPackage: input.requestedPackage,
          amount: input.amount,
          notes: input.notes,
        }),
      });
      const response = res as typeof res & { enquiry?: { id: string; enquiryNumber: string; candidateName: string; constituency: string } };
      if (!response.success || !response.enquiry?.id) throw new Error("The server did not confirm the enquiry.");
      await refresh();
      return response.enquiry;
    },
    [refresh],
  );

  return { candidates, enquiries, isLive, loading, error, refresh, createEnquiry };
}
