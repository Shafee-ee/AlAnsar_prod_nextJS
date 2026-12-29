import { authenticatedFetch } from "@/lib/authenticatedFetch";

async function readResponse(response, fallback) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const retry = response.headers.get("retry-after");
    const error = new Error(body?.error?.message || fallback);
    error.code = body?.error?.code;
    if (retry) error.retryAfterSeconds = Number(retry);
    throw error;
  }
  return body;
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

export async function transcribeDevotionalPdfRegion(canvas, signal, { preserveBaithPairs = false } = {}) {
  const blob = await new Promise((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not encode the selected PDF image region.")), "image/png"));
  if (blob.size > 4 * 1024 * 1024) throw new Error("The selected image is over 4 MB. Select a tighter Arabic crop and retry.");
  const imageDataUrl = URL.createObjectURL(blob);
  try {
    const imageBase64 = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
    const response = await authenticatedFetch("/api/admin/devotionals/pdf-transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64, ...(preserveBaithPairs ? { preserveBaithPairs: true } : {}) }),
      signal,
    });
    const body = await readResponse(response, "Arabic transcription failed.");
    if (typeof body.textArabic !== "string" || !body.textArabic.trim()) throw new Error("Gemini returned no Arabic transcription. Retry the selection.");
    return { text: body.textArabic, imageUrl: imageDataUrl, confidence: null };
  } catch (error) {
    URL.revokeObjectURL(imageDataUrl);
    throw error;
  }
}

export async function requestDevotionalPdfHeadings({ textArabic, sourceContext, categories, topics }) {
  const response = await authenticatedFetch("/api/admin/devotionals/pdf-suggestions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      textArabic,
      sourceContext: String(sourceContext || "").slice(0, 3000),
      categories: categories.map((item) => ({ id: item.id, labelEn: item.labelEn, labelKn: item.labelKn })),
      topics: topics.filter((item) => item.active !== false).map((item) => ({ topicId: item.topicId, categoryId: item.categoryId, labelEn: item.labelEn, labelKn: item.labelKn })),
    }),
  });
  const body = await readResponse(response, "Heading suggestions failed.");
  return body.suggestions || { headingEn: "", headingKn: "", categoryId: "", topicId: "" };
}
