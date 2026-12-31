import { createHash, randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDB } from "./firebaseAdmin.js";
import { isDevotionalEditorRole, ROLE } from "./roles.js";
import {
  DEVOTIONAL_SCHEMA_VERSION,
  DEVOTIONAL_STATUS,
  devotionalFingerprint,
  sortDevotionalEntries,
  validateDevotionalEntry,
  validateLifecycleTransition,
} from "./devotionalValidation.js";
import { devotionalPublicationTargetStatus } from "./devotionalPublicationStatus.js";
import { DEVOTIONAL_CATEGORIES, DEVOTIONAL_CATEGORY_IDS, canonicalDevotionalCategoryId, devotionalCategoryById } from "./devotionalCategories.js";
import { topicsUsedByPublishedItems } from "./devotionalReleaseTopicFilter.js";
import { readActiveDevotionalTopicMetadata, DEVOTIONAL_TOPIC_COLLECTION } from "./devotionalTopics.js";
import {
  DEVOTIONAL_AUDIT_COLLECTION,
  DEVOTIONAL_COLLECTION,
  DevotionalDatabaseError,
} from "./devotionalDatabase.js";

export const DEVOTIONAL_RELEASE_COLLECTION = "devotional_publication_releases";
export const DEVOTIONAL_CATALOG_COLLECTION = "devotional_catalog";
export const DEVOTIONAL_OPERATION_COLLECTION = "devotional_publication_operations";
export const DEVOTIONAL_CATALOG_STATE_ID = "state";

function canonicalCategoryMetadata(categorySnapshots) {
  const docs = new Map(categorySnapshots.filter((snapshot) => snapshot.exists).map((snapshot) => [snapshot.id, snapshot.data()]));
  return DEVOTIONAL_CATEGORIES.map((category) => ({
    categoryId: category.id,
    labelEn: category.labelEn,
    labelKn: category.labelKn,
    displayOrder: category.order,
    active: docs.get(category.id)?.active === true,
  }));
}

function canonicalReleaseItem(item) {
  const categoryId = canonicalDevotionalCategoryId(item.categoryId);
  return { ...item, categoryId, category: devotionalCategoryById(categoryId) };
}

function sortReleaseItemsByCategoryMetadata(items, categories) {
  if (categories.some((category) => typeof category.categoryId !== "string" || !category.categoryId
    || typeof category.labelEn !== "string" || typeof category.labelKn !== "string"
    || !Number.isSafeInteger(category.displayOrder) || category.displayOrder < 1
    || typeof category.active !== "boolean")) {
    throw new DevotionalDatabaseError("The active devotional release has invalid category metadata", 409, "ACTIVE_RELEASE_INVALID");
  }
  const categoryOrder = new Map(categories.map((category) => [category.categoryId, category.displayOrder]));
  if (categoryOrder.size !== categories.length || items.some((item) => !categoryOrder.has(item.categoryId))) {
    throw new DevotionalDatabaseError("The active devotional release has invalid category metadata", 409, "ACTIVE_RELEASE_INVALID");
  }
  return [...items].sort((left, right) => (categoryOrder.get(left.categoryId) - categoryOrder.get(right.categoryId))
    || (left.displayOrder - right.displayOrder)
    || left.contentId.localeCompare(right.contentId));
}
export const DEVOTIONAL_CATALOG_CURRENT_ID = "current";
export const DEVOTIONAL_RELEASE_BATCH_LIMIT = 400;

const OPERATION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const RELEASE_ID = /^release_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function database(value) {
  return value || adminDB;
}

function actorValue(actor) {
  if (!actor || typeof actor.uid !== "string" || !actor.uid.trim()
    || typeof actor.role !== "string" || !isDevotionalEditorRole(actor.role)) {
    throw new DevotionalDatabaseError("An authorized devotional editor is required", 403, "ACTOR_REQUIRED");
  }
  return { uid: actor.uid, role: actor.role };
}

function superadmin(actor) {
  return actorValue(actor).role === ROLE.SUPERADMIN;
}

function assertContentId(contentId) {
  if (typeof contentId !== "string" || !/^dv_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contentId)) {
    throw new DevotionalDatabaseError("Invalid devotional content ID", 400, "INVALID_CONTENT_ID");
  }
}

function assertRevisionId(revisionId) {
  if (typeof revisionId !== "string" || !/^rev_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(revisionId)) {
    throw new DevotionalDatabaseError("Invalid revision reference", 400, "INVALID_REVISION");
  }
}

function assertOperationId(operationId) {
  if (typeof operationId !== "string" || !OPERATION_ID.test(operationId)) {
    throw new DevotionalDatabaseError("A valid operation ID is required", 400, "INVALID_OPERATION_ID");
  }
}

function assertReleaseId(releaseId) {
  if (typeof releaseId !== "string" || !RELEASE_ID.test(releaseId)) {
    throw new DevotionalDatabaseError("Invalid release ID", 400, "INVALID_RELEASE_ID");
  }
}

function validationError(result) {
  return new DevotionalDatabaseError("Invalid devotional publication content", 400, "INVALID_CONTENT", {
    errors: result.errors,
    warnings: result.warnings,
  });
}

function stateRef(db) {
  return db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_STATE_ID);
}

function currentRef(db) {
  return db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID);
}

function operationRef(db, operationId) {
  return db.collection(DEVOTIONAL_OPERATION_COLLECTION).doc(operationId);
}

function releaseRef(db, releaseId) {
  return db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId);
}

function defaultState() {
  return {
    approvalEpoch: 0,
    nextReleaseNumber: 1,
    rollbackLock: null,
  };
}

function nextState(state, approvalEpoch = state?.approvalEpoch ?? 0) {
  return {
    approvalEpoch,
    nextReleaseNumber: Math.max(1, state?.nextReleaseNumber ?? 1),
    rollbackLock: state?.rollbackLock ?? null,
  };
}

function bumpApprovalEpoch(state) {
  return {
    ...nextState(state),
    approvalEpoch: (state?.approvalEpoch ?? 0) + 1,
  };
}

function auditData({ contentId, revisionId = null, actor, event, details = {} }) {
  return {
    actorUid: actor.uid,
    actorRole: actor.role,
    event,
    targetContentId: contentId ?? null,
    revisionId,
    details,
    createdAt: FieldValue.serverTimestamp(),
  };
}

function lifecycleResult(snapshot) {
  return { contentId: snapshot.id, ...snapshot.data() };
}

