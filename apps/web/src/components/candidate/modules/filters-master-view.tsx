"use client";

import { useUiText } from "@/context/app-language";
import React, { useState, useMemo, useRef } from "react";
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  X,
  Filter,
  ArrowUp,
  ArrowDown,
  Power,
  RefreshCw,
} from "lucide-react";
import { useToast } from "@/context/toast-context";
import {
  MASTER_CATEGORIES_LIST,
  CATEGORY_SYNC_MAP,
  INITIAL_MASTER_OPTIONS,
  MasterFilterCategory,
  MasterFilterOptionRecord,
  useMasterFilterOptions,
} from "@/lib/master-options";
import { appendCandidateAuditEvent } from "@/lib/audit-sync";
import { IS_DEV_PREVIEW } from "@/data/mock-candidate-data";

export type FilterCategory = MasterFilterCategory;
export type FilterOptionRecord = MasterFilterOptionRecord;
export const CATEGORIES_LIST = MASTER_CATEGORIES_LIST;
export const INITIAL_FILTER_OPTIONS = INITIAL_MASTER_OPTIONS;

export function FiltersMasterView() {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const { masterOptions: options, setMasterOptions, ready, error, retry } = useMasterFilterOptions();
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const persistOptions = async (next: FilterOptionRecord[]) => {
    if (!ready || saving.current) return false;
    saving.current = true;
    setIsSaving(true);
    try {
      await setMasterOptions(next);
      return true;
    } catch (error) {
      showToast("error", ui("Could not save filters"), error instanceof Error ? error.message : "Try again.");
      return false;
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  };

  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<FilterOptionRecord | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<FilterOptionRecord | null>(null);

  // Form Fields
  const [formCategory, setFormCategory] = useState<FilterCategory>(
    "Political Interest / Orientation"
  );
  const [formName, setFormName] = useState<string>("");
  const [formCode, setFormCode] = useState<string>("");
  const [formDescription, setFormDescription] = useState<string>("");
  const [formIsActive, setFormIsActive] = useState<boolean>(true);

  const emitFilterAudit = (
    action: string,
    operationDescription: string,
    relatedRecord: string,
    beforeAfter?: { field: string; before: string; after: string }[],
    details?: string
  ) => {
    if (!IS_DEV_PREVIEW) return;
    appendCandidateAuditEvent({
      module: "Filters & Master Options",
      action,
      operationDescription,
      relatedRecord,
      auditType: "MASTER_FILTER_CHANGE",
      sourceCategory: "CANDIDATE_PORTAL",
      beforeAfter,
      details: details || operationDescription,
      feedTag: "SYSTEM",
      feedLocation: "Master Dropdown Registry",
    });
  };

  // Filtered List (preserves sortOrder within each category)
  const filteredOptions = useMemo(() => {
    return [...options]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((item) => {
        const matchCat = selectedCategory === "ALL" || item.category === selectedCategory;
        const matchStatus =
          statusFilter === "ALL" ||
          (statusFilter === "ACTIVE" ? item.isActive : !item.isActive);
        const q = searchQuery.toLowerCase().trim();
        const matchQuery =
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q);
        return matchCat && matchStatus && matchQuery;
      });
  }, [options, selectedCategory, statusFilter, searchQuery]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormCategory(
      selectedCategory !== "ALL"
        ? (selectedCategory as FilterCategory)
        : "Political Interest / Orientation"
    );
    setFormName("");
    setFormCode("");
    setFormDescription("");
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item: FilterOptionRecord) => {
    setEditingItem(item);
    setFormCategory(item.category);
    setFormName(item.name);
    setFormCode(item.code);
    setFormDescription(item.description);
    setFormIsActive(item.isActive);
    setIsModalOpen(true);
  };

  // Save (Create or Update with duplicate check)
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    const normalizedCode = formCode.trim().toUpperCase().replace(/\s+/g, "_");
    if (!trimmedName || !normalizedCode) {
      showToast("error", ui("Validation Error"), ui("Filter Value / Name and Code Identifier are required."));
      return;
    }

    const duplicate = options.find(
      (item) =>
        item.id !== editingItem?.id &&
        item.category === formCategory &&
        (item.name.toLowerCase() === trimmedName.toLowerCase() ||
          item.code.toUpperCase() === normalizedCode)
    );
    if (duplicate) {
      showToast(
        "warning",
        ui("Duplicate Option Prevented"),
        "\"" + String(duplicate.name) + "\" (" + String(duplicate.code) + ui(") already exists under") + " " + String(formCategory) + "."
      );
      return;
    }

    if (editingItem) {
      const updatedList = options.map((item) =>
        item.id === editingItem.id
          ? {
              ...item,
              category: formCategory,
              name: trimmedName,
              code: normalizedCode,
              description: formDescription.trim(),
              isActive: formIsActive,
            }
          : item
      );
      if (!(await persistOptions(updatedList))) return;
      emitFilterAudit(
        "UPDATE_MASTER_FILTER_OPTION",
        `Updated master option "${trimmedName}" in ${formCategory}`,
        `${formCategory}: ${trimmedName}`,
        [
          {
            field: "Value & Status",
            before: `${editingItem.name} (${editingItem.code}, ${editingItem.isActive ? "Active" : "Inactive"})`,
            after: `${trimmedName} (${normalizedCode}, ${formIsActive ? "Active" : "Inactive"})`,
          },
        ],
        `Synced changes across: ${CATEGORY_SYNC_MAP[formCategory]}`
      );
      showToast(
        "success",
        ui("Master Option Updated"),
        "\"" + String(trimmedName) + ui("\" updated and synced across connected modules.")
      );
    } else {
      const maxOrder = options.reduce((max, o) => Math.max(max, o.sortOrder || 0), 0);
      const newItem: FilterOptionRecord = {
        id: `mo-custom-${Date.now()}`,
        category: formCategory,
        name: trimmedName,
        code: normalizedCode,
        usageCount: 0,
        description: formDescription.trim(),
        isActive: formIsActive,
        sortOrder: maxOrder + 1,
      };
      if (!(await persistOptions([...options, newItem]))) return;
      emitFilterAudit(
        "ADD_MASTER_FILTER_OPTION",
        `Added new master option "${trimmedName}" under ${formCategory}`,
        `${formCategory}: ${trimmedName}`,
        [{ field: "New Option", before: "NONE", after: `${trimmedName} (${normalizedCode})` }],
        `Synced across: ${CATEGORY_SYNC_MAP[formCategory]}`
      );
      showToast(
        "success",
        ui("Master Option Added"),
        "\"" + String(trimmedName) + ui("\" added to") + " " + String(formCategory) + " " + ui("and pushed to live dropdowns.")
      );
    }
    setIsModalOpen(false);
  };

  // Toggle Active / Inactive
  const handleToggleActive = async (item: FilterOptionRecord) => {
    const nextActive = !item.isActive;
    if (!(await persistOptions(options.map((opt) => opt.id === item.id ? { ...opt, isActive: nextActive } : opt)))) return;
    emitFilterAudit(
      "TOGGLE_MASTER_FILTER_STATUS",
      `${nextActive ? "Activated" : "Deactivated"} option "${item.name}" in ${item.category}`,
      `${item.category}: ${item.name}`,
      [
        {
          field: "Visibility",
          before: item.isActive ? "Active" : "Inactive",
          after: nextActive ? "Active" : "Inactive",
        },
      ]
    );
    showToast(
      "info",
      nextActive ? "Option Activated" : "Option Deactivated",
      "\"" + String(item.name) + ui("\" is now") + " " + String(nextActive ? "visible" : "hidden") + " " + ui("in live dropdowns.")
    );
  };

  // Reorder within same category
  const handleMoveWithinCategory = async (item: FilterOptionRecord, direction: "UP" | "DOWN") => {
    const sorted = [...options].sort((a, b) => a.sortOrder - b.sortOrder);
    const sameCategoryIndices = sorted
      .map((opt, idx) => (opt.category === item.category ? idx : -1))
      .filter((idx) => idx !== -1);
    const currentPosInCat = sameCategoryIndices.findIndex(
      (globalIdx) => sorted[globalIdx]?.id === item.id
    );
    const targetPosInCat = direction === "UP" ? currentPosInCat - 1 : currentPosInCat + 1;
    if (
      currentPosInCat === -1 ||
      targetPosInCat < 0 ||
      targetPosInCat >= sameCategoryIndices.length
    ) {
      return;
    }

    const idxA = sameCategoryIndices[currentPosInCat];
    const idxB = sameCategoryIndices[targetPosInCat];
    if (idxA === undefined || idxB === undefined) return;
    const itemA = sorted[idxA];
    const itemB = sorted[idxB];
    if (!itemA || !itemB) return;
    sorted[idxA] = itemB;
    sorted[idxB] = itemA;

    if (!(await persistOptions(sorted))) return;
    emitFilterAudit(
      "REORDER_MASTER_FILTER_OPTION",
      `Reordered "${item.name}" (${direction === "UP" ? "moved up" : "moved down"}) in ${item.category}`,
      `${item.category}: ${item.name}`
    );
  };

  // Delete Action
  const handleDeleteConfirm = async () => {
    if (deleteCandidate) {
      if (!(await persistOptions(options.filter((item) => item.id !== deleteCandidate.id)))) return;
      emitFilterAudit(
        "DELETE_MASTER_FILTER_OPTION",
        `Deleted master option "${deleteCandidate.name}" from ${deleteCandidate.category}`,
        `${deleteCandidate.category}: ${deleteCandidate.name}`,
        [{ field: "Option", before: `${deleteCandidate.name} (${deleteCandidate.code})`, after: "DELETED" }]
      );
      showToast(
        "info",
        ui("Option Deleted"),
        ui("Filter option \"") + String(deleteCandidate.name) + ui("\" removed from master dropdown registry.")
      );
      setDeleteCandidate(null);
    }
  };

  const activeCount = options.filter((o) => o.isActive).length;

  return (
    <div className="space-y-5 pb-12 animate-fade-in text-slate-800 dark:text-slate-100">
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} <button type="button" className="underline" onClick={retry}>{ui("Retry")}</button></p>}
      {!ready && !error && <p role="status" className="text-sm">{ui("Loading organization filters?")}</p>}
      {isSaving && <p role="status" className="text-sm">{ui("Saving master filters?")}</p>}
      {/* ===================================================================== */}
      {/* HEADER SECTION                                                        */}
      {/* ===================================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {ui("Filters & Master Options")}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <RefreshCw className="w-3 h-3" /> {ui("Real-Time Module Sync (")}{activeCount}/{options.length} {ui("Active)")}
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            {ui("Central Filter Management")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {ui("Single source of truth for Voter Profile Survey dropdowns, Demographics, Office Desk Issues & Total Voters filters.")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
              disabled={!ready || isSaving}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{ui("Add Filter Option")}</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* CATEGORY TABS & SEARCH BAR                                            */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        {/* Category Pills Bar (All 12 System Categories) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedCategory === "ALL"
                ? "bg-[#2563EB] text-white shadow-xs"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            {ui("All Categories (")}{options.length})
          </button>

          {CATEGORIES_LIST.map((cat) => {
            const count = options.filter((item) => item.category === cat).length;
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {selectedCategory !== "ALL" && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 text-[11px]">
            <div className="text-blue-800 dark:text-blue-200 font-medium">
              <strong className="font-bold">{ui("Live Sync Target:")}</strong>{" "}
              {CATEGORY_SYNC_MAP[selectedCategory as FilterCategory]}
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-300 shrink-0">
              {ui("Audit Logged")}
            </span>
          </div>
        )}

        {/* Search Input + Active Status Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={ui("Search option name, code, category, or description...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="ALL">{ui("Status: All")}</option>
            <option value="ACTIVE">{ui("Active Only")}</option>
            <option value="INACTIVE">{ui("Inactive Only")}</option>
          </select>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* FILTER OPTIONS TABLE                                                  */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">{ui("CATEGORY")}</th>
                <th className="py-3 px-4">{ui("FILTER VALUE / NAME")}</th>
                <th className="py-3 px-4">{ui("CODE IDENTIFIER")}</th>
                <th className="py-3 px-4">{ui("STATUS")}</th>
                <th className="py-3 px-4">{ui("ASSOCIATED VOTERS")}</th>
                <th className="py-3 px-4">{ui("SYNCS TO")}</th>
                <th className="py-3 px-4 text-right">{ui("ACTIONS")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-200">
              {filteredOptions.length > 0 ? (
                filteredOptions.map((item) => {
                  const categoryOptions = options
                    .filter((o) => o.category === item.category)
                    .sort((a, b) => a.sortOrder - b.sortOrder);
                  const pos = categoryOptions.findIndex((o) => o.id === item.id);
                  const canMoveUp = pos > 0;
                  const canMoveDown = pos !== -1 && pos < categoryOptions.length - 1;

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        !item.isActive ? "opacity-60" : ""
                      }`}
                    >
                      {/* Category */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {item.category}
                        </span>
                      </td>

                      {/* Filter Value / Name */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{item.name}</div>
                        {item.description && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[230px]">
                            {item.description}
                          </div>
                        )}
                      </td>

                      {/* Code Identifier */}
                      <td className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                        {item.code}
                      </td>

                      {/* Active Status Toggle */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                            item.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                          }`}
                          title={item.isActive ? ui("Click to deactivate") : ui("Click to activate")}
                        >
                          <Power className="w-3 h-3" />
                          {item.isActive ? ui("Active") : ui("Inactive")}
                        </button>
                      </td>

                      {/* Associated Voters */}
                      <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {IS_DEV_PREVIEW ? `${item.usageCount.toLocaleString()} Voters` : "?"}
                      </td>

                      {/* Connected Modules */}
                      <td
                        className="py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px] max-w-[220px] truncate"
                        title={CATEGORY_SYNC_MAP[item.category]}
                      >
                        {CATEGORY_SYNC_MAP[item.category]}
                      </td>

                      {/* Actions: Reorder Up/Down, Edit, Delete */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            disabled={!canMoveUp}
                            onClick={() => handleMoveWithinCategory(item, "UP")}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                            title={ui("Move Up in Dropdown")}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveDown}
                            onClick={() => handleMoveWithinCategory(item, "DOWN")}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
                            title={ui("Move Down in Dropdown")}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title={ui("Edit Filter Option")}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCandidate(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors cursor-pointer"
                            title={ui("Delete Filter Option")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Filter className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="font-semibold text-xs text-slate-700 dark:text-slate-200">
                      {ui("No filter options found")}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {ui("Try selecting another category or clearing search query.")}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* ADD / EDIT FILTER OPTION MODAL                                        */}
      {/* ===================================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden p-6 animate-scaleUp space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                {editingItem ? ui("Edit Filter Option") : ui("Add Filter Option")}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {/* Target Category */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Target Category *")}
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as FilterCategory)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  {CATEGORIES_LIST.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">
                  {ui("Syncs to:")} {CATEGORY_SYNC_MAP[formCategory]}
                </p>
              </div>

              {/* Display Name */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Filter Display Name *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={ui("e.g. Maratha or IT Professional")}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Code Identifier */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("System Code Identifier *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={ui("e.g. CST_MRT or OCC_IT")}
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono focus:ring-2 focus:ring-blue-500 uppercase"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {ui("Description / Notes")}
                </label>
                <textarea
                  rows={2}
                  placeholder={ui("Electoral demographic relevance...")}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Active Toggle */}
              <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                    {ui("Active in Portal Dropdowns")}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {ui("Deactivated options stay in historical records but hide from new selections.")}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded"
                />
              </label>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
                >
                  {ui("Save Filter")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DELETE CONFIRMATION MODAL                                             */}
      {/* ===================================================================== */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl max-w-sm w-full border border-slate-200 dark:border-slate-800 overflow-hidden p-6 text-center animate-scaleUp">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              {ui("Delete Filter Option?")}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              {ui("Are you sure you want to delete")} <strong>{deleteCandidate.name}</strong> ({deleteCandidate.category}{ui(")? It will no longer appear in active dropdowns.")}
            </p>
            <div className="flex items-center justify-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="px-4 py-2 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold rounded-xl cursor-pointer"
              >
                {ui("Cancel")}
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {ui("Delete Option")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
