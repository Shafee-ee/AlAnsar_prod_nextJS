import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { articleSummary, readArticleTranslation } from "@/lib/articleReads";
import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";

async function listArticles(request, manage) {
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "kn";
  try {
    const collection = adminDB.collection("articles");
    const snapshot = await (manage ? collection : collection.where("status", "==", "published")).get();
    const records = await Promise.all(snapshot.docs.map(async (doc) => {
      if (manage) {
        const translation = (await doc.ref.collection("translations").doc(lang).get()).data();
        return { ...doc.data(), id: doc.id, title: translation?.title || doc.data().slug };
      }
      if (!hasPublicContentVisibility(doc.data())) return null;
      const translation = await readArticleTranslation(doc.ref, lang);
      return translation && { ...articleSummary(doc), title: translation.title };
    }));
    const date = (value) => value?.toMillis?.() ?? (Date.parse(value) || 0);
    const articles = records.filter(Boolean).sort((a, b) => date(b.createdAt) - date(a.createdAt));
    return Response.json({ articles }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Articles API error:", error);
    return Response.json({ articles: [] }, { status: 500 });
  }
}

const listManaged = withRequiredRole(ROLE.ADMIN, (request) => listArticles(request, true));

export function GET(request) {
  return new URL(request.url).searchParams.get("manage") === "true" ? listManaged(request) : listArticles(request, false);
}
