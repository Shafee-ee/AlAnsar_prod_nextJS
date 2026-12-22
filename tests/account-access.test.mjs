import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createQnaSearchReceipt } from "../src/lib/qnaSearchReceipt.js";

const projectId = "demo-stage22";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const storageHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
for (const host of [authHost, firestoreHost, storageHost]) {
  if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error("Use loopback emulators.");
}
const emulator = Boolean(authHost && firestoreHost);
const options = { skip: !emulator };
const password = "Isolated-stage22-password";
const dbKey = Symbol.for("stage22-firestore");
const users = new Map();
let app, db, auth, hooks, workflow, profile, catalog, submit;

before(async () => {
  if (!emulator) return;
  process.env.SUPERADMIN_UIDS = "allowlisted-superadmin";
  process.env.ADMIN_UIDS = "target,legacy-only";
  process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = "{}";
  process.env.RESEND_API_KEY = "fixture-only";
  process.env.REGISTRATION_OTP_SECRET = Buffer.alloc(32, 53).toString("hex");
  app = initializeApp({ projectId });
  auth = getAuth(app);
  db = getFirestore(app);
  globalThis[dbKey] = db;
  hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") {
        return { url: 'data:text/javascript,export const adminDB=globalThis[Symbol.for("stage22-firestore")];', shortCircuit: true };
      }
      if (specifier === "@/lib/geminiTranslate") {
        return { url: 'data:text/javascript,export const geminiTranslate=async()=>"Fixture translation";', shortCircuit: true };
      }
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      if (specifier === "next/server") return next("next/server.js", context);
      return next(specifier, context);
    },
  });
  [workflow, profile, catalog, submit] = await Promise.all([
    import("../src/app/api/workflow/route.js"),
    import("../src/app/api/auth/profile/route.js"),
    import("../src/app/api/qna/submissions-count/route.js"),
    import("../src/app/api/qna/user-submission/route.js"),
  ]);

  for (const [uid, role, claims] of [
    ["superadmin", "superadmin", { admin: true }],
    ["admin", "admin", {}],
    ["ustaad", "ustaad", {}],
    ["target", "user", { admin: true, isAdmin: true, customFlag: "keep" }],
    ["user", "user", {}],
    ["disabled", "admin", {}],
    ["failure", "admin", { admin: true }],
    ["commit-failure", "user", {}],
    ["storage-candidate", "user", {}],
    ["finalization-failure", "admin", {}],
    ["legacy-only", null, { admin: true }],
    ["claim-superadmin", "user", { isSuperAdmin: true }],
    ["allowlisted-superadmin", "user", {}],
  ]) {
    await auth.createUser({ uid, email: emailFor(uid), password, emailVerified: true });
    if (Object.keys(claims).length) await auth.setCustomUserClaims(uid, claims);
    if (role) await account(uid).set({ role, status: "active" });
    users.set(uid, await signIn(uid));
  }
  await auth.updateUser("disabled", { disabled: true });
  await Promise.all(["target", "legacy-only", "failure"].map((uid) => db.collection("admins").doc(uid).set({})));
});

after(async () => {
  if (!emulator) return;
  hooks?.deregister();
  await db?.terminate();
  if (app) await deleteApp(app);
  delete globalThis[dbKey];
});

const emailFor = (uid) => `${uid}@example.invalid`;
const account = (uid) => db.collection("users").doc(uid);
const session = (uid) => users.get(uid).idToken;
const authTime = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url")).auth_time;

async function signIn(uid) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailFor(uid), password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  return response.json();
}

function call(handler, token, { body, query = "", method = body ? "POST" : "GET" } = {}) {
  return handler(new Request(`http://localhost/api/fixture${query}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  }));
}

const change = (actor, action, uid, details) => call(workflow.POST, session(actor), { body: { action, uid, ...details } });
const readProfile = (token) => call(profile.POST, token, { method: "POST" });

async function freshSession(uid) {
  const { sessionsValidAfter = 0 } = (await account(uid).get()).data();
  await delay(Math.max(0, sessionsValidAfter * 1000 - Date.now() + 30));
  return signIn(uid);
}

function firestoreWrite(path, token, fields) {
  return fetch(`http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/${path}`, {
    method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
}

function storageWrite(path, token) {
  return fetch(`http://${storageHost}/v0/b/${projectId}.appspot.com/o?name=${encodeURIComponent(path)}`, {
    method: "POST", headers: { ...(token && { Authorization: `Firebase ${token}` }), "Content-Type": "text/plain" }, body: "fixture",
  });
}

