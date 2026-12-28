import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { registerHooks } from "node:module";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const projectId = "demo-stage5b";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(firestoreHost && /^127\.0\.0\.1:\d+$/.test(firestoreHost)
  && process.env.GCLOUD_PROJECT === projectId);
const options = { skip: !emulator };
let app;
let db;
let hooks;
let tokens;
let routes;

before(async () => {
  if (!emulator) return;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
    project_id: projectId,
    client_email: "stage5b@demo.invalid",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
  app = initializeApp({ projectId });
  db = getFirestore(app);
  tokens = { "stage5b-admin": "admin-token", "stage5b-superadmin": "superadmin-token", "stage5b-ustaad": "ustaad-token", "stage5b-user": "user-token" };
  hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/authorization") {
        const source = `export class AuthorizationError extends Error { constructor(message, status, code) { super(message); this.status = status; this.code = code; } }
          export async function authorizeRequest(request, { requiredRoles } = {}) {
            const token = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
            if (!token) throw new AuthorizationError("Unauthorized", 401, "UNAUTHORIZED");
            const identities = { "admin-token": ["stage5b-admin", "admin"], "superadmin-token": ["stage5b-superadmin", "superadmin"], "ustaad-token": ["stage5b-ustaad", "ustaad"], "user-token": ["stage5b-user", "user"] };
            const identity = identities[token];
            if (!identity) throw new AuthorizationError("Unauthorized", 401, "UNAUTHORIZED");
            const roles = Array.isArray(requiredRoles) ? requiredRoles : requiredRoles ? [requiredRoles] : [];
            if (roles.length && !roles.includes(identity[1])) throw new AuthorizationError("Forbidden", 403, "FORBIDDEN");
            return { uid: identity[0], roles: [identity[1]] };
          }`;
        return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
      }
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  routes = {
    categories: await import("../src/app/api/admin/devotionals/categories/route.js"),
    initialize: await import("../src/app/api/admin/devotionals/categories/initialize/route.js"),
    entries: await import("../src/app/api/admin/devotionals/route.js"),
    entry: await import("../src/app/api/admin/devotionals/[contentId]/route.js"),
    revisions: await import("../src/app/api/admin/devotionals/[contentId]/revisions/route.js"),
    lifecycle: await import("../src/app/api/admin/devotionals/[contentId]/lifecycle/route.js"),
    publication: await import("../src/app/api/admin/devotionals/[contentId]/publication/route.js"),
    nextOrder: await import("../src/app/api/admin/devotionals/next-order/route.js"),
    releases: await import("../src/app/api/admin/devotionals/releases/route.js"),
    recover: await import("../src/app/api/admin/devotionals/releases/recover/route.js"),
    release: await import("../src/app/api/admin/devotionals/releases/[releaseId]/route.js"),
    rollback: await import("../src/app/api/admin/devotionals/releases/[releaseId]/rollback/route.js"),
    rebase: await import("../src/app/api/admin/devotionals/releases/rebase/route.js"),
    permanentDelete: await import("../src/app/api/admin/devotionals/permanent-delete/route.js"),
    topics: await import("../src/app/api/admin/devotionals/topics/route.js"),
    topic: await import("../src/app/api/admin/devotionals/topics/[topicId]/route.js"),
  };
});

beforeEach(async () => {
  if (!emulator) return;
  const response = await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
});

after(async () => {
  hooks?.deregister();
  await db?.terminate();
  if (app) await deleteApp(app);
});

