"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  Sparkles,
  Navigation,
  RefreshCw,
  BellRing,
  Users,
  AlertCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface BriefingCardItem {
  id: string;
  wardCode: string;
  areaName: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  totalVoters: number;
  householdsCount: number;
  firstTimeYouthCount: number;
  seniorCitizensCount: number;
  topIssueCategory: string;
  topIssueSharePct: number;
  issueBreakdown: Array<{ issue: string; count: number; sharePct: number }>;
  briefingSummary: string;
  lastTriggeredAt?: string | null;
}

interface BriefingLogItem {
  id: string;
  distanceMeters?: number | null;
  messageText: string;
  triggeredAt: string;
  briefingCard?: { wardCode: string; areaName: string; topIssueCategory: string };
}

export function MicroIssueBriefingsView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA";
}) {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const [cards, setCards] = useState<BriefingCardItem[]>([]);
  const [logs, setLogs] = useState<BriefingLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  // Geo-check coordinates
  const [lat, setLat] = useState("18.52043");
  const [lng, setLng] = useState("73.85674");
  const [activeAlert, setActiveAlert] = useState<{
    wardCode: string;
    briefingSummary: string;
    distanceMeters: number;
  } | null>(null);

  const loadBriefings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        cards: BriefingCardItem[];
        notificationLogs: BriefingLogItem[];
      }>("/briefings");
      setCards(res.data?.cards || []);
      setLogs(res.data?.notificationLogs || []);
    } catch (err) {
      showToast(
        "error",
        ui("Briefings Error"),
        err instanceof Error ? err.message : "Failed to load briefing cards",
      );
    } finally {
      setLoading(false);
    }
  }, [showToast, ui]);

  useEffect(() => {
    loadBriefings();
  }, [loadBriefings]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiFetch<{ generatedCount: number }>("/briefings/generate", {
        method: "POST",
        body: JSON.stringify({ radiusMeters: 500 }),
      });
      showToast(
        "success",
        ui("Briefing Cards Updated"),
        ui("Generated") + " " + String(res.data.generatedCount) + " " + ui("localized micro-issue briefing card(s)."),
      );
      await loadBriefings();
    } catch (err) {
      showToast("error", ui("Generation Failed"), err instanceof Error ? err.message : "Error");
    } finally {
      setGenerating(false);
    }
  };

  const runGeoCheck = async (targetLat: number, targetLng: number) => {
    try {
      const res = await apiFetch<{
        triggeredCount: number;
        triggeredBriefings: Array<{
          wardCode: string;
          briefingSummary: string;
          distanceMeters: number;
        }>;
      }>("/briefings/geo-check", {
        method: "POST",
        body: JSON.stringify({
          latitude: targetLat,
          longitude: targetLng,
          forceTrigger: true,
        }),
      });

      const first = res.data?.triggeredBriefings?.[0];
      if (first) {
        setActiveAlert(first);
        showToast("info", ui("Geo-Briefing: Entered") + " " + String(first.wardCode), first.briefingSummary);
      } else {
        setActiveAlert(null);
        showToast(
          "info",
          ui("Outside Ward Geofences"),
          ui("No ward briefing geofence matched those GPS coordinates."),
        );
      }
      await loadBriefings();
    } catch (err) {
      showToast("error", ui("Geo-Check Failed"), err instanceof Error ? err.message : "Error");
    }
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      showToast("error", ui("GPS Unavailable"), ui("Browser geolocation is not supported."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLng = pos.coords.longitude.toFixed(6);
        setLat(nextLat);
        setLng(nextLng);
        runGeoCheck(Number(nextLat), Number(nextLng));
      },
      () => {
        showToast("error", ui("GPS Permission Denied"), ui("Enter coordinates or simulate a ward visit."));
      },
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-cyan-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {ui("Micro-Issue Visit Briefing & Geo-Triggered Alerts")}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {ui("Analyze ward complaints and first-time youth demographics to trigger real-time Candidate speech briefing cards upon entering a locality.")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadBriefings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {ui("Refresh")}
          </button>
          {portalMode === "CANDIDATE" && (
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? ui("Analyzing Wards...") : ui("Generate Ward Briefings")}
            </button>
          )}
        </div>
      </div>

      {/* Live Geo-Triggered Push Banner */}
      {activeAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg flex items-start gap-3">
          <BellRing className="w-6 h-6 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-black uppercase tracking-wider opacity-90">
              {ui("Geo-Triggered Candidate Briefing (")}{activeAlert.wardCode} • {activeAlert.distanceMeters}{ui("m away)")}
            </div>
            <div className="text-sm font-bold mt-1">{activeAlert.briefingSummary}</div>
          </div>
        </div>
      )}

      {/* GPS Geofence Tester */}
      {portalMode === "CANDIDATE" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-200">
              {ui("GPS Entry Check (Lat / Lng):")}
            </span>
            <input
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
            <input
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
            <button
              type="button"
              onClick={() => runGeoCheck(Number(lat), Number(lng))}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold cursor-pointer"
            >
              {ui("Trigger Geo-Briefing")}
            </button>
          </div>
          <button
            type="button"
            onClick={handleUseBrowserGps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5 text-cyan-500" />
            {ui("Use My Live GPS")}
          </button>
        </div>
      )}

      {/* Ward Briefing Cards */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          {ui("Loading ward briefing cards...")}
        </div>
      ) : cards.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          {ui("No ward briefing cards generated yet. Click “Generate Ward Briefings” to aggregate door-to-door survey & ticket issues.")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((card) => (
            <div
              key={card.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300">
                    {card.wardCode}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-1">
                    {card.areaName}
                  </h3>
                </div>
                <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
                  {card.topIssueSharePct}% {card.topIssueCategory}
                </span>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                {card.briefingSummary}
              </p>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                  <div className="text-[10px] text-slate-500">{ui("Households")}</div>
                  <div className="font-extrabold">{card.householdsCount}</div>
                </div>
                <div className="p-2 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30">
                  <div className="text-[10px] text-indigo-600">{ui("Youth (18–25)")}</div>
                  <div className="font-extrabold text-indigo-700 dark:text-indigo-300">
                    {card.firstTimeYouthCount}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30">
                  <div className="text-[10px] text-amber-600">{ui("Seniors (60+)")}</div>
                  <div className="font-extrabold text-amber-700 dark:text-amber-300">
                    {card.seniorCitizensCount}
                  </div>
                </div>
              </div>

              {card.issueBreakdown.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {card.issueBreakdown.map((iss) => (
                    <div key={iss.issue} className="text-[11px]">
                      <div className="flex justify-between font-semibold">
                        <span className="truncate">{iss.issue}</span>
                        <span>{iss.sharePct}% ({iss.count})</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-0.5">
                        <div
                          className="h-full bg-indigo-500"
                          style={{ width: `${Math.min(100, iss.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {portalMode === "CANDIDATE" && card.latitude !== null && card.longitude !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setLat(String(card.latitude));
                    setLng(String(card.longitude));
                    runGeoCheck(Number(card.latitude), Number(card.longitude));
                  }}
                  className="w-full py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/30 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  {ui("Simulate Entering This Ward")}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Trigger History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
          <Users className="w-4 h-4 text-indigo-500" />
          {ui("Geo-Triggered Briefing Notification Log")}
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {logs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              {ui("No geo-triggered visits logged yet.")}
            </div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-4 text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {l.briefingCard?.wardCode || ui("Ward")} ({l.distanceMeters ?? 0}m)
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{l.messageText}</div>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {new Date(l.triggeredAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
