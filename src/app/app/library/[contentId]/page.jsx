"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import ArabicReader from "@/components/ArabicReader";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppearance } from "../../AppearanceContext";
import { useDevotionalLibrary } from "../../features/devotionals/useDevotionalLibrary";
import { toggleSavedDevotionalId } from "../../../../lib/devotionalLocalStore";
import { devotionalCopy } from "../../features/devotionals/devotionalCopy";

export default function DevotionalReaderPage() {
  const { language } = useAppLanguage();
  const { theme } = useAppearance();
  const t = devotionalCopy[language];
  const { contentId } = useParams();
  const router = useRouter();
  const { entries, categories, state, updateState, status } = useDevotionalLibrary();
  const entry = entries.find((item) => item.contentId === contentId);
  const category = useMemo(() => categories.find((item) => item.categoryId === entry?.categoryId), [categories, entry]);
  const topicEntries = useMemo(() => entry ? entries.filter((item) => item.categoryId === entry.categoryId
    && (!state.selectedTopicId || state.selectedTopicId === "all" || item.topicId === state.selectedTopicId)) : [], [entries, entry, state.selectedTopicId]);
  const index = topicEntries.findIndex((item) => item.contentId === entry?.contentId);
  const previous = index > 0 ? topicEntries[index - 1] : null;
  const next = index >= 0 && index < topicEntries.length - 1 ? topicEntries[index + 1] : null;
  const savedIds = Array.isArray(state.savedDevotionalIds) ? state.savedDevotionalIds : [];
  const isSaved = Boolean(entry && savedIds.includes(entry.contentId));

  useEffect(() => {
    if (entry && state.entryId !== entry.contentId) void updateState({ entryId: entry.contentId });
  }, [entry, state.entryId, updateState]);

  function toggleSaved() {
    if (!entry) return;
    void updateState({ savedDevotionalIds: toggleSavedDevotionalId(savedIds, entry.contentId) });
  }
  function openEntry(target) {
    if (!target) return;
    void updateState({ entryId: target.contentId });
    router.push(`/app/library/${encodeURIComponent(target.contentId)}`);
  }

  if (status.loading && !entry) return <main data-theme={theme} className="al-library-shell min-h-[100dvh] px-4 pt-[calc(var(--mobile-safe-top)+12px)]">{t.loading}</main>;
  if (!entry) return <main data-theme={theme} className="al-library-shell min-h-[100dvh] px-4 pt-[calc(var(--mobile-safe-top)+12px)]"><Link href="/app/library" className="font-semibold text-[var(--mobile-brand)]">{t.back}</Link><p className="mt-6 text-sm library-muted">{t.empty}</p></main>;
  return <main data-theme={theme} className="al-library-shell min-h-[100dvh] px-3 pb-5 pt-[calc(var(--mobile-safe-top)+4px)] sm:px-4"><header className="flex items-center justify-between gap-3 pb-3"><Link href="/app/library" className="grid size-10 place-items-center rounded-full border border-[var(--library-rule)]" aria-label={t.back}>←</Link><span className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{language === "kn" ? category?.labelKn : category?.labelEn}</span><span className="text-xs library-muted">{index >= 0 ? `${index + 1} / ${topicEntries.length}` : ""}</span></header><ArabicReader entry={entry} categoryLabel={language === "kn" ? category?.labelKn : category?.labelEn} language={language} previous={previous} next={next} onPrevious={() => openEntry(previous)} onNext={() => openEntry(next)} state={state} updateState={updateState} isSaved={isSaved} onToggleSaved={toggleSaved} onBack={() => router.push("/app/library")} /></main>;
}
