import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const projectId = "demo-stage4d3";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(firestoreHost && /^127\.0\.0\.1:\d+$/.test(firestoreHost) && process.env.GCLOUD_PROJECT === projectId);
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({ project_id: projectId, client_email: "stage4d3@demo.invalid", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) });
}

const options = { skip: !emulator };
const database = await import("../src/lib/devotionalDatabase.js");
const publication = await import("../src/lib/devotionalPublication.js");
const reads = await import("../src/lib/devotionalReads.js");
let app;
let db;
const actor = { uid: "stage4d3-admin", role: "admin" };
const superadmin = { uid: "stage4d3-superadmin", role: "superadmin" };

before(async () => {
  if (!emulator) return;
  app = initializeApp({ projectId }, "stage4d3-reads");
  db = getFirestore(app);
});

beforeEach(async () => {
  if (!emulator) return;
  const response = await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
  await database.initializeDevotionalCategories(db);
});

after(async () => {
  await db?.terminate();
  if (app) await deleteApp(app);
});

function content(overrides = {}) {
  return { categoryId: "jalsa", headingEn: "Dua", headingKn: "ದುಆ", textArabic: "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي", displayOrder: 2, ...overrides };
}

async function activeRelease(entries = [content()]) {
  const created = [];
  for (const input of entries) {
    const draft = await database.createDevotionalDraft(db, input, actor);
    await publication.publishDevotionalRevision(db, draft.contentId, { actor, expectedContentRevision: draft.revisionId });
    created.push(draft);
  }
  return publication.generateDevotionalPublicationRelease(db, { actor, operationId: `reads-${Date.now()}-${Math.floor(Math.random() * 1000000)}` });
}

test("manifest returns lightweight metadata and does not read release items", options, async () => {
  const result = await activeRelease();
  const calls = [];
  const wrapped = {
    collection(name) {
      calls.push(name);
      return db.collection(name);
    },
  };
  const manifest = await reads.readPublishedDevotionalManifest(wrapped);
  assert.equal(manifest.activeRelease, true);
  assert.equal(manifest.release.releaseId, result.releaseId);
  assert.equal(manifest.release.contentCount, 1);
  assert.equal(calls.includes("devotional_publication_releases"), true);
  assert.equal(calls.includes("items"), false);
});

test("absence of current release has a structured manifest", options, async () => {
  const manifest = await reads.readPublishedDevotionalManifest(db);
  assert.deepEqual(manifest.activeRelease, false);
  assert.equal(manifest.release, null);
  assert.equal(manifest.snapshot.versionParam, "version");
});

test("snapshot reads immutable release items, preserves Arabic and allowlists fields", options, async () => {
  const result = await activeRelease([content({ displayOrder: 2 }), content({ categoryId: "adkar", displayOrder: 1, textArabic: "بِسْمِ اللَّهِ\n\nاللَّهُ أَكْبَرُ" })]);
  const snapshot = await reads.readPublishedDevotionalSnapshot(db, { releaseId: result.releaseId });
  assert.equal(snapshot.releaseId, result.releaseId);
  assert.deepEqual(snapshot.entries.map((item) => item.categoryId), ["adkar", "jalsa"]);
  assert.equal(snapshot.entries[0].textArabic, "بِسْمِ اللَّهِ\n\nاللَّهُ أَكْبَرُ");
  assert.deepEqual(Object.keys(snapshot.entries[0]).sort(), ["approvedRevision", "categoryId", "contentId", "displayOrder", "headingEn", "headingKn", "textArabic"]);
});

test("explicit version remains readable after a newer release activates", options, async () => {
  const first = await activeRelease();
  const second = await activeRelease([content({ headingEn: "New", displayOrder: 3 })]);
  assert.equal(second.releaseNumber > first.releaseNumber, true);
  const oldSnapshot = await reads.readPublishedDevotionalSnapshot(db, { version: String(first.releaseNumber) });
  assert.equal(oldSnapshot.releaseId, first.releaseId);
});

