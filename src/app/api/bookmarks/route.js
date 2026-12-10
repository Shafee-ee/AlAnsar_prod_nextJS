import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "@/lib/firebaseAdmin";
import { AuthorizationError, assertActiveSession, authorizeRequest, authorizationErrorResponse } from "@/lib/authorization";
import { resolveBookmarkContent } from "@/lib/bookmarkContent";
import { BOOKMARK_TYPES, isContentId } from "@/lib/contentIdentifiers";
import { decodePersonalCursor, readPersonalPage } from "@/lib/personalPagination";

const headers = { "Cache-Control": "private, no-store" };
const json = (data, status = 200) => Response.json(data, { status, headers });

function bookmarkDoc(collection, type, id) {
  const key = createHash("sha256").update(`${type}:${id}`).digest("hex");
  return collection.doc(key);
}

function invalidTarget(type, id) {
  return !BOOKMARK_TYPES.includes(type) || !isContentId(id);
}

function withBookmarks(handler) {
  return async (request) => {
    try {
      const { uid, authTime } = await authorizeRequest(request);
      const owner = adminDB.collection("users").doc(uid);
      return await handler(request, owner.collection("bookmarks"), owner, authTime);
    } catch (error) {
      if (error instanceof AuthorizationError) return authorizationErrorResponse(error);
      console.error("Bookmark request failed", error);
      return json({ error: "Unable to access bookmarks" }, 500);
    }
  };
}

export const GET = withBookmarks(async (request, collection) => {
  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const lang = params.get("lang") === "kn" ? "kn" : "en";
  if (params.has("id")) {
    const id = params.get("id");
    if (invalidTarget(type, id)) return json({ error: "Invalid bookmark" }, 400);
    const [bookmark, item] = await Promise.all([bookmarkDoc(collection, type, id).get(), resolveBookmarkContent(type, id, lang)]);
    return json({ saved: bookmark.exists, available: Boolean(item) });
  }

  const cursor = decodePersonalCursor(params.get("cursor"));
  if ((type !== null && !BOOKMARK_TYPES.includes(type)) || (params.has("cursor") && !cursor)) {
    return json({ error: "Invalid bookmark filter or cursor" }, 400);
  }
  const query = type ? collection.where("type", "==", type) : collection;
  const { items, nextCursor } = await readPersonalPage(query, cursor);
  const resolved = await Promise.all(items.map((doc) => {
    const { type: itemType, contentId } = doc.data();
    return resolveBookmarkContent(itemType, contentId, lang);
  }));
  return json({ items: resolved.filter(Boolean), nextCursor });
});

export const PUT = withBookmarks(async (request, collection, owner, authTime) => {
  const body = await request.json().catch(() => null);
  const { type, id } = body || {};
  if (!body || Object.keys(body).some((key) => !["type", "id"].includes(key)) || invalidTarget(type, id)) {
    return json({ error: "Invalid bookmark" }, 400);
  }
  const ref = bookmarkDoc(collection, type, id);
  const lang = new URL(request.url).searchParams.get("lang") === "kn" ? "kn" : "en";
  const saved = await adminDB.runTransaction(async (transaction) => {
    const [profile, existing] = await transaction.getAll(owner, ref);
    if (!profile.exists) throw new AuthorizationError("Account profile is required", 403);
    assertActiveSession(profile.data(), authTime);
    const item = await resolveBookmarkContent(type, id, lang, (content) => transaction.get(content));
    if (!item) return false;
    if (!existing.exists) transaction.create(ref, { type, contentId: id, createdAt: FieldValue.serverTimestamp() });
    return true;
  });
  return saved ? json({ saved: true }) : json({ error: "Content unavailable" }, 404);
});

export const DELETE = withBookmarks(async (request, collection, owner, authTime) => {
  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const id = params.get("id");
  if (invalidTarget(type, id)) return json({ error: "Invalid bookmark" }, 400);
  await adminDB.runTransaction(async (transaction) => {
    const profile = await transaction.get(owner);
    if (!profile.exists) throw new AuthorizationError("Account profile is required", 403);
    assertActiveSession(profile.data(), authTime);
    transaction.delete(bookmarkDoc(collection, type, id));
  });
  return json({ saved: false });
});
