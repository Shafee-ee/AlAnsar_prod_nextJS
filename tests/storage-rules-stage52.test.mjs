import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const projectId = "demo-stage23";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const storageHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
for (const host of [authHost, firestoreHost, storageHost]) {
  if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error("Use loopback emulators.");
}
const enabled = Boolean(authHost && firestoreHost && storageHost);
const options = { skip: !enabled };
const password = "Stage52-storage-fixture";
const email = (uid) => `${uid}@example.invalid`;
let app;
let auth;
let db;
const tokens = {};

async function signIn(uid) {
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email(uid), password, returnSecureToken: true }),
  });
  const body = await response.text();
  assert.equal(response.status, 200, body);
  return JSON.parse(body).idToken;
}

function authTime(token) {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url")).auth_time;
}

async function putObject(path, token) {
  return fetch(`http://${storageHost}/v0/b/${projectId}.appspot.com/o?name=${encodeURIComponent(path)}`, {
    method: "POST",
    headers: { Authorization: `Firebase ${token}`, "Content-Type": "text/plain" },
    body: "stage52-fixture",
  });
}

async function readObject(path, token) {
  return fetch(`http://${storageHost}/v0/b/${projectId}.appspot.com/o/${encodeURIComponent(path)}?alt=media`, {
    headers: token ? { Authorization: `Firebase ${token}` } : {},
  });
}

async function profile(uid, role, status = "active") {
  await db.collection("users").doc(uid).set({ role, status });
}

before(async () => {
  if (!enabled) return;
  app = initializeApp({ projectId }, "stage52-storage-rules");
  auth = getAuth(app);
  db = getFirestore(app);

  for (const [uid, role] of [
    ["stage52-admin", "admin"],
    ["stage52-superadmin", "superadmin"],
    ["stage52-user", "user"],
    ["stage52-ustaad", "ustaad"],
    ["stage52-stale", "admin"],
    ["stage52-inactive", "admin"],
    ["stage52-disabled", "admin"],
  ]) {
    await auth.createUser({ uid, email: email(uid), password });
    await profile(uid, role);
    tokens[uid] = await signIn(uid);
  }

  const adminToken = tokens["stage52-admin"];
  for (const path of [
    "articles/stage52-published/cover.webp",
    "articles/stage52-draft/cover.webp",
    "digipaper/stage52-published/issue.pdf",
    "digipaper/stage52-draft/issue.pdf",
    "calendar/stage52-published/main.webp",
    "calendar/stage52-published/duas/day-1.webp",
    "calendar/stage52-draft/main.webp",
    "qna-images/stage52-published/image.jpg",
    "qna-images/stage52-draft/image.jpg",
    "qna-images/legacy-stage52.jpg",
    "misc/stage52-private.bin",
  ]) {
    assert.equal((await putObject(path, adminToken)).status, 200, path);
  }

  await db.collection("articles").doc("stage52-published").set({ status: "published" });
  await db.collection("articles").doc("stage52-draft").set({ status: "draft" });
  await db.collection("digipaper_issues").doc("stage52-published").set({ status: "published" });
  await db.collection("digipaper_issues").doc("stage52-draft").set({ status: "draft" });
  await db.collection("calendar_issues").doc("stage52-published").set({ status: "published" });
  await db.collection("calendar_issues").doc("stage52-draft").set({ status: "draft" });
  await db.collection("qna_items").doc("stage52-published").set({ status: "published" });
  await db.collection("qna_items").doc("stage52-draft").set({ status: "draft" });
});

after(async () => {
  if (app) await deleteApp(app);
});

test("Storage publication gates use actual Firestore status and deny missing documents", options, async () => {
  for (const path of [
    "articles/stage52-published/cover.webp",
    "digipaper/stage52-published/issue.pdf",
    "calendar/stage52-published/main.webp",
    "calendar/stage52-published/duas/day-1.webp",
    "qna-images/stage52-published/image.jpg",
  ]) assert.equal((await readObject(path)).status, 200, path);

  for (const path of [
    "articles/stage52-draft/cover.webp",
    "digipaper/stage52-draft/issue.pdf",
    "calendar/stage52-draft/main.webp",
    "qna-images/stage52-draft/image.jpg",
    "articles/stage52-missing/cover.webp",
    "calendar/stage52-missing/main.webp",
    "misc/stage52-private.bin",
    "qna-images/legacy-stage52.jpg",
  ]) assert.equal((await readObject(path)).status, 403, path);
});

test("only active admin sessions can read draft or otherwise private media", options, async () => {
  const draftPaths = [
    "articles/stage52-draft/cover.webp",
    "digipaper/stage52-draft/issue.pdf",
    "calendar/stage52-draft/main.webp",
    "qna-images/stage52-draft/image.jpg",
    "misc/stage52-private.bin",
  ];
  for (const uid of ["stage52-admin", "stage52-superadmin"]) {
    for (const path of draftPaths) assert.equal((await readObject(path, tokens[uid])).status, 200, `${uid}:${path}`);
  }
  for (const uid of ["stage52-user", "stage52-ustaad"]) {
    for (const path of draftPaths) assert.equal((await readObject(path, tokens[uid])).status, 403, `${uid}:${path}`);
  }
});

test("stale and inactive staff sessions lose draft access", options, async () => {
  const staleToken = tokens["stage52-stale"];
  await profile("stage52-stale", "admin", "active");
  await db.collection("users").doc("stage52-stale").update({ sessionsValidAfter: authTime(staleToken) + 1 });
  assert.equal((await readObject("articles/stage52-draft/cover.webp", staleToken)).status, 403);

  const inactiveToken = tokens["stage52-inactive"];
  await db.collection("users").doc("stage52-inactive").update({ status: "inactive", sessionsValidAfter: authTime(inactiveToken) + 1 });
  assert.equal((await readObject("articles/stage52-draft/cover.webp", inactiveToken)).status, 403);

  const disabledToken = tokens["stage52-disabled"];
  await auth.updateUser("stage52-disabled", { disabled: true });
  // Storage Rules receive the already-issued token; Auth disable/revoke alone
  // does not change its claims. The profile cutoff is the direct-rules fence.
  assert.equal((await readObject("articles/stage52-draft/cover.webp", disabledToken)).status, 200);
  await auth.revokeRefreshTokens("stage52-disabled");
  assert.equal((await readObject("articles/stage52-draft/cover.webp", disabledToken)).status, 200);
  await db.collection("users").doc("stage52-disabled").update({ sessionsValidAfter: authTime(disabledToken) + 1 });
  assert.equal((await readObject("articles/stage52-draft/cover.webp", disabledToken)).status, 403);
});
