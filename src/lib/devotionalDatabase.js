import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "./firebaseAdmin.js";
import { isDevotionalEditorRole } from "./roles.js";
import {
  DEVOTIONAL_SCHEMA_VERSION,
  DEVOTIONAL_STATUS,
  DEVOTIONAL_STATUSES,
  DEVOTIONAL_CONTENT_ID_PATTERN,
  createDevotionalContentId,
  createDevotionalRevisionId,
  devotionalFingerprint,
  sortDevotionalEntries,
  validateDevotionalEntry,
} from "./devotionalValidation.js";
import { DEVOTIONAL_CATEGORY_IDS, DEVOTIONAL_LEGACY_CATEGORY_IDS, canonicalDevotionalCategoryId, devotionalCategoryById, isKnownDevotionalCategoryId } from "./devotionalCategories.js";
import { BASE_DEVOTIONAL_TOPICS, DEVOTIONAL_TOPIC_COLLECTION } from "./devotionalTopics.js";
import { validateMoulidBlocks } from "./devotionalStructure.js";
import { clearStaleDevotionalRichTextCompanions, normalizeDevotionalRichContent } from "./richText.js";
import { sortDevotionalAdminEntries } from "./devotionalAdminOrdering.js";

export const DEVOTIONAL_COLLECTION = "devotionals";
export const DEVOTIONAL_CATEGORY_COLLECTION = "devotional_categories";
export const DEVOTIONAL_AUDIT_COLLECTION = "devotional_audit";
export const DEVOTIONAL_IMPORT_COLLECTION = "devotional_imports";
export const DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION = "devotional_external_source_records";

const EDITABLE_FIELDS = Object.freeze([
  "categoryId",
  "topicId",
  "topicLabelEn",
  "topicLabelKn",
  "headingEn",
  "headingKn",
  "textArabic",
  "textEnglish",
  "textKannada",
  "richTextArabic",
  "richTextEnglish",
  "richTextKannada",
  "moulidBlocks",
  "sourceReference",
  "displayOrder",
]);

const PAGE_SIZE_MIN = 1;
const PAGE_SIZE_MAX = 100;
export const DEVOTIONAL_SEARCH_SCOPE_MAX = 1000;

export class DevotionalDatabaseError extends Error {
  constructor(message, status = 400, code = "DEVOTIONAL_DATABASE_ERROR", details = undefined) {
    super(message);
    this.name = "DevotionalDatabaseError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function database(value) {
  return value || adminDB;
}

function assertActor(actor) {
  if (!actor || typeof actor.uid !== "string" || !actor.uid.trim()
    || typeof actor.role !== "string" || !isDevotionalEditorRole(actor.role)) {
    throw new DevotionalDatabaseError("An authorized devotional editor is required", 403, "ACTOR_REQUIRED");
  }
  return { uid: actor.uid, role: actor.role };
}

function assertContentId(contentId) {
  if (typeof contentId !== "string" || !/^dv_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contentId)) {
    throw new DevotionalDatabaseError("Invalid devotional content ID", 400, "INVALID_CONTENT_ID");
  }
}

function assertRevisionId(revisionId) {
  if (typeof revisionId !== "string" || !/^rev_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(revisionId)) {
    throw new DevotionalDatabaseError("Invalid expected revision reference", 400, "INVALID_REVISION");
  }
}

function assertCategoryId(categoryId) {
  if (categoryId !== undefined && (typeof categoryId !== "string" || !isKnownDevotionalCategoryId(categoryId))) {
    throw new DevotionalDatabaseError("Invalid devotional category", 400, "INVALID_CATEGORY");
  }
}

function assertStatus(status) {
  if (status !== undefined && !DEVOTIONAL_STATUSES.includes(status)) {
    throw new DevotionalDatabaseError("Invalid devotional status", 400, "INVALID_STATUS");
  }
}

function validationError(result) {
  return new DevotionalDatabaseError(
    "Invalid devotional content",
    400,
    "INVALID_CONTENT",
    { errors: result.errors, warnings: result.warnings },
  );
}

function normalizedRichContent(input) {
  try { return normalizeDevotionalRichContent(input); }
  catch (error) { throw new DevotionalDatabaseError(error.message || "Rich devotional content is invalid", 400, "INVALID_RICH_TEXT"); }
}