test("legacy claims, membership and UID allowlists do not grant access; canonical superadmins retain access", options, async () => {
  for (const uid of ["target", "legacy-only", "claim-superadmin", "allowlisted-superadmin"]) {
    assert.equal((await call(catalog.GET, session(uid))).status, 403);
    assert.equal((await readProfile(session(uid))).status, uid === "legacy-only" ? 201 : 200);
    assert.equal((await (await readProfile(session(uid))).json()).profile.role, "user");
  }

  assert.equal((await call(workflow.GET, session("superadmin"), { query: "?audit=true" })).status, 200);
  assert.equal((await (await readProfile(session("superadmin"))).json()).profile.role, "superadmin");
  assert.equal((await readProfile(session("disabled"))).status, 401);
  assert.equal((await readProfile()).status, 401);
  for (const uid of ["superadmin", "claim-superadmin", "allowlisted-superadmin"]) {
    const response = await change(uid === "superadmin" ? "admin" : "superadmin", "account-status", uid, { status: "inactive" });
    assert.equal(response.status, 404);
    assert.equal((await account(uid).get()).data().status, "active");
  }
  assert.equal((await change("superadmin", "account-role", "superadmin", { role: "user" })).status, 400);
  assert.equal((await change("superadmin", "account-role", "user", { role: "superadmin" })).status, 400);
  assert.equal((await change("user", "account-role", "user", { role: "admin" })).status, 403);
  assert.equal((await change("admin", "account-role", "user", { role: "admin" })).status, 403);
  assert.equal((await change("admin", "account-status", "user", { status: "inactive" })).status, 403);
  assert.equal((await firestoreWrite("users/user?updateMask.fieldPaths=role", session("user"), {
    role: { stringValue: "admin" },
  })).status, 403);
});

test("promotion requires fresh sign-in and demotion removes access across multiple sessions with stale grants", options, async () => {
  const original = session("target");
  assert.equal((await change("superadmin", "account-role", "target", { role: "admin" })).status, 200);
  assert.equal((await call(catalog.GET, original)).status, 401);
  const first = await freshSession("target");
  await delay(1050);
  const second = await signIn("target");
  assert.ok(authTime(second.idToken) > authTime(first.idToken));
  assert.ok((await auth.verifyIdToken(second.idToken)).admin);
  assert.equal((await call(catalog.GET, first.idToken)).status, 200);
  assert.equal((await firestoreWrite("calendar_issues/before-demotion", first.idToken, { status: { stringValue: "draft" } })).status, 200);

  await delay(1050);
  assert.equal((await change("superadmin", "account-role", "target", { role: "user" })).status, 200);
  assert.ok(Date.parse((await auth.getUser("target")).tokensValidAfterTime) / 1000 > authTime(second.idToken));
  for (const { idToken, refreshToken } of [first, second]) {
    assert.equal((await readProfile(idToken)).status, 401);
    assert.equal((await call(catalog.GET, idToken)).status, 401);
    const refreshed = await fetch(`http://${authHost}/securetoken.googleapis.com/v1/token?key=fixture`, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
    });
    // The emulator may exchange a fixture refresh token even after revocation.
    if (refreshed.ok) {
      const { id_token } = await refreshed.json();
      assert.ok(authTime(id_token) <= authTime(second.idToken));
      assert.equal((await readProfile(id_token)).status, 401);
    } else {
      assert.equal(refreshed.status, 400);
    }
    assert.equal((await firestoreWrite("calendar_issues/after-demotion", idToken, { status: { stringValue: "draft" } })).status, 403);
  }
  const fresh = await freshSession("target");
  assert.equal((await call(catalog.GET, fresh.idToken)).status, 403);
  assert.equal((await (await readProfile(fresh.idToken)).json()).profile.role, "user");
  assert.equal((await auth.getUser("target")).customClaims.customFlag, "keep");
  assert.equal((await db.collection("admins").doc("target").get()).exists, true);
});

