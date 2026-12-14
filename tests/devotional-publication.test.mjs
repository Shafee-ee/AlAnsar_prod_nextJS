import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const projectId = "demo-stage4d2";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
if (firestoreHost && !/^127\.0\.0\.1:\d+$/.test(firestoreHost)) throw new Error("Use a loopback Firestore emulator.");
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
    project_id: projectId,
    client_email: "stage4d2@demo.invalid",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
}

const emulator = Boolean(firestoreHost && process.env.GCLOUD_PROJECT === projectId);
const options = { skip: !emulator };
const database = await import("../src/lib/devotionalDatabase.js");
const publication = await import("../src/lib/devotionalPublication.js");
const {
  DEVOTIONAL_AUDIT_COLLECTION,
  DEVOTIONAL_COLLECTION,
} = database;
const { DEVOTIONAL_CATALOG_COLLECTION, DEVOTIONAL_RELEASE_COLLECTION,
  devotionalReleaseDigest,
  generateDevotionalPublicationRelease, publishDevotionalRevision,
  unpublishDevotionalEntry, archiveDevotionalEntry, restoreArchivedDevotionalEntry,
  rollbackDevotionalRelease } = publication;
const { createDevotionalDraft, updateDevotionalEntry, initializeDevotionalCategories } = database;
const { sortDevotionalEntries } = await import("../src/lib/devotionalValidation.js");

let app;
let db;
const admin = { uid: "stage4d-admin", role: "admin" };
const superadmin = { uid: "stage4d-superadmin", role: "superadmin" };

before(async () => {
  if (!emulator) return;
  app = initializeApp({ projectId }, "stage4d-publication");
  db = getFirestore(app);
});

beforeEach(async () => {
  if (!emulator) return;
  const response = await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
  await initializeDevotionalCategories(db);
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
    textArabic: "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي",
    sourceReference: "Approved manuscript",
    displayOrder: 12,
    ...overrides,
  };
}

async function create(input = content(), actor = admin) {
  return createDevotionalDraft(db, input, actor);
}

async function entry(contentId) {
  return (await db.collection(DEVOTIONAL_COLLECTION).doc(contentId).get()).data();
}

async function release(releaseId) {
  return (await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId).get()).data();
}

async function activePointer() {
  return (await db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc("current").get()).data() ?? null;
}

async function publish(contentId, revisionId, actor = admin) {
  return publishDevotionalRevision(db, contentId, { actor, expectedContentRevision: revisionId });
}

test("publishes drafts, explicitly approves edited revisions and is idempotent", options, async () => {
  const created = await create();
  const first = await publish(created.contentId, created.revisionId);
  assert.equal(first.entry.status, "published");
  assert.equal(first.entry.publishedRevision, created.revisionId);
  const repeated = await publish(created.contentId, created.revisionId);
  assert.equal(repeated.unchanged, true);

  const edited = await updateDevotionalEntry(db, created.contentId, { headingEn: "Edited" }, {
    actor: admin, expectedContentRevision: created.revisionId,
  });
  assert.equal((await entry(created.contentId)).publishedRevision, created.revisionId);
  const approved = await publish(created.contentId, edited.revisionId);
  assert.equal(approved.entry.publishedRevision, edited.revisionId);
  assert.equal((await db.collection(DEVOTIONAL_AUDIT_COLLECTION).where("targetContentId", "==", created.contentId).get()).size, 4);
});

test("supports unpublish, archive, restore and rejects invalid transitions", options, async () => {
  const created = await create();
  await assert.rejects(() => unpublishDevotionalEntry(db, created.contentId, { actor: admin, expectedContentRevision: created.revisionId }), (error) => error.code === "INVALID_TRANSITION");
  await publish(created.contentId, created.revisionId);
  const unpublished = await unpublishDevotionalEntry(db, created.contentId, { actor: admin, expectedContentRevision: created.revisionId });
  assert.equal(unpublished.entry.status, "unpublished");
  const archived = await archiveDevotionalEntry(db, created.contentId, { actor: admin, expectedContentRevision: created.revisionId });
  assert.equal(archived.entry.status, "archived");
  const restored = await restoreArchivedDevotionalEntry(db, created.contentId, { actor: admin, expectedContentRevision: created.revisionId });
  assert.equal(restored.entry.status, "draft");
  assert.equal(restored.entry.publishedRevision, null);
  const repeated = await restoreArchivedDevotionalEntry(db, created.contentId, { actor: admin, expectedContentRevision: created.revisionId });
  assert.equal(repeated.unchanged, true);
});