function entryContent(input) {
  const content = {
    categoryId: input?.categoryId,
    topicId: input?.topicId ?? null,
    topicLabelEn: input?.topicLabelEn ?? null,
    topicLabelKn: input?.topicLabelKn ?? null,
    headingEn: input?.headingEn,
    headingKn: input?.headingKn,
    textArabic: input?.textArabic,
    ...(Object.hasOwn(input || {}, "textEnglish") ? { textEnglish: input.textEnglish } : {}),
    ...(Object.hasOwn(input || {}, "textKannada") ? { textKannada: input.textKannada } : {}),
    ...(Object.hasOwn(input || {}, "richTextArabic") ? { richTextArabic: input.richTextArabic } : {}),
    ...(Object.hasOwn(input || {}, "richTextEnglish") ? { richTextEnglish: input.richTextEnglish } : {}),
    ...(Object.hasOwn(input || {}, "richTextKannada") ? { richTextKannada: input.richTextKannada } : {}),
    sourceReference: input?.sourceReference ?? null,
    displayOrder: input?.displayOrder,
  };
  if (Object.prototype.hasOwnProperty.call(input || {}, "moulidBlocks")) content.moulidBlocks = input.moulidBlocks;
  return content;
}

function revisionData({ revisionId, contentId, entry, actor, action, importId = null }) {
  return {
    revisionId,
    contentId,
    schemaVersion: DEVOTIONAL_SCHEMA_VERSION,
    categoryId: entry.categoryId,
    topicId: entry.topicId ?? null,
    topicLabelEn: entry.topicLabelEn ?? null,
    topicLabelKn: entry.topicLabelKn ?? null,
    sourceMetadata: entry.sourceMetadata ?? null,
    headingEn: entry.headingEn,
    headingKn: entry.headingKn,
    textArabic: entry.textArabic,
    ...(entry.textEnglish === undefined ? {} : { textEnglish: entry.textEnglish }),
    ...(entry.textKannada === undefined ? {} : { textKannada: entry.textKannada }),
    ...(entry.richTextArabic === undefined ? {} : { richTextArabic: entry.richTextArabic }),
    ...(entry.richTextEnglish === undefined ? {} : { richTextEnglish: entry.richTextEnglish }),
    ...(entry.richTextKannada === undefined ? {} : { richTextKannada: entry.richTextKannada }),
    ...(entry.moulidBlocks == null ? {} : { moulidBlocks: entry.moulidBlocks }),
    sourceReference: entry.sourceReference ?? null,
    displayOrder: entry.displayOrder,
    status: entry.status,
    contentRevision: revisionId,
    publishedRevision: entry.publishedRevision ?? null,
    sourceFingerprint: entry.sourceFingerprint,
    action,
    actorUid: actor.uid,
    actorRole: actor.role,
    importId,
    createdAt: FieldValue.serverTimestamp(),
  };
}

function auditData({ contentId, revisionId, actor, event, details = {} }) {
  return {
    actorUid: actor.uid,
    actorRole: actor.role,
    event,
    targetContentId: contentId,
    revisionId,
    details,
    createdAt: FieldValue.serverTimestamp(),
  };
}

function publicEntryData(entry) {
  return {
    contentId: entry.contentId,
    schemaVersion: entry.schemaVersion,
    categoryId: entry.categoryId,
    topicId: entry.topicId ?? null,
    topicLabelEn: entry.topicLabelEn ?? null,
    topicLabelKn: entry.topicLabelKn ?? null,
    sourceMetadata: entry.sourceMetadata ?? null,
    headingEn: entry.headingEn,
    headingKn: entry.headingKn,
    textArabic: entry.textArabic,
    ...(entry.textEnglish === undefined ? {} : { textEnglish: entry.textEnglish }),
    ...(entry.textKannada === undefined ? {} : { textKannada: entry.textKannada }),
    ...(entry.richTextArabic === undefined ? {} : { richTextArabic: entry.richTextArabic }),
    ...(entry.richTextEnglish === undefined ? {} : { richTextEnglish: entry.richTextEnglish }),
    ...(entry.richTextKannada === undefined ? {} : { richTextKannada: entry.richTextKannada }),
    ...(entry.moulidBlocks == null ? {} : { moulidBlocks: entry.moulidBlocks }),
    sourceReference: entry.sourceReference ?? null,
    displayOrder: entry.displayOrder,
    status: entry.status,
    contentRevision: entry.contentRevision,
    publishedRevision: entry.publishedRevision ?? null,
    sourceFingerprint: entry.sourceFingerprint,
    createdAt: entry.createdAt,
    createdBy: entry.createdBy,
    updatedAt: entry.updatedAt,
    updatedBy: entry.updatedBy,
    publishedAt: entry.publishedAt ?? null,
    publishedBy: entry.publishedBy ?? null,
    unpublishedAt: entry.unpublishedAt ?? null,
    unpublishedBy: entry.unpublishedBy ?? null,
    archivedAt: entry.archivedAt ?? null,
    lastImportId: entry.lastImportId ?? null,
  };
}

