"use client";

import Link from "next/link";
import { Bell, Bookmark, ChevronDown, ChevronRight, Search, Settings2, Target, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppearance } from "../../AppearanceContext";
import { useAudioPlayer } from "../audio/AudioPlayerContext";
import { DEVOTIONAL_CATEGORIES } from "../../../../lib/devotionalCategories";
import { toggleSavedDevotionalId } from "../../../../lib/devotionalLocalStore";
import { useDevotionalLibrary } from "./useDevotionalLibrary";
import { devotionalCopy } from "./devotionalCopy";
import LibraryIcon, { libraryIconById } from "./LibraryIcons";
import { getDevotionalCounterProgress } from "../../../../lib/devotionalCounter.js";
import { buildDevotionalRoutineEntries, localDevotionalDateKey, normalizeDevotionalRoutinePreferences, readDevotionalReminders, setDevotionalDailyTarget } from "./devotionalReminders.js";
import { MobileBackButton, MobileBottomSheet } from "../../components/MobilePrimitives.jsx";
import { getDevotionalCategoryReturnState, groupDevotionalEntriesByTopic, isDevotionalTopicGroupExpanded, searchDevotionalTopicGroups, toggleDevotionalTopicExpansion } from "../../../../lib/devotionalListing.js";

const groups = [
  { key: "daily", ids: ["adkar", "dua", "swalath"] },
  { key: "worship", ids: ["prayer", "moulid", "qasida-baith", "rathib-mala", "jalsa", "zakat"] },
  { key: "occasions", ids: ["hajj-umrah", "ramadan"] },
];
function AudioIsland({ language }) {
  const router = useRouter();
  const player = useAudioPlayer();
  const track = player.track;
  const active = track?.kind === "recitation";
  const percent = player.progress.duration ? Math.min(100, (player.progress.current / player.progress.duration) * 100) : 0;
  return <section onClick={() => router.push("/app/quran/read")} className="mx-4 mt-4 cursor-pointer rounded-[18px] bg-[var(--library-strong-surface)] px-4 py-3 text-[var(--library-on-strong)]" aria-label={language === "kn" ? "ಕುರ್‌ಆನ್ ಪ್ಲೇಯರ್" : "Quran player"}>
    <div className="flex items-center gap-3"><LibraryIcon file="quran.svg" label={language === "kn" ? "ಕುರ್‌ಆನ್" : "Quran"} /><div className="min-w-0 flex-1"><p className="truncate font-serif text-[17px] font-semibold">{active ? track.title : (language === "kn" ? "ಓದಿ ಮತ್ತು ಆಲಿಸಿ" : "Read & listen")}</p><p className="truncate text-xs opacity-80">{active ? track.artist : (language === "kn" ? "ಮಿಶಾರಿ ಅಲ್ ಅಫಾಸಿ" : "Mishary Rashid Alafasy")}</p><div className="mt-2 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full bg-[var(--library-accent)]" style={{ width: `${active ? percent : 0}%` }} /></div></div><button type="button" onClick={(event) => { event.stopPropagation(); if (active) void player.toggle(); else router.push("/app/quran"); }} aria-label={active && player.status === "playing" ? (language === "kn" ? "ವಿರಾಮ" : "Pause") : (language === "kn" ? "ಪ್ಲೇ" : "Play")} className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--library-accent)] text-[var(--library-on-primary)]">{active && player.status === "playing" ? "Ⅱ" : "▶"}</button></div>
  </section>;
}

function CategoryTile({ category, language, onSelect }) {
  const label = language === "kn" ? category.labelKn : category.labelEn;
  return <button type="button" onClick={onSelect} className="library-category-tile flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-[var(--library-rule)] bg-[var(--library-surface)] px-2 py-2 text-center text-[var(--library-primary)] shadow-[var(--mobile-shadow-card)] transition active:scale-[.98]"><LibraryIcon file={libraryIconById[category.id]} label={label} className="size-8" /><span className="font-sans text-[12px] font-semibold leading-4">{label}</span></button>;
}

