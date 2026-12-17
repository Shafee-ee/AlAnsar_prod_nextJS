import { adminDB } from "@/lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";
import { AuthorizationError, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { EDITORIAL_TYPES, engagementRef, resolveEditorialTarget } from "@/lib/editorialEngagement";
import { createHash } from "node:crypto";

const headers = { "Cache-Control": "private, no-store" };
const json = (data, status = 200) => Response.json(data, { status, headers });
const safeId = (value) => typeof value === "string" && value.length > 0 && value.length <= 240 && !value.includes("/");

async function readComments(ref) {
  const snapshot = await ref.collection("comments").where("status", "==", "visible").limit(100).get();
  return snapshot.docs.map((doc) => { const data = doc.data(); return { id: doc.id, body: data.body, author: data.author || "Al Ansar Weekly reader", createdAt: data.createdAt?.toDate?.()?.toISOString() || null }; }).sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt))).slice(0, 20);
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const type = params.get("type"); const id = params.get("id");
  if (!EDITORIAL_TYPES.includes(type) || !safeId(id)) return json({ error: "Invalid editorial content" }, 400);
  if (!await resolveEditorialTarget(type, id)) return json({ error: "Content unavailable" }, 404);
  const ref = engagementRef(type, id); const snapshot = await ref.get(); const data = snapshot.data() || {};
  let liked = false; let uid = null;
  try { const authorized = await authorizeRequest(request); uid = authorized.uid; liked = (await ref.collection("likes").doc(uid).get()).exists; } catch {}
  return json({ likeCount: Number(data.likeCount || 0), commentCount: Number(data.commentCount || 0), liked, comments: await readComments(ref) });
}

async function authorized(request) {
  try { return await authorizeRequest(request); } catch (error) { if (error instanceof AuthorizationError) throw error; throw error; }
}

export async function POST(request) {
  try {
    const { uid, authTime, profile } = await authorized(request);
    const body = await request.json().catch(() => null); const type = body?.type; const id = body?.id;
    if (!EDITORIAL_TYPES.includes(type) || !safeId(id)) return json({ error: "Invalid editorial content" }, 400);
    if (!await resolveEditorialTarget(type, id)) return json({ error: "Content unavailable" }, 404);
    const ref = engagementRef(type, id); const action = body.action === "unlike" ? "unlike" : body.action === "comment" ? "comment" : "like";
    if (action === "comment") {
      const comment = typeof body.body === "string" ? body.body.trim() : "";
      if (!comment || comment.length > 2000) return json({ error: "Comment must be between 1 and 2,000 characters" }, 400);
      const idempotency = typeof body.idempotencyKey === "string" && body.idempotencyKey.length <= 120 ? body.idempotencyKey : `${Date.now()}:${comment}`;
      const commentId = createHash("sha256").update(`${uid}:${idempotency}`).digest("hex");
      await adminDB.runTransaction(async (transaction) => {
        const [profileSnap, existing] = await transaction.getAll(adminDB.collection("users").doc(uid), ref.collection("comments").doc(commentId));
        if (!profileSnap.exists || profileSnap.data()?.sessionsValidAfter > authTime) throw new AuthorizationError("Session ended", 401, "session-ended");
        if (existing.exists) return;
        transaction.create(ref.collection("comments").doc(commentId), { uid, body: comment, author: profile?.name || profile?.displayName || "Al Ansar Weekly reader", contentType: type, contentId: id, status: "visible", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        transaction.set(ref, { type, contentId: id, commentCount: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      });
      return json({ saved: true });
    }
    const likeRef = ref.collection("likes").doc(uid);
    await adminDB.runTransaction(async (transaction) => {
      const [profileSnap, likeSnap] = await transaction.getAll(adminDB.collection("users").doc(uid), likeRef);
      if (!profileSnap.exists || profileSnap.data()?.sessionsValidAfter > authTime) throw new AuthorizationError("Session ended", 401, "session-ended");
      if (action === "like" && !likeSnap.exists) { transaction.create(likeRef, { uid, createdAt: FieldValue.serverTimestamp() }); transaction.set(ref, { type, contentId: id, likeCount: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true }); }
      if (action === "unlike" && likeSnap.exists) { transaction.delete(likeRef); transaction.set(ref, { likeCount: FieldValue.increment(-1), updatedAt: FieldValue.serverTimestamp() }, { merge: true }); }
    });
    return json({ saved: action === "like" });
  } catch (error) { if (error instanceof AuthorizationError) return authorizationErrorResponse(error); console.error("Editorial engagement failed", error); return json({ error: "Engagement unavailable" }, 500); }
}

export async function DELETE(request) {
  try {
    const { uid, authTime, profile, roles } = await authorized(request);
    const body = await request.json().catch(() => null); const type = body?.type; const id = body?.id; const commentId = body?.commentId;
    if (!EDITORIAL_TYPES.includes(type) || !safeId(id) || !/^[a-f0-9]{64}$/.test(commentId || "")) return json({ error: "Invalid comment" }, 400);
    if (!await resolveEditorialTarget(type, id)) return json({ error: "Content unavailable" }, 404);
    const ref = engagementRef(type, id); const commentRef = ref.collection("comments").doc(commentId);
    await adminDB.runTransaction(async (transaction) => {
      const [profileSnap, commentSnap] = await transaction.getAll(adminDB.collection("users").doc(uid), commentRef);
      const comment = commentSnap.data();
      const isModerator = roles?.includes("admin") || roles?.includes("superadmin");
      if (!profileSnap.exists || profileSnap.data()?.sessionsValidAfter > authTime) throw new AuthorizationError("Session ended", 401, "session-ended");
      if (!commentSnap.exists || comment?.status !== "visible") return;
      if (comment.uid !== uid && !isModerator) throw new AuthorizationError("You can only remove your own comments", 403);
      transaction.update(commentRef, { status: "removed", removedAt: FieldValue.serverTimestamp(), removedBy: uid, updatedAt: FieldValue.serverTimestamp() });
      transaction.set(ref, { commentCount: FieldValue.increment(-1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
    return json({ removed: true });
  } catch (error) { if (error instanceof AuthorizationError) return authorizationErrorResponse(error); console.error("Editorial comment removal failed", error); return json({ error: "Comment removal unavailable" }, 500); }
}