function readEntry(snapshot) {
  return snapshot.exists ? { id: snapshot.id, ...publicEntryData(snapshot.data()) } : null;
}

function pageSizeValue(pageSize) {
  const value = pageSize === undefined ? 25 : pageSize;
  if (!Number.isInteger(value) || value < PAGE_SIZE_MIN || value > PAGE_SIZE_MAX) {
    throw new DevotionalDatabaseError(`pageSize must be an integer between ${PAGE_SIZE_MIN} and ${PAGE_SIZE_MAX}`, 400, "INVALID_PAGE_SIZE");
  }
  return value;
}

function cursorValues(cursor) {
  if (cursor === undefined || cursor === null) return null;
  if (!cursor || typeof cursor.categoryId !== "string" || !isKnownDevotionalCategoryId(cursor.categoryId)
    || !Number.isInteger(cursor.displayOrder) || cursor.displayOrder < 1
    || typeof cursor.contentId !== "string") {
    throw new DevotionalDatabaseError("Invalid devotional page cursor", 400, "INVALID_CURSOR");
  }
  assertContentId(cursor.contentId);
  return [cursor.categoryId, cursor.displayOrder, cursor.contentId];
}

function noChanges(current, changes) {
  return EDITABLE_FIELDS.every((field) => {
    if (!Object.prototype.hasOwnProperty.call(changes, field)) return true;
    return Object.is(changes[field] ?? (field === "sourceReference" ? null : changes[field]), current[field] ?? (field === "sourceReference" ? null : current[field]));
  });
}

function assertEditableChanges(changes) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
    throw new DevotionalDatabaseError("Edit content must be an object", 400, "INVALID_EDIT");
  }
  const unknown = Object.keys(changes).filter((field) => !EDITABLE_FIELDS.includes(field));
  if (unknown.length) {
    throw new DevotionalDatabaseError("Only editable devotional fields may be changed", 400, "IMMUTABLE_FIELD", { fields: unknown });
  }
  assertCategoryId(changes.categoryId);
  for (const field of ["topicId", "topicLabelEn", "topicLabelKn"]) {
    if (Object.hasOwn(changes, field) && changes[field] !== null && typeof changes[field] !== "string") {
      throw new DevotionalDatabaseError(`${field} must be a string or null`, 400, "INVALID_TOPIC");
    }
  }
  assertStatus(changes.status);
  if (Object.prototype.hasOwnProperty.call(changes, "status")) {
    throw new DevotionalDatabaseError("Lifecycle status changes use a separate approved operation", 400, "STATUS_CHANGE_NOT_ALLOWED");
  }
}