test("built, failed and invalid releases are never public", options, async () => {
  const release = await activeRelease();
  await db.collection("devotional_publication_releases").doc(release.releaseId).update({ state: "built" });
  await assert.rejects(() => reads.readPublishedDevotionalSnapshot(db, { releaseId: release.releaseId }), (error) => error.code === "RELEASE_UNAVAILABLE");
  await assert.rejects(() => reads.readPublishedDevotionalSnapshot(db, { releaseId: "not-a-release" }), (error) => error.code === "INVALID_RELEASE_ID");
});

test("acceptance workflow keeps public releases isolated from edits and rollback", options, async () => {
  const draft = await database.createDevotionalDraft(db, content({ textArabic: "النص الأول" }), actor);
  const edited = await database.updateDevotionalEntry(db, draft.contentId, { headingEn: "Edited before approval" }, {
    actor,
    expectedContentRevision: draft.revisionId,
  });
  const approved = await publication.publishDevotionalRevision(db, draft.contentId, {
    actor,
    expectedContentRevision: edited.revisionId,
  });
  const firstRelease = await publication.generateDevotionalPublicationRelease(db, {
    actor,
    operationId: "acceptance-first-release",
  });
  const firstManifest = await reads.readPublishedDevotionalManifest(db);
  const firstSnapshot = await reads.readPublishedDevotionalSnapshot(db);
  assert.equal(firstManifest.release.releaseNumber, firstRelease.releaseNumber);
  assert.equal(firstSnapshot.entries[0].textArabic, "النص الأول");

  const unapproved = await database.updateDevotionalEntry(db, draft.contentId, { textArabic: "النص المعدل" }, {
    actor,
    expectedContentRevision: approved.approvedRevision,
  });
  const unchangedSnapshot = await reads.readPublishedDevotionalSnapshot(db);
  assert.equal(unchangedSnapshot.entries[0].textArabic, "النص الأول");

  const secondApproval = await publication.publishDevotionalRevision(db, draft.contentId, {
    actor,
    expectedContentRevision: unapproved.revisionId,
  });
  const secondRelease = await publication.generateDevotionalPublicationRelease(db, {
    actor,
    operationId: "acceptance-second-release",
  });
  const secondManifest = await reads.readPublishedDevotionalManifest(db);
  assert.equal(secondManifest.release.releaseNumber > firstManifest.release.releaseNumber, true);
  assert.equal((await reads.readPublishedDevotionalSnapshot(db)).entries[0].textArabic, "النص المعدل");

  await publication.unpublishDevotionalEntry(db, draft.contentId, {
    actor,
    expectedContentRevision: secondApproval.approvedRevision,
  });
  const removedRelease = await publication.generateDevotionalPublicationRelease(db, {
    actor,
    operationId: "acceptance-unpublish-release",
  });
  assert.equal(removedRelease.releaseNumber > secondRelease.releaseNumber, true);
  assert.equal((await reads.readPublishedDevotionalSnapshot(db)).entries.length, 0);

  await assert.rejects(() => publication.rollbackDevotionalRelease(db, secondRelease.releaseId, {
    actor,
    operationId: "acceptance-unauthorized-rollback",
    reason: "not allowed",
  }), (error) => error.code === "SUPERADMIN_REQUIRED");
  const rollback = await publication.rollbackDevotionalRelease(db, secondRelease.releaseId, {
    actor: superadmin,
    operationId: "acceptance-rollback",
    reason: "Restore the approved release for acceptance testing",
  });
  const rollbackManifest = await reads.readPublishedDevotionalManifest(db);
  assert.equal(rollbackManifest.release.releaseNumber > removedRelease.releaseNumber, true);
  assert.equal((await reads.readPublishedDevotionalSnapshot(db)).entries[0].textArabic, "النص المعدل");
  assert.equal(rollback.state, "active");
  assert.equal((await database.getDevotionalEntry(db, draft.contentId)).status, "unpublished");
  assert.equal((await database.getDevotionalEntry(db, draft.contentId)).contentRevision, unapproved.revisionId);
});
