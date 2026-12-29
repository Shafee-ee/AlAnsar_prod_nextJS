import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
    project_id: "demo-topic-pagination",
    client_email: "topic-pagination@demo.invalid",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}

const { listDevotionalEntries } = await import("../src/lib/devotionalDatabase.js");

function fixtureEntry(order, topicId = null) {
  return {
    contentId: `dv_00000000-0000-4000-8000-${String(order).padStart(12, "0")}`,
    schemaVersion: 1,
    categoryId: "adkar",
    topicId,
    topicLabelEn: topicId ? "Later topic" : null,
    topicLabelKn: topicId ? "ನಂತರದ ವಿಷಯ" : null,
    headingEn: topicId ? `Later topic entry ${order}` : `Other entry ${order}`,
    headingKn: `ಶೀರ್ಷಿಕೆ ${order}`,
    textArabic: "اللَّهُمَّ",
    sourceReference: null,
    displayOrder: order,
    status: "draft",
    contentRevision: `rev_${order}`,
    publishedRevision: null,
    sourceFingerprint: `fingerprint_${order}`,
  };
}

function readOnlyFakeDb(entries) {
  const whereCalls = [];
  return {
    whereCalls,
    collection(name) {
      assert.equal(name, "devotionals");
      return {
        where(field, operator, value) {
          assert.equal(operator, "==");
          whereCalls.push([field, value]);
          return {
            async get() {
              const docs = entries.filter((entry) => entry[field] === value).map((entry) => ({
                id: entry.contentId,
                exists: true,
                data: () => entry,
              }));
              return { docs, size: docs.length };
            },
          };
        },
      };
    },
  };
}

test("topic filtering selects matches beyond the old first page before applying pagination", async () => {
  const entries = Array.from({ length: 60 }, (_, index) => fixtureEntry(index + 1, index >= 50 && index < 56 ? "later-topic" : null));
  const db = readOnlyFakeDb(entries);
  const first = await listDevotionalEntries(db, { categoryId: "adkar", topicId: "later-topic", status: "draft", pageSize: 2 });
  assert.deepEqual(first.entries.map((entry) => entry.displayOrder), [51, 52]);
  assert.ok(first.nextCursor);
  assert.deepEqual(db.whereCalls, [["topicId", "later-topic"]]);

  const second = await listDevotionalEntries(db, { categoryId: "adkar", topicId: "later-topic", status: "draft", pageSize: 2, startAfter: first.nextCursor });
  assert.deepEqual(second.entries.map((entry) => entry.displayOrder), [53, 54]);
  assert.ok(second.nextCursor);
  const third = await listDevotionalEntries(db, { categoryId: "adkar", topicId: "later-topic", status: "draft", pageSize: 2, startAfter: second.nextCursor });
  assert.deepEqual(third.entries.map((entry) => entry.displayOrder), [55, 56]);
  assert.equal(third.nextCursor, null);
});

test("topic filtering composes with heading search before paging", async () => {
  const entries = [fixtureEntry(1, "target-topic"), fixtureEntry(51, "target-topic")];
  const db = readOnlyFakeDb(entries);
  const page = await listDevotionalEntries(db, { categoryId: "adkar", topicId: "target-topic", search: "entry 51", pageSize: 1 });
  assert.deepEqual(page.entries.map((entry) => entry.displayOrder), [51]);
  assert.equal(page.nextCursor, null);
});

test("desktop and mobile managers send topic filters to the paginated admin query", () => {
  const api = readFileSync(new URL("../src/app/api/admin/devotionals/route.js", import.meta.url), "utf8");
  const desktop = readFileSync(new URL("../src/app/admin/devotionals/page.jsx", import.meta.url), "utf8");
  const mobile = readFileSync(new URL("../src/app/app/features/devotionals/ManageDevotionalsScreen.jsx", import.meta.url), "utf8");
  assert.match(api, /topicId: params\.get\("topicId"\)/);
  assert.match(desktop, /if \(topicId\) params\.set\("topicId", topicId\)/);
  assert.match(mobile, /if \(topicId\) params\.set\("topicId", topicId\)/);
});

test("public category screen filters its complete published snapshot without separate pagination", () => {
  const publicCategory = readFileSync(new URL("../src/app/app/library/category/[categoryId]/page.jsx", import.meta.url), "utf8");
  assert.match(publicCategory, /canonicalDevotionalCategoryId\(entry\.categoryId\) === categoryId/);
  assert.match(publicCategory, /selectedTopic === "all" \|\| entry\.topicId === selectedTopic/);
  assert.doesNotMatch(publicCategory, /nextCursor|Load more/);
});
