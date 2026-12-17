import { adminDB } from "@/lib/firebaseAdmin";
import { BOOKMARK_TYPES, isContentId } from "./contentIdentifiers.js";
import { visibleTranslation } from "./mobileArticleData.js";
import { hasPublicContentVisibility } from "./contentVisibility.js";
import { localizedQna, readReleasedQna } from "./releasedQna.js";
import { DEVOTIONAL_CATALOG_COLLECTION, DEVOTIONAL_CATALOG_CURRENT_ID, DEVOTIONAL_RELEASE_COLLECTION } from "./devotionalPublication.js";

export async function resolveBookmarkContent(type, id, lang, read = (ref) => ref.get()) {
  if (!BOOKMARK_TYPES.includes(type) || !isContentId(id)) return null;
  if (type === "qna") {
    const qna = localizedQna(await readReleasedQna(id, { read }), lang);
    return qna ? { type, id, title: qna.question, language: qna.language, href: `/app/qna?answer=${encodeURIComponent(id)}` } : null;
  }

  if (type === "digipaper") {
    const issue = (await read(adminDB.collection("digipaper_issues").doc(id))).data();
    if (!hasPublicContentVisibility(issue) || issue.status !== "published" || typeof issue.pdfUrl !== "string" || !issue.pdfUrl) return null;
    return { type, id, title: typeof issue.title === "string" ? issue.title : "", href: `/app/digipaper/${encodeURIComponent(id)}` };
  }

  if (type === "devotional") {
    const pointer = (await read(adminDB.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID))).data();
    if (!pointer?.releaseId) return null;
    const releaseRef = adminDB.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(pointer.releaseId);
    const release = (await read(releaseRef)).data();
    if (release?.state !== "active") return null;
    const item = (await read(releaseRef.collection("items").doc(id))).data();
    if (!item || item.contentId !== id) return null;
    return { type, id, title: lang === "kn" ? item.headingKn : item.headingEn, href: `/app/library/${encodeURIComponent(id)}` };
  }

  if (type === "quran") {
    const match = /^quran:(\d{3}):(\d{3})$/.exec(id);
    if (!match || Number(match[1]) < 1 || Number(match[1]) > 114 || Number(match[2]) < 1) return null;
    return { type, id, title: `Quran ${Number(match[1])}:${Number(match[2])}`, href: `/app/quran?surah=${Number(match[1])}&ayah=${Number(match[2])}` };
  }

  const ref = adminDB.collection("articles").doc(id);
  const article = (await read(ref)).data();
  if (!hasPublicContentVisibility(article) || article.status !== "published" || !isContentId(article.slug)) return null;
  for (const language of lang === "en" ? ["en", "kn"] : ["kn"]) {
    const translation = (await read(ref.collection("translations").doc(language))).data();
    if (visibleTranslation(translation)) {
      return { type, id, title: translation.title, language, href: `/app/articles/${encodeURIComponent(article.slug)}` };
    }
  }
  return null;
}
