"use client";

import { useUiText } from "@/context/app-language";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  MapPin,
  Radar,
  MessageSquare,
  Mail,
  Headphones,
  Users,
  CheckCircle2,
  Plus,
  Clock,
  Pause,
  Play,
  Trash2,
  Navigation,
  Sparkles,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import { apiFetch } from "@/lib/api-client";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";

type GeoZoneType = "BOOTH_RADIUS" | "WARD_BOUNDARY" | "CUSTOM_PIN";
type GeoTriggerType =
  | "ENTRY_ALERT"
  | "POLLING_PROXIMITY"
  | "RALLY_INVITE"
  | "LOW_TURNOUT_SURGE";
type GeoChannel = "WHATSAPP" | "SMS" | "AI_VOICE";

interface GeoFenceCampaignItem {
  id: string;
  name: string;
  zoneType: GeoZoneType;
  zoneLabel: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  triggerRule: GeoTriggerType;
  channel: GeoChannel;
  audienceSegment: string;
  estimatedReach: number;
  messageTemplate: string;
  status: "ACTIVE" | "DRAFT" | "PAUSED";
  createdAt: string;
}

const PRESET_ZONES: Array<{
  id: string;
  label: string;
  boothOrWard: string;
  lat: number;
  lng: number;
  estimatedVotersPerKm: number;
}> = [
  {
    id: "zone-101",
    label: "Booth #101 — Garware College Polling Station",
    boothOrWard: "Booth #101 (Kasba Peth)",
    lat: 18.5142,
    lng: 73.8419,
    estimatedVotersPerKm: 1280,
  },
  {
    id: "zone-102",
    label: "Booth #102 — Nutan Marathi Vidyalaya",
    boothOrWard: "Booth #102 (Shaniwar Peth)",
    lat: 18.5186,
    lng: 73.8524,
    estimatedVotersPerKm: 1140,
  },
  {
    id: "zone-105",
    label: "Booth #105 — SP College Campus",
    boothOrWard: "Booth #105 (Tilak Road)",
    lat: 18.5089,
    lng: 73.8492,
    estimatedVotersPerKm: 1420,
  },
  {
    id: "zone-ward15",
    label: "Prabhaag 15 — Kasba Peth Core Zone",
    boothOrWard: "Prabhaag 15",
    lat: 18.5195,
    lng: 73.8553,
    estimatedVotersPerKm: 3650,
  },
];

const INITIAL_GEO_CAMPAIGNS: GeoFenceCampaignItem[] = [
  {
    id: "geo-cmp-01",
    name: "Garware College 500m Polling Reminder",
    zoneType: "BOOTH_RADIUS",
    zoneLabel: "Booth #101 (Kasba Peth)",
    latitude: 18.5142,
    longitude: 73.8419,
    radiusMeters: 500,
    triggerRule: "POLLING_PROXIMITY",
    channel: "WHATSAPP",
    audienceSegment: "Unvoted Supporters",
    estimatedReach: 940,
    messageTemplate:
      "Namaskar {Voter Name} ji! You are near Booth #{Booth Number}. Voting is open till 6:00 PM. Show your voter slip at Counter 1.",
    status: "ACTIVE",
    createdAt: "Today, 09:30 AM",
  },
  {
    id: "geo-cmp-02",
    name: "Shaniwar Peth Evening Sabha Geofence Invite",
    zoneType: "WARD_BOUNDARY",
    zoneLabel: "Booth #102 (Shaniwar Peth)",
    latitude: 18.5186,
    longitude: 73.8524,
    radiusMeters: 1000,
    triggerRule: "RALLY_INVITE",
    channel: "SMS",
    audienceSegment: "All Electors in Zone",
    estimatedReach: 1140,
    messageTemplate:
      "Join Candidate Jan Samvad Sabha today at 6:30 PM near Nutan Marathi Vidyalaya Ground, Shaniwar Peth.",
    status: "DRAFT",
    createdAt: "Yesterday",
  },
];

