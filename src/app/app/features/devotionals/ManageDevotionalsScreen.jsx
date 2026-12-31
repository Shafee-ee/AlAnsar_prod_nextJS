"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Check, ChevronDown, LoaderCircle, Pencil, Plus, RotateCcw, Search, Send, Tags, Trash2, X } from "lucide-react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "@/lib/devotionalCategories";
import { topicEditTarget } from "@/lib/devotionalTopicEdit";
import { useAppLanguage } from "../../AppLanguageContext";
import MobileAccountGate from "../account/MobileAccountGate";
import { MobileBackButton } from "../../components/MobilePrimitives";
import MoulidStructuredEditor from "@/components/devotionals/MoulidStructuredEditor";
import RichTextEditor from "@/components/rich-text/RichTextEditor";

const isStructuredMoulidCategory = (categoryId, blocks) => ["moulid", "qasida-baith", "aurad", "rathib-mala"].includes(categoryId) || categoryId === "adkar" && Boolean(blocks);

const copy = {
  en: {
    title: "Manage Devotionals", back: "Back to profile", add: "Add entry", topics: "Manage topics", search: "Search headings", allTopics: "All topics", allStatuses: "All statuses", draft: "Draft", published: "Published", archived: "Archived", unpublished: "Unpublished", pendingChanges: "Published · changes pending", pendingPublish: "Publication pending", pendingRemoval: "Removal pending", loading: "Loading entries…", empty: "No entries found.", retry: "Retry", category: "Category", topic: "Topic", none: "No topic", headingEn: "English heading", headingKn: "Kannada heading", arabic: "Arabic content", reference: "Source reference", order: "Display order", saveDraft: "Save draft", saveChanges: "Save changes", publish: "Save & publish", publishing: "Saving and publishing…", unpublish: "Remove from library", archive: "Remove from library", restore: "Restore to draft", edit: "Edit", cancel: "Cancel", createTopic: "Add topic", saveTopic: "Save", english: "English label", kannada: "Kannada label", deleteTopic: "Delete topic", close: "Close", saved: "Changes saved. Published content remains unchanged until you choose Save & publish.", publishedOk: "Changes saved and entry published.", archivedOk: "Entry archived and removed from the library.", unpublishedOk: "Entry unpublished.", restoredOk: "Entry restored as a draft.", topicSaved: "Topic saved and published.", topicDeleted: "Topic deleted from the library.", confirmArchive: "Remove this entry from the library? It can be restored later.", confirmUnpublish: "Remove this published entry from the library? Publication history is preserved.", confirmRestore: "Restore this entry as a draft? It will not be published automatically.", confirmTopic: "Delete this topic? Entries and their editorial history will be retained.", confirmDelete: "Permanently delete {count} selected entry/entries? This cannot be undone.", deletePermanent: "Delete permanently", deleted: "Deleted", selected: "selected", clearSelection: "Clear selection", required: "Complete the required English, Kannada and Arabic fields.", error: "The request could not be completed.", pending: "Saved content is safe. Retry publication when ready.", noTopics: "No topics for this category yet.", status: "Status", selectCategory: "Choose category", editTopic: "Edit topic", topicSavedRetry: "Topic saved, but publication did not finish. Retry the topic update.", duplicateTopic: "An active topic in this category already uses that English or Kannada name.", displayOrderHint: "Suggested automatically; you can change it.", clearTopic: "None", stale: "This entry changed in another session. Your edits are still here. Reload the current version only if you want to discard them.", reload: "Reload current entry",
  },
  kn: {
    title: "ಭಕ್ತಿ ಬರಹಗಳ ನಿರ್ವಹಣೆ", back: "ಪ್ರೊಫೈಲ್‌ಗೆ ಹಿಂತಿರುಗಿ", add: "ಬರಹ ಸೇರಿಸಿ", topics: "ವಿಷಯಗಳ ನಿರ್ವಹಣೆ", search: "ಶೀರ್ಷಿಕೆ ಹುಡುಕಿ", allTopics: "ಎಲ್ಲ ವಿಷಯಗಳು", allStatuses: "ಎಲ್ಲ ಸ್ಥಿತಿಗಳು", draft: "ಕರಡು", published: "ಪ್ರಕಟಿತ", archived: "ಆರ್ಕೈವ್", unpublished: "ಪ್ರಕಟಣೆ ಹಿಂಪಡೆದಿದೆ", pendingChanges: "ಪ್ರಕಟಿತ · ಬದಲಾವಣೆ ಬಾಕಿ", pendingPublish: "ಪ್ರಕಟಣೆ ಬಾಕಿ", pendingRemoval: "ತೆಗೆದುಹಾಕುವಿಕೆ ಬಾಕಿ", loading: "ಬರಹಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…", empty: "ಯಾವುದೇ ಬರಹ ಕಂಡುಬಂದಿಲ್ಲ.", retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", category: "ವರ್ಗ", topic: "ವಿಷಯ", none: "ವಿಷಯವಿಲ್ಲ", headingEn: "ಇಂಗ್ಲಿಷ್ ಶೀರ್ಷಿಕೆ", headingKn: "ಕನ್ನಡ ಶೀರ್ಷಿಕೆ", arabic: "ಅರಬಿ ವಿಷಯ", reference: "ಮೂಲ ಉಲ್ಲೇಖ", order: "ಪ್ರದರ್ಶನ ಕ್ರಮ", saveDraft: "ಕರಡು ಉಳಿಸಿ", saveChanges: "ಬದಲಾವಣೆ ಉಳಿಸಿ", publish: "ಉಳಿಸಿ ಮತ್ತು ಪ್ರಕಟಿಸಿ", publishing: "ಉಳಿಸಿ ಪ್ರಕಟಿಸಲಾಗುತ್ತಿದೆ…", unpublish: "ಗ್ರಂಥಾಲಯದಿಂದ ತೆಗೆದುಹಾಕಿ", archive: "ಗ್ರಂಥಾಲಯದಿಂದ ತೆಗೆದುಹಾಕಿ", restore: "ಕರಡಾಗಿ ಮರುಸ್ಥಾಪಿಸಿ", edit: "ತಿದ್ದುಪಡಿ", cancel: "ರದ್ದುಮಾಡಿ", createTopic: "ವಿಷಯ ಸೇರಿಸಿ", saveTopic: "ಉಳಿಸಿ", english: "ಇಂಗ್ಲಿಷ್ ಹೆಸರು", kannada: "ಕನ್ನಡ ಹೆಸರು", deleteTopic: "ವಿಷಯ ಅಳಿಸಿ", close: "ಮುಚ್ಚಿ", saved: "ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ. ‘ಉಳಿಸಿ ಮತ್ತು ಪ್ರಕಟಿಸಿ’ ಆಯ್ಕೆಮಾಡುವವರೆಗೆ ಪ್ರಕಟಿತ ವಿಷಯ ಬದಲಾಗುವುದಿಲ್ಲ.", publishedOk: "ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ ಬರಹ ಪ್ರಕಟಿಸಲಾಗಿದೆ.", archivedOk: "ಬರಹವನ್ನು ಆರ್ಕೈವ್ ಮಾಡಿ ಸಕ್ರಿಯ ಗ್ರಂಥಾಲಯದಿಂದ ತೆಗೆದುಹಾಕಲಾಗಿದೆ.", unpublishedOk: "ಬರಹದ ಪ್ರಕಟಣೆ ಹಿಂಪಡೆಯಲಾಗಿದೆ.", restoredOk: "ಬರಹವನ್ನು ಕರಡಾಗಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.", topicSaved: "ವಿಷಯ ಉಳಿಸಿ ಪ್ರಕಟಿಸಲಾಗಿದೆ.", topicDeleted: "ವಿಷಯವನ್ನು ಗ್ರಂಥಾಲಯದಿಂದ ಅಳಿಸಲಾಗಿದೆ.", confirmArchive: "ಈ ಬರಹವನ್ನು ಗ್ರಂಥಾಲಯದಿಂದ ತೆಗೆದುಹಾಕಬೇಕೇ? ನಂತರ ಮರುಸ್ಥಾಪಿಸಬಹುದು.", confirmUnpublish: "ಪ್ರಕಟಿತ ಬರಹವನ್ನು ಗ್ರಂಥಾಲಯದಿಂದ ತೆಗೆದುಹಾಕಬೇಕೇ? ಪ್ರಕಟಣೆಯ ಇತಿಹಾಸ ಉಳಿಯುತ್ತದೆ.", confirmRestore: "ಈ ಬರಹವನ್ನು ಕರಡಾಗಿ ಮರುಸ್ಥಾಪಿಸಬೇಕೇ? ಇದು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪ್ರಕಟವಾಗುವುದಿಲ್ಲ.", confirmTopic: "ಈ ವಿಷಯವನ್ನು ಅಳಿಸಬೇಕೇ? ಬರಹಗಳು ಮತ್ತು ಅವುಗಳ ಸಂಪಾದಕೀಯ ಇತಿಹಾಸ ಉಳಿಯುತ್ತದೆ.", confirmDelete: "ಆಯ್ಕೆ ಮಾಡಿದ {count} ಬರಹಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಬೇಕೇ? ಇದನ್ನು ಹಿಂತಿರುಗಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.", deletePermanent: "ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಿ", deleted: "ಅಳಿಸಲಾಗಿದೆ", selected: "ಆಯ್ಕೆ", clearSelection: "ಆಯ್ಕೆ ತೆರವುಗೊಳಿಸಿ", required: "ಅಗತ್ಯ ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಮತ್ತು ಅರಬಿ ಕ್ಷೇತ್ರಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ.", error: "ವಿನಂತಿಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಲಾಗಲಿಲ್ಲ.", pending: "ಉಳಿಸಿದ ವಿಷಯ ಸುರಕ್ಷಿತವಾಗಿದೆ. ಸಿದ್ಧವಾದಾಗ ಪ್ರಕಟಣೆಯನ್ನು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", noTopics: "ಈ ವರ್ಗದಲ್ಲಿ ಇನ್ನೂ ವಿಷಯಗಳಿಲ್ಲ.", status: "ಸ್ಥಿತಿ", selectCategory: "ವರ್ಗ ಆಯ್ಕೆಮಾಡಿ", editTopic: "ವಿಷಯ ತಿದ್ದುಪಡಿ", topicSavedRetry: "ವಿಷಯ ಉಳಿಸಲಾಗಿದೆ, ಆದರೆ ಪ್ರಕಟಣೆ ಪೂರ್ಣವಾಗಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", duplicateTopic: "ಈ ವರ್ಗದಲ್ಲಿ ಈ ಇಂಗ್ಲಿಷ್ ಅಥವಾ ಕನ್ನಡ ಹೆಸರಿನ ಸಕ್ರಿಯ ವಿಷಯ ಈಗಾಗಲೇ ಇದೆ.", displayOrderHint: "ಸ್ವಯಂಚಾಲಿತ ಸಲಹೆ; ಬದಲಾಯಿಸಬಹುದು.", clearTopic: "ವಿಷಯವಿಲ್ಲ", stale: "ಈ ಬರಹವನ್ನು ಮತ್ತೊಂದು ಅಧಿವೇಶನದಲ್ಲಿ ಬದಲಾಯಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ತಿದ್ದುಪಡಿಗಳು ಇಲ್ಲೇ ಉಳಿದಿವೆ. ಅವನ್ನು ತ್ಯಜಿಸಲು ಮಾತ್ರ ಪ್ರಸ್ತುತ ಆವೃತ್ತಿಯನ್ನು ಮರುಲೋಡ್ ಮಾಡಿ.", reload: "ಪ್ರಸ್ತುತ ಬರಹ ಮರುಲೋಡ್ ಮಾಡಿ",
  },
};