function request(route, method = "GET", { actor, body, query = "", params } = {}) {
  return routes[route][method](new Request(`https://fixture.invalid/api/admin/devotionals${query}`, {
    method,
    headers: {
      ...(actor && { Authorization: `Bearer ${tokens[actor]}` }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body ? JSON.stringify(body) : undefined,
  }), params ? { params } : undefined);
}

function content(overrides = {}) {
  return {
    categoryId: "jalsa",
    headingEn: "Opening devotional heading",
    headingKn: "ಆರಂಭಿಕ ದುಆ ಶೀರ್ಷಿಕೆ",
    textArabic: "  اللَّهُمَّ\r\nرَبِّ اغْفِرْ لِي  ",
    sourceReference: "Stage 5B fixture",
    displayOrder: 1,
    ...overrides,
  };
}

async function create(overrides = {}, actor = "stage5b-admin") {
  const response = await request("entries", "POST", { actor, body: { ...content(overrides), actorUid: "spoofed", actorRole: "superadmin" } });
  assert.equal(response.status, 201);
  return response.json();
}

test("protected routes reject missing, invalid and unauthorized authentication", options, async () => {
  assert.equal((await request("categories")).status, 401);
  const invalid = await routes.categories.GET(new Request("https://fixture.invalid/api/admin/devotionals/categories", { headers: { Authorization: "Bearer invalid-token" } }));
  assert.equal(invalid.status, 401);
  assert.equal((await request("categories", "GET", { actor: "stage5b-user" })).status, 403);
  const response = await request("categories", "GET", { actor: "stage5b-admin" });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
});

test("permanent deletion API allows Admin and Superadmin for eligible drafts, not Ustaad", options, async () => {
  const draft = await create({ headingEn: "Never published draft" });
  const ustaadDenied = await request("permanentDelete", "POST", { actor: "stage5b-ustaad", body: { contentIds: [draft.contentId] } });
  assert.equal(ustaadDenied.status, 403);
  const deleted = await request("permanentDelete", "POST", { actor: "stage5b-admin", body: { contentIds: [draft.contentId] } });
  assert.equal(deleted.status, 200);
  assert.equal((await deleted.json()).deleted, 1);
  assert.equal((await db.collection("devotionals").doc(draft.contentId).get()).exists, false);
  const superadminDraft = await create({ headingEn: "Superadmin eligible draft" });
  const superadminDelete = await request("permanentDelete", "POST", { actor: "stage5b-superadmin", body: { contentIds: [superadminDraft.contentId] } });
  assert.equal(superadminDelete.status, 200);
  const audit = await db.collection("devotional_audit").where("targetContentId", "==", draft.contentId).get();
  assert.equal(audit.docs.some((item) => item.data().event === "devotional_permanently_deleted"), true);
});

test("topic edit saves and publishes metadata, public snapshot refreshes, and manager detects active-release mismatch", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin" });
  const topicId = "topic-lifecycle";
  const createdTopic = await request("topics", "POST", { actor: "stage5b-admin", body: {
    topicId, categoryId: "jalsa", labelEn: "Opening Topic", labelKn: "ಆರಂಭಿಕ ವಿಷಯ", displayOrder: 1, operationId: "topic-lifecycle-create",
  } });
  assert.equal(createdTopic.status, 201);
  const entry = await create({ categoryId: "jalsa", topicId, topicLabelEn: "Opening Topic", topicLabelKn: "ಆರಂಭಿಕ ವಿಷಯ" });
  const publishedEntry = await request("publication", "POST", { actor: "stage5b-admin", params: { contentId: entry.contentId }, body: {
    action: "publish", expectedContentRevision: entry.revisionId, operationId: "topic-lifecycle-entry-publish",
  } });
  assert.equal(publishedEntry.status, 200);

  const editedTopic = await request("topic", "PATCH", { actor: "stage5b-admin", params: { topicId }, body: {
    expectedTopicRevision: 1, categoryId: "jalsa", labelEn: "Updated Topic", labelKn: "ನವೀಕರಿಸಿದ ವಿಷಯ", displayOrder: 1, operationId: "topic-lifecycle-edit",
  } });
  assert.equal(editedTopic.status, 200);
  const publicReads = await import("../src/lib/devotionalReads.js");
  const publicSnapshot = await publicReads.readPublishedDevotionalSnapshot(db);
  assert.equal(publicSnapshot.topics.find((item) => item.topicId === topicId).labelEn, "Updated Topic");
  assert.equal(publicSnapshot.topics.find((item) => item.topicId === topicId).labelKn, "ನವೀಕರಿಸಿದ ವಿಷಯ");
  assert.equal(publicSnapshot.entries.find((item) => item.contentId === entry.contentId).approvedRevision, entry.revisionId);
  const topicList = await request("topics", "GET", { actor: "stage5b-admin" });
  assert.equal((await topicList.json()).topics.find((item) => item.topicId === topicId).pendingPublication, false);

  await db.collection("devotional_topics").doc(topicId).update({ labelEn: "Older Topic" });
  const mismatch = await request("topics", "GET", { actor: "stage5b-admin" });
  assert.equal((await mismatch.json()).topics.find((item) => item.topicId === topicId).pendingPublication, true);
});

test("permanent deletion API preserves entries with published history or release references", options, async () => {
  const { contentId } = await create({ headingEn: "Protected published history" });
  await db.collection("devotionals").doc(contentId).update({ publishedRevision: "rev_00000000-0000-4000-8000-000000000000", publishedAt: new Date() });
  const response = await request("permanentDelete", "POST", { actor: "stage5b-superadmin", body: { contentIds: [contentId] } });
  assert.equal(response.status, 409);
  assert.equal((await db.collection("devotionals").doc(contentId).get()).exists, true);
  await db.collection("devotionals").doc(contentId).update({ publishedRevision: null, publishedAt: null });
  await db.collection("devotional_publication_releases").doc("release_fixture").collection("items").doc(contentId).set({ contentId });
  const releaseResponse = await request("permanentDelete", "POST", { actor: "stage5b-superadmin", body: { contentIds: [contentId] } });
  assert.equal(releaseResponse.status, 409);
  assert.equal((await db.collection("devotionals").doc(contentId).get()).exists, true);
});

test("uninitialized category retrieval preserves eleven null slots without claiming initialization", options, async () => {
  const response = await request("categories", "GET", { actor: "stage5b-admin" });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.initialized, false);
  assert.equal(body.categories.length, 11);
  assert.equal(body.categories.every((category) => category === null), true);

  const initialized = await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  assert.equal(initialized.status, 200);
  const afterInitialization = await request("categories", "GET", { actor: "stage5b-admin" });
  const initializedBody = await afterInitialization.json();
  assert.equal(initializedBody.initialized, true);
  assert.equal(initializedBody.categories.every((category) => category && category.categoryId), true);
});

