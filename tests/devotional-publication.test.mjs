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
const { readPublishedDevotionalSnapshot } = await import("../src/lib/devotionalReads.js");
const {
  DEVOTIONAL_AUDIT_COLLECTION,
  DEVOTIONAL_COLLECTION,
} = database;
const { DEVOTIONAL_CATALOG_COLLECTION, DEVOTIONAL_RELEASE_COLLECTION,
  devotionalReleaseDigest,
  generateDevotionalPublicationRelease, publishDevotionalRevision,
  publishDevotionalEntryChange,
  retryPendingDevotionalRemoval,
  unpublishDevotionalEntry, archiveDevotionalEntry, restoreArchivedDevotionalEntry,
  rollbackDevotionalRelease } = publication;
const { createDevotionalDraft, updateDevotionalEntry, initializeDevotionalCategories } = database;
const { sortDevotionalEntries } = await import("../src/lib/devotionalValidation.js");

test("Moulid half backgrounds participate in the published release digest", () => {
  const item = { contentId: "dv_moulid", approvedRevision: "rev_moulid", categoryId: "moulid", headingEn: "Moulid", headingKn: "ಮೌಲಿದ್", textArabic: "يمين\tيسار", displayOrder: 1, moulidBlocks: [{ type: "baith", rows: [{ right: "يمين", left: "يسار", backgroundColorRight: "#E8F0FC", backgroundColorLeft: "#DCFCE7" }] }] };
  const base = devotionalReleaseDigest([item], [], []);
  const changed = devotionalReleaseDigest([{ ...item, moulidBlocks: [{ ...item.moulidBlocks[0], rows: [{ ...item.moulidBlocks[0].rows[0], backgroundColorRight: "#FCE7F3" }] }] }], [], []);
  assert.notEqual(changed, base);
});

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

async function releaseItems(releaseId) {
  return sortDevotionalEntries((await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId).collection("items").get()).docs.map((doc) => ({ contentId: doc.id, ...doc.data() })));
}

async function publish(contentId, revisionId, actor = admin) {
  return publishDevotionalRevision(db, contentId, { actor, expectedContentRevision: revisionId });
}

async function replaceActiveReleaseWithLegacyCategoryMetadata() {
  const adkarEntry = await create(content({ categoryId: "adkar", topicId: "morning-adkar", topicLabelEn: "Morning Adkar", topicLabelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್", displayOrder: 10 }));
  const auradEntry = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const prayerEntry = await create(content({ categoryId: "prayer", displayOrder: 1 }));
  for (const item of [adkarEntry, auradEntry, prayerEntry]) await publish(item.contentId, item.revisionId);
  const base = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "legacy-category-base" });
  const releaseRef = db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(base.releaseId);
  const saved = await release(base.releaseId);
  const legacyCategories = [
    ...saved.categoryMetadata.filter((category) => category.categoryId !== "zakat"),
    { categoryId: "aurad", labelEn: "Aurad", labelKn: "ಔರಾದ್", displayOrder: 4, active: true },
  ].sort((left, right) => left.displayOrder - right.displayOrder);
  const auradItem = (await releaseItems(base.releaseId)).find((item) => item.contentId === auradEntry.contentId);
  await releaseRef.collection("items").doc(auradEntry.contentId).update({
    categoryId: "aurad",
    category: { id: "aurad", labelEn: "Aurad", labelKn: "ಔರಾದ್", order: 4 },
  });
  const items = await releaseItems(base.releaseId);
  const order = new Map(legacyCategories.map((category) => [category.categoryId, category.displayOrder]));
  const legacySorted = [...items].sort((left, right) => order.get(left.categoryId) - order.get(right.categoryId)
    || left.displayOrder - right.displayOrder || left.contentId.localeCompare(right.contentId));
  const digest = devotionalReleaseDigest(legacySorted, legacyCategories, saved.topicMetadata);
  await releaseRef.update({ categoryMetadata: legacyCategories, contentDigest: digest });
  await db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc("current").update({ contentDigest: digest });
  assert.ok(auradItem);
  return { releaseId: base.releaseId, adkarEntry, auradEntry, prayerEntry };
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
  assert.equal(saved.contentDigest, devotionalReleaseDigest(items, saved.categoryMetadata, saved.topicMetadata));
  assert.deepEqual((await activePointer()).releaseId, result.releaseId);
});

