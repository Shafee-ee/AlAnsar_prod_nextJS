import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(req) {
  try {
    const { articleId } = await req.json();

    if (typeof articleId !== "string" || !articleId || articleId.includes("/")) {
      return NextResponse.json(
        { error: "articleId is required" },
        { status: 400 },
      );
    }

    const articleRef = adminDB.collection("articles").doc(articleId);

    const found = await adminDB.runTransaction(async (transaction) => {
      const article = await transaction.get(articleRef);
      const data = article.data();
      if (!hasPublicContentVisibility(data) || data.status !== "published") return false;
      transaction.update(articleRef, { views: FieldValue.increment(1) });
      return true;
    });
    if (!found) return NextResponse.json({ error: "Article not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Article view error:", error);

    return NextResponse.json(
      { error: "Failed to record view" },
      { status: 500 },
    );
  }
}
