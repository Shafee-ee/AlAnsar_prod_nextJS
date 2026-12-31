"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import ArabicReader from "@/components/ArabicReader";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppearance } from "../../AppearanceContext";
import { useDevotionalLibrary } from "../../features/devotionals/useDevotionalLibrary";
import { toggleSavedDevotionalId } from "../../../../lib/devotionalLocalStore";
import { devotionalCopy } from "../../features/devotionals/devotionalCopy";
import { MobileBackButton } from "../../components/MobilePrimitives";
import { isFullPageDevotionalCategory } from "@/lib/devotionalTypography";

export default function DevotionalReaderPage() {
  const { language } = useAppLanguage();
  const { theme } = useAppearance();
  const t = devotionalCopy[language];
  const { contentId } = useParams();
  const router = useRouter();
  const { entries, categories, state, updateState, status } = useDevotionalLibrary();
  const entry = entries.find((item) => item.contentId === contentId);
  const category = useMemo(() => categories.find((item) => item.categoryId === entry?.categoryId), [categories, entry]);
  const topicLabel = language === "kn"
    ? entry?.topicLabelKn || entry?.topicLabelEn || entry?.topicId
    : entry?.topicLabelEn || entry?.topicLabelKn || entry?.topicId;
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
  if (!entry) return <main data-theme={theme} className="al-library-shell min-h-[100dvh] px-4 pt-[calc(var(--mobile-safe-top)+12px)]"><MobileBackButton href="/app/library" label={t.back} /><p className="mt-6 text-sm library-muted">{t.empty}</p></main>;
  const isMoulid = entry.categoryId === "moulid" || (Array.isArray(entry.moulidBlocks) && entry.moulidBlocks.length > 0);
  const isFullPage = isFullPageDevotionalCategory(entry.categoryId) && !isMoulid;
  return <main data-theme={theme} className={`al-library-shell ${isFullPage ? "al-fullpage-reader-shell px-0" : "min-h-[100dvh] px-3 pb-5 pt-[calc(var(--mobile-safe-top)+4px)] sm:px-4"}`}><ArabicReader entry={entry} categoryLabel={language === "kn" ? category?.labelKn : category?.labelEn} topicLabel={topicLabel} position={index >= 0 ? `${index + 1} / ${topicEntries.length}` : ""} language={language} previous={previous} next={next} onPrevious={() => openEntry(previous)} onNext={() => openEntry(next)} state={state} updateState={updateState} isSaved={isSaved} onToggleSaved={toggleSaved} onBack={() => router.push("/app/library")} /></main>;
}
