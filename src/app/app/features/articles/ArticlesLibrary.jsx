"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { HADITH_CATEGORY, articleCategories, articleCategoryLabel } from "@/lib/articleCategories";
import { useAppLanguage } from "../../AppLanguageContext";
import { articleCopy } from "./articleCopy";
import { articleDetailHref, articleScrollKey } from "./articleNavigation";
import { ArticleCover, ArticleDate, ArticleFrame, ArticleHeader, ArticleStatus } from "./ArticleUI";
import { useArticles } from "./useArticles";

const pageButton = "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#CEDAE6] px-3 text-sm font-semibold text-[var(--mobile-brand)] active:bg-[#E4EDF6] disabled:opacity-40";

export default function ArticlesLibrary() {
  const { language } = useAppLanguage();
  const copy = articleCopy[language];
  const params = useSearchParams();
  const categories = articleCategories(language);
  const selectedCategory = categories.find(({ value }) => value === params.get("category"))?.value || "All";
  const selectedSlug = params.get("featured");
  const search = params.get("search") || "";
  const page = params.get("page") || "1";
  const [input, setInput] = useState(null);
  const searchValue = input?.from === search ? input.value : search;
  const featured = useArticles(`scope=featured&lang=${language}`);
  const featuredItems = featured.data?.articles || [];
  const matching = featuredItems.find(({ slug }) => slug === selectedSlug);
  const requested = useArticles(selectedSlug && !matching && !featured.loading
    ? new URLSearchParams({ scope: "summary", slug: selectedSlug, lang: language }).toString() : null);
  const requestedArticle = requested.data?.article;
  const selected = matching || (requestedArticle?.isFeatured || requestedArticle?.category === HADITH_CATEGORY ? requestedArticle : null) || featuredItems[0];
  const listing = useArticles(new URLSearchParams({ lang: language, category: selectedCategory, search, page }).toString());
  const data = listing.data;
  const scrollKey = articleScrollKey(params);

  useEffect(() => {
    if (!data || featured.loading || requested.loading) return;
    const offset = sessionStorage.getItem(scrollKey);
    if (offset === null) return;
    const frame = requestAnimationFrame(() => {
      sessionStorage.removeItem(scrollKey);
      window.scrollTo({ top: Number(offset), behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [data, scrollKey, featured.loading, requested.loading]);

  useEffect(() => {
    if (searchValue.trim() === search) return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const value = searchValue.trim();
      if (value) url.searchParams.set("search", value);
      else url.searchParams.delete("search");
      url.searchParams.delete("page");
      window.history.replaceState(null, "", url);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, searchValue]);

  function updateList(key, value) {
    const url = new URL(window.location.href);
    if (key === "category") url.searchParams.delete("page");
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
  }

  function rememberScroll(event) {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      sessionStorage.setItem(scrollKey, String(window.scrollY));
    }
  }

  return (
    <ArticleFrame>
      <ArticleHeader href="/app" title={copy.articles} back={copy.back} />

      <section aria-label={copy.featured} className="overflow-hidden rounded-[16px] bg-white shadow-sm">
        {featured.loading || requested.loading || !selected ? (
          <ArticleStatus loading={featured.loading || requested.loading} error={featured.error || requested.error}
            empty={copy.emptyFeatured} copy={copy} retry={requested.error ? requested.retry : featured.retry} />
        ) : (
          <>
            <ArticleCover src={selected.coverImage} eager className="aspect-[16/9]" />
            <div className="px-4 pb-5 pt-4">
              <p className="text-xs font-bold text-[#76551E]">{articleCategoryLabel(selected.category, language)}</p>
              <h2 lang={selected.language} className="mt-1.5 break-words font-serif text-[26px] font-semibold leading-tight text-[var(--mobile-brand)]">{selected.title}</h2>
              {selected.excerpt && <p lang={selected.language} className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#40536C]">{selected.excerpt}</p>}
              <Link href={articleDetailHref(selected.slug, params)} onClick={rememberScroll}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--mobile-interactive)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] active:bg-[var(--mobile-interactive-hover)]">
                {copy.read}<ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </section>

      <section aria-label={copy.topics} className="mt-5">
        <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
          {categories.map(({ value, label }) => {
            const active = value === selectedCategory;
            return (
              <button type="button" key={value} aria-pressed={active} onClick={() => updateList("category", value === "All" ? "" : value)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold active:opacity-75 ${active ? "border-[var(--mobile-brand)] bg-[var(--mobile-interactive)] text-[var(--mobile-on-brand)]" : "border-[#CAD9E6] bg-white text-[#173B61]"}`}>
                {label}{data?.counts && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${active ? "bg-white/20" : "bg-[#E7EFF6]"}`}>{data.counts[value] || 0}</span>}
              </button>
            );
          })}
        </div>

        <label className="mt-2 flex min-h-10 items-center gap-2 rounded-full border border-[#CAD9E6] bg-white px-3 text-[var(--mobile-brand)] focus-within:border-[var(--mobile-brand)]">
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label={copy.search} placeholder={copy.search} value={searchValue} maxLength={120}
            onChange={(event) => setInput({ from: search, value: event.target.value })}
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#27364A] outline-none" />
        </label>
      </section>

      <section aria-label={copy.articles} className="mt-4 border-y border-[#D8E2EC]">
        {listing.loading || listing.error || !data?.articles.length ? (
          <ArticleStatus loading={listing.loading} error={listing.error} empty={copy.empty} copy={copy} retry={listing.retry} />
        ) : (
          <ul className="divide-y divide-[#E3E9EF] bg-white">
            {data.articles.map((article) => (
              <li key={article.id}>
                <Link href={articleDetailHref(article.slug, params)} onClick={rememberScroll}
                  className="grid min-h-28 grid-cols-[90px_minmax(0,1fr)_16px] items-center gap-3 px-3 py-3 active:bg-[#EDF3F8]">
                  <ArticleCover src={article.coverImage} className="aspect-[5/4] rounded-md" />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-[#76551E]">{articleCategoryLabel(article.category, language)}</span>
                    <span lang={article.language} className="mt-1 line-clamp-2 break-words font-serif text-[17px] font-semibold leading-5 text-[var(--mobile-brand)]">{article.title}</span>
                    <span className="mt-1 block text-[11px] text-[#526278]"><ArticleDate article={article} lang={language} /></span>
                  </span>
                  <ChevronRight size={16} className="text-[var(--mobile-brand)]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data?.totalPages > 1 && <nav aria-label={copy.articles} className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={data.page <= 1} onClick={() => updateList("page", String(data.page - 1))} className={pageButton}><ChevronLeft size={15} />{copy.previous}</button>
        <span className="text-center text-xs text-[#40536C]">{copy.page(data.page, data.totalPages)}</span>
        <button type="button" disabled={data.page >= data.totalPages} onClick={() => updateList("page", String(data.page + 1))} className={pageButton}>{copy.next}<ChevronRight size={15} /></button>
      </nav>}
    </ArticleFrame>
  );
}