test("rich Dua documents and translations survive release and public snapshot projection", options, async () => {
  const richTextArabic = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "rtl" }, content: [{ type: "text", text: "دُعَاء", marks: [{ type: "bold" }] }] }] };
  const richTextEnglish = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "ltr", textAlign: "center" }, content: [{ type: "text", text: "Meaning" }] }] };
  const created = await create(content({ categoryId: "dua", textArabic: "دُعَاء", textEnglish: "Meaning", richTextArabic, richTextEnglish, displayOrder: 1 }));
  await publish(created.contentId, created.revisionId);
  const generated = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "release-rich-dua-1" });
  const released = (await releaseItems(generated.releaseId)).find((item) => item.contentId === created.contentId);
  assert.deepEqual(released.richTextArabic, richTextArabic);
  assert.equal(released.textEnglish, "Meaning");
  assert.deepEqual(released.richTextEnglish, richTextEnglish);
  const snapshot = await readPublishedDevotionalSnapshot(db);
  const entry = snapshot.entries.find((item) => item.contentId === created.contentId);
  assert.deepEqual(entry.richTextArabic, richTextArabic);
  assert.equal(entry.textEnglish, "Meaning");
  assert.deepEqual(entry.richTextEnglish, richTextEnglish);
});

test("optional translations survive creation, editing and devotional publication", options, async () => {
  const emptyDocument = { type: "doc", content: [{ type: "paragraph", content: [] }] };
  const richEnglish = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "English meaning" }] }] };
  const richKannada = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ಕನ್ನಡ ಅರ್ಥ" }] }] };
  const variants = [
    { textEnglish: "", textKannada: "", richTextEnglish: emptyDocument, richTextKannada: emptyDocument },
    { textEnglish: "English meaning", textKannada: "", richTextEnglish: richEnglish, richTextKannada: emptyDocument },
    { textEnglish: "", textKannada: "ಕನ್ನಡ ಅರ್ಥ", richTextEnglish: emptyDocument, richTextKannada: richKannada },
    { textEnglish: "English meaning", textKannada: "ಕನ್ನಡ ಅರ್ಥ", richTextEnglish: richEnglish, richTextKannada: richKannada },
  ];
  const created = [];
  for (const [index, translations] of variants.entries()) {
    const draft = await create(content({ categoryId: "dua", displayOrder: index + 1, ...translations }));
    created.push(draft);
    const published = await publishDevotionalEntryChange(db, draft.contentId, {
      actor: admin,
      action: "publish",
      expectedContentRevision: draft.revisionId,
      operationId: `optional-translations-create-${index}`,
    });
    assert.equal(published.state, "active");
  }

  const removed = await updateDevotionalEntry(db, created[3].contentId, {
    textEnglish: "",
    textKannada: "",
  }, { actor: admin, expectedContentRevision: created[3].revisionId });
  const editedEntry = await entry(created[3].contentId);
  assert.equal(editedEntry.textEnglish, "");
  assert.equal(editedEntry.textKannada, "");
  assert.equal(editedEntry.richTextEnglish, null);
  assert.equal(editedEntry.richTextKannada, null);

  const republished = await publishDevotionalEntryChange(db, created[3].contentId, {
    actor: admin,
    action: "publish",
    expectedContentRevision: removed.revisionId,
    operationId: "optional-translations-remove-and-publish",
  });
  const released = (await releaseItems(republished.releaseId)).find((item) => item.contentId === created[3].contentId);
  assert.equal(released.textEnglish, "");
  assert.equal(released.textKannada, "");
  assert.equal(released.richTextEnglish, undefined);
  assert.equal(released.richTextKannada, undefined);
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

test("targeted publication adds only the requested draft while another approved entry awaits release", options, async () => {
  const activeEntry = await create(content({ categoryId: "adkar", topicId: "morning-adkar", topicLabelEn: "Morning Adkar", topicLabelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್", displayOrder: 1 }));
  await publish(activeEntry.contentId, activeEntry.revisionId);
  const baseline = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "targeted-baseline" });
  const pending = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(pending.contentId, pending.revisionId);
  const target = await create(content({ categoryId: "ramadan", displayOrder: 1 }));
  const published = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-add-only",
  });
  const items = await releaseItems(published.releaseId);
  assert.equal(published.state, "active");
  assert.equal((await activePointer()).releaseId, published.releaseId);
  assert.deepEqual(items.map((item) => item.contentId).sort(), [activeEntry.contentId, target.contentId].sort());
  assert.notEqual(published.releaseId, baseline.releaseId);
  assert.equal(items.some((item) => item.contentId === pending.contentId), false);
});

