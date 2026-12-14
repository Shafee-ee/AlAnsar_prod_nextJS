import { readPublishedDevotionalManifest } from "@/lib/devotionalReads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function etag(manifest) {
  return manifest.activeRelease ? `"devotional-${manifest.release.releaseNumber}-${manifest.release.contentDigest}"` : '"devotional-none"';
}

export async function GET(request) {
  try {
    const body = await readPublishedDevotionalManifest();
    const headers = {
      "Cache-Control": "public, max-age=0, must-revalidate",
      ETag: etag(body),
    };
    if (request.headers.get("if-none-match") === headers.ETag) return new Response(null, { status: 304, headers });
    return Response.json(body, { headers });
  } catch (error) {
    console.error("Published devotional manifest request failed", error);
    return Response.json({ error: { code: "MANIFEST_UNAVAILABLE", message: "The devotional manifest is temporarily unavailable." } }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
