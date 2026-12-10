import { adminDB } from "@/lib/firebaseAdmin";
import { isValidPrayerDate, validCoordinates } from "@/lib/namazTimetable";
import { resolveManualPrayerTimes } from "@/lib/resolveManualPrayerTimes";

const headers = { "Cache-Control": "no-store" };

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") || "";
  const timeZone = params.get("timeZone");
  const date = params.get("date") || "";
  const latitude = Number(params.get("latitude"));
  const longitude = Number(params.get("longitude"));
  if (!isValidPrayerDate(date) ||
      !params.get("latitude") || !params.get("longitude") || !validCoordinates(latitude, longitude)) {
    return Response.json({ error: "Invalid prayer date or location." }, { status: 400, headers });
  }

  try {
    const value = await resolveManualPrayerTimes(adminDB, { id, timeZone, latitude, longitude, date, school: params.get("school") });
    return Response.json(value, { headers });
  } catch (error) {
    console.error("Namaz timetable lookup failed:", error);
    return Response.json({ error: "Manual timetable unavailable." }, { status: 503, headers });
  }
}
