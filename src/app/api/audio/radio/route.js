import { MP3QURAN_API, MP3QURAN_SOURCE, QURAN_RADIO_ID } from "@/lib/audioCatalog";

export const runtime = "nodejs";

export async function GET() {
  try {
    const response = await fetch(`${MP3QURAN_API}/radios/${QURAN_RADIO_ID}?locale=en`, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return Response.json({ error: "Radio unavailable" }, { status: 502 });
    const payload = await response.json();
    const radio = payload?.data;
    if (!radio?.stream_url || !/^https:\/\//.test(radio.stream_url)) return Response.json({ error: "Radio stream unavailable" }, { status: 502 });
    return Response.json({ id: QURAN_RADIO_ID, title: radio.name || "Quran Radio", url: radio.stream_url, source: MP3QURAN_SOURCE }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (error) {
    console.error("Radio source error", error);
    return Response.json({ error: "Radio connection failed" }, { status: 502 });
  }
}
