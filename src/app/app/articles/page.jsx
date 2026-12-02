import { Suspense } from "react";
import ArticlesLibrary from "../features/articles/ArticlesLibrary";

export default function ArticlesPage() {
  return <Suspense><ArticlesLibrary /></Suspense>;
}
