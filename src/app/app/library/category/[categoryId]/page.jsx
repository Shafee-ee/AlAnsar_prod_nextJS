"use client";

import Link from "next/link";
import { Bookmark, Search } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAppLanguage } from "../../../AppLanguageContext";
import { useAppearance } from "../../../AppearanceContext";
import { DEVOTIONAL_CATEGORIES, canonicalDevotionalCategoryId } from "../../../../../lib/devotionalCategories";
import { toggleSavedDevotionalId } from "../../../../../lib/devotionalLocalStore";
import { useDevotionalLibrary } from "../../../features/devotionals/useDevotionalLibrary";
import { devotionalCopy } from "../../../features/devotionals/devotionalCopy";
import LibraryIcon, { libraryIconById } from "../../../features/devotionals/LibraryIcons";
import { MobileBackButton } from "../../../components/MobilePrimitives";

export default function DevotionalCategoryPage() {
  const { language } = useAppLanguage();
  const { theme } = useAppearance();
  const t = devotionalCopy[language];
  const params = useParams();
  const categoryId = canonicalDevotionalCategoryId(params.categoryId);
  const category = DEVOTIONAL_CATEGORIES.find((item) => item.id === categoryId);
  const { entries, topics: allTopics, state, updateState, status } = useDevotionalLibrary();
  const [search, setSearch] = useState("");
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const iconFile = category ? libraryIconById[category.id] : null;
  const savedIds = Array.isArray(state.savedDevotionalIds) ? state.savedDevotionalIds : [];
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const topics = useMemo(() => allTopics.filter((topic) => canonicalDevotionalCategoryId(topic.categoryId) === categoryId && topic.active !== false), [allTopics, categoryId]);
  const visible = useMemo(() => entries.filter((entry) => (
    canonicalDevotionalCategoryId(entry.categoryId) === categoryId
    && (!savedOnly || savedSet.has(entry.contentId))
    && (selectedTopic === "all" || entry.topicId === selectedTopic)
    && (!search.trim() || `${entry.headingEn} ${entry.headingKn}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  )), [categoryId, entries, savedOnly, savedSet, search, selectedTopic]);
  function toggleSaved(id) { void updateState({ savedDevotionalIds: toggleSavedDevotionalId(savedIds, id) }); }
  function openEntry(entry) { void updateState({ entryId: entry.contentId, selectedCategoryId: categoryId, selectedTopicId: selectedTopic, savedOnly, categorySearch: search, libraryScrollY: window.scrollY }); }
  const chipClass = (active) => `shrink-0 rounded-full border px-3.5 py-2 text-sm font-semibold ${active ? "border-[var(--library-strong-surface)] bg-[var(--library-strong-surface)] text-[var(--library-on-strong)]" : "border-[var(--library-rule)] bg-[var(--library-surface)] text-[var(--library-primary)]"}`;
  if (!category || !iconFile) return <main data-theme={theme} className="al-library-shell min-h-screen px-4 pt-[calc(var(--mobile-safe-top)+4px)]"><MobileBackButton href="/app/library" label={t.back} /><p className="border-t border-[var(--library-rule)] py-6 text-sm library-muted">{t.empty}</p></main>;
  return <main data-theme={theme} className="al-library-shell min-h-screen pb-[calc(1.5rem+var(--mobile-safe-bottom))] pt-[calc(var(--mobile-safe-top)+4px)]"><header className="flex items-center gap-3 border-b border-[var(--library-rule)] px-4 pb-3 pt-2"><MobileBackButton href="/app/library" label={t.back} /><span className="grid size-9 place-items-center text-[var(--library-primary)]"><LibraryIcon file={iconFile} label={language === "kn" ? category.labelKn : category.labelEn} className="size-8" /></span><div className="min-w-0 flex-1"><h1 className="font-serif text-xl font-semibold">{language === "kn" ? category.labelKn : category.labelEn}</h1></div></header><section className="px-4 pt-4"><div aria-label={language === "kn" ? "ವಿಷಯಗಳು" : "Topics"} className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1"><button type="button" onClick={() => { setSelectedTopic("all"); setSavedOnly(false); }} aria-pressed={selectedTopic === "all" && !savedOnly} className={chipClass(selectedTopic === "all" && !savedOnly)}>{language === "kn" ? "ಎಲ್ಲ" : "All"}</button><button type="button" onClick={() => setSavedOnly(true)} aria-pressed={savedOnly} className={chipClass(savedOnly)}>{language === "kn" ? "ಉಳಿಸಿದವು" : "Saved"}</button>{topics.map((topic) => <button type="button" key={topic.topicId} onClick={() => { setSelectedTopic(topic.topicId); setSavedOnly(false); }} aria-pressed={!savedOnly && selectedTopic === topic.topicId} className={chipClass(!savedOnly && selectedTopic === topic.topicId)}>{language === "kn" ? topic.labelKn : topic.labelEn}</button>)}</div><label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><p className="mt-3 text-xs library-muted">{visible.length} {language === "kn" ? "ಬರಹಗಳು" : visible.length === 1 ? "published entry" : "published entries"}</p></section>{status.loading && !entries.length ? <p role="status" className="px-4 py-8 text-sm library-muted">{t.loading}</p> : visible.length ? <ul className="mt-3 space-y-2 px-4">{visible.map((entry) => <li key={entry.contentId} className="rounded-xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-3 py-1 shadow-[var(--mobile-shadow-card)]"><div className="flex min-h-11 items-center gap-2"><Link href={`/app/library/${encodeURIComponent(entry.contentId)}`} onClick={() => openEntry(entry)} className="min-w-0 flex-1 rounded-lg py-1 font-serif text-[15px] font-semibold leading-5">{language === "kn" ? entry.headingKn : entry.headingEn}</Link><button type="button" onClick={() => toggleSaved(entry.contentId)} aria-label={savedSet.has(entry.contentId) ? (language === "kn" ? "ಉಳಿಸಿದ ಬರಹದಿಂದ ತೆಗೆದುಹಾಕಿ" : "Remove from saved devotionals") : (language === "kn" ? "ಬರಹವನ್ನು ಉಳಿಸಿ" : "Save devotional")} aria-pressed={savedSet.has(entry.contentId)} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--library-primary)]"><Bookmark size={18} fill={savedSet.has(entry.contentId) ? "currentColor" : "none"} /></button></div></li>)}</ul> : <div className="mx-4 mt-4 rounded-2xl border border-[var(--library-rule)] bg-[var(--library-surface)] px-5 py-7 text-center"><p className="font-serif text-lg font-semibold">{savedOnly ? (language === "kn" ? "ಇನ್ನೂ ಉಳಿಸಿದ ಬರಹಗಳಿಲ್ಲ" : "No saved devotionals in this collection") : t.noResults}</p></div>}</main>;
}
