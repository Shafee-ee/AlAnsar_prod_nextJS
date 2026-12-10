import { FieldPath, Timestamp } from "firebase-admin/firestore";
import { isContentId } from "./contentIdentifiers.js";

const pageSize = 20;

export function decodePersonalCursor(value) {
  if (!value || value.length > 1600 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const [id, date] = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!isContentId(id)) return null;
    if (typeof date === "string" && Number.isFinite(Date.parse(date))) return [date, id];
    if (Array.isArray(date) && date.length === 2 && date.every(Number.isSafeInteger)) {
      return [new Timestamp(date[0], date[1]), id];
    }
  } catch { /* Invalid cursors are rejected by the caller. */ }
  return null;
}

export async function readPersonalPage(query, cursor, read = (ref) => ref.get()) {
  let ordered = query.orderBy("createdAt", "desc").orderBy(FieldPath.documentId(), "desc");
  if (cursor) ordered = ordered.startAfter(...cursor);
  const { docs } = await read(ordered.limit(pageSize + 1));
  const items = docs.slice(0, pageSize);
  let nextCursor = null;
  if (docs.length > pageSize) {
    const last = items.at(-1);
    const date = last.get("createdAt");
    nextCursor = Buffer.from(JSON.stringify([last.id, date instanceof Timestamp ? [date.seconds, date.nanoseconds] : date])).toString("base64url");
  }
  return { items, nextCursor };
}
