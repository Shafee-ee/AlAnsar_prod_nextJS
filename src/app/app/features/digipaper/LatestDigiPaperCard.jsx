"use client";

import Link from "next/link";
import { ChevronRight, Newspaper } from "lucide-react";
import { useMemo } from "react";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import PublicationCarousel from "../PublicationCarousel";
import { DigiPaperCover, IssueDate } from "./DigiPaperCover";
import { archivePath, archiveQuery } from "./digiPaperCopy";
import { homeCopy } from "../home/homeCopy";
import { useHomeSnapshot } from "../home/HomeSnapshotProvider";

export default function LatestDigiPaperCard() {
  const { language } = useAppLanguage();
  const home = homeCopy[language];
  const snapshot = useHomeSnapshot("digipaper:latest:public:v1", async () => {
    const response = await fetch("/api/digipaper/latest", { cache: "no-store" });
    if (!response.ok) throw new Error("DigiPaper request failed.");
    return response.json();
  }, { freshForMs: 60_000, refreshInterval: 60_000, refreshOnVisible: true });
  const result = snapshot.hasData ? snapshot.data : snapshot.error ? { error: true } : null;

  const slides = useMemo(() => {
    const available = result?.issues || [];
    const findIssue = (type) => available.find((issue) => issue.type === type) || null;
    const specialIssue = findIssue("special");
    return [
      { id: findIssue("weekly")?.id || "home-weekly", slug: findIssue("weekly")?.slug || "home-weekly", label: home.weekly, issue: findIssue("weekly") },
      { id: findIssue("monthly")?.id || "home-monthly", slug: findIssue("monthly")?.slug || "home-monthly", label: home.moilanjee, issue: findIssue("monthly") },
      { id: specialIssue?.id || "home-special", slug: specialIssue?.slug || "home-special", label: specialIssue?.title || home.special, issue: specialIssue },
    ];
  }, [home.moilanjee, home.special, home.weekly, result]);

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
    <PublicationCarousel snap stateKey="home:digipaper" title={home.digiPaper} items={slides} hrefFor={hrefFor} slideLabel={slideLabel}
      linkClass="flex flex-col overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]"
      renderSlide={(slide, active, prepared) => slide.issue ? <>
        <div className="h-[102px] w-full shrink-0 bg-[var(--mobile-surface-secondary)]">
          <DigiPaperCover src={slide.issue.coverImageUrl} className="size-full" frame={false} eager={active} defer={!prepared} optimized sizes="(max-width: 390px) 42vw, 164px" />
        </div>
        <div className="min-h-0 flex-1 px-2.5 pt-2">
          <h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
          <IssueDate date={slide.issue.publishDate} language={language} className="mt-1 block truncate text-[11px] leading-4 text-[var(--mobile-text-muted)]" />
        </div>
      </> : <>
        <div className="grid h-[102px] w-full shrink-0 place-items-center bg-[var(--mobile-surface-secondary)] text-[var(--mobile-brand)]"><Newspaper size={24} aria-hidden="true" /></div>
        <div className="min-h-0 flex-1 px-2.5 pt-2">
          <h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
          <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[var(--mobile-text-muted)]">{status}</p>
        </div>
      </>} />
  </section>;
}