test("admin initialization, draft creation and retrieval ignore spoofed actor metadata", options, async () => {
  const initialized = await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  assert.equal(initialized.status, 200);
  const created = await create();
  const retrieved = await request("entry", "GET", { actor: "stage5b-admin", params: { contentId: created.contentId } });
  assert.equal(retrieved.status, 200);
  const entry = await retrieved.json();
  assert.equal(entry.createdBy, "stage5b-admin");
  assert.equal(entry.status, "draft");
  assert.equal(entry.textArabic, content().textArabic);
  assert.equal((await db.collection("devotional_audit").get()).docs[0].data().actorUid, "stage5b-admin");
});

test("targeted publication route enforces admin access and activates one entry", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  const created = await create({ categoryId: "adkar", displayOrder: 7 });
  const suggested = await request("nextOrder", "GET", { actor: "stage5b-admin", query: "?categoryId=adkar" });
  assert.equal((await suggested.json()).displayOrder, 8);
  const denied = await request("publication", "POST", {
    actor: "stage5b-user", params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId, operationId: "api-target-denied" },
  });
  assert.equal(denied.status, 403);
  const missingOperation = await request("publication", "POST", {
    actor: "stage5b-admin", params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(missingOperation.status, 400);
  const published = await request("publication", "POST", {
    actor: "stage5b-admin", params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId, operationId: "api-target-publish" },
  });
  assert.equal(published.status, 200);
  const publishedBody = await published.json();
  assert.equal(publishedBody.state, "active");
  assert.equal(publishedBody.entry.status, "published");
  assert.equal((await db.collection("devotional_catalog").doc("current").get()).data().releaseId, publishedBody.releaseId);
});

