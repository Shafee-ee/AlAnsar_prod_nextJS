import { MP3QURAN_API, MISHARY_NAME, MISHARY_RECITATION, validSurahNumber } from "@/lib/audioCatalog";

export const runtime = "nodejs";

export async function GET(request) {
  const surah = validSurahNumber(new URL(request.url).searchParams.get("surah"));
  if (!surah) return Response.json({ error: "Invalid Surah" }, { status: 400 });
  try {
    const response = await fetch(`${MP3QURAN_API}/recitations/${MISHARY_RECITATION}/surahs/${surah}?locale=en`, {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return Response.json({ error: "Recitation unavailable" }, { status: response.status === 404 ? 404 : 502 });
    const payload = await response.json();
    const audio = payload?.data?.files?.original;
    if (!audio?.url || !/^https:\/\/(?:cdn|server\d+)\.mp3quran\.net\//.test(audio.url)) {
      return Response.json({ error: "Recitation source unavailable" }, { status: 502 });
    }
    return Response.json({ surah, title: `${MISHARY_NAME} · Surah ${surah}`, url: audio.url, durationMs: audio.duration_ms ?? null, source: MP3QURAN_SOURCE }, { headers: { "Cache-Control": "public, max-age=86400" } });
  } catch (error) {
    console.error("Recitation source error", error);
    return Response.json({ error: "Recitation connection failed" }, { status: 502 });
  }
}
