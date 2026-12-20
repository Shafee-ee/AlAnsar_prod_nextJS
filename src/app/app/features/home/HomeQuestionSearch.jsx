"use client";

import Link from "next/link";
import { ChevronRight, Search, Send, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { QUESTION_OF_DAY_INITIAL_STATE, questionOfDayFailure, questionOfDaySuccess } from "../../../../lib/questionOfDayClientState";
import { homeCopy } from "./homeCopy";

export default function HomeQuestionSearch() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [dailyState, setDailyState] = useState(QUESTION_OF_DAY_INITIAL_STATE);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setDailyState(QUESTION_OF_DAY_INITIAL_STATE);
    fetch(`/api/question-of-day?lang=${language}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Question of the Day unavailable")))
      .then((data) => { if (!controller.signal.aborted) setDailyState(questionOfDaySuccess(data)); })
      .catch(() => { if (!controller.signal.aborted) setDailyState(questionOfDayFailure()); });
    return () => controller.abort();
  }, [language, retry]);

  function search(event) {
    event.preventDefault();
    const value = query.trim();
    if (value) router.push(`/app/qna?query=${encodeURIComponent(value)}`);
  }

  const daily = dailyState.question;
  return <section aria-labelledby="home-keli-nodi-heading" className="overflow-hidden rounded-[18px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
    <div className="px-3 pt-2.5 pb-2">
      <div className="mb-2 flex items-center gap-2">
        <h2 id="home-keli-nodi-heading" className="min-w-0 flex-1 text-[16px] font-bold leading-5 text-[var(--mobile-brand)]">{t.keliNodi}</h2>
        <Link href="/app/qna/submit" className="min-h-9 shrink-0 rounded-lg px-2 py-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.askQuestion}</Link>
      </div>
      <form onSubmit={search} className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] p-1">
        <Search size={18} className="ml-2 shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t.searchLabel} placeholder={t.searchPlaceholder} className="min-w-0 flex-1 bg-transparent px-1 text-[14px] text-[var(--mobile-text)] outline-none placeholder:text-[var(--mobile-text-muted)]" />
        <button type="submit" disabled={!query.trim()} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--mobile-header)] px-3 text-[13px] font-semibold text-[var(--mobile-on-header)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]"><Send size={14} aria-hidden="true" />{t.search}</button>
      </form>
    </div>
    <div className="flex min-h-12 items-center gap-2 border-t border-[var(--mobile-divider)] px-3 py-2">
      <Star size={17} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold leading-4 text-[var(--mobile-text-muted)]">{t.questionOfDay}</p>
        {dailyState.status === "error" ? <div className="flex items-center gap-2"><p role="alert" className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--mobile-text)]">{t.dailyQuestionError}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="min-h-8 shrink-0 rounded-md px-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.dailyQuestionRetry}</button></div> : <Link href={daily?.id ? `/app/qna?answer=${encodeURIComponent(daily.id)}` : "/app/qna"} className="block truncate text-[13px] font-semibold leading-5 text-[var(--mobile-text)]">{dailyState.status === "loading" ? t.dailyQuestionLoading : dailyState.status === "unavailable" ? t.dailyQuestionUnavailable : daily.question}</Link>}
      </div>
      {dailyState.status !== "error" && <ChevronRight size={17} className="shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" />}
    </div>
  </section>;
}
