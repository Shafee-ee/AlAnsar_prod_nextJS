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

const pageButton = "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-sm font-semibold text-[var(--mobile-brand)] active:bg-[var(--mobile-selected)] disabled:opacity-40";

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

      <section aria-label={copy.featured} className="overflow-hidden rounded-[16px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
        {featured.loading || requested.loading || !selected ? (
          <ArticleStatus loading={featured.loading || requested.loading} error={featured.error || requested.error}
            empty={copy.emptyFeatured} copy={copy} retry={requested.error ? requested.retry : featured.retry} />
        ) : (
          <>
            <ArticleCover src={selected.coverImage} eager themedFallback className="aspect-[16/9]" />
            <div className="px-4 pb-5 pt-4">
              <p className="text-xs font-bold text-[var(--mobile-warning)]">{articleCategoryLabel(selected.category, language)}</p>
              <h2 lang={selected.language} className="mt-1.5 break-words font-serif text-[26px] font-semibold leading-tight text-[var(--mobile-brand)]">{selected.title}</h2>
              {selected.excerpt && <p lang={selected.language} className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--mobile-text-secondary)]">{selected.excerpt}</p>}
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
                className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold active:opacity-75 ${active ? "border-[var(--mobile-interactive)] bg-[var(--mobile-interactive)] text-[var(--mobile-on-brand)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface)] text-[var(--mobile-text)]"}`}>
                {label}{data?.counts && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${active ? "bg-[var(--mobile-on-brand)]/15" : "bg-[var(--mobile-surface-secondary)]"}`}>{data.counts[value] || 0}</span>}
              </button>
            );
          })}
        </div>

        <label className="mt-2 flex min-h-10 items-center gap-2 rounded-full border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-[var(--mobile-brand)] focus-within:border-[var(--mobile-focus)]">
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label={copy.search} placeholder={copy.search} value={searchValue} maxLength={120}
            onChange={(event) => setInput({ from: search, value: event.target.value })}
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--mobile-text)] outline-none placeholder:text-[var(--mobile-text-muted)]" />
        </label>
      </section>

      <section aria-label={copy.articles} className="mt-4 overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
        {listing.loading || listing.error || !data?.articles.length ? (
          <ArticleStatus loading={listing.loading} error={listing.error} empty={copy.empty} copy={copy} retry={listing.retry} />
        ) : (
          <ul className="divide-y divide-[var(--mobile-divider)] bg-[var(--mobile-surface)]">
            {data.articles.map((article) => (
              <li key={article.id}>
                <Link href={articleDetailHref(article.slug, params)} onClick={rememberScroll}
                  className="grid min-h-28 grid-cols-[90px_minmax(0,1fr)_16px] items-center gap-3 px-3 py-3 active:bg-[var(--mobile-surface-secondary)]">
                  <ArticleCover src={article.coverImage} themedFallback className="aspect-[5/4] rounded-md" />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-[var(--mobile-warning)]">{articleCategoryLabel(article.category, language)}</span>
                    <span lang={article.language} className="mt-1 line-clamp-2 break-words font-serif text-[17px] font-semibold leading-5 text-[var(--mobile-brand)]">{article.title}</span>
                    <span className="mt-1 block text-[11px] text-[var(--mobile-text-secondary)]"><ArticleDate article={article} lang={language} /></span>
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
        <span className="text-center text-xs text-[var(--mobile-text-secondary)]">{copy.page(data.page, data.totalPages)}</span>
        <button type="button" disabled={data.page >= data.totalPages} onClick={() => updateList("page", String(data.page + 1))} className={pageButton}>{copy.next}<ChevronRight size={15} /></button>
      </nav>}
    </ArticleFrame>
  );
}
