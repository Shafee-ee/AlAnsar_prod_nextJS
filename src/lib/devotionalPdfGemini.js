const MODEL = "gemini-3.8-flash";
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 8_000_000;
const MAX_REQUEST_BYTES = 5_600_000;
const LIMIT_WINDOW_MS = 60_000;
const LIMITS = { transcription: 10, moulidTranscription: 25, suggestion: 20 };
const limits = new Map();

export class DevotionalPdfGeminiError extends Error {
  constructor(message, status = 400, code = "PDF_GEMINI_ERROR") {
    super(message);
    this.name = "DevotionalPdfGeminiError";
    this.status = status;
    this.code = code;
  }
}

export async function readDevotionalPdfGeminiJson(request, maxBytes = MAX_REQUEST_BYTES) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new DevotionalPdfGeminiError("The request is too large.", 413, "PDF_GEMINI_REQUEST_TOO_LARGE");
  }
  if (!request.body) throw new DevotionalPdfGeminiError("A JSON request is required.", 400, "PDF_GEMINI_INVALID_JSON");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new DevotionalPdfGeminiError("The request is too large.", 413, "PDF_GEMINI_REQUEST_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const value = JSON.parse(new TextDecoder().decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("object");
    return value;
  } catch (error) {
    if (error instanceof DevotionalPdfGeminiError) throw error;
    throw new DevotionalPdfGeminiError("A JSON object is required.", 400, "PDF_GEMINI_INVALID_JSON");
  }
}

export function consumeDevotionalPdfGeminiLimit(uid, action, now = Date.now()) {
  const limit = LIMITS[action];
  if (!uid || !limit) throw new TypeError("An authorized user and a supported PDF Gemini action are required.");
  for (const [key, bucket] of limits) if (now - bucket.startedAt >= LIMIT_WINDOW_MS) limits.delete(key);
  const key = `${uid}:${action}`;
  const bucket = limits.get(key);
  if (!bucket || now - bucket.startedAt >= LIMIT_WINDOW_MS) {
    limits.set(key, { startedAt: now, count: 1 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((LIMIT_WINDOW_MS - (now - bucket.startedAt)) / 1000)) };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function decodeSelectedPng(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) {
    throw new DevotionalPdfGeminiError("The selected image is invalid.", 400, "PDF_GEMINI_INVALID_IMAGE");
  }
  const bytes = Buffer.from(value, "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || bytes.toString("base64") !== value) {
    throw new DevotionalPdfGeminiError("The selected image is empty or exceeds the 4 MB limit.", 413, "PDF_GEMINI_IMAGE_TOO_LARGE");
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(signature) || bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new DevotionalPdfGeminiError("Only a valid PNG crop is accepted.", 400, "PDF_GEMINI_INVALID_IMAGE");
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096 || width * height > MAX_IMAGE_PIXELS) {
    throw new DevotionalPdfGeminiError("The selected image dimensions exceed the 8 megapixel limit.", 413, "PDF_GEMINI_IMAGE_DIMENSIONS_TOO_LARGE");
  }
  return bytes;
}

function requireApiKey(apiKey) {
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new DevotionalPdfGeminiError("Gemini is not configured for PDF extraction.", 503, "PDF_GEMINI_UNAVAILABLE");
  }
}

