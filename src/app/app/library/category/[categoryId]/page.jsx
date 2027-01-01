"use client";

import Link from "next/link";
import { Bookmark, ChevronDown, Search } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAppLanguage } from "../../../AppLanguageContext";
import { useAppearance } from "../../../AppearanceContext";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "../../../../../lib/devotionalCategories";
import { toggleSavedDevotionalId } from "../../../../../lib/devotionalLocalStore";
import { useDevotionalLibrary } from "../../../features/devotionals/useDevotionalLibrary";
import { devotionalCopy } from "../../../features/devotionals/devotionalCopy";
import LibraryIcon, { libraryIconById } from "../../../features/devotionals/LibraryIcons";
import { MobileBackButton } from "../../../components/MobilePrimitives";
import { getDevotionalCategoryReturnState, groupDevotionalEntriesByTopic, isDevotionalTopicGroupExpanded, searchDevotionalTopicGroups, toggleDevotionalTopicExpansion } from "../../../../../lib/devotionalListing.js";

export default function DevotionalCategoryPage() {
  const { language } = useAppLanguage();
  const { theme } = useAppearance();
  const t = devotionalCopy[language];
  const params = useParams();
  const categoryId = canonicalDevotionalCategoryId(params.categoryId);
  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === categoryId);
  const { entries, topics: allTopics, state, updateState, status } = useDevotionalLibrary();
  const [search, setSearch] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const [restoreReady, setRestoreReady] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [returningFromReader, setReturningFromReader] = useState(false);
  const restoredCategoryId = useRef(null);
  const pendingScrollRestore = useRef(null);
  const lastViewedEntryRef = useRef(null);
  const revealLastViewedAfterRestoreRef = useRef(false);
  const iconFile = category ? libraryIconById[category.id] : null;
  const savedIds = Array.isArray(state.savedDevotionalIds) ? state.savedDevotionalIds : [];
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const categoryEntries = useMemo(() => entries.filter((entry) => canonicalDevotionalCategoryId(entry.categoryId) === categoryId
    && (!savedOnly || savedSet.has(entry.contentId))), [categoryId, entries, savedOnly, savedSet]);
  const topicGroups = useMemo(() => groupDevotionalEntriesByTopic(categoryEntries, allTopics, categoryId), [allTopics, categoryEntries, categoryId]);
  const lastViewedEntryId = state.lastViewedEntryByCategory?.[categoryId]
    || (state.selectedCategoryId === categoryId ? state.entryId : null);
  const categoryRestoreReady = restoreReady && restoredCategoryId.current === categoryId;
  const visibleGroups = useMemo(() => searchDevotionalTopicGroups(topicGroups, search, returningFromReader ? lastViewedEntryId : null), [lastViewedEntryId, returningFromReader, search, topicGroups]);
  useEffect(() => {
    const readerReturnPending = state.devotionalReaderReturn?.categoryId === categoryId;
    if (status.loading || (status.syncing && !entries.length)
      || (restoredCategoryId.current === categoryId && !readerReturnPending)) return;
    restoredCategoryId.current = categoryId;
    setRestoreReady(false);
    const savedReturn = getDevotionalCategoryReturnState(state, categoryId);
    setReturningFromReader(savedReturn.isReaderReturn);
    setSearch(savedReturn.categorySearch);
    setSavedOnly(savedReturn.savedOnly);
    pendingScrollRestore.current = savedReturn.libraryScrollY;
    setRestoreVersion((version) => version + 1);
    revealLastViewedAfterRestoreRef.current = Boolean(savedReturn.isReaderReturn && state.selectedCategoryId === categoryId
      && state.entryId && savedReturn.lastViewedEntryId === state.entryId);
    setRestoreReady(true);
    if (savedReturn.isReaderReturn) {
      void updateState({ devotionalReaderReturn: null, selectedCategoryId: categoryId, categorySearch: savedReturn.categorySearch, savedOnly: savedReturn.savedOnly, libraryScrollY: savedReturn.libraryScrollY });
    } else {
      const expandedByCategory = { ...(state.expandedTopicSectionsByCategory || {}) };
      delete expandedByCategory[categoryId];
      void updateState({ devotionalReaderReturn: null, selectedCategoryId: categoryId, categorySearch: "", savedOnly: false, libraryScrollY: 0, expandedTopicSectionsByCategory: expandedByCategory });
    }
  }, [categoryId, entries.length, state, status.loading, status.syncing, updateState]);
  useLayoutEffect(() => {
    if (!categoryRestoreReady || pendingScrollRestore.current === null) return;
    window.scrollTo({ top: pendingScrollRestore.current, behavior: "auto" });
    pendingScrollRestore.current = null;
    if (revealLastViewedAfterRestoreRef.current && lastViewedEntryRef.current) {
      lastViewedEntryRef.current.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
    revealLastViewedAfterRestoreRef.current = false;
  }, [categoryId, categoryRestoreReady, restoreVersion]);
  function toggleSaved(id) { void updateState({ savedDevotionalIds: toggleSavedDevotionalId(savedIds, id) }); }
  function openEntry(entry) {
    const returnByCategory = { ...(state.libraryReturnByCategory || {}), [categoryId]: { categorySearch: search, libraryScrollY: window.scrollY, savedOnly } };
    void updateState({ entryId: entry.contentId, lastViewedEntryByCategory: { ...(state.lastViewedEntryByCategory || {}), [categoryId]: entry.contentId }, selectedCategoryId: categoryId, selectedTopicId: entry.topicId || "uncategorized", savedOnly, categorySearch: search, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory, devotionalReaderReturn: { categoryId, contentId: entry.contentId } });
  }
  function toggleTopic(group) {
    setReturningFromReader(false);
    const expandedByCategory = state.expandedTopicSectionsByCategory || {};
    const next = toggleDevotionalTopicExpansion(expandedByCategory, categoryId, topicGroups.map((item) => item.key), group.key);
    const returnByCategory = { ...(state.libraryReturnByCategory || {}), [categoryId]: { categorySearch: search, libraryScrollY: window.scrollY, savedOnly } };
    void updateState({ expandedTopicSectionsByCategory: next, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory });
  }
  function changeSearch(value) { setSearch(value); setReturningFromReader(false); const returnByCategory = { ...(state.libraryReturnByCategory || {}), [categoryId]: { categorySearch: value, libraryScrollY: window.scrollY, savedOnly } }; void updateState({ categorySearch: value, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory }); }
  function changeSavedOnly(value) { setSavedOnly(value); setReturningFromReader(false); const returnByCategory = { ...(state.libraryReturnByCategory || {}), [categoryId]: { categorySearch: search, libraryScrollY: window.scrollY, savedOnly: value } }; void updateState({ savedOnly: value, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory }); }
  if (!category || !iconFile) return <main data-theme={theme} className="al-library-shell min-h-screen px-4 pt-[calc(var(--mobile-safe-top)+4px)]"><MobileBackButton href="/app/library" label={t.back} /><p className="border-t border-[var(--library-rule)] py-6 text-sm library-muted">{t.empty}</p></main>;
  return <main data-theme={theme} className="al-library-shell min-h-screen pb-[calc(1.5rem+var(--mobile-safe-bottom))] pt-[calc(var(--mobile-safe-top)+4px)]"><header className="flex items-center gap-3 border-b border-[var(--library-rule)] px-4 pb-3 pt-2"><MobileBackButton href="/app/library" label={t.back} /><span className="grid size-9 place-items-center text-[var(--library-primary)]"><LibraryIcon file={iconFile} label={language === "kn" ? category.labelKn : category.labelEn} className="size-8" /></span><div className="min-w-0 flex-1"><h1 className="font-serif text-xl font-semibold">{language === "kn" ? category.labelKn : category.labelEn}</h1></div></header><section className="px-4 pt-4"><button type="button" onClick={() => changeSavedOnly(!savedOnly)} aria-pressed={savedOnly} className={`mb-3 inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${savedOnly ? "border-[var(--library-accent)] bg-[var(--library-strong-surface)] text-[var(--library-on-strong)]" : "border-[var(--library-rule)] bg-[var(--library-surface)] text-[var(--library-primary)]"}`}><Bookmark size={16} fill={savedOnly ? "currentColor" : "none"} />{language === "kn" ? "ಉಳಿಸಿದವು" : "Saved"}</button><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input value={search} onChange={(event) => changeSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><p className="mt-3 text-xs library-muted">{categoryEntries.length} {language === "kn" ? "ಬರಹಗಳು" : categoryEntries.length === 1 ? "published entry" : "published entries"}</p></section>{!categoryRestoreReady ? <p role="status" className="px-4 py-8 text-sm library-muted">{t.loading}</p> : categoryEntries.length ? <div className="mt-3 space-y-2 px-4" aria-label={language === "kn" ? "ವಿಷಯಗಳ ವಿಭಾಗಗಳು" : "Topic sections"}>{visibleGroups.map((group) => {
    const id = `legacy-topic-${categoryId}-${group.topicId || "uncategorized"}`;
    const expanded = isDevotionalTopicGroupExpanded(group, state.expandedTopicSectionsByCategory || {});
    const numbers = new Map(group.entries.map((entry, index) => [entry.contentId, index + 1]));
    const lastViewed = lastViewedEntryId;
    const heading = group.topic ? (language === "kn" ? group.topic.labelKn : group.topic.labelEn) : (language === "kn" ? "ವಿಷಯವಿಲ್ಲದ ಬರಹಗಳು" : "Uncategorized");
    return <section key={group.key} className="overflow-hidden rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)]"><h2><button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => toggleTopic(group)} className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-[var(--library-primary)]"><span className="min-w-0 flex-1 font-serif text-[15px] font-semibold">{heading}</span><span className="rounded-full bg-[var(--library-background)] px-2 py-0.5 text-xs tabular-nums text-[var(--library-muted)]">{group.visibleEntries.length}</span><ChevronDown size={17} className={`transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" /></button></h2><div id={id} hidden={!expanded} className="border-t border-[var(--library-rule)] px-2 py-2"><ul className="space-y-2.5">{group.visibleEntries.map((entry) => <li key={entry.contentId} ref={lastViewed === entry.contentId ? lastViewedEntryRef : undefined} className={`rounded-xl border px-3 py-1 shadow-[var(--mobile-shadow-card)] ${lastViewed === entry.contentId ? "border-[var(--library-accent)]" : "border-[var(--library-rule)]"}`} style={{ backgroundColor: lastViewed === entry.contentId ? "color-mix(in srgb, var(--library-accent) 7%, var(--library-surface))" : "var(--library-surface)" }}><div className="flex min-h-11 items-center gap-2"><Link href={`/app/library/${encodeURIComponent(entry.contentId)}`} onClick={() => openEntry(entry)} className="min-w-0 flex-1 rounded-lg py-1 font-serif text-[15px] font-semibold leading-5"><span className="me-1.5 font-sans text-xs font-medium tabular-nums text-[var(--library-muted)]">{numbers.get(entry.contentId)?.toLocaleString(language === "kn" ? "kn-IN" : "en-IN")}.</span>{language === "kn" ? entry.headingKn : entry.headingEn}</Link><button type="button" onClick={() => toggleSaved(entry.contentId)} aria-label={savedSet.has(entry.contentId) ? (language === "kn" ? "ಉಳಿಸಿದ ಬರಹದಿಂದ ತೆಗೆದುಹಾಕಿ" : "Remove from saved devotionals") : (language === "kn" ? "ಬರಹವನ್ನು ಉಳಿಸಿ" : "Save devotional")} aria-pressed={savedSet.has(entry.contentId)} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--library-primary)]"><Bookmark size={18} fill={savedSet.has(entry.contentId) ? "currentColor" : "none"} /></button></div></li>)}</ul></div></section>;
  })}</div> : <div className="mx-4 mt-4 rounded-2xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-5 py-7 text-center"><p className="font-serif text-lg font-semibold">{savedOnly ? (language === "kn" ? "ಇನ್ನೂ ಉಳಿಸಿದ ಬರಹಗಳಿಲ್ಲ" : "No saved devotionals in this collection") : t.noResults}</p></div>}</main>;
}
