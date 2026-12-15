"use client";

import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEVOTIONAL_CATEGORIES } from "@/lib/devotionalCategories";
import DevotionalArabicPreview from "@/components/devotionals/DevotionalArabicPreview";
import DevotionalRevisionHistory from "@/components/devotionals/DevotionalRevisionHistory";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

const EMPTY_FORM = Object.freeze({
  categoryId: "",
  headingEn: "",
  headingKn: "",
  textArabic: "",
  displayOrder: "",
  sourceReference: "",
});

function responseError(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

function formFromEntry(entry) {
  return {
    categoryId: entry.categoryId || "",
    headingEn: entry.headingEn || "",
    headingKn: entry.headingKn || "",
    textArabic: entry.textArabic || "",
    displayOrder: entry.displayOrder === undefined ? "" : String(entry.displayOrder),
    sourceReference: entry.sourceReference || "",
  };
}

function sameForm(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export default function DevotionalEditor({ contentId = null, initialCategoryId = "" }) {
  const { authReady, isAdmin, user } = useAuth();
  const router = useRouter();
  const isEdit = Boolean(contentId);
  const [form, setForm] = useState({ ...EMPTY_FORM, categoryId: initialCategoryId });
  const [savedForm, setSavedForm] = useState(null);
  const [contentRevision, setContentRevision] = useState(null);
  const [approvedRevision, setApprovedRevision] = useState(null);
  const [categories, setCategories] = useState([]);
  const [initialized, setInitialized] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);
  const [conflict, setConflict] = useState(null);
  const [entryStatus, setEntryStatus] = useState(null);
  const [publicationState, setPublicationState] = useState(null);
  const [approvalState, setApprovalState] = useState(null);
  const [confirmation, setConfirmation] = useState(null);

  const allCategories = useMemo(() => {
    const fromApi = new Map(categories.filter(Boolean).map((category) => [category.categoryId || category.id, category]));
    return DEVOTIONAL_CATEGORIES.map((fallback) => ({ ...fallback, ...(fromApi.get(fallback.id) || {}) }));
  }, [categories]);

  const loadCategories = useCallback(async () => {
    const response = await authenticatedFetch("/api/admin/devotionals/categories", {}, user);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(responseError(body, "Unable to load devotional categories."));
    setCategories(body.categories || []);
    setInitialized(Boolean(body.initialized));
  }, [user]);

  const loadEntry = useCallback(async () => {
    if (!contentId) return;
    const response = await authenticatedFetch(`/api/admin/devotionals/${contentId}`, {}, user);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(responseError(body, "Unable to load devotional entry."));
    const nextForm = formFromEntry(body);
    setForm(nextForm);
    setSavedForm(nextForm);
    setContentRevision(body.contentRevision);
    setApprovedRevision(body.publishedRevision || null);
    setEntryStatus(body.status || null);
    setPublicationState(body.publicationState || null);
    setApprovalState(null);
  }, [contentId, user]);

  useEffect(() => {
    if (!authReady || !isAdmin || !user) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([loadCategories(), loadEntry()])
      .catch((loadError) => {
        if (active) setError(loadError.message || "Unable to load devotional editor.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [authReady, isAdmin, user, loadCategories, loadEntry]);

  const dirty = savedForm !== null && !sameForm(form, savedForm)
    || !isEdit && savedForm === null && !sameForm(form, { ...EMPTY_FORM, categoryId: initialCategoryId });

  useEffect(() => {
    if (!dirty) return undefined;
    const protectUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", protectUnload);
    return () => window.removeEventListener("beforeunload", protectUnload);
  }, [dirty]);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors([]);
    setError("");
    setConflict(null);
  }

  function validate() {
    const errors = [];
    if (!form.categoryId) errors.push("Category is required.");
    if (!form.headingEn.trim()) errors.push("English heading is required.");
    if (!form.headingKn.trim()) errors.push("Kannada heading is required.");
    if (!form.textArabic) errors.push("Arabic content is required.");
    const displayOrder = Number(form.displayOrder);
    if (!Number.isInteger(displayOrder) || displayOrder < 1) errors.push("Display order must be a positive integer.");
    setFieldErrors(errors);
    return errors.length === 0;
  }

  async function initializeCategories() {
    setInitializing(true);
    setError("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/categories/initialize", { method: "POST" }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(responseError(body, "Unable to initialize categories."));
      await loadCategories();
    } catch (initError) {
      setError(initError.message || "Unable to initialize categories.");
    } finally {
      setInitializing(false);
    }
  }

  async function reloadCurrentEntry() {
    setConflict(null);
    setError("");
    try {
      await loadEntry();
      toast.success("Current entry reloaded. Your unsaved changes were discarded.");
    } catch (loadError) {
      setError(loadError.message || "Unable to reload the current entry.");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving || !validate() || (isEdit && !contentRevision)) return;
    setSaving(true);
    setError("");
    setConflict(null);
    const body = {
      categoryId: form.categoryId,
      headingEn: form.headingEn,
      headingKn: form.headingKn,
      textArabic: form.textArabic,
      displayOrder: Number(form.displayOrder),
      sourceReference: form.sourceReference,
    };
    if (isEdit) body.expectedContentRevision = contentRevision;
    try {
      const response = await authenticatedFetch(
        isEdit ? `/api/admin/devotionals/${contentId}` : "/api/admin/devotionals",
        { method: isEdit ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        user,
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const nextError = new Error(responseError(result, "Unable to save devotional entry."));
        nextError.status = response.status;
        nextError.code = result?.error?.code;
        nextError.details = result?.error?.details;
        throw nextError;
      }
      toast.success(isEdit ? "Draft changes saved." : "Draft created.");
      router.push("/admin/devotionals");
    } catch (saveError) {
      if (saveError.code === "STALE_REVISION" || saveError.status === 409) {
        setConflict(saveError.details || {});
        setError("This entry changed in another session. Your changes were not saved.");
      } else if (saveError.status === 401) {
        setError("Your session has expired. Sign in again to continue.");
      } else if (saveError.status === 403) {
        setError("You are not authorized to edit devotional content.");
      } else {
        setError(saveError.message || "Unable to save devotional entry.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function submitApproval() {
    setApproving(true);
    setError("");
    setConflict(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${contentId}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", expectedContentRevision: contentRevision }),
      }, user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const approvalError = new Error(responseError(result, "Unable to approve this saved revision."));
        approvalError.status = response.status;
        approvalError.code = result?.error?.code;
        approvalError.details = result?.error?.details;
        throw approvalError;
      }
      const approvedEntry = result.entry;
      setContentRevision(approvedEntry.contentRevision);
      setApprovedRevision(approvedEntry.publishedRevision || null);
      setEntryStatus(approvedEntry.status || null);
      setPublicationState("approved_awaiting_release");
      setApprovalState("awaiting-release");
      toast.success("Revision approved — awaiting release.");
    } catch (approvalError) {
      if (approvalError.code === "STALE_REVISION" || approvalError.status === 409) {
        setConflict(approvalError.details || {});
        setError("This entry changed in another session. Your approval was not applied.");
      } else if (approvalError.status === 401) {
        setError("Your session has expired. Sign in again to continue.");
      } else if (approvalError.status === 403) {
        setError("You are not authorized to approve devotional content.");
      } else {
        setError(approvalError.message || "Unable to approve this saved revision.");
      }
    } finally {
      setApproving(false);
      setConfirmation(null);
    }
  }

  function approveForPublication() {
    const alreadyApproved = contentRevision === approvedRevision && entryStatus !== "unpublished";
    if (!isEdit || dirty || approving || lifecycleAction || saving || !contentRevision || alreadyApproved) return;
    setConfirmation({
      action: "approve",
      title: "Approve this saved revision for publication?",
      message: "It will become publicly available only after a new library release is activated.",
      confirmLabel: "Approve for publication",
      confirmClassName: "inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50",
      busyLabel: "Approving…",
    });
  }

  async function submitLifecycleAction(action) {
    setLifecycleAction(action);
    setError("");
    setConflict(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${contentId}/lifecycle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedContentRevision: contentRevision }),
      }, user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const lifecycleError = new Error(responseError(result, `Unable to ${action} this entry.`));
        lifecycleError.status = response.status;
        lifecycleError.code = result?.error?.code;
        lifecycleError.details = result?.error?.details;
        throw lifecycleError;
      }
      const nextEntry = result.entry;
      setContentRevision(nextEntry.contentRevision);
      setApprovedRevision(nextEntry.publishedRevision || null);
      setEntryStatus(nextEntry.status || null);
      setPublicationState(action === "unpublish" ? "unpublished" : action === "archive" ? "archived" : "draft");
      setApprovalState(null);
      toast.success(action === "unpublish" ? "Entry unpublished — awaiting release." : action === "archive" ? "Entry archived." : "Entry restored to draft.");
    } catch (lifecycleError) {
      if (lifecycleError.code === "STALE_REVISION" || lifecycleError.status === 409) {
        setConflict(lifecycleError.details || {});
        setError("This entry changed in another session. Your lifecycle action was not applied.");
      } else if (lifecycleError.status === 401) {
        setError("Your session has expired. Sign in again to continue.");
      } else if (lifecycleError.status === 403) {
        setError("You are not authorized to change this devotional lifecycle state.");
      } else {
        setError(lifecycleError.message || `Unable to ${action} this entry.`);
      }
    } finally {
      setLifecycleAction(null);
      setConfirmation(null);
    }
  }

  function runLifecycleAction(action) {
    const allowed = action === "unpublish" ? entryStatus === "published"
      : action === "archive" ? ["draft", "published", "unpublished"].includes(entryStatus)
        : action === "restore" ? entryStatus === "archived" : false;
    if (!isEdit || !allowed || dirty || approving || lifecycleAction || saving || !contentRevision) return;
    const confirmations = {
      unpublish: "Removing approval will not immediately remove content from an already active public release. A new library release must be activated before the change is public.",
      archive: "Archival is recoverable and does not permanently delete the content or its revision history. It will not be included in future library releases, but an already active public release remains unchanged until a new release is activated.",
      restore: "An already active public release remains unchanged, approval will be cleared, and fresh approval will be required before any future release.",
    };
    const actionDetails = {
      unpublish: {
        title: "Unpublish this entry?",
        message: confirmations.unpublish,
        confirmLabel: "Unpublish",
        confirmClassName: "inline-flex min-h-11 items-center justify-center rounded-lg border border-orange-300 px-4 py-2 text-sm font-semibold text-orange-900 disabled:opacity-50",
        busyLabel: "Unpublishing…",
      },
      archive: {
        title: "Archive this entry?",
        message: confirmations.archive,
        confirmLabel: "Archive",
        confirmClassName: "inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-400 px-4 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50",
        busyLabel: "Archiving…",
      },
      restore: {
        title: "Restore this archived entry to draft?",
        message: confirmations.restore,
        confirmLabel: "Restore to draft",
        confirmClassName: "inline-flex min-h-11 items-center justify-center rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-900 disabled:opacity-50",
        busyLabel: "Restoring…",
      },
    };
    setConfirmation({ action, ...actionDetails[action] });
  }

  function cancel() {
    if (dirty && !window.confirm("Discard unsaved devotional changes?")) return;
    router.push("/admin/devotionals");
  }

  if (!authReady || !isAdmin) return null;
  if (loading) return <div className="rounded-xl bg-white p-6 text-gray-600 shadow-sm" role="status">Loading devotional editor…</div>;

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      {confirmation && <ConfirmationDialog
        question={confirmation}
        onCancel={() => { if (!approving && !lifecycleAction) setConfirmation(null); }}
        onConfirm={() => confirmation.action === "approve" ? submitApproval() : submitLifecycleAction(confirmation.action)}
        confirmClassName={confirmation.confirmClassName}
        confirmDisabled={Boolean(approving || lifecycleAction)}
        cancelDisabled={Boolean(approving || lifecycleAction)}
        busyLabel={confirmation.busyLabel}
      />}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{isEdit ? "Edit devotional draft" : "Add devotional entry"}</h1>
        <p className="mt-2 text-gray-600">Save changes as a draft. Editing never publishes or activates a public release.</p>
        {isEdit && <p className="mt-1 text-xs text-gray-500">Permanent content ID: {contentId}</p>}
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><p>{error}</p>{conflict && <button type="button" className="mt-3 min-h-11 rounded-lg border border-red-700 px-4 font-semibold" onClick={reloadCurrentEntry}>Reload current entry</button>}</div>}
      {!error && fieldErrors.length > 0 && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><ul className="list-disc pl-5">{fieldErrors.map((message) => <li key={message}>{message}</li>)}</ul></div>}

      {initialized === false && <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 text-blue-900"><h2 className="text-lg font-semibold">Categories require initialization</h2><p className="mt-1">Initialize the approved categories before creating or editing devotional content.</p><button type="button" className="mt-4 min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60" onClick={initializeCategories} disabled={initializing}>{initializing ? "Initializing…" : "Initialize categories"}</button></div>}

      {initialized === true && <form className="space-y-5 rounded-xl bg-white p-6 shadow-sm" onSubmit={handleSubmit} noValidate>
        {isEdit && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Publication approval">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Publication approval</p>
              <p className="mt-1 font-semibold text-slate-900">{approvalState === "awaiting-release" ? "Approved — awaiting release" : publicationState === "approved_awaiting_release" ? "Approved — awaiting release" : publicationState === "current" ? "Published" : publicationState === "unapproved_changes" ? "Published with unapproved changes" : publicationState === "unpublished" ? "Unpublished" : publicationState === "archived" ? "Archived" : entryStatus === "published" ? "Published" : entryStatus === "unpublished" ? "Unpublished" : entryStatus === "archived" ? "Archived" : "Draft"}</p>
              <p className="mt-1 text-sm text-slate-600">Saved revision: <span className="font-mono text-xs">{contentRevision || "Unavailable"}</span></p>
              <p className="text-sm text-slate-600">Approved revision: <span className="font-mono text-xs">{approvedRevision || "None"}</span></p>
              {entryStatus === "published" && contentRevision !== approvedRevision && <p className="mt-2 text-sm text-amber-800">The existing approved public version remains unchanged until this saved revision is approved and a new library release is activated.</p>}
              {approvalState === "awaiting-release" && <p className="mt-2 text-sm text-blue-800">Approval does not immediately make content publicly available. A separate library release must be activated.</p>}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" onClick={approveForPublication} disabled={dirty || approving || lifecycleAction || saving || !contentRevision || (contentRevision === approvedRevision && entryStatus !== "unpublished")} title={dirty ? "Save the draft before approving it." : undefined}>{approving ? "Approving…" : "Approve for publication"}</button>
              {entryStatus === "published" && <button type="button" className="min-h-11 rounded-lg border border-orange-300 px-4 font-semibold text-orange-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("unpublish")} disabled={dirty || approving || lifecycleAction || saving} title={dirty ? "Save the draft before changing lifecycle state." : undefined}>{lifecycleAction === "unpublish" ? "Unpublishing…" : "Unpublish"}</button>}
              {["draft", "published", "unpublished"].includes(entryStatus) && <button type="button" className="min-h-11 rounded-lg border border-gray-400 px-4 font-semibold text-gray-800 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("archive")} disabled={dirty || approving || lifecycleAction || saving} title={dirty ? "Save the draft before changing lifecycle state." : undefined}>{lifecycleAction === "archive" ? "Archiving…" : "Archive"}</button>}
              {entryStatus === "archived" && <button type="button" className="min-h-11 rounded-lg border border-blue-300 px-4 font-semibold text-blue-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("restore")} disabled={dirty || approving || lifecycleAction || saving} title={dirty ? "Save the draft before changing lifecycle state." : undefined}>{lifecycleAction === "restore" ? "Restoring…" : "Restore to draft"}</button>}
            </div>
          </div>
        </div>}
        <label className="block text-sm font-medium text-gray-700">Category<select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={form.categoryId} onChange={(event) => updateField("categoryId", event.target.value)} required><option value="">Select category</option>{allCategories.map((category) => <option key={category.id} value={category.id}>{category.labelEn} · {category.labelKn}</option>)}</select></label>
        <div className="grid gap-5 md:grid-cols-2"><label className="block text-sm font-medium text-gray-700">English heading<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={form.headingEn} onChange={(event) => updateField("headingEn", event.target.value)} required /></label><label className="block text-sm font-medium text-gray-700">Kannada heading<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" lang="kn" value={form.headingKn} onChange={(event) => updateField("headingKn", event.target.value)} required /></label></div>
        <label className="block text-sm font-medium text-gray-700">Arabic content<textarea className="mt-1 min-h-64 w-full rounded-lg border border-gray-300 px-3 py-3 text-xl leading-loose" dir="rtl" lang="ar" spellCheck="false" value={form.textArabic} onChange={(event) => updateField("textArabic", event.target.value)} required /></label>
        <DevotionalArabicPreview headingEn={form.headingEn} headingKn={form.headingKn} textArabic={form.textArabic} />
        <div className="grid gap-5 md:grid-cols-2"><label className="block text-sm font-medium text-gray-700">Display order<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" type="number" min="1" step="1" value={form.displayOrder} onChange={(event) => updateField("displayOrder", event.target.value)} required /></label><label className="block text-sm font-medium text-gray-700">Source reference <span className="font-normal text-gray-500">(optional)</span><input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={form.sourceReference} onChange={(event) => updateField("sourceReference", event.target.value)} /></label></div>
        <div className="flex flex-wrap gap-3 border-t pt-5"><button type="submit" className="min-h-11 rounded-lg bg-gray-900 px-5 font-semibold text-white disabled:opacity-60" disabled={saving || approving || lifecycleAction}>{saving ? "Saving draft…" : "Save draft"}</button><button type="button" className="min-h-11 rounded-lg border border-gray-300 px-5 font-semibold text-gray-700" onClick={cancel} disabled={saving || approving || lifecycleAction}>Cancel</button></div>
      </form>}
      {isEdit && <DevotionalRevisionHistory contentId={contentId} currentRevision={contentRevision} approvedRevision={approvedRevision} categories={allCategories} user={user} />}
    </section>
  );
}
