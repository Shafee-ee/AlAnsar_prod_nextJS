import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { deliverQnaEmail, QNA_EMAIL_MAX_ATTEMPTS } from "../src/lib/qnaEmailDelivery.js";

const projectId = "demo-stage48";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(firestoreHost);
const options = { skip: !emulator };
let app;
let db;

before(() => {
  if (!emulator) return;
  assert.match(firestoreHost, /^127\.0\.0\.1:\d+$/);
  assert.equal(process.env.GCLOUD_PROJECT, projectId);
  app = initializeApp({ projectId });
  db = getFirestore(app);
});

after(async () => {
  await db?.terminate();
  if (app) await deleteApp(app);
});

test("Q&A email delivery retries once, deduplicates concurrent claims and records success", options, async () => {
  let now = 1_000_000;
  let calls = 0;
  const send = async () => {
    calls += 1;
    if (calls === 1) throw new Error("fixture provider unavailable");
  };
  assert.equal(await deliverQnaEmail({ db, submissionId: "email-retry", kind: "answer-published", send, now: () => now }), "retry");
  now += 60_001;
  const results = await Promise.all([
    deliverQnaEmail({ db, submissionId: "email-retry", kind: "answer-published", send, now: () => now }),
    deliverQnaEmail({ db, submissionId: "email-retry", kind: "answer-published", send, now: () => now }),
  ]);
  assert.equal(results.filter((result) => result === "delivered").length, 1);
  assert.equal(calls, 2);
  assert.equal(await deliverQnaEmail({ db, submissionId: "email-retry", kind: "answer-published", send, now: () => now }), "skipped");
  const record = (await db.collection("qna_email_deliveries").where("submissionId", "==", "email-retry").get()).docs[0].data();
  assert.deepEqual({ status: record.status, attempts: record.attempts }, { status: "delivered", attempts: 2 });
});

test("Q&A email retry exhaustion is bounded", options, async () => {
  let now = 2_000_000;
  let calls = 0;
  const send = async () => { calls += 1; throw new Error("fixture permanent failure"); };
  for (let attempt = 0; attempt < QNA_EMAIL_MAX_ATTEMPTS; attempt += 1) {
    assert.equal(await deliverQnaEmail({ db, submissionId: "email-exhausted", kind: "status:rejected", send, now: () => now }), attempt + 1 === QNA_EMAIL_MAX_ATTEMPTS ? "failed" : "retry");
    now += 15 * 60_001;
  }
  assert.equal(calls, QNA_EMAIL_MAX_ATTEMPTS);
  assert.equal(await deliverQnaEmail({ db, submissionId: "email-exhausted", kind: "status:rejected", send, now: () => now }), "skipped");
});
