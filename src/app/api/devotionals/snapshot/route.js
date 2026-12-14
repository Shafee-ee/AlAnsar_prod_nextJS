import { readPublishedDevotionalSnapshot, DevotionalPublicReadError } from "@/lib/devotionalReads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  try {
    const body = await readPublishedDevotionalSnapshot(undefined, {
      releaseId: params.get("releaseId") ?? undefined,
      version: params.get("version") ?? undefined,
    });
    const headers = {
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"devotional-${body.releaseNumber}-${body.contentDigest}"`,
      "Content-Type": "application/json; charset=utf-8",
    };
    if (request.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
    return Response.json(body, { headers });
  } catch (error) {
    const publicError = error instanceof DevotionalPublicReadError
      ? { status: error.status, body: { error: { code: error.code, message: error.message } } }
      : { status: 503, body: { error: { code: "SNAPSHOT_UNAVAILABLE", message: "The devotional snapshot is temporarily unavailable." } } };
    if (!publicError.status || publicError.status >= 500) console.error("Published devotional snapshot request failed", error);
    return Response.json(publicError.body, { status: publicError.status, headers: { "Cache-Control": "no-store" } });
  }
}
