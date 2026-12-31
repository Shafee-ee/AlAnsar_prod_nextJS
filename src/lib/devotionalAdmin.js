import { authorizeRequest, AuthorizationError } from "@/lib/authorization";
import { adminDB } from "./firebaseAdmin.js";
import { ROLE } from "./roles.js";
import {
  DEVOTIONAL_CATEGORY_COLLECTION,
  DEVOTIONAL_COLLECTION,
  DEVOTIONAL_SEARCH_SCOPE_MAX,
  DevotionalDatabaseError,
  listDevotionalEntries,
} from "./devotionalDatabase.js";
import {
  DEVOTIONAL_CATALOG_COLLECTION,
  DEVOTIONAL_CATALOG_CURRENT_ID,
  DEVOTIONAL_OPERATION_COLLECTION,
  DEVOTIONAL_RELEASE_COLLECTION,
} from "./devotionalPublication.js";
import { getDevotionalEntry } from "./devotionalDatabase.js";
import { DEVOTIONAL_CATEGORY_IDS, canonicalDevotionalCategoryId, devotionalCategoryById } from "./devotionalCategories.js";
import { DEVOTIONAL_STATUS, DEVOTIONAL_STATUSES, hasUnpublishedChanges } from "./devotionalValidation.js";
import { sortDevotionalAdminEntries } from "./devotionalAdminOrdering.js";

const RELEASE_ID = /^release_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OPERATION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export class DevotionalAdminError extends Error {
  constructor(message, status = 400, code = "DEVOTIONAL_ADMIN_ERROR", details = undefined) {
    super(message);
    this.name = "DevotionalAdminError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function database(value) {
  return value || adminDB;
}

export function actorFromIdentity(identity) {
  const role = identity?.roles?.[0];
  if (typeof identity?.uid !== "string" || !identity.uid || ![ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN].includes(role)) {
    throw new DevotionalAdminError("An authorized devotional editor is required", 403, "ACTOR_REQUIRED");
  }
  return { uid: identity.uid, role };
}

export function withDevotionalAdmin(requiredRoles, handler) {
  return async function protectedDevotionalHandler(request, context) {
    try {
      const identity = await authorizeRequest(request, { requiredRoles });
      return await handler(request, { ...context, identity, actor: actorFromIdentity(identity) });
    } catch (error) {
      return devotionalAdminErrorResponse(error);
    }
  };
}

function safeDetails(error) {
  if (!error?.details || typeof error.details !== "object") return undefined;
  if (["STALE_REVISION"].includes(error.code)) {
    return Object.fromEntries(["expectedContentRevision", "actualContentRevision"]
      .filter((key) => error.details[key] !== undefined)
      .map((key) => [key, error.details[key]]));
  }
  if (["TARGET_ENTRY_STALE", "STALE_LIFECYCLE_STATE"].includes(error.code)) {
    return Object.fromEntries([
      "contentId", "action", "expectedStatus", "actualStatus", "expectedContentRevision",
      "actualContentRevision", "expectedTargetRevision", "actualPublishedRevision", "retryable",
    ].filter((key) => error.details[key] !== undefined).map((key) => [key, error.details[key]]));
  }
  if (["INVALID_CONTENT"].includes(error.code)) {
    return { errors: error.details.errors, warnings: error.details.warnings };
  }
  if (error.code === "TOPIC_DUPLICATE_NAME") return { headings: error.details.headings };
  if (["IMPORT_INVALID_ROWS", "IMPORT_EXACT_DUPLICATE", "IMPORT_DUPLICATE_CONFIRMATION_REQUIRED"].includes(error.code)) {
    return { rows: error.details.rows };
  }
  if (error.code === "SEARCH_SCOPE_TOO_LARGE") return { scopeLimit: error.details.scopeLimit };
  return undefined;
}

export function devotionalAdminErrorResponse(error) {
  const status = error instanceof AuthorizationError || error instanceof DevotionalAdminError || error instanceof DevotionalDatabaseError
    ? error.status : 500;
  const code = error instanceof AuthorizationError ? error.code || "UNAUTHORIZED" : error?.code || "DEVOTIONAL_ADMIN_UNAVAILABLE";
  const message = status >= 500
    ? "The devotional administration request failed."
    : error.message;
  if (status >= 500) console.error("Devotional administration request failed", error);
  const details = safeDetails(error);
  return Response.json({ error: { code, message, ...(details ? { details } : {}) } }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function readJson(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new DevotionalAdminError("A JSON object is required", 400, "INVALID_JSON");
  }
  return body;
}

export function parsePageSize(value) {
  if (value === null || value === undefined || value === "") return 25;
  const pageSize = Number(value);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new DevotionalAdminError("pageSize must be an integer between 1 and 100", 400, "INVALID_PAGE_SIZE");
  }
  return pageSize;
}

export function encodeCursor(cursor) {
  if (!cursor) return null;
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(value) {
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string" || value.length > 512) {
    throw new DevotionalAdminError("Invalid page cursor", 400, "INVALID_CURSOR");
  }
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) throw new Error("cursor");
    return decoded;
  } catch {
    throw new DevotionalAdminError("Invalid page cursor", 400, "INVALID_CURSOR");
  }
}

