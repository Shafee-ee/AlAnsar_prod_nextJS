import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { adminDB } from "@/lib/firebaseAdmin";
import { readableArticleText } from "@/lib/articleReadingTime";
import { HADITH_CATEGORY, articleCategories } from "@/lib/articleCategories";
import { ARTICLE_PAGE_SIZE, FEATURED_LIMIT, carouselOrder, libraryOrder, visibleTranslation } from "@/lib/mobileArticleData";

const headers = { "Cache-Control": "no-store" };
const FIELDS = [
  "slug", "category", "coverImage", "image", "status", "isFeatured", "createdAt", "publishedAt",
  "visibility", "isPublished", "deletedAt",
];

function isoDate(value) {
  const date = value?.toDate?.() ?? (value ? new Date(value) : null);
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function articleFromDoc(doc) {
  const { slug, category, coverImage, image, status, isFeatured, createdAt, publishedAt } = doc.data();
  return { id: doc.id, slug, category, coverImage: coverImage || image, status, isFeatured, createdAt: isoDate(createdAt), publishedAt: isoDate(publishedAt) };
}

async function localize(articles, lang, detail = false, scope) {
  if (!articles.length) return [];
  const refs = articles.map(({ id }) => adminDB.collection("articles").doc(id).collection("translations").doc(lang));
  const fieldMask = ["title", "excerpt", "language", "visibility", "isPublished", "deletedAt", "status"];
  if (scope === "home-featured") fieldMask.push("author");
  if (scope === "hadees") fieldMask.push("content");
  const options = detail ? {} : { fieldMask };
  const translations = (await adminDB.getAll(...refs, options)).map((doc) => ({ ...doc.data(), resolvedLanguage: doc.id }));
  if (lang !== "kn") {
    const needsFallback = articles.map((_, index) => index).filter((index) => !visibleTranslation(translations[index]));
    if (needsFallback.length) {
      const fallback = await adminDB.getAll(...needsFallback.map((index) => refs[index].parent.doc("kn")), options);
      needsFallback.forEach((index, position) => { translations[index] = { ...fallback[position].data(), resolvedLanguage: "kn" }; });
    }
  }
  return articles.map((article, index) => {
    const translation = translations[index];
    if (!visibleTranslation(translation)) return null;
    const { title, excerpt, author, content } = translation;
    const summary = { ...article, title, excerpt, language: translation.resolvedLanguage };
    if (detail) return { ...summary, author, content };
    if (scope === "home-featured" && typeof author === "string") {
      const name = author.trim();
      if (name && name.toLowerCase() !== "unknown") summary.author = name;
    }
    if (scope === "hadees") {
      const text = (readableArticleText(excerpt).trim() || readableArticleText(content).trim()).replace(/\s+/g, " ");
      const words = text.split(" ");
      summary.excerpt = words.length > 45 ? words.slice(0, 45).join(" ") + "…" : text;
    }
    return summary;
  });
}

function publishedArticles() {
  return adminDB.collection("articles").where("status", "==", "published");
}

async function loadCarousel(scope, lang) {
  // Filter featured metadata in memory before slicing so legacy articles without a
  // category or publication timestamp stay eligible without additional indexes.
  const query = scope === "hadees"
    ? publishedArticles().where("category", "==", HADITH_CATEGORY)
    : publishedArticles().where("isFeatured", "==", true);
  const snapshot = await query.select(...FIELDS).get();
  const ordered = carouselOrder(snapshot.docs.filter((doc) => hasPublicContentVisibility(doc.data())).map(articleFromDoc), scope);

  const available = [];
  for (let index = 0; index < ordered.length && available.length < FEATURED_LIMIT;) {
    const batch = ordered.slice(index, index + FEATURED_LIMIT - available.length);
    available.push(...(await localize(batch, lang, false, scope)).filter(Boolean));
    index += batch.length;
  }
  return available;
}

async function loadLibrary(lang, category, search, page) {
  const snapshot = await publishedArticles().select(...FIELDS).get();
  const articles = snapshot.docs.filter((doc) => hasPublicContentVisibility(doc.data())).map(articleFromDoc).filter(({ slug }) => slug)
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  const counts = { All: articles.length };
  for (const { category: value } of articles) counts[value] = (counts[value] || 0) + 1;
  const available = [];
  if (search) {
    for (let index = 0; index < articles.length; index += 100) {
      available.push(...(await localize(articles.slice(index, index + 100), lang)).filter(Boolean));
    }
  }
  const ordered = libraryOrder(search ? available : articles, category, search);
  const totalPages = Math.ceil(ordered.length / ARTICLE_PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const start = (currentPage - 1) * ARTICLE_PAGE_SIZE;
  const window = ordered.slice(start, start + ARTICLE_PAGE_SIZE);
  return {
    articles: search ? window : (await localize(window, lang)).filter(Boolean),
    counts, totalPages, page: currentPage,
  };
}

async function loadArticle(slug, lang, detail) {
  const snapshot = await publishedArticles().where("slug", "==", slug).select(...FIELDS).limit(1).get();
  if (!hasPublicContentVisibility(snapshot.docs[0]?.data())) return null;
  const [article] = await localize(snapshot.docs.map(articleFromDoc), lang, detail);
  return article;
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const lang = params.get("lang") === "kn" ? "kn" : "en";
  try {
    if (params.has("slug")) {
      const slug = params.get("slug");
      if (!slug || slug.length > 240) return Response.json({ error: "Invalid article" }, { status: 400, headers });
      const detail = params.get("scope") !== "summary";
      const article = await loadArticle(slug, lang, detail);
      return article ? Response.json({ article }, { headers }) : Response.json({ error: "Article not found" }, { status: 404, headers });
    }
    const scope = params.get("scope");
    if (["featured", "home-featured", "hadees"].includes(scope)) {
      const articles = await loadCarousel(scope, lang);
      return Response.json({ articles }, { headers });
    }
    const requestedCategory = params.get("category");
    const category = articleCategories(lang).some(({ value }) => value === requestedCategory) ? requestedCategory : "All";
    const page = Math.max(1, Math.trunc(Number(params.get("page")) || 1));
    const search = (params.get("search") || "").trim().slice(0, 120);
    return Response.json(await loadLibrary(lang, category, search, page), { headers });
  } catch (error) {
    console.error("Mobile articles request failed:", error);
    return Response.json({ error: "Articles unavailable" }, { status: 500, headers });
  }
}
