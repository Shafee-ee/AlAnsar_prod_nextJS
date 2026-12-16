import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "./firebaseAdmin.js";
import {
  DEVOTIONAL_COLLECTION,
  DEVOTIONAL_IMPORT_COLLECTION,
  DevotionalDatabaseError,
  createDevotionalDraft,
} from "./devotionalDatabase.js";
import { devotionalFingerprint } from "./devotionalValidation.js";
import { readDevotionalWorkbook } from "./devotionalWorkbook.js";

const IMPORT_ID = /^imp_[A-Za-z0-9_-]{8,127}$/;

function database(value) {
  return value || adminDB;
}

function normalized(value, lower = false) {
  const result = typeof value === "string" ? value.normalize("NFC").replace(/\s+/gu, " ").trim() : "";
  return lower ? result.toLocaleLowerCase("en-US") : result;
}

function potentialKey(entry) {
  return [entry.categoryId, normalized(entry.headingEn, true), normalized(entry.headingKn), normalized(entry.sourceReference)].join("\u001f");
}

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

async function existingEntries(db) {
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).get();
  return snapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() }));
}

function duplicateFor(row, existing, workbookRows) {
  const fingerprint = devotionalFingerprint(row.values);
  const exactExisting = existing.find((entry) => entry.sourceFingerprint === fingerprint || devotionalFingerprint(entry) === fingerprint);
  if (exactExisting) return {
    kind: "exact",
    message: "An existing devotional has the same normalized content. Exclude this row; bulk import never overwrites existing entries.",
    matches: [{ contentId: exactExisting.contentId, headingEn: exactExisting.headingEn, status: exactExisting.status }],
  };
  const exactWorkbook = workbookRows.find((candidate) => candidate.rowNumber !== row.rowNumber
    && devotionalFingerprint(candidate.values) === fingerprint);
  if (exactWorkbook) return {
    kind: "workbook_exact",
    message: `This row duplicates workbook row ${exactWorkbook.rowNumber}. Keep only one row.`,
    matches: [{ rowNumber: exactWorkbook.rowNumber }],
  };
  const key = potentialKey(row.values);
  const potentialExisting = existing.filter((entry) => potentialKey(entry) === key);
  if (potentialExisting.length) return {
    kind: "potential",
    message: "An existing entry has the same category, headings and source reference. Explicitly select this row to import it as a new draft.",
    matches: potentialExisting.slice(0, 5).map((entry) => ({ contentId: entry.contentId, headingEn: entry.headingEn, status: entry.status })),
  };
  const potentialWorkbook = workbookRows.find((candidate) => candidate.rowNumber !== row.rowNumber && potentialKey(candidate.values) === key);
  if (potentialWorkbook) return {
    kind: "workbook_potential",
    message: `This row may duplicate workbook row ${potentialWorkbook.rowNumber}. Explicitly select it only if both entries are intentional.`,
    matches: [{ rowNumber: potentialWorkbook.rowNumber }],
  };
  return null;
}

export async function previewDevotionalImport(buffer, dbValue = undefined) {
  const parsed = await readDevotionalWorkbook(buffer);
  if (!parsed.valid && !parsed.rows.length) return { ...parsed, summary: { total: 0, valid: 0, invalid: 0, duplicates: 0 } };
  const existing = await existingEntries(database(dbValue));
  const rows = parsed.rows.map((row) => ({
    ...row,
    duplicate: row.errors.length ? null : duplicateFor(row, existing, parsed.rows),
  }));
  const validRows = rows.filter((row) => row.errors.length === 0);
  const duplicates = validRows.filter((row) => row.duplicate);
  return {
    valid: parsed.errors.length === 0 && rows.every((row) => row.errors.length === 0),
    errors: parsed.errors,
    rows,
    summary: {
      total: rows.length,
      valid: validRows.length,
      invalid: rows.filter((row) => row.errors.length > 0).length,
      duplicates: duplicates.length,
      exactDuplicates: duplicates.filter((row) => ["exact", "workbook_exact"].includes(row.duplicate.kind)).length,
      potentialDuplicates: duplicates.filter((row) => ["potential", "workbook_potential"].includes(row.duplicate.kind)).length,
    },
  };
}