function categoryCounts(entries) {
  const counts = Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, {
    total: 0,
    draft: 0,
    published: 0,
    unpublished: 0,
    archived: 0,
  }]));
  entries.forEach((entry) => {
    const count = counts[canonicalDevotionalCategoryId(entry.categoryId)];
    if (!count) return;
    count.total += 1;
    if (DEVOTIONAL_STATUSES.includes(entry.status)) count[entry.status] += 1;
  });
  return counts;
}

export async function readAdminCategories(dbValue = undefined) {
  const db = database(dbValue);
  const [categoriesSnapshot, entriesSnapshot] = await Promise.all([
    db.collection(DEVOTIONAL_CATEGORY_COLLECTION).get(),
    db.collection(DEVOTIONAL_COLLECTION).get(),
  ]);
  const categories = DEVOTIONAL_CATEGORY_IDS.map((id) => {
    const snapshot = categoriesSnapshot.docs.find((doc) => doc.id === id);
    const category = devotionalCategoryById(id);
    return snapshot ? { ...snapshot.data(), categoryId: id, labelEn: category.labelEn, labelKn: category.labelKn, displayOrder: category.order } : null;
  });
  return {
    initialized: categories.every(Boolean),
    categories,
    counts: categoryCounts(entriesSnapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() }))),
    readCost: { categoryDocuments: categoriesSnapshot.size, entryDocuments: entriesSnapshot.size },
  };
}

function releaseProjection(releaseItem, entry) {
  if (!entry) return "unpublished";
  if (entry.status === DEVOTIONAL_STATUS.ARCHIVED || entry.status === DEVOTIONAL_STATUS.UNPUBLISHED) {
    return releaseItem ? "removal_pending" : entry.status === DEVOTIONAL_STATUS.ARCHIVED ? "archived" : "unpublished";
  }
  if (entry.status === DEVOTIONAL_STATUS.DRAFT) return "draft";
  if (entry.contentRevision !== entry.publishedRevision) return "unapproved_changes";
  if (!releaseItem || releaseItem.approvedRevision !== entry.publishedRevision) return "approved_awaiting_release";
  return "current";
}

async function currentReleaseItems(db) {
  const pointer = await db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID).get();
  if (!pointer.exists || !pointer.data()?.releaseId) return { pointer: null, items: new Map() };
  const releaseId = pointer.data().releaseId;
  const release = await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId).get();
  if (!release.exists || release.data().state !== "active") return { pointer: pointer.data(), items: new Map() };
  const items = await release.ref.collection("items").get();
  return { pointer: pointer.data(), items: new Map(items.docs.map((doc) => [doc.id, doc.data()])) };
}

export async function readAdminDevotional(dbValue, contentId) {
  const db = database(dbValue);
  const [entry, current] = await Promise.all([
    getDevotionalEntry(db, contentId),
    currentReleaseItems(db),
  ]);
  return {
    ...entry,
    publicationState: releaseProjection(current.items.get(entry.contentId), entry),
    currentRelease: current.pointer ? {
      releaseId: current.pointer.releaseId,
      releaseNumber: current.pointer.releaseNumber,
      contentDigest: current.pointer.contentDigest,
    } : null,
  };
}

