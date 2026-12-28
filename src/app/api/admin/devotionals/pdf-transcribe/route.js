import { ROLE } from "@/lib/roles";
import { withDevotionalAdmin } from "@/lib/devotionalAdmin";
import {
  consumeDevotionalPdfGeminiLimit,
  decodeSelectedPng,
  DevotionalPdfGeminiError,
  readDevotionalPdfGeminiJson,
  transcribeSelectedArabicPng,
} from "@/lib/devotionalPdfGemini";

export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST = withDevotionalAdmin([ROLE.USTAAD, ROLE.ADMIN, ROLE.SUPERADMIN], async (request, { actor }) => {
  const limit = consumeDevotionalPdfGeminiLimit(actor.uid, "transcription");
  if (!limit.allowed) return Response.json({ error: { code: "PDF_GEMINI_RATE_LIMITED", message: "Too many PDF transcription requests. Retry shortly." } }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterSeconds) } });
  try {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      throw new DevotionalPdfGeminiError("A JSON request is required.", 415, "PDF_GEMINI_INVALID_CONTENT_TYPE");
    }
    const body = await readDevotionalPdfGeminiJson(request);
    if (Object.keys(body).some((key) => key !== "imageBase64")) {
      throw new DevotionalPdfGeminiError("Only the selected PNG image may be sent for transcription.", 400, "PDF_GEMINI_UNEXPECTED_INPUT");
    }
    decodeSelectedPng(body.imageBase64);
    const textArabic = await transcribeSelectedArabicPng({ imageBase64: body.imageBase64, apiKey: process.env.GOOGLE_API_KEY });
    return Response.json({ textArabic }, { headers: NO_STORE });
  } catch (error) {
    if (!(error instanceof DevotionalPdfGeminiError)) throw error;
    return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers: NO_STORE });
  }
});
