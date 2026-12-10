import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { isAccountDeletionEnabled } from "../src/lib/accountDeletionAvailability.js";

const projectId = "demo-stage27";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(authHost && firestoreHost && process.env.GCLOUD_PROJECT === projectId);
const password = "Stage27-private-fixture1";
const fixture = Symbol.for("stage27-deletion-db");
let auth, db, app, hooks, lifecycle, authentication, route;

before(async () => {
  if (!emulator) return;
  assert.match(authHost, /^127\.0\.0\.1:\d+$/);
  assert.match(firestoreHost, /^127\.0\.0\.1:\d+$/);
  process.env.FIREBASE_PROJECT_ID = projectId;
  process.env.ACCOUNT_DELETION_TEST_ENABLED = "true";
  app = initializeApp({ projectId });
  auth = getAuth(app);
  db = getFirestore(app);
  globalThis[fixture] = db;
  hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") return {
        url: 'data:text/javascript,export const adminDB=globalThis[Symbol.for("stage27-deletion-db")];',
        shortCircuit: true,
      };
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  authentication = await import("../src/lib/authorization.js");
  lifecycle = await import("../src/lib/accountDeletion.js");
  route = await import("../src/app/api/auth/account-deletion/route.js");
});

after(async () => {
  hooks?.deregister();
  await db?.terminate();
  if (app) await deleteApp(app);
  delete globalThis[fixture];
});

const withEmulators = { skip: !emulator };
const profile = (uid) => db.collection("users").doc(uid);
const job = (uid) => db.collection("account_deletions").doc(uid);

async function seed(uid, role = "user", claims) {
  const email = uid + "@example.invalid";
  await auth.createUser({ uid, email, password });
  if (claims) await auth.setCustomUserClaims(uid, claims);
  await profile(uid).set({ displayName: "Fixture name", email, phoneNumber: "fixture-contact", role, status: "active" });
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).idToken;
}

