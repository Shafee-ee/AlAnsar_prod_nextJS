"use client";

import PDFViewer from "@/components/PDFViewer";
import DevotionalPdfMultiImport from "@/components/devotionals/DevotionalPdfMultiImport";
import DevotionalPdfRegionSelector from "@/components/devotionals/DevotionalPdfRegionSelector";
import { loadBrowserPdfjs } from "@/lib/browserPdfjs";
import { assessPdfExtraction, DEVOTIONAL_PDF_MAX_BYTES, extractPdfPage, isPdfFile, joinExtractedPdfPages, openDevotionalPdf } from "@/lib/devotionalPdfImport";
import { requestDevotionalPdfHeadings, transcribeDevotionalPdfRegion } from "@/lib/devotionalPdfGeminiClient";
import { useEffect, useRef, useState } from "react";

function logPdfImportError(stage, caught) {
  console.error(`[Devotional PDF import] ${stage} failed`, caught, {
    name: caught?.name,
    message: caught?.message,
    stack: caught?.stack,
  });
  return `${stage}: ${caught?.message || String(caught)}`;
}

export default function DevotionalPdfImport({ onImport, onSaveMany, onModeChange = () => {}, categories = [], topics = [], existingEntries = [], initialFile = null, categoryId = "" }) {
  const [file, setFile] = useState(initialFile);
  const [pdfUrl, setPdfUrl] = useState("");
  const [pages, setPages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [mode, setMode] = useState("single");
  const [pdfDocument, setPdfDocument] = useState(null);
  const [singleSuggestions, setSingleSuggestions] = useState(null);
  const [suggestingSingle, setSuggestingSingle] = useState(false);
  const [suggestionError, setSuggestionError] = useState("");
  const [selectingRegion, setSelectingRegion] = useState(new Set());
  const pdfDocumentRef = useRef(null);
  const requestAbortRef = useRef(null);
  const cancelledRef = useRef(false);
  const runGenerationRef = useRef(0);
  const fileRef = useRef(file);
  const singleSourceMetadataRef = useRef(null);
  const previousCategoryRef = useRef(categoryId);
  const startRef = useRef(null);

  useEffect(() => {
    fileRef.current = file;
    if (!file) { setPdfUrl(""); return undefined; }
    const url = URL.createObjectURL(file);
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => {
    cancelledRef.current = true;
    requestAbortRef.current?.abort();
    void pdfDocumentRef.current?.destroy?.();
  }, []);

  async function runPage(pageNumber, pdfDocument = pdfDocumentRef.current, runGeneration = runGenerationRef.current) {
    if (!pdfDocument) throw new Error("Load a PDF before extracting pages.");
    const isCurrent = () => runGeneration === runGenerationRef.current && !cancelledRef.current;
    if (!isCurrent()) return null;
    setPages((current) => isCurrent() ? current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "working", error: "" } : page) : current);
    try {
      let result = await extractPdfPage(pdfDocument, pageNumber, { shouldCancel: () => cancelledRef.current });
      if (!isCurrent()) return null;
      // Moulid imports need a complete document in one entry. Reuse the
      // devotional extractor's reliability decision and OCR endpoint, passing
      // the full page only when direct Arabic extraction failed its check.
      const hasUnmappedGlyphs = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/u.test(result.text || "");
      if (categoryId === "moulid" && (result.status === "needs-region" || result.status === "done" && hasUnmappedGlyphs)) {
        setPages((current) => isCurrent() ? current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "working", method: "gemini-page" } : page) : current);
        const page = await pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Could not render this PDF page for Arabic OCR.");
        await page.render({ canvasContext: context, viewport }).promise;
        if (!isCurrent()) return null;
        const recognized = await recognizeRegion(canvas, { preserveBaithPairs: categoryId === "moulid" });
        if (!isCurrent()) return null;
        result = { pageNumber, status: "done", text: recognized.text, method: "gemini-page", confidence: null, uncertain: true, arabicCharacters: [...recognized.text.matchAll(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/gu)].length };
      }
      if (isCurrent() && result.status !== "cancelled") setPages((current) => isCurrent() ? current.map((page) => page.pageNumber === pageNumber ? result : page) : current);
      return result;
    } catch (caught) {
      const stageError = logPdfImportError(`page ${pageNumber} text extraction/OCR`, caught);
      if (isCurrent()) setPages((current) => isCurrent() ? current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "error", error: stageError } : page) : current);
      return null;
    }
  }

  async function start(fileValue, modeOverride = mode) {
    if (!fileValue) return;
    if (!isPdfFile(fileValue)) { setError("Choose a PDF file."); return; }
    if (fileValue.size > DEVOTIONAL_PDF_MAX_BYTES) { setError("Choose a PDF smaller than 25 MB."); return; }
    const runGeneration = ++runGenerationRef.current;
    requestAbortRef.current?.abort();
    cancelledRef.current = false;
    singleSourceMetadataRef.current = null;
    setPdfDocument(null);
    setPages([]);
    setBusy(true);
    await pdfDocumentRef.current?.destroy?.().catch?.(() => {});
    if (runGeneration !== runGenerationRef.current || cancelledRef.current) return;
    pdfDocumentRef.current = null;
    setFile(fileValue);
    setReviewConfirmed(false);
    setSingleSuggestions(null);
    setSuggestionError("");
    setSelectingRegion(new Set());
    setError("");
    let stage = "PDF.js module initialization";
    try {
      const pdfjs = await loadBrowserPdfjs();
      if (runGeneration !== runGenerationRef.current || cancelledRef.current) return;
      stage = "PDF.js document loading";
      const pdfDocument = await openDevotionalPdf(fileValue, pdfjs);
      if (runGeneration !== runGenerationRef.current || cancelledRef.current) {
        await pdfDocument.destroy?.();
        return;
      }
      pdfDocumentRef.current = pdfDocument;
      setPdfDocument(pdfDocument);
      setPages(Array.from({ length: pdfDocument.numPages }, (_, index) => ({ pageNumber: index + 1, status: "queued", text: "", method: "", uncertain: false })));
      for (let pageNumber = 1; modeOverride === "single" && pageNumber <= pdfDocument.numPages; pageNumber += 1) {
        if (cancelledRef.current || runGeneration !== runGenerationRef.current) break;
        stage = `page ${pageNumber} text extraction/OCR`;
        await runPage(pageNumber, pdfDocument, runGeneration);
      }
    } catch (caught) {
      if (runGeneration === runGenerationRef.current) setError(logPdfImportError(stage, caught));
    } finally {
      if (runGeneration === runGenerationRef.current) setBusy(false);
    }
  }

  startRef.current = start;

  useEffect(() => {
    const categoryChanged = previousCategoryRef.current !== categoryId;
    previousCategoryRef.current = categoryId;
    if (categoryId !== "moulid") return;
    const needsSingleEntry = mode !== "single";
    if (needsSingleEntry) {
      setMode("single");
      onModeChange("single");
    }
    if ((categoryChanged || needsSingleEntry) && fileRef.current) void startRef.current?.(fileRef.current, "single");
  }, [categoryId, mode, onModeChange]);

  async function retryPage(pageNumber) {
    const runGeneration = ++runGenerationRef.current;
    requestAbortRef.current?.abort();
    cancelledRef.current = false;
    setReviewConfirmed(false);
    setBusy(true);
    setError("");
    try {
      if (!pdfDocumentRef.current && fileRef.current) {
        const pdfjs = await loadBrowserPdfjs();
        pdfDocumentRef.current = await openDevotionalPdf(fileRef.current, pdfjs);
      }
      await runPage(pageNumber, pdfDocumentRef.current, runGeneration);
    } catch (caught) { if (runGeneration === runGenerationRef.current) setError(logPdfImportError(`page ${pageNumber} retry initialization`, caught)); }
    finally { if (runGeneration === runGenerationRef.current) setBusy(false); }
  }

  function cancel() {
    runGenerationRef.current += 1;
    cancelledRef.current = true;
    requestAbortRef.current?.abort();
    setPages((current) => current.map((page) => page.status === "working" || page.status === "queued" ? { ...page, status: "cancelled" } : page));
    setBusy(false);
  }

  function updatePageText(pageNumber, text) {
    setReviewConfirmed(false);
    const quality = assessPdfExtraction({ text, method: "manual" });
    setPages((current) => current.map((page) => page.pageNumber === pageNumber ? { ...page, text, ...quality, manuallyEdited: true } : page));
  }

  async function recognizeRegion(canvas, options) {
    const controller = new AbortController();
    requestAbortRef.current = controller;
    try { return await transcribeDevotionalPdfRegion(canvas, controller.signal, options); }
    finally { if (requestAbortRef.current === controller) requestAbortRef.current = null; }
  }

  async function extractSelectedRegion(pageNumber, region) {
    if (!pdfDocumentRef.current) return;
    const runGeneration = ++runGenerationRef.current;
    requestAbortRef.current?.abort();
    cancelledRef.current = false;
    setError("");
    setReviewConfirmed(false);
    setBusy(true);
    setPages((current) => runGeneration === runGenerationRef.current ? current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "working", error: "" } : page) : current);
    try {
      const page = await pdfDocumentRef.current.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 2.25 });
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = Math.ceil(viewport.width);
      pageCanvas.height = Math.ceil(viewport.height);
      const context = pageCanvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("Could not prepare the selected PDF page region.");
      await page.render({ canvasContext: context, viewport }).promise;
      if (runGeneration !== runGenerationRef.current || cancelledRef.current) return;
      const x = Math.floor(region.x * pageCanvas.width);
      const y = Math.floor(region.y * pageCanvas.height);
      const width = Math.max(1, Math.floor(region.width * pageCanvas.width));
      const height = Math.max(1, Math.floor(region.height * pageCanvas.height));
      const crop = document.createElement("canvas");
      crop.width = width;
      crop.height = height;
      crop.getContext("2d").drawImage(pageCanvas, x, y, width, height, 0, 0, width, height);
      const recognized = await recognizeRegion(crop, { preserveBaithPairs: categoryId === "moulid" });
      if (runGeneration !== runGenerationRef.current || cancelledRef.current) return;
      setPages((current) => runGeneration === runGenerationRef.current ? current.map((item) => item.pageNumber === pageNumber ? {
        ...item,
        status: "done",
        text: item.manuallyEdited ? item.text : [item.text, recognized.text].filter(Boolean).join("\n"),
        method: "gemini-region",
        confidence: null,
        uncertain: categoryId === "moulid",
        manuallyEdited: item.manuallyEdited === true,
      } : item) : current);
      setSelectingRegion((current) => new Set(current).add(pageNumber));
    } catch (caught) {
      if (runGeneration !== runGenerationRef.current) return;
      if (caught?.name === "AbortError") {
        setPages((current) => current.map((item) => item.pageNumber === pageNumber ? { ...item, status: "cancelled" } : item));
      } else {
        const stageError = logPdfImportError(`page ${pageNumber} selected-region Gemini transcription`, caught);
        setPages((current) => current.map((item) => item.pageNumber === pageNumber ? { ...item, status: "error", error: stageError } : item));
      }
    } finally { if (runGeneration === runGenerationRef.current) setBusy(false); }
  }

  async function applyReviewedText() {
    const textArabic = extractedText;
    if (!reviewConfirmed || !textArabic.trim()) return;
    if (!singleSourceMetadataRef.current) {
      const sourcePages = pages.filter((page) => page.text.trim()).map((page) => page.pageNumber);
      singleSourceMetadataRef.current = {
        source: "pdf-import",
        sourceId: `pdf_${crypto.randomUUID()}`,
        itemId: `pdf-item-${crypto.randomUUID()}`,
        contentId: `dv_${crypto.randomUUID()}`,
        sourcePdfName: file.name,
        sourcePages,
        ...(sourcePages.length === 1 ? { sourcePage: sourcePages[0] } : {}),
      };
    }
    const sourceMetadata = singleSourceMetadataRef.current;
    if (categoryId === "moulid") {
      onImport({ textArabic, sourceMetadata, categoryId: "moulid", topicId: "general-moulid" });
      return;
    }
    setSuggestingSingle(true);
    setSuggestionError("");
    try {
      const sourceContext = pages.map((page) => page.text).filter(Boolean).join("\n").slice(0, 3000);
      const suggestions = await requestDevotionalPdfHeadings({ textArabic, sourceContext, categories, topics });
      setSingleSuggestions(suggestions);
      onImport({ textArabic, sourceMetadata, ...suggestions });
    } catch (caught) {
      setSuggestionError(caught?.message || "Heading suggestions failed. The reviewed text is still ready to use.");
      onImport({ textArabic, sourceMetadata, ...(singleSuggestions || {}) });
    } finally { setSuggestingSingle(false); }
  }

  const completed = pages.filter((page) => page.status === "done").length;
  const allReady = pages.length > 0 && completed === pages.length;
  const extractedText = joinExtractedPdfPages(pages);

  return <section className="space-y-4 rounded-xl border-2 border-indigo-200 bg-indigo-50/60 p-4" aria-labelledby="devotional-pdf-import-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="devotional-pdf-import-heading" className="text-lg font-bold text-slate-900">Import PDF</h2><p className="mt-1 max-w-3xl text-sm text-slate-600">Text-based pages are extracted directly. For scanned pages, select only an Arabic passage; that crop is sent to Gemini for literal transcription. Bilingual heading suggestions use a separate Gemini request with the Arabic text and available page context. Review and correct every result before using it.</p></div>
      <label className={`inline-flex min-h-11 items-center rounded-lg border border-indigo-300 bg-white px-4 text-sm font-semibold text-indigo-800 ${busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>{file ? "Choose another PDF" : "Choose PDF"}<input className="sr-only" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void start(selected); event.target.value = ""; }} /></label>
    </div>
    {categoryId !== "moulid" && <div className="flex gap-2" role="group" aria-label="PDF import mode"><button type="button" disabled={busy} onClick={() => { const needsReload = mode !== "single" && Boolean(fileRef.current); setMode("single"); onModeChange("single"); if (needsReload) void start(fileRef.current, "single"); setReviewConfirmed(false); }} aria-pressed={mode === "single"} className={`min-h-10 rounded-lg px-3 text-sm font-semibold disabled:opacity-50 ${mode === "single" ? "bg-indigo-700 text-white" : "border bg-white"}`}>Single entry</button><button type="button" disabled={busy} onClick={() => { setMode("multiple"); onModeChange("multiple"); setReviewConfirmed(false); }} aria-pressed={mode === "multiple"} className={`min-h-10 rounded-lg px-3 text-sm font-semibold disabled:opacity-50 ${mode === "multiple" ? "bg-indigo-700 text-white" : "border bg-white"}`}>Multiple entries</button></div>}
    {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {busy && <div className="flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-sm" role="status"><span>Processing pages: {completed} / {pages.length || "…"}</span><button type="button" onClick={cancel} className="min-h-9 rounded-md border border-slate-300 px-3 font-semibold">Cancel</button></div>}
    {file && !busy && pages.length > 0 && <p className="text-sm font-medium text-slate-700">{file.name} · {mode === "single" ? `${completed} / ${pages.length} pages ready` : `${pages.length} pages loaded for region selection`}</p>}
    {mode === "multiple" && pdfDocument && <DevotionalPdfMultiImport key={`${file?.name}:${file?.lastModified}:${file?.size}`} pdfDocument={pdfDocument} categories={categories} topics={topics} existingEntries={existingEntries} recognizeRegion={recognizeRegion} suggestHeadings={(input) => requestDevotionalPdfHeadings({ ...input, categories, topics })} onSave={(entries) => onSaveMany({ file, entries })} />}
    {mode === "single" && pdfUrl && pages.length > 0 && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-300 bg-white p-2"><PDFViewer pdfUrl={pdfUrl} /></div>
      <div className="max-h-[70vh] space-y-3 overflow-auto pr-1">
        {pages.map((page) => <article key={page.pageNumber} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">Page {page.pageNumber}</h3><div className="flex items-center gap-2 text-xs text-slate-600"><span>{page.status === "working" ? "Extracting…" : page.status === "done" ? (page.method === "gemini-region" ? "Gemini selected-region transcription" : page.method === "gemini-page" ? "Gemini page transcription" : "Embedded text") : page.status === "needs-region" ? "Select an Arabic region" : page.status === "cancelled" ? "Cancelled" : page.status === "error" ? "Needs retry" : "Waiting"}</span>{(page.status === "error" || page.status === "cancelled") && <button type="button" disabled={busy} onClick={() => void retryPage(page.pageNumber)} className="min-h-8 rounded-md border border-indigo-300 px-2 font-semibold text-indigo-800 disabled:opacity-50">Retry page</button>}</div></div>
          {(page.status === "needs-region" || page.status === "error" || selectingRegion.has(page.pageNumber)) && <DevotionalPdfRegionSelector pdfDocument={pdfDocument} pageNumber={page.pageNumber} disabled={busy} onSelect={(region) => void extractSelectedRegion(page.pageNumber, region)} />}
          {page.uncertain && page.status === "done" && <p className="mb-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">{categoryId === "moulid" ? "Compare this OCR text with the PDF. Clearly aligned Baith halves use one tab between the right and left halves; leave uncertain pairings separate." : "This extraction may be incomplete. Please compare it with the PDF."}</p>}
          <textarea dir="rtl" lang="ar" spellCheck="false" aria-label={`Extracted Arabic text for page ${page.pageNumber}`} disabled={page.status !== "done"} value={page.text} onChange={(event) => updatePageText(page.pageNumber, event.target.value)} className="min-h-32 w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-serif text-lg leading-9 disabled:bg-slate-50" placeholder="Page text will appear here" />
        </article>)}
      </div>
    </div>}
    {mode === "single" && allReady && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200 pt-3"><div><p className="text-sm text-slate-700">Reviewed text keeps PDF page order. {categoryId === "moulid" ? "The complete text will be parsed into prose and paired Baiths in the structured Moulid editor." : "It will populate the existing Arabic editor; structured categories open the current prose/verse/chorus editor."}</p>{suggestionError && <p role="alert" className="mt-1 text-sm text-amber-800">{suggestionError}</p>}<label className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" checked={reviewConfirmed} onChange={(event) => setReviewConfirmed(event.target.checked)} />I reviewed every page against the PDF</label></div><button type="button" onClick={() => void applyReviewedText()} disabled={!reviewConfirmed || !extractedText.trim() || suggestingSingle} className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-50">{suggestingSingle ? "Suggesting headings…" : categoryId === "moulid" ? "Open structured Moulid editor" : "Use reviewed text and suggest headings"}</button></div>}
  </section>;
}
