import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const projectId = "demo-stage4d1";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
if (firestoreHost && !/^127\.0\.0\.1:\d+$/.test(firestoreHost)) throw new Error("Use a loopback Firestore emulator.");
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
    project_id: projectId,
    client_email: "stage4d1@demo.invalid",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}

const emulator = Boolean(firestoreHost && process.env.GCLOUD_PROJECT === projectId);
const options = { skip: !emulator };
const operations = await import("../src/lib/devotionalDatabase.js");
const { DEVOTIONAL_AUDIT_COLLECTION, DEVOTIONAL_CATEGORY_COLLECTION, DEVOTIONAL_COLLECTION,
  DevotionalDatabaseError, createDevotionalDraft, getDevotionalEntry,
  initializeDevotionalCategories, listDevotionalEntries, listDevotionalRevisions,
  updateDevotionalEntry } = operations;

let app;
let db;
const admin = { uid: "stage4d-admin", role: "admin" };
const superadmin = { uid: "stage4d-superadmin", role: "superadmin" };

before(async () => {
  if (!emulator) return;
  app = initializeApp({ projectId }, "stage4d-database");
  db = getFirestore(app);
});

beforeEach(async () => {
  if (!emulator) return;
  const response = await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
});

after(async () => {
  await db?.terminate();
  if (app) await deleteApp(app);
});

function content(overrides = {}) {
  return {
    categoryId: "jalsa",
    headingEn: "Opening Jalsa Dua",
    headingKn: "ಆರಂಭಿಕ ಜಲ್ಸಾ ದುಆ",
    textArabic: "  اللَّهُمَّ\r\nرَبِّ اغْفِرْ لِي  ",
    sourceReference: "Approved manuscript",
    displayOrder: 12,
    ...overrides,
  };
}

async function create(input = content(), actor = admin) {
  return createDevotionalDraft(db, input, actor);
}

test("category initialization is idempotent and preserves existing documents", options, async () => {
  await initializeDevotionalCategories(db);
  const first = await db.collection(DEVOTIONAL_CATEGORY_COLLECTION).doc("jalsa").get();
  assert.equal(first.exists, true);
  await first.ref.update({ labelKn: "Client confirmed later", customField: "preserved" });
  await initializeDevotionalCategories(db);
  const second = await first.ref.get();
  assert.equal(second.data().labelKn, "Client confirmed later");
  assert.equal(second.data().customField, "preserved");
  assert.equal((await db.collection(DEVOTIONAL_CATEGORY_COLLECTION).get()).size, 11);
});

test("creates a valid draft with immutable revision and audit records", options, async () => {
  const result = await create();
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).doc(result.contentId).get();
  assert.equal(snapshot.data().contentId, result.contentId);
  assert.equal(snapshot.data().status, "draft");
  assert.equal(snapshot.data().contentRevision, result.revisionId);
  assert.equal(snapshot.data().publishedRevision, null);
  assert.equal(snapshot.data().textArabic, content().textArabic);
  assert.equal((await snapshot.ref.collection("revisions").doc(result.revisionId).get()).exists, true);
  const audit = await db.collection(DEVOTIONAL_AUDIT_COLLECTION).where("targetContentId", "==", result.contentId).get();
  assert.equal(audit.size, 1);
  assert.equal(audit.docs[0].data().actorUid, admin.uid);
});

test("persists rich Dua companions and synchronized plain fields in entries and revisions", options, async () => {
  const richTextArabic = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "rtl" }, content: [{ type: "text", text: "دُعَاء", marks: [{ type: "bold" }] }] }] };
  const richTextEnglish = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "ltr" }, content: [{ type: "text", text: "First translation" }] }] };
  const created = await create(content({ categoryId: "dua", textArabic: "old", textEnglish: "old English", richTextArabic, richTextEnglish }));
  let saved = await getDevotionalEntry(db, created.contentId);
  assert.equal(saved.textArabic, "دُعَاء");
  assert.equal(saved.textEnglish, "First translation");
  assert.deepEqual(saved.richTextArabic, richTextArabic);
  const firstRevision = await db.collection(DEVOTIONAL_COLLECTION).doc(created.contentId).collection("revisions").doc(created.revisionId).get();
  assert.equal(firstRevision.data().textEnglish, "First translation");
  assert.deepEqual(firstRevision.data().richTextEnglish, richTextEnglish);

  const richTextKannada = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ಕನ್ನಡ ಅರ್ಥ" }] }] };
  const updated = await updateDevotionalEntry(db, created.contentId, {
    textEnglish: "stale plain value",
    textKannada: "stale Kannada",
    richTextEnglish: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Updated translation" }] }] },
    richTextKannada,
  }, { actor: admin, expectedContentRevision: created.revisionId });
  saved = await getDevotionalEntry(db, created.contentId);
  assert.equal(saved.textEnglish, "Updated translation");
  assert.equal(saved.textKannada, "ಕನ್ನಡ ಅರ್ಥ");
  assert.deepEqual(saved.richTextKannada, richTextKannada);
  const nextRevision = await db.collection(DEVOTIONAL_COLLECTION).doc(created.contentId).collection("revisions").doc(updated.revisionId).get();
  assert.equal(nextRevision.data().textKannada, "ಕನ್ನಡ ಅರ್ಥ");
});

