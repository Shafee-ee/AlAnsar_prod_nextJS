"use client";

import PDFViewer from "@/components/PDFViewer";
import { assessPdfExtraction, DEVOTIONAL_PDF_MAX_BYTES, extractPdfPage, isPdfFile, joinExtractedPdfPages, openDevotionalPdf } from "@/lib/devotionalPdfImport";
import { useEffect, useRef, useState } from "react";

let tesseractScriptPromise;

function loadTesseract() {
  if (typeof window === "undefined") return Promise.reject(new Error("Arabic OCR is available in the browser only."));
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractScriptPromise) {
    tesseractScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
      script.async = true;
      script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error("Arabic OCR could not start."));
      script.onerror = () => reject(new Error("Could not load the browser Arabic OCR engine. Check the connection and retry this page."));
      document.head.appendChild(script);
    }).catch((error) => { tesseractScriptPromise = null; throw error; });
  }
  return tesseractScriptPromise;
}

export default function DevotionalPdfImport({ onImport, initialFile = null }) {
  const [file, setFile] = useState(initialFile);
  const [pdfUrl, setPdfUrl] = useState("");
  const [pages, setPages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const pdfDocumentRef = useRef(null);
  const ocrWorkerRef = useRef(null);
  const cancelledRef = useRef(false);
  const fileRef = useRef(file);

  useEffect(() => {
    fileRef.current = file;
    if (!file) { setPdfUrl(""); return undefined; }
    const url = URL.createObjectURL(file);
    setPdfUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => {
    cancelledRef.current = true;
    void ocrWorkerRef.current?.terminate?.();
    void pdfDocumentRef.current?.destroy?.();
  }, []);

  async function getWorker() {
    if (ocrWorkerRef.current) return ocrWorkerRef.current;
    const tesseract = await loadTesseract();
    const worker = await tesseract.createWorker("ara", 1, {
      langPath: "https://tessdata.projectnaptha.com/4.0.0",
      logger: (event) => {
        if (event.status === "recognizing text") setError("");
      },
    });
    ocrWorkerRef.current = worker;
    return worker;
  }

  async function runPage(pageNumber, pdfDocument = pdfDocumentRef.current) {
    if (!pdfDocument) throw new Error("Load a PDF before extracting pages.");
    setPages((current) => current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "working", error: "" } : page));
    try {
      const result = await extractPdfPage(pdfDocument, pageNumber, {
        shouldCancel: () => cancelledRef.current,
        recognizePage: async (canvas) => {
          const worker = await getWorker();
          const recognized = await worker.recognize(canvas);
          return { text: recognized.data.text, confidence: recognized.data.confidence };
        },
      });
      if (!cancelledRef.current && result.status !== "cancelled") setPages((current) => current.map((page) => page.pageNumber === pageNumber ? result : page));
      return result;
    } catch (caught) {
      if (!cancelledRef.current) setPages((current) => current.map((page) => page.pageNumber === pageNumber ? { ...page, status: "error", error: caught.message || "Page extraction failed." } : page));
      return null;
    }
  }

  async function start(fileValue) {
    if (!fileValue) return;
    if (!isPdfFile(fileValue)) { setError("Choose a PDF file."); return; }
    if (fileValue.size > DEVOTIONAL_PDF_MAX_BYTES) { setError("Choose a PDF smaller than 25 MB."); return; }
    cancelledRef.current = false;
    await pdfDocumentRef.current?.destroy?.().catch?.(() => {});
    pdfDocumentRef.current = null;
    setFile(fileValue);
    setReviewConfirmed(false);
    setError("");
    setBusy(true);
    setPages([]);
    try {
      const pdf = await import("react-pdf");
      pdf.pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const pdfDocument = await openDevotionalPdf(fileValue, pdf.pdfjs);
      pdfDocumentRef.current = pdfDocument;
      setPages(Array.from({ length: pdfDocument.numPages }, (_, index) => ({ pageNumber: index + 1, status: "queued", text: "", method: "", uncertain: false })));
      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
        if (cancelledRef.current) break;
        await runPage(pageNumber, pdfDocument);
      }
    } catch (caught) {
      setError(caught.message || "Could not read this PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function retryPage(pageNumber) {
    cancelledRef.current = false;
    setReviewConfirmed(false);
    setBusy(true);
    setError("");
    try {
      if (!pdfDocumentRef.current && fileRef.current) {
        const pdf = await import("react-pdf");
        pdf.pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        pdfDocumentRef.current = await openDevotionalPdf(fileRef.current, pdf.pdfjs);
      }
      await runPage(pageNumber);
    } catch (caught) { setError(caught.message || "Could not reopen the PDF for retry."); }
    finally { setBusy(false); }
  }

  function cancel() {
    cancelledRef.current = true;
    setBusy(false);
    void ocrWorkerRef.current?.terminate?.();
    ocrWorkerRef.current = null;
  }

  function updatePageText(pageNumber, text) {
    setReviewConfirmed(false);
    const quality = assessPdfExtraction({ text, method: "manual" });
    setPages((current) => current.map((page) => page.pageNumber === pageNumber ? { ...page, text, ...quality, manuallyEdited: true } : page));
  }

  const completed = pages.filter((page) => page.status === "done").length;
  const allReady = pages.length > 0 && completed === pages.length;
  const extractedText = joinExtractedPdfPages(pages);

  return <section className="space-y-4 rounded-xl border-2 border-indigo-200 bg-indigo-50/60 p-4" aria-labelledby="devotional-pdf-import-heading">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="devotional-pdf-import-heading" className="text-lg font-bold text-slate-900">Import PDF</h2><p className="mt-1 max-w-3xl text-sm text-slate-600">Text extraction and Arabic OCR run in this browser, one page at a time. Review and correct every page before copying it into the devotional editor. No translation or rewriting is applied.</p></div>
      <label className={`inline-flex min-h-11 items-center rounded-lg border border-indigo-300 bg-white px-4 text-sm font-semibold text-indigo-800 ${busy ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>{file ? "Choose another PDF" : "Choose PDF"}<input className="sr-only" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { const selected = event.target.files?.[0]; if (selected) void start(selected); event.target.value = ""; }} /></label>
    </div>
    {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
    {busy && <div className="flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-sm" role="status"><span>Processing pages: {completed} / {pages.length || "…"}</span><button type="button" onClick={cancel} className="min-h-9 rounded-md border border-slate-300 px-3 font-semibold">Cancel</button></div>}
    {file && !busy && pages.length > 0 && <p className="text-sm font-medium text-slate-700">{file.name} · {completed} / {pages.length} pages ready</p>}
    {pdfUrl && pages.length > 0 && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-300 bg-white p-2"><PDFViewer pdfUrl={pdfUrl} /></div>
      <div className="max-h-[70vh] space-y-3 overflow-auto pr-1">
        {pages.map((page) => <article key={page.pageNumber} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">Page {page.pageNumber}</h3><div className="flex items-center gap-2 text-xs text-slate-600"><span>{page.status === "working" ? "Extracting…" : page.status === "done" ? (page.method === "ocr" ? `Arabic OCR${page.confidence == null ? "" : ` · ${Math.round(page.confidence)}%`}` : "Embedded text") : page.status === "cancelled" ? "Cancelled" : page.status === "error" ? "Needs retry" : "Waiting"}</span>{(page.status === "error" || page.status === "cancelled" || page.status === "done") && <button type="button" disabled={busy} onClick={() => void retryPage(page.pageNumber)} className="min-h-8 rounded-md border border-indigo-300 px-2 font-semibold text-indigo-800 disabled:opacity-50">Retry page</button>}</div></div>
          {page.uncertain && page.status === "done" && <p className="mb-2 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-900">This extraction may be incomplete. Please compare it with the PDF.</p>}
          <textarea dir="rtl" lang="ar" spellCheck="false" aria-label={`Extracted Arabic text for page ${page.pageNumber}`} disabled={page.status !== "done"} value={page.text} onChange={(event) => updatePageText(page.pageNumber, event.target.value)} className="min-h-32 w-full rounded-lg border border-slate-300 px-3 py-2 text-right font-serif text-lg leading-9 disabled:bg-slate-50" placeholder="Page text will appear here" />
        </article>)}
      </div>
    </div>}
    {allReady && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200 pt-3"><div><p className="text-sm text-slate-700">Reviewed text keeps PDF page order. It will populate the existing Arabic editor; structured categories open the current prose/verse/chorus editor.</p><label className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" checked={reviewConfirmed} onChange={(event) => setReviewConfirmed(event.target.checked)} />I reviewed every page against the PDF</label></div><button type="button" onClick={() => onImport({ file, textArabic: extractedText })} disabled={!reviewConfirmed || !extractedText.trim()} className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-50">Use reviewed text</button></div>}
  </section>;
}
