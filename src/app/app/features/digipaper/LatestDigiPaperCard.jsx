"use client";

import PublicationCarousel from "../PublicationCarousel";
import Link from "next/link";
import { Newspaper } from "lucide-react";
import { useEffect, useState } from "react";
import {
  publicationLinkClass, publicationImageClass, publicationTitleClass,
  PublicationHeading,
} from "../HomePublicationCard";
import { DigiPaperCover, IssueDate } from "./DigiPaperCover";
import { archivePath, archiveQuery, digiPaperCopy } from "./digiPaperCopy";

export default function LatestDigiPaperCard({ language }) {
  const t = digiPaperCopy[language];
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

    function refreshOnReturn() {
      if (document.visibilityState === "visible") refresh();
    }

    refresh();
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      controller?.abort();
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, []);

  function hrefFor(issue) {
    const year = new Date(issue.publishDate).getUTCFullYear();
    return `${archivePath}?${archiveQuery({ type: issue.type, year, lang: language })}`;
  }

  return (
    <PublicationCarousel title={t.heading} items={result?.issues || []} hrefFor={hrefFor} prefetch={false}
      linkClass={publicationLinkClass} slideLabel={t.slide} playLabel={t.play} pauseLabel={t.pause}
      renderSlide={(issue, active) => (
        <>
          <PublicationHeading icon={Newspaper}>{t.heading}</PublicationHeading>
          <DigiPaperCover src={issue.coverImageUrl} className={publicationImageClass} frame={false} eager={active} />
          <div className="min-w-0">
            <p className={publicationTitleClass}>{issue.title}</p>
            <IssueDate date={issue.publishDate} language={language} className="mt-0.5 block truncate text-xs text-[#40536C]" />
          </div>
        </>
      )}
      fallback={(
        <Link href={archivePath} prefetch={false} className={publicationLinkClass}>
          <PublicationHeading icon={Newspaper}>{t.heading}</PublicationHeading>
          <DigiPaperCover className={publicationImageClass} frame={false} />
          <p role="status" className="text-xs text-[#40536C]">{!result ? t.loading : result.error ? t.error : t.empty}</p>
        </Link>
      )}
    />
  );
}
