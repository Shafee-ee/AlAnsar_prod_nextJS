import assert from "node:assert/strict";
import test from "node:test";

import { DEVOTIONAL_CATEGORY_IDS } from "../src/lib/devotionalCategories.js";
import {
  DEVOTIONAL_CONTENT_ID_PATTERN,
  DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES,
  DEVOTIONAL_REVISION_ID_PATTERN,
  DEVOTIONAL_STATUS,
  compareDevotionalEntries,
  createDevotionalContentId,
  createDevotionalRevisionId,
  devotionalFingerprint,
  hasUnpublishedChanges,
  sortDevotionalEntries,
  validateDevotionalDocumentSize,
  validateDevotionalEntry,
  validateLifecycleTransition,
  validateRevisionReferences,
} from "../src/lib/devotionalValidation.js";
import { clearStaleDevotionalRichTextCompanions, normalizeDevotionalRichContent } from "../src/lib/richText.js";

const revisionA = "rev_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b";
const revisionB = "rev_118f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b";
const contentA = "dv_018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b";

function entry(overrides = {}) {
  return {
    contentId: contentA,
    schemaVersion: 1,
    categoryId: "jalsa",
    headingEn: "Opening Jalsa Dua",
    headingKn: "ಆರಂಭಿಕ ಜಲ್ಸಾ ದುಆ",
    textArabic: "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي",
    sourceReference: "Approved manuscript",
    displayOrder: 12,
    status: DEVOTIONAL_STATUS.DRAFT,
    contentRevision: revisionA,
    publishedRevision: null,
    ...overrides,
  };
}

test("all eleven stable categories validate", () => {
  assert.equal(DEVOTIONAL_CATEGORY_IDS.length, 11);
  for (const categoryId of DEVOTIONAL_CATEGORY_IDS) {
    assert.equal(validateDevotionalEntry(entry({ categoryId })).valid, true, categoryId);
  }
});

test("rejects invalid categories and missing bilingual headings", () => {
  const result = validateDevotionalEntry(entry({ categoryId: "quran", headingEn: "", headingKn: null }));
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes("categoryId")));
  assert.ok(result.errors.some((error) => error.includes("headingEn")));
  assert.ok(result.errors.some((error) => error.includes("headingKn")));
});

test("preserves exact Arabic Unicode, whitespace and multiline content", () => {
  const textArabic = "  اللَّهُمَّ\r\nرَبِّ اغْفِرْ لِي  ";
  const candidate = entry({ textArabic });
  assert.equal(validateDevotionalEntry(candidate).valid, true);
  assert.equal(candidate.textArabic, textArabic);
});

test("validates Dua rich companions against synchronized plain Arabic and translated text", () => {
  const richTextArabic = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "rtl" }, content: [{ type: "text", text: "اللَّهُمَّ", marks: [{ type: "bold" }] }] }] };
  const richTextEnglish = { type: "doc", content: [{ type: "paragraph", attrs: { direction: "ltr" }, content: [{ type: "text", text: "O Allah", marks: [{ type: "italic" }] }] }] };
  const normalized = normalizeDevotionalRichContent({ textArabic: "out of date", textEnglish: "", textKannada: "", richTextArabic, richTextEnglish });
  assert.equal(normalized.textArabic, "اللَّهُمَّ");
  assert.equal(normalized.textEnglish, "O Allah");
  assert.deepEqual(normalized.richTextArabic, richTextArabic);
  assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", ...normalized })).valid, true);
  assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", ...normalized, textArabic: "different" })).valid, false);
});

test("empty translation rich documents are valid and plain-only translation edits clear stale companions", () => {
  const empty = { type: "doc", content: [{ type: "paragraph", content: [] }] };
  const base = entry({ categoryId: "dua", textEnglish: "", textKannada: "", richTextEnglish: empty, richTextKannada: empty });
  assert.equal(validateDevotionalEntry(base).valid, true);

  const english = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Old English" }] }] };
  const kannada = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ಹಳೆಯ ಕನ್ನಡ" }] }] };
  const current = { richTextEnglish: english, richTextKannada: kannada };
  const cleared = clearStaleDevotionalRichTextCompanions(current, { textEnglish: "", textKannada: "" });
  assert.deepEqual(cleared, { textEnglish: "", textKannada: "", richTextEnglish: null, richTextKannada: null });
  assert.equal(validateDevotionalEntry({ ...base, ...cleared }).valid, true);

  const changedEnglish = clearStaleDevotionalRichTextCompanions(current, { textEnglish: "New plain English" });
  assert.deepEqual(changedEnglish, { textEnglish: "New plain English", richTextEnglish: null });
  assert.deepEqual(clearStaleDevotionalRichTextCompanions({}, { textKannada: "" }), { textKannada: "" });
});

