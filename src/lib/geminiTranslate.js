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

// Uses the same Gemini model and translation rules while keeping imports to a
// bounded request count. Keys are returned unchanged so source rows cannot be
// accidentally paired with a neighbouring translation.
export async function geminiTranslateBatch(items, targetLang) {
  if (!Array.isArray(items) || items.length > 24 || items.some((item) => !item?.key || !item?.text)) throw new TypeError("Invalid translation batch");
  if (!items.length) return {};
  const prompt = `Translate each Islamic devotional heading into ${targetLang}. Keep the translations concise and suitable as a title. Preserve Islamic terms accurately. Return only a JSON object mapping each input key to its translation. Do not translate or alter Arabic content outside these headings.\n${JSON.stringify(Object.fromEntries(items.map(({ key, text }) => [key, text])))}`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GOOGLE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.0 } }),
  });
  if (!response.ok) throw new Error(`Gemini translation failed (${response.status})`);
  const text = response?.json ? (await response.json())?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() : "";
  const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Gemini returned invalid translation data");
  for (const item of items) if (typeof parsed[item.key] !== "string" || !parsed[item.key].trim()) throw new Error(`Translation missing for ${item.key}`);
  return parsed;
}
