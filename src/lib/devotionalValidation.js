import { createHash, randomUUID } from "node:crypto";

import {
  isKnownDevotionalCategoryId,
  devotionalCategoryById,
} from "./devotionalCategories.js";
import { validateMoulidBlocks } from "./devotionalStructure.js";
import { richTextDocumentToPlainText, validateRichTextDocument } from "./richText.js";

export const DEVOTIONAL_SCHEMA_VERSION = 1;
export const DEVOTIONAL_CONTENT_ID_PREFIX = "dv_";
export const DEVOTIONAL_REVISION_ID_PREFIX = "rev_";

export const DEVOTIONAL_STATUS = Object.freeze({
  DRAFT: "draft",
  PUBLISHED: "published",
  UNPUBLISHED: "unpublished",
  ARCHIVED: "archived",
});

export const DEVOTIONAL_STATUSES = Object.freeze(Object.values(DEVOTIONAL_STATUS));

// Firestore documents are limited to 1 MiB. This leaves a conservative margin
// for field names, metadata and encoding overhead while keeping textArabic as a
// single field. Revisions are separate documents and do not expand this limit.
export const DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES = 900_000;

export const DEVOTIONAL_CONTENT_ID_PATTERN = /^dv_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const DEVOTIONAL_REVISION_ID_PATTERN = /^rev_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const REQUIRED_ENTRY_FIELDS = Object.freeze([
  "categoryId",
  "headingEn",
  "headingKn",
  "textArabic",
  "displayOrder",
]);

const ALLOWED_TRANSITIONS = Object.freeze({
  [DEVOTIONAL_STATUS.DRAFT]: new Set([
    DEVOTIONAL_STATUS.DRAFT,
    DEVOTIONAL_STATUS.PUBLISHED,
    DEVOTIONAL_STATUS.ARCHIVED,
  ]),
  [DEVOTIONAL_STATUS.PUBLISHED]: new Set([
    DEVOTIONAL_STATUS.PUBLISHED,
    DEVOTIONAL_STATUS.UNPUBLISHED,
    DEVOTIONAL_STATUS.ARCHIVED,
  ]),
  [DEVOTIONAL_STATUS.UNPUBLISHED]: new Set([
    DEVOTIONAL_STATUS.UNPUBLISHED,
    DEVOTIONAL_STATUS.DRAFT,
    DEVOTIONAL_STATUS.PUBLISHED,
    DEVOTIONAL_STATUS.ARCHIVED,
  ]),
  [DEVOTIONAL_STATUS.ARCHIVED]: new Set([
    DEVOTIONAL_STATUS.ARCHIVED,
    DEVOTIONAL_STATUS.DRAFT,
  ]),
});

function utf8ByteLength(value) {
  return new TextEncoder().encode(value).length;
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function isValidContentId(value) {
  return typeof value === "string" && DEVOTIONAL_CONTENT_ID_PATTERN.test(value);
}

function isValidRevisionId(value) {
  return typeof value === "string" && DEVOTIONAL_REVISION_ID_PATTERN.test(value);
}

export function isDevotionalCategoryId(value) {
  return typeof value === "string" && isKnownDevotionalCategoryId(value);
}

export function createDevotionalContentId(uuidFactory = randomUUID) {
  const uuid = uuidFactory();
  if (typeof uuid !== "string" || !DEVOTIONAL_CONTENT_ID_PATTERN.test(`${DEVOTIONAL_CONTENT_ID_PREFIX}${uuid}`)) {
    throw new TypeError("uuidFactory must return a canonical UUID");
  }
  return `${DEVOTIONAL_CONTENT_ID_PREFIX}${uuid}`;
}

export function createDevotionalRevisionId(uuidFactory = randomUUID) {
  const uuid = uuidFactory();
  if (typeof uuid !== "string" || !DEVOTIONAL_REVISION_ID_PATTERN.test(`${DEVOTIONAL_REVISION_ID_PREFIX}${uuid}`)) {
    throw new TypeError("uuidFactory must return a canonical UUID");
  }
  return `${DEVOTIONAL_REVISION_ID_PREFIX}${uuid}`;
}

export function estimateDevotionalDocumentUtf8Bytes(entry) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) return Infinity;
  return utf8ByteLength(JSON.stringify(entry));
}

export function validateDevotionalDocumentSize(entry) {
  const bytes = estimateDevotionalDocumentUtf8Bytes(entry);
  return {
    valid: Number.isFinite(bytes) && bytes <= DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES,
    bytes,
    limit: DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES,
  };
}

