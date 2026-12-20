"use client";

import { ArrowLeft, BookOpen, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { articleDate, safeImageUrl } from "@/lib/mobileArticleData";

export function ArticleCover({ src, className = "", eager = false, contain = false, branded = false, neutralFallback = false }) {
  const [failed, setFailed] = useState(null);
  const url = safeImageUrl(src);
  return (
    <div className={`relative isolate overflow-hidden ${contain ? "" : "bg-[#17466F]"} ${className}`}>
      {url && failed !== url ? (
        // The existing article store can contain external image URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false}
          onError={() => setFailed(url)} className={`absolute inset-0 size-full ${contain ? "object-contain" : "object-cover"}`} />
      ) : neutralFallback ? (
        <div className="absolute inset-0 grid place-items-center bg-[var(--mobile-surface-secondary)] text-[var(--mobile-brand)]" aria-hidden="true"><BookOpen size={28} /></div>
      ) : branded ? (
        <div aria-hidden="true" className="absolute inset-0 bg-[#123A61] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-right-top bg-no-repeat">
          <span className="absolute bottom-7 right-4 size-9 bg-[url('/favicon-32x32.png')] bg-contain bg-no-repeat" />
        </div>
      ) : (
        contain ? <div className="absolute inset-0 grid place-items-center text-[#15558C]" aria-hidden="true"><BookOpen size={28} /></div> :
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#0A3865] to-[#245C85]" aria-hidden="true">
          <span className="absolute right-0 top-0 size-20 bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-no-repeat opacity-50" />
          <BookOpen size={30} strokeWidth={1.4} className="text-[#E8C77D]" />
        </div>
      )}
    </div>
  );
}

export function ArticleFrame({ children }) {
  return <main className="min-h-[calc(100dvh-150px)] min-w-0 bg-gradient-to-b from-[#0B477F] via-[#E8EFF5] via-48 to-[#F6F8FA] px-[14px] text-[#27364A]">{children}</main>;
}

export function ArticleHeader({ href, title, back, detail }) {
  const Heading = detail ? "p" : "h1";
  return (
    <header className="relative flex items-center gap-3 pb-4 pt-2 text-white">
      <Link href={href} aria-label={back} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/35 active:bg-white/20"><ArrowLeft size={19} /></Link>
      <Heading className="font-serif text-[29px] font-semibold leading-9">{title}</Heading>
      <span className="pointer-events-none absolute right-0 top-0 size-14 bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-no-repeat opacity-45" aria-hidden="true" />
    </header>
  );
}

export function ArticleDate({ article, lang }) {
  const date = articleDate(article);
  if (!date) return null;
  return <time dateTime={date}>{new Intl.DateTimeFormat(lang === "kn" ? "kn-IN" : "en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(date))}</time>;
}

export function ArticleStatus({ loading, error, empty, copy, retry }) {
  return (
    <div className="flex min-h-24 items-center justify-center gap-2 bg-white/90 p-4 text-center text-sm text-[#344B63]" role={error ? "alert" : "status"}>
      {loading && <LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden="true" />}
      {loading ? copy.loading : error ? copy.error : empty}
      {error && <button type="button" onClick={retry} className="shrink-0 font-semibold text-[#104B84] underline">{copy.retry}</button>}
    </div>
  );
}
