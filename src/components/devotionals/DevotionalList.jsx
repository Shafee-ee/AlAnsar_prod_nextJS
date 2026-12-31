import DevotionalStatusBadge from "./DevotionalStatusBadge";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";

function formatDate(value) {
  if (!value) return "—";
  const date = value?._seconds ? new Date(value._seconds * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function deletionCandidate(entry) {
  return ["draft", "archived"].includes(entry.status)
    && !entry.publishedRevision && !entry.publishedAt && !entry.publishedBy
    && !entry.unpublishedAt && !entry.unpublishedBy;
}

export default function DevotionalList({ entries, categoryLabel, user, role, returnTo = "/admin/devotionals", onDeleted }) {
  const router = useRouter();
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const canDelete = role === "admin" || role === "superadmin";

  async function permanentlyDelete(contentIds) {
    if (!canDelete || !contentIds.length || busy) return;
    const targetLabel = contentIds.length === 1 ? "this entry" : `${contentIds.length} selected entries`;
    if (!window.confirm(`Permanently delete ${targetLabel}? This cannot be undone. Only never-published drafts or archived entries without release references are eligible.`)) return;
    setBusy(true); setNotice("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/permanent-delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentIds }) }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok && !body.deleted) throw new Error(body?.error?.message || `${body.deleted || 0} deleted; ${body.failed || contentIds.length} blocked or failed.`);
      setNotice(`${body.deleted} deleted; ${body.failed} blocked or failed.`);
      setSelected([]);
      if (body.deleted) onDeleted?.();
    } catch (error) { setNotice(error.message || "Permanent deletion failed."); }
    finally { setBusy(false); }
  }

  async function bulkRemove() {
    const targets = entries.filter((entry) => selected.includes(entry.contentId));
    if (!targets.length || !window.confirm(`Archive ${targets.length} selected entries? Published entries will be removed from the active library one at a time. Each result is recorded.`)) return;
    setBusy(true); setNotice("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/bulk-remove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entries: targets.map((entry) => ({ contentId: entry.contentId, expectedContentRevision: entry.contentRevision })) }) }, user);
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message || "Bulk removal failed.");
      const failures = (body.results || []).filter((result) => result.status === "failed");
      setNotice(`${body.archived} removed; ${body.failed} failed.${failures.length ? ` ${failures.map((item) => `${item.contentId}: ${item.message || item.code}`).join("; ")}` : ""}`);
      setSelected([]);
      if (body.archived) onDeleted?.();
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  async function retryRemoval(entry) {
    if (busy || entry.publicationState !== "removal_pending") return;
    setBusy(true); setNotice("");
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${encodeURIComponent(entry.contentId)}/publication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_removal", operationId: `admin-retry-${crypto.randomUUID()}` }),
      }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error?.message || "Removal retry failed.");
      setNotice(`Removed ${entry.contentId} from the active library.`);
      onDeleted?.();
    } catch (error) { setNotice(`${entry.contentId}: ${error.message || "Removal retry failed."}`); }
    finally { setBusy(false); }
  }

  function openEntry(event, contentId) {
    if (event.target.closest("a,button,input,select,textarea")) return;
    router.push(`/admin/devotionals/${contentId}?returnTo=${encodeURIComponent(returnTo)}`);
  }

  function openEntryWithKeyboard(event, contentId) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    router.push(`/admin/devotionals/${contentId}?returnTo=${encodeURIComponent(returnTo)}`);
  }

  return (
    <div className="overflow-x-auto rounded-xl bg-white shadow-sm">{selected.length > 0 && <div className="flex flex-wrap items-center gap-3 border-b p-3"><span>{selected.length} selected</span><button type="button" onClick={bulkRemove} disabled={busy} className="min-h-10 rounded-lg bg-red-700 px-4 font-semibold text-white disabled:opacity-50">{busy ? "Removing…" : "Remove selected from library"}</button>{canDelete && <button type="button" onClick={() => permanentlyDelete(selected)} disabled={busy} className="min-h-10 rounded-lg border border-red-300 px-4 font-semibold text-red-800 disabled:opacity-50">{busy ? "Deleting…" : "Permanently delete selected"}</button>}<button type="button" onClick={() => setSelected([])} className="min-h-10 rounded-lg border px-3">Clear selection</button>{notice && <span role="status">{notice}</span>}</div>}
      <table className="min-w-full text-left text-sm">
        <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
          <tr>
            <th className="px-4 py-3"><span className="sr-only">Select</span></th>
            <th className="px-4 py-3">Headings</th>
            <th className="px-4 py-3">Category</th>
            <th className="px-4 py-3">Order</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Last updated</th>
            {canDelete && <th className="px-4 py-3">Permanent deletion</th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {entries.map((entry) => (
            <tr
              key={entry.contentId}
              className="align-top cursor-pointer transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-slate-500"
              role="link"
              tabIndex={0}
              aria-label={`Open devotional ${entry.headingEn || "entry"}`}
              onClick={(event) => openEntry(event, entry.contentId)}
              onKeyDown={(event) => openEntryWithKeyboard(event, entry.contentId)}
            >
              <td className="px-4 py-4">{canDelete && deletionCandidate(entry) && <input type="checkbox" aria-label={`Select ${entry.headingEn}`} checked={selected.includes(entry.contentId)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, entry.contentId] : current.filter((id) => id !== entry.contentId))} onClick={(event) => event.stopPropagation()} />}</td>
              <td className="max-w-md px-4 py-4">
                <Link className="font-semibold text-gray-900 hover:underline" href={`/admin/devotionals/${entry.contentId}?returnTo=${encodeURIComponent(returnTo)}`}>{entry.headingEn || "Untitled English heading"}</Link>
                <div className="mt-1 text-gray-700" lang="kn">{entry.headingKn || "—"}</div>
              </td>
              <td className="whitespace-nowrap px-4 py-4">{categoryLabel(entry.categoryId)}</td>
              <td className="px-4 py-4">{entry.displayOrder ?? "—"}</td>
              <td className="px-4 py-4"><DevotionalStatusBadge state={entry.publicationState} />{entry.publicationState === "removal_pending" && <button type="button" disabled={busy} onClick={(event) => { event.stopPropagation(); retryRemoval(entry); }} className="mt-2 block min-h-9 rounded-lg border border-orange-300 px-3 text-xs font-semibold text-orange-900 disabled:opacity-50">{busy ? "Retrying…" : "Retry removal"}</button>}</td>
              <td className="whitespace-nowrap px-4 py-4 text-gray-600">{formatDate(entry.updatedAt)}</td>
              {canDelete && <td className="px-4 py-4">{deletionCandidate(entry) && <button type="button" disabled={busy} onClick={(event) => { event.stopPropagation(); permanentlyDelete([entry.contentId]); }} className="min-h-9 rounded-lg border border-red-300 px-3 text-xs font-semibold text-red-800 disabled:opacity-50">Delete permanently</button>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {notice && selected.length === 0 && <p role="status" className="border-t p-3 text-sm">{notice}</p>}
    </div>
  );
}
