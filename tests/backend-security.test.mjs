import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createQnaSearchReceipt } from "../src/lib/qnaSearchReceipt.js";

const projectId = "demo-stage22";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const emulator = Boolean(firestoreHost && authHost);
for (const host of [firestoreHost, authHost]) {
  if (host && !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error("Use loopback emulators.");
}

const fixture = Symbol.for("stage22-backend-security");
const originalFetch = globalThis.fetch;
const password = "Isolated-fixture-1234";
const signatureKey = Buffer.alloc(32, 17);
const webhookSecret = `whsec_${signatureKey.toString("base64")}`;
const mailbox = "ustaad-fixture@example.invalid";
const inbox = new Map();
const storageWrites = [];
let app;
let db;
let hooks;
let tokens;
const routes = {};
const fixtures = { skip: !emulator };

const routeNames = [
  "articles", "articles/create", "articles/delete", "articles/update-status", "articles/update-category",
  "articles/update-featured", "articles/upload-image", "articles/related", "articles/by-id", "articles/by-slug",
  "articles/translations/list", "articles/translations/create", "articles/translations/update", "articles/mobile", "articles/og-image",
  "articles/view", "articles/like", "ads", "ads/upload", "calendar/upload", "calendar/dua", "calendar/delete",
  "webhooks/resend", "translate", "qna/audit", "qna/export-html", "qna/export", "embed", "is-admin", "qa-search", "qna/user-submission",
];

before(async () => {
  if (!emulator) return;
  app = initializeApp({ projectId });
  db = getFirestore(app);
  globalThis[fixture] = {
    db,
    storage: {
      bucket: () => ({
        name: "fixture.invalid",
        file: (path) => ({
          save: async () => { storageWrites.push(path); },
          delete: async () => {},
          getSignedUrl: async () => ["https://fixture.invalid/image"],
        }),
      }),
    },
  };
  hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/vertexEmbedding" && context.parentURL?.endsWith("/api/qa-search/route.js")) {
        return { url: "data:text/javascript,export const generateEmbedding=async()=>[1,0]", shortCircuit: true };
      }
      if (specifier === "@/lib/geminiTranslate" && context.parentURL?.endsWith("/api/qna/user-submission/route.js")) {
        return { url: "data:text/javascript,export const geminiTranslate=async(text)=>text", shortCircuit: true };
      }
      if (specifier === "@/lib/firebaseAdmin") return {
        url: 'data:text/javascript,export const adminDB=globalThis[Symbol.for("stage22-backend-security")].db;export const adminStorage=globalThis[Symbol.for("stage22-backend-security")].storage',
        shortCircuit: true,
      };
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      if (specifier === "next/server") return next("next/server.js", context);
      return next(specifier, context);
    },
  });
  process.env.RESEND_API_KEY = "re_fixture_only";
  process.env.RESEND_WEBHOOK_SECRET = webhookSecret;
  process.env.RESEND_LEGACY_QNA_SENDERS = mailbox;
  process.env.GOOGLE_API_KEY = "fixture-only";
  process.env.REGISTRATION_OTP_SECRET = Buffer.alloc(32, 29).toString("hex");
  process.env.NEXT_PUBLIC_SITE_URL = "https://app.fixture.invalid";
  delete process.env.ADMIN_UIDS;
  delete process.env.SUPERADMIN_UIDS;
  tokens = {};
  for (const [uid, role, status] of [
    ["regular", "user", "active"], ["ustaad", "ustaad", "active"], ["admin", "admin", "active"],
    ["superadmin", "superadmin", "active"], ["inactive", "admin", "inactive"], ["disabled", "admin", "active"],
    ["unverified", "admin", "active"],
  ]) {
    const email = `${uid}@example.invalid`;
    await getAuth().createUser({ uid, email, password, emailVerified: uid !== "unverified" });
    await db.collection("users").doc(uid).set({ role, status });
    if (uid === "inactive") {
      await db.collection("admins").doc(uid).set({});
      await getAuth().setCustomUserClaims(uid, { admin: true });
    }
    const response = await originalFetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(response.status, 200);
    tokens[uid] = (await response.json()).idToken;
    if (uid === "disabled") await getAuth().updateUser(uid, { disabled: true });
  }
  for (const name of routeNames) routes[name] = await import(`../src/app/api/${name}/route.js`);
});

