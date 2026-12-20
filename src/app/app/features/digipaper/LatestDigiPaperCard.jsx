"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import { DigiPaperCover, IssueDate } from "./DigiPaperCover";
import { archivePath, archiveQuery, digiPaperCopy } from "./digiPaperCopy";
import { homeCopy } from "../home/homeCopy";

export default function LatestDigiPaperCard() {
  const { language } = useAppLanguage();
  const t = digiPaperCopy[language];
  const home = homeCopy[language];
  const [result, setResult] = useState(null);

  useEffect(() => {
    let controller;
    async function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch("/api/digipaper/latest", { cache: "no-store", signal: request.signal });
        if (!response.ok) throw new Error("DigiPaper request failed.");
        const data = await response.json();
        if (!request.signal.aborted) setResult(data);
      } catch {
        if (!request.signal.aborted) setResult((previous) => previous?.issues?.length ? previous : { error: true });
      }
    }
    function refreshOnReturn() { if (document.visibilityState === "visible") refresh(); }
    refresh();
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => { controller?.abort(); document.removeEventListener("visibilitychange", refreshOnReturn); };
  }, []);

  const issues = useMemo(() => {
    const available = result?.issues || [];
    const choose = (type) => available.find((issue) => issue.type === type);
    return [{ key: "weekly", label: home.weekly, issue: choose("weekly") }, { key: "monthly", label: home.moilanjee, issue: choose("monthly") }];
  }, [home.moilanjee, home.weekly, result]);
  function hrefFor(issue) {
    const year = new Date(issue.publishDate).getUTCFullYear();
    return `${archivePath}?${archiveQuery({ type: issue.type, year, lang: language })}`;
  }
  const status = !result ? home.publicationLoading : result.error ? home.publicationError : home.publicationEmpty;

  return <section aria-labelledby="home-digipaper-heading">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <MobileSectionHeading id="home-digipaper-heading">{home.digiPaper}</MobileSectionHeading>
      <Link href={archivePath} prefetch={false} className="flex min-h-9 shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{home.viewAll}<ChevronRight size={15} aria-hidden="true" /></Link>
    </div>
    <div className="grid grid-cols-2 gap-2">
      {issues.map(({ key, label, issue }) => issue ? <Link key={key} href={hrefFor(issue)} prefetch={false} className="min-w-0 overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
        <DigiPaperCover src={issue.coverImageUrl} className="aspect-[3/4]" frame={false} />
        <div className="p-2.5"><h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{label}</h3><IssueDate date={issue.publishDate} language={language} className="mt-1 block truncate text-[11px] text-[var(--mobile-text-muted)]" /></div>
      </Link> : <Link key={key} href={archivePath} prefetch={false} className="flex min-h-28 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-center text-xs text-[var(--mobile-text-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
        <span className="grid aspect-[3/4] w-full max-w-28 place-items-center rounded-lg bg-[var(--mobile-surface-secondary)]"><span className="text-[var(--mobile-brand)]">{label}</span></span>
        <span>{status}</span>
      </Link>)}
    </div>
  </section>;
}
