import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DEVOTIONAL_CATEGORIES } from "../src/lib/devotionalCategories.js";
import { assessPdfExtraction, extractPdfPage, extractPdfTextItems, isPdfFile, joinExtractedPdfPages, needsArabicOcr } from "../src/lib/devotionalPdfImport.js";
import { describeDevotionalPdfDraftError, validateDevotionalPdfMultiEntries } from "../src/lib/devotionalPdfMultiSave.js";
import { isValidDevotionalPdfSourceMetadata } from "../src/lib/devotionalPdfSourceMetadata.js";
import { parseMoulidPaste } from "../src/lib/devotionalStructure.js";

function embeddedPdfPage(text) {
  return { getTextContent: async () => ({ items: [{ str: text }] }) };
}

function scannedPdfPage() {
  return {
    getTextContent: async () => ({ items: [] }),
    getViewport: ({ scale }) => ({ width: 100 * scale, height: 120 * scale }),
    render: async () => ({ promise: Promise.resolve() }),
  };
}

test("PDF validation and extraction preserve embedded Arabic marks and item order", async () => {
  assert.equal(isPdfFile({ name: "source.pdf", type: "application/octet-stream" }), true);
  assert.equal(isPdfFile({ name: "source.docx", type: "application/pdf" }), true);
  assert.equal(isPdfFile({ name: "source.txt", type: "text/plain" }), false);
  const source = "اللَّهُمَّ رَبِّ اغْفِرْ لِي";
  assert.equal(extractPdfTextItems([{ str: "اللَّهُمَّ" }, { str: "رَبِّ اغْفِرْ لِي" }]), "اللَّهُمَّ\nرَبِّ اغْفِرْ لِي");
  assert.equal(needsArabicOcr(source), false);
  assert.deepEqual(await extractPdfPage({ getPage: async () => embeddedPdfPage(source) }, 1, {}), {
    pageNumber: 1, status: "done", text: source, method: "embedded", confidence: null,
    arabicCharacters: [...source.matchAll(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/gu)].length, uncertain: false,
  });
});

test("scanned pages require a user-selected region instead of sending the whole page to OCR", async () => {
  const result = await extractPdfPage({ getPage: async () => scannedPdfPage() }, 2);
  assert.equal(result.status, "needs-region");
  assert.equal(result.method, "region-required");
  assert.equal(result.pageNumber, 2);
  assert.equal(result.text, "");
  assert.equal(result.uncertain, true);
});

test("mixed embedded and scanned pages keep their order after selected-region transcription", async () => {
  const embedded = await extractPdfPage({ getPage: async () => embeddedPdfPage("الحمد لله رب العالمين") }, 1);
  const scanned = await extractPdfPage({ getPage: async () => scannedPdfPage() }, 2);
  const selectedRegion = { ...scanned, status: "done", method: "gemini-region", text: "رَبِّ اغْفِرْ لِي" };
  assert.equal(joinExtractedPdfPages([selectedRegion, embedded]), "الحمد لله رب العالمين\n\nرَبِّ اغْفِرْ لِي");
});

test("cancelled pages do not start OCR, and all devotional categories stay supported", async () => {
  const scannedDoc = { getPage: async () => { throw new Error("cancel should happen first"); } };
  const result = await extractPdfPage(scannedDoc, 1, { shouldCancel: () => true });
  assert.equal(result.status, "cancelled");
  assert.equal(DEVOTIONAL_CATEGORIES.length, 11);
  assert.equal(assessPdfExtraction({ text: "abc", method: "manual" }).uncertain, true);
});

test("multi-entry save validation names missing fields and ignores already-saved entries", () => {
  const entries = [
    { itemId: "saved", saved: true, pageNumber: 1 },
    { itemId: "ready", saved: false, status: "done", pageNumber: 2, textArabic: "دعاء", headingEn: "Prayer", headingKn: "ಪ್ರಾರ್ಥನೆ", categoryId: "dua" },
    { itemId: "missing", saved: false, status: "done", pageNumber: 3, textArabic: "دعاء", headingEn: "Prayer", headingKn: "", categoryId: "" },
  ];
  const result = validateDevotionalPdfMultiEntries(entries);
  assert.equal(result.valid, false);
  assert.equal(result.pendingCount, 2);
  assert.deepEqual(result.issues, [{
    itemId: "missing",
    pageNumber: 3,
    missingFields: [{ field: "headingKn", label: "Kannada heading" }, { field: "categoryId", label: "Category" }],
  }]);
  assert.equal(validateDevotionalPdfMultiEntries([entries[1]]).valid, true);
});

