"use client";

import { useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";

export default function OpenAzkarImportPanel({ user }) {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retryOffset, setRetryOffset] = useState(null);
  async function readReport() {
    setBusy(true); setMessage("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/external-import", {}, user);
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message || "Unable to prepare import report.");
      setReport(body);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function importDrafts() {
    if (!report || busy) return;
    setBusy(true); setMessage("Importing translated drafts…");
    let offset = retryOffset ?? 0; let imported = 0; let skipped = 0;
    try {
      while (offset < report.audit.candidates) {
        const response = await authenticatedFetch("/api/admin/devotionals/external-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offset, limit: 10 }) }, user);
        const body = await response.json();
        if (!response.ok) throw new Error(body?.error?.message || "Import paused. Previously saved drafts are safe; retry to continue.");
        imported += body.imported; skipped += body.skipped;
        const batchEnd = body.nextOffset ?? report.audit.candidates;
        if (body.failedCount > 0) {
          const failed = body.failedRecords?.[0];
          const retryPosition = (body.retryOffset ?? offset) + 1;
          const missing = failed?.missing?.length ? ` Missing: ${failed.missing.join(", ")}.` : "";
          setRetryOffset(body.retryOffset ?? offset);
          setMessage(`Partial progress: added ${imported} drafts; preserved ${skipped} existing entries. ${body.failedCount} of ${body.batchCount} entries need retry (dataset position ${retryPosition}).${missing} ${failed?.message || ""} ${failed?.sourceId ? `Source ID: ${failed.sourceId}.` : ""} Saved drafts are safe.`);
          return;
        }
        offset = batchEnd;
        setRetryOffset(null);
        setMessage(`Saved ${imported} drafts; skipped ${skipped} existing records. ${offset} of ${report.audit.candidates} processed.`);
      }
      setRetryOffset(null);
      setMessage(`Import complete. ${imported} drafts added; ${skipped} existing records preserved.`);
    } catch (error) { setMessage(`${error.message} Retry is safe; existing records and editorial corrections are preserved.`); }
    finally { setBusy(false); }
  }
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><h2 className="text-lg font-semibold">Open Azkar dataset</h2><p className="mt-1 text-sm text-slate-600">Review a read-only report, then import entries as editable drafts. Gemini translations are stored with the drafts and source topics.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={readReport} disabled={busy} className="min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-50">{busy && !report ? "Preparing…" : "Prepare dry-run report"}</button>{report && <button type="button" onClick={importDrafts} disabled={busy} className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Working…" : retryOffset !== null ? `Retry failed batch from ${retryOffset + 1}` : "Import drafts"}</button>}</div>{message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{message}</p>}{report && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"><p><strong>Dry run:</strong> {report.audit.candidates} drafts; {report.audit.sourceTopicCount} preserved source groupings; {report.audit.missingReferences} missing references; {report.audit.missingRepetitionCounts} missing counts. No Firebase writes or translation requests were made.</p><p className="mt-1">Pinned source commit: <code>{report.sourceCommit}</code>. The Names of Allah file is excluded pending scholar classification.</p></div>}</section>;
}
