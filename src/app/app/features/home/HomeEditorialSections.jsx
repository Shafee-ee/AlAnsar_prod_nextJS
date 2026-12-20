"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { HADITH_CATEGORY } from "@/lib/articleCategories";
import { articleDate } from "@/lib/mobileArticleData";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import { ArticleCover, ArticleDate } from "../articles/ArticleUI";
import { articleCarouselHref, articleLibraryHref } from "../articles/articleNavigation";
import { useArticles } from "../articles/useArticles";
import { homeCopy } from "./homeCopy";

function ArticleStatus({ label }) {
  return <div role="status" className="flex min-h-20 items-center justify-center rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-center text-sm text-[var(--mobile-text-secondary)]">{label}</div>;
}

export function HomeHadithSection() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const result = useArticles(`scope=hadees&lang=${language}`, true);
  const article = result.data?.articles?.[0];
  const href = articleCarouselHref(article?.slug, HADITH_CATEGORY);
  return <section aria-labelledby="home-hadith-heading">
    <MobileSectionHeading id="home-hadith-heading" className="mb-1.5">{t.hadith}</MobileSectionHeading>
    {article ? <Link href={href} className="block overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
      <ArticleCover src={article.coverImage} className="aspect-[16/8]" eager neutralFallback />
      <div className="p-3" lang={article.language}>
        <h3 className="line-clamp-2 text-[15px] font-semibold leading-5 text-[var(--mobile-text)]">{article.title}</h3>
        {article.excerpt && <p className="mt-1 line-clamp-2 text-[13px] leading-[19px] text-[var(--mobile-text-secondary)]">{article.excerpt}</p>}
      </div>
    </Link> : <ArticleStatus label={result.loading ? t.articleLoading : result.error ? t.articleError : t.hadithUnavailable} />}
  </section>;
}

export function HomeLatestArticlesSection() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const result = useArticles(`scope=home-featured&lang=${language}`, true);
  const articles = result.data?.articles || [];
  const href = articleLibraryHref(new URLSearchParams());
  return <section aria-labelledby="home-articles-heading">
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <MobileSectionHeading id="home-articles-heading">{t.articles}</MobileSectionHeading>
      <Link href={href} className="flex min-h-9 shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">{t.viewAll}<ChevronRight size={15} aria-hidden="true" /></Link>
    </div>
    {articles.length ? <div className="grid grid-cols-2 gap-2">
      {articles.slice(0, 4).map((article) => {
        const date = articleDate(article);
        return <Link key={article.slug} href={articleCarouselHref(article.slug)} className="min-w-0 overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
          <ArticleCover src={article.coverImage} className="aspect-[5/3]" neutralFallback />
          <div className="p-2.5" lang={article.language}>
            <h3 className="line-clamp-2 min-h-9 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{article.title}</h3>
            <p className="mt-1 truncate text-[11px] text-[var(--mobile-text-muted)]">{article.author || (date ? <ArticleDate article={article} lang={language} /> : "")}</p>
          </div>
        </Link>;
      })}
    </div> : <ArticleStatus label={result.loading ? t.articleLoading : result.error ? t.articleError : t.articlesEmpty} />}
  </section>;
}