export async function listAdminDevotionals(dbValue, options = {}) {
  const db = database(dbValue);
  const current = await currentReleaseItems(db);
  let result;
  let entries;
  if (options.status === "removal_pending") {
    const snapshot = await db.collection(DEVOTIONAL_COLLECTION)
      .where("status", "in", [DEVOTIONAL_STATUS.ARCHIVED, DEVOTIONAL_STATUS.UNPUBLISHED]).get();
    if (options.search !== undefined && (typeof options.search !== "string" || options.search.length > 80)) {
      throw new DevotionalDatabaseError("Search must be a string of at most 80 characters", 400, "INVALID_SEARCH");
    }
    if (options.search?.trim() && snapshot.size > DEVOTIONAL_SEARCH_SCOPE_MAX) {
      throw new DevotionalDatabaseError("The selected devotional search scope is too large; narrow the category or search", 413, "SEARCH_SCOPE_TOO_LARGE", { scopeLimit: DEVOTIONAL_SEARCH_SCOPE_MAX });
    }
    const searchTerm = (options.search || "").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
    const ordered = sortDevotionalAdminEntries(snapshot.docs.map((doc) => ({ contentId: doc.id, ...doc.data() }))
      .filter((entry) => (!options.categoryId || canonicalDevotionalCategoryId(entry.categoryId) === canonicalDevotionalCategoryId(options.categoryId))
        && (!options.topicId || entry.topicId === options.topicId)
        && releaseProjection(current.items.get(entry.contentId), entry) === "removal_pending"
        && (!searchTerm || [entry.headingEn, entry.headingKn].some((heading) => typeof heading === "string"
          && heading.toLocaleLowerCase("en-US").replace(/\s+/gu, " ").includes(searchTerm))))
      .map((entry) => ({ ...entry, publicationState: "removal_pending" })));
    const cursorIndex = options.startAfter?.contentId
      ? ordered.findIndex((entry) => entry.contentId === options.startAfter.contentId) : -1;
    if (options.startAfter && cursorIndex < 0) throw new DevotionalAdminError("Invalid devotional page cursor", 400, "INVALID_CURSOR");
    const start = cursorIndex + 1;
    const pageSize = Math.max(1, Math.min(100, Number(options.pageSize) || 25));
    entries = ordered.slice(start, start + pageSize);
    const last = entries.at(-1);
    result = {
      entries,
      nextCursor: start + pageSize < ordered.length && last ? { contentId: last.contentId } : null,
      search: searchTerm ? { scopeReadLimit: DEVOTIONAL_SEARCH_SCOPE_MAX, scopeCount: snapshot.size } : null,
    };
  } else {
    result = await listDevotionalEntries(db, { ...options, adminOrdering: true });
    entries = result.entries.map((entry) => ({
      ...entry,
      publicationState: releaseProjection(current.items.get(entry.contentId), entry),
    }));
  }
  return {
    ...result,
    entries,
    currentRelease: current.pointer ? {
      releaseId: current.pointer.releaseId,
      releaseNumber: current.pointer.releaseNumber,
      contentDigest: current.pointer.contentDigest,
    } : null,
    search: result.search ? { ...result.search, maxScope: DEVOTIONAL_SEARCH_SCOPE_MAX } : null,
  };
}

function assertOperationId(value, field = "operationId") {
  if (typeof value !== "string" || !OPERATION_ID.test(value)) {
    throw new DevotionalAdminError(`A valid ${field} is required`, 400, "INVALID_OPERATION_ID");
  }
}

export function assertReleaseId(value) {
  if (typeof value !== "string" || !RELEASE_ID.test(value)) {
    throw new DevotionalAdminError("Invalid release ID", 400, "INVALID_RELEASE_ID");
  }
}

