import { adminDB } from "@/lib/firebaseAdmin";
import { LOCATION_ID, NAMAZ_COLLECTION, appliesToYear, isValidPrayerDate, manualPrayerTimes, matchingTimetable, timetableDocumentId, validCoordinates } from "@/lib/namazTimetable";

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

  const collection = adminDB.collection(NAMAZ_COLLECTION);
  try {
    // The widget sends the Gregorian date in the selected location's timezone.
    const year = Number(date.slice(0, 4));
    const school = params.get("school");
    const hasPlace = LOCATION_ID.test(id);
    const exactYear = hasPlace ? (await collection.doc(timetableDocumentId(id, year)).get()).data() : null;
    const yearTimes = manualPrayerTimes(exactYear, date, school);
    if (yearTimes) return Response.json(yearTimes, { headers });

    // Preserve timezone and distance matching within each timetable type.
    const snapshot = await collection.where("coverage.radiusKm", ">", 0).get();
    const candidates = snapshot.docs.map((doc) => doc.data())
      .filter((item) => appliesToYear(item, year) && (!timeZone || item.location.timeZone === timeZone));
    const point = { latitude, longitude };
    const nearbyYear = matchingTimetable(candidates.filter((item) => item.type === "year-specific"), point);
    const nearbyTimes = manualPrayerTimes(nearbyYear, date, school);
    if (nearbyTimes) return Response.json(nearbyTimes, { headers });

    const exactRecurring = hasPlace ? (await collection.doc(id).get()).data() : null;
    const recurringTimes = manualPrayerTimes(exactRecurring, date, school);
    if (recurringTimes) return Response.json(recurringTimes, { headers });

    const nearbyRecurring = matchingTimetable(candidates.filter((item) => item.type !== "year-specific"), point);
    return Response.json(manualPrayerTimes(nearbyRecurring, date, school), { headers });
  } catch (error) {
    console.error("Namaz timetable lookup failed:", error);
    return Response.json({ error: "Manual timetable unavailable." }, { status: 503, headers });
  }
}
