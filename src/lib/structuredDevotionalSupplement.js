import { createHash } from "node:crypto";
import supplement from "../../AlAnsar_Structured_Devotionals_Supplement_v1.json" with { type: "json" };
import { validateDevotionalEntry } from "./devotionalValidation.js";
import { canonicalDevotionalCategoryId } from "./devotionalCategories.js";

export const STRUCTURED_SUPPLEMENT_SOURCE = "structured-devotionals-supplement-v1";
export const STRUCTURED_SUPPLEMENT_VERSION = "structured-supplement-v1";

export function structuredSupplementDigest(value = supplement) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

export function structuredSupplementExternalSourceId(recordId) {
  return `supplementv1_${createHash("sha256").update(`${STRUCTURED_SUPPLEMENT_VERSION}:${recordId}`).digest("hex")}`;
}

export function structuredSupplementTopicId(categoryId, topicKey) {
  return `supplementv1_${categoryId}_${topicKey}`;
}

function rowText(row) {
  return Array.isArray(row.hemistichs) && row.hemistichs.length === 2
    ? row.hemistichs
    : [row.arabic || "", ""];
}

export function mapStructuredWork(record) {
  const moulidBlocks = [];
  for (const chapter of record.chapters || []) {
    for (const section of chapter.sections || []) {
      const common = {
        chapterNumber: chapter.number,
        chapterHeadingEn: chapter.headingEn || null,
        chapterHeadingKn: chapter.headingKn || null,
        chapterSourceHeading: chapter.sourceHeading || null,
        chapterSourceUrl: chapter.sourceUrl || null,
        sectionId: section.id,
        sectionSourceType: section.sourceType,
        sectionSourceHeading: section.sourceHeading || null,
      };
      if (section.sourceType === "verse") {
        moulidBlocks.push({
          ...common,
          type: "baith",
          rows: (section.rows || []).map((row) => {
            const [left, right] = rowText(row);
            return {
              left,
              right: right || "—",
              chorus: Boolean(row.chorusCandidate),
              sourceRowId: row.rowId,
              sourceArabic: row.arabic,
              ...(row.hemistichs == null ? {} : { sourceHemistichs: row.hemistichs }),
              ...(row.repeatCount == null ? {} : { repeatCount: row.repeatCount }),
              ...(row.quranRef == null ? {} : { quranRef: row.quranRef }),
              ...(row.sourceProvider == null ? {} : { sourceProvider: row.sourceProvider }),
              ...(row.sourceRows == null ? {} : { sourceRows: row.sourceRows }),
              ...(row.chorusCandidate == null ? {} : { chorusCandidate: row.chorusCandidate }),
            };
          }),
        });
      } else {
        moulidBlocks.push({
          ...common,
          type: "prose",
          text: (section.rows || []).map((row) => row.arabic).filter((line) => typeof line === "string").join("\n"),
          rows: (section.rows || []).map((row) => ({
            sourceRowId: row.rowId,
            arabic: row.arabic,
            ...(row.repeatCount == null ? {} : { repeatCount: row.repeatCount }),
            ...(row.quranRef == null ? {} : { quranRef: row.quranRef }),
            ...(row.sourceProvider == null ? {} : { sourceProvider: row.sourceProvider }),
            ...(row.sourceRows == null ? {} : { sourceRows: row.sourceRows }),
          })),
        });
      }
    }
  }
  return {
    // Keep the source category in the stable topic namespace while assigning
    // new entries to the canonical category. Source IDs and block content stay intact.
    categoryId: canonicalDevotionalCategoryId(record.categoryKey),
    topicId: structuredSupplementTopicId(record.categoryKey, record.topicKey),
    topicLabelEn: record.topicLabelEn,
    topicLabelKn: record.topicLabelKn,
    headingEn: record.headingEn,
    headingKn: record.headingKn,
    textArabic: moulidBlocks.flatMap((block) => block.type === "prose" ? [block.text] : block.rows.map((row) => `${row.left}${row.right && row.right !== "—" ? ` ۞ ${row.right}` : ""}`)).join("\n\n"),
    moulidBlocks,
    sourceReference: record.sourceReference,
    displayOrder: record.displayOrder,
    status: "draft",
  };
}

export function auditStructuredSupplement(value = supplement) {
  const works = Array.isArray(value?.structuredWorkCandidates) ? value.structuredWorkCandidates : [];
  const errors = [];
  const ids = new Set();
  let rowCount = 0;
  const mappedWorks = works.map((work, index) => {
    if (ids.has(work.recordId)) errors.push(`Duplicate structured record ID ${work.recordId}`);
    ids.add(work.recordId);
    if (work.status !== "draft" || work.importEligibility !== "draft-only") errors.push(`${work.recordId} is not draft-only eligible`);
    const mapping = mapStructuredWork(work);
    const validation = validateDevotionalEntry(mapping);
    errors.push(...validation.errors.map((error) => `${work.recordId}: ${error}`));
    rowCount += (work.chapters || []).reduce((chapterTotal, chapter) => chapterTotal + (chapter.sections || []).reduce((sectionTotal, section) => sectionTotal + (section.rows || []).length, 0), 0);
    return { recordId: work.recordId, headingEn: work.headingEn, headingKn: work.headingKn, categoryId: mapping.categoryId, sourceCategoryId: work.categoryKey, topicId: mapping.topicId, chapters: work.chapters?.length || 0, blocks: mapping.moulidBlocks.length, rows: (work.chapters || []).reduce((n, c) => n + (c.sections || []).reduce((m, s) => m + (s.rows || []).length, 0), 0), mapped: mapping };
  });
  return { valid: errors.length === 0 && works.length === 8, errors: works.length === 8 ? errors : [...errors, `Expected 8 eligible structured works; found ${works.length}`], workCount: works.length, rowCount, withheldCount: value?.withheldStructuredWorkCandidates?.length || 0, acquisitionQueueExcluded: value?.sourceAcquisitionQueue?.length || 0, topicCount: value?.topics?.length || 0, mappedWorks, digest: structuredSupplementDigest(value) };
}

export function readStructuredSupplement() { return supplement; }