test("pathless PDF source metadata preserves filename, pages, and stable import IDs", () => {
  const base = { source: "pdf-import", sourceId: "pdf_12345678-1234-4234-9234-123456789abc", itemId: "pdf-item-1234", sourcePdfName: "weekly.pdf" };
  assert.equal(isValidDevotionalPdfSourceMetadata({ ...base, contentId: "dv_12345678-1234-4234-9234-123456789abc", sourcePages: [1, 2, 5] }), true);
  assert.equal(isValidDevotionalPdfSourceMetadata({ ...base, sourcePage: 3 }), true);
  assert.equal(isValidDevotionalPdfSourceMetadata({ ...base, sourcePage: 3, sourcePdfPath: "devotional-import-sources/pdf_12345678-1234-4234-9234-123456789abc/original.pdf" }), true);
  assert.equal(isValidDevotionalPdfSourceMetadata({ ...base, sourcePage: 3, sourcePdfPath: "somewhere-else/original.pdf" }), false);
  assert.equal(isValidDevotionalPdfSourceMetadata({ ...base, sourcePages: [] }), false);
});

test("draft creation errors remain useful without any Storage upload step", () => {
  assert.match(describeDevotionalPdfDraftError({ code: "UNAUTHORIZED" }), /active Ustaad, Admin, or Superadmin session/);
  assert.match(describeDevotionalPdfDraftError({ code: "CONTENT_ID_CONFLICT", message: "Duplicate ID" }), /Draft creation failed \(CONTENT_ID_CONFLICT\): Duplicate ID/);
});

