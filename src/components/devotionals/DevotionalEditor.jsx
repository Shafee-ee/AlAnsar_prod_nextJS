"use client";

import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "@/lib/devotionalCategories";
import { describeDevotionalPdfDraftError } from "@/lib/devotionalPdfMultiSave";
import DevotionalPdfImport from "@/components/devotionals/DevotionalPdfImport";
import DevotionalOriginalPdf from "@/components/devotionals/DevotionalOriginalPdf";
import DevotionalArabicPreview from "@/components/devotionals/DevotionalArabicPreview";
import DevotionalRevisionHistory from "@/components/devotionals/DevotionalRevisionHistory";
import MoulidStructuredEditor from "@/components/devotionals/MoulidStructuredEditor";
import { parseMoulidPaste, parseMoulidText } from "@/lib/devotionalStructure";
import RichTextEditor from "@/components/rich-text/RichTextEditor";
import { devotionalAdminSaveDestination } from "@/lib/devotionalAdminNavigation";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

const isStructuredMoulidCategory = (categoryId, blocks) => ["moulid", "qasida-baith", "aurad", "rathib-mala"].includes(categoryId) || categoryId === "adkar" && Boolean(blocks);

const EMPTY_FORM = Object.freeze({
  categoryId: "",
  topicId: "",
  topicLabelEn: "",
  topicLabelKn: "",
  headingEn: "",
  headingKn: "",
  textArabic: "",
  textEnglish: "",
  textKannada: "",
  richTextArabic: undefined,
  richTextEnglish: undefined,
  richTextKannada: undefined,
  moulidBlocks: undefined,
  displayOrder: "",
  sourceReference: "",
});