test("targeted update preserves another published entry's active revision despite its pending edit", options, async () => {
  const target = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const unrelated = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(target.contentId, target.revisionId);
  await publish(unrelated.contentId, unrelated.revisionId);
  const baseline = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "targeted-update-base" });
  const targetEdit = await updateDevotionalEntry(db, target.contentId, { headingEn: "Target update" }, {
    actor: admin, expectedContentRevision: target.revisionId,
  });
  const unrelatedEdit = await updateDevotionalEntry(db, unrelated.contentId, { headingEn: "Pending unrelated edit" }, {
    actor: admin, expectedContentRevision: unrelated.revisionId,
  });
  const result = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: targetEdit.revisionId, operationId: "targeted-update-only",
  });
  const items = await releaseItems(result.releaseId);
  const targetItem = items.find((item) => item.contentId === target.contentId);
  const unrelatedItem = items.find((item) => item.contentId === unrelated.contentId);
  assert.equal(targetItem.approvedRevision, targetEdit.revisionId);
  assert.equal(targetItem.headingEn, "Target update");
  assert.equal(unrelatedItem.approvedRevision, unrelated.revisionId);
  assert.notEqual(unrelatedItem.approvedRevision, unrelatedEdit.revisionId);
  assert.equal((await releaseItems(baseline.releaseId)).find((item) => item.contentId === target.contentId).approvedRevision, target.revisionId);
});

test("topic-only publication updates bilingual metadata without changing entries or releasing unrelated drafts", options, async () => {
  const activeEntry = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  await publish(activeEntry.contentId, activeEntry.revisionId);
  await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "topic-release-baseline" });
  const unrelatedDraft = await create(content({ categoryId: "dua", displayOrder: 1 }));
  const topicRef = db.collection("devotional_topics").doc("morning-adkar");
  await topicRef.update({ labelEn: "Morning Remembrance", labelKn: "ಬೆಳಗಿನ ಸ್ಮರಣೆ", topicRevision: 2 });
  const result = await publication.publishDevotionalTopicChange(db, "morning-adkar", { actor: admin, topicRevision: 2, operationId: "topic-only-label-change" });
  const items = await releaseItems(result.releaseId);
  const saved = await release(result.releaseId);
  assert.equal(items.length, 1);
  assert.equal(items[0].contentId, activeEntry.contentId);
  assert.equal(items.some((item) => item.contentId === unrelatedDraft.contentId), false);
  assert.equal(saved.topicMetadata.find((topic) => topic.topicId === "morning-adkar").labelEn, "Morning Remembrance");
  assert.equal((await topicRef.get()).data().publishedTopicRevision, 2);
  const publicSnapshot = await readPublishedDevotionalSnapshot(db);
  assert.equal(publicSnapshot.topics.find((topic) => topic.topicId === "morning-adkar").labelEn, "Morning Remembrance");
  assert.equal(publicSnapshot.topics.find((topic) => topic.topicId === "morning-adkar").labelKn, "ಬೆಳಗಿನ ಸ್ಮರಣೆ");
  assert.equal(publicSnapshot.entries.some((item) => item.contentId === unrelatedDraft.contentId), false);
});

test("targeted topic publication validates and rebases an immutable Aurad-era release", options, async () => {
  const baseline = await replaceActiveReleaseWithLegacyCategoryMetadata();
  const topicRef = db.collection("devotional_topics").doc("morning-adkar");
  await topicRef.update({ labelEn: "Morning Remembrance", topicRevision: 2 });
  const result = await publication.publishDevotionalTopicChange(db, "morning-adkar", {
    actor: admin, topicRevision: 2, operationId: "legacy-category-topic-retry",
  });
  assert.equal(result.state, "active");
  assert.notEqual(result.releaseId, baseline.releaseId);
  assert.equal((await release(result.releaseId)).categoryMetadata.some((category) => category.categoryId === "zakat"), true);
  assert.equal((await releaseItems(result.releaseId)).some((item) => item.categoryId === "aurad"), false);
  assert.equal((await releaseItems(result.releaseId)).find((item) => item.contentId === baseline.auradEntry.contentId).categoryId, "adkar");
});

test("targeted devotional publication validates and rebases an immutable Aurad-era release", options, async () => {
  await replaceActiveReleaseWithLegacyCategoryMetadata();
  const target = await create(content({ categoryId: "dua", displayOrder: 4 }));
  const result = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "legacy-category-devotional-retry",
  });
  assert.equal(result.state, "active");
  assert.equal((await releaseItems(result.releaseId)).some((item) => item.contentId === target.contentId), true);
  assert.equal((await releaseItems(result.releaseId)).some((item) => item.categoryId === "aurad"), false);
});

