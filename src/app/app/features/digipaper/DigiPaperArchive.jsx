"use client";

import { editionTypes, supportsMonthFilter } from "@/lib/digiPaperEditions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, Newspaper } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { DigiPaperCover, IssueDate } from "./DigiPaperCover";
import { archivePath, archiveQuery, digiPaperCopy } from "./digiPaperCopy";

function ArchiveFrame({ children, t }) {
  return (
    <main className="min-h-[calc(100dvh-150px)] bg-[#F3F7FB] px-[14px] pb-10 pt-4 text-[#142C54]">
      <Link href="/app" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#104B84]">
        <ChevronLeft size={18} aria-hidden="true" />{t.home}
      </Link>
      <h1 className="mb-4 flex items-center gap-2 font-serif text-2xl font-bold text-[#104B84]">
        <Newspaper size={25} aria-hidden="true" />{t.heading}
      </h1>
      {children}
    </main>
  );
}

export function ArchiveLoading() {
  const { language } = useAppLanguage();
  const t = digiPaperCopy[language];
  return <ArchiveFrame t={t}><p role="status" className="text-sm">{t.loading}</p></ArchiveFrame>;
}

function FilterSelect({ label, empty, value, onChange, children }) {
  return (
    <label className="relative min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <select value={value ?? ""} onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full appearance-none rounded-lg border border-[#DCE4ED] bg-white py-2 pl-3 pr-8 text-sm font-medium text-[#142C54]">
        <option value="">{empty}</option>
        {children}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-2 top-3.5" aria-hidden="true" />
    </label>
  );
}

export default function DigiPaperArchive({ filters, result, pageSize }) {
  const router = useRouter();
  const { language } = useAppLanguage();
  const t = digiPaperCopy[language];
  const { type, year, month } = filters;

  function href(changes = {}) {
    return `${archivePath}?${archiveQuery({ ...filters, page: 1, lang: language, ...changes })}`;
  }

  if (!result) {
    return (
      <ArchiveFrame t={t}>
        <p role="alert" className="text-sm">{t.error}</p>
        <button type="button" onClick={() => router.refresh()} className="min-h-11 text-sm font-semibold underline">{t.retry}</button>
      </ArchiveFrame>
    );
  }

  const { issues, total, totalPages, page, years } = result;
  const yearOptions = year && !years.includes(year) ? [...years, year].sort((a, b) => b - a) : years;
  const monthName = new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-IN", { month: "long", timeZone: "UTC" });
  const pages = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b);

  return (
    <ArchiveFrame t={t}>
      <div className="space-y-3 rounded-2xl border border-[#E4E8ED] bg-white p-3 shadow-sm">
        <div className="grid grid-cols-3 gap-2">
          {editionTypes.map((edition) => (
            <Link key={edition} href={href({ type: edition, month: supportsMonthFilter(edition) ? month : null })}
              aria-current={edition === type ? "true" : undefined}
              className={`grid min-h-11 place-items-center rounded-lg border px-1 text-center text-sm font-semibold ${edition === type ? "border-[#D6A84F] bg-[#F5E7C7]" : "border-[#DCE4ED] bg-[#F3F7FB]"}`}>
              {t[edition]}
            </Link>
          ))}
        </div>
        <div className="flex gap-2">
          <FilterSelect label={t.year} empty={t.allYears} value={year}
            onChange={(value) => router.push(href({ year: value }))}>
            {yearOptions.map((option) => <option key={option} value={option}>{option}</option>)}
          </FilterSelect>
          {supportsMonthFilter(type) && (
            <FilterSelect label={t.month} empty={t.allMonths} value={month}
              onChange={(value) => router.push(href({ month: value }))}>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index}>{monthName.format(Date.UTC(2020, index, 1))}</option>
              ))}
            </FilterSelect>
          )}
        </div>
      </div>
      <p className="my-4 text-sm text-[#40536C]">
        {t.showing(total ? (page - 1) * pageSize + 1 : 0, Math.min(page * pageSize, total), total)}
      </p>
      {issues.length ? (
        <div className="grid grid-cols-2 gap-3">
          {issues.map((issue) => (
            <Link key={issue.id} href={`${archivePath}/${encodeURIComponent(issue.slug)}?${archiveQuery({ ...filters, page, lang: language })}`}
              prefetch={false}
              className="min-w-0 space-y-2 rounded-2xl border border-[#E4E8ED] bg-white p-2.5 shadow-sm active:bg-[#EAF0F6]">
              <DigiPaperCover src={issue.coverImageUrl} />
              <h2 className="break-words font-serif text-base font-semibold leading-snug">{issue.title || t.heading}</h2>
              <IssueDate date={issue.publishDate} language={language} />
            </Link>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-[#E4E8ED] bg-white p-4 text-sm">{t.empty}</p>
      )}
      {totalPages > 1 && (
        <nav aria-label={t.pages} className="mt-5 flex flex-wrap justify-center gap-1.5">
          {page > 1 && <PageLink href={href({ page: page - 1 })}>{t.prev}</PageLink>}
          {pages.map((number, index) => (
            <span key={number} className="inline-flex items-center gap-1.5">
              {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
              <PageLink href={href({ page: number })} label={t.page(number)} current={number === page}>{number}</PageLink>
            </span>
          ))}
          {page < totalPages && <PageLink href={href({ page: page + 1 })}>{t.next}</PageLink>}
        </nav>
      )}
    </ArchiveFrame>
  );
}

function PageLink({ href, label, current, children }) {
  return (
    <Link href={href} aria-label={label} aria-current={current ? "page" : undefined} prefetch={false}
      className={`grid min-h-11 min-w-9 place-items-center rounded-lg border px-2 text-sm font-semibold ${current ? "border-[#104B84] bg-[#104B84] text-white" : "border-[#DCE4ED] bg-white"}`}>
      {children}
    </Link>
  );
}
