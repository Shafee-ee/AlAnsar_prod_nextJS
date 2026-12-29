import { adminDB } from "./firebaseAdmin.js";
import {
  devotionalReleaseDigest,
  DEVOTIONAL_CATALOG_COLLECTION,
  DEVOTIONAL_CATALOG_CURRENT_ID,
  DEVOTIONAL_RELEASE_COLLECTION,
} from "./devotionalPublication.js";
import {
  DEVOTIONAL_SCHEMA_VERSION,
  DEVOTIONAL_STATUS,
  sortDevotionalEntries,
  validateDevotionalEntry,
} from "./devotionalValidation.js";
import { DEVOTIONAL_CATEGORIES, DEVOTIONAL_CATEGORY_IDS, canonicalDevotionalCategoryId, isKnownDevotionalCategoryId } from "./devotionalCategories.js";

export class DevotionalPublicReadError extends Error {
  constructor(message, status, code, details = undefined) {
    super(message);
    this.name = "DevotionalPublicReadError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function database(value) {
  return value || adminDB;
}

function timestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

function assertReleaseId(value) {
  if (typeof value !== "string" || !/^release_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new DevotionalPublicReadError("The release identifier is invalid.", 400, "INVALID_RELEASE_ID");
  }
}

function publicMetadata(release) {
  const categoryCounts = Object.fromEntries(DEVOTIONAL_CATEGORY_IDS.map((id) => [id, 0]));
  for (const [categoryId, count] of Object.entries(release.categoryCounts || {})) {
    const canonicalId = canonicalDevotionalCategoryId(categoryId);
    if (Object.hasOwn(categoryCounts, canonicalId)) categoryCounts[canonicalId] += count;
  }
  return {
    releaseId: release.releaseId,
    releaseNumber: release.releaseNumber,
    schemaVersion: release.schemaVersion,
    publishedAt: timestamp(release.publishedAt),
    contentCount: release.contentCount,
    categoryCounts,
    contentDigest: release.contentDigest,
  };
}

function publicCategories(categories) {
  return DEVOTIONAL_CATEGORIES.map((category) => ({
    categoryId: category.id,
    labelEn: category.labelEn,
    labelKn: category.labelKn,
    displayOrder: category.order,
    active: true,
  }));
}

function publicItems(items) {
  return items.map(({ contentId, approvedRevision, categoryId, topicId, topicLabelEn, topicLabelKn, headingEn, headingKn, textArabic, textEnglish, textKannada, richTextArabic, richTextEnglish, richTextKannada, moulidBlocks, displayOrder, sourceReference }) => ({
    contentId,
    approvedRevision,
    categoryId: canonicalDevotionalCategoryId(categoryId),
    ...(topicId ? { topicId, topicLabelEn: topicLabelEn ?? null, topicLabelKn: topicLabelKn ?? null } : {}),
    headingEn,
    headingKn,
    textArabic,
    ...(textEnglish === undefined ? {} : { textEnglish }),
    ...(textKannada === undefined ? {} : { textKannada }),
    ...(richTextArabic === undefined ? {} : { richTextArabic }),
    ...(richTextEnglish === undefined ? {} : { richTextEnglish }),
    ...(richTextKannada === undefined ? {} : { richTextKannada }),
    ...(moulidBlocks === undefined ? {} : { moulidBlocks }),
    displayOrder,
    ...(sourceReference == null ? {} : { sourceReference }),
  }));
}

function publicTopics(topics = []) {
  return topics.map(({ topicId, categoryId, labelEn, labelKn, displayOrder, active }) => ({
    topicId,
    categoryId: canonicalDevotionalCategoryId(categoryId),
    labelEn,
    labelKn: categoryId === "dua" && topicId === "quranic" ? "ಕುರ್‌ಆನಿನ ದುಆಗಳು" : labelKn,
    displayOrder,
    active,
  }));
}

function legacyTopics(items) {
  const map = new Map();
  for (const item of items) {
    if (!item.topicId || map.has(item.topicId)) continue;
    map.set(item.topicId, {
      topicId: item.topicId,
      categoryId: item.categoryId,
      labelEn: item.topicLabelEn || item.topicId,
      labelKn: item.topicLabelKn || item.topicLabelEn || item.topicId,
      displayOrder: item.displayOrder,
      active: true,
    });
  }
  return [...map.values()];
}

function validateReleaseMetadata(release, releaseId) {
  if (!release || release.releaseId !== releaseId || !["active", "superseded"].includes(release.state)
    || !release.publishedAt || release.schemaVersion !== DEVOTIONAL_SCHEMA_VERSION
    || !Number.isInteger(release.releaseNumber) || release.releaseNumber < 1
    || !Number.isInteger(release.contentCount) || release.contentCount < 0
    || !release.categoryCounts || typeof release.contentDigest !== "string") {
    throw new DevotionalPublicReadError("The requested release is unavailable.", 404, "RELEASE_UNAVAILABLE");
  }
}

async function releaseById(db, releaseId) {
  assertReleaseId(releaseId);
  const snapshot = await db.collection(DEVOTIONAL_RELEASE_COLLECTION).doc(releaseId).get();
  if (!snapshot.exists) throw new DevotionalPublicReadError("The requested release is unavailable.", 404, "RELEASE_UNAVAILABLE");
  const release = snapshot.data();
  validateReleaseMetadata(release, releaseId);
  return { release, ref: snapshot.ref };
}

export async function readPublishedDevotionalManifest(dbValue) {
  const db = database(dbValue);
  const pointerSnapshot = await db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID).get();
  const snapshotInfo = { path: "/api/devotionals/snapshot", releaseIdParam: "releaseId", versionParam: "version" };
  if (!pointerSnapshot.exists || !pointerSnapshot.data()?.releaseId) {
    return { schemaVersion: DEVOTIONAL_SCHEMA_VERSION, activeRelease: false, release: null, snapshot: snapshotInfo };
  }
  const pointer = pointerSnapshot.data();
  const { release } = await releaseById(db, pointer.releaseId);
  if (release.state !== "active") {
    throw new DevotionalPublicReadError("The published devotional release is temporarily unavailable.", 503, "ACTIVE_RELEASE_UNAVAILABLE");
  }
  return { schemaVersion: DEVOTIONAL_SCHEMA_VERSION, activeRelease: true, release: publicMetadata(release), snapshot: snapshotInfo };
}