test("selected-scope English/Kannada search and server pagination are deterministic", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  await create({ displayOrder: 1, headingEn: "Morning remembrance" });
  await create({ displayOrder: 2, headingEn: "Morning remembrance Kannada", headingKn: "ಬೆಳಗಿನ ನೆನಪು" });
  await create({ displayOrder: 3, categoryId: "adkar", headingEn: "Morning remembrance" });
  const first = await request("entries", "GET", { actor: "stage5b-admin", query: "?categoryId=jalsa&status=draft&search=morning&pageSize=1" });
  assert.equal(first.status, 200);
  const firstBody = await first.json();
  assert.equal(firstBody.entries.length, 1);
  assert.equal(firstBody.search.scopeCount, 2);
  assert.ok(firstBody.nextCursor);
  const second = await request("entries", "GET", {
    actor: "stage5b-admin",
    query: `?categoryId=jalsa&status=draft&search=morning&pageSize=1&cursor=${encodeURIComponent(firstBody.nextCursor)}`,
  });
  assert.equal((await second.json()).entries.length, 1);
  const kannada = await request("entries", "GET", { actor: "stage5b-admin", query: "?categoryId=jalsa&search=ಬೆಳಗಿನ&pageSize=10" });
  assert.equal((await kannada.json()).entries.length, 1);
});

test("editing requires the current revision, preserves Arabic and exposes read-only history", options, async () => {
  const created = await create();
  const stale = await request("entry", "PATCH", { actor: "stage5b-admin", params: { contentId: created.contentId }, body: { expectedContentRevision: "rev_00000000-0000-4000-8000-000000000000", headingEn: "Stale" } });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error.code, "STALE_REVISION");
  const edited = await request("entry", "PATCH", { actor: "stage5b-admin", params: { contentId: created.contentId }, body: { expectedContentRevision: created.revisionId, headingEn: "Edited", textArabic: content().textArabic } });
  assert.equal(edited.status, 200);
  const editedBody = await edited.json();
  assert.equal(editedBody.entry.textArabic, content().textArabic);
  const history = await request("revisions", "GET", { actor: "stage5b-admin", params: { contentId: created.contentId } });
  assert.equal(history.status, 200);
  assert.equal((await history.json()).revisions.length, 2);

  const published = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: editedBody.entry.contentRevision },
  });
  assert.equal(published.status, 200);
  const publishedBody = await published.json();
  const editedPublished = await request("entry", "PATCH", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { expectedContentRevision: publishedBody.entry.contentRevision, headingEn: "Edited after approval" },
  });
  assert.equal(editedPublished.status, 200);
  const editedPublishedBody = await editedPublished.json();
  assert.equal(editedPublishedBody.entry.status, "published");
  assert.equal(editedPublishedBody.entry.publishedRevision, publishedBody.entry.publishedRevision);
  assert.notEqual(editedPublishedBody.entry.contentRevision, publishedBody.entry.publishedRevision);
});

test("approval is protected, revision-bound and does not activate a release", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  const created = await create({ headingEn: "Original public heading" });
  const denied = await request("lifecycle", "POST", {
    actor: "stage5b-user",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(denied.status, 403);
  const missing = await request("lifecycle", "POST", {
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(missing.status, 401);

  const approved = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(approved.status, 200);
  const approvedBody = await approved.json();
  assert.equal(approvedBody.entry.publishedRevision, created.revisionId);
  const reopened = await request("entry", "GET", { actor: "stage5b-admin", params: { contentId: created.contentId } });
  assert.equal(reopened.status, 200);
  assert.equal((await reopened.json()).publicationState, "approved_awaiting_release");
  const duplicate = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).unchanged, true);

  const release = await request("releases", "POST", { actor: "stage5b-admin", body: { operationId: "approval-controls-release" } });
  assert.equal(release.status, 200);
  const releaseBody = await release.json();
  const pointerBefore = await db.collection("devotional_catalog").doc("current").get();
  const itemBefore = await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).collection("items").doc(created.contentId).get();

  const edited = await request("entry", "PATCH", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { expectedContentRevision: created.revisionId, headingEn: "Edited public heading" },
  });
  assert.equal(edited.status, 200);
  const editedBody = await edited.json();
  const staleApproval = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(staleApproval.status, 409);
  assert.equal((await staleApproval.json()).error.code, "STALE_REVISION");

  const secondApproval = await request("lifecycle", "POST", {
    actor: "stage5b-superadmin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: editedBody.entry.contentRevision },
  });
  assert.equal(secondApproval.status, 200);
  const secondApprovalBody = await secondApproval.json();
  assert.equal(secondApprovalBody.entry.publishedRevision, editedBody.entry.contentRevision);
  assert.equal((await db.collection("devotional_catalog").doc("current").get()).data().releaseId, pointerBefore.data().releaseId);
  assert.equal((await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).collection("items").doc(created.contentId).get()).data().headingEn, itemBefore.data().headingEn);
});

