import assert from "node:assert/strict";
import test from "node:test";
import {
  consumeDevotionalPdfGeminiLimit,
  decodeSelectedPng,
  DevotionalPdfGeminiError,
  readDevotionalPdfGeminiJson,
  suggestDevotionalPdfHeadings,
  transcribeSelectedArabicPng,
} from "../src/lib/devotionalPdfGemini.js";

function pngBase64(width = 10, height = 10) {
  const bytes = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  Buffer.from("IHDR").copy(bytes, 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes.toString("base64");
}

function providerResponse(text, finishReason = "STOP", usage = {}) {
  return new Response(JSON.stringify({ candidates: [{ finishReason, content: { parts: [{ text }] } }], usageMetadata: usage }), { status: 200 });
}

test("transcription sends only the selected PNG and uses Gemini 3.8 Flash low thinking with a sufficient output cap", async () => {
  let calledUrl;
  let requestBody;
  const imageBase64 = pngBase64();
  const result = await transcribeSelectedArabicPng({
    imageBase64,
    apiKey: "fixture-secret",
    fetchImpl: async (url, options) => {
      calledUrl = url;
      requestBody = JSON.parse(options.body);
      return providerResponse("بِسْمِ اللَّهِ", "STOP", { promptTokenCount: 100, candidatesTokenCount: 10 });
    },
  });
  assert.equal(result, "بِسْمِ اللَّهِ");
  assert.match(calledUrl, /models\/gemini-3\.8-flash:generateContent/);
  assert.match(calledUrl, /key=fixture-secret/);
  assert.equal(requestBody.generationConfig.maxOutputTokens, 2048);
  assert.deepEqual(requestBody.generationConfig.thinkingConfig, { thinkingLevel: "LOW" });
  assert.equal(requestBody.contents[0].parts.length, 2);
  assert.equal(requestBody.contents[0].parts[1].inline_data.data, imageBase64);
  assert.match(requestBody.contents[0].parts[0].text, /Do not translate, correct, normalize, complete, infer, or reconstruct/);
  assert.doesNotMatch(requestBody.contents[0].parts[0].text, /literal tab character/);
  assert.doesNotMatch(requestBody.contents[0].parts[0].text, /Kannada|heading|context/i);
});

test("Moulid transcription preserves aligned and staggered Baith pairs and flags ambiguous boundaries", async () => {
  let prompt;
  const text = await transcribeSelectedArabicPng({
    imageBase64: pngBase64(),
    preserveBaithPairs: true,
    apiKey: "fixture-secret",
    fetchImpl: async (_url, options) => {
      prompt = JSON.parse(options.body).contents[0].parts[0].text;
      return providerResponse("يمين البيت\tيسار البيت");
    },
  });
  assert.equal(text, "يمين البيت\tيسار البيت");
  assert.match(prompt, /horizontally aligned halves, return the right half first and the left half second/);
  assert.match(prompt, /vertically staggered halves in the same verse block, return the upper-right half first and the lower-left half second/);
  assert.match(prompt, /Separate each confirmed pair with one literal tab character/);
  assert.match(prompt, /especially across a page boundary, leave the lines separate for manual review and do not guess/);
});

test("invalid, oversized, or dimension-bomb PNGs are rejected before Gemini is called", () => {
  assert.throws(() => decodeSelectedPng("not-a-png"), (error) => error instanceof DevotionalPdfGeminiError && error.code === "PDF_GEMINI_INVALID_IMAGE");
  assert.throws(() => decodeSelectedPng(pngBase64(4097, 2)), (error) => error instanceof DevotionalPdfGeminiError && error.code === "PDF_GEMINI_IMAGE_DIMENSIONS_TOO_LARGE");
  const oversized = Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64");
  assert.throws(() => decodeSelectedPng(oversized), (error) => error instanceof DevotionalPdfGeminiError && error.status === 413);
});

test("truncated and non-Arabic Gemini responses fail instead of being treated as transcriptions", async () => {
  await assert.rejects(() => transcribeSelectedArabicPng({ imageBase64: pngBase64(), apiKey: "fixture-secret", fetchImpl: async () => providerResponse("بِسْمِ اللَّهِ", "MAX_TOKENS") }), (error) => error.code === "PDF_GEMINI_TRUNCATED");
  await assert.rejects(() => transcribeSelectedArabicPng({ imageBase64: pngBase64(), apiKey: "fixture-secret", fetchImpl: async () => providerResponse("I cannot read this") }), (error) => error.code === "PDF_GEMINI_INVALID_TRANSCRIPTION");
});

test("empty Gemini candidates report finish and block reasons without exposing response text", async () => {
  const blockedResponse = new Response(JSON.stringify({
    promptFeedback: { blockReason: "SAFETY" },
    candidates: [{ finishReason: "SAFETY", content: { parts: [{ inline_data: { mime_type: "image/png" } }] } }],
  }), { status: 200 });
  await assert.rejects(
    () => transcribeSelectedArabicPng({ imageBase64: pngBase64(), apiKey: "fixture-secret", fetchImpl: async () => blockedResponse }),
    (error) => error.code === "PDF_GEMINI_EMPTY_RESPONSE"
      && /finish reason: SAFETY/.test(error.message)
      && /prompt block reason: SAFETY/.test(error.message)
      && /response parts: inline_data/.test(error.message),
  );
});

test("heading suggestions use a separate bounded JSON result and reject unknown categories/topics", async () => {
  let requestBody;
  const suggestions = await suggestDevotionalPdfHeadings({
    textArabic: "بِسْمِ اللَّهِ",
    sourceContext: "Kannada explanation",
    categories: [{ id: "dua", labelEn: "Dua", labelKn: "ದುಆ" }],
    topics: [{ topicId: "existing", categoryId: "dua", labelEn: "Visiting the sick", labelKn: "ಅನಾರೋಗ್ಯದ ಭೇಟಿ" }],
    apiKey: "fixture-secret",
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return providerResponse(JSON.stringify({ headingEn: "Prayer for the sick", headingKn: "ಅನಾರೋಗ್ಯದವರಿಗಾಗಿ ಪ್ರಾರ್ಥನೆ", categoryId: "dua", topicId: "made-up" }));
    },
  });
  assert.equal(suggestions.headingEn, "Prayer for the sick");
  assert.equal(suggestions.categoryId, "dua");
  assert.equal(suggestions.topicId, "");
  assert.deepEqual(requestBody.generationConfig.thinkingConfig, { thinkingLevel: "LOW" });
  assert.match(requestBody.contents[0].parts[0].text, /Kannada explanation/);
  assert.match(requestBody.contents[0].parts[0].text, /Never create a topic/);
});

