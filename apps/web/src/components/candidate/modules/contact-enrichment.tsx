"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

export interface ImportVersion {
  id: string;
  fileName: string;
  versionNumber: number;
  matchedRows: number;
  enrichedCount: number;
  conflictCount: number;
  skippedCount: number;
  status: string;
}
type Conflict = {
  id: string;
  batch: { versionNumber: number };
  rowNumber: number;
  incomingName: string | null;
  incomingEpicId: string | null;
  incomingPhone: string;
  conflictType: string;
  fieldName: string;
  existingValue: string | null;
  incomingValue: string | null;
  candidateMatchesJson: {
    id: string;
    name: string;
    epicId: string | null;
    boothNumber: string | null;
  }[];
};

export async function parseContacts(file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose a file under 25 MB.");
  const xlsx = await import("xlsx");
  const csv = /\.csv$/i.test(file.name);
  const book = xlsx.read(await file.arrayBuffer(), {
    type: "array",
    raw: true,
    codepage: csv ? 65001 : undefined,
    sheets: 0,
  });
  const sheet = book.Sheets[book.SheetNames[0] ?? ""];
  if (!sheet?.["!ref"]) throw new Error("The first sheet is empty.");
  const range = xlsx.utils.decode_range(sheet["!ref"]);
  if (range.e.c > 255 || range.e.r - range.s.r > 5000)
    throw new Error("Use up to 5,000 rows and 256 columns per file.");
  const [header = [], ...records] = xlsx.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: true,
  });
  const keys = header.map((h) =>
    String(h)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ""),
  );
  const rows = records.flatMap((cells, i) => {
    if (!cells.some((value) => String(value).trim())) return [];
    const rowNumber = range.s.r + i + 2;
    function read(...aliases: string[]) {
      const index = keys.findIndex((k) => aliases.includes(k));
      return String(cells[index] ?? "").trim() || undefined;
    }
    const phone = read(
      "phone",
      "mobile",
      "phonenumber",
      "mobilenumber",
      "mobilephone",
      "mobilephonee164",
      "contactnumber",
    );
    if (!phone || phone.replace(/\D/g, "").length < 10)
      throw new Error(`Check the phone number in row ${rowNumber}.`);
    return [
      {
        rowNumber,
        phone,
        epicId: read("epic", "epicid", "epicno", "voterid"),
        name: read("name", "fullname", "votername"),
        boothNumber: read("booth", "boothno", "boothnumber", "partno"),
        whatsapp: read("whatsapp", "whatsappnumber", "whatsappno"),
        email: read("email", "emailid"),
      },
    ];
  });
  if (!rows.length) throw new Error("Add contact rows below the column headings.");
  return { fileName: file.name, sourceType: csv ? "CSV" : "EXCEL", rows };
}

const actionClass =
  "rounded-lg px-3 py-2 text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 disabled:opacity-50";

