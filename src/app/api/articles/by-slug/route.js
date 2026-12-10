import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { articleSummary, readArticleTranslation } from "@/lib/articleReads";

const headers = { "Cache-Control": "no-store" };

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug");
  const lang = params.get("lang")?.trim().toLowerCase() === "en" ? "en" : "kn";
  if (!slug) return Response.json({ error: "Slug required" }, { status: 400, headers });

  try {
    const snapshot = await adminDB.collection("articles").where("slug", "==", slug)
      .where("status", "==", "published").limit(1).get();
    const doc = snapshot.docs[0];
    const translation = hasPublicContentVisibility(doc?.data()) && await readArticleTranslation(doc.ref, lang);
    if (!translation) return Response.json({ error: "Article not found" }, { status: 404, headers });

    const { id, category, coverImage, isFeatured, likes = 0, views = 0 } = articleSummary(doc);
    const { language, title, excerpt, content, author } = translation;
    return Response.json({
      id, slug, category, topics: doc.data().topics, image: coverImage, isFeatured,
      likes, views, language, title, excerpt, content, author,
    }, { headers });
  } catch (error) {
    console.error("Fetch by slug failed:", error);
    return Response.json({ error: "Internal server error" }, { status: 500, headers });
  }
}