test("Ustaad deactivation denies protected APIs and reactivation requires new sessions", options, async () => {
  const original = session("ustaad");
  await db.collection("qna_submissions").doc("assigned-fixture").set({
    status: "assigned", assigneeUid: "ustaad", userId: "user", email: "private@example.invalid", createdAt: new Date(),
  });
  const question = (token) => call(workflow.GET, token, { query: "?questionId=assigned-fixture" });
  assert.equal((await question(original)).status, 200);
  assert.equal((await (await question(original)).json()).question.email, undefined);
  assert.equal((await question(session("user"))).status, 200);

  const deactivation = await change("admin", "account-status", "ustaad", { status: "inactive" });
  assert.equal(deactivation.status, 200);
  assert.ok([401, 403].includes((await question(original)).status));
  const inactive = await freshSession("ustaad");
  assert.equal((await readProfile(inactive.idToken)).status, 403);
  assert.equal((await call(submit.POST, inactive.idToken, { body: { question: "An isolated test question" } })).status, 403);
  assert.equal((await firestoreWrite("users/ustaad?updateMask.fieldPaths=displayName", inactive.idToken, {
    displayName: { stringValue: "Changed" },
  })).status, 403);
  assert.equal((await change("admin", "account-status", "ustaad", { status: "active" })).status, 200);
  for (const old of [original, inactive.idToken]) assert.equal((await question(old)).status, 401);
  const fresh = await freshSession("ustaad");
  assert.equal((await question(fresh.idToken)).status, 200);
  assert.equal((await (await readProfile(fresh.idToken)).json()).profile.role, "ustaad");
});

test("Q&A submission keeps signed-in ownership and routes notices only to active staff", options, async () => {
  const revoked = "revoked-intake-admin";
  await auth.createUser({ uid: revoked, email: emailFor(revoked), password, emailVerified: true });
  await account(revoked).set({ role: "admin", status: "active" });
  const old = await signIn(revoked);
  await delay(Math.max(0, (authTime(old.idToken) + 1) * 1000 - Date.now() + 30));
  await auth.revokeRefreshTokens(revoked);
  const response = await call(submit.POST, session("user"), { body: {
    question: "An isolated workflow submission",
    requestId: "isolated-stage22-question",
    searchReceipt: createQnaSearchReceipt("An isolated workflow submission"),
    answersInsufficient: true,
  } });
  assert.equal(response.status, 200);
  const { id } = await response.json();
  const question = (await db.collection("qna_submissions").doc(id).get()).data();
  assert.equal(question.userId, "user");
  assert.equal(question.email, emailFor("user"));
  assert.equal(question.name, null);
  assert.equal(question.status, "pending_review");
  const events = await db.collection("notification_events").where("subject.id", "==", id).get();
  assert.equal(events.size, 1);
  assert.deepEqual(events.docs.map((doc) => doc.data().audience.roles).flat().sort(), ["admin", "superadmin"]);
});

test("failed Firestore commit changes neither role nor Firebase sessions", options, async (t) => {
  const failure = t.mock.method(db, "runTransaction", async () => { throw new Error("Fixture commit failure"); });
  const revocations = t.mock.method(auth, "revokeRefreshTokens");
  assert.equal((await change("superadmin", "account-role", "commit-failure", { role: "admin" })).status, 500);
  assert.equal(revocations.mock.callCount(), 0);
  failure.mock.restore();
  assert.equal((await account("commit-failure").get()).data().role, "user");
  assert.equal((await readProfile(session("commit-failure"))).status, 200);
  assert.equal((await db.collection("workflow_audit").where("targetUid", "==", "commit-failure").get()).size, 0);
});

test("failed Firebase revocation leaves an audited fail-closed change with a retry", options, async (t) => {
  const original = session("failure");
  const failure = t.mock.method(auth, "revokeRefreshTokens", async () => { throw new Error("Fixture Auth failure"); });
  const response = await change("superadmin", "account-role", "failure", { role: "user" });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "revocation-pending");
  assert.equal(failure.mock.callCount(), 1);
  const pending = (await account("failure").get()).data();
  assert.equal(pending.role, "user");
  assert.equal((await db.collection("workflow_audit").doc(pending.pendingSessionRevocation).get()).data().details.previousRole, "admin");
  assert.equal((await readProfile(original)).status, 401);
  assert.equal((await readProfile((await freshSession("failure")).idToken)).status, 401);
  assert.equal((await change("superadmin", "account-role", "failure", { role: "admin" })).status, 409);
  assert.equal((await change("admin", "account-retry-session", "failure")).status, 403);

  failure.mock.restore();
  assert.equal((await change("superadmin", "account-retry-session", "failure")).status, 200);
  assert.equal((await change("superadmin", "account-retry-session", "failure")).status, 200);
  assert.equal((await account("failure").get()).data().pendingSessionRevocation, undefined);
  const audits = await db.collection("workflow_audit").where("targetUid", "==", "failure").get();
  assert.equal(audits.size, 1);
  assert.ok(audits.docs[0].data().sessionsRevokedAt);
  assert.equal((await call(catalog.GET, (await freshSession("failure")).idToken)).status, 403);
});

