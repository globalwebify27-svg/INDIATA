"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bell,
  Car,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  AlertTriangle,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface BoothQueueItem {
  boothId: string;
  boothNumber: string;
  boothName: string;
  locality?: string | null;
  totalVoters: number;
  queueLevel: string;
  estimatedWaitMins: number;
  crowdNotes?: string | null;
  reportedByName?: string | null;
  lastUpdatedAt?: string | null;
  notifiedSupportersCount: number;
}

interface SupporterAlertItem {
  id: string;
  boothNumber: string;
  channel: string;
  targetSegment: string;
  recipientCount: number;
  messageText: string;
  sentAt: string;
}

interface WarRoomAlertItem {
  id: string;
  boothNumber: string;
  boothName: string;
  checkpointLabel: string;
  actualTurnoutPct: string | number;
  expectedTurnoutPct: string | number;
  gapPct: string | number;
  status: string;
  vehiclesDispatched: number;
  actionNotes?: string | null;
}

const QUEUE_BADGE: Record<string, string> = {
  NO_QUEUE: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300",
  LOW: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300",
  MEDIUM: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300",
  HEAVY: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300",
};

export function LiveQueueAlertsView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const [boothStatuses, setBoothStatuses] = useState<BoothQueueItem[]>([]);
  const [supporterAlerts, setSupporterAlerts] = useState<SupporterAlertItem[]>([]);
  const [warRoomAlerts, setWarRoomAlerts] = useState<WarRoomAlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Queue report modal
  const [selectedBooth, setSelectedBooth] = useState<BoothQueueItem | null>(null);
  const [queueLevel, setQueueLevel] = useState("NO_QUEUE");
  const [estimatedWaitMins, setEstimatedWaitMins] = useState("0");
  const [crowdNotes, setCrowdNotes] = useState("");
  const [autoTriggerAlerts, setAutoTriggerAlerts] = useState(true);
  const [alertChannel, setAlertChannel] = useState("WHATSAPP");
  const [targetSegment, setTargetSegment] = useState("SENIOR_AND_WORKING");
  const [submittingQueue, setSubmittingQueue] = useState(false);

  // Predictive evaluation controls
  const [expectedPct, setExpectedPct] = useState("35");
  const [checkpointLabel, setCheckpointLabel] = useState("12:00 PM Noon Check");
  const [evaluating, setEvaluating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        boothStatuses: BoothQueueItem[];
        supporterAlerts: SupporterAlertItem[];
        warRoomAlerts: WarRoomAlertItem[];
      }>("/polling/queue-status");
      setBoothStatuses(res.data?.boothStatuses || []);
      setSupporterAlerts(res.data?.supporterAlerts || []);
      setWarRoomAlerts(res.data?.warRoomAlerts || []);
    } catch (err) {
      showToast(
        "error",
        ui("Queue Telemetry Error"),
        err instanceof Error ? err.message : "Failed to load queue status",
      );
    } finally {
      setLoading(false);
    }
  }, [showToast, ui]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooth) return;
    setSubmittingQueue(true);
    try {
      const res = await apiFetch<{
        notifiedCount: number;
        messageText: string | null;
      }>("/polling/queue-status", {
        method: "POST",
        body: JSON.stringify({
          boothNumber: selectedBooth.boothNumber,
          queueLevel,
          estimatedWaitMins: Number(estimatedWaitMins) || 0,
          crowdNotes: crowdNotes.trim() || null,
          autoTriggerAlerts,
          channel: alertChannel,
          targetSegment,
        }),
      });
      if (res.data?.notifiedCount > 0) {
        showToast(
          "success",
          ui("Queue Updated & Supporters Alerted"),
          ui("Sent") + " " + String(alertChannel) + " " + ui("alert to") + " " + String(res.data.notifiedCount) + " " + ui("unvoted supporters at Booth #") + String(selectedBooth.boothNumber) + ".",
        );
      } else {
        showToast(
          "success",
          ui("Booth Queue Updated"),
          ui("Booth #") + String(selectedBooth.boothNumber) + " " + ui("marked") + " " + String(queueLevel) + ".",
        );
      }
      setSelectedBooth(null);
      setCrowdNotes("");
      await loadData();
    } catch (err) {
      showToast("error", ui("Queue Update Failed"), err instanceof Error ? err.message : "Error");
    } finally {
      setSubmittingQueue(false);
    }
  };

  const handleEvaluateTurnout = async () => {
    setEvaluating(true);
    try {
      const res = await apiFetch<{ newlyTriggeredCount: number }>(
        "/polling/turnout-alerts/evaluate",
        {
          method: "POST",
          body: JSON.stringify({
            expectedTurnoutPct: Number(expectedPct) || 35,
            checkpointLabel,
          }),
        },
      );
      showToast(
        res.data.newlyTriggeredCount > 0 ? "info" : "success",
        ui("Predictive Turnout Check Complete"),
        String(res.data.newlyTriggeredCount) + " " + ui("new lagging booth alert(s) triggered for War Room dispatch."),
      );
      await loadData();
    } catch (err) {
      showToast("error", ui("Evaluation Failed"), err instanceof Error ? err.message : "Error");
    } finally {
      setEvaluating(false);
    }
  };

  const handleDispatchVehicles = async (alert: WarRoomAlertItem) => {
    try {
      await apiFetch(`/polling/turnout-alerts/${alert.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: "DISPATCHED_VEHICLES",
          vehiclesDispatched: (alert.vehiclesDispatched || 0) + 2,
          actionNotes: "Dispatched 2 mobilization vehicles & booth volunteers.",
        }),
      });
      showToast(
        "success",
        ui("Vehicles Dispatched"),
        ui("Mobilization transport assigned to Booth #") + String(alert.boothNumber) + ".",
      );
      await loadData();
    } catch (err) {
      showToast("error", ui("Update Failed"), err instanceof Error ? err.message : "Error");
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      await apiFetch(`/polling/turnout-alerts/${alertId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "RESOLVED" }),
      });
      showToast("success", ui("Alert Resolved"), ui("Turnout mobilization alert closed."));
      await loadData();
    } catch (err) {
      showToast("error", ui("Update Failed"), err instanceof Error ? err.message : "Error");
    }
  };

  const lowQueueBooths = boothStatuses.filter(
    (b) => b.queueLevel === "NO_QUEUE" || b.queueLevel === "LOW",
  ).length;
  const openWarAlerts = warRoomAlerts.filter((a) => a.status === "OPEN").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {ui("Election Day Live Queue Status & Predictive Alerts")}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Monitor booth crowd levels in real time, auto-alert senior & working supporters during zero-queue windows, and dispatch vehicles to lagging booths.")}
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" /> {ui("Refresh Live Queue")}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-500 uppercase">{ui("Monitored Booths")}</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {boothStatuses.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-emerald-600 uppercase">{ui("Low / Zero Queue Booths")}</div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {lowQueueBooths}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-indigo-600 uppercase">{ui("Supporter Queue Alerts")}</div>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
            {supporterAlerts.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-rose-600 uppercase">{ui("Open War-Room Lag Alerts")}</div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
            {openWarAlerts}
          </div>
        </div>
      </div>

      {/* Predictive Turnout War-Room Panel */}
      {portalMode === "CANDIDATE" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                {ui("Predictive Turnout Lag & Vehicle Dispatch Alerts")}
              </h2>
              <p className="text-xs text-slate-500">
                {ui("Flag booths falling below expected noon/hourly turnout benchmarks to dispatch transport immediately.")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                value={checkpointLabel}
                onChange={(e) => setCheckpointLabel(e.target.value)}
                placeholder={ui("Checkpoint Label")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 w-44"
              />
              <input
                type="number"
                value={expectedPct}
                onChange={(e) => setExpectedPct(e.target.value)}
                placeholder={ui("Expected %")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 w-24"
              />
              <button
                type="button"
                disabled={evaluating}
                onClick={handleEvaluateTurnout}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                {evaluating ? ui("Evaluating...") : ui("Run Predictive Turnout Check")}
              </button>
            </div>
          </div>

          {warRoomAlerts.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {warRoomAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-col justify-between gap-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-slate-900 dark:text-white">
                        {ui("Booth #")}{alert.boothNumber} — {alert.boothName}
                      </div>
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                        {ui("Actual:")} {Number(alert.actualTurnoutPct)}{ui("% vs Expected:")}{" "}
                        {Number(alert.expectedTurnoutPct)}{ui("% (Gap: -")}{Number(alert.gapPct)}%)
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      {alert.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {alert.actionNotes} {alert.vehiclesDispatched > 0 ? `• Vehicles sent: ${alert.vehiclesDispatched}` : ""}
                  </p>
                  {alert.status !== "RESOLVED" && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleDispatchVehicles(alert)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold text-[11px] hover:bg-indigo-700 cursor-pointer"
                      >
                        <Car className="w-3.5 h-3.5" />
                        {ui("Dispatch 2 Vehicles")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveAlert(alert.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px] hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ui("Resolve")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Booth Live Queue Grid */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          {ui("Loading booth crowd telemetry...")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {boothStatuses.map((b) => (
            <div
              key={b.boothId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {ui("Booth #")}{b.boothNumber}
                  </div>
                  <div className="text-xs text-slate-500 line-clamp-1">{b.boothName}</div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${
                    QUEUE_BADGE[b.queueLevel] || QUEUE_BADGE.LOW
                  }`}
                >
                  {b.queueLevel.replace("_", " ")}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> {ui("Wait: ~")}{b.estimatedWaitMins} {ui("mins")}
                </span>
                <span>{ui("Notified:")} {b.notifiedSupportersCount} {ui("supporters")}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedBooth(b);
                  setQueueLevel(b.queueLevel || "NO_QUEUE");
                  setEstimatedWaitMins(String(b.estimatedWaitMins ?? 5));
                }}
                className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                {ui("Update Queue & Trigger Alerts")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Automated Supporter Queue Alerts Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
          <MessageSquare className="w-4 h-4 text-emerald-500" />
          {ui("Automated Low-Queue Supporter Alerts Dispatched")}
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {supporterAlerts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {ui("No low-queue supporter alerts triggered yet. Update any booth to NO_QUEUE or LOW to trigger.")}
            </div>
          ) : (
            supporterAlerts.map((al) => (
              <div key={al.id} className="p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {ui("Booth #")}{al.boothNumber} • {al.channel} • {al.targetSegment} ({al.recipientCount} {ui("recipients)")}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">{al.messageText}</p>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {new Date(al.sentAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MODAL: REPORT BOOTH QUEUE */}
      {selectedBooth && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitQueue}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {ui("Update Queue: Booth #")}{selectedBooth.boothNumber}
              </h3>
              <button type="button" onClick={() => setSelectedBooth(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <select
                value={queueLevel}
                onChange={(e) => setQueueLevel(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="NO_QUEUE">{ui("No Queue (0–5 min)")}</option>
                <option value="LOW">{ui("Low Crowd (5–15 min)")}</option>
                <option value="MEDIUM">{ui("Medium Crowd (15–30 min)")}</option>
                <option value="HEAVY">{ui("Heavy Rush (30+ min)")}</option>
              </select>
              <input
                type="number"
                min={0}
                value={estimatedWaitMins}
                onChange={(e) => setEstimatedWaitMins(e.target.value)}
                placeholder={ui("Wait (mins)")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={autoTriggerAlerts}
                onChange={(e) => setAutoTriggerAlerts(e.target.checked)}
              />
              {ui("Auto-alert unvoted Supporters when crowd is Low / No Queue")}
            </label>

            {autoTriggerAlerts && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <select
                  value={alertChannel}
                  onChange={(e) => setAlertChannel(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="WHATSAPP">{ui("WhatsApp")}</option>
                  <option value="SMS">{ui("SMS")}</option>
                </select>
                <select
                  value={targetSegment}
                  onChange={(e) => setTargetSegment(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="SENIOR_AND_WORKING">{ui("Senior + Working")}</option>
                  <option value="SENIOR_CITIZENS">{ui("Senior Citizens (60+)")}</option>
                  <option value="ALL_SUPPORTERS">{ui("All Unvoted Supporters")}</option>
                </select>
              </div>
            )}

            <input
              value={crowdNotes}
              onChange={(e) => setCrowdNotes(e.target.value)}
              placeholder={ui("Optional booth agent note...")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedBooth(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                disabled={submittingQueue}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submittingQueue ? ui("Saving...") : ui("Save & Trigger")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
