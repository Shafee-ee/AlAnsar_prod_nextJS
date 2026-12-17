import { withRequiredRole } from "@/lib/authorization";
import { adminDB } from "@/lib/firebaseAdmin";

async function handleRequest() {
  const snapshot = await adminDB.collectionGroup("comments").where("status", "==", "visible").limit(100).get();
  const comments = snapshot.docs.map((doc) => {
    const data = doc.data();
    return { id: doc.id, type: data.contentType || "unknown", contentId: data.contentId || null, body: data.body || "", author: data.author || "Reader", uid: data.uid || null, createdAt: data.createdAt?.toDate?.()?.toISOString() || null };
  }).sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
  return Response.json({ comments }, { headers: { "Cache-Control": "private, no-store" } });
}

export const GET = withRequiredRole("admin", handleRequest);
