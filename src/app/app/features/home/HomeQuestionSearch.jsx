"use client";

import Link from "next/link";
import { ChevronRight, MessageCircle, Search, Send, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { useHomeSnapshot } from "./HomeSnapshotProvider";
import { currentHomeDateKey } from "./homeSnapshotStore";
import { homeCopy } from "./homeCopy";

export default function HomeQuestionSearch() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [dateKey, setDateKey] = useState(() => currentHomeDateKey());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextDateKey = currentHomeDateKey();
      setDateKey((current) => current === nextDateKey ? current : nextDateKey);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const dailySnapshot = useHomeSnapshot(`question-of-day:${language}:${dateKey}`, async () => {
    const response = await fetch(`/api/question-of-day?lang=${language}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Question of the Day unavailable");
    return response.json();
  }, { freshForMs: 60_000 });

  function search(event) {
    event.preventDefault();
    const value = query.trim();
    if (value) router.push(`/app/qna?query=${encodeURIComponent(value)}`);
  }

  const daily = dailySnapshot.data?.question || null;
  const dailyStatus = dailySnapshot.hasData
    ? daily ? "available" : "unavailable"
    : dailySnapshot.error ? "error" : "loading";
  return <section aria-labelledby="home-keli-nodi-heading" className="overflow-hidden rounded-[18px] border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
    <div className="px-3 pt-2.5 pb-2">
      <div className="mb-2 flex items-center gap-2">
        <MessageCircle size={18} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <h2 id="home-keli-nodi-heading" className="min-w-0 flex-1 text-[16px] font-bold leading-5 text-[var(--mobile-brand)]">{t.keliNodi}</h2>
        <Link href="/app/qna/submit" className="min-h-9 shrink-0 rounded-lg px-2 py-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.askQuestion}</Link>
      </div>
      <form onSubmit={search} className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] p-1">
        <Search size={18} className="ml-2 shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t.searchLabel} placeholder={t.searchPlaceholder} className="min-w-0 flex-1 bg-transparent px-1 text-[14px] text-[var(--mobile-text)] outline-none placeholder:text-[var(--mobile-text-muted)]" />
        <button type="submit" disabled={!query.trim()} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--mobile-interactive)] px-3 text-[13px] font-semibold text-[var(--mobile-on-brand)] transition-colors duration-[var(--mobile-motion-fast)] hover:bg-[var(--mobile-interactive-hover)] disabled:cursor-not-allowed disabled:bg-[var(--mobile-disabled)] disabled:text-[var(--mobile-text)] disabled:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]"><Send size={14} aria-hidden="true" />{t.search}</button>
      </form>
    </div>
    <div className="px-3 pb-3">
      {dailyStatus === "error" ? <div className="flex items-start gap-2 rounded-xl bg-[var(--mobile-selected)] px-3 py-2.5">
        <Star size={17} className="mt-0.5 shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold leading-4 text-[var(--mobile-text-muted)]">{t.questionOfDay}</p>
          <div className="flex items-start gap-2">
            <p role="alert" className="min-w-0 flex-1 text-[13px] font-medium leading-5 text-[var(--mobile-text)]">{t.dailyQuestionError}</p>
            <button type="button" onClick={() => void dailySnapshot.refresh(true)} className="min-h-8 shrink-0 rounded-md px-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.dailyQuestionRetry}</button>
          </div>
        </div>
      </div> : <Link href={daily?.id ? `/app/qna?answer=${encodeURIComponent(daily.id)}` : "/app/qna"}
        className="mt-1 flex items-start gap-2 rounded-xl bg-[var(--mobile-selected)] px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
        <Star size={17} className="mt-0.5 shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold leading-4 text-[var(--mobile-text-muted)]">{t.questionOfDay}</span>
          <span className="mt-1 block whitespace-normal break-words [overflow-wrap:anywhere] text-[14px] font-semibold leading-[1.5] text-[var(--mobile-text)]">{dailyStatus === "loading" ? t.dailyQuestionLoading : dailyStatus === "unavailable" ? t.dailyQuestionUnavailable : daily.question}</span>
          <span className="mt-1 inline-flex min-h-8 items-center gap-0.5 text-xs font-semibold text-[var(--mobile-brand)]">{t.readAnswer}<ChevronRight size={15} aria-hidden="true" /></span>
        </span>
      </Link>}
    </div>
  </section>;
}
