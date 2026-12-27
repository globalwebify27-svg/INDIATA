"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import { AlertCircle, X } from "lucide-react";
import { useMasterFilterOptions } from "@/lib/master-options";

export interface VoterTicketItem {
  id: string;
  category: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  assignedTo: string;
  description: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  resolution?: string;
}

interface CreateTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  voterName: string;
  onCreateTicket: (ticket: VoterTicketItem) => void;
}

export function CreateTicketModal({
  isOpen,
  onClose,
  voterName,
  onCreateTicket,
}: CreateTicketModalProps) {
  const ui = useUiText("voters");
  const { getActiveNames } = useMasterFilterOptions();
  const categories = getActiveNames("Grievance / Issue Category");

  const [category, setCategory] = useState(categories[0] || "Water Supply");
  const [priority, setPriority] = useState<"CRITICAL" | "HIGH" | "MEDIUM" | "LOW">("HIGH");
  const [assignedTo, setAssignedTo] = useState("Karyakarta Rohit Shinde");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (isOpen) {
      setCategory((prev) =>
        categories.includes(prev) ? prev : categories[0] || "Water Supply"
      );
      setPriority("HIGH");
      setDescription("");
    }
  }, [isOpen, categories]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    const ticketId = `TKT-${Math.floor(9300 + Math.random() * 699)}`;
    const today = new Date().toISOString().slice(0, 10);
    onCreateTicket({
      id: ticketId,
      category,
      priority,
      assignedTo: assignedTo.trim() || "Karyakarta Rohit Shinde",
      description: description.trim(),
      status: "OPEN",
      createdAt: today,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full overflow-hidden shadow-2xl animate-scaleUp">
        <div className="flex items-center justify-between px-6 py-4 bg-rose-50/50 dark:bg-rose-950/20 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Create Grievance Ticket")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {ui("For")} {voterName} {ui("• Dropdown synced from Filters & Master Options")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Issue Category")}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {ui("Priority")}
              </label>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as "CRITICAL" | "HIGH" | "MEDIUM" | "LOW")
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="CRITICAL">{ui("CRITICAL")}</option>
                <option value="HIGH">{ui("HIGH")}</option>
                <option value="MEDIUM">{ui("MEDIUM")}</option>
                <option value="LOW">{ui("LOW")}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {ui("Assigned Karyakarta / In-charge")}
            </label>
            <input
              type="text"
              required
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              {ui("Issue Description")}
            </label>
            <textarea
              rows={3}
              required
              placeholder={ui("Low water pressure reported during morning supply hours...")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
            >
              {ui("Create Ticket")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