function checkExpectedRevision(current, expectedContentRevision) {
  assertRevisionId(expectedContentRevision);
  if (current.contentRevision !== expectedContentRevision) {
    throw new DevotionalDatabaseError("Devotional entry changed; refresh before publishing", 409, "STALE_REVISION", {
      expectedContentRevision,
      actualContentRevision: current.contentRevision,
    });
  }
}

async function lifecycleOperation(dbValue, contentId, {
  actor: actorInput,
  expectedContentRevision,
  expectedCurrentStatus,
  targetStatus,
  operation,
  event,
  requireSuperadmin = false,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  if (requireSuperadmin && actor.role !== ROLE.SUPERADMIN) {
    throw new DevotionalDatabaseError("Superadmin authorization is required", 403, "SUPERADMIN_REQUIRED");
  }
  assertContentId(contentId);
  const entryRef = db.collection(DEVOTIONAL_COLLECTION).doc(contentId);
  const auditRef = db.collection(DEVOTIONAL_AUDIT_COLLECTION).doc();
  let result;

  await db.runTransaction(async (transaction) => {
    const entrySnapshot = await transaction.get(entryRef);
    if (!entrySnapshot.exists) throw new DevotionalDatabaseError("Devotional entry not found", 404, "NOT_FOUND");
    const current = entrySnapshot.data();
    if (expectedCurrentStatus && current.status !== expectedCurrentStatus) {
      throw new DevotionalDatabaseError("The devotional lifecycle state changed during removal recovery. Reload and retry.", 409, "STALE_LIFECYCLE_STATE", {
        contentId,
        expectedStatus: expectedCurrentStatus,
        actualStatus: current.status,
        expectedContentRevision,
        actualContentRevision: current.contentRevision,
      });
    }
    const currentValidation = validateDevotionalEntry(current, { requireIdentity: true, requireRevisions: true });
    if (!currentValidation.valid) throw new DevotionalDatabaseError("Stored devotional entry is invalid", 500, "STORED_CONTENT_INVALID", { errors: currentValidation.errors });

    if (operation === "publish" && current.status === DEVOTIONAL_STATUS.PUBLISHED
      && current.contentRevision === expectedContentRevision
      && current.publishedRevision === expectedContentRevision) {
      result = { unchanged: true, entry: lifecycleResult(entrySnapshot) };
      return;
    }
    if (operation === "unpublish" && current.status === DEVOTIONAL_STATUS.UNPUBLISHED) {
      checkExpectedRevision(current, expectedContentRevision);
      result = { unchanged: true, entry: lifecycleResult(entrySnapshot) };
      return;
    }
    if (operation === "archive" && current.status === DEVOTIONAL_STATUS.ARCHIVED) {
      checkExpectedRevision(current, expectedContentRevision);
      result = { unchanged: true, entry: lifecycleResult(entrySnapshot) };
      return;
    }
    if (operation === "restore" && current.status === DEVOTIONAL_STATUS.DRAFT
      && current.publishedRevision === null) {
      checkExpectedRevision(current, expectedContentRevision);
      result = { unchanged: true, entry: lifecycleResult(entrySnapshot) };
      return;
    }

    checkExpectedRevision(current, expectedContentRevision);
    const next = {
      ...current,
      status: targetStatus,
      publishedRevision: operation === "publish"
        ? expectedContentRevision
        : operation === "restore" ? null : current.publishedRevision,
    };
    const transition = validateLifecycleTransition({
      fromStatus: current.status,
      toStatus: targetStatus,
      currentEntry: current,
      nextEntry: next,
    });
    if (!transition.valid) throw new DevotionalDatabaseError("Invalid devotional lifecycle transition", 409, "INVALID_TRANSITION", { errors: transition.errors });
    const validation = validateDevotionalEntry(next, { requireIdentity: true, requireRevisions: true });
    if (!validation.valid) throw validationError(validation);

    const stateSnapshot = await transaction.get(stateRef(db));
    const state = stateSnapshot.exists ? stateSnapshot.data() : defaultState();
    const nextApprovalState = bumpApprovalEpoch(state);
    const update = {
      status: targetStatus,
      publishedRevision: next.publishedRevision,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    };
    if (operation === "publish") {
      update.publishedAt = FieldValue.serverTimestamp();
      update.publishedBy = actor.uid;
      update.unpublishedAt = null;
      update.unpublishedBy = null;
    } else if (operation === "unpublish") {
      update.unpublishedAt = FieldValue.serverTimestamp();
      update.unpublishedBy = actor.uid;
    } else if (operation === "restore") {
      update.publishedAt = null;
      update.publishedBy = null;
      update.unpublishedAt = null;
      update.unpublishedBy = null;
      update.archivedAt = null;
    } else if (operation === "archive") {
      update.archivedAt = FieldValue.serverTimestamp();
    }
    transaction.update(entryRef, update);
    if (stateSnapshot.exists) transaction.update(stateRef(db), nextApprovalState);
    else transaction.create(stateRef(db), nextApprovalState);
    transaction.create(auditRef, auditData({
      contentId,
      revisionId: expectedContentRevision,
      actor,
      event,
      details: {
        previousStatus: current.status,
        nextStatus: targetStatus,
        previousPublishedRevision: current.publishedRevision ?? null,
        nextPublishedRevision: next.publishedRevision,
      },
    }));
    result = { unchanged: false, contentId, approvedRevision: next.publishedRevision };
  });

  return result?.unchanged ? result : { ...result, entry: await getEntry(db, contentId) };
}

async function getEntry(db, contentId) {
  const snapshot = await db.collection(DEVOTIONAL_COLLECTION).doc(contentId).get();
  if (!snapshot.exists) throw new DevotionalDatabaseError("Devotional entry not found", 404, "NOT_FOUND");
  return lifecycleResult(snapshot);
}

export function publishDevotionalRevision(db, contentId, options) {
  return lifecycleOperation(db, contentId, {
    ...options,
    targetStatus: DEVOTIONAL_STATUS.PUBLISHED,
    operation: "publish",
    event: "devotional_published",
  });
}

export function unpublishDevotionalEntry(db, contentId, options) {
  return lifecycleOperation(db, contentId, {
    ...options,
    targetStatus: DEVOTIONAL_STATUS.UNPUBLISHED,
    operation: "unpublish",
    event: "devotional_unpublished",
  });
}

export function archiveDevotionalEntry(db, contentId, options) {
  return lifecycleOperation(db, contentId, {
    ...options,
    targetStatus: DEVOTIONAL_STATUS.ARCHIVED,
    operation: "archive",
    event: "devotional_archived",
  });
}

export function restoreArchivedDevotionalEntry(db, contentId, options) {
  return lifecycleOperation(db, contentId, {
    ...options,
    targetStatus: DEVOTIONAL_STATUS.DRAFT,
    operation: "restore",
    event: "devotional_restored_to_draft",
  });
}

function canonicalDigestInput(items, categories, topics) {
  const input = {
    schemaVersion: DEVOTIONAL_SCHEMA_VERSION,
    categories: categories.map(({ categoryId, labelEn, labelKn, displayOrder, active }) => ({
      categoryId, labelEn, labelKn, displayOrder, active,
    })),
    items: items.map((item) => {
      const projected = {
        contentId: item.contentId,
        approvedRevision: item.approvedRevision,
        categoryId: item.categoryId,
        headingEn: item.headingEn,
        headingKn: item.headingKn,
        textArabic: item.textArabic,
        sourceReference: item.sourceReference,
        displayOrder: item.displayOrder,
        category: item.category,
      };
      for (const field of ["textEnglish", "textKannada", "richTextArabic", "richTextEnglish", "richTextKannada"]) {
        if (item[field] !== undefined && item[field] !== null) projected[field] = item[field];
      }
      if (item.moulidBlocks != null) projected.moulidBlocks = item.moulidBlocks;
      // Preserve digests created before topic fields existed. New releases
      // include the bilingual topic labels only when the entry has a topic.
      if (item.topicId || item.topicLabelEn || item.topicLabelKn) {
        projected.topicId = item.topicId ?? null;
        projected.topicLabelEn = item.topicLabelEn ?? null;
        projected.topicLabelKn = item.topicLabelKn ?? null;
      }
      return projected;
    }),
  };
  if (topics !== undefined) input.topics = topics.map(({ topicId, categoryId, labelEn, labelKn, displayOrder, active }) => ({ topicId, categoryId, labelEn, labelKn, displayOrder, active }));
  return JSON.stringify(input);
}

export function devotionalReleaseDigest(items, categories, topics) {
  return `sha256:${createHash("sha256").update(canonicalDigestInput(items, categories, topics), "utf8").digest("hex")}`;
}

function releaseId() {
  return `release_${randomUUID()}`;
}

function releaseOperationId(operationId) {
  assertOperationId(operationId);
  return operationId;
}

async function beginRelease(db, actor, operationId, { sourceReleaseId = null, acknowledgeRollback = false, targetedChange = null } = {}) {
  const opId = releaseOperationId(operationId);
  const opRef = operationRef(db, opId);
  const stateDocument = stateRef(db);
  const currentDocument = currentRef(db);
  const newReleaseId = releaseId();
  const newReleaseRef = releaseRef(db, newReleaseId);
  let operation;

  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(opRef);
    if (existing.exists) {
      operation = { id: existing.id, ...existing.data() };
      if (targetedChange && JSON.stringify(operation.targetedChange || null) !== JSON.stringify(targetedChange)) {
        throw new DevotionalDatabaseError("This publication operation ID was already used for a different entry action", 409, "OPERATION_ID_REUSED");
      }
      return;
    }
    const [stateSnapshot, currentSnapshot] = await Promise.all([
      transaction.get(stateDocument),
      transaction.get(currentDocument),
    ]);
    const state = stateSnapshot.exists ? stateSnapshot.data() : defaultState();
    if (state.rollbackLock && !acknowledgeRollback && !sourceReleaseId) {
      throw new DevotionalDatabaseError("A rollback is active; explicitly acknowledge it before generating a new release", 409, "ROLLBACK_REBASE_REQUIRED", { rollbackLock: state.rollbackLock });
    }
    const number = Math.max(1, state.nextReleaseNumber ?? 1);
    const release = {
      releaseId: newReleaseId,
      releaseNumber: number,
      schemaVersion: DEVOTIONAL_SCHEMA_VERSION,
      state: "building",
      sourceApprovalEpoch: state.approvalEpoch ?? 0,
      baselineReleaseId: targetedChange ? (currentSnapshot.exists ? currentSnapshot.data().releaseId : null) : null,
      targetedChange,
      sourceReleaseId,
      operationId: opId,
      acknowledgeRollback: Boolean(acknowledgeRollback),
      contentCount: 0,
      categoryCounts: Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, 0])),
      contentDigest: null,
      createdAt: FieldValue.serverTimestamp(),
      createdBy: actor.uid,
      createdByRole: actor.role,
      publishedAt: null,
      publishedBy: null,
      previousReleaseId: currentSnapshot.exists ? currentSnapshot.data().releaseId : null,
    };
    transaction.create(newReleaseRef, release);
    transaction.create(opRef, {
      operationId: opId,
      releaseId: newReleaseId,
      state: "building",
      actorUid: actor.uid,
      actorRole: actor.role,
      createdAt: FieldValue.serverTimestamp(),
    });
    const nextState = {
      ...nextStateValue(state),
      nextReleaseNumber: number + 1,
    };
    if (stateSnapshot.exists) transaction.update(stateDocument, nextState);
    else transaction.create(stateDocument, nextState);
    operation = { id: opId, ...release };
  });
  return operation;
}