test("rejects invalid content before any database write", options, async () => {
  await assert.rejects(() => create(content({ categoryId: "quran" })), (error) => error.code === "INVALID_CONTENT");
  assert.equal((await db.collection(DEVOTIONAL_COLLECTION).get()).empty, true);
  await assert.rejects(() => create(content({ headingEn: "" })), DevotionalDatabaseError);
});

test("preserves stable IDs and exact Arabic text through edits", options, async () => {
  const created = await create();
  const updated = await updateDevotionalEntry(db, created.contentId, {
    headingEn: "Edited heading",
    textArabic: content().textArabic,
  }, { actor: admin, expectedContentRevision: created.revisionId });
  assert.equal(updated.entry.contentId, created.contentId);
  assert.equal(updated.entry.textArabic, content().textArabic);
  assert.notEqual(updated.revisionId, created.revisionId);
});

test("retrieves entries, filters by category/status and paginates deterministically", options, async () => {
  const first = await create(content({ categoryId: "jalsa", displayOrder: 2 }));
  const second = await create(content({ categoryId: "jalsa", displayOrder: 1 }));
  await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const one = await listDevotionalEntries(db, { categoryId: "jalsa", status: "draft", pageSize: 1 });
  assert.equal(one.entries.length, 1);
  assert.equal(one.entries[0].contentId, second.contentId);
  assert.ok(one.nextCursor);
  const two = await listDevotionalEntries(db, { categoryId: "jalsa", status: "draft", pageSize: 1, startAfter: one.nextCursor });
  assert.deepEqual(two.entries.map(({ contentId }) => contentId), [first.contentId]);
});

test("returns immutable revision history and preserves approved publishedRevision", options, async () => {
  const created = await create();
  const published = await db.collection(DEVOTIONAL_COLLECTION).doc(created.contentId).get();
  await published.ref.update({
    status: "published",
    publishedRevision: created.revisionId,
  });
  const updated = await updateDevotionalEntry(db, created.contentId, { headingKn: "ಹೊಸ ಶೀರ್ಷಿಕೆ" }, {
    actor: superadmin,
    expectedContentRevision: created.revisionId,
  });
  assert.equal(updated.entry.publishedRevision, created.revisionId);
  assert.notEqual(updated.entry.contentRevision, updated.entry.publishedRevision);
  const history = await listDevotionalRevisions(db, created.contentId, { pageSize: 10 });
  assert.equal(history.revisions.length, 2);
  assert.equal(history.revisions[0].textArabic, content().textArabic);
});

test("rejects stale edits and handles concurrent updates with one winner", options, async () => {
  const created = await create();
  const attempts = await Promise.allSettled([
    updateDevotionalEntry(db, created.contentId, { headingEn: "First" }, { actor: admin, expectedContentRevision: created.revisionId }),
    updateDevotionalEntry(db, created.contentId, { headingEn: "Second" }, { actor: superadmin, expectedContentRevision: created.revisionId }),
  ]);
  assert.equal(attempts.filter(({ status }) => status === "fulfilled").length, 1);
  assert.equal(attempts.filter(({ status, reason }) => status === "rejected" && reason.code === "STALE_REVISION").length, 1);
  await assert.rejects(() => updateDevotionalEntry(db, created.contentId, { headingEn: "Stale" }, {
    actor: admin,
    expectedContentRevision: created.revisionId,
  }), (error) => error.code === "STALE_REVISION");
});

test("does not create a revision or audit event for unchanged content", options, async () => {
  const created = await create();
  const result = await updateDevotionalEntry(db, created.contentId, content(), {
    actor: admin,
    expectedContentRevision: created.revisionId,
  });
  assert.equal(result.unchanged, true);
  assert.equal((await db.collection(DEVOTIONAL_AUDIT_COLLECTION).where("targetContentId", "==", created.contentId).get()).size, 1);
  assert.equal((await db.collection(DEVOTIONAL_COLLECTION).doc(created.contentId).collection("revisions").get()).size, 1);
});

test("transaction failure leaves no partial draft, revision or audit records", options, async () => {
  const failingDb = {
    collection: (...args) => db.collection(...args),
    runTransaction: (callback) => db.runTransaction((transaction) => callback({
      create(ref, value) {
        transaction.create(ref, value);
        if (ref.path.startsWith(`${DEVOTIONAL_COLLECTION}/`)) throw new Error("forced transaction failure");
      },
    })),
  };
  await assert.rejects(() => createDevotionalDraft(failingDb, content(), admin), /forced transaction failure/);
  assert.equal((await db.collection(DEVOTIONAL_COLLECTION).get()).empty, true);
  assert.equal((await db.collection(DEVOTIONAL_AUDIT_COLLECTION).get()).empty, true);
});