export async function listAdminReleases(dbValue = undefined, { limit = 50 } = {}) {
  const db = database(dbValue);
  const [current, releases, operations, catalogState] = await Promise.all([
    db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID).get(),
    db.collection(DEVOTIONAL_RELEASE_COLLECTION).orderBy("createdAt", "desc").limit(limit).get(),
    db.collection(DEVOTIONAL_OPERATION_COLLECTION).orderBy("createdAt", "desc").limit(limit).get(),
    db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc("state").get(),
  ]);
  const currentData = current.exists ? current.data() : null;
  let activeItems = new Map();
  if (currentData?.releaseId) {
    const activeRelease = await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(currentData.releaseId).get();
    if (activeRelease.exists && activeRelease.data().state === "active") {
      const itemSnapshot = await activeRelease.ref.collection("items").get();
      activeItems = new Map(itemSnapshot.docs.map((doc) => [doc.id, doc.data()]));
    }
  }
  const entrySnapshot = await db.collection(DEVOTIONAL_COLLECTION).get();
  const readiness = {
    total: entrySnapshot.size,
    current: 0,
    approvedAwaitingRelease: 0,
    unapprovedChanges: 0,
    removalPending: 0,
    draft: 0,
    unpublished: 0,
    archived: 0,
  };
  entrySnapshot.docs.forEach((doc) => {
    const entry = { contentId: doc.id, ...doc.data() };
    const state = releaseProjection(activeItems.get(entry.contentId), entry);
    if (state === "current") readiness.current += 1;
    else if (state === "approved_awaiting_release") readiness.approvedAwaitingRelease += 1;
    else if (state === "unapproved_changes") readiness.unapprovedChanges += 1;
    else if (state === "removal_pending") readiness.removalPending += 1;
    else if (state === "draft") readiness.draft += 1;
    else if (state === "unpublished") readiness.unpublished += 1;
    else if (state === "archived") readiness.archived += 1;
  });
  const safeRelease = (doc) => {
    const data = doc.data();
    return {
      releaseId: doc.id,
      releaseNumber: data.releaseNumber,
      state: data.state,
      contentCount: data.contentCount,
      categoryCounts: data.categoryCounts,
      contentDigest: data.contentDigest,
      sourceReleaseId: data.sourceReleaseId ?? null,
      createdAt: data.createdAt,
      createdByRole: data.createdByRole,
      publishedAt: data.publishedAt ?? null,
      publishedBy: data.publishedBy ?? null,
      failureCode: data.failureCode ?? null,
    };
  };
  const safeOperation = (doc) => {
    const data = doc.data();
    return {
      operationId: doc.id,
      releaseId: data.releaseId ?? null,
      state: data.state,
      actorRole: data.actorRole,
      createdAt: data.createdAt,
      completedAt: data.completedAt ?? null,
      failureCode: data.failureCode ?? null,
    };
  };
  return {
    current: currentData ? {
      releaseId: currentData.releaseId,
      releaseNumber: currentData.releaseNumber,
      contentDigest: currentData.contentDigest,
      contentCount: currentData.contentCount,
      categoryCounts: currentData.categoryCounts || {},
      publishedAt: currentData.publishedAt ?? null,
    } : null,
    rollbackLock: catalogState.exists && catalogState.data().rollbackLock ? {
      releaseId: catalogState.data().rollbackLock.releaseId ?? null,
      sourceReleaseId: catalogState.data().rollbackLock.sourceReleaseId ?? null,
      reason: catalogState.data().rollbackLock.reason ?? null,
    } : null,
    readiness,
    releases: releases.docs.map(safeRelease),
    operations: operations.docs.map(safeOperation),
  };
}

export async function readAdminRelease(dbValue, releaseId) {
  assertReleaseId(releaseId);
  const snapshot = await database(dbValue).collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId).get();
  if (!snapshot.exists) throw new DevotionalAdminError("Release not found", 404, "RELEASE_NOT_FOUND");
  const data = snapshot.data();
  return {
    releaseId: snapshot.id,
    releaseNumber: data.releaseNumber,
    schemaVersion: data.schemaVersion,
    state: data.state,
    contentCount: data.contentCount,
    categoryCounts: data.categoryCounts,
    contentDigest: data.contentDigest,
    sourceReleaseId: data.sourceReleaseId ?? null,
    rollbackReason: data.rollbackReason ?? null,
    operationId: data.operationId,
    createdAt: data.createdAt,
    createdByRole: data.createdByRole,
    publishedAt: data.publishedAt ?? null,
    publishedBy: data.publishedBy ?? null,
    failureCode: data.failureCode ?? null,
  };
}

export async function readAdminOperation(dbValue, operationId) {
  assertOperationId(operationId);
  const snapshot = await database(dbValue).collection(DEVOTIONAL_OPERATION_COLLECTION).doc(operationId).get();
  if (!snapshot.exists) throw new DevotionalAdminError("Publication operation not found", 404, "OPERATION_NOT_FOUND");
  return { operationId: snapshot.id, ...snapshot.data() };
}

export { assertOperationId };