function nextStateValue(state) {
  return {
    approvalEpoch: state?.approvalEpoch ?? 0,
    nextReleaseNumber: Math.max(1, state?.nextReleaseNumber ?? 1),
    rollbackLock: state?.rollbackLock ?? null,
  };
}

async function failRelease(db, releaseIdValue, operationId, actor, error) {
  const message = error instanceof DevotionalDatabaseError ? error.message : "Release generation failed";
  const failureDetails = error?.details && typeof error.details === "object" ? error.details : null;
  try {
    await db.runTransaction(async (transaction) => {
      const releaseDocument = releaseRef(db, releaseIdValue);
      const operationDocument = operationRef(db, operationId);
      const releaseSnapshot = await transaction.get(releaseDocument);
      if (releaseSnapshot.exists && ["building", "built"].includes(releaseSnapshot.data().state)) {
        transaction.update(releaseDocument, {
          state: "failed",
          failureCode: error?.code || "RELEASE_FAILED",
          failureMessage: message,
          ...(failureDetails ? { failureDetails } : {}),
          failedAt: FieldValue.serverTimestamp(),
          failedBy: actor.uid,
        });
      }
      transaction.set(operationDocument, {
        state: "failed",
        failureCode: error?.code || "RELEASE_FAILED",
        failureMessage: message,
        ...(failureDetails ? { failureDetails } : {}),
        failedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    });
  } catch {
    // A failed mark must not replace the original error or make a prior
    // active release inaccessible. A building release remains recoverable.
  }
  throw error;
}

async function captureReleaseSource(db) {
  const topicMetadata = await readActiveDevotionalTopicMetadata(db);
  const categorySnapshots = await Promise.all(DEVOTIONAL_CATEGORY_IDS.map((id) => db.collection("devotional_categories").doc(id).get()));
  if (categorySnapshots.some((snapshot) => !snapshot.exists)) {
    throw new DevotionalDatabaseError("All devotional categories must be initialized before release generation", 409, "CATEGORIES_NOT_INITIALIZED");
  }
  const categories = canonicalCategoryMetadata(categorySnapshots);
  const entriesSnapshot = await db.collection(DEVOTIONAL_COLLECTION).where("status", "==", DEVOTIONAL_STATUS.PUBLISHED).get();
  const entries = entriesSnapshot.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }));
  const categoryMap = new Map(categories.map((category) => [category.categoryId, category]));
  const items = [];
  for (const entry of entries) {
    if (!entry.publishedRevision) throw new DevotionalDatabaseError("Published entry is missing an approved revision", 409, "APPROVED_REVISION_REQUIRED", { contentId: entry.contentId });
    const revisionSnapshot = await db.collection(DEVOTIONAL_COLLECTION).doc(entry.contentId).collection("revisions").doc(entry.publishedRevision).get();
    if (!revisionSnapshot.exists) throw new DevotionalDatabaseError("Approved revision does not exist", 409, "REVISION_NOT_FOUND", { contentId: entry.contentId, revisionId: entry.publishedRevision });
    const revision = revisionSnapshot.data();
    if (revision.contentId !== entry.contentId || revision.revisionId !== entry.publishedRevision) {
      throw new DevotionalDatabaseError("Approved revision reference is inconsistent", 409, "REVISION_MISMATCH", { contentId: entry.contentId });
    }
    const categoryId = canonicalDevotionalCategoryId(revision.categoryId);
    const category = categoryMap.get(categoryId);
    if (!category) throw new DevotionalDatabaseError("Approved revision references an unknown category", 409, "CATEGORY_NOT_FOUND", { contentId: entry.contentId });
    const item = {
      contentId: entry.contentId,
      approvedRevision: entry.publishedRevision,
      categoryId,
      topicId: revision.topicId ?? null,
      topicLabelEn: revision.topicLabelEn ?? null,
      topicLabelKn: revision.topicLabelKn ?? null,
      headingEn: revision.headingEn,
      headingKn: revision.headingKn,
      textArabic: revision.textArabic,
      ...(revision.textEnglish === undefined ? {} : { textEnglish: revision.textEnglish }),
      ...(revision.textKannada === undefined ? {} : { textKannada: revision.textKannada }),
      ...(revision.richTextArabic === undefined ? {} : { richTextArabic: revision.richTextArabic }),
      ...(revision.richTextEnglish === undefined ? {} : { richTextEnglish: revision.richTextEnglish }),
      ...(revision.richTextKannada === undefined ? {} : { richTextKannada: revision.richTextKannada }),
      ...(revision.moulidBlocks == null ? {} : { moulidBlocks: revision.moulidBlocks }),
      sourceReference: revision.sourceReference ?? null,
      displayOrder: revision.displayOrder,
      category,
    };
    const validation = validateDevotionalEntry({
      ...item,
      status: DEVOTIONAL_STATUS.PUBLISHED,
      contentRevision: entry.publishedRevision,
      publishedRevision: entry.publishedRevision,
      sourceFingerprint: devotionalFingerprint(item),
    }, { requireIdentity: true, requireRevisions: true });
    if (!validation.valid) throw validationError(validation);
    items.push(item);
  }
  const orderedItems = sortDevotionalEntries(items);
  const publishedTopics = topicsUsedByPublishedItems(topicMetadata, orderedItems);
  const categoryCounts = Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, 0]));
  orderedItems.forEach((item) => { categoryCounts[item.categoryId] += 1; });
  return { categories, items: orderedItems, topicMetadata: publishedTopics, categoryCounts, contentDigest: devotionalReleaseDigest(orderedItems, categories, publishedTopics) };
}

