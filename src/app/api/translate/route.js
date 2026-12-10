import { withRequiredRole } from "@/lib/authorization";
import { ROLE } from "@/lib/roles";
import { detectAndTranslate, translateText } from "@/lib/articleTranslation";

const supported = ["en", "kn"];
const otherLanguage = (language) => language === "en" ? "kn" : "en";

async function handleRequest(request) {
  const { text, title, content, sourceLang, targetLang } = await request.json().catch(() => ({})) ?? {};
  if ((sourceLang && !supported.includes(sourceLang)) || (targetLang && !supported.includes(targetLang))
    || [text, title, content].some((input) => input != null && typeof input !== "string")) {
    return Response.json({ error: "Invalid translation input" }, { status: 400 });
  }
  const target = targetLang || (sourceLang ? otherLanguage(sourceLang) : null);
  const source = sourceLang || (target ? otherLanguage(target) : null);
  try {
    if (text) {
      const trimmed = text.trim();
      if (!trimmed || (target === "kn" && /[\u0C80-\u0CFF]/.test(trimmed))) {
        return Response.json({ translated: trimmed });
      }
      if (!target) return Response.json(await detectAndTranslate(trimmed));
      return Response.json({ translated: await translateText(trimmed, source, target) });
    }
    if (!target || (!title && !content)) return Response.json({ translated: null });
    const [translatedTitle, translatedContent] = await Promise.all([
      translateText(title, source, target),
      translateText(content, source, target),
    ]);
    return Response.json({ title: translatedTitle, content: translatedContent });
  } catch {
    return Response.json({ translated: null, error: "Translation unavailable" }, { status: 502 });
  }
}

export const POST = withRequiredRole([ROLE.USTAAD, ROLE.ADMIN], handleRequest);
