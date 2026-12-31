"use client";

import { useRef, useState } from "react";
import { ConfirmationDialog, primary, secondary } from "@/components/hijri-admin/controls";
import { authenticatedFetch } from "@/lib/authenticatedFetch";

function errorMessage(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

function timestamp(value) {
  const seconds = value?._seconds ?? value?.seconds;
  const date = seconds ? new Date(seconds * 1000) : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Not available";
}

function newOperationId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function operationLabel(operation) {
  return `${operation.state}${operation.releaseId ? ` · ${operation.releaseId}` : ""}`;
}

export default function DevotionalReleasePanel({ releaseData, releaseLoading, releaseError, allCategories, role, user, onRefresh, onEntriesRefresh }) {
  const [confirmation, setConfirmation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [rollbackReason, setRollbackReason] = useState("");
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkProgress, setBulkProgress] = useState(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkConfirmation, setBulkConfirmation] = useState(false);
  const operationIdRef = useRef(null);

  const activeOperation = releaseData?.operations?.find((item) => ["building", "built"].includes(item.state));
  const rollbackLocked = Boolean(releaseData?.rollbackLock);
  const isSuperadmin = role === "superadmin";

  const closeConfirmation = () => {
    if (!busy) {
      setConfirmation(null);
      setRollbackReason("");
    }
  };

  const runRequest = async (url, body, successMessage, refreshEntries = false) => {
    setBusy(true);
    setActionError(null);
    setMessage(null);
    try {
      const response = await authenticatedFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }, user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(result, "The release operation could not be completed."));
      setMessage(successMessage);
      setConfirmation(null);
      setRollbackReason("");
      await onRefresh();
      if (refreshEntries) await onEntriesRefresh();
    } catch (requestError) {
      setActionError(requestError);
      await onRefresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const requestPublish = () => {
    if (busy || activeOperation || rollbackLocked) return;
    operationIdRef.current = newOperationId("library-release");
    setConfirmation({
      title: "Publish library update?",
      message: "This generates and activates a release for the entire devotional library, not only the selected category. Only approved, eligible revisions are included; unsaved, unapproved, unpublished and archived content remain out of the public library.",
      confirmLabel: "Publish library update",
      action: "publish",
    });
  };

  const loadBulkPreview = async () => {
    setBulkLoading(true);
    setActionError(null);
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/bulk-publication", { method: "GET", cache: "no-store" }, user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(result, "The draft preview could not be loaded."));
      setBulkPreview(result);
      if (result.resumableJob) setBulkProgress(result.resumableJob);
      else setBulkConfirmation(true);
    } catch (error) { setActionError(error); }
    finally { setBulkLoading(false); }
  };

  const runBulkPublication = async () => {
    if (!bulkPreview || bulkLoading) return;
    setBulkLoading(true);
    setActionError(null);
    setBulkProgress({ totalEligible: bulkPreview.totalEligible, published: 0, skipped: 0, failed: 0, cursor: 0 });
    setBulkConfirmation(false);
    try {
      let result = await (async () => {
        const response = await authenticatedFetch("/api/admin/devotionals/bulk-publication", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ digest: bulkPreview.digest }),
        }, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(errorMessage(body, "Bulk publication could not be started."));
        return body;
      })();
      setBulkProgress(result);
      while (!result.done && result.state !== "release_failed") {
        const response = await authenticatedFetch("/api/admin/devotionals/bulk-publication", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: result.jobId }),
        }, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(errorMessage(body, "The resumable publication batch could not continue."));
        result = body;
        setBulkProgress(result);
      }
      if (result.release?.state === "active" || result.done) {
        setMessage(`Bulk publication finished: ${result.totalEligible} eligible, ${result.published} published, ${result.skipped} skipped, ${result.failed} failed.`);
        await onRefresh();
        await onEntriesRefresh();
      } else if (result.state === "release_failed") {
        setActionError(new Error(`Entry approvals finished, but release activation needs recovery (${result.release?.failureCode || result.release?.state}).`));
      }
    } catch (error) {
      setActionError(error);
    } finally { setBulkLoading(false); }
  };

  const resumeBulkPublication = async () => {
    if (!bulkProgress?.jobId || bulkLoading) return;
    setBulkLoading(true);
    setActionError(null);
    try {
      let result = bulkProgress;
      while (!result.done && result.state !== "release_failed") {
        const response = await authenticatedFetch("/api/admin/devotionals/bulk-publication", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: result.jobId }),
        }, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(errorMessage(body, "The resumable publication batch could not continue."));
        result = body;
        setBulkProgress(result);
      }
      if (result.done) {
        setMessage(`Bulk publication finished: ${result.totalEligible} eligible, ${result.published} published, ${result.skipped} skipped, ${result.failed} failed.`);
        await onRefresh();
        await onEntriesRefresh();
      }
    } catch (error) { setActionError(error); }
    finally { setBulkLoading(false); }
  };

  const requestRecovery = (operation) => {
    if (busy) return;
    operationIdRef.current = operation.state === "failed" ? newOperationId("library-retry") : operation.operationId;
    setConfirmation({
      title: operation.state === "failed" ? "Retry failed library update?" : "Resume library update?",
      message: operation.state === "failed"
        ? "This starts a new idempotent release operation while retaining the failed operation record. The previous active release remains unchanged if retry generation fails."
        : "This resumes the existing release operation using its original operation ID. It does not create a duplicate release operation.",
      confirmLabel: operation.state === "failed" ? "Retry library update" : "Resume library update",
      action: "recover",
      operation,
    });
  };

  const requestRollback = (release) => {
    if (busy || !isSuperadmin || !["active", "superseded"].includes(release.state)) return;
    operationIdRef.current = newOperationId("library-rollback");
    setRollbackReason("");
    setConfirmation({
      title: "Roll back this library release?",
      message: `This creates and activates a newer release from release ${release.releaseNumber}. It does not edit devotional drafts or delete revision history. Enter a reason, then confirm the whole-library rollback.`,
      confirmLabel: "Roll back library release",
      action: "rollback",
      release,
    });
  };

  const requestRebase = () => {
    if (busy || !rollbackLocked) return;
    operationIdRef.current = newOperationId("library-rebase");
    setConfirmation({
      title: "Rebase the library after rollback?",
      message: "This explicitly acknowledges the rollback lock and generates a new release from the current approved content. It is not a rollback or per-entry restore; unsaved and unapproved edits remain excluded.",
      confirmLabel: "Rebase library release",
      action: "rebase",
    });
  };

  const confirmAction = async () => {
    if (!confirmation || busy) return;
    if (confirmation.action === "rollback" && !rollbackReason.trim()) {
      setActionError(new Error("A rollback reason is required."));
      return;
    }
    if (confirmation.action === "publish") {
      await runRequest("/api/admin/devotionals/releases", { operationId: operationIdRef.current }, "Library update published successfully.", true);
    } else if (confirmation.action === "recover") {
      const body = { operationId: confirmation.operation.operationId };
      if (confirmation.operation.state === "failed") body.retryOperationId = operationIdRef.current;
      await runRequest("/api/admin/devotionals/releases/recover", body, "Release recovery completed.", true);
    } else if (confirmation.action === "rollback") {
      await runRequest(`/api/admin/devotionals/releases/${encodeURIComponent(confirmation.release.releaseId)}/rollback`, {
        operationId: operationIdRef.current,
        reason: rollbackReason.trim(),
      }, "Library rollback completed.", true);
    } else {
      await runRequest("/api/admin/devotionals/releases/rebase", { operationId: operationIdRef.current, acknowledgeRollback: true }, "Library rebase completed.", true);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="library-publication-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="library-publication-heading" className="text-xl font-semibold text-slate-900">Library publication</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">Publication activates the entire devotional library. Approval, release activation, recovery and rollback are separate operations.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={loadBulkPreview} disabled={bulkLoading || busy}>{bulkLoading ? "Preparing…" : "Preview and publish drafts"}</button>
          <button type="button" className={primary} onClick={requestPublish} disabled={releaseLoading || busy || Boolean(activeOperation) || rollbackLocked}>{busy ? "Processing…" : "Publish library update"}</button>
        </div>
      </div>
      <p className="text-sm text-slate-600">Draft publication first checks each saved revision using the existing validation rules, then activates one whole-library release. A read-only count appears before confirmation; batches contain at most 20 entries and can resume from their saved checkpoint.</p>
      {bulkProgress && !bulkProgress.done && bulkProgress.state !== "release_failed" && <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900" role="status"><p>Bulk publication {bulkProgress.state}: {bulkProgress.cursor}/{bulkProgress.totalEligible} processed · {bulkProgress.published} published · {bulkProgress.skipped} skipped · {bulkProgress.failed} failed.</p>{!bulkLoading && <button type="button" className={`${secondary} mt-2`} onClick={resumeBulkPublication}>Resume bulk publication</button>}</div>}
      {bulkProgress?.failures?.length > 0 && <details className="rounded-lg border border-amber-200 p-3 text-sm"><summary className="cursor-pointer font-semibold">Entry failures ({bulkProgress.failures.length})</summary><ul className="mt-2 space-y-1">{bulkProgress.failures.map((failure) => <li key={`${failure.contentId}-${failure.code}`}>{failure.contentId}: {failure.message}</li>)}</ul></details>}
      {releaseLoading && <p className="text-sm text-slate-600" role="status">Loading library release status…</p>}
      {releaseError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert"><p>{releaseError.message}</p><button type="button" className="mt-2 min-h-10 rounded-lg bg-red-700 px-3 font-semibold text-white" onClick={() => onRefresh().catch(() => {})}>Retry</button></div>}
      {!releaseLoading && !releaseError && releaseData && <>
        {!releaseData.current && <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"><p className="font-semibold">No active library release</p><p className="mt-1">Approved entries become public only when a library update is generated and activated.</p></div>}
        {releaseData.current && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Release</p><p className="mt-1 font-semibold text-slate-900">{releaseData.current.releaseNumber}</p></div>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Activated</p><p className="mt-1 text-sm text-slate-700">{timestamp(releaseData.current.publishedAt)}</p></div>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Published entries</p><p className="mt-1 font-semibold text-slate-900">{releaseData.current.contentCount ?? 0}</p></div>
          <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Awaiting release</p><p className="mt-1 font-semibold text-slate-900">{(releaseData.readiness?.approvedAwaitingRelease ?? 0) + (releaseData.readiness?.removalPending ?? 0)}</p><p className="text-xs text-slate-500">{releaseData.readiness?.approvedAwaitingRelease ?? 0} approvals · {releaseData.readiness?.removalPending ?? 0} removals</p></div>
        </div>}
        {releaseData.current && <div><h3 className="text-sm font-semibold text-slate-800">Published entries by category</h3><div className="mt-2 flex flex-wrap gap-2">{allCategories.map((category) => <span key={category.id} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{category.labelEn}: {releaseData.current.categoryCounts?.[category.id] ?? 0}</span>)}</div></div>}
        {releaseData.readiness?.approvedAwaitingRelease > 0 && <p className="text-sm text-amber-800" role="status">{releaseData.readiness.approvedAwaitingRelease} approved {releaseData.readiness.approvedAwaitingRelease === 1 ? "entry is" : "entries are"} awaiting release.</p>}
        {releaseData.readiness?.removalPending > 0 && <p className="text-sm text-orange-800" role="status">{releaseData.readiness.removalPending} {releaseData.readiness.removalPending === 1 ? "entry is" : "entries are"} still present in the active library. Review the Removal pending list and retry each removal.</p>}
        {rollbackLocked && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status"><p className="font-semibold">Release rebase required</p><p className="mt-1">A rollback is active. Generate a new approved-content release only after reviewing the rollback, then explicitly acknowledge the rebase.</p><button type="button" className={`${primary} mt-3`} onClick={requestRebase} disabled={busy}>Rebase library release</button></div>}
        {activeOperation && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status"><p>A library release operation is already in progress: {operationLabel(activeOperation)}.</p><button type="button" className={`${secondary} mt-3`} onClick={() => requestRecovery(activeOperation)} disabled={busy}>Inspect / resume operation</button></div>}
        {message && <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{message}</p>}
        {actionError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{actionError.message}</p>}
        <details className="rounded-lg border border-slate-200 p-4"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Advanced release history and recovery</summary><div className="mt-4"><h3 className="text-sm font-semibold text-slate-800">Release history</h3>{releaseData.releases.length === 0 ? <p className="mt-2 text-sm text-slate-600">No release history yet.</p> : <ul className="mt-2 space-y-2">{releaseData.releases.map((release) => <li key={release.releaseId} className="rounded-lg border border-slate-200 p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-slate-900">Release {release.releaseNumber} · {release.state}</span><span className="text-slate-500">{timestamp(release.publishedAt || release.createdAt)}</span></div><p className="mt-1 text-slate-600">{release.contentCount ?? 0} entries · {release.contentDigest || "No digest"} · created by {release.createdByRole || "admin"}</p>{release.sourceReleaseId && <p className="mt-1 text-slate-600">Source release: {release.sourceReleaseId}</p>}{release.failureCode && <p className="mt-1 text-red-700">Failure: {release.failureCode}</p>}{isSuperadmin && ["active", "superseded"].includes(release.state) && <button type="button" className="mt-3 min-h-10 rounded-lg border border-red-300 px-3 text-sm font-semibold text-red-800 disabled:opacity-50" onClick={() => requestRollback(release)} disabled={busy}>Roll back this release</button>}</li>)}</ul>}</div><div className="mt-4"><h3 className="text-sm font-semibold text-slate-800">Recent operations</h3>{releaseData.operations.length === 0 ? <p className="mt-2 text-sm text-slate-600">No release operations yet.</p> : <ul className="mt-2 space-y-1 text-sm text-slate-600">{releaseData.operations.slice(0, 10).map((operation) => <li key={operation.operationId} className="flex flex-wrap justify-between gap-2"><span>{operation.operationId} · {operation.state}</span><span>{timestamp(operation.completedAt || operation.createdAt)}</span></li>)}</ul>}</div></details>
      </>}
      {confirmation && <ConfirmationDialog question={confirmation} onCancel={closeConfirmation} onConfirm={confirmAction} confirmDisabled={busy || (confirmation.action === "rollback" && !rollbackReason.trim())} busyLabel="Processing…">{confirmation.action === "rollback" && <label className="mt-4 block text-sm font-semibold text-slate-800">Rollback reason<input className="mt-1 block min-h-11 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 font-normal" value={rollbackReason} onChange={(event) => setRollbackReason(event.target.value)} disabled={busy} /></label>}</ConfirmationDialog>}
      {bulkConfirmation && bulkPreview && <ConfirmationDialog
        question={{ title: "Publish eligible devotional drafts?", message: `Read-only preview found ${bulkPreview.totalEligible} eligible drafts across all categories. ${bulkPreview.excludedDrafts} flagged draft${bulkPreview.excludedDrafts === 1 ? " is" : "s are"} excluded. Archived, pending-removal and non-draft entries are not selected. This approves saved revisions through the normal validation path, then activates one library release. No content is translated or deleted.`, confirmLabel: `Publish ${bulkPreview.totalEligible} drafts` }}
        onCancel={() => setBulkConfirmation(false)} onConfirm={runBulkPublication} confirmDisabled={bulkLoading} busyLabel="Processing batches…">
        <p className="mt-3 text-xs text-slate-600">Preview digest: {bulkPreview.digest}</p>
      </ConfirmationDialog>}
    </section>
  );
}