async function callGemini({ apiKey, prompt, parts, maxOutputTokens, fetchImpl = fetch }) {
  requireApiKey(apiKey);
  let response;
  try {
    response = await fetchImpl(`https://generativelanguage.googleapis.com/v1/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, ...parts] }],
        generationConfig: { temperature: 0, maxOutputTokens, thinkingConfig: { thinkingLevel: "LOW" } },
      }),
    });
  } catch (error) {
    throw new DevotionalPdfGeminiError(error?.name === "TimeoutError" ? "Gemini took too long to respond. Retry this selection." : "Gemini could not be reached. Retry this selection.", 502, "PDF_GEMINI_PROVIDER_UNAVAILABLE");
  }
  if (!response.ok) {
    throw new DevotionalPdfGeminiError(`Gemini request failed with status ${response.status}. Retry this selection.`, 502, "PDF_GEMINI_PROVIDER_ERROR");
  }
  const data = await response.json().catch(() => null);
  const candidate = data?.candidates?.[0];
  if (!candidate) {
    const blockReason = data?.promptFeedback?.blockReason || "none";
    throw new DevotionalPdfGeminiError(`Gemini returned no candidate (prompt block reason: ${blockReason}). Retry this selection.`, 502, "PDF_GEMINI_NO_CANDIDATE");
  }
  if (candidate.finishReason === "MAX_TOKENS") {
    throw new DevotionalPdfGeminiError("Gemini returned an incomplete transcription or suggestion (finish reason: MAX_TOKENS). Retry this selection.", 502, "PDF_GEMINI_TRUNCATED");
  }
  const output = candidate.content?.parts?.map((part) => typeof part?.text === "string" ? part.text : "").join("").trim() || "";
  if (!output) {
    const blockReason = data?.promptFeedback?.blockReason || "none";
    const partTypes = candidate.content?.parts?.map((part) => Object.keys(part || {}).filter((key) => key !== "text").join("+") || "text").join(",") || "none";
    throw new DevotionalPdfGeminiError(`Gemini returned no usable text (finish reason: ${candidate.finishReason || "not supplied"}; prompt block reason: ${blockReason}; response parts: ${partTypes}). Retry this selection.`, 502, "PDF_GEMINI_EMPTY_RESPONSE");
  }
  return output;
}

const TRANSCRIPTION_PROMPT = "Transcribe only the Arabic writing visible in this image. Return the transcription and nothing else. Preserve visible Arabic letters, diacritics, and punctuation exactly. Do not translate, correct, normalize, complete, infer, or reconstruct any text. If any glyph is unreadable, write [unreadable] at that exact location; do not guess.";
const MOULID_TRANSCRIPTION_PROMPT = `${TRANSCRIPTION_PROMPT} Preserve visible line breaks and page reading order. Recognize confirmed Baith pairs in either layout: for horizontally aligned halves, return the right half first and the left half second; for vertically staggered halves in the same verse block, return the upper-right half first and the lower-left half second. Separate each confirmed pair with one literal tab character (U+0009), with line breaks between verse rows. Keep prose as prose with normal line breaks and do not insert tabs into it. If a pairing is ambiguous, especially across a page boundary, leave the lines separate for manual review and do not guess.`;

export async function transcribeSelectedArabicPng({ imageBase64, preserveBaithPairs = false, apiKey, fetchImpl }) {
  const image = decodeSelectedPng(imageBase64);
  const text = await callGemini({
    apiKey,
    fetchImpl,
    prompt: preserveBaithPairs ? MOULID_TRANSCRIPTION_PROMPT : TRANSCRIPTION_PROMPT,
    maxOutputTokens: 2048,
    parts: [{ inline_data: { mime_type: "image/png", data: image.toString("base64") } }],
  });
  if (!/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u.test(text)) {
    throw new DevotionalPdfGeminiError("Gemini did not return Arabic transcription. Retry this selection.", 502, "PDF_GEMINI_INVALID_TRANSCRIPTION");
  }
  return text;
}

function cleanSuggestion(value, maxLength) {
  return typeof value === "string" && value.trim().length <= maxLength ? value.trim() : "";
}

export async function suggestDevotionalPdfHeadings({ textArabic, sourceContext = "", categories = [], topics = [], apiKey, fetchImpl }) {
  const allowedCategories = categories.filter((item) => item && typeof item.id === "string").slice(0, 20);
  const allowedTopics = topics.filter((item) => item && typeof item.topicId === "string").slice(0, 200);
  const prompt = `Suggest a concise, neutral English heading and Kannada heading for this devotional passage. Use the Arabic text as the primary source. Use the surrounding PDF context only when it clearly identifies the passage. The heading must describe only a subject or action explicit in the Arabic or context; if a useful heading would require guessing a purpose, benefit, source, or attribution, return an empty string for that heading. Do not add religious references, hadith numbers, benefits, sources, claims, or attributions. If the meaning or heading is uncertain, return an empty string for that heading. Choose categoryId and topicId only from the supplied options when the fit is clear; otherwise return an empty string. Never create a topic. Return only JSON with headingEn, headingKn, categoryId, topicId.\n\nArabic passage:\n${textArabic}\n\nSurrounding PDF context (may include Kannada):\n${sourceContext}\n\nExisting categories:\n${JSON.stringify(allowedCategories)}\n\nExisting topics:\n${JSON.stringify(allowedTopics)}`;
  const output = await callGemini({ apiKey, fetchImpl, prompt, maxOutputTokens: 1024, parts: [] });
  let result;
  try {
    result = JSON.parse(output.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new DevotionalPdfGeminiError("Gemini returned an invalid heading suggestion. Retry suggestions.", 502, "PDF_GEMINI_INVALID_SUGGESTION");
  }
  const allowedCategoryIds = new Set(allowedCategories.map((item) => item.id));
  const chosenCategoryId = allowedCategoryIds.has(result?.categoryId) ? result.categoryId : "";
  const chosenTopic = allowedTopics.find((item) => item.topicId === result?.topicId
    && (!chosenCategoryId || item.categoryId === chosenCategoryId));
  return {
    headingEn: cleanSuggestion(result?.headingEn, 120),
    headingKn: cleanSuggestion(result?.headingKn, 120),
    categoryId: chosenCategoryId || chosenTopic?.categoryId || "",
    topicId: chosenTopic?.topicId || "",
  };
}