const blankEntry = (categoryId) => ({ categoryId, topicId: "", topicLabelEn: "", topicLabelKn: "", headingEn: "", headingKn: "", textArabic: "", textEnglish: "", textKannada: "", richTextArabic: null, richTextEnglish: null, richTextKannada: null, moulidBlocks: undefined, sourceReference: "", displayOrder: "1" });
const blankTopic = (categoryId) => ({ topicId: "", categoryId, labelEn: "", labelKn: "", displayOrder: "1" });
const messageOf = (body, fallback) => body?.error?.message || body?.message || fallback;
const operationId = (prefix) => `${prefix}-${crypto.randomUUID()}`;
function duplicateTopicMessage(body, language) {
  const headings = body?.error?.details?.headings || [];
  if (!headings.length) return messageOf(body, language === "kn" ? "ವಿಷಯವನ್ನು ಉಳಿಸಲಾಗಲಿಲ್ಲ." : "Topic could not be saved.");
  if (language === "kn") {
    const names = headings.map((heading) => heading === "English" ? "ಇಂಗ್ಲಿಷ್" : "ಕನ್ನಡ");
    return `${names.join(" ಮತ್ತು ")} ಶೀರ್ಷಿಕೆ ಇದೇ ವರ್ಗದಲ್ಲಿ ಈಗಾಗಲೇ ಇದೆ.`;
  }
  return `${headings.join(" and ")} topic heading${headings.length > 1 ? "s are" : " is"} already used in this category.`;
}
function createTopicId(label, topics) {
  const base = label.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "topic";
  let topicId = base; let suffix = 2;
  while (topics.some((item) => item.topicId === topicId)) topicId = `${base}-${suffix++}`;
  return topicId;
}
function entryStatusLabel(entry, t) {
  if (entry.publicationState === "unapproved_changes") return t.pendingChanges;
  if (entry.publicationState === "approved_awaiting_release") return t.pendingPublish;
  if (entry.publicationState === "removal_pending") return t.pendingRemoval;
  if (entry.status === "archived") return t.archived;
  if (entry.status === "unpublished") return t.unpublished;
  if (entry.status === "published") return t.published;
  return t.draft;
}
function deletionCandidate(entry) {
  return ["draft", "archived"].includes(entry.status)
    && !entry.publishedRevision && !entry.publishedAt && !entry.publishedBy
    && !entry.unpublishedAt && !entry.unpublishedBy;
}

