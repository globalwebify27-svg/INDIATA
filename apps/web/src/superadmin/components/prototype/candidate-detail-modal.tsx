"use client";

import { useUiText } from "@/context/app-language";
import React from "react";
import {
  Smartphone,
  ExternalLink,
  CreditCard,
  Lock,
} from "lucide-react";
import { CandidateRecord } from "../../types/superadmin.types";
import { Dialog } from "../ui/dialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

export interface CandidateDetailModalProps {
  candidate: CandidateRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusChange?: (id: string, newStatus: CandidateRecord["status"]) => void;
}

export function CandidateDetailModal({
  candidate,
  isOpen,
  onClose,
  onStatusChange,
}: CandidateDetailModalProps) {
  const ui = useUiText("superadmin");
  if (!candidate) return null;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`${candidate.name} (${candidate.marathiName})`}
      description={ui("Tenant Entity Identifier:") + " " + String(candidate.id) + " " + ui("&bull; Created on") + " " + String(candidate.createdAt)}
      maxWidth="xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <Badge
              variant={
                candidate.status === "Active"
                  ? "success"
                  : candidate.status === "Pending"
                  ? "warning"
                  : "danger"
              }
              withDot
            >
              {candidate.status}
            </Badge>
            <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
              {ui("Account Type:")} <strong className="text-slate-700 dark:text-[#F5F6F6]">{candidate.accountType}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onStatusChange && (
              <Button
                variant={candidate.status === "Active" ? "danger" : "success"}
                size="xs"
                onClick={() => {
                  onStatusChange(
                    candidate.id,
                    candidate.status === "Active" ? "Inactive" : "Active"
                  );
                  onClose();
                }}
              >
                {candidate.status === "Active" ? ui("Deactivate Tenant") : ui("Activate Tenant")}
              </Button>
            )}
            <Button variant="outline" size="xs" onClick={onClose}>
              {ui("Close")}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5 text-xs text-slate-600 dark:text-[#94A3B8]">
        {/* Top Summary Banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#072439] border border-slate-200 dark:border-[#0e3554]">
          <div>
            <div className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("Party Affiliation")}</div>
            <div className="font-semibold text-slate-900 dark:text-[#F5F6F6] mt-0.5">{candidate.party}</div>
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{candidate.partyMarathi}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("Electoral Scope")}</div>
            <div className="font-semibold text-slate-900 dark:text-[#F5F6F6] mt-0.5">{candidate.electionType}</div>
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{candidate.geography}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("Subscription Plan")}</div>
            <div className="font-semibold text-slate-900 dark:text-[#F5F6F6] mt-0.5">{candidate.planName}</div>
            <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{ui("Expires")} {candidate.expiresAt}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("AI Entitlement")}</div>
            <div className="font-semibold text-slate-900 dark:text-[#F5F6F6] mt-0.5">
              {candidate.aiAccess ? `${candidate.aiSeats} Active Seats` : ui("Disabled")}
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-[#01C588]">
              {candidate.aiAccess ? ui("Agentic Bot Enabled") : ui("Standard Engine")}
            </div>
          </div>
        </div>

        {/* Contact & Immutable WhatsApp Binding */}
        <div className="p-3 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-white dark:bg-[#062237] flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("Registered Phone & WhatsApp")}</span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-slate-900 dark:text-white">{candidate.phone}</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <Lock className="w-2.5 h-2.5" /> {ui("Immutable Integration")}
              </span>
            </div>
          </div>
          <div className="text-right space-y-0.5">
            <span className="text-[10px] text-slate-400 dark:text-[#94A3B8] uppercase font-semibold">{ui("Administrative Email")}</span>
            <div className="font-mono text-slate-700 dark:text-slate-300">{candidate.email}</div>
          </div>
        </div>

        {/* Operational Quotas */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-[#F5F6F6] mb-2.5 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5 text-sky-600 dark:text-[#0D79FD]" />
            {ui("Field Quotas & System Utilization")}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-white dark:bg-[#062237]">
              <div className="flex items-center justify-between text-slate-500 dark:text-[#94A3B8] text-[11px] mb-1">
                <span>{ui("Field Worker Accounts")}</span>
                <span className="font-bold text-slate-800 dark:text-[#F5F6F6]">
                  {candidate.usersUsed} / {candidate.usersAllowed}
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-[#072439] rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-sky-600 dark:bg-[#0D79FD] h-1.5 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      (candidate.usersUsed / candidate.usersAllowed) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-white dark:bg-[#062237]">
              <div className="flex items-center justify-between text-slate-500 dark:text-[#94A3B8] text-[11px] mb-1">
                <span>{ui("Acquisition Partner")}</span>
                <span className="font-bold text-slate-800 dark:text-[#F5F6F6]">
                  {candidate.acquisitionSource}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                {candidate.acquisitionDistributor}
              </p>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-white dark:bg-[#062237]">
              <div className="flex items-center justify-between text-slate-500 dark:text-[#94A3B8] text-[11px] mb-1">
                <span>{ui("Pending Top-up Enquiries")}</span>
                <Badge variant={candidate.pendingEnquiries > 0 ? "warning" : "neutral"}>
                  {candidate.pendingEnquiries} {ui("Open")}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{ui("Service quotas & recharge")}</p>
            </div>
          </div>
        </div>

        {/* Branding & App Build flags */}
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-[#F5F6F6] mb-2.5 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-sky-600 dark:text-[#0D79FD]" />
            {ui("White-Label & Deployment Metadata")}
          </h4>
          <div className="p-3 rounded-lg border border-slate-200 dark:border-[#0e3554] bg-white dark:bg-[#062237] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Mobile Application Name:")}</span>
              <span className="font-medium text-slate-900 dark:text-[#F5F6F6]">{candidate.appName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Public Voter Slip Base URL:")}</span>
              <a
                href={candidate.slipUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sky-600 dark:text-[#0D79FD] hover:underline flex items-center gap-1 font-mono text-[11px]"
              >
                {candidate.slipUrl} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-500 dark:text-[#94A3B8]">{ui("Build Capabilities:")}</span>
              <div className="flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${candidate.pdfAccess ? "bg-emerald-50 dark:bg-[#01C588]/15 text-emerald-700 dark:text-[#01C588] border border-emerald-200 dark:border-[#01C588]/30" : "bg-slate-100 dark:bg-[#072439] text-slate-500 dark:text-[#94A3B8] border border-transparent dark:border-[#0e3554]"}`}>
                  {ui("PDF Rolls")}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${candidate.excelAccess ? "bg-emerald-50 dark:bg-[#01C588]/15 text-emerald-700 dark:text-[#01C588] border border-emerald-200 dark:border-[#01C588]/30" : "bg-slate-100 dark:bg-[#072439] text-slate-500 dark:text-[#94A3B8] border border-transparent dark:border-[#0e3554]"}`}>
                  {ui("Excel")}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${candidate.apkAccess ? "bg-sky-50 dark:bg-[#0D79FD]/15 text-sky-700 dark:text-[#0D79FD] border border-sky-200 dark:border-[#0D79FD]/30" : "bg-slate-100 dark:bg-[#072439] text-slate-500 dark:text-[#94A3B8] border border-transparent dark:border-[#0e3554]"}`}>
                  {ui("APK Pipeline")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
