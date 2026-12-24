"use client";

import { useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";

function errorText(body, fallback) { return body?.error?.message || body?.message || fallback; }

export default function MasterDevotionalImportPanel({ user, role }) {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function prepareReport() {
    setBusy(true); setMessage("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/master-import", {}, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorText(body, "Unable to prepare the master dataset report."));
      setReport(body);
      setMessage("Read-only report prepared. No records were changed.");
    } catch (error) { setMessage(error.message || "Unable to prepare the report."); }
    finally { setBusy(false); }
  }

  async function cleanupOpenAzkar() {
    if (!report || busy || role !== "superadmin") return;
    const cleanup = report.openAzkarCleanup;
    const resume = cleanup.resumePlanDigest ? cleanup.resumeCounts : null;
    const digest = cleanup.resumePlanDigest || cleanup.planDigest;
    const prompt = resume
      ? `Resume the previously backed up Open Azkar cleanup for ${resume.entries} entries and ${resume.topics} topics? Its protected backup has ${resume.backupRecordCount} records.`
      : `Back up and remove ${cleanup.eligibleUnpublishedUnmodified} verified, unpublished, unmodified Open Azkar entries and ${cleanup.importedTopicsUnusedAndEligible} unused imported topics? ${cleanup.blocked} records will be preserved. The backup is retained in protected Firebase data.`;
    if (!window.confirm(prompt)) return;
    setBusy(true); setMessage("Backing up the approved Open Azkar cleanup set…");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/master-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cleanup-open-azkar", planDigest: digest }) }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorText(body, "Open Azkar cleanup did not complete."));
      setMessage(`Cleanup complete. Backup ${body.backupId} contains ${body.backedUpRecordCount} records; removed ${body.entriesRemoved} entries and ${body.topicsRemoved} unused topics.`);
      await prepareReport();
    } catch (error) { setMessage(`${error.message || "Cleanup did not complete."} Any completed backup is retained; prepare the report again to resume the same cleanup safely.`); }
    finally { setBusy(false); }
  }

  async function importDrafts() {
    if (!report || busy || !report.dataset.valid || report.dataset.topicConflicts.length || report.dataset.existingContentDuplicateCount) return;
    if (!window.confirm(`Import ${report.dataset.entryCount} master dataset entries as drafts? This makes no translation requests and publishes nothing.`)) return;
    setBusy(true); setMessage("Importing approved master dataset drafts…");
    let offset = 0; let totalImported = 0; let totalSkipped = 0; let totalTopics = 0;
    try {
      while (offset !== null) {
        const response = await authenticatedFetch("/api/admin/devotionals/master-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approvedDatasetDigest: report.sourceDigest, offset, limit: 20 }) }, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(errorText(body, "Import paused; saved records remain safe to retry."));
        totalImported += body.imported; totalSkipped += body.skipped; totalTopics += body.topicsCreated;
        if (body.failedCount) throw new Error(`${body.failedCount} records need retry: ${body.failedRecords?.map((item) => item.recordId).join(", ") || "see server response"}.`);
        offset = body.nextOffset;
        setMessage(`Saved ${totalImported} drafts, preserved ${totalSkipped} previously imported records and created ${totalTopics} topic records. ${body.progress.offsetEnd} of ${body.progress.datasetTotal} processed.`);
      }
      setMessage(`Import complete: ${totalImported} new unpublished drafts, ${totalSkipped} existing records preserved, ${totalTopics} topics created. No content was published.`);
      await prepareReport();
    } catch (error) { setMessage(`${error.message || "Import paused."} Retry is safe; stable source IDs prevent duplicate entries.`); }
    finally { setBusy(false); }
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="master-devotional-import-panel">
    <h2 className="text-lg font-semibold">Master devotional dataset</h2>
    <p className="mt-1 text-sm text-slate-600">Review the read-only Firebase cleanup and dataset report before explicitly approving any backup, cleanup or draft import.</p>
    <button type="button" disabled={busy} onClick={() => void prepareReport()} className="mt-3 min-h-11 rounded-lg border border-slate-300 px-4 font-semibold disabled:opacity-50">{busy ? "Working…" : "Prepare read-only dry-run"}</button>
    {message && <p role="status" className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{message}</p>}
    {report && <div className="mt-4 space-y-3 rounded-lg bg-slate-50 p-4 text-sm">
      <div><h3 className="font-semibold">Dataset validation</h3><p>{report.dataset.entryCount} regular entries · {report.dataset.topicCount} bilingual topics · {report.dataset.structuredWorksKeptSeparate} structured works held for separate review.</p><p>{report.dataset.entriesWithSourceReference} references present · {report.dataset.entriesMissingSourceReference} missing · {report.dataset.duplicateRecordIds} duplicate IDs · {report.dataset.duplicateArabicTextGroups} duplicate Arabic text groups.</p><p>All {report.dataset.untranslatedOrUnreviewed} records remain marked unreviewed. Translation requests: 0. Published automatically: 0.</p>{report.dataset.topicConflicts.length > 0 && <p role="alert" className="text-red-800">Topic conflicts: {report.dataset.topicConflicts.map((item) => item.topicId).join(", ")}. Import is blocked until reviewed.</p>}{report.dataset.existingContentDuplicateCount > 0 && <div role="alert" className="text-amber-900"><p>Exact Arabic matches already exist in {report.dataset.existingContentDuplicateCount} manually created or retained records. They are preserved and import is blocked for review.</p><ul className="list-inside list-disc">{report.dataset.existingContentDuplicates.map((item) => <li key={`${item.recordId}-${item.contentId}`}>{item.recordId} matches {item.contentId} ({item.status})</li>)}</ul></div>}</div>
      <div>
        <h3 className="font-semibold">Open Azkar cleanup preview</h3>
        <p>{report.openAzkarCleanup.recordsFound} source registry records found; {report.openAzkarCleanup.eligibleUnpublishedUnmodified} verified unpublished/unmodified records eligible; {report.openAzkarCleanup.blocked} preserved; {report.openAzkarCleanup.revisionCount} revisions included in the backup.</p>
        <p>{report.openAzkarCleanup.importedTopicsFound} Open Azkar topics found; {report.openAzkarCleanup.importedTopicsUnusedAndEligible} unused, verified topics eligible for removal.</p>
        {report.openAzkarCleanup.blocked > 0 && <p>Preserved entry reasons: {Object.entries(report.openAzkarCleanup.blockedReasons).map(([reason, count]) => `${reason}: ${count}`).join(" · ")}</p>}
        {Object.keys(report.openAzkarCleanup.topicCleanupBlockedReasons || {}).length > 0 && <p>Preserved topic reasons: {Object.entries(report.openAzkarCleanup.topicCleanupBlockedReasons).map(([reason, count]) => `${reason}: ${count}`).join(" · ")}. Topics used by preserved entries and topics with editorial changes remain untouched.</p>}
        <p>{report.openAzkarCleanup.resumePlanDigest ? `A protected backup is ready to resume (${report.openAzkarCleanup.resumeCounts.backupRecordCount} backup records).` : "Backup is required before deletion."} Dry-run digest: <code className="break-all">{report.openAzkarCleanup.resumePlanDigest || report.openAzkarCleanup.planDigest}</code></p>
        {(report.openAzkarCleanup.eligibleUnpublishedUnmodified > 0 || report.openAzkarCleanup.importedTopicsUnusedAndEligible > 0 || report.openAzkarCleanup.resumePlanDigest) && <>
          <button type="button" disabled={busy || role !== "superadmin"} onClick={() => void cleanupOpenAzkar()} className="mt-2 min-h-10 rounded-lg border border-red-300 px-3 font-semibold text-red-800 disabled:opacity-50">
            {role !== "superadmin" ? "Superadmin approval required for cleanup" : report.openAzkarCleanup.resumePlanDigest ? "Approve and resume backed-up Open Azkar cleanup" : "Approve, back up and remove eligible Open Azkar records"}
          </button>
          {role !== "superadmin" && <p className="mt-1 text-xs text-slate-600">The dry-run is available to admins. Cleanup remains protected by the server-side superadmin check.</p>}
        </>}
      </div>
      <div><h3 className="font-semibold">Master dataset import</h3><p>Stable record IDs make retries repeat-safe. Topics are only created after a related draft is saved, so failed records do not leave empty public topic chips. Clean up eligible Open Azkar records and topics first.</p><button type="button" disabled={busy || !report.dataset.valid || report.dataset.topicConflicts.length > 0 || report.dataset.existingContentDuplicateCount > 0 || report.openAzkarCleanup.eligibleUnpublishedUnmodified > 0 || report.openAzkarCleanup.importedTopicsUnusedAndEligible > 0 || Boolean(report.openAzkarCleanup.resumePlanDigest)} onClick={() => void importDrafts()} className="mt-2 min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-50">Import all 321 as unpublished drafts</button></div>
    </div>}
  </section>;
}
