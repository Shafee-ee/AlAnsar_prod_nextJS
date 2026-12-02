import { Suspense } from "react";
import MobileArticleReader from "../../features/articles/MobileArticleReader";

export default async function ArticlePage({ params }) {
  const { slug } = await params;
  return <Suspense><MobileArticleReader slug={slug} /></Suspense>;
}
