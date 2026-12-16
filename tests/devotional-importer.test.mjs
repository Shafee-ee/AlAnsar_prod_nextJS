import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { generateKeyPairSync } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { makeDevotionalTemplate, readDevotionalWorkbook } from "../src/lib/devotionalWorkbook.js";
import { devotionalFingerprint } from "../src/lib/devotionalValidation.js";

const projectId = "demo-stage5b";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const emulator = Boolean(firestoreHost && /^127\.0\.0\.1:\d+$/.test(firestoreHost) && process.env.GCLOUD_PROJECT === projectId);
const options = { skip: !emulator };
let app;
let db;
let importer;

before(async () => {
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = JSON.stringify({
      project_id: projectId,
      client_email: "stage6@demo.invalid",
      private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
    });
  }
  importer = await import("../src/lib/devotionalImporter.js");
  if (emulator) {
    app = initializeApp({ projectId }, "stage6-importer");
    db = getFirestore(app);
  }
});

beforeEach(async () => {
  if (!emulator) return;
  const response = await fetch(`http://${firestoreHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.equal(response.ok, true);
});

after(async () => {
  await db?.terminate();
  if (app) await deleteApp(app);
});

async function workbook(rows, header = undefined) {
  const book = makeDevotionalTemplate({ maxRows: 3 });
  const sheet = book.getWorksheet("Devotional Entries");
  if (header) header.forEach((value, index) => { sheet.getCell(1, index + 1).value = value; });
  rows.forEach((row) => sheet.addRow(row));
  return book.xlsx.writeBuffer();
}

function row(overrides = {}) {
  return [
    overrides.category ?? "Jalsa",
    overrides.headingEn ?? "Morning remembrance",
    overrides.headingKn ?? "ಬೆಳಗಿನ ನೆನಪು",
    overrides.textArabic ?? "  اللَّهُمَّ\r\nرَبِّ اغْفِرْ لِي  ",
    overrides.displayOrder ?? 1,
    overrides.sourceReference ?? "Approved manuscript",
  ];
}

test("reads the template structure and preserves Arabic whitespace and line breaks", async () => {
  const parsed = await readDevotionalWorkbook(await workbook([row()]));
  assert.equal(parsed.valid, true);
  assert.equal(parsed.rows[0].values.textArabic, "  اللَّهُمَّ\nرَبِّ اغْفِرْ لِي  ");
  assert.equal(parsed.rows[0].values.headingKn, "ಬೆಳಗಿನ ನೆನಪು");
});

test("reports row-specific required, category and display-order errors", async () => {
  const parsed = await readDevotionalWorkbook(await workbook([row({ category: "Quran", headingEn: "", displayOrder: 0 })]));
  assert.equal(parsed.valid, false);
  assert.deepEqual(parsed.rows[0].errors.map(({ field }) => field), ["headingEn", "category", "displayOrder", "entry", "entry", "entry"]);
  assert.ok(parsed.rows[0].errors.some(({ message }) => message.includes("Unsupported category")));
});

test("rejects a workbook with missing or renamed required headers", async () => {
  const parsed = await readDevotionalWorkbook(await workbook([], ["Category", "Wrong heading", "Heading Kannada", "Dua Arabic", "Display Order", "Source Reference"]));
  assert.equal(parsed.valid, false);
  assert.ok(parsed.errors.some(({ message }) => message.includes("Heading English")));
});

test("preview identifies exact and potential duplicates without mutating the database", async () => {
  const existing = { categoryId: "jalsa", headingEn: "Morning remembrance", headingKn: "ಬೆಳಗಿನ ನೆನಪು", textArabic: "اللَّهُمَّ", displayOrder: 1, sourceReference: "Approved manuscript", status: "draft", contentId: "dv_00000000-0000-4000-8000-000000000001", sourceFingerprint: null };
  existing.sourceFingerprint = devotionalFingerprint(existing);
  const fakeDb = { collection: () => ({ get: async () => ({ docs: [{ id: existing.contentId, data: () => existing }] }) }) };
  const result = await importer.previewDevotionalImport(await workbook([row({ textArabic: "اللَّهُمَّ" }), row({ displayOrder: 2 })]), fakeDb);
  assert.equal(result.summary.exactDuplicates, 1);
  assert.equal(result.summary.potentialDuplicates, 1);
  assert.equal((await fakeDb.collection("devotionals").get()).docs.length, 1);
});

test("confirmed rows become drafts, preserve exact text and retry idempotently", options, async () => {
  const buffer = await workbook([row()]);
  const preview = await importer.previewDevotionalImport(buffer, db);
  const rowNumber = preview.rows[0].rowNumber;
  const first = await importer.commitDevotionalImport(buffer, {
    importId: "imp_stage6-idempotent",
    selectedRows: [rowNumber],
    allowPotentialRows: [],
    actor: { uid: "stage6-admin", role: "admin" },
    dbValue: db,
  });
  assert.equal(first.created, 1);
  assert.equal(preview.rows[0].values.textArabic, "  اللَّهُمَّ\nرَبِّ اغْفِرْ لِي  ");
  const second = await importer.commitDevotionalImport(buffer, {
    importId: "imp_stage6-idempotent",
    selectedRows: [rowNumber],
    allowPotentialRows: [],
    actor: { uid: "stage6-admin", role: "admin" },
    dbValue: db,
  });
  assert.equal(second.idempotent, true);
  assert.equal((await db.collection("devotionals").get()).size, 1);
  assert.equal((await db.collection("devotional_audit").get()).size, 1);
  const entry = (await db.collection("devotionals").get()).docs[0].data();
  assert.equal(entry.status, "draft");
  assert.equal(entry.textArabic, "  اللَّهُمَّ\nرَبِّ اغْفِرْ لِي  ");
});
