import { CALENDARS, CITIES, readHijriAuthority, resolveStoredHijriDate } from "./hijriCalendarStore.js";
import { isRamadanAdhanOffset, LOCATION_ID } from "./namazTimetable.js";
import { gregorianClock } from "./regionalPrayer/gregorianClock.js";

const PRAYER_CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export async function resolveRamadanFajrAdhan(db, cityId, prayer, rule) {
  if (rule?.mode !== "adhan-offset" || !isRamadanAdhanOffset(rule.offsetMinutes)
    || !LOCATION_ID.test(cityId) || !PRAYER_CLOCK.test(prayer.timings.Fajr)) return null;

  try {
    const clock = gregorianClock(prayer.timeZone);
    const fajrAt = clock.fixedBoundary(prayer.date, prayer.timings.Fajr);
    if (!Number.isSafeInteger(fajrAt) || clock.dateAt(fajrAt) !== prayer.date) return null;

    const current = await db.runTransaction(async (transaction) => {
      const mapping = await transaction.get(db.collection(CITIES).doc(cityId));
      const calendarId = mapping.data()?.calendarId;
      if (!calendarId) return null;
      const authority = await readHijriAuthority(transaction, db.collection(CALENDARS).doc(calendarId));
      return authority && resolveStoredHijriDate(authority.calendar, authority.sightings, fajrAt);
    }, { readOnly: true });

    if (current?.hijriMonth !== 9) return null;
    const at = fajrAt + rule.offsetMinutes * 60_000;
    return {
      Fajr: { at, date: clock.dateAt(at), time: clock.timeAt(at), offsetMinutes: rule.offsetMinutes },
    };
  } catch (error) {
    // The published timetable remains usable if verified calendar coverage is unavailable.
    if (!(error instanceof RangeError)) console.error("Ramadan Adhan authority lookup failed", error);
    return null;
  }
}