test("desktop editor keeps original PDFs private and uses the existing draft path", async () => {
  const [editor, component, multiComponent, multiSave, sourceMetadata, browserPdfjs, pdfViewer, api, database, storageRules, originalPdf, transcribeRoute, suggestionRoute, geminiClient, selector] = await Promise.all([
    readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfImport.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfMultiImport.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/devotionalPdfMultiSave.js", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/devotionalPdfSourceMetadata.js", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/browserPdfjs.js", import.meta.url), "utf8"),
    readFile(new URL("../src/components/PDFViewer.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/admin/devotionals/route.js", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/devotionalDatabase.js", import.meta.url), "utf8"),
    readFile(new URL("../storage.rules", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalOriginalPdf.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/admin/devotionals/pdf-transcribe/route.js", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/admin/devotionals/pdf-suggestions/route.js", import.meta.url), "utf8"),
    readFile(new URL("../src/lib/devotionalPdfGeminiClient.js", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfRegionSelector.jsx", import.meta.url), "utf8"),
  ]);
  assert.match(editor, /<DevotionalPdfImport categoryId=\{form\.categoryId\} categories=/);
  assert.match(editor, /onImport=\{\(\{ textArabic, headingEn, headingKn, categoryId, topicId, sourceMetadata \}\)/);
  assert.match(editor, /body\.contentId = sourceMetadata\.contentId/);
  assert.match(editor, /body\.sourceMetadata = sourceMetadata/);
  assert.doesNotMatch(editor, /uploadBytes|getBlob|deleteObject|firebase\/storage/);
  assert.match(editor, /moulidBlocks: nextCategoryId === "moulid" \? parseMoulidPaste\(\{ text: textArabic \}\)/);
  assert.match(component, /onImport\(\{ textArabic, sourceMetadata, \.\.\.suggestions \}\)/);
  assert.match(component, /sourcePages,/);
  assert.match(component, /sourcePdfName: file\.name/);
  assert.match(component, /Single entry/);
  assert.match(component, /Multiple entries/);
  assert.match(component, /mode === "multiple" && pdfDocument/);
  assert.match(component, /logPdfImportError\(stage, caught\)/);
  assert.match(component, /caught\?\.stack/);
  assert.doesNotMatch(component, /import\("react-pdf"\)/);
  assert.match(component, /manuallyEdited: true/);
  assert.match(component, /I reviewed every page against the PDF/);
  assert.match(component, /that crop is sent to Gemini/);
  assert.match(component, /transcribeDevotionalPdfRegion\(canvas/);
  assert.match(component, /page\.status === "needs-region"/);
  assert.doesNotMatch(component, /Tesseract|tesseract/);
  assert.match(api, /requestedContentId: body\.contentId \|\| null/);
  assert.match(editor, /sourcePdfName: file\.name/);
  assert.doesNotMatch(editor, /uploadBytes|getBlob/);
  assert.match(editor, /sourcePdfPath=\{sourceMetadata\?\.sourcePdfPath\}/);
  assert.match(editor, /describeDevotionalPdfDraftError\(caught\)/);
  assert.match(editor, /sourcePage: item\.pageNumber/);
  assert.match(editor, /for \(const \[itemIndex, item\] of entries\.entries\(\)\)/);
  assert.match(multiComponent, /onPointerDown/);
  assert.match(multiComponent, /drawImage\(pageCanvas, x, y, width, height/);
  assert.match(multiComponent, /recognizeRegion\(crop\)/);
  assert.match(multiComponent, /Selected original image/);
  assert.match(multiComponent, /Your manual Arabic corrections will be kept/);
  assert.match(multiComponent, /manualArabicEditsRef\.current\.has\(entry\.itemId\)/);
  assert.match(multiComponent, /disabled=\{entry\.saved \|\| busy\}/);
  assert.match(multiComponent, /validateDevotionalPdfMultiEntries\(entries\)/);
  assert.match(multiComponent, /Retry transcription/);
  assert.match(multiComponent, /validateDevotionalPdfMultiEntries\(entries\)/);
  assert.match(multiComponent, /disabled=\{!validation\.valid \|\| !reviewed \|\| busy\}/);
  assert.match(multiComponent, /focusEntry\(issue\.itemId\)/);
  assert.match(multiComponent, /aria-invalid=\{Boolean\(categoryIssue\)\}/);
  assert.match(multiComponent, /Entry \{entries\.findIndex/);
  assert.match(multiSave, /Draft creation requires an active Ustaad/);
  assert.match(multiComponent, /Suggest headings again/);
  assert.match(multiComponent, /Apply to all/);
  assert.match(multiComponent, /I reviewed every selection and heading against the original PDF/);
  assert.match(multiComponent, /Possible duplicate in the existing library/);
  assert.match(multiComponent, /renderTasks\.forEach\(\(task\) => task\.cancel\(\)\)/);
  assert.match(browserPdfjs, /webpackIgnore: true/);
  assert.match(browserPdfjs, /"\/pdfjs\/build\/pdf\.mjs"/);
  assert.match(browserPdfjs, /"\/pdfjs\/build\/pdf\.worker\.mjs"/);
  assert.doesNotMatch(pdfViewer, /import\("react-pdf"\)/);
  assert.match(database, /previousMetadata\.sourceId === sourceMetadata\.sourceId/);
  assert.match(database, /previousMetadata\.itemId === sourceMetadata\.itemId/);
  assert.match(database, /previousEntry\.data\(\)\.sourceFingerprint === candidate\.sourceFingerprint/);
  assert.match(database, /PDF_IMPORT_ITEM_ALREADY_SAVED/);
  assert.match(originalPdf, /sourcePdfPath \|\| `devotional-originals/);
  assert.match(storageRules, /match \/devotional-import-sources\/\{sourceId\}\/original\.pdf/);
  assert.match(storageRules, /match \/devotional-originals\/\{contentId\}\/original\.pdf/);
  assert.match(storageRules, /allow read: if isDevotionalEditor\(\)/);
  assert.doesNotMatch(storageRules, /allow create: if isDevotionalEditor\(\)/);
  assert.doesNotMatch(storageRules, /published\('devotionals'/);
  assert.match(api, /isValidDevotionalPdfSourceMetadata\(sourceMetadata\)/);
  assert.match(sourceMetadata, /metadata\.sourcePdfPath !== undefined/);
  assert.match(transcribeRoute, /withDevotionalAdmin\(\[ROLE\.USTAAD, ROLE\.ADMIN, ROLE\.SUPERADMIN\]/);
  assert.match(transcribeRoute, /process\.env\.GOOGLE_API_KEY/);
  assert.match(transcribeRoute, /consumeDevotionalPdfGeminiLimit/);
  assert.match(transcribeRoute, /body\.preserveBaithPairs \? "moulidTranscription" : "transcription"/);
  assert.match(transcribeRoute, /Only the selected PNG image may be sent/);
  assert.match(suggestionRoute, /withDevotionalAdmin\(\[ROLE\.USTAAD, ROLE\.ADMIN, ROLE\.SUPERADMIN\]/);
  assert.match(suggestionRoute, /process\.env\.GOOGLE_API_KEY/);
  assert.match(geminiClient, /preserveBaithPairs \? \{ preserveBaithPairs: true \}/);
  assert.match(geminiClient, /pdf-transcribe/);
  assert.match(geminiClient, /pdf-suggestions/);
  assert.match(selector, /Select only the Arabic passage/);
  assert.match(component, /onModeChange\("multiple"\)/);
  assert.match(editor, /\{!pdfMultiMode && <>/);
});

test("Moulid uses the shared PDF importer as one source-ordered structured draft", async () => {
  const [editor, importer] = await Promise.all([
    readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfImport.jsx", import.meta.url), "utf8"),
  ]);
  assert.doesNotMatch(editor, /DevotionalMoulidPdfImport/);
  assert.match(editor, /<DevotionalPdfImport categoryId=\{form\.categoryId\}/);
  assert.match(editor, /moulidBlocks: nextCategoryId === "moulid" \? parseMoulidPaste\(\{ text: textArabic \}\)/);
  assert.match(importer, /extractPdfPage\(pdfDocument, pageNumber/);
  assert.match(importer, /categoryId === "moulid" && \(result\.status === "needs-region" \|\| result\.status === "done" && hasUnmappedGlyphs\)/);
  assert.match(importer, /recognizeRegion\(canvas, options\)/);
  assert.match(importer, /recognizeRegion\(canvas, \{ preserveBaithPairs: categoryId === "moulid" \}\)/);
  assert.match(importer, /Clearly aligned Baith halves use one tab between the right and left halves/);
  assert.match(importer, /categoryId !== "moulid" && <div className="flex gap-2"/);
  assert.match(importer, /const textArabic = extractedText/);
  assert.match(importer, /categoryId === "moulid"\) \{\s*onImport\(\{ textArabic, sourceMetadata, categoryId: "moulid", topicId: "general-moulid" \}\)/);
});

test("failed Moulid OCR retries one page and stale work cannot overwrite completed pages", async () => {
  const [importer, selector] = await Promise.all([
    readFile(new URL("../src/components/devotionals/DevotionalPdfImport.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfRegionSelector.jsx", import.meta.url), "utf8"),
  ]);
  assert.match(importer, /await runPage\(pageNumber, pdfDocumentRef\.current, runGeneration\)/);
  assert.match(importer, /current\.map\(\(page\) => page\.pageNumber === pageNumber \? \{ \.\.\.page, status: "error", error: stageError \} : page\)/);
  assert.match(importer, /\+\+runGenerationRef\.current/);
  assert.match(importer, /page\.status === "working" \|\| page\.status === "queued" \? \{ \.\.\.page, status: "cancelled" \}/);
  assert.match(selector, /previousTask\.cancel\(\)/);
  assert.match(selector, /await previousTask\.promise\.catch\(\(\) => \{\}\)/);
  assert.match(selector, /renderTaskRef\.current\?\.cancel\?\.\(\)/);
});

test("reviewed Moulid pages stay in page order and use the manual paste parser", () => {
  const textArabic = joinExtractedPdfPages([
    { pageNumber: 2, status: "done", text: "خاتمة المولد" },
    { pageNumber: 1, status: "done", text: "مقدمة المولد\nبيت أول\tبيت ثان" },
  ]);
  const blocks = parseMoulidPaste({ text: textArabic });
  assert.equal(blocks[0].text, "مقدمة المولد");
  assert.deepEqual(blocks[1], { type: "baith", rows: [{ left: "بيت ثان", right: "بيت أول", chorus: false }] });
  assert.equal(blocks[2].text, "خاتمة المولد");
});