test("targeted publication still rejects corrupted active category metadata", options, async () => {
  await replaceActiveReleaseWithLegacyCategoryMetadata();
  const pointer = await activePointer();
  await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(pointer.releaseId).update({
    categoryMetadata: (await release(pointer.releaseId)).categoryMetadata.map((category) => category.categoryId === "aurad"
      ? { ...category, labelEn: "Corrupted Aurad" }
      : category),
  });
  const target = await create(content({ categoryId: "dua", displayOrder: 4 }));
  await assert.rejects(() => publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "legacy-category-corruption",
  }), (error) => error.code === "ACTIVE_RELEASE_INVALID");
});

test("failed topic metadata publication can retry and refresh the public snapshot without republishing entries", options, async () => {
  const activeEntry = await create(content({ categoryId: "adkar", topicId: "morning-adkar", topicLabelEn: "Morning Adkar", topicLabelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್", displayOrder: 1 }));
  await publish(activeEntry.contentId, activeEntry.revisionId);
  await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "topic-retry-baseline" });
  const topicRef = db.collection("devotional_topics").doc("morning-adkar");
  await topicRef.update({ labelEn: "Morning Remembrance", labelKn: "ಬೆಳಗಿನ ಸ್ಮರಣೆ", topicRevision: 2 });
  await assert.rejects(() => publication.publishDevotionalTopicChange(db, "morning-adkar", {
    actor: admin, topicRevision: 2, operationId: "topic-metadata-first-attempt", failAfterItems: 1,
  }), (error) => error.code === "FORCED_RELEASE_FAILURE");
  assert.equal((await topicRef.get()).data().topicRevision, 2);
  assert.notEqual((await topicRef.get()).data().publishedTopicRevision, 2);

  const retried = await publication.publishDevotionalTopicChange(db, "morning-adkar", {
    actor: admin, topicRevision: 2, operationId: "topic-metadata-retry",
  });
  assert.equal(retried.state, "active");
  assert.equal((await topicRef.get()).data().publishedTopicRevision, 2);
  const snapshot = await readPublishedDevotionalSnapshot(db);
  assert.equal(snapshot.topics.find((topic) => topic.topicId === "morning-adkar").labelEn, "Morning Remembrance");
  assert.equal(snapshot.entries.length, 1);
  assert.equal(snapshot.entries[0].contentId, activeEntry.contentId);
  assert.equal(snapshot.entries[0].approvedRevision, activeEntry.revisionId);
});

test("topic heading and order releases keep stable entry references and can roll back to historical metadata", options, async () => {
  const activeEntry = await create(content({ categoryId: "adkar", topicId: "morning-adkar", topicLabelEn: "Morning Adkar", topicLabelKn: "ಬೆಳಗಿನ ಅದ್ಕಾರ್", displayOrder: 1 }));
  await publish(activeEntry.contentId, activeEntry.revisionId);
  const baseline = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "topic-edit-rollback-base" });
  const topicRef = db.collection("devotional_topics").doc("morning-adkar");
  await topicRef.update({ labelEn: "Morning Remembrance", labelKn: "ಬೆಳಗಿನ ಸ್ಮರಣೆ", displayOrder: 7, topicRevision: 2 });
  const changed = await publication.publishDevotionalTopicChange(db, "morning-adkar", { actor: admin, topicRevision: 2, operationId: "topic-edit-order-change" });

  const changedRelease = await release(changed.releaseId);
  assert.equal((await releaseItems(changed.releaseId))[0].contentId, activeEntry.contentId);
  assert.equal(changedRelease.topicMetadata.find((topic) => topic.topicId === "morning-adkar").displayOrder, 7);
  assert.equal((await release(baseline.releaseId)).topicMetadata.find((topic) => topic.topicId === "morning-adkar").labelEn, "Morning Adkar");

  await rollbackDevotionalRelease(db, baseline.releaseId, { actor: superadmin, operationId: "topic-edit-order-rollback", reason: "Restore approved topic metadata" });
  assert.equal((await activePointer()).releaseId, baseline.releaseId);
  assert.equal((await topicRef.get()).data().labelEn, "Morning Adkar");
  assert.equal((await topicRef.get()).data().displayOrder, 1);
});

