import { translateText } from "@/lib/articleTranslation";
import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";

function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

async function handleRequest(req) {
  try {
    const body = await req.json();

    const { articleId, language, title, content, author, image } = body;

    if (typeof articleId !== "string" || !articleId || typeof language !== "string"
      || typeof title !== "string" || !title.trim() || typeof content !== "string" || !content.trim()) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    const normalizedLanguage = language.trim().toLowerCase();

    const supportedLangs = ["en", "kn"];

    if (!supportedLangs.includes(normalizedLanguage)) {
      return NextResponse.json(
        { error: "Unsupported language" },
        { status: 400 },
      );
    }

    const targetLang = supportedLangs.find(
      (lang) => lang !== normalizedLanguage,
    );

    // verify parent article exists
    const articleRef = adminDB.collection("articles").doc(articleId);
    const articleSnap = await articleRef.get();

    if (!articleSnap.exists) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    const article = articleSnap.data();

    let translated;
    try {
      const [translatedTitle, translatedContent] = await Promise.all([
        translateText(title, normalizedLanguage, targetLang),
        translateText(content, normalizedLanguage, targetLang),
      ]);
      translated = { title: translatedTitle, content: translatedContent };
      if (!translated.title || !translated.content) throw new Error("Empty translation");
    } catch {
      return NextResponse.json({ error: "Translation unavailable" }, { status: 502 });
    }

    //create slug automatically
    let slug = article.slug;

    if (!slug) {
      const englishTitle =
        normalizedLanguage === "en" ? title : translated.title;

      const baseSlug = slugify(englishTitle);

      slug = baseSlug;
      let counter = 2;

      while (true) {
        const existing = await adminDB
          .collection("articles")
          .where("slug", "==", slug)
          .limit(1)
          .get();

        if (existing.empty || existing.docs[0].id === articleId) {
          break;
        }

        slug = `${baseSlug}-${counter}`;
        counter++;
      }
    }

    const batch = adminDB.batch();
    const updatedAt = new Date();
    for (const [lang, values] of [[normalizedLanguage, { title, content }], [targetLang, translated]]) {
      batch.set(articleRef.collection("translations").doc(lang), {
        language: lang, ...values, author: author || "unknown", updatedAt,
      }, { merge: true });
    }
    batch.update(articleRef, { slug, updatedAt, ...(image !== undefined && { coverImage: image || null }) });
    await batch.commit();
    return NextResponse.json({
      articleId,
      language: normalizedLanguage,
      success: true,
    });
  } catch (err) {
    console.error("Create/Upsert translation failed:", err);

    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 },
    );
  }
}

export const POST = withRequiredRole(ROLE.ADMIN, handleRequest);
