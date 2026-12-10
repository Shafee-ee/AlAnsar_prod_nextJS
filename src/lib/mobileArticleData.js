import { hasPublicContentVisibility } from "./contentVisibility.js";
import { HADITH_CATEGORY, articleCategories } from "./articleCategories.js";

export const FEATURED_LIMIT = 7;
export const ARTICLE_PAGE_SIZE = 20;

export function articleDate(article) {
  return article.publishedAt || article.createdAt || null;
}

export function comparePublished(a, b) {
  return (Date.parse(articleDate(b)) || 0) - (Date.parse(articleDate(a)) || 0)
    || (a.id > b.id ? -1 : a.id < b.id ? 1 : 0);
}

export function carouselOrder(articles, scope) {
  return articles.filter((article) => {
    if (article.status !== "published" || !article.slug) return false;
    if (scope === "hadees") return article.category === HADITH_CATEGORY;
    return article.isFeatured === true && (scope !== "home-featured" || article.category !== HADITH_CATEGORY);
  }).sort(comparePublished);
}

export function libraryOrder(articles, category, search = "") {
  const needle = search.trim().toLowerCase();
  const matches = articles.filter((article) =>
    (category === "All" || article.category === category) && (!needle || article.title?.toLowerCase().includes(needle)));
  if (needle) {
    return matches.sort((a, b) => Number(b.title.toLowerCase().startsWith(needle)) - Number(a.title.toLowerCase().startsWith(needle)));
  }
  if (category !== "All") return matches;
  const categories = articleCategories("en").slice(1).map(({ value }) => value);
  const groups = new Map();
  for (const article of matches) {
    const group = groups.get(article.category) || [];
    group.push(article);
    groups.set(article.category, group);
  }
  const max = Math.max(0, ...categories.map((value) => groups.get(value)?.length || 0));
  const result = [];
  for (let index = 0; index < max; index++) {
    for (const value of categories) {
      const article = groups.get(value)?.[index];
      if (article) result.push(article);
    }
  }
  return result;
}

export function visibleTranslation(data) {
  return hasPublicContentVisibility(data) && (!data.status || data.status === "published") && typeof data.title === "string" && data.title.trim();
}

export function safeImageUrl(value) {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (/^\/(?![\/\\])/.test(url)) return url;
  return /^https?:\/\/[^\s]+$/i.test(url) ? url : null;
}