function selectedPlan(preview, selectedRows, allowPotentialRows) {
  if (!Array.isArray(selectedRows) || !Array.isArray(allowPotentialRows)) {
    throw new DevotionalDatabaseError("Selected import rows are required", 400, "IMPORT_SELECTION_REQUIRED");
  }
  const selected = new Set(selectedRows.filter(Number.isSafeInteger));
  const allowedPotential = new Set(allowPotentialRows.filter(Number.isSafeInteger));
  const chosen = preview.rows.filter((row) => selected.has(row.rowNumber));
  const invalid = chosen.filter((row) => row.errors.length);
  if (invalid.length) throw new DevotionalDatabaseError("Invalid rows cannot be imported", 422, "IMPORT_INVALID_ROWS", { rows: invalid.map((row) => row.rowNumber) });
  const exact = chosen.filter((row) => ["exact", "workbook_exact"].includes(row.duplicate?.kind));
  if (exact.length) throw new DevotionalDatabaseError("Exact duplicate rows cannot be imported", 409, "IMPORT_EXACT_DUPLICATE", { rows: exact.map((row) => row.rowNumber) });
  const potential = chosen.filter((row) => ["potential", "workbook_potential"].includes(row.duplicate?.kind));
  const unacknowledged = potential.filter((row) => !allowedPotential.has(row.rowNumber));
  if (unacknowledged.length) throw new DevotionalDatabaseError("Potential duplicates require explicit confirmation", 409, "IMPORT_DUPLICATE_CONFIRMATION_REQUIRED", { rows: unacknowledged.map((row) => row.rowNumber) });
  return chosen.map((row) => ({ rowNumber: row.rowNumber, values: row.values }));
}

async function startImport(db, importId, planDigest, fileDigest, actor) {
  const ref = db.collection(DEVOTIONAL_IMPORT_COLLECTION).doc(importId);
  let existing = null;
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) {
      existing = snapshot.data();
      if (existing.planDigest !== planDigest || existing.fileDigest !== fileDigest) {
        throw new DevotionalDatabaseError("This import ID was already used for a different workbook selection", 409, "IMPORT_ID_REUSED");
      }
      return;
    }
    transaction.create(ref, {
      importId,
      planDigest,
      fileDigest,
      state: "processing",
      actorUid: actor.uid,
      actorRole: actor.role,
      createdAt: FieldValue.serverTimestamp(),
      completedAt: null,
      results: [],
    });
  });
  return { ref, existing };
}

export async function commitDevotionalImport(buffer, { importId, selectedRows, allowPotentialRows, actor, dbValue = undefined } = {}) {
  if (typeof importId !== "string" || !IMPORT_ID.test(importId)) {
    throw new DevotionalDatabaseError("A valid import ID is required", 400, "INVALID_IMPORT_ID");
  }
  const preview = await previewDevotionalImport(buffer, dbValue);
  const db = database(dbValue);
  const fileDigest = createHash("sha256").update(buffer).digest("hex");
  const existingImport = await db.collection(DEVOTIONAL_IMPORT_COLLECTION).doc(importId).get();
  if (existingImport.exists && existingImport.data().state === "completed") {
    if (existingImport.data().fileDigest !== fileDigest) {
      throw new DevotionalDatabaseError("This import ID was already used for a different workbook", 409, "IMPORT_ID_REUSED");
    }
    return { ...existingImport.data().result, idempotent: true };
  }
  let selectionPreview = preview;
  if (existingImport.exists && existingImport.data().state === "processing") {
    const claims = await db.collection(DEVOTIONAL_IMPORT_COLLECTION).doc(importId).collection("rows").get();
    const importedRows = new Set(claims.docs.map((claim) => Number(claim.id)));
    selectionPreview = {
      ...preview,
      rows: preview.rows.map((row) => importedRows.has(row.rowNumber) ? { ...row, duplicate: null } : row),
    };
  }
  const plan = selectedPlan(selectionPreview, selectedRows, allowPotentialRows);
  if (!plan.length) throw new DevotionalDatabaseError("Select at least one valid row to import", 400, "IMPORT_EMPTY_SELECTION");
  const planDigest = digest(plan);
  const { ref, existing } = await startImport(db, importId, planDigest, fileDigest, actor);
  if (existing?.state === "completed") return { ...existing.result, idempotent: true };

  const results = [];
  for (const item of plan) {
    const result = await createDevotionalDraft(db, item.values, actor, { importId, importRow: item.rowNumber });
    results.push({ rowNumber: item.rowNumber, ...result, status: result.alreadyImported ? "already_imported" : "created" });
  }
  const result = {
    importId,
    state: "completed",
    total: results.length,
    created: results.filter((item) => item.status === "created").length,
    alreadyImported: results.filter((item) => item.status === "already_imported").length,
    results,
  };
  await ref.set({ state: "completed", completedAt: FieldValue.serverTimestamp(), result }, { merge: true });
  return result;
}

export { IMPORT_ID };
