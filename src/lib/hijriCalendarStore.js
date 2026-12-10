import { resolveHijriDate } from "./hijriCalendar.js";
import { gregorianClock } from "./regionalPrayer/gregorianClock.js";

export const CALENDARS = "hijri_calendars";
export const CITIES = "hijri_city_calendars";
const DAY_MS = 86_400_000;

export function readSightings(snapshot, calendarId) {
  return snapshot.docs.map((doc) => ({ ...doc.data(), calendarId }));
}

export function resolveStoredHijriDate(calendar, sightings, asOf) {
  return resolveHijriDate({
    calendar,
    sightings,
    asOf,
    boundaryForDate: (date) => Date.parse(calendar.rollover.boundaries?.[date]),
  });
}

export async function readHijriAuthority(transaction, ref) {
  const record = await transaction.get(ref);
  if (!record.exists) return null;
  const sightings = await transaction.get(ref.collection("sightings"));
  return { calendar: { ...record.data(), id: ref.id }, sightings: readSightings(sightings, ref.id) };
}

export function storedHijriDaySchedule(calendar, civilDate) {
  const clock = gregorianClock(calendar.timeZone);
  const start = calendar.rollover.kind === "fixed"
    ? clock.fixedBoundary(civilDate, calendar.rollover.time)
    : Date.parse(calendar.rollover.boundaries?.[civilDate]);
  if (!Number.isSafeInteger(start) || clock.dateAt(start) !== civilDate) {
    throw new RangeError(`No valid opening boundary for ${civilDate}.`);
  }
  return {
    start,
    firstLocalTime(time) {
      const onOpeningDate = clock.fixedBoundary(civilDate, time);
      if (onOpeningDate >= start) return onOpeningDate;
      const nextCivilDate = new Date(Date.parse(`${civilDate}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
      return clock.fixedBoundary(nextCivilDate, time);
    },
  };
}
