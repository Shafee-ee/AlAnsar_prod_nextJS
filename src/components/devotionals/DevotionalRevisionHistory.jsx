"use client";

import { authenticatedFetch } from "@/lib/authenticatedFetch";
import DevotionalArabicPreview from "@/components/devotionals/DevotionalArabicPreview";
import { useCallback, useState } from "react";

function responseError(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

function timestampValue(value) {
  if (!value) return null;
  if (typeof value === "string" || value instanceof Date) return new Date(value);
  if (typeof value === "object" && Number.isFinite(value._seconds)) {
    return new Date(value._seconds * 1000 + Math.floor((value._nanoseconds || 0) / 1000000));
  }
  return null;
}

function formatTimestamp(value) {
  const date = timestampValue(value);
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Timestamp unavailable";
}

function actorLabel(revision) {
  const role = revision.actorRole || "Authorized administrator";
  const uid = typeof revision.actorUid === "string" ? revision.actorUid : "";
  return uid.length > 4 ? `${role} · ID ending ${uid.slice(-4)}` : role;
}

function statusLabels(revision, currentRevision, approvedRevision) {
  const labels = [];
  if (revision.revisionId === currentRevision) labels.push("Current saved revision");
  if (approvedRevision && revision.revisionId === approvedRevision) labels.push("Approved revision");
  return labels;
}

export default function DevotionalRevisionHistory({ contentId, currentRevision, approvedRevision, categories = [], user }) {
  const [open, setOpen] = useState(false);
  const [revisions, setRevisions] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const loadHistory = useCallback(async ({ cursor = null, append = false } = {}) => {
    if (!contentId) return;
    if (append) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ pageSize: "10" });
      if (cursor) params.set("cursor", cursor);
      const response = await authenticatedFetch(`/api/admin/devotionals/${contentId}/revisions?${params}`, {}, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(responseError(body, "Unable to load revision history."));
      const nextRevisions = body.revisions || [];
      setRevisions((current) => append ? [...current, ...nextRevisions] : nextRevisions);
      setNextCursor(body.nextCursor || null);
      setLoaded(true);
      if (!append && nextRevisions.length > 0) setSelectedId(nextRevisions[0].revisionId);
    } catch (loadError) {
      setError(loadError.message || "Unable to load revision history.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [contentId, user]);

  function toggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && !loaded && !loading) loadHistory();
  }

  const selected = revisions.find((revision) => revision.revisionId === selectedId) || null;
  const category = selected && categories.find((item) => item.id === selected.categoryId);
  const selectedLabels = selected ? statusLabels(selected, currentRevision, approvedRevision) : [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <button type="button" className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-slate-900" aria-expanded={open} onClick={toggle}>
        <span>Revision history</span>
        <span aria-hidden="true" className="text-xl text-slate-500">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-slate-200 p-5">
        {loading && <p role="status" className="text-sm text-slate-600">Loading revision history…</p>}
        {error && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{error}</p><button type="button" className="mt-3 min-h-10 rounded-lg border border-red-700 px-3 font-semibold" onClick={() => loadHistory()}>Retry</button></div>}
        {!loading && !error && loaded && revisions.length === 0 && <p className="text-sm text-slate-600">No revisions are available for this entry.</p>}
        {!loading && revisions.length > 0 && <div className="grid gap-5 lg:grid-cols-[minmax(12rem,0.8fr)_minmax(0,1.8fr)]">
          <div className="space-y-2" aria-label="Available revisions">
            {revisions.map((revision) => {
              const labels = statusLabels(revision, currentRevision, approvedRevision);
              return <button key={revision.revisionId} type="button" className={`w-full rounded-lg border p-3 text-left ${revision.revisionId === selectedId ? "border-sky-600 bg-sky-50" : "border-slate-200 bg-white hover:bg-slate-50"}`} aria-pressed={revision.revisionId === selectedId} onClick={() => setSelectedId(revision.revisionId)}>
                <span className="block break-all text-sm font-semibold text-slate-900">{revision.revisionId}</span>
                <span className="mt-1 block text-xs text-slate-600">{formatTimestamp(revision.createdAt)}</span>
                <span className="mt-1 block text-xs text-slate-600">{revision.action || "Revision"} · {actorLabel(revision)}</span>
                {labels.map((label) => <span key={label} className="mt-2 mr-1 inline-block rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800">{label}</span>)}
              </button>;
            })}
            {nextCursor && <button type="button" className="min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-60" onClick={() => loadHistory({ cursor: nextCursor, append: true })} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load older revisions"}</button>}
          </div>
          {selected && <div className="min-w-0 space-y-4 border-t border-slate-200 pt-4 lg:border-l lg:border-t-0 lg:pl-5">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Historical revision · read-only</p><p className="mt-1">Inspecting this snapshot does not change the editable draft.</p></div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold text-slate-500">Category</dt><dd>{category?.labelEn || selected.categoryId}</dd></div>
              <div><dt className="font-semibold text-slate-500">Display order</dt><dd>{selected.displayOrder}</dd></div>
              <div><dt className="font-semibold text-slate-500">Source reference</dt><dd className="break-words">{selected.sourceReference || "Not provided"}</dd></div>
              <div><dt className="font-semibold text-slate-500">Action and actor</dt><dd>{selected.action || "Revision"} · {actorLabel(selected)}</dd></div>
            </dl>
            <DevotionalArabicPreview headingEn={selected.headingEn} headingKn={selected.headingKn} textArabic={selected.textArabic} headingId={`historical-revision-${selected.revisionId}`} label="Historical preview" title="Historical reader-facing content" statusLabel="Read-only snapshot" />
            {selectedLabels.length > 0 && <p className="text-sm font-semibold text-emerald-800">{selectedLabels.join(" · ")}</p>}
          </div>}
        </div>}
      </div>}
    </section>
  );
}