after(async () => {
  if (!emulator) return;
  hooks?.deregister();
  delete globalThis[fixture];
  if (app) await deleteApp(app);
});

function call(name, method = "GET", { actor, query = "", body, headers = {} } = {}) {
  const isForm = body instanceof FormData;
  return routes[name][method](new Request(`https://app.fixture.invalid/api/${name}${query}`, {
    method,
    headers: { ...(actor && { Authorization: `Bearer ${tokens[actor]}` }), ...(body && !isForm && { "Content-Type": "application/json" }), ...headers },
    body: !body || isForm ? body : JSON.stringify(body),
  }));
}

test("management handlers deny guests, regular users, Ustaads, inactive grants and Firebase-disabled accounts", fixtures, async () => {
  const managed = [
    ["articles", "GET", "?manage=true"], ["articles/by-id", "GET"], ["articles/translations/list", "GET"],
    ...["create", "delete", "update-status", "update-featured", "upload-image", "translations/create", "translations/update"].map((name) => [`articles/${name}`, "POST"]),
    ["articles/update-category", "PATCH"], ["ads", "GET", "?manage=true"], ["ads", "POST"], ["ads", "PATCH"], ["ads/upload", "POST"],
    ...["upload", "dua", "delete"].map((name) => [`calendar/${name}`, "POST"]),
    ["qna/audit", "GET"], ["qna/export", "GET"], ["qna/export-html", "GET"], ["embed", "POST"],
  ];
  for (const [name, method, query] of managed) {
    for (const [actor, status] of [[undefined, 401], ["regular", 403], ["ustaad", 403], ["unverified", 403], ["inactive", 403], ["disabled", 401]]) {
      assert.equal((await call(name, method, { actor, query })).status, status, `${name} ${method} ${actor}`);
    }
  }
  assert.equal((await call("translate", "POST")).status, 401);
  assert.equal((await call("translate", "POST", { actor: "regular" })).status, 403);
  assert.equal((await call("translate", "POST", { actor: "ustaad", body: { text: "ಕನ್ನಡ", targetLang: "kn" } })).status, 200);
  assert.deepEqual(await (await call("is-admin", "GET", { actor: "inactive" })).json(), { isAdmin: false });
  assert.deepEqual(await (await call("is-admin", "GET", { actor: "superadmin" })).json(), { isAdmin: true });
  assert.deepEqual(storageWrites, []);
});

async function seedArticle(id, status, translations) {
  const ref = db.collection("articles").doc(id);
  await ref.set({ slug: id, category: "Fiqh", status, isFeatured: true, createdAt: new Date(), internalNote: "Private fixture metadata" });
  for (const [language, contents] of Object.entries(translations)) {
    await ref.collection("translations").doc(language).set({ language, ...contents });
  }
  return ref;
}

test("public website and mobile reads keep publication and locale visibility separate from editorial reads", fixtures, async () => {
  const published = await seedArticle("fixture-public", "published", {
    en: { title: "Hidden locale", content: "hidden text", visibility: false },
    kn: { title: "Public locale", content: "published text" },
  });
  await seedArticle("fixture-draft", "draft", { en: { title: "Hidden draft", content: "hidden draft text" } });
  const list = () => call("articles", "GET", { query: "?lang=en" });
  const reader = (route, slug) => call(route, "GET", { query: `?lang=en&slug=${slug}` });
  const publicList = await list();
  assert.equal(publicList.headers.get("cache-control"), "no-store");
  const { articles } = await publicList.json();
  assert.deepEqual(articles.map(({ title }) => title), ["Public locale"]);
  assert.equal(articles[0].internalNote, undefined);
  for (const name of ["articles/by-slug", "articles/mobile"]) {
    assert.equal((await reader(name, "fixture-draft")).status, 404);
    assert.doesNotMatch(await (await reader(name, "fixture-public")).text(), /Hidden locale|hidden text/);
  }
  const related = await (await call("articles/related", "GET", { query: "?category=Fiqh" })).text();
  assert.doesNotMatch(related, /Hidden locale|fixture-draft/);
  const editorial = await call("articles", "GET", { actor: "admin", query: "?manage=true&lang=en" });
  assert.match(editorial.headers.get("cache-control"), /private, no-store/);
  assert.match(await editorial.text(), /Hidden draft/);
  assert.match(await (await call("articles/by-id", "GET", { actor: "superadmin", query: "?id=fixture-draft" })).text(), /hidden draft text/);
  assert.match(await (await call("articles/translations/list", "GET", { actor: "admin", query: "?articleId=fixture-public" })).text(), /hidden text/);

  const like = (id) => call("articles/like", "POST", { body: { articleId: id, likeId: "fixture-reader" } });
  assert.equal((await like("fixture-public")).status, 200);
  assert.equal((await like("fixture-draft")).status, 404);
  assert.equal((await call("articles/view", "POST", { body: { articleId: "does-not-exist" } })).status, 404);
  assert.equal((await db.collection("articles").doc("does-not-exist").get()).exists, false);

  assert.equal((await call("articles/update-status", "POST", { actor: "admin", body: { articleId: published.id, status: "draft" } })).status, 200);
  assert.deepEqual((await (await list()).json()).articles, []);
  assert.equal((await reader("articles/mobile", published.id)).status, 404);
  assert.equal((await reader("articles/by-slug", published.id)).status, 404);
});

