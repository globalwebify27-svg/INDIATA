"use client";

import { useUiText } from "@/context/app-language";
import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Search,
  FileText,
  Download,
  ExternalLink,
  Plus,
  ShieldCheck,
  Edit3,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/context/toast-context";

interface KnowledgeResourceItem {
  id: string;
  title: string;
  titleLocal?: string | null;
  category: string;
  electionTier: string;
  formCode?: string | null;
  summary: string;
  contentMarkdown: string;
  fileUrl?: string | null;
  isOfficialForm: boolean;
}

const TIERS = [
  { key: "ALL", label: "All Election Tiers" },
  { key: "MUNICIPAL_CORP", label: "Municipal Corporation" },
  { key: "ZILLA_PARISHAD", label: "Zilla Parishad" },
  { key: "ASSEMBLY", label: "Assembly (Vidhan Sabha)" },
  { key: "LOK_SABHA", label: "Lok Sabha" },
];

const CATEGORIES: Record<string, string> = {
  ECI_FORM: "Official ECI Forms",
  NOMINATION_GUIDE: "Nomination Guides",
  AFFIDAVIT_CHECKLIST: "Affidavit Checklists",
  PERMISSION_FORMAT: "Vehicle / Rally Permissions",
  MCC_RULE: "Model Code of Conduct (MCC)",
  COUNTING_RULE: "Counting-Day Rules",
  FAQ_PLAYBOOK: "Legal FAQ Playbooks",
  BLOG_ARTICLE: "Election Blogs & Briefings",
};

