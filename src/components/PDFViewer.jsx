"use client";

import { loadBrowserPdfjs } from "@/lib/browserPdfjs";
import { useEffect, useRef, useState } from "react";

function PdfPageCanvas({ pdfDocument, pageNumber }) {
  const [error, setError] = useState("");
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    let renderTask = null;
    async function renderPage() {
      try {
        const page = await pdfDocument.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = canvasRef.current;
        if (!canvas || !active) return;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Firefox could not create a canvas context for this PDF page.");
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (caught) {
        if (active) {
          console.error(`[PDF viewer] page ${pageNumber} render failed`, caught, { name: caught?.name, message: caught?.message, stack: caught?.stack });
          setError(caught?.message || String(caught));
        }
      }
    }
    void renderPage();
    return () => { active = false; renderTask?.cancel?.(); };
  }, [pageNumber, pdfDocument]);

  return <div className="py-2">
    <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} className="pdf-page mx-auto block h-auto max-w-full shadow-sm" />
    {error && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800" role="alert">Page {pageNumber}: {error}</p>}
  </div>;
}

export default function PDFViewer({ pdfUrl }) {
  const [pdfDocument, setPdfDocument] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let loadedDocument = null;
    async function loadPdf() {
      try {
        setStatus("loading");
        setError("");
        const pdfjs = await loadBrowserPdfjs();
        const response = await fetch(pdfUrl);
        if (!response.ok) throw new Error(`PDF request failed with status ${response.status}.`);
        const data = await response.arrayBuffer();
        loadedDocument = await pdfjs.getDocument({ data }).promise;
        if (active) { setPdfDocument(loadedDocument); setStatus("ready"); }
      } catch (caught) {
        console.error("[PDF viewer] document load failed", caught, { name: caught?.name, message: caught?.message, stack: caught?.stack });
        if (active) { setError(caught?.message || String(caught)); setStatus("error"); }
      }
    }
    void loadPdf();
    return () => {
      active = false;
      void loadedDocument?.destroy?.();
    };
  }, [pdfUrl]);

  if (status === "loading") return <div role="status">Loading PDF…</div>;
  if (status === "error") return <div role="alert">Could not display PDF: {error}</div>;
  return <div className="select-none" onCopy={(event) => event.preventDefault()} onCut={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()}>
    {Array.from({ length: pdfDocument?.numPages || 0 }, (_, index) => <PdfPageCanvas key={index + 1} pdfDocument={pdfDocument} pageNumber={index + 1} />)}
  </div>;
}