export function EnrichmentDialog({
  close,
  refresh,
}: {
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [versions, setVersions] = useState<ImportVersion[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(true);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"Conflicts" | "Versions">("Conflicts");
  const base = "/phone-book/enrichment";
  async function load() {
    const [batches, queue] = await Promise.all([
      apiFetch<ImportVersion[]>(base + "/batches"),
      apiFetch<Conflict[]>(base + "/conflicts?status=PENDING"),
    ]);
    setVersions(batches.data);
    setConflicts(queue.data);
  }
  useEffect(() => {
    void load()
      .catch((e) => setMessage(e.message))
      .finally(() => setPending(false));
  }, []);
  async function submit(path: string, resolution?: string, selectedVoterId?: string) {
    setPending(true);
    setMessage("");
    try {
      const { data } = await apiFetch<{ revertedCount: number; skippedSupersededCount: number }>(
        base + path,
        resolution
          ? { method: "PATCH", body: JSON.stringify({ resolution, selectedVoterId }) }
          : { method: "POST" },
      );
      if (!resolution)
        setMessage(
          `${data.revertedCount} fields restored. ${data.skippedSupersededCount} newer edits preserved.`,
        );
      await Promise.all([load(), refresh()]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Conflicts & Sync Versions"
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900 dark:text-white"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold">Conflicts &amp; Sync Versions</h3>
          <button type="button" aria-label="Close" onClick={close}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex gap-2 my-4">
          {(["Conflicts", "Versions"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={
                tab === t
                  ? "rounded-lg bg-blue-600 text-white px-3 py-2 text-xs font-bold"
                  : actionClass
              }
            >
              {t} ({t === "Conflicts" ? conflicts.length : versions.length})
            </button>
          ))}
        </div>
        {message && (
          <p role="status" className="mb-3 text-sm">
            {message}
          </p>
        )}
        {pending && <p className="text-xs">Loading…</p>}
        {!pending && !message && !(tab === "Conflicts" ? conflicts : versions).length && (
          <p className="text-sm text-slate-500">
            {tab === "Conflicts" ? "No pending conflicts." : "No imports yet."}
          </p>
        )}
        {tab === "Conflicts"
          ? conflicts.map((c) => {
              const ambiguous = c.conflictType === "AMBIGUOUS_MATCH";
              const selected = selection[c.id];
              const resolve = (action: string) =>
                submit("/conflicts/" + c.id + "/resolve", action, selected);
              return (
                <article
                  key={c.id}
                  className="border-t border-slate-200 dark:border-slate-700 py-4 space-y-3 text-xs"
                >
                  <h4 className="font-bold">
                    v{c.batch.versionNumber} · Row {c.rowNumber} ·{" "}
                    {c.conflictType.replaceAll("_", " ")} · {c.fieldName}
                  </h4>
                  <div className="grid grid-cols-2 gap-3 break-words">
                    <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl">
                      <b>Existing DB</b>
                      <p>{c.existingValue || "—"}</p>
                      {c.candidateMatchesJson?.map((v) => (
                        <p key={v.id}>
                          {ambiguous && (
                            <input
                              type="radio"
                              name={c.id}
                              aria-label={v.name}
                              checked={selected === v.id}
                              onChange={() => setSelection({ ...selection, [c.id]: v.id })}
                            />
                          )}{" "}
                          {v.name} · {v.epicId} · Booth {v.boothNumber}
                        </p>
                      ))}
                    </div>
                    <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-xl">
                      <b>Incoming CSV/Excel</b>
                      <p>{c.incomingValue}</p>
                      <p>
                        {c.incomingName} · {c.incomingEpicId} · {c.incomingPhone}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      className={actionClass}
                      onClick={() => resolve("KEEP_EXISTING")}
                    >
                      Keep Existing
                    </button>
                    <button
                      type="button"
                      disabled={pending || (ambiguous && !selected)}
                      className={actionClass}
                      onClick={() => resolve("ACCEPT_INCOMING")}
                    >
                      Accept Incoming
                    </button>
                    <button
                      type="button"
                      disabled={pending || (ambiguous && !selected)}
                      className={actionClass}
                      onClick={() => resolve("SAVE_AS_ALTERNATE")}
                    >
                      Save as Alternate
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      className={actionClass}
                      onClick={() => resolve("DISMISS")}
                    >
                      Dismiss
                    </button>
                  </div>
                </article>
              );
            })
          : versions.map((v) => (
              <article
                key={v.id}
                className="border-t border-slate-200 dark:border-slate-700 py-4 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 break-words">
                  <b>
                    v{v.versionNumber} · {v.fileName}
                  </b>
                  <p>
                    {v.matchedRows} matched · {v.enrichedCount} enriched · {v.conflictCount}{" "}
                    conflicts · {v.skippedCount} skipped
                  </p>
                </div>
                {v.status === "ROLLED_BACK" ? (
                  <span>Rolled back</span>
                ) : (
                  <button
                    type="button"
                    className={actionClass}
                    disabled={pending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Roll back v${v.versionNumber} (${v.fileName})? Pending conflicts will close.`,
                        )
                      )
                        void submit("/batches/" + v.id + "/rollback");
                    }}
                  >
                    Rollback Batch
                  </button>
                )}
              </article>
            ))}
      </section>
    </div>
  );
}
