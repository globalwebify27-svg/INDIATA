"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useEffect } from "react";
import { FileText, HelpCircle, X } from "lucide-react";

interface AddVoterNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  voterName: string;
  epicNumber: string;
  onSaveNote: (noteText: string) => Promise<boolean>;
}

export function AddVoterNoteModal({
  isOpen,
  onClose,
  voterName,
  epicNumber,
  onSaveNote,
}: AddVoterNoteModalProps) {
  const ui = useUiText("voters");
  const [noteContent, setNoteContent] = useState("");

  useEffect(() => {
    if (isOpen) setNoteContent("");
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    if (!await onSaveNote(noteContent.trim())) return;
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full overflow-hidden shadow-2xl animate-scaleUp">
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-2.5">
            <FileText className="w-5 h-5 text-slate-600 dark:text-slate-300 mt-0.5" />
            <div>
              <h3 className="font-black text-slate-900 dark:text-white text-base">
                {ui("Add Operational Note")}
              </h3>
              <p className="text-[11px] text-slate-500">
                {ui("For")} {voterName} {ui("• EPIC:")} {epicNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label className="font-bold text-slate-800 dark:text-slate-200">
                {ui("Note Content")}
              </label>
              <span
                title={ui("Add extra voter context such as alternate phone numbers, landmarks, shift availability, or field observations.")}
                className="inline-flex items-center justify-center text-slate-400 hover:text-blue-600 cursor-help"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </span>
            </div>
            <textarea
              rows={4}
              required
              autoFocus
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={ui("Enter extra voter details, alternate phone numbers, landmarks, or field observations...")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {ui("Cancel")}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
            >
              {ui("Save Note")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
