import { fetchManualPrayerTimes, fetchRegionalPrayerTimes, resolvePrayerTimes } from "./prayerSources.js";
import { regionalPrayerTimeZone } from "../../../../lib/prayerLocation.js";

export const PRAYER_NAMES = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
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
const CACHE_PREFIX = "alansar-prayer-times-v1";

export function dateInTimeZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function shiftDate(date, offsetDays) {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export function prayerCacheKey(location, date, method = "auto", school = "0") {
  return `${CACHE_PREFIX}:${Number(location.latitude).toFixed(4)},${Number(location.longitude).toFixed(4)}:${date}:method=${method}:school=${school}`;
}

export function parsePrayerClock(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) throw new Error(`Invalid prayer time: ${value}`);
  return { hour: Number(match[1]), minute: Number(match[2]), second: Number(match[3] || 0) };
}

export function zonedDateTimeToEpoch(date, clock, timeZone) {
  const [year, month, day] = date.split("-").map(Number);
  const { hour, minute, second = 0 } = typeof clock === "string" ? parsePrayerClock(clock) : clock;
  const intended = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = intended;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const represented = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
    const correction = intended - represented;
    guess += correction;
    if (correction === 0) break;
  }
  return guess;
}

export function getUpcomingPrayer(timings, date, timeZone, now = Date.now()) {
  const today = PRAYER_NAMES.map((name) => ({ name, date, time: timings?.[name] })).filter((item) => item.time);
  for (const item of today) {
    item.at = zonedDateTimeToEpoch(item.date, item.time, timeZone);
    if (item.at > now) return item;
  }
  // The caller can supply tomorrow's Fajr timing for the Isha rollover.
  if (timings?.tomorrowFajr) {
    const item = { name: "Fajr", date: shiftDate(date, 1), time: timings.tomorrowFajr };
    item.at = zonedDateTimeToEpoch(item.date, item.time, timeZone);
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

async function fetchAladhanPrayerTimes({ location, date, method, school }) {
  const regionalZone = regionalPrayerTimeZone(location);
  const timeZone = regionalZone || location.timeZone;
  const useApiTimeZone = location.source === "device" && !regionalZone;
  const key = prayerCacheKey(location, date, method, school);
  try {
    const cached = window.localStorage.getItem(key);
    if (cached) {
      const value = JSON.parse(cached);
      if (value?.timings) return { ...value, source: "aladhan", timeZone: useApiTimeZone ? value.timeZone || timeZone : timeZone };
    }
  } catch { /* Fetch fresh times if cache is inaccessible or malformed. */ }
  const [year, month, day] = date.split("-");
  const params = new URLSearchParams({ latitude: location.latitude, longitude: location.longitude, school });
  if (method !== "auto") params.set("method", method);
  const response = await fetch(`https://api.aladhan.com/v1/timings/${day}-${month}-${year}?${params}`);
  if (!response.ok) throw new Error(`Prayer times service returned ${response.status}.`);
  const result = await response.json();
  if (result.code !== 200 || !result.data?.timings) throw new Error("Prayer times were unavailable for this location.");
  const value = { source: "aladhan", timings: result.data.timings, date: result.data.date?.gregorian?.date, timeZone: useApiTimeZone ? result.data.meta?.timezone || timeZone : timeZone, fetchedAt: Date.now() };
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* The live result remains usable without caching. */ }
  return value;
}

const PRAYER_SOURCES = [fetchManualPrayerTimes, fetchRegionalPrayerTimes, fetchAladhanPrayerTimes];

export function fetchPrayerTimes(location, date, method = "auto", school = "0") {
  return resolvePrayerTimes({ location, date, method, school }, PRAYER_SOURCES);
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
