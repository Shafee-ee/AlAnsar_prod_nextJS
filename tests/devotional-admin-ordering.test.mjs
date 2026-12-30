import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { sortDevotionalAdminEntries } from "../src/lib/devotionalAdminOrdering.js";
import { devotionalAdminSaveDestination } from "../src/lib/devotionalAdminNavigation.js";

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
    project_id: "demo-admin-ordering",
    client_email: "admin-ordering@demo.invalid",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}
const { listDevotionalEntries } = await import("../src/lib/devotionalDatabase.js");

const id = (tail) => `dv_00000000-0000-4000-8000-${String(tail).padStart(12, "0")}`;
const entry = (tail, values = {}) => ({
  contentId: id(tail), categoryId: "duas", displayOrder: tail, status: "draft",
  createdAt: new Date(`2026-12-${String(tail).padStart(2, "0")}T00:00:00Z`), ...values,
});

test("admin lists order each lifecycle state by its newest relevant timestamp", () => {
  assert.deepEqual(sortDevotionalAdminEntries([
    entry(1, { status: "published", publishedAt: new Date("2026-12-03") }),
    entry(2, { status: "published", publishedAt: new Date("2026-12-05") }),
    entry(3, { status: "archived", archivedAt: new Date("2026-12-06") }),
    entry(4, { status: "archived", archivedAt: new Date("2026-12-04") }),
    entry(5), entry(6),
  ]).map((item) => item.contentId), [id(3), id(6), id(2), id(5), id(4), id(1)]);
});

test("legacy entries fall back to update and creation timestamps without changing display order", () => {
  const rows = [
    entry(1, { status: "published", updatedAt: new Date("2026-12-04"), displayOrder: 1 }),
    entry(2, { status: "published", publishedAt: { _seconds: Date.parse("2026-12-02T00:00:00Z") / 1000 }, displayOrder: 99 }),
    entry(3, { status: "archived", updatedAt: new Date("2026-12-08"), createdAt: new Date("2026-12-01") }),
  ];
  assert.deepEqual(sortDevotionalAdminEntries(rows).map((item) => item.contentId), [id(3), id(1), id(2)]);
  assert.deepEqual(rows.map((item) => item.displayOrder), [1, 99, 3]);
});

test("admin pagination follows the same chronological order across page boundaries", async () => {
  const docs = [
    { id: id(1), exists: true, data: () => entry(1, { createdAt: new Date("2026-12-01") }) },
    { id: id(2), exists: true, data: () => entry(2, { createdAt: new Date("2026-12-03") }) },
    { id: id(3), exists: true, data: () => entry(3, { createdAt: new Date("2026-12-02") }) },
  ];
  const db = { collection: () => {
    const query = { where: () => query, get: async () => ({ docs }) };
    return query;
  } };
  const first = await listDevotionalEntries(db, { status: "draft", pageSize: 2, adminOrdering: true });
  const second = await listDevotionalEntries(db, { status: "draft", pageSize: 2, startAfter: first.nextCursor, adminOrdering: true });
  assert.deepEqual(first.entries.map((item) => item.contentId), [id(2), id(3)]);
  assert.deepEqual(second.entries.map((item) => item.contentId), [id(1)]);
});

test("save navigation only happens after complete success", () => {
  assert.equal(devotionalAdminSaveDestination({ created: true, succeeded: true }), "/admin/devotionals?status=draft&saved=1");
  assert.equal(devotionalAdminSaveDestination({ published: true, succeeded: true }), "/admin/devotionals?status=published&published=1");
  assert.equal(devotionalAdminSaveDestination({ published: true, succeeded: true, returnTo: "/admin/devotionals?categoryId=duas&topicId=prayer&search=night&cursors=%5Bnull%2C%22cursor%22%5D" }), "/admin/devotionals?categoryId=duas&topicId=prayer&search=night&status=published&published=1");
  assert.equal(devotionalAdminSaveDestination({ created: true, published: true, succeeded: false }), null);
  assert.equal(devotionalAdminSaveDestination({ created: false, published: false, succeeded: true }), null);
});
