import { CALENDARS, CITIES, readHijriAuthority, resolveStoredHijriDate } from "./hijriCalendarStore.js";
import { ALADHAN_HIJRI_METHOD, convertAladhanHijriDate, estimateHijriDate } from "./aladhanHijri.js";
import { MANUAL_CITIES } from "./manualCities.js";
import { getPlace } from "./placeSearch.js";

async function readPublicDate(transaction, ref, asOf) {
  try {
    const authority = await readHijriAuthority(transaction, ref);
    if (!authority) return null;
    const { hijriYear, hijriMonth, hijriDay, nextRolloverAt } = resolveStoredHijriDate(
      authority.calendar, authority.sightings, asOf,
    );
    return { hijriYear, hijriMonth, hijriDay, nextRolloverAt };
  } catch (error) {
    if (!(error instanceof RangeError)) console.error("Public Hijri authority lookup failed", error);
    return null;
  }
}

export async function listPublicHijriDates(db, asOf = Date.now(), {
  cityId, convert = convertAladhanHijriDate, lookupPlace = getPlace,
} = {}) {
  // Keep city mappings, authority policy and sightings on the same snapshot.
  const authorities = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(db.collection(CITIES));
    const mappings = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
      .filter(({ calendarId }) => calendarId);
    const calendars = db.collection(CALENDARS);
    const ids = [...new Set(mappings.map(({ calendarId }) => calendarId))];
    const dates = new Map(await Promise.all(ids.map(async (id) => [
      id, await readPublicDate(transaction, calendars.doc(id), asOf),
    ])));

    return mappings.map(({ id, name, calendarId }) => ({ id, name, source: "authority", date: dates.get(calendarId) }));
  }, { readOnly: true });

  const cities = new Map(authorities.map((city) => [city.id, city]));
  const places = MANUAL_CITIES.filter(({ id }) => !cities.has(id));
  if (cityId && !cities.has(cityId) && !places.some(({ id }) => id === cityId)) {
    const place = await lookupPlace(cityId).catch(() => null);
    if (place) places.push(place);
  }

  const estimates = await Promise.all(places.map(async ({ id, city, timeZone }) => {
    const date = await estimateHijriDate(timeZone, asOf, convert);
    return { id, name: city, source: date ? "estimated" : null, ...(date && { method: ALADHAN_HIJRI_METHOD }), date };
  }));
  return { asOf, cities: [...authorities, ...estimates].sort((a, b) => a.name.localeCompare(b.name, "en")) };
}