function request(token, body = { confirm: "DELETE" }) {
  return new Request("http://localhost/api/auth/account-deletion", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
}

test("account deletion requires explicit test enablement and both loopback emulators", () => {
  const env = {
    ACCOUNT_DELETION_TEST_ENABLED: "true", GCLOUD_PROJECT: projectId, FIREBASE_PROJECT_ID: projectId,
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  };
  assert.equal(isAccountDeletionEnabled(env), true);
  assert.equal(isAccountDeletionEnabled({ ACCOUNT_DELETION_ENABLED: "true", ACCOUNT_DELETION_POLICY_APPROVED: "true" }), true);
  for (const replacement of [
    { ACCOUNT_DELETION_TEST_ENABLED: "" }, { GCLOUD_PROJECT: "production" },
    { FIREBASE_PROJECT_ID: "production" }, { FIREBASE_AUTH_EMULATOR_HOST: "" },
    { FIRESTORE_EMULATOR_HOST: "emulator.example.invalid:8080" },
  ]) {
    assert.equal(isAccountDeletionEnabled({ ...env, ...replacement }), false);
  }
  assert.equal(isAccountDeletionEnabled({ ACCOUNT_DELETION_ENABLED: "true", ACCOUNT_DELETION_POLICY_APPROVED: "" }), false);
});

test("request rejects stale auth times, staff, legacy grants and cross-account targets", withEmulators, async () => {
  const regular = await seed("freshness");
  const identity = await authentication.authorizeRequest(request(regular));
  await assert.rejects(lifecycle.requestAccountDeletion({ ...identity, authTime: identity.authTime - 301 }),
    { code: "recent-authentication-required" });
  assert.equal((await job("freshness").get()).exists, false);
  assert.equal((await route.POST(request(regular, { confirm: "DELETE", uid: "other" }))).status, 400);
  assert.equal((await route.POST(request(null))).status, 401);
  for (const [uid, role, claims] of [
    ["protected-ustaad", "ustaad"], ["protected-admin", "admin"], ["protected-superadmin", "superadmin"],
    ["legacy-staff", "user", { isAdmin: true }], ["legacy-membership", "user"],
  ]) {
    const token = await seed(uid, role, claims);
    if (uid === "legacy-membership") await db.collection("admins").doc(uid).set({});
    assert.equal((await route.POST(request(token))).status, 403);
    assert.equal((await job(uid).get()).exists, false);
    assert.equal((await auth.getUser(uid)).disabled, false);
  }
});

test("partial cleanup is fenced, retries are safe, and Q&A stays intact", withEmulators, async (t) => {
  const uid = "cleanup-owner";
  const token = await seed(uid);
  const other = "another-owner";
  await seed(other);
  const article = profile(uid).collection("bookmarks").doc("bookmark");
  const device = profile(uid).collection("notification_devices").doc("device");
  const notice = db.collection("notifications").doc("notice");
  const otherNotice = db.collection("notifications").doc("other-notice");
  const event = db.collection("notification_events").doc("fixture-event");
  const delivery = event.collection("notification_deliveries").doc("delivery");
  const otherDelivery = event.collection("notification_deliveries").doc("other-delivery");
  const registration = db.collection("registration_challenges").doc(uid);
  const ownedUsername = db.collection("usernames").doc("owned-name");
  const otherUsername = db.collection("usernames").doc("other-name");
  const emailDigest = "a".repeat(64);
  const currentPointer = db.collection("registration_email_challenges").doc(emailDigest);
  const question = db.collection("qna_submissions").doc("retained-question");
  const publicAnswer = db.collection("qna_items").doc("wq_retained-question");
  const audit = db.collection("workflow_audit").doc("retained-audit");
  const questionData = { userId: uid, assigneeUid: other, email: "private@example.invalid", status: "published", promoted_qna_id: publicAnswer.id };
  await Promise.all([
    article.set({ type: "article" }), device.set({ token: "fixture-device" }), notice.set({ recipientUid: uid }), otherNotice.set({ recipientUid: other }),
    event.set({ status: "processing" }), delivery.set({ recipientUid: uid }), otherDelivery.set({ recipientUid: other }),
    registration.set({ uid, emailDigest, email: "private@example.invalid" }), currentPointer.set({ challengeId: "newer-attempt" }),
    ownedUsername.set({ uid }), otherUsername.set({ uid: other }),
    question.set(questionData), publicAnswer.set({ submissionId: question.id, answer_en: "Published answer" }),
    audit.set({ targetUid: uid, actorUid: other }),
  ]);

  const failure = t.mock.method(db, "recursiveDelete", async () => { throw new Error("Fixture cleanup failure"); });
  const pending = await route.POST(request(token));
  assert.equal(pending.status, 202);
  assert.deepEqual(await pending.json(), { state: "pending" });
  assert.equal((await profile(uid).get()).get("status"), "inactive");
  assert.equal((await job(uid).get()).get("state"), "cleanup");
  await assert.rejects(authentication.authorizeRequest(request(token)), { status: 401 });
  assert.equal((await auth.getUser(uid)).disabled, true);
  assert.equal((await article.get()).exists, true);
  failure.mock.restore();

  const deleteUser = auth.deleteUser.bind(auth);
  const partial = t.mock.method(auth, "deleteUser", async (target) => {
    await deleteUser(target);
    throw new Error("Fixture finalization interrupted");
  });
  await assert.rejects(lifecycle.runPendingAccountDeletion(uid), /finalization interrupted/);
  assert.equal((await job(uid).get()).get("state"), "delete-auth");
  assert.equal((await profile(uid).get()).get("accountDeletionPending"), true);
  partial.mock.restore();

  await lifecycle.runPendingAccountDeletion(uid);
  await lifecycle.runPendingAccountDeletion(uid);
  assert.equal((await job(uid).get()).get("state"), "complete");
  assert.deepEqual(Object.keys((await job(uid).get()).data()).sort(), ["completedAt", "requestedAt", "state"]);
  await assert.rejects(auth.getUser(uid), { code: "auth/user-not-found" });
  for (const ref of [profile(uid), article, device, notice, delivery, registration, ownedUsername]) assert.equal((await ref.get()).exists, false, ref.path);
  for (const ref of [profile(other), otherNotice, event, otherDelivery, otherUsername, currentPointer, audit, publicAnswer]) assert.equal((await ref.get()).exists, true, ref.path);
  assert.deepEqual((await question.get()).data(), questionData);
  await assert.rejects(authentication.assertAccountNotDeleted(uid), { status: 403 });
});
