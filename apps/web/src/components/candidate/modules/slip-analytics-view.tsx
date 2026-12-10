"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Printer,
  MessageSquare,
  Send,
  RefreshCw,
  CheckCircle2,
  Users,
  BarChart3,
  Clock,
  Award,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface SlipAnalyticsData {
  overview: {
    totalTargetVoters: number;
    totalSlipsDispatched: number;
    deliveredCount: number;
    printedCount: number;
    generatedCount: number;
    pendingVoters: number;
    completionPct: number;
  };
  channelBreakdown: Record<string, number>;
  statusBreakdown: Record<string, number>;
  segments: {
    supporters: { total: number; dispatched: number; pct: number };
    seniorCitizens: { total: number; dispatched: number; pct: number };
    firstTimeYouth: { total: number; dispatched: number; pct: number };
  };
  boothProgress: Array<{
    boothNumber: string;
    boothName: string;
    totalVoters: number;
    dispatchedCount: number;
    deliveredCount: number;
    printedCount: number;
    pendingCount: number;
    completionPct: number;
  }>;
  karyakartaAccountability: Array<{
    karyakartaId: string;
    name: string;
    phone?: string | null;
    assignedBooths: string[];
    targetVoters: number;
    dispatchedCount: number;
    deliveredCount: number;
    undistributedCount: number;
    completionPct: number;
  }>;
}

interface RecentSlipItem {
  id: string;
  channel: string;
  status: string;
  dispatchedAt: string;
  voter?: {
    id: string;
    name: string;
    epicId?: string | null;
    boothNumber?: string | null;
    serialNumber?: number | null;
    phone?: string | null;
  };
  dispatchedBy?: {
    id: string;
    name: string;
  } | null;
}

