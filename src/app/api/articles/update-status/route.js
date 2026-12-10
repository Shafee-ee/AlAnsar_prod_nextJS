import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";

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
      transaction.update(ref, {
        status,
        updatedAt: now,
        ...(status === "published" && article.status !== "published" && !article.publishedAt
          && { publishedAt: now }),
      });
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
