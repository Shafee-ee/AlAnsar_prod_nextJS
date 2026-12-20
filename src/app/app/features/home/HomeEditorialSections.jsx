"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { HADITH_CATEGORY } from "@/lib/articleCategories";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import PublicationCarousel from "../PublicationCarousel";
import { ArticleCover } from "../articles/ArticleUI";
import { articleCarouselHref, articleDetailHref, articleLibraryHref } from "../articles/articleNavigation";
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
  const slideLabel = (index, total) => language === "kn" ? `ಲೇಖನ ${index} / ${total}` : `Article ${index} of ${total}`;
  return <section aria-labelledby="home-articles-heading">
    <MobileSectionHeading id="home-articles-heading" className="mb-1 text-[14px]">
      <Link href={href} className="flex min-h-9 items-center justify-between gap-1 rounded-lg text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
        <span className="min-w-0">{t.articles}</span><ChevronRight size={15} className="shrink-0" aria-hidden="true" />
      </Link>
    </MobileSectionHeading>
    <PublicationCarousel snap title={t.articles} items={articles} hrefFor={(article) => articleDetailHref(article.slug, new URLSearchParams())}
      slideLabel={slideLabel} linkClass="flex flex-col overflow-hidden rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]"
      renderSlide={(article) => <>
        <ArticleCover src={article.coverImage} className="h-[102px] w-full shrink-0" neutralFallback />
        <h3 lang={article.language} className="line-clamp-3 min-h-0 px-2.5 pt-2 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{article.title}</h3>
      </>}
      fallback={<ArticleStatus label={result.loading ? t.articleLoading : result.error ? t.articleError : t.articlesEmpty} />} />
  </section>;
}
