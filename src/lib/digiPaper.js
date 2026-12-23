import { editionTypes } from "./digiPaperEditions";
import { adminDB } from "./firebaseAdmin";
import { hasPublicContentVisibility } from "./contentVisibility.js";
import { safeImageUrl } from "./mobileArticleData";

export const DIGIPAPER_PAGE_SIZE = 8;

const visibilityFields = ["visibility", "isPublished", "deletedAt"];
const summaryFields = ["type", "title", "slug", "coverImageUrl", "publishDate", ...visibilityFields];

function issuesCollection() {
  return adminDB.collection("digipaper_issues");
}

function publishedIssues() {
  return issuesCollection().where("status", "==", "published");
}

export function digiPaperSummary(doc) {
  const { slug, title, type, coverImageUrl, publishDate } = doc.data();
  return {
    id: doc.id,
    slug: slug || doc.id,
    title: title || "",
    type,
    coverImageUrl: coverImageUrl || null,
    publishDate: publishDate?.toDate?.().toISOString() ?? null,
  };
}

function publicationYears(snapshot) {
  return [...new Set(snapshot.docs
    .filter((doc) => hasPublicContentVisibility(doc.data()))
    .map((doc) => doc.data().publishDate?.toDate?.().getFullYear())
    .filter(Number.isInteger))].sort((a, b) => b - a);
}

export async function getDigiPaperPage({ type, year, month, page }) {
  const published = publishedIssues();
  let query = published.where("type", "==", type);

  if (year) {
    const start = new Date(year, month ?? 0, 1);
    const end = month === null ? new Date(year + 1, 0, 1) : new Date(year, month + 1, 1);
    query = query.where("publishDate", ">=", start).where("publishDate", "<", end);
  }

  query = query.orderBy("createdAt", "asc");
  const [snapshot, yearSnapshot] = await Promise.all([
    query.select(...summaryFields).get(),
    published.select("publishDate", ...visibilityFields).get(),
  ]);
  return summarizePage(snapshot.docs.filter((doc) => hasPublicContentVisibility(doc.data())), page, yearSnapshot);
}

// Month-only browsing on mobile spans all publication years in archive order.
export async function getMobileDigiPaperPage(filters) {
  const { type, year, month, page } = filters;
  if (type !== "monthly" || year || month === null) return getDigiPaperPage(filters);

  const published = publishedIssues();
  const [monthly, dates] = await Promise.all([
    published.where("type", "==", type).orderBy("createdAt", "asc")
      .select(...summaryFields).get(),
    published.select("publishDate", ...visibilityFields).get(),
  ]);
  const matches = monthly.docs.filter((doc) => hasPublicContentVisibility(doc.data())
    && doc.get("publishDate")?.toDate?.().getMonth() === month);
  return summarizePage(matches, page, dates);
}

function summarizePage(matches, page, yearSnapshot) {
  const total = matches.length;
  const totalPages = Math.ceil(total / DIGIPAPER_PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const offset = (currentPage - 1) * DIGIPAPER_PAGE_SIZE;
  return {
    issues: matches.slice(offset, offset + DIGIPAPER_PAGE_SIZE).map(digiPaperSummary),
    total, totalPages, page: currentPage, years: publicationYears(yearSnapshot),
  };
}

async function hasDisplayableCover(coverUrl) {
  try {
    const url = new URL(coverUrl);
    if (url.origin !== "https://firebasestorage.googleapis.com") return false;

    // The stored filename can say .webp even when Firebase serves a TIFF.
    const response = await fetch(url, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(2500) });
    const format = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    return response.ok && /^image\/(?:avif|bmp|gif|jpeg|png|svg\+xml|webp|x-icon|vnd\.microsoft\.icon)$/.test(format);
  } catch {
    return false;
  }
}

async function latestIssuesForEdition(type, maximum = 2) {
  const query = publishedIssues().where("type", "==", type).orderBy("publishDate", "desc")
    .select(...summaryFields).limit(8);
  let batch = await query.get();
  const issues = [];
  while (!batch.empty) {
    for (const doc of batch.docs) {
      if (!hasPublicContentVisibility(doc.data())) continue;
      const coverImageUrl = safeImageUrl(doc.get("coverImageUrl"));
      if (doc.get("publishDate")?.toDate && coverImageUrl && await hasDisplayableCover(coverImageUrl)) {
        issues.push({ ...digiPaperSummary(doc), coverImageUrl });
        if (issues.length >= maximum) return issues;
      }
    }
    if (batch.size < 8) break;
    batch = await query.startAfter(batch.docs.at(-1)).get();
  }
  return issues;
}

export async function getLatestDigiPapers() {
  const editionIssues = await Promise.all(editionTypes.map((type) => latestIssuesForEdition(type, 2)));
  return editionIssues.flat();
}