export async function initializeDevotionalCategories(dbValue = undefined) {
  const db = database(dbValue);
  const refs = DEVOTIONAL_CATEGORY_IDS.map((id) => db.collection(DEVOTIONAL_CATEGORY_COLLECTION).doc(id));
  const topicRefs = BASE_DEVOTIONAL_TOPICS.map((topic) => db.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(topic.topicId));
  await db.runTransaction(async (transaction) => {
    const [snapshots, topicSnapshots] = await Promise.all([
      Promise.all(refs.map((ref) => transaction.get(ref))),
      Promise.all(topicRefs.map((ref) => transaction.get(ref))),
    ]);
    snapshots.forEach((snapshot, index) => {
      if (snapshot.exists) return;
      const category = devotionalCategoryById(DEVOTIONAL_CATEGORY_IDS[index]);
      transaction.create(refs[index], {
        categoryId: category.id,
        labelEn: category.labelEn,
        labelKn: category.labelKn,
        displayOrder: category.order,
        active: true,
        schemaVersion: DEVOTIONAL_SCHEMA_VERSION,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    topicSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists) return;
      const topic = BASE_DEVOTIONAL_TOPICS[index];
      transaction.create(topicRefs[index], {
        ...topic,
        topicId: topic.topicId,
        active: true,
        source: "editorial-default",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  });
  return { initialized: DEVOTIONAL_CATEGORY_IDS.length, topicsInitialized: BASE_DEVOTIONAL_TOPICS.length };
}

export async function createDevotionalDraft(dbValue, input, actorValue, { importId = null, importRow = null, externalSourceId = null, sourceMetadata = null, requestedContentId = null } = {}) {
  const db = database(dbValue);
  const actor = assertActor(actorValue);
  if (importId !== null && (typeof importId !== "string" || !/^imp_[A-Za-z0-9_-]{8,127}$/.test(importId))) {
    throw new DevotionalDatabaseError("Invalid import ID", 400, "INVALID_IMPORT_ID");
  }
  if (importRow !== null && (!Number.isSafeInteger(importRow) || importRow < 2 || !importId)) {
    throw new DevotionalDatabaseError("Invalid import row", 400, "INVALID_IMPORT_ROW");
  }
  if (requestedContentId !== null && (typeof requestedContentId !== "string" || !DEVOTIONAL_CONTENT_ID_PATTERN.test(requestedContentId))) {
    throw new DevotionalDatabaseError("Invalid content ID", 400, "INVALID_CONTENT_ID");
  }
  const contentId = requestedContentId || createDevotionalContentId();
  const revisionId = createDevotionalRevisionId();
  const base = normalizedRichContent(entryContent(input));
  if (DEVOTIONAL_LEGACY_CATEGORY_IDS.includes(base.categoryId)) {
    throw new DevotionalDatabaseError("Aurad is consolidated under Adkar for new entries", 400, "LEGACY_CATEGORY_WRITE_DISABLED");
  }
  const candidate = {
    ...base,
    contentId,
    schemaVersion: DEVOTIONAL_SCHEMA_VERSION,
    status: DEVOTIONAL_STATUS.DRAFT,
    contentRevision: revisionId,
    publishedRevision: null,
    sourceFingerprint: devotionalFingerprint(base),
  };
  const validation = validateDevotionalEntry(candidate, { requireIdentity: true, requireRevisions: true });
  if (!validation.valid) throw validationError(validation);

  const entryRef = db.collection(DEVOTIONAL_COLLECTION).doc(contentId);
  const revisionRef = entryRef.collection("revisions").doc(revisionId);
  const auditRef = db.collection(DEVOTIONAL_AUDIT_COLLECTION).doc();
  const importRowRef = importId && importRow ? db.collection(DEVOTIONAL_IMPORT_COLLECTION).doc(importId).collection("rows").doc(String(importRow)) : null;
  const externalSourceRef = externalSourceId ? db.collection(DEVOTIONAL_EXTERNAL_SOURCE_COLLECTION).doc(externalSourceId) : null;
  if (externalSourceId !== null && (typeof externalSourceId !== "string" || !/^(?:openazkar|masterv1|supplementv1)_[a-f0-9]{64}$/.test(externalSourceId))) throw new DevotionalDatabaseError("Invalid external source record ID", 400, "INVALID_EXTERNAL_SOURCE_ID");
  candidate.sourceMetadata = sourceMetadata;
  const revision = revisionData({ revisionId, contentId, entry: candidate, actor, action: "created" });

  let result = null;
  await db.runTransaction(async (transaction) => {
    const previousEntry = await transaction.get(entryRef);
    if (previousEntry.exists) {
      const previousMetadata = previousEntry.data().sourceMetadata;
      if (sourceMetadata?.source === "pdf-import"
        && previousMetadata?.source === "pdf-import"
        && previousMetadata.sourceId === sourceMetadata.sourceId
        && previousMetadata.itemId === sourceMetadata.itemId) {
        if (previousEntry.data().sourceFingerprint === candidate.sourceFingerprint) {
          result = { alreadyImported: true, contentId, revisionId: previousEntry.data().contentRevision };
          return;
        }
        throw new DevotionalDatabaseError("A draft for this PDF selection already exists with different edits. Open that draft from the library to continue editing.", 409, "PDF_IMPORT_ITEM_ALREADY_SAVED");
      }
      throw new DevotionalDatabaseError("This devotional content ID is already in use", 409, "CONTENT_ID_CONFLICT");
    }
    if (importRowRef) {
      const previous = await transaction.get(importRowRef);
      if (previous.exists) {
        result = { alreadyImported: true, contentId: previous.data().contentId, revisionId: previous.data().revisionId };
        return;
      }
    }
    if (externalSourceRef) {
      const previous = await transaction.get(externalSourceRef);
      if (previous.exists) { result = { alreadyImported: true, deleted: previous.data().deleted === true, contentId: previous.data().contentId }; return; }
    }
    transaction.create(entryRef, {
      ...candidate,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
      publishedAt: null,
      publishedBy: null,
      unpublishedAt: null,
      unpublishedBy: null,
      lastImportId: importId,
    });
    transaction.create(revisionRef, revision);
    transaction.create(auditRef, auditData({
      contentId,
      revisionId,
      actor,
      event: "devotional_created",
      details: { status: DEVOTIONAL_STATUS.DRAFT, ...(importRow ? { importId, importRow } : {}) },
    }));
    if (importRowRef) transaction.create(importRowRef, {
      importId,
      rowNumber: importRow,
      contentId,
      revisionId,
      createdAt: FieldValue.serverTimestamp(),
    });
    if (externalSourceRef) transaction.create(externalSourceRef, {
      externalSourceId,
      source: sourceMetadata?.source || "open-azkar",
      sourceRecordId: sourceMetadata?.sourceRecordId ?? null,
      contentId,
      importedRevision: revisionId,
      deleted: false,
      importedAt: FieldValue.serverTimestamp(),
    });
  });

  return result || { contentId, revisionId };
}

export async function getDevotionalEntry(dbValue, contentId) {
  const db = database(dbValue);
  assertContentId(contentId);
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).doc(contentId).get();
  if (!snapshot.exists) throw new DevotionalDatabaseError("Devotional entry not found", 404, "NOT_FOUND");
  return readEntry(snapshot);
}

export async function listDevotionalEntries(dbValue, {
  categoryId,
  topicId,
  status,
  search,
  pageSize = 25,
  startAfter,
  adminOrdering = false,
} = {}) {
  const db = database(dbValue);
  assertCategoryId(categoryId);
  if (topicId !== undefined && (typeof topicId !== "string" || !/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(topicId))) {
    throw new DevotionalDatabaseError("Invalid devotional topic", 400, "INVALID_TOPIC");
  }
  assertStatus(status);
  const limit = pageSizeValue(pageSize);
  let cursor;
  if (adminOrdering && startAfter != null) {
    if (!startAfter || typeof startAfter.contentId !== "string") {
      throw new DevotionalDatabaseError("Invalid devotional page cursor", 400, "INVALID_CURSOR");
    }
    assertContentId(startAfter.contentId);
    cursor = [null, null, startAfter.contentId];
  } else cursor = cursorValues(startAfter);
  const searchTerm = typeof search === "string" ? search.trim() : "";
  if (search !== undefined && typeof search !== "string") {
    throw new DevotionalDatabaseError("Search must be a string", 400, "INVALID_SEARCH");
  }
  if (searchTerm.length > 80) {
    throw new DevotionalDatabaseError("Search must be 80 characters or fewer", 400, "INVALID_SEARCH");
  }
  if (adminOrdering) {
    // Admin chronology is separate from public editorial display order. Fetch
    // the filtered set before slicing so timestamp ordering stays stable across
    // pages, including legacy categories and records without lifecycle dates.
    let scopedDocs;
    if (topicId) {
      const topicSnapshot = await db.collection(DEVOTIONAL_COLLECTION).where("topicId", "==", topicId).get();
      scopedDocs = topicSnapshot.docs;
    } else if (categoryId === "adkar") {
      const snapshots = await Promise.all(["adkar", ...DEVOTIONAL_LEGACY_CATEGORY_IDS].map(async (storedCategoryId) => {
        let query = db.collection(DEVOTIONAL_COLLECTION).where("categoryId", "==", storedCategoryId);
        if (status) query = query.where("status", "==", status);
        return query.get();
      }));
      scopedDocs = snapshots.flatMap((snapshot) => snapshot.docs);
    } else {
      let query = db.collection(DEVOTIONAL_COLLECTION);
      if (categoryId) query = query.where("categoryId", "==", categoryId);
      if (status) query = query.where("status", "==", status);
      const snapshot = await query.get();
      scopedDocs = snapshot.docs;
    }
    let matches = scopedDocs.map(readEntry).filter((entry) =>
      (!categoryId || canonicalDevotionalCategoryId(entry.categoryId) === canonicalDevotionalCategoryId(categoryId))
      && (!topicId || entry.topicId === topicId)
      && (!status || entry.status === status));
    if (searchTerm && matches.length > DEVOTIONAL_SEARCH_SCOPE_MAX) {
      throw new DevotionalDatabaseError(
        "The selected devotional search scope is too large; narrow the category or status filter",
        413,
        "SEARCH_SCOPE_TOO_LARGE",
        { scopeLimit: DEVOTIONAL_SEARCH_SCOPE_MAX },
      );
    }
    if (searchTerm) {
      const normalizedSearch = searchTerm.toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
      matches = matches.filter((entry) => [entry.headingEn, entry.headingKn].some((heading) =>
        typeof heading === "string" && heading.toLocaleLowerCase("en-US").replace(/\s+/gu, " ").includes(normalizedSearch)));
    }
    matches = sortDevotionalAdminEntries(matches);
    const cursorIndex = cursor ? matches.findIndex((entry) => entry.contentId === cursor[2]) : -1;
    if (cursor && cursorIndex < 0) throw new DevotionalDatabaseError("Admin page cursor is not in the selected result set", 400, "INVALID_CURSOR");
    const startIndex = cursor ? cursorIndex + 1 : 0;
    const entries = matches.slice(startIndex, startIndex + limit);
    const last = entries.at(-1);
    return {
      entries,
      nextCursor: startIndex + limit < matches.length && last ? {
        categoryId: last.categoryId,
        displayOrder: last.displayOrder,
        contentId: last.contentId,
      } : null,
      search: searchTerm ? { scopeReadLimit: DEVOTIONAL_SEARCH_SCOPE_MAX, scopeCount: scopedDocs.length } : null,
    };
  }
  if (topicId) {
    // Fetch the complete topic match set first; category/status/search and the
    // page boundary are applied afterward so entries cannot disappear on later pages.
    const topicSnapshot = await db.collection(DEVOTIONAL_COLLECTION).where("topicId", "==", topicId).get();
    let matches = topicSnapshot.docs.map(readEntry)
      .filter((entry) => (!categoryId || canonicalDevotionalCategoryId(entry.categoryId) === canonicalDevotionalCategoryId(categoryId)) && (!status || entry.status === status));
    if (searchTerm && matches.length > DEVOTIONAL_SEARCH_SCOPE_MAX) {
      throw new DevotionalDatabaseError(
        "The selected devotional search scope is too large; narrow the category or status filter",
        413,
        "SEARCH_SCOPE_TOO_LARGE",
        { scopeLimit: DEVOTIONAL_SEARCH_SCOPE_MAX },
      );
    }
    if (searchTerm) {
      const normalizedSearch = searchTerm.toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
      matches = matches.filter((entry) => [entry.headingEn, entry.headingKn]
        .some((heading) => typeof heading === "string"
          && heading.toLocaleLowerCase("en-US").replace(/\s+/gu, " ").includes(normalizedSearch)));
    }
    matches.sort((left, right) => {
      const order = sortDevotionalEntries([left, right]);
      return order[0] === left ? -1 : 1;
    });
    const cursorIndex = cursor
      ? matches.findIndex((entry) => entry.categoryId === startAfter.categoryId
        && entry.displayOrder === startAfter.displayOrder
        && entry.contentId === startAfter.contentId)
      : -1;
    if (cursor && cursorIndex < 0) {
      throw new DevotionalDatabaseError("Topic page cursor is not in the selected result set", 400, "INVALID_CURSOR");
    }
    const startIndex = cursor ? cursorIndex + 1 : 0;
    const page = matches.slice(startIndex, startIndex + limit);
    const last = page.at(-1);
    return {
      entries: page,
      nextCursor: startIndex + limit < matches.length && last ? {
        categoryId: last.categoryId,
        displayOrder: last.displayOrder,
        contentId: last.contentId,
      } : null,
      search: searchTerm ? { scopeReadLimit: DEVOTIONAL_SEARCH_SCOPE_MAX, scopeCount: topicSnapshot.size } : null,
    };
  }
  if (categoryId === "adkar") {
    const snapshots = await Promise.all(["adkar", ...DEVOTIONAL_LEGACY_CATEGORY_IDS].map(async (storedCategoryId) => {
      let query = db.collection(DEVOTIONAL_COLLECTION).where("categoryId", "==", storedCategoryId);
      if (status) query = query.where("status", "==", status);
      return query.get();
    }));
    const scoped = snapshots.flatMap((snapshot) => snapshot.docs.map(readEntry));
    if (searchTerm && scoped.length > DEVOTIONAL_SEARCH_SCOPE_MAX) {
      throw new DevotionalDatabaseError("The selected devotional search scope is too large; narrow the category or status filter", 413, "SEARCH_SCOPE_TOO_LARGE", { scopeLimit: DEVOTIONAL_SEARCH_SCOPE_MAX });
    }
    const normalizedSearch = searchTerm.toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
    const matches = scoped.filter((entry) => !searchTerm || [entry.headingEn, entry.headingKn].some((heading) => typeof heading === "string" && heading.toLocaleLowerCase("en-US").replace(/\s+/gu, " ").includes(normalizedSearch)))
      .sort((left, right) => sortDevotionalEntries([left, right])[0] === left ? -1 : 1);
    const cursorIndex = cursor ? matches.findIndex((entry) => entry.categoryId === cursor.categoryId && entry.displayOrder === cursor.displayOrder && entry.contentId === cursor.contentId) : -1;
    if (cursor && cursorIndex < 0) throw new DevotionalDatabaseError("Category page cursor is not in the selected result set", 400, "INVALID_CURSOR");
    const startIndex = cursor ? cursorIndex + 1 : 0;
    const entries = matches.slice(startIndex, startIndex + limit);
    const last = entries.at(-1);
    return {
      entries,
      nextCursor: startIndex + limit < matches.length && last ? { categoryId: last.categoryId, displayOrder: last.displayOrder, contentId: last.contentId } : null,
      search: searchTerm ? { scopeReadLimit: DEVOTIONAL_SEARCH_SCOPE_MAX, scopeCount: scoped.length } : null,
    };
  }
  let query = db.collection(DEVOTIONAL_COLLECTION);
  if (categoryId) query = query.where("categoryId", "==", categoryId);
  if (status) query = query.where("status", "==", status);

  if (searchTerm) {
    const scoped = await query.limit(DEVOTIONAL_SEARCH_SCOPE_MAX + 1).get();
    if (scoped.docs.length > DEVOTIONAL_SEARCH_SCOPE_MAX) {
      throw new DevotionalDatabaseError(
        "The selected devotional search scope is too large; narrow the category or status filter",
        413,
        "SEARCH_SCOPE_TOO_LARGE",
        { scopeLimit: DEVOTIONAL_SEARCH_SCOPE_MAX },
      );
    }
    const normalizedSearch = searchTerm.toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
    const matches = scoped.docs
      .map(readEntry)
      .filter((entry) => [entry.headingEn, entry.headingKn]
        .some((heading) => typeof heading === "string"
          && heading.toLocaleLowerCase("en-US").replace(/\s+/gu, " ").includes(normalizedSearch)))
      .sort((left, right) => {
        const order = sortDevotionalEntries([left, right]);
        return order[0] === left ? -1 : 1;
      });
    const cursorIndex = cursor
      ? matches.findIndex((entry) => entry.categoryId === startAfter.categoryId
        && entry.displayOrder === startAfter.displayOrder
        && entry.contentId === startAfter.contentId)
      : -1;
    if (cursor && cursorIndex < 0) {
      throw new DevotionalDatabaseError("Search page cursor is not in the selected result set", 400, "INVALID_CURSOR");
    }
    const startIndex = cursor ? cursorIndex + 1 : 0;
    const page = matches.slice(startIndex, startIndex + limit);
    const last = page.at(-1);
    return {
      entries: page,
      nextCursor: startIndex + limit < matches.length && last ? {
        categoryId: last.categoryId,
        displayOrder: last.displayOrder,
        contentId: last.contentId,
      } : null,
      search: {
        scopeReadLimit: DEVOTIONAL_SEARCH_SCOPE_MAX,
        scopeCount: scoped.docs.length,
      },
    };
  }

  query = query.orderBy("categoryId", "asc")
    .orderBy("displayOrder", "asc")
    .orderBy("contentId", "asc")
    .limit(limit + 1);
  if (cursor) query = query.startAfter(...cursor);

  const snapshot = await query.get();
  const hasMore = snapshot.docs.length > limit;
  const docs = snapshot.docs.slice(0, limit).map(readEntry);
  const entries = sortDevotionalEntries(docs);
  const last = entries.at(-1);
  return {
    entries,
    nextCursor: hasMore && last ? {
      categoryId: last.categoryId,
      displayOrder: last.displayOrder,
      contentId: last.contentId,
    } : null,
    search: null,
  };
}

export async function updateDevotionalEntry(dbValue, contentId, changes, {
  actor: actorValue,
  expectedContentRevision,
} = {}) {
  const db = database(dbValue);
  const actor = assertActor(actorValue);
  assertContentId(contentId);
  assertRevisionId(expectedContentRevision);
  const normalizedChanges = normalizedRichContent(changes);
  assertEditableChanges(normalizedChanges);
  const newRevisionId = createDevotionalRevisionId();
  const entryRef = db.collection(DEVOTIONAL_COLLECTION).doc(contentId);
  const auditRef = db.collection(DEVOTIONAL_AUDIT_COLLECTION).doc();
  let result;

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(entryRef);
    if (!snapshot.exists) throw new DevotionalDatabaseError("Devotional entry not found", 404, "NOT_FOUND");
    const current = snapshot.data();
    const currentValidation = validateDevotionalEntry(current, { requireIdentity: true, requireRevisions: true });
    if (!currentValidation.valid) throw new DevotionalDatabaseError("Stored devotional entry is invalid", 500, "STORED_CONTENT_INVALID", { errors: currentValidation.errors });
    if (current.contentRevision !== expectedContentRevision) {
      throw new DevotionalDatabaseError("Devotional entry changed; refresh before editing", 409, "STALE_REVISION", {
        expectedContentRevision,
        actualContentRevision: current.contentRevision,
      });
    }
    const effectiveChanges = clearStaleDevotionalRichTextCompanions(current, normalizedChanges);
    if (noChanges(current, effectiveChanges)) {
      result = { unchanged: true, entry: readEntry(snapshot) };
      return;
    }

    const next = {
      ...current,
      ...Object.fromEntries(EDITABLE_FIELDS
        .filter((field) => Object.prototype.hasOwnProperty.call(effectiveChanges, field))
        .map((field) => [field, effectiveChanges[field] === undefined && field === "sourceReference" ? null : effectiveChanges[field]])),
      contentId,
      contentRevision: newRevisionId,
      publishedRevision: current.publishedRevision ?? null,
      sourceFingerprint: devotionalFingerprint({ ...current, ...effectiveChanges }),
    };
    const validation = validateDevotionalEntry(next, { requireIdentity: true, requireRevisions: true });
    if (!validation.valid) throw validationError(validation);

    transaction.update(entryRef, {
      ...Object.fromEntries(EDITABLE_FIELDS
        .filter((field) => Object.prototype.hasOwnProperty.call(effectiveChanges, field))
        .map((field) => [field, effectiveChanges[field] === undefined && field === "sourceReference" ? null : effectiveChanges[field]])),
      contentRevision: newRevisionId,
      sourceFingerprint: next.sourceFingerprint,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    });
    transaction.create(entryRef.collection("revisions").doc(newRevisionId), revisionData({
      revisionId: newRevisionId,
      contentId,
      entry: next,
      actor,
      action: "edited",
    }));
    transaction.create(auditRef, auditData({
      contentId,
      revisionId: newRevisionId,
      actor,
      event: "devotional_edited",
      details: {
        previousRevision: current.contentRevision,
        publishedRevision: current.publishedRevision ?? null,
        changedFields: EDITABLE_FIELDS.filter((field) => Object.prototype.hasOwnProperty.call(effectiveChanges, field)),
      },
    }));
    result = { unchanged: false, contentId, revisionId: newRevisionId };
  });

  if (result?.unchanged) return result;
  return { ...result, entry: await getDevotionalEntry(db, contentId) };
}

export async function suggestNextDevotionalDisplayOrder(dbValue, categoryId) {
  const db = database(dbValue);
  assertCategoryId(categoryId);
  if (!categoryId) throw new DevotionalDatabaseError("A devotional category is required", 400, "INVALID_CATEGORY");
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).where("categoryId", "==", categoryId).get();
  const maximum = snapshot.docs.reduce((value, document) => {
    const order = document.data()?.displayOrder;
    return Number.isInteger(order) && order > value ? order : value;
  }, 0);
  return maximum + 1;
}

export async function listDevotionalRevisions(dbValue, contentId, { pageSize = 25, startAfter } = {}) {
  const db = database(dbValue);
  assertContentId(contentId);
  const limit = pageSizeValue(pageSize);
  if (startAfter !== undefined && (typeof startAfter !== "string" || !startAfter.startsWith("rev_"))) {
    throw new DevotionalDatabaseError("Invalid revision page cursor", 400, "INVALID_CURSOR");
  }
  const entryRef = db.collection(DEVOTIONAL_COLLECTION).doc(contentId);
  let query = entryRef.collection("revisions")
    .orderBy("createdAt", "desc")
    .orderBy("revisionId", "desc")
    .limit(limit + 1);
  if (startAfter) {
    assertRevisionId(startAfter);
    const cursor = await entryRef.collection("revisions").doc(startAfter).get();
    if (!cursor.exists) throw new DevotionalDatabaseError("Revision cursor not found", 400, "INVALID_CURSOR");
    query = query.startAfter(cursor);
  }
  const snapshot = await query.get();
  const hasMore = snapshot.docs.length > limit;
  const revisions = snapshot.docs.slice(0, limit).map((doc) => ({ id: doc.id, ...doc.data() }));
  return {
    revisions,
    nextCursor: hasMore ? revisions.at(-1)?.revisionId ?? null : null,
  };
}
