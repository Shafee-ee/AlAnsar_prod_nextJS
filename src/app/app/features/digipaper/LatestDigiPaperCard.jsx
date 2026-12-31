"use client";

import Link from "next/link";
import { ChevronRight, Newspaper } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import PublicationCarousel from "../PublicationCarousel";
import { DigiPaperCover } from "./DigiPaperCover";
import { archiveEditionHref, archivePath } from "./digiPaperCopy";
import { homeCopy } from "../home/homeCopy";
import { useHomeSnapshot } from "../home/HomeSnapshotProvider";

export default function LatestDigiPaperCard() {
  const { language } = useAppLanguage();
  const searchParams = useSearchParams();
  const currentQuery = searchParams.toString();
  const home = homeCopy[language];
  const snapshot = useHomeSnapshot("digipaper:latest:public:v1", async () => {
    const response = await fetch("/api/digipaper/latest", { cache: "no-store" });
    if (!response.ok) throw new Error("DigiPaper request failed.");
    return response.json();
  }, { freshForMs: 60_000, refreshInterval: 60_000, refreshOnVisible: true });
  const result = snapshot.hasData ? snapshot.data : snapshot.error ? { error: true } : null;

  const slides = useMemo(() => {
    const available = result?.issues || [];
    const findIssues = (type) => available.filter((issue) => issue.type === type).slice(0, 2);
    const weeklyIssues = findIssues("weekly");
    const monthlyIssues = findIssues("monthly");
    const specialIssues = findIssues("special");
    return [
      { id: "home-weekly", slug: "home-weekly", type: "weekly", label: home.weekly, issues: weeklyIssues },
      { id: "home-monthly", slug: "home-monthly", type: "monthly", label: home.moilanjee, issues: monthlyIssues },
      { id: "home-special", slug: "home-special", type: "special", label: home.special, issues: specialIssues },
    ];
  }, [home.moilanjee, home.special, home.weekly, result]);

  function hrefFor(slide, issue = slide.issues[0]) {
    const issueYear = issue?.publishDate ? new Date(issue.publishDate).getUTCFullYear() : null;
    return archiveEditionHref(slide.type, currentQuery, language, issueYear);
  }

  const slideLabel = (index, total) => home.publicationSlide(index, total);
  const status = !result ? home.publicationLoading : result.error ? home.publicationError : home.publicationEmpty;

  return <section aria-labelledby="home-digipaper-heading">
    <MobileSectionHeading id="home-digipaper-heading" className="mb-1 text-[14px]">{home.digiPaper}</MobileSectionHeading>
    <div className="home-premium-container">
      <PublicationCarousel snap linkSlides={false} stateKey="home:digipaper" title={home.digiPaper} items={slides} hrefFor={(slide) => hrefFor(slide.issues[0])} slideLabel={slideLabel}
        linkClass="flex flex-col gap-2 rounded-[14px] bg-[var(--mobile-surface)]"
        renderSlide={(slide, active, prepared) => slide.issues.length ? <>
          <div className={`grid h-[144px] w-full shrink-0 gap-2 ${slide.issues.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {slide.issues.map((issue, index) => <Link key={issue.id} href={hrefFor(slide, issue)} prefetch={false}
              aria-label={language === "kn" ? `${slide.label} ${index + 1}` : `${slide.label}, cover ${index + 1}`}
              className="relative block min-w-0 rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
              <DigiPaperCover src={issue.coverImageUrl} className="home-premium-media size-full bg-[var(--mobile-surface-secondary)]" frame={false} eager={active} defer={!prepared} />
            </Link>)}
          </div>
          <h3 className="h-[18px] truncate whitespace-nowrap px-2.5 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
        </> : <>
          <div className="grid h-[144px] w-full shrink-0 place-items-center rounded-[14px] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-brand)]"><Newspaper size={24} aria-hidden="true" /></div>
          <div className="min-h-0 flex-1 px-0.5">
            <h3 className="line-clamp-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{slide.label}</h3>
            <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[var(--mobile-text-muted)]">{status}</p>
          </div>
        </>} />
      <Link href={archivePath} prefetch={false} className="-mx-2.5 -mb-2.5 mt-2 flex min-h-11 items-center justify-between gap-2 border-t border-[var(--mobile-border)] px-5 text-xs font-semibold leading-5 text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--mobile-focus)]">
        {home.allIssues}<ChevronRight size={16} className="shrink-0" aria-hidden="true" />
      </Link>
    </div>
  </section>;
}
