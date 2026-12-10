import { requestAladhanTimings } from "./aladhanPrayer.js";
import { gregorianClock } from "./regionalPrayer/gregorianClock.js";
import { createRegionalPrayerResolver, regionalPrayerCache } from "./regionalPrayer/resolver.js";
import { prayerCountryCode, regionalPrayerTimeZone } from "./prayerLocation.js";
import { resolveManualPrayerTimes } from "./resolveManualPrayerTimes.js";

function maghribInstant(value, date) {
  const time = value?.timings?.Maghrib;
  if (value?.date !== date || !value.timeZone || typeof time !== "string") return null;
  const match = /^(\d{2}:\d{2})(?::([0-5]\d))?(?:\s*\([\w:+-]+\))?$/.exec(time.trim());
  if (!match || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(match[1])) return null;
  try {
    const clock = gregorianClock(value.timeZone);
    const instant = clock.fixedBoundary(date, match[1]) + Number(match[2] ?? 0) * 1000;
    return Number.isFinite(instant) && clock.dateAt(instant) === date ? instant : null;
  } catch {
    return null;
  }
}

export function createMaghribResolver(db, {
  regional = createRegionalPrayerResolver({ cache: regionalPrayerCache(db) }),
  aladhan = requestAladhanTimings,
  onError = console.warn,
} = {}) {
  return async function resolveMaghrib(location, date) {
    const regionalZone = regionalPrayerTimeZone(location);
    const sources = [
      () => resolveManualPrayerTimes(db, { ...location, date, timeZone: regionalZone || location.timeZone, school: "0" },
        { accepts: (value) => maghribInstant(value, date) !== null, includeRamadanAdhan: false }),
      () => regionalZone ? regional(prayerCountryCode(location), date, location) : null,
      async () => {
        const data = await aladhan({ location, date, signal: AbortSignal.timeout(5000) });
        return {
          date: data.date?.gregorian?.date?.split("-").reverse().join("-"),
          timeZone: data.meta?.timezone,
          timings: data.timings,
          source: "aladhan",
        };
      },
    ];
    for (const source of sources) {
      try {
        const value = await source();
        const maghribAt = maghribInstant(value, date);
        if (maghribAt !== null) return { maghribAt, source: value.source };
      } catch (error) {
        onError("Maghrib source unavailable", error);
      }
    }
    return null;
  };
}
