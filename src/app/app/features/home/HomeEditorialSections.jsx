"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { HADITH_CATEGORY } from "@/lib/articleCategories";
import { useAppLanguage } from "../../AppLanguageContext";
import { MobileSectionHeading } from "../../components/MobilePrimitives";
import PublicationCarousel from "../PublicationCarousel";
import { ArticleCover } from "../articles/ArticleUI";
import { articleCarouselHref, articleDetailHref, articleLibraryHref } from "../articles/articleNavigation";
import { useHomeArticles } from "../articles/useArticles";
import { homeCopy } from "./homeCopy";

function ArticleStatus({ label }) {
  return <div role="status" className="flex min-h-20 items-center justify-center rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-3 text-center text-sm text-[var(--mobile-text-secondary)]">{label}</div>;
}

export function HomeHadithSection() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const result = useHomeArticles(`scope=hadees&lang=${language}`);
  const articles = result.data?.articles || [];
  const slideLabel = (index, total) => t.hadithSlide(index, total);
  return <section aria-labelledby="home-hadith-heading">
    <MobileSectionHeading id="home-hadith-heading" className="mb-1.5">{t.hadith}</MobileSectionHeading>
    <div className="home-premium-container">
      <PublicationCarousel snap stateKey={`home:hadith:${language}`} title={t.hadith} items={articles}
        hrefFor={(article) => articleCarouselHref(article.slug, HADITH_CATEGORY)}
        slideLabel={slideLabel} viewportClassName="h-[256px] min-[360px]:h-[290px]"
        linkClass="flex flex-col rounded-[14px] bg-[var(--mobile-surface)]"
        renderSlide={(article, active, prepared) => <>
          <ArticleCover src={article.coverImage} className="home-premium-media aspect-[16/8] w-full shrink-0" eager={active} defer={!prepared} neutralFallback />
          <div className="min-h-0 flex-1 overflow-hidden px-2.5 pt-2" lang={article.language}>
            <h3 className="line-clamp-2 h-10 text-[15px] font-semibold leading-5 text-[var(--mobile-text)]">{article.title}</h3>
            <p className="mt-1 line-clamp-2 h-[38px] text-[13px] leading-[19px] text-[var(--mobile-text-secondary)]">{article.excerpt}</p>
          </div>
        </>}
        fallback={<ArticleStatus label={result.loading ? t.articleLoading : result.error ? t.articleError : t.hadithUnavailable} />} />
    </div>
  </section>;
}

export function HomeLatestArticlesSection() {
  const { language } = useAppLanguage();
  const t = homeCopy[language];
  const result = useHomeArticles(`scope=home-featured&lang=${language}`);
  const articles = result.data?.articles || [];
  const href = articleLibraryHref(new URLSearchParams());
  const slideLabel = (index, total) => language === "kn" ? `ಲೇಖನ ${index} / ${total}` : `Article ${index} of ${total}`;
  return <section aria-labelledby="home-articles-heading">
    <MobileSectionHeading id="home-articles-heading" className="mb-1 text-[14px]">{t.articles}</MobileSectionHeading>
    <div className="home-premium-container">
      <PublicationCarousel snap stateKey={`home:articles:${language}`} title={t.articles} items={articles} hrefFor={(article) => articleDetailHref(article.slug, new URLSearchParams())}
        slideLabel={slideLabel} linkClass="flex flex-col gap-2 rounded-[14px] bg-[var(--mobile-surface)]"
        renderSlide={(article, active, prepared) => <>
          <ArticleCover src={article.coverImage} className="home-premium-media h-[120px] w-full shrink-0" neutralFallback eager={active} defer={!prepared} />
          <h3 lang={article.language} className="line-clamp-2 h-9 min-h-0 overflow-hidden px-2.5 text-[13px] font-semibold leading-[18px] text-[var(--mobile-text)]">{article.title}</h3>
        </>}
        fallback={<ArticleStatus label={result.loading ? t.articleLoading : result.error ? t.articleError : t.articlesEmpty} />} />
      <Link href={href} className="-mx-2.5 -mb-2.5 mt-2 flex min-h-11 items-center justify-between gap-2 border-t border-[var(--mobile-border)] px-5 text-xs font-semibold leading-5 text-[var(--mobile-brand)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--mobile-focus)]">
        {t.allArticles}<ChevronRight size={16} className="shrink-0" aria-hidden="true" />
      </Link>
    </div>
  </section>;
}