function responseError(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

function formFromEntry(entry) {
  return {
    categoryId: entry.categoryId || "",
    topicId: entry.topicId || "",
    topicLabelEn: entry.topicLabelEn || "",
    topicLabelKn: entry.topicLabelKn || "",
    headingEn: entry.headingEn || "",
    headingKn: entry.headingKn || "",
    textArabic: entry.textArabic || "",
    textEnglish: entry.textEnglish || "",
    textKannada: entry.textKannada || "",
    richTextArabic: entry.richTextArabic,
    richTextEnglish: entry.richTextEnglish,
    richTextKannada: entry.richTextKannada,
    moulidBlocks: entry.moulidBlocks,
    displayOrder: entry.displayOrder === undefined ? "" : String(entry.displayOrder),
    sourceReference: entry.sourceReference || "",
  };
}

function sameForm(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function newOperationId() {
  return `devotional-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function DevotionalEditor({ contentId = null, initialCategoryId = "", returnTo = "/admin/devotionals" }) {
  const { authReady, isDevotionalEditor, user } = useAuth();
  const router = useRouter();
  const [createdTarget, setCreatedTarget] = useState(null);
  const activeContentId = contentId || createdTarget?.contentId || null;
  const isEdit = Boolean(activeContentId);
  const safeReturnTo = typeof returnTo === "string" && returnTo.startsWith("/admin/devotionals?") ? returnTo : "/admin/devotionals";
  const [form, setForm] = useState({ ...EMPTY_FORM, categoryId: initialCategoryId });
  const [savedForm, setSavedForm] = useState(null);
  const [contentRevision, setContentRevision] = useState(null);
  const [approvedRevision, setApprovedRevision] = useState(null);
  const [categories, setCategories] = useState([]);
  const [topics, setTopics] = useState([]);
  const [topicDraft, setTopicDraft] = useState(null);
  const [topicBusy, setTopicBusy] = useState(false);
  const [pendingTopicPublication, setPendingTopicPublication] = useState(null);
  const [initialized, setInitialized] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initializing, setInitializing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [pdfImportReviewRequired, setPdfImportReviewRequired] = useState(false);
  const [pdfImportReviewed, setPdfImportReviewed] = useState(false);
  const [pdfMultiMode, setPdfMultiMode] = useState(false);
  const [lifecycleAction, setLifecycleAction] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);
  const [conflict, setConflict] = useState(null);
  const [entryStatus, setEntryStatus] = useState(null);
  const [publicationState, setPublicationState] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [displayOrderTouched, setDisplayOrderTouched] = useState(Boolean(contentId));
  const [sourceMetadata, setSourceMetadata] = useState(null);
  const [existingEntries, setExistingEntries] = useState([]);
  const pdfBatchesRef = useRef(new Map());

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
    const topicResponse = await authenticatedFetch("/api/admin/devotionals/topics", {}, user);
    const topicBody = await topicResponse.json().catch(() => ({}));
    if (topicResponse.ok) setTopics(topicBody.topics || []);
  }, [user]);

  useEffect(() => {
    if (!isDevotionalEditor || isEdit) return;
    let active = true;
    async function loadExistingEntries() {
      const all = [];
      let cursor = "";
      do {
        const query = new URLSearchParams({ pageSize: "100" });
        if (cursor) query.set("cursor", cursor);
        const response = await authenticatedFetch(`/api/admin/devotionals?${query}`, {}, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(responseError(body, "Unable to check the existing library for duplicates."));
        all.push(...(body.entries || []));
        cursor = body.nextCursor || "";
      } while (cursor && active);
      if (active) setExistingEntries(all);
    }
    void loadExistingEntries().catch((caught) => { if (active) setError(caught.message); });
    return () => { active = false; };
  }, [isDevotionalEditor, isEdit, user]);

  const loadEntry = useCallback(async () => {
    if (!contentId) return;
    const response = await authenticatedFetch(`/api/admin/devotionals/${contentId}`, {}, user);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(responseError(body, "Unable to load devotional entry."));
    const nextForm = formFromEntry(body);
    setForm(nextForm);
    setSourceMetadata(body.sourceMetadata || null);
    setSavedForm(nextForm);
    setContentRevision(body.contentRevision);
    setApprovedRevision(body.publishedRevision || null);
    setEntryStatus(body.status || null);
    setPublicationState(body.publicationState || null);
  }, [contentId, user]);

  async function saveManyPdfEntries({ file, entries }) {
    const batchKey = `${file.name}:${file.size}:${file.lastModified}`;
    let batch = pdfBatchesRef.current.get(batchKey);
    if (!batch) {
      batch = { sourceId: `pdf_${crypto.randomUUID()}` };
      pdfBatchesRef.current.set(batchKey, batch);
    }
    const saved = [];
    const failed = [];
    for (const [itemIndex, item] of entries.entries()) {
      if (item.saved) continue;
      const topic = topics.find((candidate) => candidate.topicId === item.topicId);
      const existingMax = Math.max(0, ...existingEntries.filter((entry) => entry.categoryId === item.categoryId).map((entry) => Number(entry.displayOrder) || 0));
      const priorBatchCount = entries.slice(0, itemIndex).filter((entry) => entry.categoryId === item.categoryId).length;
      const nextOrder = existingMax + priorBatchCount + 1;
      const source = {
        source: "pdf-import",
        sourceId: batch.sourceId,
        sourcePdfName: file.name,
        sourcePage: item.pageNumber,
        itemId: item.itemId,
      };
      try {
        const response = await authenticatedFetch("/api/admin/devotionals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contentId: item.contentId,
            categoryId: item.categoryId,
            topicId: item.topicId || null,
            topicLabelEn: topic?.labelEn || null,
            topicLabelKn: topic?.labelKn || null,
            headingEn: item.headingEn.trim(),
            headingKn: item.headingKn.trim(),
            textArabic: item.textArabic,
            displayOrder: nextOrder,
            sourceReference: `PDF: ${file.name} · page ${item.pageNumber}`,
            sourceMetadata: source,
          }),
        }, user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          const failure = new Error(responseError(body, "Draft save failed."));
          failure.code = body?.error?.code;
          throw failure;
        }
        saved.push({ itemId: item.itemId, headingEn: item.headingEn, contentId: body.contentId, alreadyImported: body.alreadyImported === true });
      } catch (caught) {
        failed.push({ itemId: item.itemId, headingEn: item.headingEn, message: describeDevotionalPdfDraftError(caught) });
      }
    }
    return { saved, failed };
  }

  useEffect(() => {
    if (!authReady || !isDevotionalEditor || !user) return undefined;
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
  }, [authReady, isDevotionalEditor, user, loadCategories, loadEntry]);

  useEffect(() => {
    if (!authReady || !isDevotionalEditor || !user || !form.categoryId || displayOrderTouched) return undefined;
    let active = true;
    authenticatedFetch(`/api/admin/devotionals/next-order?categoryId=${encodeURIComponent(form.categoryId)}`, {}, user)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(responseError(body, "Unable to suggest display order."));
        if (active && Number.isInteger(body.displayOrder) && body.displayOrder > 0) {
          setForm((current) => ({ ...current, displayOrder: String(body.displayOrder) }));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [authReady, displayOrderTouched, form.categoryId, isDevotionalEditor, user]);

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
    if (field === "displayOrder") setDisplayOrderTouched(true);
    if (field === "categoryId") setDisplayOrderTouched(false);
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors([]);
    setError("");
    setConflict(null);
  }

  function updateRichField(textField, richField, result) {
    setForm((current) => ({ ...current, [textField]: result.text, [richField]: result.document }));
    setFieldErrors([]);
    setError("");
    setConflict(null);
  }

  async function createInlineTopic() {
    if (!topicDraft || topicBusy) return;
    if (!form.categoryId) { setError("Select a category before adding a topic."); return; }
    if (!topicDraft.labelEn.trim() || !topicDraft.labelKn.trim()) { setError("Enter the topic name in English and Kannada."); return; }
    setTopicBusy(true);
    setError("");
    const base = topicDraft.labelEn.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `topic-${Date.now()}`;
    let topicId = base;
    let suffix = 2;
    while (topics.some((item) => item.topicId === topicId)) topicId = `${base}-${suffix++}`;
    const topicCategoryId = canonicalDevotionalCategoryId(form.categoryId);
    const displayOrder = Math.max(0, ...topics.filter((item) => canonicalDevotionalCategoryId(item.categoryId) === topicCategoryId).map((item) => Number(item.displayOrder) || 0)) + 1;
    const topic = { topicId, categoryId: topicCategoryId, labelEn: topicDraft.labelEn.trim(), labelKn: topicDraft.labelKn.trim(), displayOrder };
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/topics", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...topic, operationId: newOperationId() }) }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (Number.isSafeInteger(body?.error?.details?.topicRevision)) {
          setTopics((current) => [...current.filter((item) => item.topicId !== topicId), { ...topic, topicRevision: body.error.details.topicRevision, active: true, pendingPublication: true }]);
          setForm((current) => ({ ...current, topicId, topicLabelEn: topic.labelEn, topicLabelKn: topic.labelKn }));
          setTopicDraft(null);
          setPendingTopicPublication({ topicId, topicRevision: body.error.details.topicRevision });
        }
        throw new Error(responseError(body, "Unable to save topic."));
      }
      setTopics((current) => [...current.filter((item) => item.topicId !== topicId), { ...topic, topicRevision: body.topicRevision || 1, active: true }]);
      setForm((current) => ({ ...current, topicId, topicLabelEn: topic.labelEn, topicLabelKn: topic.labelKn }));
      setTopicDraft(null);
      toast.success("Topic saved and selected.");
    } catch (caught) {
      setError(caught.message || "Unable to save topic.");
    } finally { setTopicBusy(false); }
  }

  async function retryTopicPublication() {
    if (!pendingTopicPublication || topicBusy) return;
    setTopicBusy(true);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(pendingTopicPublication.topicId)}/publication`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topicRevision: pendingTopicPublication.topicRevision, operationId: newOperationId() }) }, user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(responseError(body, "Topic publication is still pending."));
      setPendingTopicPublication(null);
      setTopics((current) => current.map((item) => item.topicId === pendingTopicPublication.topicId ? { ...item, pendingPublication: false, publishedTopicRevision: pendingTopicPublication.topicRevision } : item));
      toast.success("Topic published.");
    } catch (caught) { setError(caught.message || "Topic publication is still pending."); }
    finally { setTopicBusy(false); }
  }

  function validate() {
    const errors = [];
    if (!form.categoryId) errors.push("Category is required.");
    if (!form.headingEn.trim()) errors.push("English heading is required.");
    if (!form.headingKn.trim()) errors.push("Kannada heading is required.");
    if (!form.textArabic.trim()) errors.push("Arabic content is required.");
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
    if (dirty && !window.confirm("Reload the current server version? Unsaved changes in this form will be discarded.")) return;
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
      topicId: form.topicId || null,
      topicLabelEn: form.topicLabelEn || null,
      topicLabelKn: form.topicLabelKn || null,
      headingEn: form.headingEn,
      headingKn: form.headingKn,
      textArabic: form.textArabic,
      textEnglish: form.textEnglish,
      textKannada: form.textKannada,
      richTextArabic: form.richTextArabic,
      richTextEnglish: form.richTextEnglish,
      richTextKannada: form.richTextKannada,
      moulidBlocks: isStructuredMoulidCategory(form.categoryId, form.moulidBlocks) ? (form.moulidBlocks || null) : null,
      displayOrder: Number(form.displayOrder),
      sourceReference: form.sourceReference,
    };
    if (isEdit) body.expectedContentRevision = contentRevision;
    if (!isEdit && sourceMetadata?.source === "pdf-import") {
      body.contentId = sourceMetadata.contentId;
      body.sourceMetadata = sourceMetadata;
    }
    try {
      const response = await authenticatedFetch(
        isEdit ? `/api/admin/devotionals/${activeContentId}` : "/api/admin/devotionals",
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
      if (isEdit) {
        const nextForm = { ...form, displayOrder: String(Number(form.displayOrder)) };
        setSavedForm(nextForm);
        setContentRevision(result.revisionId || contentRevision);
        if (entryStatus === "published" && result.revisionId && result.revisionId !== approvedRevision) setPublicationState("unapproved_changes");
        if (result.entry) {
          setEntryStatus(result.entry.status || entryStatus);
          setApprovedRevision(result.entry.publishedRevision || null);
          setPublicationState(result.entry.status === "published"
            && result.entry.contentRevision !== result.entry.publishedRevision
            ? "unapproved_changes" : result.entry.publicationState || publicationState);
        }
        toast.success("Changes saved.");
      } else {
        setCreatedTarget({ contentId: result.contentId, revisionId: result.revisionId });
        setContentRevision(result.revisionId);
        setSavedForm({ ...form, displayOrder: String(Number(form.displayOrder)) });
        toast.success("Draft saved.");
        router.push(devotionalAdminSaveDestination({ created: true, succeeded: true }));
      }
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

  async function publishEntry(targetContentId, targetRevision, action = "publish") {
    setPublishing(true);
    setError("");
    setConflict(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${targetContentId}/publication`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedContentRevision: targetRevision, operationId: newOperationId() }),
      }, user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const publicationError = new Error(responseError(result, "Unable to complete publication."));
        publicationError.status = response.status;
        publicationError.code = result?.error?.code;
        publicationError.details = result?.error?.details;
        throw publicationError;
      }
      if (result.state !== "active") {
        const publicationError = new Error(result.failureMessage || "The lifecycle changed, but its public release was not activated. Retry removal to finish the update.");
        publicationError.code = result.failureCode || "RELEASE_NOT_ACTIVE";
        throw publicationError;
      }
      const nextEntry = result.entry;
      if (nextEntry) {
        setContentRevision(nextEntry.contentRevision);
        setApprovedRevision(nextEntry.publishedRevision || null);
        setEntryStatus(nextEntry.status || null);
        setPublicationState(action === "publish" ? "current" : action === "archive" || action === "retry_removal" && nextEntry.status === "archived" ? "archived" : "unpublished");
      }
      toast.success(action === "publish" ? "Entry published." : action === "archive" || action === "retry_removal" && nextEntry?.status === "archived" ? "Entry archived and removed from the library." : "Entry unpublished and removed from the library.");
      if (action === "publish") router.push(devotionalAdminSaveDestination({ published: true, succeeded: true, returnTo: safeReturnTo }));
    } catch (publicationError) {
      if (publicationError.code === "STALE_REVISION" || publicationError.code === "TARGET_ENTRY_STALE" || publicationError.status === 409) {
        setConflict(publicationError.details || {});
        setError(publicationError.message || "The library changed during publication. Reload the entry and retry.");
      } else if (publicationError.status === 401) {
        setError("Your session has expired. Sign in again to continue.");
      } else if (publicationError.status === 403) {
        setError("You are not authorized to approve devotional content.");
      } else {
        setError(`${publicationError.message || "Publication failed."} Saved editorial content is retained. Retry Publish after reviewing the entry.`);
      }
      if (!isEdit) toast.error("The draft was saved, but publication did not finish. Your entry remains here so you can review it and retry Publish.");
    } finally {
      setPublishing(false);
      if (action !== "publish") setConfirmation(null);
    }
  }

  async function handlePublish() {
    if (publishing || saving || lifecycleAction || !validate()) return;
    setSaving(true);
    setError("");
    let targetContentId = activeContentId;
    let targetRevision = contentRevision;
    try {
      const body = {
        categoryId: form.categoryId,
        topicId: form.topicId || null,
        topicLabelEn: form.topicLabelEn || null,
        topicLabelKn: form.topicLabelKn || null,
        headingEn: form.headingEn,
        headingKn: form.headingKn,
        textArabic: form.textArabic,
        textEnglish: form.textEnglish,
        textKannada: form.textKannada,
        richTextArabic: form.richTextArabic,
        richTextEnglish: form.richTextEnglish,
        richTextKannada: form.richTextKannada,
        moulidBlocks: isStructuredMoulidCategory(form.categoryId, form.moulidBlocks) ? (form.moulidBlocks || null) : null,
        displayOrder: Number(form.displayOrder),
        sourceReference: form.sourceReference,
      };
      if (!isEdit) {
        const response = await authenticatedFetch("/api/admin/devotionals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }, user);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const failure = new Error(responseError(result, "Unable to save the draft before publication."));
          failure.status = response.status; failure.code = result?.error?.code; failure.details = result?.error?.details;
          throw failure;
        }
        targetContentId = result.contentId;
        targetRevision = result.revisionId;
        setCreatedTarget({ contentId: targetContentId, revisionId: targetRevision });
        setContentRevision(targetRevision);
        setSavedForm({ ...form, displayOrder: String(Number(form.displayOrder)) });
      } else if (dirty) {
        const response = await authenticatedFetch(`/api/admin/devotionals/${activeContentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, expectedContentRevision: contentRevision }),
        }, user);
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const failure = new Error(responseError(result, "Unable to save changes before publication."));
          failure.status = response.status; failure.code = result?.error?.code; failure.details = result?.error?.details;
          throw failure;
        }
        targetRevision = result.revisionId || contentRevision;
        setContentRevision(targetRevision);
        setSavedForm({ ...form, displayOrder: String(Number(form.displayOrder)) });
        if (entryStatus === "published" && targetRevision !== approvedRevision) setPublicationState("unapproved_changes");
      }
      setSaving(false);
      await publishEntry(targetContentId, targetRevision, "publish");
    } catch (saveError) {
      if (saveError.code === "STALE_REVISION" || saveError.status === 409) setConflict(saveError.details || {});
      setError(saveError.message || "Unable to save content before publication.");
      if (!isEdit && targetContentId) toast.error("Draft saved, but publication did not finish. Your entry remains here so you can review it and retry Publish.");
      setSaving(false);
    }
  }

  async function submitLifecycleAction(action) {
    if (action !== "restore") {
      await publishEntry(activeContentId, contentRevision, action);
      return;
    }
    setLifecycleAction(action);
    setError("");
    setConflict(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${activeContentId}/lifecycle`, {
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
      setPublicationState("draft");
      toast.success("Entry restored to draft.");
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
    const recoveringRemoval = publicationState === "removal_pending" && ["archive", "unpublish"].includes(action);
    if (!isEdit || !allowed || (dirty && !recoveringRemoval) || publishing || lifecycleAction || saving || !contentRevision) return;
    const confirmations = {
      unpublish: "This removes only this entry from the active public library. Its editorial history is retained.",
      archive: "This archives and removes only this entry from the active public library. Its editorial history can be restored.",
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
        message: "The entry and its revision history will be restored as a draft. It will not become public until you publish it.",
        confirmLabel: "Restore to draft",
        confirmClassName: "inline-flex min-h-11 items-center justify-center rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-900 disabled:opacity-50",
        busyLabel: "Restoring…",
      },
    };
    setConfirmation({ action, ...actionDetails[action] });
  }

  function cancel() {
    if (dirty && !window.confirm("Discard unsaved devotional changes?")) return;
    router.push(safeReturnTo);
  }

  if (!authReady || !isDevotionalEditor) return null;
  if (loading) return <div className="rounded-xl bg-white p-6 text-gray-600 shadow-sm" role="status">Loading devotional editor…</div>;

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      {confirmation && <ConfirmationDialog
        question={confirmation}
        onCancel={() => { if (!publishing && !lifecycleAction) setConfirmation(null); }}
        onConfirm={() => submitLifecycleAction(confirmation.action)}
        confirmClassName={confirmation.confirmClassName}
        confirmDisabled={Boolean(publishing || lifecycleAction)}
        cancelDisabled={Boolean(publishing || lifecycleAction)}
        busyLabel={confirmation.busyLabel}
      />}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{isEdit ? "Edit devotional entry" : "Add devotional entry"}</h1>
        <p className="mt-2 text-gray-600">Enter content, review the preview, then save it as a draft or publish this entry.</p>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><p>{error}</p>{conflict?.errors?.length > 0 && <ul className="mt-2 list-disc pl-5">{conflict.errors.map((item, index) => <li key={`${item.field || "error"}-${index}`}>{item.message || `${item.field}: invalid value`}</li>)}</ul>}{conflict && <button type="button" className="mt-3 min-h-11 rounded-lg border border-red-700 px-4 font-semibold" onClick={reloadCurrentEntry}>Reload current entry</button>}</div>}
      {!error && fieldErrors.length > 0 && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><ul className="list-disc pl-5">{fieldErrors.map((message) => <li key={message}>{message}</li>)}</ul></div>}

      {initialized === false && <div className="rounded-xl border border-blue-200 bg-blue-50 p-6 text-blue-900"><h2 className="text-lg font-semibold">Categories require initialization</h2><p className="mt-1">Initialize the approved categories before creating or editing devotional content.</p><button type="button" className="mt-4 min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60" onClick={initializeCategories} disabled={initializing}>{initializing ? "Initializing…" : "Initialize categories"}</button></div>}

      {(initialized === true || isEdit) && <form className="space-y-5 rounded-xl bg-white p-6 shadow-sm" onSubmit={handleSubmit} noValidate>
        {!isEdit && <label className="block text-sm font-medium text-gray-700">Category<select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={form.categoryId} onChange={(event) => { updateField("categoryId", event.target.value); setForm((current) => ({ ...current, topicId: "", topicLabelEn: "", topicLabelKn: "", moulidBlocks: undefined })); }} required><option value="">Select category</option>{form.categoryId === "aurad" && <option value="aurad">Adkar · ಅದ್‌ಕಾರ್</option>}{allCategories.map((category) => <option key={category.id} value={category.id}>{category.labelEn} · {category.labelKn}</option>)}</select></label>}
        {!isEdit && <DevotionalPdfImport categoryId={form.categoryId} categories={allCategories} topics={topics} existingEntries={existingEntries} onSaveMany={saveManyPdfEntries} onModeChange={(mode) => setPdfMultiMode(mode === "multiple")} onImport={({ textArabic, headingEn, headingKn, categoryId, topicId, sourceMetadata }) => { setForm((current) => { const nextCategoryId = categoryId || current.categoryId; return { ...current, textArabic, headingEn: headingEn || current.headingEn, headingKn: headingKn || current.headingKn, categoryId: nextCategoryId, topicId: topicId || current.topicId, sourceReference: `PDF: ${sourceMetadata.sourcePdfName}`, moulidBlocks: nextCategoryId === "moulid" ? parseMoulidPaste({ text: textArabic }) : isStructuredMoulidCategory(nextCategoryId, undefined) ? parseMoulidText(textArabic) : undefined }; }); setSourceMetadata(sourceMetadata); setPdfImportReviewRequired(true); setPdfImportReviewed(false); setError(""); setFieldErrors([]); }} />}
        {pdfMultiMode && <p className="rounded-lg border border-indigo-200 bg-white p-3 text-sm text-slate-700">Multiple-entry mode is active. Review and save each selected draft in the importer above.</p>}
        {!pdfMultiMode && <>
        {isEdit && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Publication approval">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Status</p>
              <p className="mt-1 font-semibold text-slate-900">{entryStatus === "archived" ? "Archived" : entryStatus === "published" ? "Published" : "Draft"}</p>
              {publicationState === "unapproved_changes" && <p className="mt-2 text-sm text-amber-800">Saved changes are pending publication. The current public version remains available until Publish completes.</p>}
              {publicationState === "approved_awaiting_release" && <p className="mt-2 text-sm text-amber-800">Publication is pending. Publish this entry again to safely retry.</p>}
              {publicationState === "removal_pending" && <p className="mt-2 text-sm text-amber-800">The entry is still present in the active library until removal finishes. Retry removal to complete this action.</p>}
              {publicationState === "current" && <p className="mt-2 text-sm text-green-800">This entry is active in the public library.</p>}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {publicationState === "removal_pending" && <button type="button" className="min-h-11 rounded-lg border border-orange-300 px-4 font-semibold text-orange-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => publishEntry(activeContentId, contentRevision, "retry_removal")} disabled={publishing || lifecycleAction || saving}>{publishing ? "Removing…" : "Retry removal"}</button>}
              {entryStatus === "published" && <button type="button" className="min-h-11 rounded-lg border border-orange-300 px-4 font-semibold text-orange-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("unpublish")} disabled={dirty || publishing || lifecycleAction || saving} title={dirty ? "Save changes before removing this entry from the library." : undefined}>{lifecycleAction === "unpublish" || publishing ? "Removing…" : "Remove from library"}</button>}
              {["draft", "published", "unpublished"].includes(entryStatus) && <button type="button" className="min-h-11 rounded-lg border border-gray-400 px-4 font-semibold text-gray-800 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("archive")} disabled={dirty && publicationState !== "removal_pending" || publishing || lifecycleAction || saving} title={dirty && publicationState !== "removal_pending" ? "Save changes before archiving." : undefined}>{lifecycleAction === "archive" || publishing ? "Archiving…" : "Archive"}</button>}
              {entryStatus === "archived" && <button type="button" className="min-h-11 rounded-lg border border-blue-300 px-4 font-semibold text-blue-900 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => runLifecycleAction("restore")} disabled={dirty || publishing || lifecycleAction || saving || publicationState === "removal_pending"} title={publicationState === "removal_pending" ? "Finish removing this entry from the active library before restoring it." : dirty ? "Save changes before restoring." : undefined}>{lifecycleAction === "restore" ? "Restoring…" : "Restore to draft"}</button>}
            </div>
          </div>
        </div>}
        {isEdit && <label className="block text-sm font-medium text-gray-700">Category<select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={form.categoryId} onChange={(event) => { updateField("categoryId", event.target.value); setForm((current) => ({ ...current, topicId: "", topicLabelEn: "", topicLabelKn: "" })); }} required><option value="">Select category</option>{form.categoryId === "aurad" && <option value="aurad">Adkar · ಅದ್‌ಕಾರ್</option>}{allCategories.map((category) => <option key={category.id} value={category.id}>{category.labelEn} · {category.labelKn}</option>)}</select></label>}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><div className="flex flex-wrap items-end gap-3"><label className="min-w-56 flex-1 text-sm font-medium text-gray-700">Topic<select className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3" value={form.topicId} onChange={(event) => { const topic = topics.find((item) => item.topicId === event.target.value); setForm((current) => ({ ...current, topicId: topic?.topicId || "", topicLabelEn: topic?.labelEn || "", topicLabelKn: topic?.labelKn || "" })); }}><option value="">No topic</option>{topics.filter((topic) => canonicalDevotionalCategoryId(topic.categoryId) === canonicalDevotionalCategoryId(form.categoryId) && topic.active !== false).map((topic) => <option key={topic.topicId} value={topic.topicId}>{topic.labelEn} · {topic.labelKn}</option>)}</select></label><button type="button" disabled={!form.categoryId} className="min-h-11 rounded-lg border border-blue-300 bg-white px-4 font-semibold text-blue-800 disabled:opacity-50" onClick={() => setTopicDraft(topicDraft || { labelEn: "", labelKn: "" })}>+ Add topic</button></div>{pendingTopicPublication && <button type="button" disabled={topicBusy} onClick={() => void retryTopicPublication()} className="mt-3 min-h-10 rounded-lg border border-amber-400 px-3 text-sm font-semibold text-amber-900">{topicBusy ? "Publishing…" : "Topic saved; retry publication"}</button>}{topicDraft && <div className="mt-3 grid gap-3 rounded-lg border border-blue-200 bg-white p-3 sm:grid-cols-[1fr_1fr_auto]"><label className="text-sm font-medium">Topic name in English<input autoFocus className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={topicDraft.labelEn} onChange={(event) => setTopicDraft((current) => ({ ...current, labelEn: event.target.value }))} /></label><label className="text-sm font-medium">ವಿಷಯದ ಹೆಸರು ಕನ್ನಡದಲ್ಲಿ<input lang="kn" className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={topicDraft.labelKn} onChange={(event) => setTopicDraft((current) => ({ ...current, labelKn: event.target.value }))} /></label><button type="button" disabled={topicBusy || !form.categoryId} onClick={() => void createInlineTopic()} className="min-h-11 self-end rounded-lg bg-blue-700 px-4 font-semibold text-white disabled:opacity-60">{topicBusy ? "Saving…" : "Save topic"}</button></div>}</div>
        <div className="grid gap-5 md:grid-cols-2"><label className="block text-sm font-medium text-gray-700">English heading<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={form.headingEn} onChange={(event) => updateField("headingEn", event.target.value)} required /></label><label className="block text-sm font-medium text-gray-700">Kannada heading<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" lang="kn" value={form.headingKn} onChange={(event) => updateField("headingKn", event.target.value)} required /></label></div>
        {isStructuredMoulidCategory(form.categoryId, form.moulidBlocks) ? <MoulidStructuredEditor textArabic={form.textArabic} moulidBlocks={form.moulidBlocks} onTextArabicChange={(value) => updateField("textArabic", value)} onMoulidBlocksChange={(value) => updateField("moulidBlocks", value)} /> : <RichTextEditor label="Arabic content" value={form.textArabic} document={form.richTextArabic} defaultDirection="rtl" required minHeight="min-h-48" onChange={(result) => updateRichField("textArabic", "richTextArabic", result)} />}
        <div className="grid gap-4 md:grid-cols-2">
          <RichTextEditor label="English translation (optional)" value={form.textEnglish} document={form.richTextEnglish} defaultDirection="ltr" minHeight="min-h-32" onChange={(result) => updateRichField("textEnglish", "richTextEnglish", result)} />
          <RichTextEditor label="Kannada translation (optional)" value={form.textKannada} document={form.richTextKannada} defaultDirection="ltr" minHeight="min-h-32" onChange={(result) => updateRichField("textKannada", "richTextKannada", result)} />
        </div>
        {!isStructuredMoulidCategory(form.categoryId, form.moulidBlocks) && <DevotionalArabicPreview headingEn={form.headingEn} headingKn={form.headingKn} textArabic={form.textArabic} richTextArabic={form.richTextArabic} textEnglish={form.textEnglish} textKannada={form.textKannada} richTextEnglish={form.richTextEnglish} richTextKannada={form.richTextKannada} />}
        <div className="grid gap-5 md:grid-cols-2"><label className="block text-sm font-medium text-gray-700">Display order<input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" type="number" min="1" step="1" value={form.displayOrder} onChange={(event) => updateField("displayOrder", event.target.value)} required /><span className="mt-1 block text-xs text-gray-500">Suggested next position; you can change it.</span></label><label className="block text-sm font-medium text-gray-700">Source reference <span className="font-normal text-gray-500">(optional)</span><input className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" value={form.sourceReference} onChange={(event) => updateField("sourceReference", event.target.value)} /></label></div>
        <div className="flex flex-wrap gap-3 border-t pt-5">
          {pdfImportReviewRequired && <label className="flex basis-full items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-950"><input type="checkbox" checked={pdfImportReviewed} onChange={(event) => setPdfImportReviewed(event.target.checked)} /><span>I reviewed the imported Arabic and both headings against the PDF before saving or publishing.</span></label>}
          {(entryStatus !== "published" || isEdit) && <button type="submit" className="min-h-11 rounded-lg bg-gray-900 px-5 font-semibold text-white disabled:opacity-60" disabled={saving || publishing || lifecycleAction || pdfImportReviewRequired && !pdfImportReviewed}>{saving ? "Saving…" : isEdit ? "Save changes" : "Save draft"}</button>}
          {entryStatus !== "archived" && <button type="button" className="min-h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white disabled:opacity-60" onClick={handlePublish} disabled={saving || publishing || lifecycleAction || !form.displayOrder || pdfImportReviewRequired && !pdfImportReviewed}>{publishing ? "Publishing…" : saving ? "Saving…" : "Save & publish"}</button>}
          <button type="button" className="min-h-11 rounded-lg border border-gray-300 px-5 font-semibold text-gray-700" onClick={cancel} disabled={saving || publishing || lifecycleAction}>Cancel</button>
        </div>
        </>}
      </form>}
      {isEdit && typeof sourceMetadata?.sourcePdfPath === "string" && sourceMetadata.sourcePdfPath.trim() && <DevotionalOriginalPdf contentId={contentId} sourcePdfPath={sourceMetadata.sourcePdfPath} sourcePage={sourceMetadata?.sourcePage} />}
      {isEdit && <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><summary className="cursor-pointer text-sm font-semibold text-slate-800">Advanced revision history</summary><div className="mt-4"><DevotionalRevisionHistory contentId={contentId} currentRevision={contentRevision} approvedRevision={approvedRevision} categories={allCategories} user={user} /></div></details>}
    </section>
  );
}