async function resolveRequestedRelease(db, options = {}) {
  const requestedId = options.releaseId;
  const requestedVersion = options.version;
  if (requestedId !== undefined && requestedId !== null) return releaseById(db, requestedId);
  if (requestedVersion !== undefined && requestedVersion !== null) {
    if (!/^[1-9][0-9]*$/.test(String(requestedVersion))) {
      throw new DevotionalPublicReadError("The release version is invalid.", 400, "INVALID_RELEASE_VERSION");
    }
    const query = await db.collection(DEVOTIONAL_RELEASE_COLLECTION)
      .where("releaseNumber", "==", Number(requestedVersion)).limit(1).get();
    if (!query.docs[0]) throw new DevotionalPublicReadError("The requested release is unavailable.", 404, "RELEASE_UNAVAILABLE");
    return releaseById(db, query.docs[0].id);
  }
  const pointerSnapshot = await db.collection(DEVOTIONAL_CATALOG_COLLECTION).doc(DEVOTIONAL_CATALOG_CURRENT_ID).get();
  if (!pointerSnapshot.exists || !pointerSnapshot.data()?.releaseId) {
    throw new DevotionalPublicReadError("No devotional release is currently published.", 404, "NO_ACTIVE_RELEASE");
  }
  const result = await releaseById(db, pointerSnapshot.data().releaseId);
  if (result.release.state !== "active") {
    throw new DevotionalPublicReadError("No devotional release is currently published.", 404, "NO_ACTIVE_RELEASE");
  }
  return result;
}

export async function readPublishedDevotionalSnapshot(dbValue, options = {}) {
  const db = database(dbValue);
  const { release, ref } = await resolveRequestedRelease(db, options);
  const [categoryMetadata, itemSnapshot] = [release.categoryMetadata, await ref.collection("items").get()];
  if (!Array.isArray(categoryMetadata) || categoryMetadata.length !== DEVOTIONAL_CATEGORY_IDS.length
    || new Set(categoryMetadata.map((category) => category.categoryId)).size !== categoryMetadata.length) {
    throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_INCONSISTENT");
  }
  const rawItems = itemSnapshot.docs.map((doc) => {
    const data = doc.data();
    if (data.contentId !== doc.id) {
      throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_ITEM_ID_MISMATCH");
    }
    return data;
  });
  const items = sortDevotionalEntries(rawItems);
  if (items.length !== release.contentCount) {
    throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_COUNT_MISMATCH");
  }
  const categoryIds = categoryMetadata.map((category) => category.categoryId);
  if (categoryIds.some((id) => !isKnownDevotionalCategoryId(id))) {
    throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_CATEGORY_MISMATCH");
  }
  const categoryCounts = Object.fromEntries(categoryIds.map((id) => [id, 0]));
  for (const item of items) {
    if (!Object.hasOwn(categoryCounts, item.categoryId)) {
      throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_CATEGORY_MISMATCH");
    }
    const validation = validateDevotionalEntry({
      ...item,
      status: DEVOTIONAL_STATUS.PUBLISHED,
      contentRevision: item.approvedRevision,
      publishedRevision: item.approvedRevision,
    }, { requireIdentity: true, requireRevisions: true });
    if (!validation.valid) {
      throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_ITEM_INVALID");
    }
    categoryCounts[item.categoryId] += 1;
  }
  const storedCategoryCounts = Object.fromEntries(Object.keys(categoryCounts).sort().map((id) => [id, release.categoryCounts?.[id] ?? 0]));
  const actualCategoryCounts = Object.fromEntries(Object.keys(categoryCounts).sort().map((id) => [id, categoryCounts[id]]));
  if (JSON.stringify(actualCategoryCounts) !== JSON.stringify(storedCategoryCounts)
    || devotionalReleaseDigest(items, categoryMetadata, release.topicMetadata) !== release.contentDigest) {
    throw new DevotionalPublicReadError("The requested release is inconsistent.", 409, "RELEASE_DIGEST_MISMATCH");
  }
  return {
    ...publicMetadata(release),
    categories: publicCategories(categoryMetadata),
    topics: publicTopics(release.topicMetadata ?? legacyTopics(items)),
    entries: publicItems(items),
  };
}
