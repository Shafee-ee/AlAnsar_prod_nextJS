const MODEL = "models/gemini-3.5-flash-lite";

function cleanOutput(text) {
  return text.replace(/```[\s\S]*?```/g, "").replace(/[*#>_`]/g, "").trim();
}

async function requestTranslation(prompt, options = {}) {
  const url = new URL(`https://generativelanguage.googleapis.com/v1/${MODEL}:generateContent`);
  url.searchParams.set("key", process.env.GOOGLE_API_KEY ?? "");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, ...options },
    }),
  });
  if (!response.ok) throw new Error("Translation provider unavailable");
  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

export async function translateText(text, sourceLang, targetLang) {
  if (!text) return "";
  const names = { en: "English", kn: "Kannada" };
  const result = await requestTranslation(`Translate the following ${names[sourceLang] || "detected-language"} text into ${names[targetLang]}.
Return only the translation without markdown or explanations. Preserve Quranic verses, Arabic words and Islamic terminology.

TEXT:
${text}`);
  if (!result) throw new Error("Translation provider returned no text");
  return cleanOutput(result);
}

export async function detectAndTranslate(text) {
  const raw = await requestTranslation(`Identify whether the following text is Kannada (including Romanized Kannada) or English, then translate into the other language. Preserve Islamic terminology.
Return a JSON object with sourceLang and targetLang each set to "kn" or "en", and translated set to the full translation.

TEXT:
${text}`, { responseMimeType: "application/json" });
  const result = JSON.parse(raw);
  if (typeof result.translated !== "string" || !result.translated || !["kn", "en"].includes(result.targetLang)) {
    throw new Error("Language detection failed");
  }
  return { translated: cleanOutput(result.translated), sourceLang: result.sourceLang, targetLang: result.targetLang, needsHumanReview: true };
}