test("topic-only first publication does not expose a topic chip without a published entry", options, async () => {
  await db.collection("devotional_topics").doc("general-jalsa").update({ labelKn: "ಸಾಮಾನ್ಯ ಜಲ್ಸಾ", topicRevision: 2 });
  const result = await publication.publishDevotionalTopicChange(db, "general-jalsa", { actor: admin, topicRevision: 2, operationId: "topic-first-release" });
  assert.equal(result.state, "active");
  assert.equal((await release(result.releaseId)).contentCount, 0);
  assert.equal((await release(result.releaseId)).topicMetadata.some((topic) => topic.topicId === "general-jalsa"), false);
});

test("targeted unpublish and archive remove only the selected entries", options, async () => {
  const first = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const second = await create(content({ categoryId: "dua", displayOrder: 1 }));
  const third = await create(content({ categoryId: "ramadan", displayOrder: 1 }));
  await publish(first.contentId, first.revisionId);
  await publish(second.contentId, second.revisionId);
  await publish(third.contentId, third.revisionId);
  await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "targeted-removal-base" });
  const unpublished = await publishDevotionalEntryChange(db, first.contentId, {
    actor: admin, action: "unpublish", expectedContentRevision: first.revisionId, operationId: "targeted-unpublish-one",
  });
  assert.deepEqual((await releaseItems(unpublished.releaseId)).map((item) => item.contentId).sort(), [second.contentId, third.contentId].sort());
  const archived = await publishDevotionalEntryChange(db, second.contentId, {
    actor: admin, action: "archive", expectedContentRevision: second.revisionId, operationId: "targeted-archive-one",
  });
  assert.deepEqual((await releaseItems(archived.releaseId)).map((item) => item.contentId), [third.contentId]);
  assert.equal((await entry(first.contentId)).status, "unpublished");
  assert.equal((await entry(second.contentId)).status, "archived");
});

test("first targeted publication safely creates a release when no active release exists", options, async () => {
  const target = await create();
  const result = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-first-release",
  });
  assert.equal(result.state, "active");
  assert.equal((await activePointer()).releaseId, result.releaseId);
  assert.deepEqual((await releaseItems(result.releaseId)).map((item) => item.contentId), [target.contentId]);
});

test("concurrent targeted publications never lose an entry and stale work can retry", options, async () => {
  const first = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const second = await create(content({ categoryId: "dua", displayOrder: 1 }));
  const outcomes = await Promise.allSettled([
    publishDevotionalEntryChange(db, first.contentId, { actor: admin, action: "publish", expectedContentRevision: first.revisionId, operationId: "targeted-concurrent-a" }),
    publishDevotionalEntryChange(db, second.contentId, { actor: superadmin, action: "publish", expectedContentRevision: second.revisionId, operationId: "targeted-concurrent-b" }),
  ]);
  assert.equal(outcomes.filter((item) => item.status === "fulfilled").length >= 1, true);
  const failed = outcomes.find((item) => item.status === "rejected");
  if (failed) {
    assert.equal(["RELEASE_STALE", "RELEASE_BASE_STALE"].includes(failed.reason.code), true);
    const target = failed === outcomes[0] ? first : second;
    await publishDevotionalEntryChange(db, target.contentId, {
      actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-concurrent-retry",
    });
  }
  assert.deepEqual((await releaseItems((await activePointer()).releaseId)).map((item) => item.contentId).sort(), [first.contentId, second.contentId].sort());
});

test("targeted publication failure keeps the active release and a new operation retries safely", options, async () => {
  const baselineEntry = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  await publish(baselineEntry.contentId, baselineEntry.revisionId);
  const baseline = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "targeted-failure-base" });
  const target = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await assert.rejects(() => publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-failure-attempt", failAfterItems: 1,
  }), (error) => error.code === "FORCED_RELEASE_FAILURE");
  assert.equal((await activePointer()).releaseId, baseline.releaseId);
  assert.equal((await entry(target.contentId)).status, "published");
  const retry = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-failure-retry",
  });
  assert.equal(retry.state, "active");
  assert.deepEqual((await releaseItems(retry.releaseId)).map((item) => item.contentId).sort(), [baselineEntry.contentId, target.contentId].sort());
});