export function validateRevisionReferences(entry) {
  const errors = [];
  const contentRevision = entry?.contentRevision;
  const publishedRevision = entry?.publishedRevision;

  if (!isValidRevisionId(contentRevision)) {
    errors.push("contentRevision must be a valid revision identifier");
  }

  if (publishedRevision !== null && !isValidRevisionId(publishedRevision)) {
    errors.push("publishedRevision must be null or a valid revision identifier");
  }

  if (entry?.status === DEVOTIONAL_STATUS.DRAFT && publishedRevision !== null) {
    errors.push("draft entries cannot reference a published revision");
  }

  if ([DEVOTIONAL_STATUS.PUBLISHED, DEVOTIONAL_STATUS.UNPUBLISHED].includes(entry?.status)
    && publishedRevision === null) {
    errors.push(`${entry.status} entries must reference an approved published revision`);
  }

  return { valid: errors.length === 0, errors };
}

export function hasUnpublishedChanges(entry) {
  if (!entry || !isValidRevisionId(entry.contentRevision)) return false;
  return entry.contentRevision !== entry.publishedRevision;
}

export function validateDevotionalEntry(entry, { requireIdentity = false, requireRevisions = false } = {}) {
  const errors = [];
  const warnings = [];

  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return { valid: false, errors: ["entry must be an object"], warnings };
  }

  for (const field of REQUIRED_ENTRY_FIELDS) {
    if (!(field in entry)) errors.push(`${field} is required`);
  }

  if (!isDevotionalCategoryId(entry.categoryId) || !devotionalCategoryById(entry.categoryId)) {
    errors.push("categoryId must be one of the approved devotional categories");
  }
  if (!isNonEmptyString(entry.headingEn)) errors.push("headingEn must be a non-empty string");
  if (!isNonEmptyString(entry.headingKn)) errors.push("headingKn must be a non-empty string");
  if (!isNonEmptyString(entry.textArabic)) errors.push("textArabic must be a non-empty string");
  for (const field of ["textEnglish", "textKannada"]) {
    if (entry[field] !== undefined && typeof entry[field] !== "string") errors.push(`${field} must be a string`);
  }
  for (const [plainField, richField] of [["textArabic", "richTextArabic"], ["textEnglish", "richTextEnglish"], ["textKannada", "richTextKannada"]]) {
    if (entry[richField] === undefined || entry[richField] === null) continue;
    const richValidation = validateRichTextDocument(entry[richField]);
    if (!richValidation.valid) errors.push(...richValidation.errors.map((message) => `${richField}: ${message}`));
    else if (richTextDocumentToPlainText(entry[richField]) !== entry[plainField]) errors.push(`${richField} must match ${plainField}`);
  }
  if (!isPositiveInteger(entry.displayOrder)) errors.push("displayOrder must be a positive integer");
  if (entry.moulidBlocks !== undefined && entry.moulidBlocks !== null) {
    if (!["adkar", "moulid", "qasida-baith", "aurad", "rathib-mala"].includes(entry.categoryId)) errors.push("moulidBlocks are only supported for structured devotional categories");
    const structured = validateMoulidBlocks(entry.moulidBlocks);
    errors.push(...structured.errors);
  }

  if (entry.sourceReference !== undefined && entry.sourceReference !== null
    && typeof entry.sourceReference !== "string") {
    errors.push("sourceReference must be a string or null");
  }

  for (const field of ["topicId", "topicLabelEn", "topicLabelKn"]) {
    if (entry[field] !== undefined && entry[field] !== null && typeof entry[field] !== "string") {
      errors.push(`${field} must be a string or null`);
    }
  }

  if (entry.status !== undefined && !DEVOTIONAL_STATUSES.includes(entry.status)) {
    errors.push("status must be a supported devotional status");
  }

  if (requireIdentity || entry.contentId !== undefined) {
    if (!isValidContentId(entry.contentId)) errors.push("contentId must be a valid permanent identifier");
  }

  if (requireRevisions || entry.contentRevision !== undefined || entry.publishedRevision !== undefined) {
    errors.push(...validateRevisionReferences(entry).errors);
  }

  const size = validateDevotionalDocumentSize(entry);
  if (!size.valid) errors.push(`entry exceeds the ${size.limit} UTF-8 byte document budget`);

  // Duplicate ordering is intentionally a warning. contentId is the stable
  // secondary key used by deterministic ordering helpers.
  if (entry.categoryId && isPositiveInteger(entry.displayOrder)) {
    warnings.push("duplicate category-local display orders must be reviewed during list validation");
  }

  return { valid: errors.length === 0, errors, warnings, size };
}