test("a failed finalization after Firebase revocation can be resumed without duplicating the audit", options, async (t) => {
  const runTransaction = db.runTransaction.bind(db);
  let transactions = 0;
  const fault = t.mock.method(db, "runTransaction", async (...args) => {
    if (++transactions === 2) throw new Error("Fixture finalization failure");
    return runTransaction(...args);
  });
  const revoke = t.mock.method(auth, "revokeRefreshTokens");
  const response = await change("superadmin", "account-status", "finalization-failure", { status: "inactive" });
  assert.equal(response.status, 503);
  assert.equal(revoke.mock.callCount(), 1);
  assert.equal((await account("finalization-failure").get()).data().status, "inactive");
  fault.mock.restore();

  const retries = await Promise.all([
    change("superadmin", "account-retry-session", "finalization-failure"),
    change("superadmin", "account-retry-session", "finalization-failure"),
  ]);
  assert.deepEqual(retries.map((result) => result.status), [200, 200]);
  const audits = await db.collection("workflow_audit").where("targetUid", "==", "finalization-failure").get();
  assert.equal(audits.size, 1);
  assert.ok(audits.docs[0].data().sessionsRevokedAt);
  assert.equal((await account("finalization-failure").get()).data().pendingSessionRevocation, undefined);
});

test("Storage writes use current profile role and session cutoff", { skip: !emulator || !storageHost }, async () => {
  for (const uid of ["legacy-only", "claim-superadmin", "user", "ustaad", "guest"]) {
    const denied = await storageWrite(`deny-${uid}`, uid === "guest" ? undefined : session(uid));
    assert.equal(denied.status, 403, await denied.text());
  }
  for (const uid of ["admin", "superadmin"]) {
    const allowed = await storageWrite(`allow-${uid}`, session(uid));
    assert.equal(allowed.status, 200, await allowed.text());
  }
  const publicRead = await fetch(`http://${storageHost}/v0/b/${projectId}.appspot.com/o/allow-admin?alt=media`);
  assert.equal(publicRead.status, 403);
  const inactiveUid = "inactive-storage-staff";
  await auth.createUser({ uid: inactiveUid, email: emailFor(inactiveUid), password, emailVerified: true });
  await account(inactiveUid).set({ role: "admin", status: "active" });
  const { idToken: inactiveToken } = await signIn(inactiveUid);
  assert.equal((await change("superadmin", "account-status", inactiveUid, { status: "inactive" })).status, 200);
  assert.equal((await storageWrite("deny-inactive", inactiveToken)).status, 403);
  const old = session("storage-candidate");
  assert.equal((await change("superadmin", "account-role", "storage-candidate", { role: "admin" })).status, 200);
  assert.equal((await storageWrite("deny-pre-promotion", old)).status, 403);
  const fresh = (await freshSession("storage-candidate")).idToken;
  assert.equal((await storageWrite("allow-fresh-admin", fresh)).status, 200);
  assert.equal((await change("superadmin", "account-role", "storage-candidate", { role: "user" })).status, 200);
  assert.equal((await storageWrite("deny-after-demotion", fresh)).status, 403);
});

