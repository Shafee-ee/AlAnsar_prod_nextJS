import { adminDB } from "@/lib/firebaseAdmin";
import { visibleTranslation } from "./mobileArticleData.js";

export function articleSummary(doc) {
  const { slug, category, coverImage, image, status, isFeatured, likes, views, createdAt, updatedAt, publishedAt } = doc.data();
  return { id: doc.id, slug, category, coverImage: coverImage || image, status, isFeatured, likes, views, createdAt, updatedAt, publishedAt };
}

export async function readArticleTranslation(ref, lang) {
  const primary = (await ref.collection("translations").doc(lang).get()).data();
  if (visibleTranslation(primary)) return primary;
  if (lang !== "kn") {
    const fallback = (await ref.collection("translations").doc("kn").get()).data();
    if (visibleTranslation(fallback)) return fallback;
  }
  return null;
}