test("admins and superadmins can create articles, translate and manage ads and Calendar Issues", fixtures, async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url: new URL(url), options });
    return Response.json({ candidates: [{ content: { parts: [{ text: "Fixture translation" }] } }] });
  });
  const created = await call("articles/create", "POST", { actor: "admin", body: { category: "Fiqh" } });
  assert.equal(created.status, 200);
  const { id: articleId } = await created.json();
  assert.ok(articleId);
  const translated = await call("articles/translations/create", "POST", {
    actor: "superadmin", headers: { Origin: "https://untrusted.example.invalid" },
    body: { articleId, language: "en", title: "Fixture title", content: "Fixture content" },
  });
  assert.equal(translated.status, 200);
  assert.equal(requests.length, 2);
  assert.ok(requests.every(({ url, options }) => url.origin === "https://generativelanguage.googleapis.com" && options.redirect === "error"));
  assert.equal((await db.collection("articles").doc(articleId).collection("translations").doc("kn").get()).data().title, "Fixture translation");
  const cover = new FormData();
  cover.set("file", new Blob(["fixture"], { type: "image/jpeg" }), "fixture.jpg");
  cover.set("articleId", articleId);
  assert.equal((await call("articles/upload-image", "POST", { actor: "admin", body: cover })).status, 200);
  assert.ok(storageWrites.some((path) => path.startsWith(`articles/${articleId}/cover-`)));

  const advertisement = await call("ads", "POST", {
    actor: "admin", body: { title: "Fixture ad", imageUrl: "https://fixture.invalid/ad.jpg" },
  });
  assert.equal(advertisement.status, 200);
  const { id } = await advertisement.json();
  const adList = async (options) => (await (await call("ads", "GET", options)).json()).ads;
  assert.ok((await adList()).some((item) => item.id === id));
  assert.equal((await call("ads", "PATCH", { actor: "superadmin", body: { id, active: false } })).status, 200);
  assert.ok(!(await adList()).some((item) => item.id === id));
  assert.ok((await adList({ actor: "admin", query: "?manage=true" })).some((item) => item.id === id));

  const form = new FormData();
  for (const [key, value] of Object.entries({ hijriMonth: "1", hijriYear: "1449", gregorianLabel: "Fixture", calendarDate: "2027-06-06" })) form.set(key, value);
  form.set("image", new Blob(["fixture"], { type: "image/jpeg" }), "fixture.jpg");
  assert.equal((await call("calendar/upload", "POST", { actor: "admin", body: form })).status, 200);
  const snapshot = await db.collection("calendar_issues").get();
  const calendarId = snapshot.docs[0].id;
  const dua = new FormData();
  dua.set("calendarId", calendarId);
  dua.set("day", "2");
  dua.set("image", new Blob(["fixture"], { type: "image/jpeg" }), "dua.jpg");
  assert.equal((await call("calendar/dua", "POST", { actor: "superadmin", body: dua })).status, 200);
  assert.equal((await call("calendar/delete", "POST", { actor: "superadmin", body: { calendarId } })).status, 200);
});

test("the public OG image route refuses a stored cover on an untrusted origin", fixtures, async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (request) => {
    calls++;
    const url = new URL(request);
    assert.equal(url.origin, "https://app.fixture.invalid");
    assert.equal(url.pathname, "/api/articles/by-slug");
    return Response.json({ image: "https://untrusted.example.invalid/cover.jpg" });
  });
  assert.equal((await call("articles/og-image", "GET", { query: "?slug=fixture" })).status, 404);
  assert.equal(calls, 1);
});