test("rejects unauthorized and stale lifecycle operations", options, async () => {
  const created = await create();
  await assert.rejects(() => publish(created.contentId, created.revisionId, { uid: "user", role: "user" }), (error) => error.code === "ACTOR_REQUIRED");
  await publish(created.contentId, created.revisionId);
  const edited = await updateDevotionalEntry(db, created.contentId, { headingKn: "ಹೊಸದು" }, { actor: admin, expectedContentRevision: created.revisionId });
  await assert.rejects(() => publish(created.contentId, created.revisionId), (error) => error.code === "STALE_REVISION");
  await publish(created.contentId, edited.revisionId);
});

test("generates a complete immutable release with category metadata, counts, ordering and digest", options, async () => {
  const first = await create(content({ categoryId: "ramadan", displayOrder: 2 }));
  const second = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  await publish(first.contentId, first.revisionId);
  await publish(second.contentId, second.revisionId);
  const result = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-complete-1" });
  assert.equal(result.state, "active");
  const saved = await release(result.releaseId);
  assert.equal(saved.state, "active");
  assert.equal(saved.contentCount, 2);
  assert.equal(saved.categoryCounts.adkar, 1);
  assert.equal(saved.categoryCounts.ramadan, 1);
  assert.equal(saved.categoryMetadata.length, 11);
  const items = sortDevotionalEntries((await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(result.releaseId).collection("items").get()).docs.map((doc) => ({ contentId: doc.id, ...doc.data() })));
  assert.deepEqual(items.map(({ categoryId }) => categoryId), ["adkar", "ramadan"]);
  assert.equal(items[1].textArabic, content().textArabic);
  assert.equal(saved.contentDigest, devotionalReleaseDigest(items, saved.categoryMetadata));
  assert.deepEqual((await activePointer()).releaseId, result.releaseId);
});

test("release uses approved revisions and does not expose unapproved edits from another entry", options, async () => {
  const first = await create(content({ displayOrder: 1 }));
  const second = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(first.contentId, first.revisionId);
  await publish(second.contentId, second.revisionId);
  const edited = await updateDevotionalEntry(db, first.contentId, { textArabic: "غير منشور\nاللَّهُمَّ" }, { actor: admin, expectedContentRevision: first.revisionId });
  await publish(second.contentId, second.revisionId); // safe idempotent approval change
  const result = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-approved-isolation" });
  const item = (await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(result.releaseId).collection("items").doc(first.contentId).get()).data();
  assert.equal(item.approvedRevision, first.revisionId);
  assert.equal(item.textArabic, content().textArabic);
  assert.notEqual(edited.revisionId, first.revisionId);
});

test("empty libraries produce valid releases and release numbers increase monotonically", options, async () => {
  const first = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-empty-1" });
  assert.equal((await release(first.releaseId)).contentCount, 0);
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const second = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-empty-2" });
  assert.equal((await release(second.releaseId)).releaseNumber > (await release(first.releaseId)).releaseNumber, true);
});

test("failed generation leaves the previous release active and failed release inaccessible", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const active = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-failure-base" });
  const second = await create(content({ categoryId: "dua" }));
  await publish(second.contentId, second.revisionId);
  await assert.rejects(() => generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-failure-next", failAfterItems: 1 }), (error) => error.code === "FORCED_RELEASE_FAILURE");
  assert.equal((await activePointer()).releaseId, active.releaseId);
  const op = await db.collection("devotional_publication_operations").doc("release-failure-next").get();
  assert.equal((await release(op.data().releaseId)).state, "failed");
});