test("English and Kannada translations validate independently as optional content", () => {
  const empty = { type: "doc", content: [{ type: "paragraph", content: [] }] };
  const document = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const variants = [
    { textEnglish: "", textKannada: "", richTextEnglish: empty, richTextKannada: empty },
    { textEnglish: "English meaning", textKannada: "", richTextEnglish: document("English meaning"), richTextKannada: empty },
    { textEnglish: "", textKannada: "ಕನ್ನಡ ಅರ್ಥ", richTextEnglish: empty, richTextKannada: document("ಕನ್ನಡ ಅರ್ಥ") },
    { textEnglish: "English meaning", textKannada: "ಕನ್ನಡ ಅರ್ಥ", richTextEnglish: document("English meaning"), richTextKannada: document("ಕನ್ನಡ ಅರ್ಥ") },
  ];
  for (const translations of variants) {
    assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", ...translations })).valid, true);
  }
  assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", headingEn: "", ...variants[0] })).valid, false);
  assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", textArabic: "", ...variants[0] })).valid, false);
});

test("rich-only translations are normalized with plain text before persistence", () => {
  const richEnglish = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Formatted meaning" }] }] };
  const normalized = normalizeDevotionalRichContent({ richTextEnglish: richEnglish });
  assert.equal(normalized.textEnglish, "Formatted meaning");
  assert.deepEqual(normalized.richTextEnglish, richEnglish);
  assert.equal(validateDevotionalEntry(entry({ categoryId: "dua", ...normalized })).valid, true);
  const richOnlyUnnormalized = validateDevotionalEntry(entry({ categoryId: "dua", richTextEnglish: richEnglish }));
  assert.equal(richOnlyUnnormalized.valid, false);
  assert.ok(richOnlyUnnormalized.errors.some((error) => error.includes("richTextEnglish must match textEnglish")));
});

test("rejects empty Arabic content and invalid display orders", () => {
  const empty = validateDevotionalEntry(entry({ textArabic: " \n\t" }));
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.some((error) => error.includes("textArabic")));

  for (const displayOrder of [0, -1, 1.5, "1", null]) {
    const result = validateDevotionalEntry(entry({ displayOrder }));
    assert.equal(result.valid, false, String(displayOrder));
  }
});

test("generates stable content and revision identifier formats", () => {
  const uuid = "018f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b";
  assert.match(createDevotionalContentId(() => uuid), DEVOTIONAL_CONTENT_ID_PATTERN);
  assert.match(createDevotionalRevisionId(() => uuid), DEVOTIONAL_REVISION_ID_PATTERN);
  assert.throws(() => createDevotionalContentId(() => "not-a-uuid"), /canonical UUID/);
});

test("fingerprints are deterministic and do not mutate stored Arabic text", () => {
  const first = entry({ textArabic: "اللَّهُمَّ\nرَبِّ" });
  const equivalent = entry({ textArabic: "  اللَّهُمَّ   رَبِّ " });
  assert.equal(devotionalFingerprint(first), devotionalFingerprint(equivalent));
  assert.equal(first.textArabic, "اللَّهُمَّ\nرَبِّ");
});

test("sorts by category, display order and content ID deterministically", () => {
  const entries = [
    entry({ contentId: "dv_218f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b", categoryId: "jalsa", displayOrder: 1 }),
    entry({ contentId: "dv_118f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b", categoryId: "jalsa", displayOrder: 1 }),
    entry({ contentId: "dv_318f1a2b-3c4d-5e6f-8a9b-0c1d2e3f4a5b", categoryId: "adkar", displayOrder: 99 }),
  ];
  assert.deepEqual(sortDevotionalEntries(entries).map(({ contentId }) => contentId), [
    entries[2].contentId,
    entries[1].contentId,
    entries[0].contentId,
  ]);
  assert.equal(compareDevotionalEntries(entries[0], entries[1]) > 0, true);
});

