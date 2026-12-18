import test from "node:test";
import assert from "node:assert/strict";
import { publicContentNotification } from "../src/lib/publicContentNotificationEvents.js";
import { notificationAudience, notificationSourceIsCurrent } from "../src/lib/notificationRecipients.js";
import { notificationMessage } from "../src/lib/notificationMessage.js";
import { notificationPreferencesFor } from "../src/lib/notificationPreferences.js";

test("public content publication events are deterministic and safe", async () => {
  const event = publicContentNotification({
    collection: "articles", contentId: "article-1", slug: "article-one", category: "articles", version: 1, recordedAt: 123,
  });
  const retry = publicContentNotification({
    collection: "articles", contentId: "article-1", slug: "article-one", category: "articles", version: 1, recordedAt: 456,
  });
  assert.equal(event.id, retry.id);
  assert.equal(event.type, "content.article-published");
  assert.deepEqual(notificationAudience(event), { kind: "public-content", category: "articles" });
  assert.deepEqual(notificationMessage(event).content, {
    en: { title: "New article available", body: "A new article is ready to read." },
    kn: { title: "ಹೊಸ ಲೇಖನ ಲಭ್ಯವಿದೆ", body: "ಹೊಸ ಲೇಖನ ಓದಲು ಸಿದ್ಧವಾಗಿದೆ." },
  });
  assert.equal(notificationMessage(event).destination, "/app/articles/article-one");
});

test("new public-content preferences default on without changing existing categories", () => {
  assert.equal(notificationPreferencesFor("user", {}).articles, true);
  assert.equal(notificationPreferencesFor("user", {}).digipaper, true);
  assert.equal(notificationPreferencesFor("user", {}).moonSightings, true);
  assert.equal(notificationPreferencesFor("user", { articles: true }).articles, true);
  assert.equal(notificationPreferencesFor("user", { articles: false }).articles, false);
  assert.equal(notificationPreferencesFor("user", { digipaper: false }).digipaper, false);
});

test("public content source validation requires the current publication marker", async () => {
  const event = publicContentNotification({
    collection: "digipaper_issues", contentId: "issue-1", slug: "issue-1", category: "digipaper", version: 2, recordedAt: 123,
  });
  const docs = new Map([[
    "digipaper_issues/issue-1", { exists: true, data: () => ({ status: "published", visibility: "public", publicationNotificationId: event.id }), get: (key) => ({ status: "published", publicationNotificationId: event.id })[key] },
  ]]);
  const db = { collection: (name) => ({ doc: (id) => ({ path: `${name}/${id}` }) }) };
  assert.equal(await notificationSourceIsCurrent(db, event, async (ref) => docs.get(ref.path)), true);
});