function signedRequest(emailId, { valid = true, age = 0 } = {}) {
  const body = JSON.stringify({ type: "email.received", data: { email_id: emailId, from: mailbox } });
  const id = `msg_${emailId}`;
  const timestamp = Math.floor(Date.now() / 1000) - age;
  const signature = createHmac("sha256", valid ? signatureKey : Buffer.alloc(32, 45))
    .update(`${id}.${timestamp}.${body}`).digest("base64");
  return new Request("https://app.fixture.invalid/api/webhooks/resend", {
    method: "POST", body, headers: { "svix-id": id, "svix-timestamp": String(timestamp), "svix-signature": `v1,${signature}` },
  });
}

test("Resend verifies raw signatures and provider sender before recording a legacy reply once", fixtures, async (t) => {
  const legacy = db.collection("qna_submissions").doc("fixture-legacy");
  const workflow = db.collection("qna_submissions").doc("fixture-workflow");
  await legacy.set({ status: "approved" });
  await workflow.set({ status: "approved", workflowVersion: 2 });
  inbox.set("good", { from: `Ustaad <${mailbox.toUpperCase()}>`, subject: "Re: Al Ansar Weekly [fixture-legacy]", text: "Fixture answer\n\nOn Friday someone wrote: quote" });
  inbox.set("bad-sender", { from: "Unlisted <other@example.invalid>", subject: "Al Ansar Weekly [fixture-legacy]", text: "Untrusted answer" });
  inbox.set("workflow-email", { from: mailbox, subject: "Al Ansar Weekly [fixture-workflow]", text: "Wrong workflow" });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (request) => {
    const url = new URL(request);
    assert.equal(url.origin, "https://api.resend.com");
    const key = url.pathname.split("/").at(-1);
    calls.push(key);
    assert.ok(inbox.has(key));
    return Response.json(inbox.get(key));
  });
  const handler = routes["webhooks/resend"].POST;
  assert.equal((await handler(signedRequest("invalid", { valid: false }))).status, 401);
  assert.equal((await handler(signedRequest("old", { age: 3600 }))).status, 401);
  assert.deepEqual(calls, []);
  assert.equal((await handler(signedRequest("bad-sender"))).status, 403);
  assert.equal((await db.collection("email_webhook_events").doc("bad-sender").get()).exists, false);
  assert.match(await (await handler(signedRequest("workflow-email"))).text(), /account_workflow_submission/);
  assert.equal((await workflow.collection("responses").get()).size, 0);

  const accepted = await Promise.all([handler(signedRequest("good")), handler(signedRequest("good"))]);
  assert.ok(accepted.every(({ status }) => status === 200));
  assert.equal((await legacy.collection("responses").get()).size, 1);
  assert.equal((await legacy.collection("responses").doc("good").get()).data().answer, "Fixture answer");
  assert.equal((await legacy.get()).data().status, "answered_received");
  const beforeReplay = calls.length;
  assert.match(await (await handler(signedRequest("good"))).text(), /alreadyProcessed/);
  assert.equal(calls.length, beforeReplay);
});

test("public semantic search rechecks release state after warming its ranking cache", fixtures, async () => {
  const items = db.collection("qna_items");
  const publicId = "stage28-search-public";
  const withdrawnId = "stage28-search-withdrawn";
  const stagedId = "wq_stage28-search-staged";
  const question_en = "How to report an audit fixture?";
  await Promise.all([
    items.doc(publicId).set({ question_en, answer_en: "Available answer", embedding: [0.98, 0.2] }),
    items.doc(withdrawnId).set({ question_en, answer_en: "Withdrawn answer", embedding: [1, 0] }),
    items.doc(stagedId).set({ question_en, answer_en: "Private draft", embedding: [1, 0], submissionId: "stage28-search-staged" }),
    db.collection("qna_submissions").doc("stage28-search-staged").set({ status: "answer_submitted", workflowVersion: 2 }),
  ]);
  const search = async (body) => (await call("qa-search", "POST", { body })).json();
  const before = await search({ query: question_en });
  assert.ok(before.suggestions.some(({ id }) => id === withdrawnId));
  assert.ok(!before.suggestions.some(({ id }) => id === stagedId));
  await items.doc(withdrawnId).update({ status: "inactive" });
  const keyword = await search({ query: "audit" });
  assert.deepEqual(keyword.results.map(({ id }) => id), [publicId]);
  const suggestions = await search({ query: question_en });
  assert.deepEqual(suggestions.suggestions.map(({ id }) => id), [publicId]);
  const exact = await search({ query: question_en, selectedId: withdrawnId });
  assert.equal(exact.bestMatch.id, publicId);
  const ranked = await search({ query: "Where are release fixtures reviewed?", selectedId: publicId });
  assert.equal(ranked.bestMatch.id, publicId);
  assert.deepEqual(ranked.related, []);
  assert.doesNotMatch(JSON.stringify([keyword, suggestions, ranked]), /Private draft|Withdrawn answer/);
});