function EntryCard({ entry, language, saved, number, lastViewed, lastViewedRef, onToggleSave, onOpen }) {
  return <li ref={lastViewed ? lastViewedRef : undefined} className={`rounded-xl border px-3 py-1 shadow-[var(--mobile-shadow-card)] ${lastViewed ? "border-[var(--library-accent)]" : "border-[var(--library-rule)]"}`} style={{ backgroundColor: lastViewed ? "color-mix(in srgb, var(--library-accent) 7%, var(--library-surface))" : "var(--library-surface)" }}>
    <div className="flex min-h-11 items-center gap-2">
      <Link href={`/app/library/${encodeURIComponent(entry.contentId)}`} onClick={() => onOpen(entry)} className="min-w-0 flex-1 rounded-lg py-1 font-serif text-[15px] font-semibold leading-5 focus-visible:outline-2 focus-visible:outline-[var(--library-accent)]"><span className="me-1.5 align-middle font-sans text-xs font-medium tabular-nums text-[var(--library-muted)]">{number?.toLocaleString(language === "kn" ? "kn-IN" : "en-IN")}.</span>{language === "kn" ? entry.headingKn : entry.headingEn}</Link>
      <button type="button" onClick={() => onToggleSave(entry.contentId)} aria-label={saved ? (language === "kn" ? "ಉಳಿಸಿದ ಬರಹದಿಂದ ತೆಗೆದುಹಾಕಿ" : "Remove from saved devotionals") : (language === "kn" ? "ಬರಹವನ್ನು ಉಳಿಸಿ" : "Save devotional")} aria-pressed={saved} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--library-primary)] active:scale-95"><Bookmark size={18} fill={saved ? "currentColor" : "none"} /></button>
    </div>
  </li>;
}

