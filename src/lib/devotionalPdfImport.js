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

export async function extractPdfPage(pdfDocument, pageNumber, { shouldCancel = () => false } = {}) {
  if (!pdfDocument?.getPage) throw new TypeError("An open PDF.js document is required");
  if (shouldCancel()) return { pageNumber, status: "cancelled", text: "", method: "" };
  const page = await pdfDocument.getPage(pageNumber);
  const content = await page.getTextContent();
  const embeddedText = extractPdfTextItems(content.items);
  if (!needsArabicOcr(embeddedText)) {
    return { pageNumber, status: "done", text: embeddedText, method: "embedded", confidence: null, ...assessPdfExtraction({ text: embeddedText, method: "embedded" }) };
  }
  return { pageNumber, status: "needs-region", text: "", method: "region-required", confidence: null, uncertain: true, arabicCharacters: 0 };
}

export function joinExtractedPdfPages(pages) {
  return [...(pages || [])].sort((left, right) => left.pageNumber - right.pageNumber)
    .filter((page) => page.status === "done")
    .map((page) => page.text.trim())
    .filter(Boolean)
    .join("\n\n");
}