test("question submissions require signed archive searches and enforce an atomic account rolling limit", fixtures, async () => {
  const question = (index) => `Isolated submission fixture ${index} for account quota?`;
  const getReceipt = async (value) => {
    const result = await (await call("qa-search", "POST", { body: { query: value, lang: "en" } })).json();
    assert.equal(result.success, true);
    assert.equal(typeof result.searchReceipt, "string");
    return result.searchReceipt;
  };
  const submit = (value, requestId, actor = "regular", searchReceipt, lang = "en", answersInsufficient = true) => call("qna/user-submission", "POST", {
    actor,
    body: { question: value, lang, requestId, searchReceipt, answersInsufficient },
  });

  const unauthenticated = await call("qna/user-submission", "POST", {
    body: { question: question("anonymous"), name: "Guest", email: "guest@example.invalid", lang: "en", requestId: "fixture-anonymous-0001" },
  });
  assert.equal(unauthenticated.status, 401);

  const firstQuestion = question("first");
  const firstReceipt = await getReceipt(firstQuestion);
  const unconfirmed = await submit(firstQuestion, "fixture-unconfirmed-0001", "regular", firstReceipt, "en", false);
  assert.equal(unconfirmed.status, 400);
  assert.equal((await unconfirmed.json()).code, "insufficiency-confirmation-required");
  const missingProof = await submit(question("missing proof"), "fixture-missing-proof-0001");
  assert.equal(missingProof.status, 428);
  const mismatchedProof = await submit(question("changed text"), "fixture-mismatch-proof-0001", "regular", firstReceipt);
  assert.equal(mismatchedProof.status, 428);
  const expiredProof = await submit(question("expired"), "fixture-expired-proof-0001", "regular", createQnaSearchReceipt(question("expired"), Date.now() - 31 * 60 * 1000));
  assert.equal(expiredProof.status, 428);

  const firstRequestId = "fixture-valid-submission-0001";
  const first = await submit(firstQuestion, firstRequestId, "regular", firstReceipt);
  assert.equal(first.status, 200);
  const duplicate = await submit(firstQuestion, firstRequestId, "regular", firstReceipt);
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).duplicate, true);
  const reusedProof = await submit(firstQuestion, "fixture-reused-proof-0001", "regular", firstReceipt);
  assert.equal(reusedProof.status, 428);

  const concurrent = await Promise.all(["a", "b", "c", "d"].map(async (suffix) => {
    const value = question(`parallel-${suffix}`);
    return submit(value, `fixture-parallel-${suffix}-0001`, "regular", await getReceipt(value));
  }));
  assert.equal(concurrent.filter((response) => response.status === 200).length, 2);
  assert.equal(concurrent.filter((response) => response.status === 429).length, 2);
  const limitedBody = await concurrent.find((response) => response.status === 429).json();
  assert.equal(limitedBody.code, "submission-limit");
  assert.match(limitedBody.error, /3/);
  const kannadaQuestion = question("limit-kn");
  const localizedLimit = await submit(kannadaQuestion, "fixture-parallel-limit-kn-0001", "regular", await getReceipt(kannadaQuestion), "kn");
  assert.equal(localizedLimit.status, 429);
  assert.match((await localizedLimit.json()).error, /24 ಗಂಟೆಗಳಲ್ಲಿ/);
});

test("central authorization rejects an expired emulator ID token", fixtures, async () => {
  const [header, payload, signature] = tokens.admin.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url"));
  claims.exp = Math.floor(Date.now() / 1000) - 60;
  const expired = [header, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");
  const response = await call("qna/audit", "GET", { headers: { Authorization: `Bearer ${expired}` } });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, "session-ended");
});
