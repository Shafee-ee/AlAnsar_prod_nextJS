import { adminDB } from "@/lib/firebaseAdmin";
import { articleSummary } from "@/lib/articleReads";
import { visibleTranslation } from "@/lib/mobileArticleData";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const category = params.get("category");
  const exclude = params.get("exclude");
  const headers = { "Cache-Control": "no-store" };
  if (!category) return Response.json({ articles: [] }, { headers });
  try {
    const snapshot = await adminDB.collection("articles").where("category", "==", category)
      .where("status", "==", "published").limit(6).get();
    const articles = [];
    for (const doc of snapshot.docs) {
      if (doc.id === exclude || !hasPublicContentVisibility(doc.data())) continue;
      const translations = {};
      const candidates = await doc.ref.collection("translations").get();
      for (const candidate of candidates.docs) {
        const translation = candidate.data();
        if (!visibleTranslation(translation)) continue;
        const { title, excerpt, author, language } = translation;
        translations[candidate.id] = { title, excerpt, author, language };
      }
      if (Object.keys(translations).length) articles.push({ ...articleSummary(doc), translations });
      if (articles.length === 5) break;
    }
    return Response.json({ articles }, { headers });
  } catch (error) {
    console.error("Related articles lookup failed:", error);
    return Response.json({ error: "Articles unavailable" }, { status: 500, headers });
  }
}
