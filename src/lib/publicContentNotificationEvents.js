import { createHash } from "node:crypto";
import { NOTIFICATION_EVENTS, notificationEvent } from "./notificationEvents.js";

const types = Object.freeze({
  articles: "content.article-published",
  digipaper: "content.digipaper-published",
});

function eventId(collection, contentId, version) {
  return createHash("sha256").update(`${collection}:${contentId}:published:${version}`).digest("hex");
}

export function publicContentNotification({ collection, contentId, slug, category, version, recordedAt = Date.now() }) {
  const type = types[category];
  if (!type || !Number.isSafeInteger(version) || version < 1) throw new Error("Invalid public content publication event");
  const id = eventId(collection, contentId, version);
  return {
    id,
    ...notificationEvent({
      type,
      subject: { kind: "public-content", id: contentId },
      audience: { kind: "public-content", category },
      recordedAt,
      payload: { collection, slug, category, publicationNotificationId: id, version },
      channels: ["in-app", "fcm"],
    }),
  };
}

export function createPublicContentNotification(transaction, db, event) {
  const { id, ...data } = event;
  transaction.create(db.collection(NOTIFICATION_EVENTS).doc(id), data);
}