export default function DevotionalLibrary() {
  const { language } = useAppLanguage();
  const { theme } = useAppearance();
  const t = devotionalCopy[language];
  const { entries, topics, state, updateState, status } = useDevotionalLibrary();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [categorySearch, setCategorySearch] = useState("");
  const [todayKey, setTodayKey] = useState("");
  const [reminderState, setReminderState] = useState({ version: 1, reminders: [] });
  const [targetEntry, setTargetEntry] = useState(null);
  const [dailyTargetDraft, setDailyTargetDraft] = useState("");
  const restored = useRef(false);
  const [restoreReady, setRestoreReady] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [returningFromReader, setReturningFromReader] = useState(false);
  const pendingScrollRestoreRef = useRef(null);
  const lastViewedEntryRef = useRef(null);
  const revealLastViewedAfterRestoreRef = useRef(false);
  const categoryFor = (id) => DEVOTIONAL_CATEGORIES.find((category) => category.id === id);
  const selectedCategory = categoryFor(selectedCategoryId);
  const savedIds = Array.isArray(state.savedDevotionalIds) ? state.savedDevotionalIds : [];
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const routinePreferences = normalizeDevotionalRoutinePreferences(state.devotionalRoutinePreferences);

  useEffect(() => {
    const refresh = () => { setTodayKey(localDevotionalDateKey()); setReminderState(readDevotionalReminders()); };
    refresh();
    const midnightRefresh = window.setInterval(refresh, 60_000);
    window.addEventListener("alansar:devotional-reminders-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.clearInterval(midnightRefresh); window.removeEventListener("alansar:devotional-reminders-changed", refresh); window.removeEventListener("storage", refresh); };
  }, []);

  useEffect(() => {
    const readerReturnPending = Boolean(state.devotionalReaderReturn?.categoryId
      && state.selectedCategoryId === state.devotionalReaderReturn.categoryId);
    if (status.loading || (status.syncing && !entries.length) || (restored.current && !readerReturnPending)) return;
    restored.current = true;
    setSelectedCategoryId(state.selectedCategoryId || null);
    const savedReturn = getDevotionalCategoryReturnState(state, state.selectedCategoryId);
    setReturningFromReader(savedReturn.isReaderReturn);
    setCategorySearch(savedReturn.categorySearch);
    setSearch(state.search || "");
    setSearchOpen(Boolean(state.searchOpen));
    pendingScrollRestoreRef.current = savedReturn.libraryScrollY;
    setRestoreVersion((version) => version + 1);
    revealLastViewedAfterRestoreRef.current = Boolean(savedReturn.isReaderReturn && state.selectedCategoryId
      && state.selectedCategoryId !== "saved" && state.selectedCategoryId !== "routine"
      && state.entryId && savedReturn.lastViewedEntryId === state.entryId);
    setRestoreReady(true);
    if (savedReturn.isReaderReturn) void updateState({ devotionalReaderReturn: null });
    else if (state.selectedCategoryId && state.selectedCategoryId !== "saved" && state.selectedCategoryId !== "routine") {
      const expandedByCategory = { ...(state.expandedTopicSectionsByCategory || {}) };
      delete expandedByCategory[state.selectedCategoryId];
      void updateState({ expandedTopicSectionsByCategory: expandedByCategory, devotionalReaderReturn: null });
    }
  }, [entries.length, state, status.loading, status.syncing, updateState]);

  useLayoutEffect(() => {
    if (!restoreReady || pendingScrollRestoreRef.current === null) return;
    window.scrollTo({ top: pendingScrollRestoreRef.current, behavior: "auto" });
    pendingScrollRestoreRef.current = null;
    if (revealLastViewedAfterRestoreRef.current && lastViewedEntryRef.current) {
      lastViewedEntryRef.current.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
    revealLastViewedAfterRestoreRef.current = false;
  }, [restoreReady, restoreVersion]);

  const results = useMemo(() => search.trim() ? entries.filter((entry) => `${entry.headingEn} ${entry.headingKn} ${entry.textArabic} ${entry.textEnglish || ""} ${entry.textKannada || ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice(0, 8) : [], [entries, search]);
  const categoryEntries = useMemo(() => entries
    .filter((entry) => selectedCategoryId === "saved" ? savedSet.has(entry.contentId) : entry.categoryId === selectedCategoryId),
  [entries, savedSet, selectedCategoryId]);
  const topicGroups = useMemo(() => groupDevotionalEntriesByTopic(categoryEntries, topics, selectedCategoryId), [categoryEntries, selectedCategoryId, topics]);
  const categoryLastViewedEntryId = selectedCategoryId && selectedCategoryId !== "saved"
    ? state.lastViewedEntryByCategory?.[selectedCategoryId]
      || (entries.find((entry) => entry.contentId === state.entryId)?.categoryId === selectedCategoryId ? state.entryId : null)
    : null;
  const visibleTopicGroups = useMemo(() => searchDevotionalTopicGroups(topicGroups, categorySearch, returningFromReader ? categoryLastViewedEntryId : null), [categoryLastViewedEntryId, categorySearch, returningFromReader, topicGroups]);
  const routineEntries = useMemo(() => buildDevotionalRoutineEntries({ entries, reminders: reminderState.reminders, progressById: state.devotionalProgressById, dailyTargetsById: routinePreferences.dailyTargetsById, todayKey }), [entries, reminderState.reminders, routinePreferences.dailyTargetsById, state.devotionalProgressById, todayKey]);

  function saveContext(changes) { void updateState(changes); }
  function selectCategory(id) {
    const currentReturn = selectedCategoryId && selectedCategoryId !== "saved" && selectedCategoryId !== "routine"
      ? { categorySearch, libraryScrollY: window.scrollY, savedOnly: false }
      : null;
    const returnByCategory = { ...(state.libraryReturnByCategory || {}) };
    if (currentReturn) returnByCategory[selectedCategoryId] = currentReturn;
    const nextSearch = "";
    setSelectedCategoryId(id); setCategorySearch(nextSearch);
    setReturningFromReader(false);
    const expandedByCategory = { ...(state.expandedTopicSectionsByCategory || {}) };
    delete expandedByCategory[id];
    saveContext({ selectedCategoryId: id, selectedTopicId: "all", categorySearch: nextSearch, libraryScrollY: 0, savedOnly: false, libraryReturnByCategory: returnByCategory, expandedTopicSectionsByCategory: expandedByCategory, devotionalReaderReturn: null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function changeCategorySearch(value) {
    setCategorySearch(value);
    setReturningFromReader(false);
    const returnByCategory = { ...(state.libraryReturnByCategory || {}) };
    if (selectedCategoryId && selectedCategoryId !== "saved") returnByCategory[selectedCategoryId] = { ...(returnByCategory[selectedCategoryId] || {}), categorySearch: value, libraryScrollY: window.scrollY };
    saveContext({ categorySearch: value, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory });
  }
  function changeSearch(value) { setSearch(value); saveContext({ search: value, libraryScrollY: window.scrollY }); }
  function toggleSaved(contentId) { const nextSaved = toggleSavedDevotionalId(savedIds, contentId); saveContext({ savedDevotionalIds: nextSaved }); }
  function toggleTopicSection(group) {
    setReturningFromReader(false);
    const expandedByCategory = state.expandedTopicSectionsByCategory || {};
    const categoryGroups = topicGroups.filter((item) => item.categoryId === group.categoryId);
    const next = toggleDevotionalTopicExpansion(expandedByCategory, group.categoryId, categoryGroups.map((item) => item.key), group.key);
    const returnByCategory = { ...(state.libraryReturnByCategory || {}) };
    returnByCategory[group.categoryId] = { ...(returnByCategory[group.categoryId] || {}), categorySearch, libraryScrollY: window.scrollY };
    saveContext({ expandedTopicSectionsByCategory: next, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory });
  }
  function prepareReader(entry, fromSaved = false) {
    const targetCategory = fromSaved ? entry.categoryId : (selectedCategoryId === "saved" ? entry.categoryId : selectedCategoryId || entry.categoryId);
    const targetTopic = entry.topicId || "uncategorized";
    const returnByCategory = { ...(state.libraryReturnByCategory || {}) };
    returnByCategory[entry.categoryId] = { categorySearch: fromSaved ? "" : categorySearch, libraryScrollY: window.scrollY, savedOnly: false };
    saveContext({ entryId: entry.contentId, lastViewedEntryByCategory: { ...(state.lastViewedEntryByCategory || {}), [entry.categoryId]: entry.contentId }, selectedCategoryId: targetCategory, selectedTopicId: targetTopic, savedOnly: false, categorySearch: fromSaved ? "" : categorySearch, search, searchOpen, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory, devotionalReaderReturn: { categoryId: entry.categoryId, contentId: entry.contentId } });
  }
  function openRoutineEntry(entry) {
    const returnByCategory = { ...(state.libraryReturnByCategory || {}) };
    returnByCategory[entry.categoryId] = { categorySearch: "", libraryScrollY: window.scrollY, savedOnly: false };
    saveContext({ entryId: entry.contentId, lastViewedEntryByCategory: { ...(state.lastViewedEntryByCategory || {}), [entry.categoryId]: entry.contentId }, selectedCategoryId: "routine", selectedTopicId: entry.topicId || "uncategorized", savedOnly: false, libraryScrollY: window.scrollY, libraryReturnByCategory: returnByCategory, devotionalReaderReturn: null });
  }
  function openDailyTarget(entry) { setTargetEntry(entry); setDailyTargetDraft(routinePreferences.dailyTargetsById[entry.contentId] ? String(routinePreferences.dailyTargetsById[entry.contentId]) : ""); }
  function saveDailyTarget(event) {
    event.preventDefault();
    const clean = dailyTargetDraft.trim();
    const target = clean ? Number(clean) : null;
    if (target !== null && (!/^\d+$/.test(clean) || !Number.isSafeInteger(target) || target < 1)) return;
    void updateState({ devotionalRoutinePreferences: setDevotionalDailyTarget(routinePreferences, targetEntry.contentId, target) });
    setTargetEntry(null);
  }
  function remindersForEntry(contentId) { return reminderState.reminders.filter((reminder) => reminder.contentId === contentId && reminder.enabled); }
  const collectionTitle = selectedCategory ? (language === "kn" ? selectedCategory.labelKn : selectedCategory.labelEn) : null;
  const savedTitle = language === "kn" ? "ಉಳಿಸಿದ ಬರಹಗಳು" : "Saved devotionals";
  const savedEmpty = language === "kn" ? "ಉಳಿಸಿದ ಬರಹಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ." : "Your saved devotionals will appear here.";
  const savedButtonLabel = language === "kn" ? `ಉಳಿಸಿದವು ${savedIds.length}` : `Saved ${savedIds.length}`;
  const routineButtonLabel = language === "kn" ? "ನನ್ನ ದಿನಚರಿ" : "My Routine";
  const todayLabel = todayKey ? new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-IN", { dateStyle: "medium" }).format(new Date(`${todayKey}T12:00:00`)) : "";
  const currentHeading = selectedCategoryId === "saved" ? savedTitle : collectionTitle;

  return <main data-theme={theme} className="al-library-shell min-h-[100dvh] pb-[calc(1.5rem+var(--mobile-safe-bottom))] pt-[calc(var(--mobile-safe-top)+4px)]">
    <header className="flex items-center gap-2 px-4 pb-3 pt-2"><MobileBackButton href="/app" label={t.back} /><div className="min-w-0 flex-1"><h1 className="font-serif text-[25px] font-semibold leading-8">{language === "kn" ? "ಇಸ್ಲಾಮಿಕ್ ಗ್ರಂಥಾಲಯ" : "Islamic Library"}</h1><p className="mt-0.5 text-xs library-muted">{language === "kn" ? "ಓದಲು ಮತ್ತು ಸ್ಮರಿಸಲು" : "For reading and remembrance"}</p></div><button type="button" onClick={() => { const next = !searchOpen; setSearchOpen(next); saveContext({ searchOpen: next, libraryScrollY: window.scrollY }); }} aria-label={searchOpen ? (language === "kn" ? "ಹುಡುಕಾಟ ಮುಚ್ಚಿ" : "Close search") : (language === "kn" ? "ಹುಡುಕಿ" : "Search")} className="grid size-10 shrink-0 place-items-center rounded-full border border-[var(--library-rule)] text-[var(--library-primary)]">{searchOpen ? <X size={18} /> : <Search size={18} />}</button></header>
    {searchOpen && <section className="relative mx-4 mb-2"><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input autoFocus value={search} onChange={(event) => changeSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>{results.length > 0 && <div className="absolute inset-x-0 top-12 z-10 rounded-xl border border-[var(--library-rule)] bg-[var(--library-background)] p-2 shadow-lg">{results.map((entry) => <Link key={entry.contentId} href={`/app/library/${encodeURIComponent(entry.contentId)}`} onClick={() => prepareReader(entry, true)} className="flex gap-2 border-b border-[var(--library-rule)] px-2 py-2 text-sm last:border-0"><span className="min-w-0 flex-1">{language === "kn" ? entry.headingKn : entry.headingEn}</span><span className="text-xs text-[var(--library-accent)]">{language === "kn" ? categoryFor(entry.categoryId)?.labelKn : categoryFor(entry.categoryId)?.labelEn}</span></Link>)}</div>}</section>}
    <AudioIsland language={language} />
    <div className="flex gap-2 px-4 pt-3"><button type="button" onClick={() => selectCategory("saved")} aria-pressed={selectedCategoryId === "saved"} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${selectedCategoryId === "saved" ? "border-[var(--library-accent)] bg-[var(--library-strong-surface)] text-[var(--library-on-strong)]" : "border-[var(--library-rule)] bg-[var(--library-surface)] text-[var(--library-primary)]"}`}><Bookmark size={16} fill={selectedCategoryId === "saved" ? "currentColor" : "none"} />{savedButtonLabel}</button><button type="button" onClick={() => selectCategory("routine")} aria-pressed={selectedCategoryId === "routine"} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${selectedCategoryId === "routine" ? "border-[var(--library-accent)] bg-[var(--library-strong-surface)] text-[var(--library-on-strong)]" : "border-[var(--library-rule)] bg-[var(--library-surface)] text-[var(--library-primary)]"}`}><Target size={16} />{routineButtonLabel}</button></div>
    <Link href="/app/quran/essentials" className="mx-4 mt-3 flex min-h-[68px] items-center gap-3 rounded-[16px] border border-[var(--library-rule)] bg-[var(--library-surface)] px-3 text-[var(--library-primary)] shadow-[var(--mobile-shadow-card)] focus-visible:outline-2 focus-visible:outline-[var(--library-accent)]"><LibraryIcon file="quran.svg" label={language === "kn" ? "ಕುರ್‌ಆನ್ ಅಗತ್ಯ ಪಠಣಗಳು" : "Quran Essentials"} className="size-9" /><span className="min-w-0 flex-1"><span className="block font-serif text-base font-semibold">{language === "kn" ? "ಕುರ್‌ಆನ್ ಅಗತ್ಯ ಪಠಣಗಳು" : "Quran Essentials"}</span><span className="block text-xs library-muted">{language === "kn" ? "ಆಯ್ದ ಸೂರಾಗಳು ಮತ್ತು ಆಯತ್‌ಗಳು" : "Selected Surahs and Ayahs"}</span></span><ChevronRight size={18} /></Link>
    {!restoreReady ? <p role="status" className="mx-4 mt-5 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-4 py-5 text-center text-sm library-muted">{t.loading}</p> : selectedCategoryId === "routine" ? <section className="px-4 pt-5" aria-labelledby="devotional-routine-heading">
      <div className="mb-3 flex items-baseline justify-between gap-2"><h2 id="devotional-routine-heading" className="font-serif text-xl font-semibold">{routineButtonLabel}</h2><span className="text-xs library-muted">{todayLabel}</span></div>
      {routineEntries.length ? <ul className="space-y-2.5">{routineEntries.map((entry) => {
        const progress = getDevotionalCounterProgress(state.devotionalProgressById, entry.contentId);
        const todayCount = Number(progress.dailyCounts[todayKey]) || 0;
        const dailyTarget = routinePreferences.dailyTargetsById[entry.contentId] || null;
        const activeReminders = remindersForEntry(entry.contentId);
        return <li key={entry.contentId} className="rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3 py-2 text-[var(--library-primary)] shadow-[var(--mobile-shadow-card)]">
          <div className="flex min-h-11 items-center gap-2"><Link href={`/app/library/${encodeURIComponent(entry.contentId)}`} onClick={() => openRoutineEntry(entry)} className="min-w-0 flex-1 rounded-lg py-1 font-serif text-[15px] font-semibold leading-5">{language === "kn" ? entry.headingKn : entry.headingEn}</Link><span className="shrink-0 text-sm font-semibold tabular-nums">{todayCount}{dailyTarget ? ` / ${dailyTarget}` : ""}</span><button type="button" onClick={() => openDailyTarget(entry)} aria-label={language === "kn" ? "ದೈನಂದಿನ ಗುರಿ ಬದಲಿಸಿ" : "Set daily target"} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--library-primary)]"><Settings2 size={18} /></button></div>
          {dailyTarget && <div role="progressbar" aria-label={language === "kn" ? "ಇಂದಿನ ವೈಯಕ್ತಿಕ ಗುರಿ ಪ್ರಗತಿ" : "Today's personal target progress"} aria-valuemin={0} aria-valuemax={dailyTarget} aria-valuenow={Math.min(todayCount, dailyTarget)} className="mb-1 h-1 overflow-hidden rounded-full bg-[var(--library-rule)]"><div className="h-full rounded-full bg-[var(--library-accent)]" style={{ width: `${Math.min(100, todayCount / dailyTarget * 100)}%` }} /></div>}
          {activeReminders.length > 0 && <p className="flex items-center gap-1.5 pb-1 text-[11px] library-muted"><Bell size={13} />{activeReminders.map((reminder) => reminder.frequency === "once" ? (language === "kn" ? "ಒಮ್ಮೆ" : "Once") : reminder.frequency === "daily" ? (language === "kn" ? "ಪ್ರತಿದಿನ" : "Daily") : (language === "kn" ? "ವಾರಕ್ಕೊಮ್ಮೆ" : "Weekly")).join(" · ")}</p>}
        </li>;
      })}</ul> : <p className="rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-4 py-5 text-center text-sm library-muted">{language === "kn" ? "ಜ್ಞಾಪನೆ ಅಥವಾ ದೈನಂದಿನ ಗುರಿ ಸೇರಿಸಿದ ಬರಹಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ." : "Devotionals with reminders or daily targets appear here."}</p>}
    </section> : selectedCategory || selectedCategoryId === "saved" ? <section className="px-4 pt-5" aria-labelledby="selected-library-category">
      <div className="mb-3 flex items-center gap-3"><MobileBackButton onClick={() => { setSelectedCategoryId(null); setReturningFromReader(false); saveContext({ selectedCategoryId: null, libraryScrollY: window.scrollY, devotionalReaderReturn: null }); }} label={language === "kn" ? "ಸಂಗ್ರಹಗಳಿಗೆ ಹಿಂತಿರುಗಿ" : "Back to collections"} />{selectedCategory && <span className="grid size-9 shrink-0 place-items-center text-[var(--library-primary)]"><LibraryIcon file={libraryIconById[selectedCategory.id]} label={currentHeading} className="size-8" /></span>}<div className="min-w-0 flex-1"><h2 id="selected-library-category" className="font-serif text-xl font-semibold">{currentHeading}</h2><p className="text-xs library-muted">{categoryEntries.length} {language === "kn" ? "ಬರಹಗಳು" : categoryEntries.length === 1 ? "published entry" : "published entries"}</p></div></div>
      {(selectedCategory || categoryEntries.length > 0) && <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input value={categorySearch} onChange={(event) => changeCategorySearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>}
      {categoryEntries.length ? <div className="mt-3 space-y-3" aria-label={language === "kn" ? "ವಿಷಯಗಳ ವಿಭಾಗಗಳು" : "Topic sections"}>{visibleTopicGroups.map((group) => {
        const sectionId = `devotional-topic-${group.categoryId}-${group.topicId || "uncategorized"}`;
        const expandedByCategory = state.expandedTopicSectionsByCategory || {};
        const expanded = isDevotionalTopicGroupExpanded(group, expandedByCategory);
        const numberById = new Map(group.entries.map((entry, index) => [entry.contentId, index + 1]));
        const topicLabel = group.topic ? (language === "kn" ? group.topic.labelKn : group.topic.labelEn) : (language === "kn" ? "ವಿಷಯವಿಲ್ಲದ ಬರಹಗಳು" : "Uncategorized");
        const sectionLabel = selectedCategoryId === "saved" ? `${topicLabel} · ${language === "kn" ? categoryFor(group.categoryId)?.labelKn : categoryFor(group.categoryId)?.labelEn}` : topicLabel;
        const lastViewedEntryId = state.lastViewedEntryByCategory?.[group.categoryId]
          || (entries.find((entry) => entry.contentId === state.entryId)?.categoryId === group.categoryId ? state.entryId : null);
        return <section key={group.key} className="overflow-hidden rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)]">
          <h3><button type="button" aria-expanded={expanded} aria-controls={sectionId} onClick={() => toggleTopicSection(group)} className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-[var(--library-primary)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--library-accent)]"><span className="min-w-0 flex-1 font-serif text-[15px] font-semibold leading-5">{sectionLabel}</span><span className="shrink-0 rounded-full bg-[var(--library-background)] px-2 py-0.5 text-xs font-medium tabular-nums text-[var(--library-muted)]">{group.visibleEntries.length}</span><ChevronDown size={17} className={`shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" /></button></h3>
          <div id={sectionId} hidden={!expanded} className="border-t border-[var(--library-rule)] px-2 py-2"><ul className="space-y-2.5">{group.visibleEntries.map((entry) => <EntryCard key={entry.contentId} entry={entry} language={language} number={numberById.get(entry.contentId)} lastViewed={lastViewedEntryId === entry.contentId} lastViewedRef={lastViewedEntryId === entry.contentId ? lastViewedEntryRef : undefined} saved={savedSet.has(entry.contentId)} onToggleSave={toggleSaved} onOpen={(item) => prepareReader(item, selectedCategoryId === "saved")} />)}</ul></div>
        </section>;
      })}</div> : <div className="mt-4 rounded-2xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-5 py-7 text-center"><p className="font-serif text-lg font-semibold">{selectedCategoryId === "saved" ? (language === "kn" ? "ಇನ್ನೂ ಉಳಿಸಿದ ಬರಹಗಳಿಲ್ಲ" : "No saved devotionals yet") : (language === "kn" ? "ಹೊಂದಾಣಿಕೆಯ ಪ್ರಕಟಿತ ಬರಹಗಳಿಲ್ಲ" : "No matching published entries")}</p><p className="mt-1 text-sm library-muted">{selectedCategoryId === "saved" ? savedEmpty : (language === "kn" ? "ಬೇರೆ ವಿಷಯ ಅಥವಾ ಹುಡುಕಾಟ ಪದವನ್ನು ಪ್ರಯತ್ನಿಸಿ." : "Try another topic or search term.")}</p></div>}
    </section> : groups.map(({ key, ids }) => <section key={key} className="px-4 pt-5"><div className="mb-2 flex items-center gap-3"><h2 className="shrink-0 font-serif text-lg font-semibold">{t.groups[key]}</h2><span className="h-px flex-1 bg-[var(--library-rule)]" /></div><div className={`grid gap-2.5 ${key === "occasions" ? "grid-cols-2" : "grid-cols-3"}`}>{ids.map((id) => <CategoryTile key={id} category={categoryFor(id)} language={language} onSelect={() => selectCategory(id)} />)}</div></section>)}
    {status.offline && <p className="px-4 pt-5 text-center text-xs library-muted">{t.offline}</p>}
    <MobileBottomSheet open={Boolean(targetEntry)} title={language === "kn" ? "ದೈನಂದಿನ ಗುರಿ" : "Daily target"} onClose={() => setTargetEntry(null)}>
      <form onSubmit={saveDailyTarget} className="flex items-end gap-2"><label className="min-w-0 flex-1 text-sm font-semibold">{language === "kn" ? "ವೈಯಕ್ತಿಕ ಎಣಿಕೆ" : "Personal count"}<input type="text" inputMode="numeric" pattern="[0-9]*" value={dailyTargetDraft} onChange={(event) => setDailyTargetDraft(event.target.value)} placeholder={language === "kn" ? "ಗುರಿ ಇಲ್ಲ" : "No target"} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-base" /></label><button type="submit" className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)]">{language === "kn" ? "ಉಳಿಸಿ" : "Save"}</button></form>
    </MobileBottomSheet>
  </main>;
}
