import { resolveRamadanFajrAdhan } from "./ramadanFajr.js";
import { LOCATION_ID, NAMAZ_COLLECTION, appliesToYear, manualPrayerTimes, matchingTimetable, timetableDocumentId } from "./namazTimetable.js";

async function findManualTimetable(db, { id, timeZone, latitude, longitude, date, school }, accepts) {
  const collection = db.collection(NAMAZ_COLLECTION);
  const year = Number(date.slice(0, 4));
  const hasPlace = LOCATION_ID.test(id);
  const exactYear = hasPlace ? (await collection.doc(timetableDocumentId(id, year)).get()).data() : null;
  const yearTimes = manualPrayerTimes(exactYear, date, school);
  if (accepts(yearTimes)) return { timetable: exactYear, prayer: yearTimes };

  // Preserve timezone and distance matching within each timetable type.
  const snapshot = await collection.where("coverage.radiusKm", ">", 0).get();
  const candidates = snapshot.docs.map((doc) => doc.data())
    .filter((item) => appliesToYear(item, year) && (!timeZone || item.location.timeZone === timeZone));
  const point = { latitude, longitude };
  const nearbyYear = matchingTimetable(candidates.filter((item) => item.type === "year-specific"), point);
  const nearbyTimes = manualPrayerTimes(nearbyYear, date, school);
  if (accepts(nearbyTimes)) return { timetable: nearbyYear, prayer: nearbyTimes };

  const exactRecurring = hasPlace ? (await collection.doc(id).get()).data() : null;
  const recurringTimes = manualPrayerTimes(exactRecurring, date, school);
  if (accepts(recurringTimes)) return { timetable: exactRecurring, prayer: recurringTimes };

  const nearbyRecurring = matchingTimetable(candidates.filter((item) => item.type !== "year-specific"), point);
  const fallback = manualPrayerTimes(nearbyRecurring, date, school);
  return accepts(fallback) ? { timetable: nearbyRecurring, prayer: fallback } : null;
}

export async function resolveManualPrayerTimes(db, request, { accepts = Boolean, includeRamadanAdhan = true } = {}) {
  const result = await findManualTimetable(db, request, accepts);
  if (!result) return null;
  const { prayer, timetable } = result;
  const adhanTimings = includeRamadanAdhan && await resolveRamadanFajrAdhan(db, request.id, prayer, timetable.ramadanFajr);
  return adhanTimings ? { ...prayer, adhanTimings } : prayer;
}