test("enforces the conservative UTF-8 document byte boundary", () => {
  const small = entry({ textArabic: "ا".repeat(100) });
  assert.equal(validateDevotionalDocumentSize(small).valid, true);

  const large = entry({ textArabic: "ا".repeat(DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES) });
  const result = validateDevotionalDocumentSize(large);
  assert.equal(result.valid, false);
  assert.ok(result.bytes > DEVOTIONAL_MAX_DOCUMENT_UTF8_BYTES);
  assert.equal(validateDevotionalEntry(large).valid, false);
});

test("validates editable and published revision separation", () => {
  assert.equal(validateRevisionReferences(entry()).valid, true);
  assert.equal(hasUnpublishedChanges(entry()), true);
  assert.equal(hasUnpublishedChanges(entry({
    status: DEVOTIONAL_STATUS.PUBLISHED,
    publishedRevision: revisionA,
  })), false);

  const published = entry({
    status: DEVOTIONAL_STATUS.PUBLISHED,
    publishedRevision: revisionA,
  });
  assert.equal(validateDevotionalEntry(published, { requireRevisions: true }).valid, true);
  assert.equal(validateRevisionReferences(entry({ contentRevision: "bad" })).valid, false);
  assert.equal(validateRevisionReferences(entry({
    status: DEVOTIONAL_STATUS.DRAFT,
    publishedRevision: revisionA,
  })).valid, false);
  assert.equal(validateRevisionReferences(entry({
    status: DEVOTIONAL_STATUS.PUBLISHED,
    publishedRevision: null,
  })).valid, false);
  assert.equal(validateRevisionReferences(entry({ publishedRevision: "bad" })).valid, false);
  assert.equal(validateRevisionReferences(entry({
    status: DEVOTIONAL_STATUS.PUBLISHED,
    contentRevision: revisionB,
    publishedRevision: revisionB,
  })).valid, true);
});

test("validates lifecycle transitions and requires explicit publication approval", () => {
  assert.equal(validateLifecycleTransition({ fromStatus: null, toStatus: DEVOTIONAL_STATUS.DRAFT }).valid, true);
  assert.equal(validateLifecycleTransition({ fromStatus: null, toStatus: DEVOTIONAL_STATUS.PUBLISHED }).valid, false);
  assert.equal(validateLifecycleTransition({
    fromStatus: DEVOTIONAL_STATUS.DRAFT,
    toStatus: DEVOTIONAL_STATUS.PUBLISHED,
    nextEntry: entry({ status: DEVOTIONAL_STATUS.PUBLISHED, publishedRevision: null }),
  }).valid, false);
  assert.equal(validateLifecycleTransition({
    fromStatus: DEVOTIONAL_STATUS.DRAFT,
    toStatus: DEVOTIONAL_STATUS.PUBLISHED,
    nextEntry: entry({ status: DEVOTIONAL_STATUS.PUBLISHED, publishedRevision: revisionA }),
  }).valid, true);
  assert.equal(validateLifecycleTransition({
    fromStatus: DEVOTIONAL_STATUS.PUBLISHED,
    toStatus: DEVOTIONAL_STATUS.PUBLISHED,
    currentEntry: entry({ status: DEVOTIONAL_STATUS.PUBLISHED, publishedRevision: revisionA }),
    nextEntry: entry({ status: DEVOTIONAL_STATUS.PUBLISHED, contentRevision: revisionB, publishedRevision: revisionA }),
  }).valid, true);
  assert.equal(validateLifecycleTransition({
    fromStatus: DEVOTIONAL_STATUS.PUBLISHED,
    toStatus: DEVOTIONAL_STATUS.UNPUBLISHED,
    currentEntry: entry({ status: DEVOTIONAL_STATUS.PUBLISHED, publishedRevision: revisionA }),
  }).valid, true);
  assert.equal(validateLifecycleTransition({
    fromStatus: DEVOTIONAL_STATUS.DRAFT,
    toStatus: DEVOTIONAL_STATUS.UNPUBLISHED,
  }).valid, false);
});
