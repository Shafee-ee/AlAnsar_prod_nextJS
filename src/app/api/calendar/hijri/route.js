import { adminDB } from "@/lib/firebaseAdmin";
import { listPublicHijriDates } from "@/lib/publicHijriCalendar";
import { LOCATION_ID } from "@/lib/namazTimetable";

const headers = { "Cache-Control": "no-store" };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const cityId = new URL(request.url).searchParams.get("cityId");
    return Response.json(await listPublicHijriDates(adminDB, Date.now(), {
      cityId: LOCATION_ID.test(cityId) ? cityId : undefined,
    }), { headers });
  } catch (error) {
    console.error("Public Hijri calendar request failed", error);
    return Response.json({ error: "Hijri dates are temporarily unavailable." }, { headers, status: 503 });
  }
}
