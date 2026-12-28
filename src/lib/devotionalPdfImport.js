export const DEVOTIONAL_PDF_MAX_BYTES = 25 * 1024 * 1024;

export function isPdfFile(file) {
  return Boolean(file && (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")));
}

export function extractPdfTextItems(items) {
  return (Array.isArray(items) ? items : []).map((item) => typeof item?.str === "string" ? item.str : "").filter(Boolean).join("\n").trim();
}

export function hasArabicText(value) {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u.test(String(value || ""));
}

export function needsArabicOcr(value) {
  return !hasArabicText(value) || String(value).replace(/\s/g, "").length < 8;
}

export function assessPdfExtraction({ text, method, confidence = null }) {
  const arabicCharacters = [...String(text || "").matchAll(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/gu)].length;
  const uncertain = !String(text || "").trim() || arabicCharacters < 8 || (method === "ocr" && Number.isFinite(confidence) && confidence < 65);
  return { arabicCharacters, uncertain };
}

export async function openDevotionalPdf(file, pdfjs) {
  if (!file || !pdfjs?.getDocument) throw new TypeError("PDF file and PDF.js are required");
  return pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
}

export async function extractPdfPage(pdfDocument, pageNumber, { recognizePage, shouldCancel = () => false }) {
  if (!pdfDocument?.getPage) throw new TypeError("An open PDF.js document is required");
  if (shouldCancel()) return { pageNumber, status: "cancelled", text: "", method: "" };
  const page = await pdfDocument.getPage(pageNumber);
  const content = await page.getTextContent();
  const embeddedText = extractPdfTextItems(content.items);
  if (!needsArabicOcr(embeddedText)) {
    return { pageNumber, status: "done", text: embeddedText, method: "embedded", confidence: null, ...assessPdfExtraction({ text: embeddedText, method: "embedded" }) };
  }
  if (!recognizePage) throw new Error("Arabic OCR is unavailable");
  const viewport = page.getViewport({ scale: 2.25 });
  const canvas = globalThis.document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Could not prepare this PDF page for Arabic OCR");
  await page.render({ canvasContext: context, viewport }).promise;
  if (shouldCancel()) return { pageNumber, status: "cancelled", text: "", method: "" };
  const result = await recognizePage(canvas);
  const text = String(result?.text || "").trim();
  const confidence = Number.isFinite(result?.confidence) ? result.confidence : null;
  return { pageNumber, status: "done", text, method: "ocr", confidence, ...assessPdfExtraction({ text, method: "ocr", confidence }) };
}

export function joinExtractedPdfPages(pages) {
  return [...(pages || [])].sort((left, right) => left.pageNumber - right.pageNumber)
    .filter((page) => page.status === "done")
    .map((page) => page.text.trim())
    .filter(Boolean)
    .join("\n\n");
}
