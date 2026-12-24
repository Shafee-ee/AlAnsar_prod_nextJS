export async function geminiTranslate(text, targetLang) {
  const prompt = `
Translate the text into ${targetLang}.
STRICT RULES:
- ONLY return the translated sentence.
- NO explanations.
- NO markdown.
- Preserve Islamic terms exactly: wudu, ghusl, salah, zakat, sunnah, takbir, qibla, mahr, talaq.

TEXT:
${text}
    `;

  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GOOGLE_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.0 },
      }),
    },
  );
  if (!r.ok) {
    const errorBody = await r.text();

    console.error("Gemini translation failed:", {
      status: r.status,
      statusText: r.statusText,
      error: errorBody,
    });

    return "";
  }

  const data = await r.json();

  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

export class GeminiTranslationResponseError extends Error {
  constructor(message, code = "INVALID_TRANSLATION_RESPONSE") {
    super(message);
    this.name = "GeminiTranslationResponseError";
    this.code = code;
  }
}

function translationText(value) {
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  for (const field of ["translation", "translatedText", "text", "title"]) {
    if (typeof value[field] === "string" && value[field].trim()) return value[field].trim();
  }
  return "";
}

function parseJsonPayload(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new GeminiTranslationResponseError("Gemini returned malformed JSON for the translation batch.", "MALFORMED_TRANSLATION_JSON");
  }
}

// Gemini can return an object map or an array of { id, translation } records.
// Both forms are normalized by explicit IDs; response ordering is never used.
export function parseGeminiTranslationResponse(data, items) {
  if (!Array.isArray(items)) throw new TypeError("Translation items must be an array");
  const parts = data?.candidates?.[0]?.content?.parts;
  const rawText = Array.isArray(parts) ? parts.map((part) => typeof part?.text === "string" ? part.text : "").filter(Boolean).join("\n") : "";
  if (!rawText.trim()) throw new GeminiTranslationResponseError("Gemini returned no translation content.", "EMPTY_TRANSLATION_RESPONSE");

  const parsed = parseJsonPayload(rawText);
  const container = parsed && !Array.isArray(parsed) && parsed.translations !== undefined
    ? parsed.translations
    : parsed && !Array.isArray(parsed) && parsed.results !== undefined
      ? parsed.results
      : parsed;
  const allowed = new Set(items.map((item) => item.key));
  const translations = {};

  if (Array.isArray(container)) {
    for (const row of container) {
      const key = typeof row?.id === "string" ? row.id : row?.key;
      if (typeof key === "string" && allowed.has(key)) {
        const value = translationText(row);
        if (value) translations[key] = value;
      }
    }
  } else if (container && typeof container === "object") {
    for (const key of allowed) {
      const value = translationText(container[key]);
      if (value) translations[key] = value;
    }
  } else {
    throw new GeminiTranslationResponseError("Gemini returned an unsupported translation structure.", "INVALID_TRANSLATION_SHAPE");
  }

  const missingKeys = items.map((item) => item.key).filter((key) => !translations[key]);
  return { translations, missingKeys };
}

// Uses stable caller-supplied IDs so model output cannot be paired with a
// neighboring source row if Gemini reorders its JSON response.
export async function geminiTranslateBatch(items, targetLang) {
  if (!Array.isArray(items) || items.length > 24 || items.some((item) => typeof item?.key !== "string" || !item.key || typeof item?.text !== "string" || !item.text.trim())) throw new TypeError("Invalid translation batch");
  if (new Set(items.map((item) => item.key)).size !== items.length) throw new TypeError("Translation batch IDs must be unique");
  if (!items.length) return { translations: {}, missingKeys: [] };
  const prompt = `Translate each Islamic devotional title into ${targetLang}. Keep each result concise and suitable as a heading. Preserve Islamic terms accurately. Return only JSON as an array of objects with exactly the input id and a non-empty translation field, for example [{"id":"the-exact-input-id","translation":"translated title"}]. Return one object for every input id. Do not change IDs, omit inputs, reorder meaning, add commentary, or translate/alter any Arabic content outside the requested titles.\nINPUTS:\n${JSON.stringify(items.map(({ key, text }) => ({ id: key, text })))}`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GOOGLE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.0, responseMimeType: "application/json" } }),
  });
  if (!response.ok) {
    const error = new Error(`Gemini translation request failed with HTTP ${response.status}.`);
    error.code = "GEMINI_REQUEST_FAILED";
    throw error;
  }
  let data;
  try { data = await response.json(); }
  catch { throw new GeminiTranslationResponseError("Gemini returned a response that was not valid JSON.", "MALFORMED_GEMINI_ENVELOPE"); }
  return parseGeminiTranslationResponse(data, items);
}

export async function geminiTranslateBatchWithRetry(items, targetLang, {
  retryBatchSize = 2,
  retries = 2,
  translateBatch = geminiTranslateBatch,
} = {}) {
  const expected = new Set(items.map((item) => item.key));
  const translations = {};
  const failures = new Map();
  let pending = [...items];

  for (let attempt = 0; pending.length && attempt <= retries; attempt += 1) {
    const batchSize = attempt === 0 ? 24 : retryBatchSize;
    const nextPending = [];
    for (let offset = 0; offset < pending.length; offset += batchSize) {
      const batch = pending.slice(offset, offset + batchSize);
      try {
        const result = await translateBatch(batch, targetLang);
        for (const [key, value] of Object.entries(result?.translations || {})) {
          if (expected.has(key) && typeof value === "string" && value.trim()) {
            translations[key] = value.trim();
            failures.delete(key);
          }
        }
        for (const key of result?.missingKeys || []) {
          if (!translations[key]) {
            failures.set(key, "Gemini did not return a non-empty translation for this ID.");
          }
        }
        for (const item of batch) if (!translations[item.key]) nextPending.push(item);
      } catch (error) {
        const reason = error?.message || "Gemini translation response could not be read.";
        for (const item of batch) {
          if (!translations[item.key]) {
            failures.set(item.key, reason);
            nextPending.push(item);
          }
        }
      }
    }
    pending = nextPending;
  }

  return {
    translations,
    missingKeys: pending.map((item) => item.key),
    failures: Object.fromEntries(pending.map((item) => [item.key, failures.get(item.key) || "Translation is still missing."])),
  };
}
