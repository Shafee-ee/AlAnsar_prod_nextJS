import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { hasPublicContentVisibility } from "@/lib/contentVisibility";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(req) {
  try {
    const { articleId, likeId } = await req.json();

    if (typeof articleId !== "string" || !articleId || articleId.includes("/")
      || typeof likeId !== "string" || !likeId || likeId.includes("/")) {
      return NextResponse.json(
        { error: "articleId and likeId are required" },
        { status: 400 },
      );
    }

    const articleRef = adminDB.collection("articles").doc(articleId);
    const likeRef = articleRef.collection("likes").doc(likeId);

    const result = await adminDB.runTransaction(async (transaction) => {
      const [article, likeSnap] = await Promise.all([transaction.get(articleRef), transaction.get(likeRef)]);
      const data = article.data();
      if (!hasPublicContentVisibility(data) || data.status !== "published") return null;

      if (likeSnap.exists) {
        return { alreadyLiked: true };
      }

      transaction.set(likeRef, {
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.update(
        articleRef,
        {
          likes: FieldValue.increment(1),
        },
      );

      return { alreadyLiked: false };
    });

    return result ? NextResponse.json(result) : NextResponse.json({ error: "Article not found" }, { status: 404 });
  } catch (error) {
    console.error("Article like error:", error);

    return NextResponse.json(
      { error: "Failed to like article" },
      { status: 500 },
    );
  }
}

export async function DELETE(req) {
  try {
    const { articleId, likeId } = await req.json();

    if (typeof articleId !== "string" || !articleId || articleId.includes("/")
      || typeof likeId !== "string" || !likeId || likeId.includes("/")) {
      return NextResponse.json(
        { error: "articleId and likeId are required" },
        { status: 400 },
      );
    }

    const articleRef = adminDB.collection("articles").doc(articleId);
    const likeRef = articleRef.collection("likes").doc(likeId);

    const result = await adminDB.runTransaction(async (transaction) => {
      const [article, likeSnap] = await Promise.all([transaction.get(articleRef), transaction.get(likeRef)]);
      const data = article.data();
      if (!hasPublicContentVisibility(data) || data.status !== "published") return null;

      if (!likeSnap.exists) {
        return { alreadyUnliked: true };
      }

      transaction.delete(likeRef);

      transaction.update(
        articleRef,
        {
          likes: FieldValue.increment(-1),
        },
      );

      return { alreadyUnliked: false };
    });

    return result ? NextResponse.json(result) : NextResponse.json({ error: "Article not found" }, { status: 404 });
  } catch (error) {
    console.error("Article unlike error:", error);

    return NextResponse.json(
      { error: "Failed to unlike article" },
      { status: 500 },
    );
  }
}