test("failed activation preserves the previous pointer and marks the new release failed", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const active = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "activation-base" });
  const edited = await updateDevotionalEntry(db, created.contentId, { headingEn: "Activation candidate" }, { actor: admin, expectedContentRevision: created.revisionId });
  await publish(created.contentId, edited.revisionId);
  let transactionCalls = 0;
  const failingDb = {
    collection: db.collection.bind(db),
    batch: db.batch.bind(db),
    runTransaction: (...args) => {
      transactionCalls += 1;
      if (transactionCalls === 2) return Promise.reject(Object.assign(new Error("forced activation failure"), { code: "FORCED_ACTIVATION_FAILURE" }));
      return db.runTransaction(...args);
    },
  };
  await assert.rejects(() => generateDevotionalPublicationRelease(failingDb, { actor: admin, operationId: "activation-failure" }), /forced activation failure/);
  assert.equal((await activePointer()).releaseId, active.releaseId);
  const op = await db.collection("devotional_publication_operations").doc("activation-failure").get();
  assert.equal((await release(op.data().releaseId)).state, "failed");
});

test("concurrent release operations allocate unique monotonic releases and avoid duplicate active digests", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const results = await Promise.all([
    generateDevotionalPublicationRelease(db, { actor: admin, operationId: "concurrent-a" }),
    generateDevotionalPublicationRelease(db, { actor: superadmin, operationId: "concurrent-b" }),
  ]);
  assert.equal(results.filter(({ state }) => state === "active").length, 1);
  assert.equal(results.filter(({ state }) => state === "superseded").length, 1);
  const releases = await db.collection(DEVOTIONAL_RELEASE_COLLECTION).get();
  assert.equal(new Set(releases.docs.map((doc) => doc.data().releaseNumber)).size, 2);
});

test("retries with the same operation ID do not create another active release", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const first = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "idempotent-release" });
  const second = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "idempotent-release" });
  assert.equal(second.releaseId, first.releaseId);
  assert.equal((await db.collection(DEVOTIONAL_RELEASE_COLLECTION).get()).size, 1);
});

test("superadmin rollback creates a higher immutable release and locks future rebases", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const first = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "rollback-source" });
  const edited = await updateDevotionalEntry(db, created.contentId, { headingEn: "New approved content" }, { actor: admin, expectedContentRevision: created.revisionId });
  await publish(created.contentId, edited.revisionId);
  const second = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "rollback-newer" });
  const sourceBefore = await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(first.releaseId).collection("items").doc(created.contentId).get();
  const draft = await create(content({ categoryId: "dua" }));
  const rolled = await rollbackDevotionalRelease(db, first.releaseId, { actor: superadmin, operationId: "rollback-operation", reason: "Restore approved release" });
  assert.equal(rolled.state, "active");
  const rolledRelease = await release(rolled.releaseId);
  assert.equal(rolledRelease.releaseNumber > (await release(second.releaseId)).releaseNumber, true);
  assert.equal((await activePointer()).releaseId, rolled.releaseId);
  assert.equal((await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(first.releaseId).collection("items").doc(created.contentId).get()).data().headingEn, sourceBefore.data().headingEn);
  assert.equal((await entry(draft.contentId)).status, "draft");
  await assert.rejects(() => generateDevotionalPublicationRelease(db, { actor: admin, operationId: "blocked-after-rollback" }), (error) => error.code === "ROLLBACK_REBASE_REQUIRED");
  const rebased = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "explicit-rebase-after-rollback", acknowledgeRollback: true });
  assert.equal(rebased.state, "active");
});

test("rollback requires superadmin and a reason", options, async () => {
  const created = await create();
  await publish(created.contentId, created.revisionId);
  const first = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "rollback-auth-source" });
  await assert.rejects(() => rollbackDevotionalRelease(db, first.releaseId, { actor: admin, operationId: "rollback-unauthorized", reason: "No" }), (error) => error.code === "SUPERADMIN_REQUIRED");
  await assert.rejects(() => rollbackDevotionalRelease(db, first.releaseId, { actor: superadmin, operationId: "rollback-no-reason", reason: " " }), (error) => error.code === "ROLLBACK_REASON_REQUIRED");
});
