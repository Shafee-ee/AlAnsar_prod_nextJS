"use client";

import { BookOpen } from "lucide-react";
import Link from "next/link";
import PublicationCarousel from "../PublicationCarousel";
import { HADITH_CATEGORY } from "@/lib/articleCategories";
import { articleCarouselHref } from "./articleNavigation";
import { articleCopy } from "./articleCopy";
import {
  publicationLinkClass, publicationImageClass, publicationTitleClass,
  PublicationHeading,
} from "../HomePublicationCard";
import { ArticleCover } from "./ArticleUI";
import { useArticles } from "./useArticles";

export default function FeaturedCarousel({ language, hadees = false }) {
  const copy = articleCopy[language];
  const title = hadees ? copy.hadees : copy.articles;
  const category = hadees ? HADITH_CATEGORY : null;
  const result = useArticles(`scope=${hadees ? "hadees" : "home-featured"}&lang=${language}`, true);
  const items = result.data?.articles || [];
  const linkClass = hadees
    ? "relative isolate flex h-full flex-col gap-4 bg-neutral-800 px-5 pb-9 pt-4 text-white"
    : publicationLinkClass;
  const status = result.loading ? copy.loading : result.error ? copy.error : hadees ? copy.empty : copy.emptyFeatured;

  function renderSlide(article, active) {
    if (hadees) {
      return (
        <>
          <div className="absolute inset-0 -z-20">
            <ArticleCover src={article.coverImage} className="size-full" branded eager={active} />
          </div>
          <span aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(18,18,18,.68),rgba(25,25,25,.64)_35%,rgba(12,12,12,.8))]" />
          <PublicationHeading icon={BookOpen} onDark>{title}</PublicationHeading>
          <div lang={article.language} className="my-auto text-center">
            <p className="line-clamp-2 break-words font-serif text-xl font-semibold leading-6">{article.title}</p>
            <span className="mx-auto my-3 block h-0.5 w-9 rounded-full bg-[#E8C77D]" aria-hidden="true" />
            <p className="line-clamp-4 break-words font-serif text-[15px] leading-5">{article.excerpt}</p>
          </div>
        </>
      );
    }
    return (
      <>
        <PublicationHeading icon={BookOpen}>{title}</PublicationHeading>
        <ArticleCover src={article.coverImage} className={publicationImageClass} contain eager={active} />
        <div lang={article.language} className="min-w-0">
          <p className={publicationTitleClass}>{article.title}</p>
          {article.author && <p className="mt-0.5 truncate text-xs text-[#40536C]">{article.author}</p>}
        </div>
      </>
    );
  }

  return (
    <PublicationCarousel title={title} items={items} hrefFor={(article) => articleCarouselHref(article.slug, category)}
      className={hadees ? "col-span-2" : ""} onDark={hadees} linkClass={linkClass} renderSlide={renderSlide}
      slideLabel={hadees ? copy.hadeesSlide : copy.slide} playLabel={copy.play} pauseLabel={copy.pause}
      fallback={(
        <Link href={articleCarouselHref(null, category)} className={linkClass}>
          <PublicationHeading icon={BookOpen} onDark={hadees}>{title}</PublicationHeading>
          {!hadees && <ArticleCover className={publicationImageClass} contain />}
          <p role="status" className={hadees ? "my-auto text-center text-sm" : "text-xs text-[#40536C]"}>{status}</p>
        </Link>
      )}
    />
  );
}