async function writeReleaseItems(db, releaseIdValue, items, { failAfterItems = null } = {}) {
  let written = 0;
  for (let offset = 0; offset < items.length; offset += DEVOTIONAL_RELEASE_BATCH_LIMIT) {
    const batch = db.batch();
    const chunk = items.slice(offset, offset + DEVOTIONAL_RELEASE_BATCH_LIMIT);
    chunk.forEach((item) => {
      batch.set(releaseRef(db, releaseIdValue).collection("items").doc(item.contentId), item);
    });
    await batch.commit();
    written += chunk.length;
    if (failAfterItems !== null && written >= failAfterItems) throw new DevotionalDatabaseError("Forced release generation failure", 500, "FORCED_RELEASE_FAILURE");
  }
}

async function validateWrittenReleaseItems(db, releaseIdValue, source) {
  const snapshot = await releaseRef(db, releaseIdValue).collection("items").get();
  const items = sortDevotionalEntries(snapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() })));
  if (items.length !== source.items.length) {
    throw new DevotionalDatabaseError("Release item count changed during generation", 409, "RELEASE_ITEMS_INVALID");
  }
  if (devotionalReleaseDigest(items, source.categories, source.topicMetadata) !== source.contentDigest) {
    throw new DevotionalDatabaseError("Release item digest does not match the captured content", 409, "RELEASE_DIGEST_MISMATCH");
  }
  return items;
}

