import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from "firebase/firestore";

const projectId = "demo-stage4e";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(firestoreHost && /^127\.0\.0\.1:\d+$/.test(firestoreHost)
  && process.env.GCLOUD_PROJECT === projectId);
const options = { skip: !emulator };
let app;
let db;

before(() => {
  if (!emulator) return;
  const [host, port] = firestoreHost.split(":");
  app = initializeApp({ apiKey: "stage4e-rule-test", authDomain: "demo.invalid", projectId }, "stage4e-rules");
  db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port));
});

after(async () => {
  if (app) await deleteApp(app);
});

test("client reads and writes are denied for every devotional collection path", options, async () => {
  const paths = [
    ["devotional_categories", "jalsa"],
    ["devotionals", "dv_security-test"],
    ["devotionals/dv_security-test/revisions", "rev_security-test"],
    ["devotional_imports", "import_security-test"],
    ["devotional_imports/import_security-test/rows", "row_security-test"],
    ["devotional_publication_releases", "release_security-test"],
    ["devotional_publication_releases/release_security-test/items", "dv_security-test"],
    ["devotional_audit", "audit_security-test"],
    ["devotional_catalog", "current"],
    ["devotional_catalog", "state"],
    ["devotional_publication_operations", "operation_security-test"],
  ];

  for (const [collectionPath, documentId] of paths) {
    const reference = doc(db, collectionPath, documentId);
    await assert.rejects(() => getDoc(reference), /permission-denied/);
    await assert.rejects(() => setDoc(reference, { attempted: true }), /permission-denied/);
  }
});