export function compareDevotionalEntries(left, right) {
  const categoryOrder = (entry) => devotionalCategoryById(entry?.categoryId)?.order ?? Number.MAX_SAFE_INTEGER;
  const categoryDifference = categoryOrder(left) - categoryOrder(right);
  if (categoryDifference !== 0) return categoryDifference;

  const orderDifference = (left?.displayOrder ?? Number.MAX_SAFE_INTEGER)
    - (right?.displayOrder ?? Number.MAX_SAFE_INTEGER);
  if (orderDifference !== 0) return orderDifference;

  return String(left?.contentId ?? "").localeCompare(String(right?.contentId ?? ""));
}

export function sortDevotionalEntries(entries) {
  return [...entries].sort(compareDevotionalEntries);
}

function duplicateDetectionValue(value) {
  return typeof value === "string"
    ? value.normalize("NFC").replace(/\s+/gu, " ").trim()
    : "";
}

export function devotionalFingerprintInput(entry) {
  const input = {
    categoryId: entry?.categoryId ?? "",
    headingEn: duplicateDetectionValue(entry?.headingEn).toLocaleLowerCase("en-US"),
    headingKn: duplicateDetectionValue(entry?.headingKn),
    // This derived value is only for duplicate detection. entry.textArabic is
    // never changed or replaced with this normalized representation.
    textArabic: duplicateDetectionValue(entry?.textArabic),
    sourceReference: duplicateDetectionValue(entry?.sourceReference),
  };
  for (const field of ["textEnglish", "textKannada", "richTextArabic", "richTextEnglish", "richTextKannada"]) {
    if (entry?.[field] !== undefined && entry?.[field] !== null) input[field] = entry[field];
  }
  return JSON.stringify(input);
}

export function devotionalFingerprint(entry) {
  return `sha256:${createHash("sha256").update(devotionalFingerprintInput(entry), "utf8").digest("hex")}`;
}

export function validateLifecycleTransition({ fromStatus = null, toStatus, currentEntry = null, nextEntry = null } = {}) {
  const errors = [];
  if (!DEVOTIONAL_STATUSES.includes(toStatus)) errors.push("toStatus must be a supported devotional status");
  if (fromStatus !== null && !DEVOTIONAL_STATUSES.includes(fromStatus)) {
    errors.push("fromStatus must be null or a supported devotional status");
  }

  if (errors.length) return { valid: false, errors };

  if (fromStatus === null) {
    if (toStatus !== DEVOTIONAL_STATUS.DRAFT) errors.push("new entries must begin as drafts");
    return { valid: errors.length === 0, errors };
  }

  if (!ALLOWED_TRANSITIONS[fromStatus].has(toStatus)) {
    errors.push(`invalid devotional lifecycle transition: ${fromStatus} -> ${toStatus}`);
  }

  if (toStatus === DEVOTIONAL_STATUS.PUBLISHED && fromStatus !== DEVOTIONAL_STATUS.PUBLISHED) {
    const approvedRevision = nextEntry?.publishedRevision;
    if (!isValidRevisionId(approvedRevision) || approvedRevision !== nextEntry?.contentRevision) {
      errors.push("publishing requires an explicitly approved revision matching contentRevision");
    }
  }

  if ([DEVOTIONAL_STATUS.UNPUBLISHED].includes(toStatus)
    && !isValidRevisionId(currentEntry?.publishedRevision)) {
    errors.push(`${toStatus} requires an existing publishedRevision`);
  }

  return { valid: errors.length === 0, errors };
}

export const DEVOTIONAL_ENTRY_FIELDS = Object.freeze({
  contentId: "contentId",
  schemaVersion: "schemaVersion",
  categoryId: "categoryId",
  headingEn: "headingEn",
  headingKn: "headingKn",
  textArabic: "textArabic",
  sourceReference: "sourceReference",
  displayOrder: "displayOrder",
  status: "status",
  contentRevision: "contentRevision",
  publishedRevision: "publishedRevision",
  sourceFingerprint: "sourceFingerprint",
  createdAt: "createdAt",
  createdBy: "createdBy",
  updatedAt: "updatedAt",
  updatedBy: "updatedBy",
  publishedAt: "publishedAt",
  publishedBy: "publishedBy",
  unpublishedAt: "unpublishedAt",
  unpublishedBy: "unpublishedBy",
  lastImportId: "lastImportId",
});
