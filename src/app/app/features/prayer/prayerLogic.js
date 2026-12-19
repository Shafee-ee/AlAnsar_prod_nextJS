import { fetchPrayerTimes, fetchEffectivePrayerTimes, watchEffectivePrayerTimes, prayerCacheKey, sourcePrayerCacheKey,
  dateInTimeZone, shiftDate, parsePrayerClock, zonedDateTimeToEpoch, applyPrayerOffsets, normalizePrayerOffsets,
  readCachedPrayerTimes, ADJUSTABLE_TIMING_NAMES, TIMING_CACHE_FRESH_MS, TIMING_CACHE_MAX_AGE_MS, TIMING_CACHE_MAX_ENTRIES,
  prayerRequestKey,
} from "./prayerTimingEngine.js";

export { fetchPrayerTimes, fetchEffectivePrayerTimes, watchEffectivePrayerTimes, prayerCacheKey, sourcePrayerCacheKey,
  dateInTimeZone, shiftDate, parsePrayerClock, zonedDateTimeToEpoch, applyPrayerOffsets, normalizePrayerOffsets,
  readCachedPrayerTimes, ADJUSTABLE_TIMING_NAMES, TIMING_CACHE_FRESH_MS, TIMING_CACHE_MAX_AGE_MS, TIMING_CACHE_MAX_ENTRIES,
  prayerRequestKey,
};

export const PRAYER_NAMES = Object.freeze(["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]);
export const PRAYER_METHODS = [
  { id: "auto", label: "Closest authority" },
  { id: "0", label: "Jafari" },
  { id: "1", label: "Karachi" },
  { id: "2", label: "ISNA" },
  { id: "3", label: "MWL" },
  { id: "4", label: "Umm Al-Qura" },
  { id: "5", label: "Egyptian" },
  { id: "99", label: "Custom (Aladhan)" },
];
export const ASR_SCHOOLS = [{ id: "0", label: "Standard (Shafi'i, Maliki, Hanbali)" }, { id: "1", label: "Hanafi" }];

export function getUpcomingPrayer(timings, date, timeZone, now = Date.now()) {
  const timeValues = timings?.timings || timings;
  const occurrenceDates = timings?.occurrenceDates || timeValues?.occurrenceDates;
  const occurrenceEpochs = timings?.occurrenceEpochs || timeValues?.occurrenceEpochs;
  const today = PRAYER_NAMES.map((name) => ({ name, date, time: timeValues?.[name] })).filter((item) => item.time);
  for (const item of today) {
    item.effectiveDate = occurrenceDates?.[item.name] || item.date;
    item.at = occurrenceEpochs?.[item.name] ?? zonedDateTimeToEpoch(item.effectiveDate, item.time, timeZone);
    if (item.at > now) return item;
  }
  if (timings?.tomorrowFajr) {
    const sourceDate = shiftDate(date, 1);
    const item = { name: "Fajr", date: sourceDate, sourceDate, effectiveDate: timings.tomorrowFajrDate || sourceDate, time: timings.tomorrowFajr };
    item.at = timings.tomorrowFajrAt ?? zonedDateTimeToEpoch(item.effectiveDate, item.time, timings.tomorrowTimeZone || timeZone);
    return item;
  }
  return null;
}

export function formatCountdown(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function bearingToKaaba(latitude, longitude) {
  const kaabaLat = 21.422487 * Math.PI / 180;
  const kaabaLng = 39.826206 * Math.PI / 180;
  const lat = Number(latitude) * Math.PI / 180;
  const deltaLng = kaabaLng - Number(longitude) * Math.PI / 180;
  const y = Math.sin(deltaLng) * Math.cos(kaabaLat);
  const x = Math.cos(lat) * Math.sin(kaabaLat) - Math.sin(lat) * Math.cos(kaabaLat) * Math.cos(deltaLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export function shortestAngle(from, to) { return ((to - from + 540) % 360) - 180; }

export function smoothHeading(previous, next, factor = 0.22) {
  if (previous == null) return ((next % 360) + 360) % 360;
  return (previous + shortestAngle(previous, next) * factor + 360) % 360;
}
