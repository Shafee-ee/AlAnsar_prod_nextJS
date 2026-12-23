"use client";

import { ArrowRight, ChevronRight, MessageCircle, Search, Send, Star } from "lucide-react";
import Link from "next/link";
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
  return <section aria-labelledby="home-keli-nodi-heading" className="keli-nodi-ocean overflow-hidden rounded-[20px]">
    <div className="relative z-[1] px-3 pt-3 pb-2.5">
      <div className="flex items-center gap-2">
        <MessageCircle size={19} className="shrink-0 text-white" aria-hidden="true" />
        <h2 id="home-keli-nodi-heading" className="min-w-0 flex-1 text-[16px] font-bold leading-5 text-white">{t.keliNodi}</h2>
      </div>
      <p className="mt-0.5 text-xs leading-4 text-white">{t.keliNodiSubtitle}</p>
      <form onSubmit={search} className="mt-2 flex min-h-11 items-center gap-2 rounded-[13px] bg-white p-1">
        <Search size={18} className="ml-2 shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t.searchLabel} placeholder={t.searchPlaceholder} className="min-w-0 flex-1 bg-transparent px-1 text-[14px] text-[#092D50] outline-none placeholder:text-slate-500" />
        <button type="submit" disabled={!query.trim()} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[9px] bg-[var(--mobile-interactive)] px-3 text-[13px] font-semibold text-[var(--mobile-on-brand)] transition-colors duration-[var(--mobile-motion-fast)] hover:bg-[var(--mobile-interactive-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Send size={14} aria-hidden="true" />{t.search}</button>
      </form>
      <div className="my-2.5 flex items-center gap-2.5" aria-hidden="true">
        <span className="h-px flex-1 bg-white/35" />
        <span className="text-[10px] font-semibold tracking-[0.12em] text-white/80">{t.or}</span>
        <span className="h-px flex-1 bg-white/35" />
      </div>
      <Link href="/app/qna/submit" className="flex min-h-[64px] w-full min-w-0 items-center gap-2.5 rounded-[13px] bg-white px-3 py-2.5 text-left text-[#092D50] shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <MessageCircle size={20} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-5">{t.askQuestion}</span>
          <span className="mt-0.5 block text-xs leading-4 text-[#42566E]">{t.askQuestionDescription}</span>
        </span>
        <ArrowRight size={18} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />
      </Link>
    </div>
    <div className="relative z-[1] px-3 pb-3">
      {dailyStatus === "error" ? <div className="keli-nodi-glass flex items-start gap-2 rounded-[13px] border border-[#FFFFFF30] bg-[#FFFFFF13] px-3 py-2.5">
        <Star size={17} className="mt-0.5 shrink-0 text-[#F4DB9E]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold leading-4 text-[#F4DB9E]">{t.questionOfDay}</p>
          <div className="flex items-start gap-2">
            <p role="alert" className="min-w-0 flex-1 text-[13px] font-medium leading-5 text-white">{t.dailyQuestionError}</p>
            <button type="button" onClick={() => void dailySnapshot.refresh(true)} className="min-h-8 shrink-0 rounded-md px-2 text-xs font-semibold text-white underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-white">{t.dailyQuestionRetry}</button>
          </div>
        </div>
      </div> : <Link href={daily?.id ? `/app/qna?answer=${encodeURIComponent(daily.id)}` : "/app/qna"}
        className="keli-nodi-glass mt-0.5 flex items-start gap-2 rounded-[13px] border border-[#FFFFFF30] bg-[#FFFFFF13] px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <Star size={17} className="mt-0.5 shrink-0 text-[#F4DB9E]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold leading-4 text-[#F4DB9E]">{t.questionOfDay}</span>
          <span className="mt-1 line-clamp-3 whitespace-normal break-words [overflow-wrap:anywhere] text-[14px] font-semibold leading-[1.5] text-white">{dailyStatus === "loading" ? t.dailyQuestionLoading : dailyStatus === "unavailable" ? t.dailyQuestionUnavailable : daily.question}</span>
          <span className="mt-1 inline-flex min-h-8 items-center gap-0.5 text-xs font-semibold text-white">{t.readAnswer}<ChevronRight size={15} aria-hidden="true" /></span>
        </span>
      </Link>}
    </div>
  </section>;
}
