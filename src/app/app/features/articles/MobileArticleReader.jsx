"use client";

import { Clock3 } from "lucide-react";
import { articleReadingMinutes } from "@/lib/articleReadingTime";
import { useSearchParams } from "next/navigation";
import { articleCategoryLabel } from "@/lib/articleCategories";
import { useAppLanguage } from "../../AppLanguageContext";
import { articleCopy } from "./articleCopy";
import { articleLibraryHref } from "./articleNavigation";
import ArticleBody from "./ArticleBody";
import BookmarkButton from "../account/BookmarkButton";
import { ArticleCover, ArticleDate, ArticleFrame, ArticleHeader, ArticleStatus } from "./ArticleUI";
import { useArticles } from "./useArticles";
import EditorialEngagement from "../engagement/EditorialEngagement";

export default function MobileArticleReader({ slug }) {
  const { language } = useAppLanguage();
  const copy = articleCopy[language];
  const params = useSearchParams();
  const { data, loading, error, retry } = useArticles(new URLSearchParams({ slug, lang: language }).toString());
  const article = data?.article;
  const readingMinutes = articleReadingMinutes(article?.content, article?.language || language);

  return (
    <ArticleFrame>
      <ArticleHeader href={articleLibraryHref(params)} title={copy.articles} back={copy.back} detail={Boolean(article)} />
      {article ? (
        <article className="overflow-hidden rounded-[16px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] shadow-[var(--mobile-shadow-card)]">
          <ArticleCover src={article.coverImage} eager themedFallback className="aspect-[16/10]" />
          <div className="px-[18px] pb-8 pt-5">
            <p className="text-xs font-bold text-[var(--mobile-warning)]">{articleCategoryLabel(article.category, language)}</p>
            <h1 lang={article.language} className="mt-2 break-words font-serif text-[32px] font-bold leading-[1.16] text-[var(--mobile-brand)]">{article.title}</h1>
            <div className="mb-6 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--mobile-divider)] pb-4 text-xs text-[var(--mobile-text-secondary)]">
              {article.author && article.author.toLowerCase() !== "unknown" && <span lang={article.language}>{article.author}</span>}
              <ArticleDate article={article} lang={language} />
              {readingMinutes !== null && <span className="inline-flex items-center gap-1"><Clock3 size={13} aria-hidden="true" />{copy.readingTime(readingMinutes)}</span>}
            </div>
            <div className="mb-5"><BookmarkButton type="article" id={article.id} /></div>
            <ArticleBody content={article.content} language={article.language} />
            <EditorialEngagement type="article" id={article.id} language={language} />
          </div>
        </article>
      ) : <ArticleStatus loading={loading} error={error} empty={copy.missing} copy={copy} retry={retry} />}
    </ArticleFrame>
  );
}