export function SlipAnalyticsView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const { showToast } = useToast();
  const [data, setData] = useState<SlipAnalyticsData | null>(null);
  const [recentSlips, setRecentSlips] = useState<RecentSlipItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dispatchingChannel, setDispatchingChannel] = useState<string | null>(null);

  // Filters
  const [boothNumber, setBoothNumber] = useState("");
  const [classification, setClassification] = useState("");
  const [demographicSegment, setDemographicSegment] = useState("ALL");
  const [caste, setCaste] = useState("");

  // 58mm Thermal preview
  const [thermalPreviewBatch, setThermalPreviewBatch] = useState<{
    batchTag: string;
    dispatchedCount: number;
    sampleRecipients: Array<{ id: string; name: string; boothNumber?: string | null }>;
  } | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ demographicSegment });
      if (boothNumber.trim()) params.set("boothNumber", boothNumber.trim());
      if (classification) params.set("classification", classification);
      if (caste.trim()) params.set("caste", caste.trim());

      const [analyticsRes, slipsRes] = await Promise.all([
        apiFetch<SlipAnalyticsData>(`/slips/analytics?${params.toString()}`),
        apiFetch<{ slips: RecentSlipItem[] }>("/slips?page=1&limit=15"),
      ]);
      setData(analyticsRes.data || null);
      setRecentSlips(slipsRes.data?.slips || []);
    } catch (err) {
      showToast(
        "error",
        "Slip Analytics Error",
        err instanceof Error ? err.message : "Failed to load slip analytics",
      );
    } finally {
      setLoading(false);
    }
  }, [boothNumber, classification, demographicSegment, caste, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleFilteredDispatch = async (channel: "WHATSAPP_DIGITAL" | "SMS_DIGITAL" | "THERMAL_58MM") => {
    setDispatchingChannel(channel);
    try {
      const res = await apiFetch<{
        batchTag: string | null;
        dispatchedCount: number;
        alreadyDispatched?: boolean;
        message?: string;
        sampleRecipients: Array<{ id: string; name: string; boothNumber?: string | null }>;
      }>("/slips/dispatch-filtered", {
        method: "POST",
        body: JSON.stringify({
          channel,
          demographicSegment,
          ...(boothNumber.trim() ? { boothNumber: boothNumber.trim() } : {}),
          ...(classification ? { classification } : {}),
          ...(caste.trim() ? { caste: caste.trim() } : {}),
          limit: 200,
        }),
      });

      const payload = res.data ?? (res as unknown as {
        batchTag: string | null;
        dispatchedCount: number;
        alreadyDispatched?: boolean;
        message?: string;
        sampleRecipients: Array<{ id: string; name: string; boothNumber?: string | null }>;
      });

      if (!payload || payload.dispatchedCount === 0) {
        showToast(
          "info",
          "No Pending Voters",
          payload?.message ||
            "All matching voters already have a slip dispatched on this channel.",
        );
      } else {
        showToast(
          "success",
          "Slips Dispatched",
          `${payload.dispatchedCount} voter slips queued via ${channel} (${payload.batchTag}).`,
        );
        if (channel === "THERMAL_58MM" && payload.batchTag) {
          setThermalPreviewBatch({
            batchTag: payload.batchTag,
            dispatchedCount: payload.dispatchedCount,
            sampleRecipients: payload.sampleRecipients || [],
          });
        }
      }
      await loadAnalytics();
    } catch (err) {
      showToast(
        "error",
        "Dispatch Failed",
        err instanceof Error ? err.message : "Could not dispatch filtered slips",
      );
    } finally {
      setDispatchingChannel(null);
    }
  };

  const handleMarkDelivered = async (slipId: string) => {
    try {
      await apiFetch(`/slips/${slipId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "DELIVERED" }),
      });
      showToast("success", "Slip Marked Delivered", "Physical/printed slip confirmed delivered.");
      await loadAnalytics();
    } catch (err) {
      showToast("error", "Update Failed", err instanceof Error ? err.message : "Error");
    }
  };

  const ov = data?.overview;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Voter Slip Distribution Analytics Command
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Last-48-hour accountability across Karyakartas, Polling Booths, Sentiment & Demographic segments with WhatsApp/SMS & 58mm Thermal dispatch.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Live Telemetry
        </button>
      </div>

      {/* Filters & Instant Filtered Dispatch Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            value={boothNumber}
            onChange={(e) => setBoothNumber(e.target.value)}
            placeholder="Filter Booth # (e.g. 101)"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <select
            value={demographicSegment}
            onChange={(e) => setDemographicSegment(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Demographic Segments</option>
            <option value="SUPPORTERS">Supporters / Positive Voters</option>
            <option value="SENIOR_CITIZENS">Senior Citizens (Age 60+)</option>
            <option value="FIRST_TIME_YOUTH">First-Time Youth (18–25)</option>
          </select>
          <select
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="">All Sentiments</option>
            <option value="SUPPORTER">Supporter</option>
            <option value="DOUBTFUL">Doubtful</option>
            <option value="NEUTRAL">Neutral</option>
            <option value="UNDECIDED">Undecided</option>
          </select>
          <input
            value={caste}
            onChange={(e) => setCaste(e.target.value)}
            placeholder="Filter Caste / Community (optional)"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[11px] font-semibold text-slate-500">
            Trigger Filtered Last-Mile Slip Outreach (up to 200 pending voters per batch):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dispatchingChannel !== null}
              onClick={() => handleFilteredDispatch("WHATSAPP_DIGITAL")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {dispatchingChannel === "WHATSAPP_DIGITAL" ? "Sending..." : "WhatsApp Digital Slips"}
            </button>
            <button
              type="button"
              disabled={dispatchingChannel !== null}
              onClick={() => handleFilteredDispatch("SMS_DIGITAL")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {dispatchingChannel === "SMS_DIGITAL" ? "Sending..." : "SMS Digital Slips"}
            </button>
            <button
              type="button"
              disabled={dispatchingChannel !== null}
              onClick={() => handleFilteredDispatch("THERMAL_58MM")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {dispatchingChannel === "THERMAL_58MM" ? "Preparing..." : "58mm Thermal Print Batch"}
            </button>
          </div>
        </div>
      </div>

      {/* Overview KPIs */}
      {loading && !data ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          Loading Slip Distribution Analytics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Target Voters</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {(ov?.totalTargetVoters ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Matching current filters</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-cyan-600 uppercase">Slips Dispatched</div>
              <div className="text-2xl font-black text-cyan-600 dark:text-cyan-400 mt-1">
                {(ov?.totalSlipsDispatched ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {ov?.completionPct ?? 0}% campaign progress
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-emerald-600 uppercase">Confirmed Delivered</div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {(ov?.deliveredCount ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Printed: {ov?.printedCount ?? 0} • Generated: {ov?.generatedCount ?? 0}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
              <div className="text-[11px] font-bold text-amber-600 uppercase">Pending Last-Mile</div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                {(ov?.pendingVoters ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Remaining voters to reach</div>
            </div>
          </div>

          {/* Segment Progress Cards + Channel Split */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
            {[
              {
                label: "Positive / Supporter Voters",
                stat: data?.segments.supporters,
                color: "bg-emerald-500",
              },
              {
                label: "Senior Citizens (Age 60+)",
                stat: data?.segments.seniorCitizens,
                color: "bg-indigo-500",
              },
              {
                label: "First-Time Youth (18–25)",
                stat: data?.segments.firstTimeYouth,
                color: "bg-cyan-500",
              },
            ].map((seg) => (
              <div
                key={seg.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700 dark:text-slate-200">{seg.label}</span>
                  <span className="text-slate-900 dark:text-white">{seg.stat?.pct ?? 0}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${seg.color}`}
                    style={{ width: `${Math.min(100, seg.stat?.pct ?? 0)}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  {seg.stat?.dispatched ?? 0} of {seg.stat?.total ?? 0} voters reached
                </div>
              </div>
            ))}

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1.5 text-xs">
              <div className="font-bold text-slate-700 dark:text-slate-200 mb-1">Channel Split</div>
              <div className="flex justify-between">
                <span className="text-slate-500">WhatsApp Digital:</span>
                <span className="font-bold">{data?.channelBreakdown.WHATSAPP_DIGITAL ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">SMS Digital:</span>
                <span className="font-bold">{data?.channelBreakdown.SMS_DIGITAL ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">58mm Thermal Print:</span>
                <span className="font-bold">{data?.channelBreakdown.THERMAL_58MM ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Physical Handover:</span>
                <span className="font-bold">{data?.channelBreakdown.PHYSICAL_DELIVERY ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Karyakarta Accountability & Booth Progress */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Karyakarta Accountability */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
                  <Award className="w-4 h-4 text-amber-500" />
                  Karyakarta Slip Accountability
                </div>
                <span className="text-[11px] text-slate-500">
                  {portalMode === "CANDIDATE" ? "Command Audit" : "Field Team Progress"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Karyakarta</th>
                      <th className="px-4 py-2.5">Booths</th>
                      <th className="px-4 py-2.5">Dispatched</th>
                      <th className="px-4 py-2.5">Undistributed</th>
                      <th className="px-4 py-2.5">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(data?.karyakartaAccountability || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                          No karyakartas found for organization.
                        </td>
                      </tr>
                    ) : (
                      (data?.karyakartaAccountability || []).map((k) => (
                        <tr key={k.karyakartaId}>
                          <td className="px-4 py-2.5">
                            <div className="font-bold text-slate-900 dark:text-white">{k.name}</div>
                            <div className="text-[10px] text-slate-500">{k.phone || "-"}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px]">
                            {k.assignedBooths.length > 0 ? k.assignedBooths.join(", ") : "-"}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-emerald-600">
                            {k.dispatchedCount} / {k.targetVoters || "-"}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-amber-600">
                            {k.undistributedCount}
                          </td>
                          <td className="px-4 py-2.5 font-extrabold">{k.completionPct}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Booth-wise Progress */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
                  <Users className="w-4 h-4 text-cyan-500" />
                  Booth-Wise Slip Distribution
                </div>
                <span className="text-[11px] text-slate-500">Real-time completion</span>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Booth</th>
                      <th className="px-4 py-2.5">Voters</th>
                      <th className="px-4 py-2.5">Dispatched</th>
                      <th className="px-4 py-2.5">Pending</th>
                      <th className="px-4 py-2.5">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(data?.boothProgress || []).map((b) => (
                      <tr key={b.boothNumber}>
                        <td className="px-4 py-2.5">
                          <div className="font-bold">Booth #{b.boothNumber}</div>
                          <div className="text-[10px] text-slate-500 line-clamp-1">
                            {b.boothName}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">{b.totalVoters}</td>
                        <td className="px-4 py-2.5 font-bold text-cyan-600">{b.dispatchedCount}</td>
                        <td className="px-4 py-2.5 font-bold text-amber-600">{b.pendingCount}</td>
                        <td className="px-4 py-2.5 font-extrabold">{b.completionPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Recent Dispatches Ledger */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
              <Clock className="w-4 h-4 text-indigo-500" />
              Recent Slip Dispatch Ledger
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Voter</th>
                    <th className="px-4 py-2.5">Booth / Sr</th>
                    <th className="px-4 py-2.5">Channel</th>
                    <th className="px-4 py-2.5">Dispatched By</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentSlips.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        No voter slips dispatched yet.
                      </td>
                    </tr>
                  ) : (
                    recentSlips.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-bold">{s.voter?.name || "Voter"}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {s.voter?.epicId || "-"}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          Booth #{s.voter?.boothNumber || "-"} • Sr #{s.voter?.serialNumber ?? "-"}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{s.channel}</td>
                        <td className="px-4 py-2.5">{s.dispatchedBy?.name || "System"}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          {s.status !== "DELIVERED" && (
                            <button
                              type="button"
                              onClick={() => handleMarkDelivered(s.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px] hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Mark Delivered
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 58mm Thermal Batch Print Preview Modal */}
      {thermalPreviewBatch && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Printer className="w-4 h-4" />
                58mm Thermal Batch Ready
              </h3>
              <button type="button" onClick={() => setThermalPreviewBatch(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 font-mono text-[11px] space-y-1 border border-dashed border-slate-300 dark:border-slate-700">
              <div className="font-bold text-center border-b border-dashed pb-1">
                OFFICIAL VOTER SLIP BATCH
              </div>
              <div>Batch: {thermalPreviewBatch.batchTag}</div>
              <div>Total Queued: {thermalPreviewBatch.dispatchedCount} slips</div>
              <div className="pt-1 text-[10px] text-slate-500">Sample Slips:</div>
              {thermalPreviewBatch.sampleRecipients.map((r) => (
                <div key={r.id}>
                  • {r.name} (Booth #{r.boothNumber || "-"})
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
              >
                Print via Thermal / Browser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
