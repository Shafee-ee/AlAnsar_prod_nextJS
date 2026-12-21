"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import ArabicReader from "@/components/ArabicReader";
import { useAppLanguage } from "../../AppLanguageContext";
import { useDevotionalLibrary } from "../../features/devotionals/useDevotionalLibrary";
import { devotionalCopy } from "../../features/devotionals/devotionalCopy";

export default function DevotionalReaderPage() {
  const { language } = useAppLanguage();
  const t = devotionalCopy[language];
  const { contentId } = useParams();
  const { entries, categories, state, updateState, status } = useDevotionalLibrary();
  const index = entries.findIndex((entry) => entry.contentId === contentId);
  const entry = entries[index];
  const category = useMemo(() => categories.find((item) => item.categoryId === entry?.categoryId), [categories, entry]);
  useEffect(() => {
    if (entry && state.entryId !== entry.contentId) void updateState({ entryId: entry.contentId });
  }, [entry, state.entryId, updateState]);
  if (status.loading && !entry) return <main className="min-h-[calc(100dvh-190px)] bg-[#0B477F] p-5 text-white">{t.loading}</main>;
  if (!entry) return <main className="min-h-[calc(100dvh-190px)] bg-[#E8EFF5] p-5"><Link href="/app/library" className="font-semibold text-[var(--mobile-brand)]">{t.back}</Link><p className="mt-6 text-sm text-[#42566E]">{t.empty}</p></main>;
  return <main className="min-h-[calc(100dvh-190px)] bg-[linear-gradient(180deg,#0B477F_0%,#E8EFF5_35%,#F6F8FA_100%)] px-[14px] pb-8"><header className="flex items-center gap-3 pb-4 pt-2 text-white"><Link href="/app/library" className="grid size-10 place-items-center rounded-full border border-white/35" aria-label={t.back}>←</Link><span className="font-serif text-xl font-semibold">{t.title}</span></header><ArabicReader entry={entry} categoryLabel={language === "kn" ? category?.labelKn : category?.labelEn} language={language} previous={entries[index - 1]} next={entries[index + 1]} onPrevious={() => void updateState({ entryId: entries[index - 1]?.contentId })} onNext={() => void updateState({ entryId: entries[index + 1]?.contentId })} state={state} updateState={updateState} /></main>;
}
