import { NextResponse } from "next/server";
import { adminDB } from "@/lib/firebaseAdmin";
import admin from "firebase-admin";

export async function GET(req) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const match = authHeader.match(/^Bearer (.+)$/);

    if (!match) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const decoded = await admin.auth().verifyIdToken(match[1]);

    const isAdmin =
      decoded.admin === true ||
      decoded.isAdmin === true ||
      (process.env.ADMIN_UIDS || "")
        .split(",")
        .map((uid) => uid.trim())
        .filter(Boolean)
        .includes(decoded.uid);

    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const snapshot = await adminDB
      .collection("qna_submissions")
      .where("status", "==", "pending")
      .get();

    return NextResponse.json({ count: snapshot.size });
  } catch (err) {
    console.error("Count fetch error:", err);

    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
