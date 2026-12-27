"use client";

import { MobileBackButton } from "../../components/MobilePrimitives";
import { useAppLanguage } from "../../AppLanguageContext";
import BookmarkButton from "../account/BookmarkButton";
import { archivePath, archiveQuery, digiPaperCopy } from "./digiPaperCopy";
import EditorialEngagement from "../engagement/EditorialEngagement";

export default function DigiPaperReader({ slug, title, filters }) {
  const { language } = useAppLanguage();
  const t = digiPaperCopy[language];
  const query = archiveQuery({ ...filters, lang: language });
  const viewerQuery = new URLSearchParams({
    file: `/api/pdf/${encodeURIComponent(slug ?? "")}`,
    lang: language,
  });

  return (
    <main className="flex h-dvh w-full flex-col bg-[#F3F7FB] pb-[var(--mobile-safe-bottom)]">
      <header className="shrink-0 bg-[var(--mobile-header)] px-4 pb-2 pt-[var(--mobile-safe-top)] text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MobileBackButton href={`${archivePath}?${query}`} label={t.back} />
          {slug && <BookmarkButton type="digipaper" id={slug} />}
        </div>
        <h1 className="truncate font-serif text-base font-semibold" title={title ?? undefined}>{title || t.heading}</h1>
      </header>
      {slug ? (
        <iframe src={`/pdfjs/web/viewer.html?${viewerQuery}#zoom=page-width`}
          title={title || t.heading} className="min-h-0 w-full flex-1 border-0" />
      ) : (
        <p role="status" className="p-4 text-[#142C54]">{t.missing}</p>
      )}
      {slug && <div className="shrink-0 px-4 pb-4"><EditorialEngagement type="digipaper" id={slug} language={language} /></div>}
    </main>
  );
}
