"use client";

import Link from "next/link";
import { ChevronRight, Newspaper } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import PublicationCarousel from "../PublicationCarousel";
import { DigiPaperCover, IssueDate } from "./DigiPaperCover";
import { archivePath, archiveQuery } from "./digiPaperCopy";
import { homeCopy } from "../home/homeCopy";

export default function LatestDigiPaperCard() {
  const { language } = useAppLanguage();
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

  const slides = useMemo(() => {
    const available = result?.issues || [];
    const findIssue = (type) => available.find((issue) => issue.type === type) || null;
    return [
      { id: "home-weekly", slug: "home-weekly", label: home.weekly, issue: findIssue("weekly") },
      { id: "home-monthly", slug: "home-monthly", label: home.moilanjee, issue: findIssue("monthly") },
      { id: "home-yearly-slot", slug: "home-yearly-slot", label: home.yearly, issue: null, unavailable: true },
    ];
  }, [home.moilanjee, home.weekly, home.yearly, result]);

  function hrefFor(slide) {
    const issue = slide.issue;
    if (!issue) return archivePath;
    const year = new Date(issue.publishDate).getUTCFullYear();
    return `${archivePath}/${encodeURIComponent(issue.slug)}?${archiveQuery({ type: issue.type, year, lang: language })}`;
  }

  const slideLabel = (index, total) => home.publicationSlide(index, total);
  const status = !result ? home.publicationLoading : result.error ? home.publicationError : home.publicationEmpty;

  return <section aria-labelledby="home-digipaper-heading">
    <MobileSectionHeading id="home-digipaper-heading" className="mb-1 text-[14px]">
      <Link href={archivePath} prefetch={false} className="flex min-h-9 items-center justify-between gap-1 rounded-lg text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
        <span className="min-w-0">{home.digiPaper}</span><ChevronRight size={15} className="shrink-0" aria-hidden="true" />
      </Link>
    </MobileSectionHeading>
    <PublicationCarousel snap title={home.digiPaper} items={slides} hrefFor={hrefFor} slideLabel={slideLabel}
      linkClass="flex flex-col overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]"
      renderSlide={(slide) => slide.issue ? <>
        <div className="h-[102px] w-full shrink-0 bg-[var(--mobile-surface-secondary)]">
          <DigiPaperCover src={slide.issue.coverImageUrl} className="size-full" frame={false} />
        </div>
        <div className="min-h-0 flex-1 px-2.5 pt-2">
          <h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
          <IssueDate date={slide.issue.publishDate} language={language} className="mt-1 block truncate text-[11px] leading-4 text-[var(--mobile-text-muted)]" />
        </div>
      </> : <>
        <div className="grid h-[102px] w-full shrink-0 place-items-center bg-[var(--mobile-surface-secondary)] text-[var(--mobile-brand)]"><Newspaper size={24} aria-hidden="true" /></div>
        <div className="min-h-0 flex-1 px-2.5 pt-2">
          <h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
          <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[var(--mobile-text-muted)]">{slide.unavailable ? home.yearlyUnavailable : status}</p>
        </div>
      </>} />
  </section>;
}