test("lifecycle controls preserve history and public releases until a new release", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  const created = await create({ headingEn: "Lifecycle fixture" });
  const invalidUnpublish = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "unpublish", expectedContentRevision: created.revisionId },
  });
  assert.equal(invalidUnpublish.status, 409);
  assert.equal((await invalidUnpublish.json()).error.code, "INVALID_TRANSITION");

  const approved = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  const approvedBody = await approved.json();
  const release = await request("releases", "POST", { actor: "stage5b-admin", body: { operationId: "lifecycle-controls-release" } });
  const releaseBody = await release.json();
  const historyBefore = await db.collection("devotionals").doc(created.contentId).collection("revisions").get();
  const pointerBefore = await db.collection("devotional_catalog").doc("current").get();

  const unpublish = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "unpublish", expectedContentRevision: approvedBody.entry.contentRevision },
  });
  assert.equal(unpublish.status, 200);
  const unpublishedBody = await unpublish.json();
  assert.equal(unpublishedBody.entry.status, "unpublished");
  assert.equal(unpublishedBody.entry.publishedRevision, created.revisionId);
  assert.equal((await db.collection("devotional_catalog").doc("current").get()).data().releaseId, pointerBefore.data().releaseId);
  assert.equal((await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).collection("items").doc(created.contentId).get()).exists, true);

  const reapproved = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: unpublishedBody.entry.contentRevision },
  });
  assert.equal(reapproved.status, 200);
  const reapprovedBody = await reapproved.json();
  assert.equal(reapprovedBody.entry.status, "published");
  assert.equal(reapprovedBody.entry.publishedRevision, unpublishedBody.entry.publishedRevision);

  const archive = await request("lifecycle", "POST", {
    actor: "stage5b-superadmin",
    params: { contentId: created.contentId },
    body: { action: "archive", expectedContentRevision: reapprovedBody.entry.contentRevision },
  });
  assert.equal(archive.status, 200);
  const archivedBody = await archive.json();
  assert.equal(archivedBody.entry.status, "archived");
  assert.equal(archivedBody.entry.publishedRevision, created.revisionId);

  const restore = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "restore", expectedContentRevision: archivedBody.entry.contentRevision },
  });
  assert.equal(restore.status, 200);
  const restoredBody = await restore.json();
  assert.equal(restoredBody.entry.status, "draft");
  assert.equal(restoredBody.entry.publishedRevision, null);
  const historyAfter = await db.collection("devotionals").doc(created.contentId).collection("revisions").get();
  assert.equal(historyAfter.size, historyBefore.size);
  assert.equal((await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).collection("items").doc(created.contentId).get()).exists, true);
});

test("drafts can be archived and restored without approval or release inclusion", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  const created = await create({ headingEn: "Unwanted draft" });
  const historyBefore = await db.collection("devotionals").doc(created.contentId).collection("revisions").get();
  const archive = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "archive", expectedContentRevision: created.revisionId },
  });
  assert.equal(archive.status, 200);
  const archivedBody = await archive.json();
  assert.equal(archivedBody.entry.status, "archived");
  assert.equal(archivedBody.entry.publishedRevision, null);

  const release = await request("releases", "POST", { actor: "stage5b-admin", body: { operationId: "draft-archive-exclusion" } });
  assert.equal(release.status, 200);
  const releaseBody = await release.json();
  assert.equal(releaseBody.state, "active");
  assert.equal((await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).get()).data().contentCount, 0);
  assert.equal((await db.collection("devotional_publication_releases").doc(releaseBody.releaseId).collection("items").doc(created.contentId).get()).exists, false);

  const restore = await request("lifecycle", "POST", {
    actor: "stage5b-superadmin",
    params: { contentId: created.contentId },
    body: { action: "restore", expectedContentRevision: archivedBody.entry.contentRevision },
  });
  assert.equal(restore.status, 200);
  const restoredBody = await restore.json();
  assert.equal(restoredBody.entry.status, "draft");
  assert.equal(restoredBody.entry.publishedRevision, null);
  assert.equal((await db.collection("devotionals").doc(created.contentId).collection("revisions").get()).size, historyBefore.size);
});