async function activateRelease(db, operation, actor, { rollbackReason = null } = {}) {
  const releaseDocument = releaseRef(db, operation.releaseId);
  const opDocument = operationRef(db, operation.operationId);
  const currentDocument = currentRef(db);
  const stateDocument = stateRef(db);
  let result;
  await db.runTransaction(async (transaction) => {
    const [releaseSnapshot, stateSnapshot, currentSnapshot] = await Promise.all([
      transaction.get(releaseDocument),
      transaction.get(stateDocument),
      transaction.get(currentDocument),
    ]);
    if (!releaseSnapshot.exists) throw new DevotionalDatabaseError("Release not found", 404, "RELEASE_NOT_FOUND");
    const release = releaseSnapshot.data();
    if (release.state === "active") {
      result = { state: "active", releaseId: operation.releaseId, releaseNumber: release.releaseNumber };
      return;
    }
    if (release.state !== "built") throw new DevotionalDatabaseError("Release is not complete", 409, "RELEASE_NOT_BUILT");
    const state = stateSnapshot.exists ? stateSnapshot.data() : defaultState();
    if (release.targetedChange?.type !== "topic" && state.approvalEpoch !== release.sourceApprovalEpoch) {
      throw new DevotionalDatabaseError("Approved content changed during release generation", 409, "RELEASE_STALE");
    }
    const current = currentSnapshot.exists ? currentSnapshot.data() : null;
    if (release.targetedChange) {
      const activeReleaseId = current?.releaseId ?? null;
      if (activeReleaseId !== (release.baselineReleaseId ?? null)) {
        throw new DevotionalDatabaseError("The active library changed during this publication. Retry to apply the entry change to the latest release.", 409, "RELEASE_BASE_STALE", {
          retryable: true,
          expectedReleaseId: release.baselineReleaseId ?? null,
          actualReleaseId: activeReleaseId,
        });
      }
      if (release.targetedChange.type === "topic") {
        const topicRef = db.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(release.targetedChange.topicId);
        const topicSnapshot = await transaction.get(topicRef);
        const currentRevision = topicSnapshot.exists ? topicSnapshot.data().topicRevision ?? 1 : null;
        if (currentRevision !== release.targetedChange.topicRevision) {
          throw new DevotionalDatabaseError("The topic changed during publication. Retry the topic update.", 409, "TOPIC_REVISION_STALE", { retryable: true });
        }
      } else {
        const expectedStatus = devotionalPublicationTargetStatus(release.targetedChange.action);
        const targetRef = db.collection(DEVOTIONAL_COLLECTION).doc(release.targetedChange.contentId);
        const targetSnapshot = await transaction.get(targetRef);
        if (!targetSnapshot.exists) throw new DevotionalDatabaseError("The devotional entry no longer exists", 409, "TARGET_ENTRY_STALE", {
          retryable: false,
          contentId: release.targetedChange.contentId,
          action: release.targetedChange.action,
          expectedStatus: expectedStatus,
          actualStatus: null,
          expectedContentRevision: release.targetedChange.expectedContentRevision,
          actualContentRevision: null,
          expectedTargetRevision: release.targetedChange.targetRevision ?? null,
          actualPublishedRevision: null,
        });
        const target = targetSnapshot.data();
        const expectedTargetState = expectedStatus === DEVOTIONAL_STATUS.PUBLISHED
          ? target.status === DEVOTIONAL_STATUS.PUBLISHED && target.publishedRevision === release.targetedChange.targetRevision
          : expectedStatus !== null && target.status === expectedStatus
            && target.contentRevision === release.targetedChange.expectedContentRevision;
        if (!expectedTargetState) {
          throw new DevotionalDatabaseError("The devotional entry changed during publication. Reload it and retry.", 409, "TARGET_ENTRY_STALE", {
            retryable: true,
            contentId: release.targetedChange.contentId,
            action: release.targetedChange.action,
            expectedStatus,
            actualStatus: target.status,
            expectedContentRevision: release.targetedChange.expectedContentRevision,
            actualContentRevision: target.contentRevision,
            expectedTargetRevision: release.targetedChange.targetRevision ?? null,
            actualPublishedRevision: target.publishedRevision ?? null,
          });
        }
      }
    }
    if (current?.releaseNumber > release.releaseNumber) {
      transaction.update(releaseDocument, { state: "superseded", supersededAt: FieldValue.serverTimestamp(), supersededBy: current.releaseId });
      transaction.set(opDocument, { state: "superseded", completedAt: FieldValue.serverTimestamp() }, { merge: true });
      result = { state: "superseded", releaseId: operation.releaseId, releaseNumber: release.releaseNumber };
      return;
    }
    if (current?.contentDigest === release.contentDigest) {
      transaction.update(releaseDocument, { state: "superseded", supersededAt: FieldValue.serverTimestamp(), supersededBy: current.releaseId });
      const duplicateTargetedPublication = Boolean(release.targetedChange);
      transaction.set(opDocument, {
        state: duplicateTargetedPublication ? "active" : "superseded",
        completedAt: FieldValue.serverTimestamp(),
        ...(duplicateTargetedPublication ? { activeReleaseId: current.releaseId } : {}),
      }, { merge: true });
      if (release.targetedChange?.type === "topic") {
        transaction.update(db.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(release.targetedChange.topicId), {
          publishedTopicRevision: release.targetedChange.topicRevision,
          publishedAt: FieldValue.serverTimestamp(),
        });
      }
      result = duplicateTargetedPublication
        ? { state: "active", releaseId: current.releaseId, releaseNumber: current.releaseNumber, unchanged: true }
        : { state: "superseded", releaseId: operation.releaseId, releaseNumber: release.releaseNumber };
      return;
    }
    const pointer = {
      releaseId: release.releaseId,
      releaseNumber: release.releaseNumber,
      schemaVersion: release.schemaVersion,
      contentCount: release.contentCount,
      categoryCounts: release.categoryCounts,
      contentDigest: release.contentDigest,
      publishedAt: FieldValue.serverTimestamp(),
      publishedBy: actor.uid,
      sourceApprovalEpoch: release.sourceApprovalEpoch,
    };
    transaction.update(releaseDocument, {
      state: "active",
      publishedAt: FieldValue.serverTimestamp(),
      publishedBy: actor.uid,
    });
    transaction.set(currentDocument, pointer);
    transaction.set(opDocument, { state: "active", completedAt: FieldValue.serverTimestamp() }, { merge: true });
    if (release.targetedChange?.type === "topic") {
      transaction.update(db.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(release.targetedChange.topicId), {
        publishedTopicRevision: release.targetedChange.topicRevision,
        publishedAt: FieldValue.serverTimestamp(),
      });
    }
    if (release.sourceReleaseId) {
      transaction.set(stateDocument, {
        rollbackLock: {
          releaseId: release.releaseId,
          sourceReleaseId: release.sourceReleaseId,
          reason: rollbackReason || release.rollbackReason || null,
        },
      }, { merge: true });
    } else if (release.acknowledgeRollback && state.rollbackLock) {
      transaction.set(stateDocument, { rollbackLock: null }, { merge: true });
    }
    transaction.create(db.collection(DEVOTIONAL_AUDIT_COLLECTION).doc(), auditData({
      actor,
      event: release.sourceReleaseId ? "devotional_release_rollback" : "devotional_release_activated",
      details: {
        releaseId: release.releaseId,
        releaseNumber: release.releaseNumber,
        sourceReleaseId: release.sourceReleaseId || null,
        rollbackReason: rollbackReason || release.rollbackReason || null,
      },
    }));
    result = { state: "active", releaseId: release.releaseId, releaseNumber: release.releaseNumber };
  });
  return result;
}

