import assert from "node:assert/strict";
import test from "node:test";
import { auditStructuredSupplement, mapStructuredWork, readStructuredSupplement, structuredSupplementExternalSourceId, structuredSupplementTopicId } from "../src/lib/structuredDevotionalSupplement.js";

test("structured supplement dry-run validates eight eligible works and excludes withheld/queue data", () => {
  const report = auditStructuredSupplement();
  assert.equal(report.valid, true, report.errors.join("; "));
  assert.equal(report.workCount, 8);
  assert.equal(report.rowCount, 417);
  assert.equal(report.withheldCount, 1);
  assert.equal(report.acquisitionQueueExcluded, 8);
  assert.equal(report.topicCount, 5);
});

test("mapping keeps bilingual headings, source reference, chapters, Arabic rows and repetition metadata", () => {
  const dataset = readStructuredSupplement();
  for (const work of dataset.structuredWorkCandidates) {
    const mapped = mapStructuredWork(work);
    assert.equal(mapped.categoryId, work.categoryKey === "aurad" ? "adkar" : work.categoryKey);
    assert.equal(mapped.headingEn, work.headingEn);
    assert.equal(mapped.headingKn, work.headingKn);
    assert.equal(mapped.sourceReference, work.sourceReference);
    assert.equal(mapped.status, "draft");
    assert.equal(mapped.moulidBlocks.length, work.chapters.reduce((count, chapter) => count + chapter.sections.length, 0));
    assert.equal(mapped.moulidBlocks[0].chapterNumber, work.chapters[0].number);
    assert.equal(mapped.moulidBlocks[0].chapterSourceUrl, work.chapters[0].sourceUrl);
    const sourceRows = work.chapters.flatMap((chapter) => chapter.sections.flatMap((section) => section.rows));
    const mappedRows = mapped.moulidBlocks.flatMap((block) => block.rows || []);
    assert.equal(mappedRows.length, sourceRows.length, work.recordId);
    for (const sourceRow of sourceRows) {
      const sourceChapter = work.chapters.find((chapter) => chapter.sections.some((section) => section.rows.includes(sourceRow)));
      const sourceSection = sourceChapter.sections.find((section) => section.rows.includes(sourceRow));
      const target = mapped.moulidBlocks.find((block) => block.chapterNumber === sourceChapter.number && block.sectionId === sourceSection.id).rows.find((row) => row.sourceRowId === sourceRow.rowId);
      assert.ok(target, `${work.recordId}:${sourceRow.rowId}`);
      if (sourceRow.arabic && target.sourceArabic) assert.equal(target.sourceArabic, sourceRow.arabic);
      if (sourceRow.hemistichs) assert.deepEqual(target.sourceHemistichs, sourceRow.hemistichs);
      if (sourceRow.hemistichs) {
        assert.equal(target.right, sourceRow.hemistichs[0]);
        assert.equal(target.left, sourceRow.hemistichs[1]);
      }
      if (sourceRow.repeatCount != null) assert.equal(target.repeatCount, sourceRow.repeatCount);
    }
  }
  const ratib = mapStructuredWork(dataset.structuredWorkCandidates.find((work) => work.recordId === "classical-ratib-al-haddad"));
  assert.ok(ratib.moulidBlocks.flatMap((block) => block.rows).some((row) => row.repeatCount === 250));
  const paragraphs = mapStructuredWork(dataset.structuredWorkCandidates.find((work) => work.recordId === "jihati-mandhumat-asmaul-husna"));
  assert.ok(paragraphs.moulidBlocks.some((block) => block.type === "prose" && block.text.trim()));
});

test("structured supplement source and topic identifiers are stable and namespaced", () => {
  assert.equal(structuredSupplementExternalSourceId("classical-burdah"), structuredSupplementExternalSourceId("classical-burdah"));
  assert.match(structuredSupplementExternalSourceId("classical-burdah"), /^supplementv1_[a-f0-9]{64}$/);
  assert.equal(structuredSupplementTopicId("aurad", "names-of-allah"), "supplementv1_aurad_names-of-allah");
});