export function KnowledgeCenterView({
  portalMode = "CANDIDATE",
}: {
  portalMode?: "CANDIDATE" | "KARYAKARTA" | "SUPER_ADMIN";
}) {
  const ui = useUiText("candidateDashboard");
  const { showToast } = useToast();
  const [resources, setResources] = useState<KnowledgeResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tier, setTier] = useState("ALL");
  const [category, setCategory] = useState("");
  const [officialOnly, setOfficialOnly] = useState(false);
  const [search, setSearch] = useState("");

  const [selectedResource, setSelectedResource] =
    useState<KnowledgeResourceItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);

  // Add/Edit custom form/circular/blog state
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("ECI_FORM");
  const [newTier, setNewTier] = useState("ALL");
  const [newFormCode, setNewFormCode] = useState("");
  const [newFileUrl, setNewFileUrl] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newIsOfficial, setNewIsOfficial] = useState(true);

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: "1", limit: "50" });
      if (tier !== "ALL") params.set("electionTier", tier);
      if (category) params.set("category", category);
      if (officialOnly) params.set("officialOnly", "true");
      if (search.trim()) params.set("q", search.trim());

      const res = await apiFetch<{ resources: KnowledgeResourceItem[] }>(
        `/knowledge-center?${params.toString()}`,
      );
      setResources(res.data?.resources || []);
    } catch (err) {
      showToast(
        "error",
        ui("Knowledge Center Error"),
        err instanceof Error ? err.message : "Failed to load legal guides",
      );
    } finally {
      setLoading(false);
    }
  }, [tier, category, officialOnly, search, showToast, ui]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const handleDownloadGuide = (item: KnowledgeResourceItem) => {
    const content = [
      `${item.title}${item.titleLocal ? ` (${item.titleLocal})` : ""}`,
      `Form / Reference Code: ${item.formCode || "GUIDE"}`,
      `Election Tier: ${item.electionTier} | Category: ${item.category}`,
      `------------------------------------------------------------`,
      item.summary,
      ``,
      item.contentMarkdown,
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(item.formCode || item.title).replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openAddModal = () => {
    setEditingResourceId(null);
    setNewTitle("");
    setNewCategory("ECI_FORM");
    setNewTier("ALL");
    setNewFormCode("");
    setNewFileUrl("");
    setNewSummary("");
    setNewContent("");
    setNewIsOfficial(true);
    setShowAddModal(true);
  };

  const openEditModal = (item: KnowledgeResourceItem) => {
    setEditingResourceId(item.id);
    setNewTitle(item.title);
    setNewCategory(item.category);
    setNewTier(item.electionTier || "ALL");
    setNewFormCode(item.formCode || "");
    setNewFileUrl(item.fileUrl || "");
    setNewSummary(item.summary);
    setNewContent(item.contentMarkdown);
    setNewIsOfficial(Boolean(item.isOfficialForm));
    setSelectedResource(null);
    setShowAddModal(true);
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: newTitle.trim(),
      category: newCategory,
      electionTier: newTier,
      formCode: newFormCode.trim() || null,
      fileUrl: newFileUrl.trim() || null,
      summary: newSummary.trim(),
      contentMarkdown: newContent.trim(),
      isOfficialForm: newCategory === "BLOG_ARTICLE" ? false : newIsOfficial,
    };
    try {
      if (editingResourceId) {
        await apiFetch(`/knowledge-center/${encodeURIComponent(editingResourceId)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        showToast("success", ui("Resource Updated"), ui("Knowledge Center entry updated across portals."));
      } else {
        await apiFetch("/knowledge-center", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast(
          "success",
          ui("Resource Added"),
          portalMode === "SUPER_ADMIN"
            ? "Published globally to all Candidate portals."
            : "Guide/form added to Knowledge Center.",
        );
      }
      setShowAddModal(false);
      setEditingResourceId(null);
      await loadResources();
    } catch (err) {
      showToast("error", ui("Save Failed"), err instanceof Error ? err.message : "Error");
    }
  };

  const handleDeleteResource = async (item: KnowledgeResourceItem) => {
    if (typeof window !== "undefined") {
      const ok = window.confirm(ui("Remove \"") + String(item.title) + ui("\" from the Knowledge Center?"));
      if (!ok) return;
    }
    try {
      await apiFetch(`/knowledge-center/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      showToast("info", ui("Resource Removed"), "\"" + String(item.title) + ui("\" removed from Knowledge Center."));
      if (selectedResource?.id === item.id) setSelectedResource(null);
      await loadResources();
    } catch (err) {
      showToast("error", ui("Delete Failed"), err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-500" />
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {ui("Candidate Knowledge Center & Official ECI Forms Hub")}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {portalMode === "SUPER_ADMIN"
              ? ui("Publish, edit, or remove Official ECI Forms, Circulars, and Election Blogs. All Super Admin entries are visible to every Candidate office.")
              : ui("One-click access to Nomination papers, Affidavits, Form 6/7/8, Booth Agent letters, Rally/Vehicle permissions, MCC rules & Counting checklists.")}
          </p>
        </div>

        {(portalMode === "CANDIDATE" || portalMode === "SUPER_ADMIN") && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer self-start shrink-0"
          >
            <Plus className="w-4 h-4" />
            {ui("Add Form / Blog / Circular")}
          </button>
        )}
      </div>

      {/* Election Tier Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {TIERS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTier(t.key)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              tier === t.key
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400"
            }`}
          >
            {ui(t.label)}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={ui("Search Form 26, Form 7, MCC, counting, rally permission...")}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="">{ui("All Categories")}</option>
          {Object.entries(CATEGORIES).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={officialOnly}
            onChange={(e) => setOfficialOnly(e.target.checked)}
          />
          {ui("Official Forms Only")}
        </label>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          {ui("Loading Knowledge Center repository...")}
        </div>
      ) : resources.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          {ui("No forms or playbooks match your current filter.")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {resources.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xs"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    {CATEGORIES[item.category] || item.category}
                  </span>
                  {item.formCode && (
                    <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                      {item.formCode}
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                {item.titleLocal && (
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {item.titleLocal}
                  </p>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                  {item.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-500 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  {item.electionTier === "ALL" ? ui("All Tiers") : item.electionTier}
                </span>

                <div className="flex items-center gap-1.5">
                  {portalMode === "SUPER_ADMIN" && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title={ui("Edit resource")}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteResource(item)}
                        title={ui("Remove resource")}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/40 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadGuide(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {ui("Form/Guide")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedResource(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {ui("Open")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* READER MODAL */}
      {selectedResource && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {selectedResource.formCode && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                      {selectedResource.formCode}
                    </span>
                  )}
                  <span className="text-[10px] font-bold text-slate-500">
                    {CATEGORIES[selectedResource.category] || selectedResource.category}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                  {selectedResource.title}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedResource(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
              {selectedResource.contentMarkdown}
            </div>

            <div className="flex justify-end gap-2">
              {selectedResource.fileUrl && (
                <a
                  href={selectedResource.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {ui("Official Portal Link")}
                </a>
              )}
              <button
                type="button"
                onClick={() => handleDownloadGuide(selectedResource)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {ui("Download Playbook / Form")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT RESOURCE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveResource}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingResourceId
                  ? ui("Edit Form / Blog / Circular")
                  : ui("Add Election Form, Blog or Circular")}
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {portalMode === "SUPER_ADMIN" && (
              <p className="text-[11px] px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold">
                {ui("Published globally — visible across all Candidate portals.")}
              </p>
            )}
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={ui("Title (e.g. Form 2B or Booth Strategy Blog) *")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {Object.entries(CATEGORIES).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={newTier}
                onChange={(e) => setNewTier(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {TIERS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {ui(t.label)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs items-center">
              <input
                value={newFormCode}
                onChange={(e) => setNewFormCode(e.target.value)}
                placeholder={ui("Form / Blog Code (e.g. FORM-2B)")}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <label className="inline-flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={newIsOfficial}
                  onChange={(e) => setNewIsOfficial(e.target.checked)}
                />
                {ui("Mark as Official Form")}
              </label>
            </div>
            <input
              value={newFileUrl}
              onChange={(e) => setNewFileUrl(e.target.value)}
              placeholder={ui("Optional PDF / External Attachment URL")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              required
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder={ui("Short summary *")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <textarea
              required
              rows={4}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder={ui("Step-by-step instructions, blog body, or checklist text *")}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                {ui("Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
              >
                {editingResourceId ? ui("Save Changes") : ui("Publish Resource")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