async function captureTargetedReleaseSource(db, targetedChange) {
  const currentSnapshot = await currentRef(db).get();
  let categories;
  let items = [];
  if (currentSnapshot.exists) {
    const current = currentSnapshot.data();
    const activeReleaseRef = releaseRef(db, current.releaseId);
    const activeReleaseSnapshot = await activeReleaseRef.get();
    if (!activeReleaseSnapshot.exists || activeReleaseSnapshot.data().state !== "active") {
      throw new DevotionalDatabaseError("The active devotional release is unavailable", 409, "ACTIVE_RELEASE_UNAVAILABLE", { retryable: true });
    }
    const legacyCategories = activeReleaseSnapshot.data().categoryMetadata;
    if (!Array.isArray(legacyCategories) || legacyCategories.length !== DEVOTIONAL_CATEGORY_IDS.length) {
      throw new DevotionalDatabaseError("The active devotional release has incomplete category metadata", 409, "ACTIVE_RELEASE_INVALID");
    }
    const itemSnapshot = await activeReleaseRef.collection("items").get();
    items = itemSnapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() }));
    const orderedBaseline = sortReleaseItemsByCategoryMetadata(items, legacyCategories);
    if (orderedBaseline.length !== current.contentCount
      || devotionalReleaseDigest(orderedBaseline, legacyCategories, activeReleaseSnapshot.data().topicMetadata) !== current.contentDigest) {
      throw new DevotionalDatabaseError("The active devotional release failed integrity validation", 409, "ACTIVE_RELEASE_INVALID");
    }
    const categorySnapshots = await Promise.all(DEVOTIONAL_CATEGORY_IDS.map((id) => db.collection("devotional_categories").doc(id).get()));
    if (categorySnapshots.some((snapshot) => !snapshot.exists)) throw new DevotionalDatabaseError("All devotional categories must be initialized before publication", 409, "CATEGORIES_NOT_INITIALIZED");
    categories = canonicalCategoryMetadata(categorySnapshots);
    items = orderedBaseline.map(canonicalReleaseItem);
  } else {
    const categorySnapshots = await Promise.all(DEVOTIONAL_CATEGORY_IDS.map((id) => db.collection("devotional_categories").doc(id).get()));
    if (categorySnapshots.some((snapshot) => !snapshot.exists)) {
      throw new DevotionalDatabaseError("All devotional categories must be initialized before publication", 409, "CATEGORIES_NOT_INITIALIZED");
    }
    categories = canonicalCategoryMetadata(categorySnapshots);
  }

  const byContentId = new Map(items.map((item) => [item.contentId, item]));
  const topicMetadata = await readActiveDevotionalTopicMetadata(db);
  if (targetedChange.type === "topic") {
    const topicSnapshot = await db.collection(DEVOTIONAL_TOPIC_COLLECTION).doc(targetedChange.topicId).get();
    if (!topicSnapshot.exists || (topicSnapshot.data().topicRevision ?? 1) !== targetedChange.topicRevision) {
      throw new DevotionalDatabaseError("The topic changed while its release was being prepared. Retry the topic update.", 409, "TOPIC_REVISION_STALE", { retryable: true });
    }
  } else if (targetedChange.action === "publish") {
    const targetRef = db.collection(DEVOTIONAL_COLLECTION).doc(targetedChange.contentId);
    const targetSnapshot = await targetRef.get();
    if (!targetSnapshot.exists) throw new DevotionalDatabaseError("Devotional entry not found", 404, "NOT_FOUND");
    const target = targetSnapshot.data();
    if (target.status !== DEVOTIONAL_STATUS.PUBLISHED || target.publishedRevision !== targetedChange.targetRevision) {
      throw new DevotionalDatabaseError("The requested devotional revision is no longer approved", 409, "TARGET_ENTRY_STALE", { retryable: true });
    }
    const revisionSnapshot = await targetRef.collection("revisions").doc(targetedChange.targetRevision).get();
    if (!revisionSnapshot.exists) throw new DevotionalDatabaseError("The approved devotional revision does not exist", 409, "REVISION_NOT_FOUND");
    const revision = revisionSnapshot.data();
    if (revision.contentId !== targetedChange.contentId || revision.revisionId !== targetedChange.targetRevision) {
      throw new DevotionalDatabaseError("The approved devotional revision reference is inconsistent", 409, "REVISION_MISMATCH");
    }
    const categoryId = canonicalDevotionalCategoryId(revision.categoryId);
    const category = categories.find((item) => item.categoryId === categoryId);
    if (!category) throw new DevotionalDatabaseError("Approved revision references an unknown category", 409, "CATEGORY_NOT_FOUND");
    const item = {
      contentId: target.contentId,
      approvedRevision: targetedChange.targetRevision,
      categoryId,
      topicId: revision.topicId ?? null,
      topicLabelEn: revision.topicLabelEn ?? null,
      topicLabelKn: revision.topicLabelKn ?? null,
      headingEn: revision.headingEn,
      headingKn: revision.headingKn,
      textArabic: revision.textArabic,
      ...(revision.textEnglish === undefined ? {} : { textEnglish: revision.textEnglish }),
      ...(revision.textKannada === undefined ? {} : { textKannada: revision.textKannada }),
      ...(revision.richTextArabic === undefined ? {} : { richTextArabic: revision.richTextArabic }),
      ...(revision.richTextEnglish === undefined ? {} : { richTextEnglish: revision.richTextEnglish }),
      ...(revision.richTextKannada === undefined ? {} : { richTextKannada: revision.richTextKannada }),
      ...(revision.moulidBlocks == null ? {} : { moulidBlocks: revision.moulidBlocks }),
      sourceReference: revision.sourceReference ?? null,
      displayOrder: revision.displayOrder,
      category,
    };
    const validation = validateDevotionalEntry({
      ...item,
      status: DEVOTIONAL_STATUS.PUBLISHED,
      contentRevision: targetedChange.targetRevision,
      publishedRevision: targetedChange.targetRevision,
      sourceFingerprint: devotionalFingerprint(item),
    }, { requireIdentity: true, requireRevisions: true });
    if (!validation.valid) throw validationError(validation);
    byContentId.set(targetedChange.contentId, item);
  } else {
    byContentId.delete(targetedChange.contentId);
  }

  const orderedItems = sortDevotionalEntries([...byContentId.values()]);
  const publishedTopics = topicsUsedByPublishedItems(topicMetadata, orderedItems);
  const categoryCounts = Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, 0]));
  orderedItems.forEach((item) => { categoryCounts[item.categoryId] += 1; });
  return { categories, items: orderedItems, topicMetadata: publishedTopics, categoryCounts, contentDigest: devotionalReleaseDigest(orderedItems, categories, publishedTopics) };
}

