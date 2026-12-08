"use client";

import React, { useState, useEffect } from "react";
import { Edit3, X } from "lucide-react";
import type { ElectorRecord } from "../voter-management-view";
import { useMasterFilterOptions } from "@/lib/master-options";

export interface EditVoterFormValues {
  fullName: string;
  relativeName: string;
  age: number;
  gender: "MALE" | "FEMALE" | "OTHER";
  mobile: string;
  alternateContact: string;
  email: string;
  occupation: string;
  address: string;
}

interface EditVoterProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  voter: ElectorRecord;
  alternateContact: string;
  onSave: (values: EditVoterFormValues) => void;
}

export function EditVoterProfileModal({
  isOpen,
  onClose,
  voter,
  alternateContact,
  onSave,
}: EditVoterProfileModalProps) {
  const { getActiveNames } = useMasterFilterOptions();
  const occupationOptions = getActiveNames("Primary Occupation");

  const [fullName, setFullName] = useState(voter.fullName || "");
  const [relativeName, setRelativeName] = useState(voter.relativeName || "");
  const [age, setAge] = useState(String(voter.age || 35));
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">(voter.gender || "MALE");
  const [mobile, setMobile] = useState(voter.mobile || "+91 97654 32110");
  const [altPhone, setAltPhone] = useState(alternateContact || "+91 94220 88123");
  const [email, setEmail] = useState(voter.email || "rajesh.verma@example.com");
  const [occupation, setOccupation] = useState(voter.occupation || occupationOptions[0] || "Business");
  const [address, setAddress] = useState(voter.address || "");

  useEffect(() => {
    if (isOpen) {
      setFullName(voter.fullName || "");
      setRelativeName(voter.relativeName || "");
      setAge(String(voter.age || 35));
      setGender(voter.gender || "MALE");
      setMobile(voter.mobile || "+91 97654 32110");
      setAltPhone(alternateContact || "+91 94220 88123");
      setEmail(voter.email || "rajesh.verma@example.com");
      setOccupation(voter.occupation || occupationOptions[0] || "Business");
      setAddress(voter.address || "");
    }
  }, [isOpen, voter, alternateContact, occupationOptions]);

  if (!isOpen) return null;

  const mergedOccupations = Array.from(
    new Set([occupation, ...occupationOptions].filter(Boolean))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Math.max(18, Math.min(120, Number(age) || voter.age || 35));
    onSave({
      fullName: fullName.trim() || voter.fullName,
      relativeName: relativeName.trim() || voter.relativeName,
      age: parsedAge,
      gender,
      mobile: mobile.trim(),
      alternateContact: altPhone.trim(),
      email: email.trim(),
      occupation: occupation.trim(),
      address: address.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-5 animate-scaleUp max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Edit3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="font-black text-slate-900 dark:text-white text-lg">
              Edit Voter Information
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Relative&apos;s Name
              </label>
              <input
                type="text"
                required
                value={relativeName}
                onChange={(e) => setRelativeName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Age
              </label>
              <input
                type="number"
                min={18}
                max={120}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "MALE" | "FEMALE" | "OTHER")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="MALE">MALE</option>
                <option value="FEMALE">FEMALE</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Primary Mobile Number
              </label>
              <input
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Alternate Contact
              </label>
              <input
                type="text"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Occupation
              </label>
              <select
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {mergedOccupations.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Residential Address
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#1D61E0] hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