function ManageDevotionalsContent({ session }) {
  const { language } = useAppLanguage();
  const t = copy[language];
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(DEVOTIONAL_CATEGORIES[0].id);
  const [topicId, setTopicId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [entries, setEntries] = useState([]);
  const loadedEntryCount = useRef(0);
  const entriesRef = useRef([]);
  const [topics, setTopics] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editor, setEditor] = useState(null);
  const [topicForm, setTopicForm] = useState(null);
  const [topicManagerOpen, setTopicManagerOpen] = useState(false);
  const [pendingTopic, setPendingTopic] = useState(null);
  const [suggestion, setSuggestion] = useState(1);
  const [selected, setSelected] = useState([]);
  const [editFailure, setEditFailure] = useState(null);

  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === categoryId) || DEVOTIONAL_CATEGORIES[0];
  const categoryTopics = useMemo(() => topics.filter((item) => canonicalDevotionalCategoryId(item.categoryId) === canonicalDevotionalCategoryId(categoryId) && item.active !== false).sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0)), [categoryId, topics]);

  const loadTopics = useCallback(async () => {
    const response = await authenticatedFetch("/api/admin/devotionals/topics", {}, session.user);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(messageOf(body, t.error));
    const nextTopics = body.topics || [];
    setTopics(nextTopics);
    setPendingTopic(nextTopics.find((item) => item.pendingPublication) || null);
  }, [session.user, t.error]);

  const loadEntries = useCallback(async ({ append = false, pageCursor = null, preserveLoadedCount = false } = {}) => {
    setLoading(true); setError("");
    try {
      const targetCount = preserveLoadedCount ? loadedEntryCount.current : 0;
      const refreshed = [];
      let cursor = pageCursor;
      let next = null;
      do {
        const params = new URLSearchParams({ pageSize: "50", categoryId });
        if (topicId) params.set("topicId", topicId);
        if (status) params.set("status", status);
        if (search.trim()) params.set("search", search.trim());
        if (cursor) params.set("cursor", cursor);
        const response = await authenticatedFetch(`/api/admin/devotionals?${params}`, {}, session.user);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(messageOf(body, t.error));
        refreshed.push(...(body.entries || []));
        next = body.nextCursor || null;
        if (!preserveLoadedCount || !next || refreshed.length >= targetCount) break;
        cursor = next;
      } while (true);
      const nextEntries = append ? [...entriesRef.current, ...refreshed] : refreshed;
      loadedEntryCount.current = nextEntries.length;
      entriesRef.current = nextEntries;
      setEntries(nextEntries);
      setNextCursor(next);
    } catch (caught) { setError(caught.message || t.error); }
    finally { setLoading(false); }
  }, [categoryId, search, session.user, status, topicId, t.error]);

  useEffect(() => { void loadTopics().catch((caught) => setError(caught.message || t.error)); }, [loadTopics, t.error]);
  useEffect(() => { void loadEntries(); }, [loadEntries]);

  const visibleEntries = topicId ? entries.filter((item) => item.topicId === topicId) : entries;

  async function permanentlyDelete(contentIds) {
    if (!["admin", "superadmin"].includes(session.role) || !contentIds.length || busy) return;
    const confirmation = t.confirmDelete.replace("{count}", String(contentIds.length));
    if (!window.confirm(confirmation)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await authenticatedFetch("/api/admin/devotionals/permanent-delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentIds }) }, session.user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok && !body.deleted) throw new Error(messageOf(body, t.error));
      setSelected([]);
      setNotice(`${body.deleted} ${t.deleted.toLowerCase()}; ${body.failed} ${t.error.toLowerCase()}`);
      await loadEntries();
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  function startCreate() {
    setEditFailure(null);
    setEditor({ contentId: null, revision: null, status: "draft", original: null, form: blankEntry(categoryId) });
    setNotice(""); setError("");
    authenticatedFetch(`/api/admin/devotionals/next-order?categoryId=${encodeURIComponent(categoryId)}`, {}, session.user).then(async (response) => {
      const body = await response.json().catch(() => ({}));
      if (response.ok && Number.isInteger(body.displayOrder)) {
        setSuggestion(body.displayOrder);
        setEditor((current) => current?.contentId === null ? { ...current, form: { ...current.form, displayOrder: String(body.displayOrder) } } : current);
      }
    }).catch(() => {});
  }

  async function startEdit(item) {
    setBusy(true); setError(""); setEditFailure(null);
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${encodeURIComponent(item.contentId)}`, {}, session.user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (Number.isSafeInteger(body?.error?.details?.topicRevision)) setPendingTopic({ topicId: item.topicId, topicRevision: body.error.details.topicRevision });
        throw new Error(messageOf(body, t.error));
      }
      setEditor({ contentId: item.contentId, revision: body.contentRevision, status: body.status, original: body, form: { categoryId: body.categoryId || categoryId, topicId: body.topicId || "", topicLabelEn: body.topicLabelEn || "", topicLabelKn: body.topicLabelKn || "", headingEn: body.headingEn || "", headingKn: body.headingKn || "", textArabic: body.textArabic || "", textEnglish: body.textEnglish || "", textKannada: body.textKannada || "", richTextArabic: body.richTextArabic || null, richTextEnglish: body.richTextEnglish || null, richTextKannada: body.richTextKannada || null, moulidBlocks: body.moulidBlocks, sourceReference: body.sourceReference || "", displayOrder: String(body.displayOrder || 1) } });
      setNotice("");
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  function updateEntry(field, value) {
    setEditor((current) => ({ ...current, form: { ...current.form, [field]: value } }));
    if (field === "categoryId") setTopicId("");
  }

  async function saveEntry({ publish = false } = {}) {
    if (!editor || busy) return;
    const form = editor.form;
    if (!form.categoryId || !form.headingEn.trim() || !form.headingKn.trim() || !form.textArabic.trim()) { setError(t.required); return; }
    const body = { ...form, moulidBlocks: isStructuredMoulidCategory(form.categoryId, form.moulidBlocks) ? (form.moulidBlocks || null) : null, displayOrder: Number(form.displayOrder), topicId: form.topicId || null, topicLabelEn: form.topicLabelEn || null, topicLabelKn: form.topicLabelKn || null };
    setBusy(true); setError(""); setNotice("");
    let contentId = editor.contentId; let revision = editor.revision;
    try {
      const response = await authenticatedFetch(contentId ? `/api/admin/devotionals/${encodeURIComponent(contentId)}` : "/api/admin/devotionals", {
        method: contentId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contentId ? { ...body, expectedContentRevision: revision } : body),
      }, session.user);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setEditFailure({ code: result?.error?.code, details: result?.error?.details }); throw new Error(messageOf(result, t.error)); }
      contentId = contentId || result.contentId; revision = result.revisionId || revision;
      if (publish) {
        const releaseResponse = await authenticatedFetch(`/api/admin/devotionals/${encodeURIComponent(contentId)}/publication`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedContentRevision: revision, operationId: operationId("mobile-devotional-publish") }),
        }, session.user);
        const releaseBody = await releaseResponse.json().catch(() => ({}));
        if (!releaseResponse.ok) { setEditor({ ...editor, contentId, revision, status: editor.status }); setEditFailure({ code: releaseBody?.error?.code, details: releaseBody?.error?.details }); throw new Error(`${messageOf(releaseBody, t.error)} ${t.pending}`); }
        const statusChanges = status !== "published";
        setStatus("published");
        setNotice(t.publishedOk);
        setEditor(null);
        if (!statusChanges) await loadEntries();
      } else {
        const statusChanges = !editor.contentId && status !== "draft";
        if (!editor.contentId) setStatus("draft");
        setNotice(editor.contentId ? t.saved : language === "kn" ? "ಕರಡು ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ." : "Draft saved successfully.");
        setEditor(null);
        if (!statusChanges) {
          if (editor.contentId) await loadEntries({ preserveLoadedCount: true });
          else await loadEntries();
        }
      }
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  async function lifecycle(item, action) {
    const retryingRemoval = action === "retry_removal" && item.publicationState === "removal_pending";
    const question = action === "archive" ? t.confirmArchive : action === "unpublish" ? t.confirmUnpublish : t.confirmRestore;
    if (action !== "publish" && !retryingRemoval && !window.confirm(question)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/${encodeURIComponent(item.contentId)}/${action === "restore" ? "lifecycle" : "publication"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "restore" ? { action, expectedContentRevision: item.contentRevision } : retryingRemoval ? { action, operationId: operationId("mobile-devotional-retry-removal") } : { action, expectedContentRevision: item.contentRevision, operationId: operationId(`mobile-devotional-${action}`) }),
      }, session.user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageOf(body, t.error));
      setNotice(action === "archive" ? t.archivedOk : action === "unpublish" || retryingRemoval ? t.unpublishedOk : action === "restore" ? t.restoredOk : t.publishedOk);
      await loadEntries();
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  async function saveTopic(event) {
    event?.preventDefault(); if (!topicForm || busy) return;
    if (!topicForm.categoryId) { setError(t.selectCategory); return; }
    if (!topicForm.labelEn.trim() || !topicForm.labelKn.trim()) { setError(t.error); return; }
    setBusy(true); setNotice(""); setError("");
    const editTarget = topicEditTarget(topicForm);
    const existing = editTarget ? topics.find((item) => item.topicId === editTarget.topicId) : null;
    const topicId = editTarget?.topicId || createTopicId(topicForm.labelEn, topics);
    const displayOrder = existing?.displayOrder ?? topicForm.displayOrder ?? (Math.max(0, ...topics.filter((item) => canonicalDevotionalCategoryId(item.categoryId) === canonicalDevotionalCategoryId(topicForm.categoryId)).map((item) => Number(item.displayOrder) || 0)) + 1);
    const savedTopic = { ...topicForm, topicId, displayOrder: Number(displayOrder), labelEn: topicForm.labelEn.trim(), labelKn: topicForm.labelKn.trim(), active: true };
    try {
      const response = await authenticatedFetch(editTarget ? `/api/admin/devotionals/topics/${encodeURIComponent(editTarget.topicId)}` : "/api/admin/devotionals/topics", {
        method: editTarget ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...savedTopic, expectedTopicRevision: editTarget ? (existing?.topicRevision ?? editTarget.expectedTopicRevision) : undefined, operationId: operationId("mobile-topic") }),
      }, session.user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (Number.isSafeInteger(body?.error?.details?.topicRevision)) {
          const pending = { ...savedTopic, topicRevision: body.error.details.topicRevision, pendingPublication: true };
          setTopics((current) => [...current.filter((item) => item.topicId !== topicId), pending]);
          setPendingTopic({ topicId, topicRevision: pending.topicRevision });
          setTopicForm(null);
          if (topicForm.forEntry) setEditor((current) => current ? { ...current, form: { ...current.form, topicId, topicLabelEn: savedTopic.labelEn, topicLabelKn: savedTopic.labelKn } } : current);
        }
        throw new Error(body?.error?.code === "TOPIC_DUPLICATE_NAME" ? duplicateTopicMessage(body, language) : messageOf(body, t.error));
      }
      const revision = body.topicRevision || body.topic?.topicRevision || (existing?.topicRevision || 0) + 1;
      setTopics((current) => [...current.filter((item) => item.topicId !== topicId), { ...savedTopic, topicRevision: revision, publishedTopicRevision: revision, pendingPublication: false }]);
      setPendingTopic(null); setTopicForm(null); setNotice(t.topicSaved);
      if (topicForm.forEntry) setEditor((current) => current ? { ...current, form: { ...current.form, topicId, topicLabelEn: savedTopic.labelEn, topicLabelKn: savedTopic.labelKn } } : current);
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  async function retryTopicPublication(target = pendingTopic) {
    if (!target || busy) return;
    setBusy(true); setError("");
    try {
      const response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(target.topicId)}/publication`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicRevision: target.topicRevision, operationId: operationId("mobile-topic-retry") }),
      }, session.user);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageOf(body, t.error));
      setTopics((current) => current.map((item) => item.topicId === target.topicId ? { ...item, publishedTopicRevision: target.topicRevision, pendingPublication: false } : item));
      setPendingTopic(null); setNotice(t.topicSaved);
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  async function deleteTopic(item) {
    if (!window.confirm(t.confirmTopic) || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      let response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(item.topicId)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operationId: operationId("mobile-topic-delete") }) }, session.user);
      let body = await response.json().catch(() => ({}));
      if (response.status === 409 && body?.error?.code === "TOPIC_HAS_ENTRIES" && window.confirm(body.error.message)) {
        response = await authenticatedFetch(`/api/admin/devotionals/topics/${encodeURIComponent(item.topicId)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmEntries: true, operationId: operationId("mobile-topic-delete-confirmed") }) }, session.user);
        body = await response.json().catch(() => ({}));
      }
      if (!response.ok) {
        if (Number.isSafeInteger(body?.error?.details?.topicRevision)) setPendingTopic({ topicId: item.topicId, topicRevision: body.error.details.topicRevision });
        throw new Error(messageOf(body, t.error));
      }
      if (topicId === item.topicId) setTopicId(""); setNotice(t.topicDeleted); await Promise.all([loadTopics(), loadEntries()]);
    } catch (caught) { setError(caught.message || t.error); }
    finally { setBusy(false); }
  }

  const fieldClass = "mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-[var(--mobile-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--mobile-focus)]";
  const buttonClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--mobile-interactive)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50";
  const secondaryClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-sm font-semibold text-[var(--mobile-brand)] disabled:opacity-50";

  return <main className="mx-auto min-h-[100dvh] w-full max-w-[600px] px-3 pb-[calc(24px+var(--mobile-safe-bottom))] pt-[calc(8px+var(--mobile-safe-top))] text-[var(--mobile-text)]">
    <section className="overflow-hidden rounded-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
      <header className="flex items-center gap-3 border-b border-[var(--mobile-border)] px-4 py-4">
        <MobileBackButton onClick={() => router.push("/app/profile")} label={t.back} />
        <h1 className="min-w-0 flex-1 font-serif text-[23px] font-semibold leading-tight">{t.title}</h1>
        <button type="button" onClick={startCreate} className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--mobile-interactive)] text-[var(--mobile-on-brand)]" aria-label={t.add}><Plus size={20} /></button>
      </header>

      <div className="space-y-4 p-3 sm:p-4">
        <nav aria-label={t.category} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {DEVOTIONAL_CATEGORIES.map((item) => <button key={item.id} type="button" onClick={() => { setCategoryId(item.id); setTopicId(""); }} aria-pressed={categoryId === item.id} className={`min-h-10 shrink-0 rounded-full border px-3 text-sm font-semibold ${categoryId === item.id ? "border-[var(--mobile-brand)] bg-[var(--mobile-selected)] text-[var(--mobile-brand)]" : "border-[var(--mobile-border)] text-[var(--mobile-text-muted)]"}`}>{language === "kn" ? item.labelKn : item.labelEn}</button>)}
        </nav>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1"><Search size={17} className="absolute left-3 top-3.5 text-[var(--mobile-text-muted)]" /><input aria-label={t.search} className={`${fieldClass} pl-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} /></div>
          <button type="button" onClick={() => { setTopicForm(null); setTopicManagerOpen(true); }} className={`${secondaryClass} shrink-0 px-3`} aria-label={t.topics}><Tags size={17} /><span className="hidden sm:inline">{t.topics}</span></button>
        </div>

        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label={t.topic}>
          <button type="button" onClick={() => setTopicId("")} aria-pressed={!topicId} className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold ${!topicId ? "bg-[var(--mobile-brand)] text-white" : "bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text-muted)]"}`}>{t.allTopics}</button>
          {categoryTopics.map((item) => <button key={item.topicId} type="button" onClick={() => setTopicId(item.topicId)} aria-pressed={topicId === item.topicId} className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold ${topicId === item.topicId ? "bg-[var(--mobile-brand)] text-white" : "bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text-muted)]"}`}>{language === "kn" ? item.labelKn : item.labelEn}</button>)}
          {categoryTopics.length === 0 && <span className="self-center text-xs text-[var(--mobile-text-muted)]">{t.noTopics}</span>}
        </div>

        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm"><span className="shrink-0 text-xs font-semibold text-[var(--mobile-text-muted)]">{t.status}</span><select aria-label={t.status} className="min-w-0 flex-1 bg-transparent font-semibold text-[var(--mobile-text)]" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{t.allStatuses}</option><option value="draft">{t.draft}</option><option value="published">{t.published}</option><option value="archived">{t.archived}</option><option value="unpublished">{t.unpublished}</option></select><ChevronDown size={15} /></label>

        {notice && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">{notice}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100">{error}</p>}
        {["admin", "superadmin"].includes(session.role) && selected.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/40"><span className="flex-1 text-sm font-semibold">{selected.length} {t.selected}</span><button type="button" disabled={busy} onClick={() => void permanentlyDelete(selected)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-50"><Trash2 size={15} />{t.deletePermanent}</button><button type="button" disabled={busy} onClick={() => setSelected([])} className={`${secondaryClass} min-h-10 px-3`}>{t.clearSelection}</button></div>}
        {loading && <p role="status" className="flex min-h-24 items-center justify-center gap-2 text-sm text-[var(--mobile-text-muted)]"><LoaderCircle className="animate-spin" size={18} />{t.loading}</p>}
        {!loading && visibleEntries.length === 0 && <p className="rounded-2xl bg-[var(--mobile-surface-secondary)] p-5 text-center text-sm text-[var(--mobile-text-muted)]">{t.empty}</p>}
        {!loading && visibleEntries.length > 0 && <ul className="space-y-2" aria-label={category.labelEn}>{visibleEntries.map((item) => <li key={item.contentId} className="rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3">
          <div className="flex items-start gap-3">{["admin", "superadmin"].includes(session.role) && deletionCandidate(item) && <input type="checkbox" aria-label={`${t.selected}: ${item.headingEn}`} checked={selected.includes(item.contentId)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.contentId] : current.filter((id) => id !== item.contentId))} className="mt-2 size-5 shrink-0 accent-[var(--mobile-brand)]" />}<div className="min-w-0 flex-1"><h2 className="break-words font-semibold leading-snug">{language === "kn" ? item.headingKn || item.headingEn : item.headingEn || item.headingKn}</h2><p lang={language === "kn" ? "en" : "kn"} className="mt-1 break-words text-sm text-[var(--mobile-text-muted)]">{language === "kn" ? item.headingEn : item.headingKn}</p><div className="mt-2 flex flex-wrap gap-1.5 text-[11px]"><span className="rounded-full bg-[var(--mobile-selected)] px-2 py-1 font-semibold text-[var(--mobile-brand)]">{entryStatusLabel(item, t)}</span>{item.topicLabelEn && <span className="rounded-full bg-[var(--mobile-surface-secondary)] px-2 py-1 text-[var(--mobile-text-muted)]">{language === "kn" ? item.topicLabelKn || item.topicLabelEn : item.topicLabelEn}</span>}</div></div><button type="button" disabled={busy} onClick={() => void startEdit(item)} className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--mobile-border)] text-[var(--mobile-brand)]" aria-label={`${t.edit}: ${item.headingEn}`}><Pencil size={16} /></button></div>
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--mobile-border)] pt-3">
            {item.status !== "archived" && item.status !== "published" && <button type="button" disabled={busy} onClick={() => void lifecycle(item, "publish")} className={`${buttonClass} px-3`}><Send size={15} />{t.publish}</button>}
            {item.publicationState === "removal_pending" ? <button type="button" disabled={busy} onClick={() => void lifecycle(item, "retry_removal")} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-orange-300 px-3 text-sm font-semibold text-orange-900 dark:border-orange-900 dark:text-orange-300">{busy ? t.publishing : t.retry} removal</button> : item.status === "archived" ? <button type="button" disabled={busy} onClick={() => void lifecycle(item, "restore")} className={`${secondaryClass} px-3`}><RotateCcw size={15} />{t.restore}</button> : <button type="button" disabled={busy} onClick={() => void lifecycle(item, item.status === "published" ? "unpublish" : "archive")} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-300 px-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:text-red-300"><Archive size={15} />{t.archive}</button>}
            {["admin", "superadmin"].includes(session.role) && deletionCandidate(item) && <button type="button" disabled={busy} onClick={() => void permanentlyDelete([item.contentId])} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-400 px-3 text-sm font-semibold text-red-800 dark:border-red-900 dark:text-red-300"><Trash2 size={15} />{t.deletePermanent}</button>}
          </div>
        </li>)}</ul>}
        {nextCursor && !loading && <button type="button" className={`${secondaryClass} w-full`} disabled={busy} onClick={() => void loadEntries({ pageCursor: nextCursor, append: true })}>{language === "kn" ? "ಇನ್ನಷ್ಟು ಲೋಡ್ ಮಾಡಿ" : "Load more"}</button>}
      </div>
    </section>

    {editor && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"><section role="dialog" aria-modal="true" aria-label={editor.contentId ? t.edit : t.add} className="max-h-[94dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-4 pb-[calc(16px+var(--mobile-safe-bottom))] text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] sm:rounded-[24px]">
      <header className="mb-4 flex items-center gap-3"><h2 className="flex-1 font-serif text-xl font-semibold">{editor.contentId ? t.edit : t.add}</h2><button type="button" aria-label={t.close} onClick={() => setEditor(null)} className="grid size-10 place-items-center rounded-full border border-[var(--mobile-border)]"><X size={18} /></button></header>
      <div className="space-y-3">
        <label className="block text-sm font-semibold">{t.category}<select className={fieldClass} value={editor.form.categoryId} onChange={(event) => updateEntry("categoryId", event.target.value)}>{editor.form.categoryId === "aurad" && <option value="aurad">{language === "kn" ? "ಅದ್‌ಕಾರ್" : "Adkar"}</option>}{DEVOTIONAL_CATEGORIES.map((item) => <option value={item.id} key={item.id}>{language === "kn" ? item.labelKn : item.labelEn}</option>)}</select></label>
        <div className="flex items-end gap-2"><label className="block min-w-0 flex-1 text-sm font-semibold">{t.topic}<select className={fieldClass} value={editor.form.topicId} onChange={(event) => { const found = topics.find((item) => item.topicId === event.target.value); setEditor((current) => ({ ...current, form: { ...current.form, topicId: event.target.value, topicLabelEn: found?.labelEn || "", topicLabelKn: found?.labelKn || "" } })); }}><option value="">{t.none}</option>{topics.filter((item) => canonicalDevotionalCategoryId(item.categoryId) === canonicalDevotionalCategoryId(editor.form.categoryId) && item.active !== false).map((item) => <option key={item.topicId} value={item.topicId}>{item.labelEn} · {item.labelKn}</option>)}</select></label><button type="button" className={`${secondaryClass} shrink-0 px-3`} onClick={() => { setTopicManagerOpen(true); setTopicForm({ ...blankTopic(canonicalDevotionalCategoryId(editor.form.categoryId)), forEntry: true }); }}>+ {t.createTopic}</button></div>
        <label className="block text-sm font-semibold">{t.headingEn}<input className={fieldClass} value={editor.form.headingEn} onChange={(event) => updateEntry("headingEn", event.target.value)} /></label>
        <label className="block text-sm font-semibold">{t.headingKn}<input lang="kn" className={fieldClass} value={editor.form.headingKn} onChange={(event) => updateEntry("headingKn", event.target.value)} /></label>
        {isStructuredMoulidCategory(editor.form.categoryId, editor.form.moulidBlocks) ? <MoulidStructuredEditor mobile textArabic={editor.form.textArabic} moulidBlocks={editor.form.moulidBlocks} language={language} onTextArabicChange={(value) => updateEntry("textArabic", value)} onMoulidBlocksChange={(value) => updateEntry("moulidBlocks", value)} /> : editor.form.categoryId === "dua" ? <>
          <RichTextEditor label={t.arabic} required defaultDirection="rtl" value={editor.form.textArabic} document={editor.form.richTextArabic} onChange={({ document, text }) => setEditor((current) => ({ ...current, form: { ...current.form, textArabic: text, richTextArabic: document } }))} />
          <RichTextEditor label={language === "kn" ? "ಇಂಗ್ಲಿಷ್ ಅನುವಾದ" : "English translation"} defaultDirection="ltr" value={editor.form.textEnglish} document={editor.form.richTextEnglish} onChange={({ document, text }) => setEditor((current) => ({ ...current, form: { ...current.form, textEnglish: text, richTextEnglish: document } }))} />
          <RichTextEditor label={language === "kn" ? "ಕನ್ನಡ ಅನುವಾದ" : "Kannada translation"} defaultDirection="ltr" value={editor.form.textKannada} document={editor.form.richTextKannada} onChange={({ document, text }) => setEditor((current) => ({ ...current, form: { ...current.form, textKannada: text, richTextKannada: document } }))} />
        </> : <label className="block text-sm font-semibold">{t.arabic}<textarea dir="rtl" lang="ar" rows={5} className={`${fieldClass} resize-y py-3 text-right font-serif text-lg leading-9`} value={editor.form.textArabic} onChange={(event) => updateEntry("textArabic", event.target.value)} /></label>}
        <label className="block text-sm font-semibold">{t.reference}<input className={fieldClass} value={editor.form.sourceReference} onChange={(event) => updateEntry("sourceReference", event.target.value)} /></label>
        <label className="block text-sm font-semibold">{t.order}<input type="number" min="1" className={fieldClass} value={editor.form.displayOrder} onChange={(event) => updateEntry("displayOrder", event.target.value)} /><span className="mt-1 block text-xs font-normal text-[var(--mobile-text-muted)]">{t.displayOrderHint} {suggestion}</span></label>
      </div>
      {error && <div role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100"><p>{editFailure?.code === "STALE_REVISION" ? t.stale : error}</p>{editFailure?.details?.errors?.length > 0 && <ul className="mt-2 list-disc pl-5">{editFailure.details.errors.map((item, index) => <li key={`${item.field || "error"}-${index}`}>{item.message || item.field}</li>)}</ul>}{editFailure?.code === "STALE_REVISION" && editor?.contentId && <button type="button" className="mt-2 underline" onClick={() => { if (window.confirm(language === "kn" ? "ಉಳಿಸದ ತಿದ್ದುಪಡಿಗಳನ್ನು ತ್ಯಜಿಸಿ ಪ್ರಸ್ತುತ ಆವೃತ್ತಿಯನ್ನು ಮರುಲೋಡ್ ಮಾಡಬೇಕೇ?" : "Discard these edits and reload the current server version?")) void startEdit({ contentId: editor.contentId }); }}>{t.reload}</button>}</div>}
      <div className={`sticky bottom-0 mt-4 grid gap-2 border-t border-[var(--mobile-border)] bg-[var(--mobile-surface)] pt-3 ${editor.status === "archived" ? "grid-cols-1" : "grid-cols-2"}`}><button type="button" disabled={busy} className={secondaryClass} onClick={() => void saveEntry()}>{busy ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}{editor.contentId ? t.saveChanges : t.saveDraft}</button>{editor.status !== "archived" && <button type="button" disabled={busy} className={buttonClass} onClick={() => void saveEntry({ publish: true })}>{busy ? <LoaderCircle className="animate-spin" size={16} /> : <Send size={16} />}{busy ? t.publishing : t.publish}</button>}</div>
    </section></div>}

    {topicManagerOpen && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"><section role="dialog" aria-modal="true" aria-label={t.topics} className="max-h-[90dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-4 pb-[calc(16px+var(--mobile-safe-bottom))] text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] sm:rounded-[24px]">
      <header className="mb-4 flex items-center gap-3"><h2 className="flex-1 font-serif text-xl font-semibold">{t.topics}</h2>{!topicForm && <button type="button" onClick={() => setTopicForm(blankTopic(categoryId))} className={`${buttonClass} px-3`}>{t.createTopic}</button>}<button type="button" aria-label={t.close} onClick={() => { setTopicManagerOpen(false); setTopicForm(null); }} className="grid size-10 place-items-center rounded-full border border-[var(--mobile-border)]"><X size={18} /></button></header>
      {topicForm && <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void saveTopic(); }}>{!topicForm.topicId && <label className="block text-sm font-semibold">{t.category}<select className={fieldClass} value={topicForm.categoryId} onChange={(event) => setTopicForm({ ...topicForm, categoryId: event.target.value })}>{DEVOTIONAL_CATEGORIES.map((item) => <option value={item.id} key={item.id}>{language === "kn" ? item.labelKn : item.labelEn}</option>)}</select></label>}<label className="block text-sm font-semibold">{t.english}<input autoFocus className={fieldClass} value={topicForm.labelEn} onChange={(event) => setTopicForm({ ...topicForm, labelEn: event.target.value })} required /></label><label className="block text-sm font-semibold">{t.kannada}<input lang="kn" className={fieldClass} value={topicForm.labelKn} onChange={(event) => setTopicForm({ ...topicForm, labelKn: event.target.value })} required /></label><div className="grid grid-cols-2 gap-2"><button type="button" className={secondaryClass} onClick={() => setTopicForm(null)}>{t.cancel}</button><button type="submit" disabled={busy} className={buttonClass}>{busy ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}{t.saveTopic}</button></div></form>}
      <ul className="mt-4 divide-y divide-[var(--mobile-border)] border-y border-[var(--mobile-border)]">{topics.filter((item) => canonicalDevotionalCategoryId(item.categoryId) === canonicalDevotionalCategoryId(topicForm?.categoryId || categoryId) && (item.active !== false || item.pendingPublication)).map((item) => <li key={item.topicId} className="flex flex-wrap items-center gap-2 py-3"><span className="min-w-0 flex-1"><strong>{language === "kn" ? item.labelKn : item.labelEn}</strong><span className="block text-xs text-[var(--mobile-text-muted)]">{language === "kn" ? item.labelEn : item.labelKn}</span></span>{item.pendingPublication && <button type="button" disabled={busy} className="min-h-10 rounded-lg border border-amber-500 px-3 text-sm font-semibold" onClick={() => void retryTopicPublication({ topicId: item.topicId, topicRevision: item.topicRevision })}>{language === "kn" ? "ಉಳಿಸಿದ ವಿಷಯ ಪ್ರಕಟಿಸಲು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" : "Retry saved topic"}</button>}{item.active !== false && <><button type="button" className="grid size-10 place-items-center rounded-lg border border-[var(--mobile-border)]" aria-label={`${t.editTopic}: ${item.labelEn}`} onClick={() => setTopicForm({ ...item })}><Pencil size={15} /></button><button type="button" disabled={busy} className="grid size-10 place-items-center rounded-lg border border-red-300 text-red-700" aria-label={`${t.deleteTopic}: ${item.labelEn}`} onClick={() => void deleteTopic(item)}><Trash2 size={15} /></button></>}</li>)}</ul>
    </section></div>}
  </main>;
}

export default function ManageDevotionalsScreen() {
  const { language } = useAppLanguage();
  const t = copy[language];
  return <MobileAccountGate title={t.title} destination="/app/devotionals/manage" staffOnly>{(session) => <ManageDevotionalsContentWrapper session={session} />}</MobileAccountGate>;
}

function ManageDevotionalsContentWrapper({ session }) {
  const { language } = useAppLanguage();
  if (!session.isDevotionalEditor) return <main className="mx-auto min-h-[60dvh] max-w-[600px] px-4 py-8 text-center text-[var(--mobile-text)]">{language === "kn" ? "ನಿಮಗೆ ಭಕ್ತಿ ಬರಹಗಳನ್ನು ನಿರ್ವಹಿಸಲು ಅನುಮತಿ ಇಲ್ಲ." : "You are not authorized to manage devotionals."}</main>;
  return <ManageDevotionalsContent session={session} />;
}