export async function publishDevotionalEntryChange(dbValue, contentId, {
  actor: actorInput,
  action,
  expectedContentRevision,
  expectedCurrentStatus,
  operationId,
  failAfterItems = null,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  if (!["publish", "unpublish", "archive"].includes(action)) {
    throw new DevotionalDatabaseError("A supported publication action is required", 400, "INVALID_ACTION");
  }
  assertOperationId(operationId);
  assertContentId(contentId);
  assertRevisionId(expectedContentRevision);

  const targetedChange = {
    contentId,
    action,
    expectedContentRevision,
    targetRevision: action === "publish" ? expectedContentRevision : null,
  };
  const opSnapshot = await operationRef(db, operationId).get();
  let operation = opSnapshot.exists ? { id: opSnapshot.id, ...opSnapshot.data() } : null;
  if (operation && JSON.stringify(operation.targetedChange || null) !== JSON.stringify(targetedChange)) {
    throw new DevotionalDatabaseError("This publication operation ID was already used for a different entry action", 409, "OPERATION_ID_REUSED");
  }
  if (operation && ["active", "superseded"].includes(operation.state)) {
    return { ...operation, releaseId: operation.activeReleaseId || operation.releaseId, entry: await getEntry(db, contentId) };
  }
  if (operation?.state === "failed") {
    throw new DevotionalDatabaseError("This publication attempt failed. Start a new retry operation.", 409, "PUBLICATION_RETRY_REQUIRED", { retryable: true });
  }

  if (!operation) {
    const lifecycle = action === "publish" ? publishDevotionalRevision
      : action === "unpublish" ? unpublishDevotionalEntry : archiveDevotionalEntry;
    const lifecycleResultValue = await lifecycle(db, contentId, { actor, expectedContentRevision, expectedCurrentStatus });
    operation = await beginRelease(db, actor, operationId, { targetedChange });
    if (["active", "superseded", "failed"].includes(operation.state)) return operation;
    operation.lifecycleResult = lifecycleResultValue;
  }

  try {
    const source = await captureTargetedReleaseSource(db, operation.targetedChange);
    await writeReleaseItems(db, operation.releaseId, source.items, { failAfterItems });
    await validateWrittenReleaseItems(db, operation.releaseId, source);
    await releaseRef(db, operation.releaseId).update({
      state: "built",
      contentCount: source.items.length,
      categoryCounts: source.categoryCounts,
      categoryMetadata: source.categories,
      topicMetadata: source.topicMetadata,
      contentDigest: source.contentDigest,
      builtAt: FieldValue.serverTimestamp(),
    });
    const activated = await activateRelease(db, { ...operation, state: "built" }, actor);
    if (activated.state !== "active") {
      throw new DevotionalDatabaseError("The targeted release was not activated. Retry against the current library.", 409, "RELEASE_BASE_STALE", { retryable: true });
    }
    return { ...activated, entry: await getEntry(db, contentId) };
  } catch (error) {
    return failRelease(db, operation.releaseId, operation.operationId, actor, error);
  }
}

export async function retryPendingDevotionalRemoval(dbValue, contentId, {
  actor: actorInput,
  operationId,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  assertContentId(contentId);
  assertOperationId(operationId);
  const entry = await getEntry(db, contentId);
  if (![DEVOTIONAL_STATUS.UNPUBLISHED, DEVOTIONAL_STATUS.ARCHIVED].includes(entry.status)) {
    throw new DevotionalDatabaseError("Only an unpublished or archived entry can retry removal", 409, "REMOVAL_NOT_PENDING", {
      contentId,
      expectedStatus: [DEVOTIONAL_STATUS.UNPUBLISHED, DEVOTIONAL_STATUS.ARCHIVED],
      actualStatus: entry.status,
      expectedContentRevision: entry.contentRevision,
      actualContentRevision: entry.contentRevision,
    });
  }
  const pointerSnapshot = await currentRef(db).get();
  const pointer = pointerSnapshot.exists ? pointerSnapshot.data() : null;
  if (!pointer?.releaseId) return { state: "active", unchanged: true, entry };
  const activeReleaseSnapshot = await releaseRef(db, pointer.releaseId).get();
  if (!activeReleaseSnapshot.exists || activeReleaseSnapshot.data().state !== "active") {
    throw new DevotionalDatabaseError("The active devotional release is unavailable; removal cannot be verified", 409, "ACTIVE_RELEASE_INVALID", { releaseId: pointer.releaseId });
  }
  const itemSnapshot = await activeReleaseSnapshot.ref.collection("items").doc(contentId).get();
  if (!itemSnapshot.exists) return { state: "active", unchanged: true, releaseId: pointer.releaseId, releaseNumber: pointer.releaseNumber, entry };
  const statusAtRead = entry.status;
  const result = await publishDevotionalEntryChange(db, contentId, {
    actor,
    action: statusAtRead === DEVOTIONAL_STATUS.ARCHIVED ? "archive" : "unpublish",
    expectedContentRevision: entry.contentRevision,
    expectedCurrentStatus: statusAtRead,
    operationId,
  });
  return result;
}

export async function publishDevotionalTopicChange(dbValue, topicId, {
  actor: actorInput,
  topicRevision,
  operationId,
  failAfterItems = null,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  if (typeof topicId !== "string" || !/^[a-z0-9][a-z0-9_-]{0,80}$/.test(topicId)
    || !Number.isSafeInteger(topicRevision) || topicRevision < 1) {
    throw new DevotionalDatabaseError("A valid topic revision is required", 400, "INVALID_TOPIC_REVISION");
  }
  assertOperationId(operationId);
  const targetedChange = { type: "topic", topicId, topicRevision };
  const opSnapshot = await operationRef(db, operationId).get();
  let operation = opSnapshot.exists ? { id: opSnapshot.id, ...opSnapshot.data() } : null;
  if (operation && JSON.stringify(operation.targetedChange || null) !== JSON.stringify(targetedChange)) {
    throw new DevotionalDatabaseError("This publication operation ID was already used for a different topic revision", 409, "OPERATION_ID_REUSED");
  }
  if (operation && ["active", "superseded"].includes(operation.state)) return operation;
  if (operation?.state === "failed") {
    throw new DevotionalDatabaseError("This topic publication failed. Start a new retry operation.", 409, "PUBLICATION_RETRY_REQUIRED", { retryable: true });
  }
  operation ||= await beginRelease(db, actor, operationId, { targetedChange });
  if (["active", "superseded", "failed"].includes(operation.state)) return operation;
  try {
    const source = await captureTargetedReleaseSource(db, operation.targetedChange);
    await writeReleaseItems(db, operation.releaseId, source.items, { failAfterItems });
    await validateWrittenReleaseItems(db, operation.releaseId, source);
    await releaseRef(db, operation.releaseId).update({
      state: "built",
      contentCount: source.items.length,
      categoryCounts: source.categoryCounts,
      categoryMetadata: source.categories,
      topicMetadata: source.topicMetadata,
      contentDigest: source.contentDigest,
      builtAt: FieldValue.serverTimestamp(),
    });
    const activated = await activateRelease(db, { ...operation, state: "built" }, actor);
    if (activated.state !== "active") throw new DevotionalDatabaseError("The topic update was saved but its release was not activated. Retry it against the current library.", 409, "RELEASE_BASE_STALE", { retryable: true });
    return activated;
  } catch (error) {
    return failRelease(db, operation.releaseId, operation.operationId, actor, error);
  }
}

export async function generateDevotionalPublicationRelease(dbValue, {
  actor: actorInput,
  operationId,
  acknowledgeRollback = false,
  failAfterItems = null,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  const operation = await beginRelease(db, actor, operationId, { acknowledgeRollback });
  if (["active", "superseded", "failed"].includes(operation.state)) return operation;
  try {
    const source = await captureReleaseSource(db);
    await writeReleaseItems(db, operation.releaseId, source.items, { failAfterItems });
    await validateWrittenReleaseItems(db, operation.releaseId, source);
    await releaseRef(db, operation.releaseId).update({
      state: "built",
      contentCount: source.items.length,
      categoryCounts: source.categoryCounts,
      categoryMetadata: source.categories,
      topicMetadata: source.topicMetadata,
      contentDigest: source.contentDigest,
      builtAt: FieldValue.serverTimestamp(),
    });
    return await activateRelease(db, { ...operation, state: "built" }, actor);
  } catch (error) {
    return failRelease(db, operation.releaseId, operation.operationId, actor, error);
  }
}

async function loadReleaseItems(db, sourceReleaseId) {
  const sourceRef = releaseRef(db, sourceReleaseId);
  const sourceSnapshot = await sourceRef.get();
  if (!sourceSnapshot.exists || !["active", "superseded"].includes(sourceSnapshot.data().state)) {
    throw new DevotionalDatabaseError("Rollback source must be a completed release", 409, "INVALID_ROLLBACK_SOURCE");
  }
  const items = (await sourceRef.collection("items").get()).docs.map((doc) => ({ contentId: doc.id, ...doc.data() }));
  const categories = sourceSnapshot.data().categoryMetadata;
  if (!Array.isArray(categories) || categories.length !== DEVOTIONAL_CATEGORY_IDS.length) {
    throw new DevotionalDatabaseError("Rollback source has incomplete category metadata", 409, "INVALID_ROLLBACK_SOURCE");
  }
  return { source: sourceSnapshot.data(), items: sortDevotionalEntries(items), categories, topicMetadata: sourceSnapshot.data().topicMetadata };
}

export async function rollbackDevotionalRelease(dbValue, sourceReleaseId, {
  actor: actorInput,
  operationId,
  reason,
  failAfterItems = null,
} = {}) {
  const db = database(dbValue);
  const actor = actorValue(actorInput);
  if (actor.role !== ROLE.SUPERADMIN) throw new DevotionalDatabaseError("Superadmin authorization is required", 403, "SUPERADMIN_REQUIRED");
  assertReleaseId(sourceReleaseId);
  if (typeof reason !== "string" || !reason.trim()) throw new DevotionalDatabaseError("Rollback reason is required", 400, "ROLLBACK_REASON_REQUIRED");
  const operation = await beginRelease(db, actor, operationId, { sourceReleaseId, acknowledgeRollback: true });
  if (["active", "superseded", "failed"].includes(operation.state)) return operation;
  try {
    const source = await loadReleaseItems(db, sourceReleaseId);
    await writeReleaseItems(db, operation.releaseId, source.items, { failAfterItems });
    const digest = devotionalReleaseDigest(source.items, source.categories, source.topicMetadata);
    if (digest !== source.source.contentDigest) throw new DevotionalDatabaseError("Rollback source digest is invalid", 409, "INVALID_ROLLBACK_SOURCE");
    await validateWrittenReleaseItems(db, operation.releaseId, { items: source.items, categories: source.categories, topicMetadata: source.topicMetadata, contentDigest: digest });
    await releaseRef(db, operation.releaseId).update({
      state: "built",
      contentCount: source.items.length,
      categoryCounts: source.source.categoryCounts,
      categoryMetadata: source.categories,
      ...(source.topicMetadata === undefined ? {} : { topicMetadata: source.topicMetadata }),
      contentDigest: digest,
      sourceReleaseId,
      rollbackReason: reason,
      builtAt: FieldValue.serverTimestamp(),
    });
    return activateRelease(db, { ...operation, state: "built" }, actor, { rollbackReason: reason });
  } catch (error) {
    return failRelease(db, operation.releaseId, operation.operationId, actor, error);
  }
}