test("failed unpublish or archive reports pending removal and can safely retry", options, async () => {
  const first = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  const second = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(first.contentId, first.revisionId);
  await publish(second.contentId, second.revisionId);
  await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "targeted-pending-removal-base" });
  await assert.rejects(() => publishDevotionalEntryChange(db, first.contentId, {
    actor: admin, action: "unpublish", expectedContentRevision: first.revisionId, operationId: "targeted-unpublish-failure", failAfterItems: 1,
  }), (error) => error.code === "FORCED_RELEASE_FAILURE");
  await assert.rejects(() => publishDevotionalEntryChange(db, second.contentId, {
    actor: admin, action: "archive", expectedContentRevision: second.revisionId, operationId: "targeted-archive-failure", failAfterItems: 1,
  }), (error) => error.code === "FORCED_RELEASE_FAILURE");
  assert.equal((await entry(first.contentId)).status, "unpublished");
  assert.equal((await entry(second.contentId)).status, "archived");
  const unpublishRetry = await retryPendingDevotionalRemoval(db, first.contentId, {
    actor: admin, operationId: "targeted-unpublish-retry",
  });
  const archiveRetry = await retryPendingDevotionalRemoval(db, second.contentId, {
    actor: admin, operationId: "targeted-archive-retry",
  });
  assert.equal(unpublishRetry.state, "active");
  assert.equal(archiveRetry.state, "active");
  assert.equal((await releaseItems((await activePointer()).releaseId)).length, 0);
});

test("pending-removal retry uses the current server revision and rejects non-pending lifecycle states", options, async () => {
  const target = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(target.contentId, target.revisionId);
  await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "pending-server-revision-base" });
  await unpublishDevotionalEntry(db, target.contentId, { actor: admin, expectedContentRevision: target.revisionId });
  const edited = await updateDevotionalEntry(db, target.contentId, { headingEn: "Saved while removal pending" }, { actor: admin, expectedContentRevision: target.revisionId });
  const result = await retryPendingDevotionalRemoval(db, target.contentId, { actor: admin, operationId: "pending-server-revision-retry" });
  assert.equal(result.state, "active");
  assert.equal((await entry(target.contentId)).contentRevision, edited.revisionId);
  assert.equal((await releaseItems(result.releaseId)).some((item) => item.contentId === target.contentId), false);
  const draft = await create(content({ categoryId: "adkar", displayOrder: 1 }));
  await assert.rejects(() => retryPendingDevotionalRemoval(db, draft.contentId, { actor: admin, operationId: "pending-server-revision-not-pending" }), (error) => error.code === "REMOVAL_NOT_PENDING");
});

test("an already archived entry still in the active release can be retried without touching other items", options, async () => {
  const target = await create(content({ categoryId: "ramadan", displayOrder: 1 }));
  const unrelated = await create(content({ categoryId: "dua", displayOrder: 1 }));
  await publish(target.contentId, target.revisionId);
  await publish(unrelated.contentId, unrelated.revisionId);
  const base = await generateDevotionalPublicationRelease(db, { actor: admin, operationId: "archived-pending-base" });

  // Reproduce a lifecycle commit whose release activation did not run.
  await archiveDevotionalEntry(db, target.contentId, { actor: admin, expectedContentRevision: target.revisionId });
  assert.deepEqual((await releaseItems(base.releaseId)).map((item) => item.contentId).sort(), [target.contentId, unrelated.contentId].sort());

  const retried = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "archive", expectedContentRevision: target.revisionId, operationId: "archived-pending-retry",
  });
  assert.equal(retried.state, "active");
  assert.deepEqual((await releaseItems(retried.releaseId)).map((item) => item.contentId), [unrelated.contentId]);
  const snapshot = await readPublishedDevotionalSnapshot(db);
  assert.deepEqual(snapshot.items.map((item) => item.contentId), [unrelated.contentId]);
});

test("targeted operation IDs are idempotent and duplicate requests do not create active releases", options, async () => {
  const target = await create();
  const first = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-idempotent",
  });
  const repeated = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-idempotent",
  });
  const duplicateClick = await publishDevotionalEntryChange(db, target.contentId, {
    actor: admin, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-idempotent-click2",
  });
  assert.equal(repeated.releaseId, first.releaseId);
  assert.equal(duplicateClick.releaseId, first.releaseId);
  assert.equal((await db.collection(DEVOTIONAL_RELEASE_COLLECTION).get()).size, 2);
});

test("targeted publication still requires an authorized admin actor", options, async () => {
  const target = await create();
  await assert.rejects(() => publishDevotionalEntryChange(db, target.contentId, {
    actor: { uid: "ordinary-user", role: "user" }, action: "publish", expectedContentRevision: target.revisionId, operationId: "targeted-unauthorized",
  }), (error) => error.code === "ACTOR_REQUIRED");
  assert.equal((await entry(target.contentId)).status, "draft");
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