test("revision history paginates deterministically for admins without writes", options, async () => {
  const created = await create({ headingEn: "Approved baseline" });
  const published = await request("lifecycle", "POST", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    body: { action: "publish", expectedContentRevision: created.revisionId },
  });
  assert.equal(published.status, 200);
  const publishedBody = await published.json();
  const approvedRevision = publishedBody.entry.publishedRevision;

  let expectedRevision = publishedBody.entry.contentRevision;
  for (let index = 1; index <= 12; index += 1) {
    const edited = await request("entry", "PATCH", {
      actor: index % 2 ? "stage5b-admin" : "stage5b-superadmin",
      params: { contentId: created.contentId },
      body: { expectedContentRevision: expectedRevision, headingEn: `History page heading ${index}` },
    });
    assert.equal(edited.status, 200);
    expectedRevision = (await edited.json()).entry.contentRevision;
  }

  const entryBefore = await db.collection("devotionals").doc(created.contentId).get();
  const revisionsBefore = await entryBefore.ref.collection("revisions").get();
  const auditsBefore = await db.collection("devotional_audit").where("targetContentId", "==", created.contentId).get();
  const beforeData = entryBefore.data();
  const beforeState = {
    contentRevision: beforeData.contentRevision,
    publishedRevision: beforeData.publishedRevision,
    status: beforeData.status,
    headingEn: beforeData.headingEn,
    textArabic: beforeData.textArabic,
    revisionCount: revisionsBefore.size,
    auditCount: auditsBefore.size,
  };

  const firstPage = await request("revisions", "GET", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    query: "?pageSize=5",
  });
  assert.equal(firstPage.status, 200);
  assert.match(firstPage.headers.get("cache-control"), /private, no-store/);
  const firstBody = await firstPage.json();
  assert.equal(firstBody.revisions.length, 5);
  assert.ok(firstBody.nextCursor);

  const pages = [firstBody.revisions];
  let cursor = firstBody.nextCursor;
  while (cursor) {
    const page = await request("revisions", "GET", {
      actor: "stage5b-superadmin",
      params: { contentId: created.contentId },
      query: `?pageSize=5&cursor=${encodeURIComponent(cursor)}`,
    });
    assert.equal(page.status, 200);
    const body = await page.json();
    assert.ok(body.revisions.length > 0);
    pages.push(body.revisions);
    cursor = body.nextCursor;
  }

  const paged = pages.flat();
  assert.equal(paged.length, beforeState.revisionCount);
  assert.equal(new Set(paged.map((revision) => revision.revisionId)).size, paged.length);
  assert.equal(paged[0].revisionId, expectedRevision);
  assert.equal(paged.at(-1).revisionId, created.revisionId);
  assert.equal(paged.find((revision) => revision.revisionId === approvedRevision).headingEn, "Approved baseline");
  assert.deepEqual(paged.map((revision) => revision.revisionId),
    [...paged].sort((left, right) => {
      const leftTime = (left.createdAt?._seconds ?? left.createdAt?.seconds ?? 0) * 1_000_000_000
        + (left.createdAt?._nanoseconds ?? left.createdAt?.nanoseconds ?? 0);
      const rightTime = (right.createdAt?._seconds ?? right.createdAt?.seconds ?? 0) * 1_000_000_000
        + (right.createdAt?._nanoseconds ?? right.createdAt?.nanoseconds ?? 0);
      return rightTime - leftTime || right.revisionId.localeCompare(left.revisionId);
    }).map((revision) => revision.revisionId));

  const denied = await request("revisions", "GET", { actor: "stage5b-user", params: { contentId: created.contentId } });
  assert.equal(denied.status, 403);
  const missing = await request("revisions", "GET", { params: { contentId: created.contentId } });
  assert.equal(missing.status, 401);
  const invalidCursor = await request("revisions", "GET", {
    actor: "stage5b-admin",
    params: { contentId: created.contentId },
    query: "?pageSize=5&cursor=not-a-valid-cursor",
  });
  assert.equal(invalidCursor.status, 400);

  const entryAfter = await db.collection("devotionals").doc(created.contentId).get();
  const revisionsAfter = await entryAfter.ref.collection("revisions").get();
  const auditsAfter = await db.collection("devotional_audit").where("targetContentId", "==", created.contentId).get();
  const afterData = entryAfter.data();
  assert.deepEqual({
    contentRevision: afterData.contentRevision,
    publishedRevision: afterData.publishedRevision,
    status: afterData.status,
    headingEn: afterData.headingEn,
    textArabic: afterData.textArabic,
    revisionCount: revisionsAfter.size,
    auditCount: auditsAfter.size,
  }, beforeState);
});