test("the workflow inbox enforces UID ownership and current staff role", options, async () => {
  const inbox = db.collection("notifications");
  await Promise.all([
    inbox.doc("retained-staff").set({ recipientUid: "user", type: "hijri.sighting.reminder", read: false, createdAt: new Date() }),
    inbox.doc("retained-intake").set({ recipientUid: "user", type: "question_pending", read: false, createdAt: new Date() }),
    inbox.doc("owner-answer").set({ recipientUid: "user", type: "answer_published", read: false, createdAt: new Date() }),
    inbox.doc("superadmin-sighting").set({ recipientUid: "superadmin", type: "hijri.sighting.confirmed", read: false, createdAt: new Date() }),
  ]);
  const response = await call(workflow.GET, session("user"), { query: "?notifications=true" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const { notifications, unreadCount } = await response.json();
  assert.deepEqual(notifications.map(({ id }) => id), ["owner-answer"]);
  assert.equal(unreadCount, 1);
  for (const notificationId of ["retained-staff", "retained-intake", "superadmin-sighting"]) {
    assert.equal((await call(workflow.POST, session("user"), { body: { action: "mark-read", notificationId } })).status, 404);
  }
  const bulk = await call(workflow.POST, session("user"), { body: { action: "mark-all-read" } });
  assert.equal((await bulk.json()).marked, 1);
  assert.equal((await inbox.doc("retained-staff").get()).get("read"), false);
  const staff = await call(workflow.GET, session("superadmin"), { query: "?notifications=true" });
  assert.ok((await staff.json()).notifications.some(({ id }) => id === "superadmin-sighting"));
});

test("mobile inbox paginates tied timestamps, localizes previews and isolates read actions and preferences", options, async () => {
  const inbox = await import("../src/app/api/notifications/route.js");
  const preferences = await import("../src/app/api/notifications/preferences/route.js");
  const uid = "notification-owner";
  await auth.createUser({ uid, email: emailFor(uid), password, emailVerified: true });
  await account(uid).set({ role: "user", status: "active" });
  const token = (await signIn(uid)).idToken;
  const notices = db.collection("notifications");
  const batch = db.batch();
  for (let i = 0; i < 27; i++) {
    batch.create(notices.doc(`stage42-owner-${i}`), {
      recipientUid: uid, type: "question_approved", createdAt: new Date("2026-01-02T00:00:00Z"),
      read: i === 0, title: "Fixture private text", body: "private@example.invalid", destination: "https://example.invalid/redirect",
    });
  }
  batch.create(notices.doc("stage42-invisible-staff"), {
    recipientUid: uid, type: "question_pending", read: false, createdAt: new Date(),
  });
  batch.create(notices.doc("stage42-future"), {
    recipientUid: uid, type: "account.update", read: false, createdAt: new Date("2099-01-02T00:00:00Z"),
  });
  await batch.commit();

  assert.equal((await call(inbox.GET, null)).status, 401);
  assert.equal((await call(inbox.GET, token, { query: "?cursor=bogus" })).status, 400);
  assert.equal((await call(inbox.GET, token, { query: "?filter=invalid" })).status, 400);
  const first = await call(inbox.GET, token, { query: "?lang=kn" });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get("cache-control"), "private, no-store");
  const raw = await first.text();
  assert.doesNotMatch(raw, /Fixture private text|private@example|example\.invalid|stage42-invisible-staff/);
  const page = JSON.parse(raw);
  assert.equal(page.unreadCount, 27);
  assert.equal(page.notifications[0].id, "stage42-future");
  assert.ok(page.notifications.every(({ title }) => /[\u0C80-\u0CFF]/.test(title)));
  assert.ok(page.nextCursor);
  const second = await (await call(inbox.GET, token, { query: `?cursor=${encodeURIComponent(page.nextCursor)}` })).json();
  const ids = [...page.notifications, ...second.notifications].map(({ id }) => id);
  assert.equal(new Set(ids).size, 28);
  assert.equal(second.nextCursor, null);
  for (const role of ["admin", "superadmin", "ustaad"]) {
    const { idToken } = await freshSession(role);
    assert.equal((await call(inbox.POST, idToken, { body: { action: "open", id: "stage42-owner-1", uid } })).status, 404);
  }
  const read = await call(inbox.POST, token, { body: { action: "mark-read", id: "stage42-owner-1" } });
  assert.equal(read.status, 200);
  assert.deepEqual(await (await call(inbox.GET, token, { query: "?count=true" })).json(), { unreadCount: 26 });
  assert.equal((await call(preferences.PATCH, token, { method: "PATCH", body: { category: "staffCalendar", enabled: false } })).status, 400);
  const saved = await call(preferences.PATCH, token, { method: "PATCH", body: { category: "qna", enabled: false } });
  assert.deepEqual(await saved.json(), {
    preferences: { qna: false, moonSightings: true, occasions: true, digipaper: true, articles: true },
  });
  const unread = await (await call(inbox.GET, token, { query: "?filter=unread" })).json();
  assert.equal(unread.notifications.length, 20);
  assert.ok(unread.notifications.some(({ id }) => id === "stage42-future"));
  assert.equal(unread.unreadCount, 26);
  const website = await (await call(workflow.GET, token, { query: "?notifications=true" })).json();
  assert.ok(website.notifications.some(({ id }) => id.startsWith("stage42-owner-")));
  await call(preferences.PATCH, token, { method: "PATCH", body: { category: "qna", enabled: true } });
  const allRead = await call(inbox.POST, token, { body: { action: "mark-all-read" } });
  assert.deepEqual(await allRead.json(), { success: true, marked: 25 });
  assert.equal((await notices.doc("stage42-future").get()).get("read"), false);
  assert.equal((await notices.doc("stage42-invisible-staff").get()).get("read"), false);
  const forged = await call(inbox.POST, token, { body: { action: "open", id: "stage42-owner-1" } });
  assert.deepEqual(await forged.json(), { success: true, destination: null });
  await account(uid).update({ sessionsValidAfter: authTime(token) + 1 });
  assert.equal((await call(inbox.GET, token)).status, 401);
});

test("notification open rechecks Q&A ownership, release and calendar access", options, async () => {
  const inbox = await import("../src/app/api/notifications/route.js");
  const question = db.collection("qna_submissions").doc("stage42-question");
  const event = db.collection("notification_events").doc("stage42-reminder");
  await Promise.all([
    question.set({ userId: "user", assigneeUid: "ustaad", status: "revision_requested", workflowVersion: 1 }),
    event.set({ type: "hijri.sighting.reminder", payload: { calendarId: "stage42-authority" } }),
    db.collection("hijri_calendars").doc("stage42-authority").set({ active: true }),
  ]);
  const notices = db.collection("notifications");
  await Promise.all([
    notices.doc("stage42-review").set({ recipientUid: "admin", type: "answer_submitted", questionId: question.id, read: false, createdAt: new Date() }),
    notices.doc("stage42-revision").set({ recipientUid: "ustaad", type: "revision_requested", questionId: question.id, read: false, createdAt: new Date() }),
    notices.doc("stage42-publication").set({ recipientUid: "user", type: "answer_published", questionId: question.id, read: false, createdAt: new Date() }),
    notices.doc("stage42-calendar").set({ recipientUid: "superadmin", type: "hijri.sighting.reminder", eventId: event.id, read: false, createdAt: new Date() }),
  ]);
  const tokens = Object.fromEntries(await Promise.all(["user", "ustaad", "admin", "superadmin"].map(async (uid) => [
    uid, (await freshSession(uid)).idToken,
  ])));
  const open = (uid, id) => call(inbox.POST, tokens[uid], { body: { action: "open", id } });
  const destination = async (uid, id) => {
    const response = await open(uid, id);
    assert.equal(response.status, 200);
    return (await response.json()).destination;
  };
  assert.equal(await destination("admin", "stage42-review"), "/app/staff/qa/stage42-question");
  assert.equal(await destination("ustaad", "stage42-revision"), "/app/staff/assignments/stage42-question");
  assert.equal(await destination("user", "stage42-publication"), null);
  await question.update({ assigneeUid: "different-ustaad", status: "published", promoted_qna_id: "wq_stage42-question" });
  await db.collection("qna_items").doc("wq_stage42-question").set({
    submissionId: question.id, status: "published", visibility: "public",
  });
  assert.equal(await destination("ustaad", "stage42-revision"), null);
  assert.equal(await destination("user", "stage42-publication"), "/app/submitted/stage42-question");
  assert.equal(await destination("superadmin", "stage42-calendar"), "/app/staff/moon-sighting?authority=stage42-authority");
  assert.equal((await open("admin", "stage42-calendar")).status, 404);
  await account("admin").update({ role: "user" });
  try {
    assert.equal((await open("admin", "stage42-review")).status, 404);
    const { notifications } = await (await call(inbox.GET, tokens.admin)).json();
    assert.ok(!notifications.some(({ id }) => id === "stage42-review"));
    await account("admin").update({ status: "inactive" });
    assert.equal((await call(inbox.GET, tokens.admin)).status, 403);
  } finally {
    await account("admin").update({ role: "admin", status: "active" });
  }
});
