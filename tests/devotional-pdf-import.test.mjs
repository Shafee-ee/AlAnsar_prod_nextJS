import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DEVOTIONAL_CATEGORIES } from "../src/lib/devotionalCategories.js";
import { assessPdfExtraction, extractPdfPage, extractPdfTextItems, isPdfFile, joinExtractedPdfPages, needsArabicOcr } from "../src/lib/devotionalPdfImport.js";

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

test("scanned pages use the injected browser OCR and flag low-confidence results", async () => {
  const priorDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
  try {
    let calls = 0;
    const result = await extractPdfPage({ getPage: async () => scannedPdfPage() }, 2, {
      recognizePage: async () => { calls += 1; return { text: "بِسْمِ ٱللَّهِ", confidence: 42 }; },
    });
    assert.equal(calls, 1);
    assert.equal(result.method, "ocr");
    assert.equal(result.pageNumber, 2);
    assert.equal(result.uncertain, true);
  } finally {
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  }
});

test("mixed text and scanned pages can be retried and assembled in page order", async () => {
  const priorDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
  try {
    const embedded = await extractPdfPage({ getPage: async () => embeddedPdfPage("الحمد لله رب العالمين") }, 1, {});
    const scannedDoc = { getPage: async () => scannedPdfPage() };
    let attempt = 0;
    await assert.rejects(() => extractPdfPage(scannedDoc, 2, { recognizePage: async () => { throw new Error("temporary OCR error"); } }), /temporary OCR error/);
    const retried = await extractPdfPage(scannedDoc, 2, { recognizePage: async () => { attempt += 1; return { text: "رَبِّ اغْفِرْ لِي", confidence: 91 }; } });
    assert.equal(attempt, 1);
    assert.equal(joinExtractedPdfPages([retried, embedded]), "الحمد لله رب العالمين\n\nرَبِّ اغْفِرْ لِي");
  } finally {
    if (priorDocument === undefined) delete globalThis.document;
    else globalThis.document = priorDocument;
  }
});

test("cancelled pages do not start OCR, and all devotional categories stay supported", async () => {
  const scannedDoc = { getPage: async () => { throw new Error("cancel should happen first"); } };
  const result = await extractPdfPage(scannedDoc, 1, { shouldCancel: () => true });
  assert.equal(result.status, "cancelled");
  assert.equal(DEVOTIONAL_CATEGORIES.length, 11);
  assert.equal(assessPdfExtraction({ text: "abc", method: "manual" }).uncertain, true);
});

test("desktop editor keeps original PDFs private and uses the existing draft path", async () => {
  const [editor, component, api, storageRules] = await Promise.all([
    readFile(new URL("../src/components/devotionals/DevotionalEditor.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/devotionals/DevotionalPdfImport.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/app/api/admin/devotionals/route.js", import.meta.url), "utf8"),
    readFile(new URL("../storage.rules", import.meta.url), "utf8"),
  ]);
  assert.match(editor, /<DevotionalPdfImport onImport=/);
  assert.match(editor, /devotional-originals\/\$\{body\.contentId\}\/original\.pdf/);
  assert.match(editor, /uploadBytes\(uploadedOriginalRef, originalPdfFile/);
  assert.match(editor, /deleteObject\(uploadedOriginalRef\)/);
  assert.match(editor, /moulidBlocks: undefined/);
  assert.match(component, /onImport\(\{ file, textArabic: extractedText \}\)/);
  assert.match(component, /manuallyEdited: true/);
  assert.match(component, /I reviewed every page against the PDF/);
  assert.match(component, /disabled=\{!reviewConfirmed \|\| !extractedText\.trim\(\)\}/);
  assert.match(api, /requestedContentId: body\.contentId \|\| null/);
  assert.match(storageRules, /match \/devotional-originals\/\{contentId\}\/original\.pdf/);
  assert.match(storageRules, /allow read: if isDevotionalEditor\(\)/);
  assert.doesNotMatch(storageRules, /published\('devotionals'/);
});

