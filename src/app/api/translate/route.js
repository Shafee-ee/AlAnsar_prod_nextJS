import { NextResponse } from "next/server";

const MODEL = "models/gemini-3.5-flash-lite";
function cleanOutput(text) {
  if (!text) return "";

  text = text.replace(/```[\s\S]*?```/g, "");
  text = text.replace(/[*#>_`]/g, "");

  return text.trim();
}

export async function POST(req) {
  try {
    const body = await req.json();

    const { text, title, content, sourceLang, targetLang } = body;

    const effectiveTargetLang = targetLang || (sourceLang === "en" ? "kn" : sourceLang === "kn" ? "en" : null);
    const effectiveSourceLang = sourceLang || (targetLang === "kn" ? "en" : targetLang === "en" ? "kn" : null);

    const languageNames = {
      en: "English",
      kn: "Kannada",
    };

    const sourceLanguage = languageNames[effectiveSourceLang] || effectiveSourceLang || "detected source language";
    const targetLanguage = languageNames[effectiveTargetLang] || effectiveTargetLang;

    if ((!effectiveTargetLang && !text) || (!text && !title && !content)) {
      return NextResponse.json({ translated: null });
    }

    async function translateSingle(input) {
      if (!input) return "";

      const prompt = `
Translate the following ${sourceLanguage} text into ${targetLanguage}.

Rules:
- Return ONLY the translated text.
- Do NOT explain anything.
- Do NOT repeat the original language.
- Preserve Quranic verses, Arabic words, and Islamic terminology appropriately.
- Do NOT use markdown.

TEXT:
${input}
`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1/${MODEL}:generateContent?key=${process.env.GOOGLE_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.0 },
          }),
        },
      );

      const data = await response.json();

      const raw =
        data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || input;

      console.log({
        sourceLanguage,
        targetLanguage,
        input,
        output: raw,
      });

      return cleanOutput(raw);
    }

    // 🔹 OLD SYSTEM (QnA, etc.)
    if (text) {
      const trimmed = text.trim();

      if (!trimmed) {
        return NextResponse.json({ translated: "" });
      }

      if (!effectiveTargetLang) {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1/${MODEL}:generateContent?key=${process.env.GOOGLE_API_KEY}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: `Identify whether this text is Kannada (including Romanized Kannada) or English, then translate it into the other language. Preserve Islamic terminology carefully. Return only a valid JSON object with sourceLang and targetLang each set to either "kn" or "en", and translated set to the full translation. If uncertain, choose the most likely source language and retain the original meaning.\nTEXT:\n${trimmed}` }] }], generationConfig: { temperature: 0.0, responseMimeType: "application/json" } }),
        });
        if (!response.ok) return NextResponse.json({ translated: null }, { status: 502 });
        const payload = await response.json();
        const raw = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        try { const parsed = JSON.parse(raw); if (!parsed.translated || !["en", "kn"].includes(parsed.targetLang)) throw new Error("Invalid response"); return NextResponse.json({ translated: cleanOutput(parsed.translated), sourceLang: parsed.sourceLang, targetLang: parsed.targetLang, needsHumanReview: true }); }
        catch { return NextResponse.json({ translated: null, error: "Language detection failed" }, { status: 502 }); }
      }
      const looksKannada = /[\u0C80-\u0CFF]/.test(trimmed);

      if (effectiveTargetLang === "kn" && looksKannada) {
        return NextResponse.json({ translated: trimmed });
      }

      const translatedText = await translateSingle(trimmed);

      return NextResponse.json({ translated: translatedText });
    }

    // 🔹 NEW ARTICLES SYSTEM
    const translatedTitle = await translateSingle(title || "");
    const translatedContent = await translateSingle(content || "");

    return NextResponse.json({
      title: translatedTitle,
      content: translatedContent,
    });
  } catch (err) {
    console.error("Fatal translate error:", err);

    return NextResponse.json({ translated: null });
  }
}
