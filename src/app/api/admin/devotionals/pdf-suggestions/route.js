import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import {
  consumeDevotionalPdfGeminiLimit,
  DevotionalPdfGeminiError,
  readDevotionalPdfGeminiJson,
  suggestDevotionalPdfHeadings,
} from "@/lib/devotionalPdfGemini";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const limit = consumeDevotionalPdfGeminiLimit(actor.uid, "suggestion");
  if (!limit.allowed) return Response.json({ error: { code: "PDF_GEMINI_RATE_LIMITED", message: "Too many heading suggestion requests. Retry shortly." } }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterSeconds) } });
  try {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      throw new DevotionalPdfGeminiError("A JSON request is required.", 415, "PDF_GEMINI_INVALID_CONTENT_TYPE");
    }
    const body = await readDevotionalPdfGeminiJson(request, 96 * 1024);
    const textArabic = typeof body.textArabic === "string" ? body.textArabic.trim() : "";
    const sourceContext = typeof body.sourceContext === "string" ? body.sourceContext.trim() : "";
    if (!textArabic || textArabic.length > 15_000 || sourceContext.length > 3_000
      || !Array.isArray(body.categories) || body.categories.length > 20
      || !Array.isArray(body.topics) || body.topics.length > 200) {
      throw new DevotionalPdfGeminiError("The heading suggestion input is invalid or too large.", 400, "PDF_GEMINI_INVALID_SUGGESTION_INPUT");
    }
    const suggestions = await suggestDevotionalPdfHeadings({ textArabic, sourceContext, categories: body.categories, topics: body.topics, apiKey: process.env.GOOGLE_API_KEY });
    return Response.json({ suggestions }, { headers: NO_STORE });
  } catch (error) {
    if (!(error instanceof DevotionalPdfGeminiError)) throw error;
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers: NO_STORE });
  }
});
