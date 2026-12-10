import { adminDB } from "@/lib/firebaseAdmin";
import { BOOKMARK_TYPES, isContentId } from "./contentIdentifiers.js";
import { visibleTranslation } from "./mobileArticleData.js";
import { hasPublicContentVisibility } from "./contentVisibility.js";
import { localizedQna, readReleasedQna } from "./releasedQna.js";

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
