import assert from "node:assert/strict";
import test from "node:test";
import {
  GeminiTranslationResponseError,
  geminiTranslateBatch,
  geminiTranslateBatchWithRetry,
  parseGeminiTranslationResponse,
} from "../src/lib/geminiTranslate.js";

const envelope = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });

test("Gemini batch parser matches reordered array results by stable IDs", () => {
  const parsed = parseGeminiTranslationResponse(envelope(JSON.stringify([
    { id: "source-b", translation: "Second" },
    { id: "source-a", translation: "First" },
  ])), [{ key: "source-a", text: "A" }, { key: "source-b", text: "B" }]);

  assert.deepEqual(parsed, { translations: { "source-b": "Second", "source-a": "First" }, missingKeys: [] });
});

test("incomplete Gemini output reports exact missing IDs for targeted retries", () => {
  const parsed = parseGeminiTranslationResponse(envelope(JSON.stringify({ translations: [{ id: "source-a", translatedText: "First" }] })), [
    { key: "source-a", text: "A" },
    { key: "source-b", text: "B" },
  ]);

  assert.deepEqual(parsed, { translations: { "source-a": "First" }, missingKeys: ["source-b"] });
});

test("malformed Gemini JSON fails with a retryable, actionable response error", () => {
  assert.throws(
    () => parseGeminiTranslationResponse(envelope("Here are the translations: {broken"), [{ key: "source-a", text: "A" }]),
    (error) => error instanceof GeminiTranslationResponseError && error.code === "MALFORMED_TRANSLATION_JSON" && /malformed JSON/.test(error.message),
  );
});

test("batch retry requests only missing IDs in groups of two", async () => {
  const requests = [];
  const result = await geminiTranslateBatchWithRetry([
    { key: "source-a", text: "A" }, { key: "source-b", text: "B" }, { key: "source-c", text: "C" },
  ], "English", {
    retries: 1,
    retryBatchSize: 2,
    translateBatch: async (items) => {
      requests.push(items.map((item) => item.key));
      if (requests.length === 1) return { translations: { "source-a": "First" }, missingKeys: ["source-b", "source-c"] };
      return { translations: Object.fromEntries(items.map((item) => [item.key, `${item.key} heading`])), missingKeys: [] };
    },
  });

  assert.deepEqual(requests, [["source-a", "source-b", "source-c"], ["source-b", "source-c"]]);
  assert.deepEqual(result, { translations: { "source-a": "First", "source-b": "source-b heading", "source-c": "source-c heading" }, missingKeys: [], failures: {} });
});

test("Gemini request parser reads the actual candidates content parts response", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GOOGLE_API_KEY;
  process.env.GOOGLE_API_KEY = "test-key";
  globalThis.fetch = async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.generationConfig.responseMimeType, "application/json");
    assert.match(payload.contents[0].parts[0].text, /source-a/);
    return { ok: true, json: async () => envelope(JSON.stringify([{ id: "source-a", translation: "Heading" }])) };
  };
  try {
    const result = await geminiTranslateBatch([{ key: "source-a", text: "Source title" }], "English");
    assert.deepEqual(result, { translations: { "source-a": "Heading" }, missingKeys: [] });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalKey;
  }
});
