export function articleCarouselHref(slug, category) {
  const params = new URLSearchParams();
  if (slug) params.set("featured", slug);
  if (category) params.set("category", category);
  return articleLibraryHref(params);
}

export function articleLibraryParams(params) {
  const result = new URLSearchParams();
  for (const key of ["featured", "category", "page", "search"]) {
    const value = params.get(key);
    if (value) result.set(key, value);
  }
  return result;
}

export function articleLibraryHref(params) {
  const query = articleLibraryParams(params).toString();
  return query ? `/app/articles?${query}` : "/app/articles";
}

export function articleDetailHref(slug, params) {
  const query = articleLibraryParams(params).toString();
  return `/app/articles/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}

export function articleScrollKey(params) {
  return `alansar-article-scroll:${articleLibraryParams(params)}`;
}
