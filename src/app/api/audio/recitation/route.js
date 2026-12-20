import { MP3QURAN_API, MP3QURAN_SOURCE, MISHARY_NAME, MISHARY_RECITATION, validSurahNumber } from "@/lib/audioCatalog";
import { canonicalSurahName } from "@/lib/quranSurahMetadata";

export const runtime = "nodejs";

export async function GET(request) {
  const surah = validSurahNumber(new URL(request.url).searchParams.get("surah"));
  if (!surah) return Response.json({ error: "Invalid Surah" }, { status: 400 });
  try {
    const response = await fetch(`${MP3QURAN_API}/recitations/${MISHARY_RECITATION}/surahs/${surah}`, {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return Response.json({ error: "Recitation unavailable" }, { status: response.status === 404 ? 404 : 502 });
    const payload = await response.json();
    const audio = payload?.data?.files?.original;
    let streamUrl;
    try { streamUrl = new URL(audio?.url); } catch {}
    if (streamUrl?.protocol !== "https:" || !/^(?:cdn|server\d+)\.mp3quran\.net$/.test(streamUrl.hostname)) {
      return Response.json({ error: "Recitation source unavailable" }, { status: 502 });
    }
    return Response.json({ surah, title: `${MISHARY_NAME} · ${canonicalSurahName(surah)}`, url: streamUrl.toString(), durationMs: payload?.data?.duration_ms ?? audio.duration_ms ?? null, source: MP3QURAN_SOURCE }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (error) {
    console.error("Recitation source error", error);
    return Response.json({ error: "Recitation connection failed" }, { status: 502 });
  }
}
