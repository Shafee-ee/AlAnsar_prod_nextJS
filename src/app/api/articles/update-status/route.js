import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import { createPublicContentNotification, publicContentNotification } from "@/lib/publicContentNotificationEvents";

async function handleRequest(req) {
  try {
    const { articleId, status } = await req.json();

    if (!articleId || !status) {
      return NextResponse.json(
        { error: "Missing articleId or Status" },
        { status: 400 },
      );
    }

    if (!["draft", "published"].includes(status)) {
      return NextResponse.json({ error: "Invalid Status" }, { status: 400 });
    }

    const ref = adminDB.collection("articles").doc(articleId);
    const found = await adminDB.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return false;
      const now = new Date();
      const article = snapshot.data();
      const publishing = status === "published" && article.status !== "published";
      const version = (Number.isSafeInteger(article.publicationVersion) ? article.publicationVersion : 0) + (publishing ? 1 : 0);
      transaction.update(ref, {
        status,
        updatedAt: now,
        ...(publishing && {
          publishedAt: now,
          publicationVersion: version,
          publicationNotificationId: publicContentNotification({
            collection: "articles", contentId: ref.id, slug: article.slug || ref.id,
            category: "articles", version, recordedAt: now.getTime(),
          }).id,
        }),
      });
      if (publishing) createPublicContentNotification(transaction, adminDB, publicContentNotification({
        collection: "articles", contentId: ref.id, slug: article.slug || ref.id,
        category: "articles", version, recordedAt: now.getTime(),
      }));
      return true;
    });

    if (!found) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Update article status failed:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export const POST = withRequiredRole(ROLE.ADMIN, handleRequest);