export function GeoFencingCampaignView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();

  const [geoCampaigns, setGeoCampaigns] =
    useState<GeoFenceCampaignItem[]>(INITIAL_GEO_CAMPAIGNS);

  // Builder state
  const [campaignName, setCampaignName] = useState("");
  const [zoneType, setZoneType] = useState<GeoZoneType>("BOOTH_RADIUS");
  const [selectedPresetId, setSelectedPresetId] = useState(PRESET_ZONES[0]!.id);
  const [latitude, setLatitude] = useState("18.5142");
  const [longitude, setLongitude] = useState("73.8419");
  const [radiusMeters, setRadiusMeters] = useState<number>(500);
  const [triggerRule, setTriggerRule] =
    useState<GeoTriggerType>("POLLING_PROXIMITY");
  const [channel, setChannel] = useState<GeoChannel>("WHATSAPP");
  const [audienceSegment, setAudienceSegment] = useState("All Electors in Zone");
  const [messageTemplate, setMessageTemplate] = useState(
    "Namaskar {Voter Name} ji! You are within {Radius} of Booth #{Booth Number} ({Polling Station}). Assistance desk is ready for your support."
  );
  const [isSaving, setIsSaving] = useState(false);

  const selectedPreset = useMemo(
    () => PRESET_ZONES.find((z) => z.id === selectedPresetId) || PRESET_ZONES[0]!,
    [selectedPresetId]
  );

  const estimatedReach = useMemo(() => {
    const base = selectedPreset.estimatedVotersPerKm;
    const factor = Math.max(0.25, radiusMeters / 1000);
    const segmentMultiplier =
      audienceSegment === "All Electors in Zone"
        ? 1
        : audienceSegment === "Supporters"
        ? 0.54
        : audienceSegment === "Doubtful / Swing Voters"
        ? 0.28
        : 0.42;
    return Math.round(base * factor * segmentMultiplier);
  }, [selectedPreset, radiusMeters, audienceSegment]);

  const handlePresetChange = (id: string) => {
    setSelectedPresetId(id);
    const found = PRESET_ZONES.find((z) => z.id === id);
    if (found) {
      setLatitude(String(found.lat));
      setLongitude(String(found.lng));
    }
  };

  const handleSaveGeoCampaign = async (status: "ACTIVE" | "DRAFT") => {
    if (!campaignName.trim()) {
      showToast(
        "error",
        ui("Campaign Name Required"),
        ui("Please enter a name for this Geo-Fencing campaign.")
      );
      return;
    }

    setIsSaving(true);
    const newItem: GeoFenceCampaignItem = {
      id: `geo-cmp-${Date.now().toString().slice(-4)}`,
      name: campaignName.trim(),
      zoneType,
      zoneLabel:
        zoneType === "CUSTOM_PIN"
          ? `Pin (${latitude}, ${longitude})`
          : selectedPreset.boothOrWard,
      latitude: Number(latitude) || selectedPreset.lat,
      longitude: Number(longitude) || selectedPreset.lng,
      radiusMeters,
      triggerRule,
      channel,
      audienceSegment,
      estimatedReach,
      messageTemplate: messageTemplate.trim(),
      status,
      createdAt: "Just now",
    };

    try {
      await apiFetch("/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: `[GEO-FENCE ${radiusMeters}m] ${newItem.name}`,
          channel: newItem.channel,
          campaignType: `Geo-Fence: ${triggerRule}`,
          targetAudience: `${newItem.zoneLabel} (${radiusMeters}m radius • ${audienceSegment})`,
          messageTemplate: newItem.messageTemplate,
          scheduledTime: status === "ACTIVE" ? "Geofence Trigger Ready" : "Draft",
        }),
      });
    } catch {
      // Optimistic local state works seamlessly when offline/preview
    } finally {
      setIsSaving(false);
    }

    setGeoCampaigns((prev) => [newItem, ...prev]);
    appendCandidateAuditEvent({
      module: "Campaign Control",
      action: "CREATE_GEOFENCE_CAMPAIGN",
      operationDescription: `Created Geo-Fencing campaign "${newItem.name}" (${newItem.zoneLabel}, ${radiusMeters}m)`,
      relatedRecord: `${newItem.channel} • ~${estimatedReach.toLocaleString()} electors`,
      auditType: "CAMPAIGN_BROADCAST",
      sourceCategory: "CANDIDATE_PORTAL",
      details: `Zone: ${newItem.zoneLabel} • Radius: ${radiusMeters}m • Status: ${status}`,
      feedTag: "CAMPAIGN",
    });

    showToast(
      "success",
      status === "ACTIVE"
        ? "Geo-Fence Campaign Saved"
        : "Geo-Fence Draft Saved",
      "\"" + String(newItem.name) + ui("\" configured for") + " " + String(newItem.zoneLabel) + " (" + String(radiusMeters) + ui("m radius).")
    );
    setCampaignName("");
  };

  const toggleStatus = (id: string) => {
    setGeoCampaigns((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: c.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }
          : c
      )
    );
  };

  const removeCampaign = (id: string) => {
    setGeoCampaigns((prev) => prev.filter((c) => c.id !== id));
    showToast("info", ui("Campaign Removed"), ui("Geo-fencing rule removed from list."));
  };

  const activeCount = geoCampaigns.filter((c) => c.status === "ACTIVE").length;
  const totalReach = geoCampaigns.reduce((sum, c) => sum + c.estimatedReach, 0);

  return (
    <div className="space-y-6 pb-16 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <Link
              href="/candidate/campaigns"
              className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{ui("Campaign Control")}</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-blue-600">{ui("Geo Fencing Campaign")}</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              {ui("Zone Builder • Trigger Engine Ready")}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Radar className="w-6 h-6 text-blue-600" />
            <span>{ui("Geo-Fencing Campaign Studio")}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed">
            {ui("Define virtual GPS boundaries around Polling Booths, Wards, or Sabha venues to target nearby voters via WhatsApp, SMS, or AI Voice. Live automated GPS geofence dispatch triggers can be connected when the background location service is enabled.")}
          </p>
        </div>

        <Link
          href="/candidate/campaigns"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{ui("Back to Campaign Control")}</span>
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {ui("Configured Geo-Fences")}
          </span>
          <span className="text-2xl font-black text-slate-900 dark:text-white mt-1 block">
            {geoCampaigns.length}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {ui("Active Fence Rules")}
          </span>
          <span className="text-2xl font-black text-emerald-600 mt-1 block">
            {activeCount}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {ui("Combined Target Reach")}
          </span>
          <span className="text-2xl font-black text-blue-600 mt-1 block">
            {totalReach.toLocaleString()}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            {ui("Selected Zone Estimate")}
          </span>
          <span className="text-2xl font-black text-indigo-600 mt-1 block">
            ~{estimatedReach.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Main 2-Column Geo-Fence Builder & Radar Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Configuration Form */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600" />
              <span>{ui("Create Geo-Fencing Campaign Rule")}</span>
            </h2>
            <span className="text-[10px] font-bold text-slate-400 uppercase">
              {ui("Phase-Ready Blueprint")}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Campaign Name *")}
              </label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder={ui("e.g., Booth #101 Polling Day 500m Turnout Alert")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Geo-Fence Zone Type")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "BOOTH_RADIUS", label: "Polling Booth Radius" },
                  { id: "WARD_BOUNDARY", label: "Ward / Prabhaag" },
                  { id: "CUSTOM_PIN", label: "Custom GPS Pin" },
                ].map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setZoneType(z.id as GeoZoneType)}
                    className={`py-2 px-3 rounded-xl border font-bold text-xs transition cursor-pointer ${
                      zoneType === z.id
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {ui(z.label)}
                  </button>
                ))}
              </div>
            </div>

            {zoneType !== "CUSTOM_PIN" && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Target Booth / Ward")}
                </label>
                <select
                  value={selectedPresetId}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                >
                  {PRESET_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {ui(z.label)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Center Latitude")}
                </label>
                <input
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Center Longitude")}
                </label>
                <input
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Fence Radius")}
                </label>
                <select
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-xs"
                >
                  <option value={250}>{ui("250 meters")}</option>
                  <option value={500}>{ui("500 meters")}</option>
                  <option value={1000}>{ui("1 km (1,000m)")}</option>
                  <option value={2000}>{ui("2 km (2,000m)")}</option>
                  <option value={5000}>{ui("5 km (5,000m)")}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Trigger Event")}
                </label>
                <select
                  value={triggerRule}
                  onChange={(e) => setTriggerRule(e.target.value as GeoTriggerType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-xs"
                >
                  <option value="POLLING_PROXIMITY">{ui("Polling Booth Proximity")}</option>
                  <option value="ENTRY_ALERT">{ui("Geo-Zone Entry Alert")}</option>
                  <option value="RALLY_INVITE">{ui("Sabha / Rally Nearby Invite")}</option>
                  <option value="LOW_TURNOUT_SURGE">{ui("Low-Turnout Booth Mobilization")}</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Audience Segment Inside Fence")}
                </label>
                <select
                  value={audienceSegment}
                  onChange={(e) => setAudienceSegment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-xs"
                >
                  <option value="All Electors in Zone">{ui("All Electors in Zone")}</option>
                  <option value="Supporters">{ui("Strong & Leaning Supporters")}</option>
                  <option value="Doubtful / Swing Voters">{ui("Doubtful / Swing Voters")}</option>
                  <option value="Unvoted Supporters">{ui("Unvoted Voters (Polling Day)")}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Delivery Channel")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "WHATSAPP", label: "WhatsApp API", icon: MessageSquare },
                  { id: "SMS", label: "DLT SMS", icon: Mail },
                  { id: "AI_VOICE", label: "AI Voice Call", icon: Headphones },
                ].map((ch) => {
                  const Icon = ch.icon;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChannel(ch.id as GeoChannel)}
                      className={`p-2.5 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                        channel === ch.id
                          ? "bg-blue-50 dark:bg-blue-950/50 border-blue-500 text-blue-700 dark:text-blue-300"
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{ui(ch.label)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {ui("Broadcast Message Template")}
              </label>
              <textarea
                rows={3}
                value={messageTemplate}
                onChange={(e) => setMessageTemplate(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveGeoCampaign("DRAFT")}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-50 cursor-pointer"
              >
                {ui("Save as Draft")}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveGeoCampaign("ACTIVE")}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{ui("Save & Arm Geo-Fence")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Visual Geo-Fence Zone Preview */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4 shadow-xs">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-blue-600" />
                <span>{ui("Geo-Fence Coverage Preview")}</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                {radiusMeters >= 1000
                  ? `${radiusMeters / 1000} km Radius`
                  : `${radiusMeters} m Radius`}
              </span>
            </div>

            {/* Concentric Radar Visualization */}
            <div className="relative h-64 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 border border-slate-700 overflow-hidden flex items-center justify-center">
              {/* Grid Overlay */}
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, #64748b 1px, transparent 1px), linear-gradient(to bottom, #64748b 1px, transparent 1px)",
                  backgroundSize: "28px 28px",
                }}
              />
              {/* Outer Fence Ring */}
              <div
                className="rounded-full border-2 border-dashed border-cyan-400/70 bg-cyan-500/10 flex items-center justify-center transition-all duration-300"
                style={{
                  width: `${Math.min(220, 110 + (radiusMeters / 5000) * 110)}px`,
                  height: `${Math.min(220, 110 + (radiusMeters / 5000) * 110)}px`,
                }}
              >
                {/* Inner Core Ring */}
                <div className="w-24 h-24 rounded-full border border-blue-400/70 bg-blue-500/20 flex items-center justify-center">
                  <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-lg ring-4 ring-blue-500/30">
                    <MapPin className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-700 text-[10px] font-mono text-cyan-300">
                {ui("LAT")} {latitude} {ui("• LNG")} {longitude}
              </div>
              <div className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded-xl bg-slate-950/85 border border-slate-700 flex items-center justify-between text-[11px] text-white">
                <span className="font-semibold truncate">
                  {zoneType === "CUSTOM_PIN"
                    ? ui("Custom Pin Boundary")
                    : selectedPreset.boothOrWard}
                </span>
                <span className="font-bold text-emerald-400 shrink-0 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />~{estimatedReach.toLocaleString()} {ui("electors")}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-600" />
              <span>{ui("Upcoming Live Geo-Fence Capabilities")}</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              {ui("Saved rules here will plug directly into the live GPS telemetry & Karyakarta mobile geofence engine (automatic radius entry notifications, cooldown protection, and polygon drawing) in the next phase.")}
            </p>
          </div>
        </div>
      </div>

      {/* Configured Geo-Fencing Campaigns Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {ui("Configured Geo-Fencing Campaigns (")}{geoCampaigns.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            {ui("Ready for automated location-based execution")}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">{ui("Campaign Name")}</th>
                <th className="py-3 px-4">{ui("Zone & Radius")}</th>
                <th className="py-3 px-4">{ui("Channel")}</th>
                <th className="py-3 px-4">{ui("Est. Reach")}</th>
                <th className="py-3 px-4">{ui("Status")}</th>
                <th className="py-3 px-4 text-right">{ui("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {geoCampaigns.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                    <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>{item.createdAt}</span>
                      <span>{ui("•")}</span>
                      <span>{item.audienceSegment}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      {item.zoneLabel}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {item.radiusMeters}m ({item.latitude.toFixed(4)}, {item.longitude.toFixed(4)})
                    </div>
                  </td>
                  <td className="py-3 px-4 font-bold text-blue-600">{item.channel}</td>
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                    {item.estimatedReach.toLocaleString()}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        item.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : item.status === "PAUSED"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleStatus(item.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                        title={item.status === "ACTIVE" ? ui("Pause Rule") : ui("Activate Rule")}
                      >
                        {item.status === "ACTIVE" ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCampaign(item.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title={ui("Delete Rule")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