test("bounded JSON reading and per-user rate limits reject excess requests", async () => {
  const tooLarge = new Request("https://local.test", { method: "POST", headers: { "Content-Type": "application/json", "Content-Length": "30" }, body: JSON.stringify({ value: "too long" }) });
  await assert.rejects(() => readDevotionalPdfGeminiJson(tooLarge, 10), (error) => error.code === "PDF_GEMINI_REQUEST_TOO_LARGE");
  const uid = `pdf-gemini-test-${Date.now()}-${Math.random()}`;
  for (let index = 0; index < 10; index += 1) assert.equal(consumeDevotionalPdfGeminiLimit(uid, "transcription", 1000).allowed, true);
  const limited = consumeDevotionalPdfGeminiLimit(uid, "transcription", 1000);
  assert.equal(limited.allowed, false);
  assert.equal(limited.retryAfterSeconds, 60);
  assert.equal(consumeDevotionalPdfGeminiLimit(uid, "transcription", 61_000).allowed, true);
  const moulidUid = `pdf-gemini-moulid-test-${Date.now()}-${Math.random()}`;
  for (let index = 0; index < 25; index += 1) assert.equal(consumeDevotionalPdfGeminiLimit(moulidUid, "moulidTranscription", 2000).allowed, true);
  assert.equal(consumeDevotionalPdfGeminiLimit(moulidUid, "moulidTranscription", 2000).allowed, false);
});