test("lifecycle, release recovery contract, rollback and explicit rebase enforce roles", options, async () => {
  await request("initialize", "POST", { actor: "stage5b-admin", body: {} });
  const created = await create();
  const publish = await request("lifecycle", "POST", { actor: "stage5b-admin", params: { contentId: created.contentId }, body: { action: "publish", expectedContentRevision: created.revisionId } });
  assert.equal(publish.status, 200);
  const repeated = await request("lifecycle", "POST", { actor: "stage5b-admin", params: { contentId: created.contentId }, body: { action: "publish", expectedContentRevision: created.revisionId } });
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).unchanged, true);
  const release = await request("releases", "POST", { actor: "stage5b-admin", body: { operationId: "stage5b-release-1" } });
  assert.equal(release.status, 200);
  const releaseBody = await release.json();
  const history = await request("releases", "GET", { actor: "stage5b-admin" });
  assert.equal(history.status, 200);
  const historyBody = await history.json();
  assert.equal(historyBody.current.releaseId, releaseBody.releaseId);
  assert.equal(historyBody.current.releaseNumber, 1);
  assert.equal(historyBody.current.contentCount, 1);
  assert.equal(historyBody.current.categoryCounts.jalsa, 1);
  assert.ok(historyBody.current.publishedAt);
  assert.equal(historyBody.readiness.current, 1);
  assert.equal(historyBody.readiness.approvedAwaitingRelease, 0);
  assert.equal((await request("releases", "GET", { actor: "stage5b-user" })).status, 403);
  assert.equal((await request("releases", "GET")).status, 401);
  const detail = await request("release", "GET", { actor: "stage5b-admin", params: { releaseId: releaseBody.releaseId } });
  assert.equal((await detail.json()).state, "active");
  const missingRecovery = await request("recover", "POST", { actor: "stage5b-admin", body: { operationId: "missing-operation" } });
  assert.equal(missingRecovery.status, 404);
  const rollbackBody = { operationId: "stage5b-rollback", reason: "Restore reviewed release" };
  const deniedRollback = await request("rollback", "POST", { actor: "stage5b-admin", params: { releaseId: releaseBody.releaseId }, body: rollbackBody });
  assert.equal(deniedRollback.status, 403);
  const rollback = await request("rollback", "POST", { actor: "stage5b-superadmin", params: { releaseId: releaseBody.releaseId }, body: rollbackBody });
  assert.equal(rollback.status, 200);
  const noAck = await request("rebase", "POST", { actor: "stage5b-admin", body: { operationId: "stage5b-rebase-no-ack" } });
  assert.equal(noAck.status, 409);
  const rebase = await request("rebase", "POST", { actor: "stage5b-admin", body: { operationId: "stage5b-rebase", acknowledgeRollback: true } });
  assert.equal(rebase.status, 200);
});

test("invalid inputs return structured private errors", options, async () => {
  const response = await request("entries", "GET", { actor: "stage5b-admin", query: "?pageSize=101" });
  assert.equal(response.status, 400);
  assert.deepEqual(Object.keys(await response.json()), ["error"]);
  assert.match(response.headers.get("cache-control"), /private, no-store/);
});
