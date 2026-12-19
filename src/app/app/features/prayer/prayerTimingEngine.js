import { requestAladhanTimings } from "../../../../lib/aladhanPrayer.js";
import { regionalPrayerTimeZone } from "../../../../lib/prayerLocation.js";
import { fetchManualPrayerTimes, fetchRegionalPrayerTimes } from "./prayerSources.js";

export const ADJUSTABLE_TIMING_NAMES = Object.freeze(["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]);
export const TIMING_CACHE_VERSION = 2;
export const TIMING_CACHE_FRESH_MS = 24 * 60 * 60 * 1000;
export const TIMING_CACHE_MAX_AGE_MS = 45 * 24 * 60 * 60 * 1000;
export const TIMING_CACHE_MAX_ENTRIES = 180;

const CACHE_PREFIX = `alansar-prayer-times-v${TIMING_CACHE_VERSION}:`;
const LEGACY_CACHE_PREFIX = "alansar-prayer-times-v1";
const SOURCE_ORDER = ["manual", "regional", "aladhan"];
const SOURCE_RANK = new Map(SOURCE_ORDER.map((source, index) => [source, index]));
const PRAYER_CLOCK = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const formatterCache = new Map();

function localStorage() {
  try { return typeof window === "undefined" ? null : window.localStorage; }
  catch { return null; }
}

function numberPart(parts, type) {
  return Number(parts.find((part) => part.type === type)?.value);
}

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

export function parsePrayerClock(value) {
  const match = String(value || "").match(PRAYER_CLOCK);
  if (!match) throw new Error(`Invalid prayer time: ${value}`);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3] || 0);
  if (hour > 23 || minute > 59 || second > 59) throw new Error(`Invalid prayer time: ${value}`);
  return { hour, minute, second };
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

export function normalizePrayerOffsets(offsets = {}) {
  const normalized = Object.fromEntries(ADJUSTABLE_TIMING_NAMES.map((name) => [name, 0]));
  const invalid = [];
  for (const [name, value] of Object.entries(offsets || {})) {
    if (!ADJUSTABLE_TIMING_NAMES.includes(name) || !Number.isInteger(value) || value < -15 || value > 15) {
      invalid.push(name);
      continue;
    }
    normalized[name] = value;
  }
  return { offsetsMinutes: normalized, invalidOffsets: invalid };
}

function formatter(timeZone) {
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(timeZone, new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }));
  }
  return formatterCache.get(timeZone);
}

function formatEpoch(epoch, timeZone) {
  const parts = formatter(timeZone).formatToParts(new Date(epoch));
  const date = `${parts.find((part) => part.type === "year").value}-${parts.find((part) => part.type === "month").value}-${parts.find((part) => part.type === "day").value}`;
  const hour = parts.find((part) => part.type === "hour").value;
  const minute = parts.find((part) => part.type === "minute").value;
  const second = parts.find((part) => part.type === "second").value;
  return { date, time: second === "00" ? `${hour}:${minute}` : `${hour}:${minute}:${second}` };
}

function orderedNames(timings) {
  return ADJUSTABLE_TIMING_NAMES.filter((name) => typeof timings?.[name] === "string");
}

function calculateOccurrences(originalTimings, sourceDate, timeZone, offsetsMinutes) {
  const names = orderedNames(originalTimings);
  const occurrences = {};
  let previousAt = -Infinity;
  for (const name of names) {
    const originalAt = zonedDateTimeToEpoch(sourceDate, originalTimings[name], timeZone);
    if (originalAt < previousAt) throw new Error("Source prayer timings are not in chronological order.");
    previousAt = originalAt;
    const at = originalAt + offsetsMinutes[name] * 60_000;
    occurrences[name] = { at, ...formatEpoch(at, timeZone), sourceDate };
  }
  for (let index = 1; index < names.length; index += 1) {
    if (occurrences[names[index]].at <= occurrences[names[index - 1]].at) {
      return { valid: false, occurrences: calculateZeroOffsetOccurrences(originalTimings, sourceDate, timeZone) };
    }
  }
  return { valid: true, occurrences };
}

function calculateZeroOffsetOccurrences(originalTimings, sourceDate, timeZone) {
  return Object.fromEntries(orderedNames(originalTimings).map((name) => {
    const at = zonedDateTimeToEpoch(sourceDate, originalTimings[name], timeZone);
    return [name, { at, ...formatEpoch(at, timeZone), sourceDate }];
  }));
}

export function applyPrayerOffsets(source, offsets = {}) {
  const originalTimings = { ...(source?.timings || {}) };
  const timeZone = source?.timeZone || source?.location?.timeZone;
  const date = source?.date;
  if (!timeZone || !date) throw new Error("Prayer timing source is missing its date or timezone.");
  // Validate the source clock fields before using them for epoch arithmetic.
  for (const name of orderedNames(originalTimings)) parsePrayerClock(originalTimings[name]);
  const normalized = normalizePrayerOffsets(offsets);
  let calculated = calculateOccurrences(originalTimings, date, timeZone, normalized.offsetsMinutes);
  const adjustmentRejected = !calculated.valid;
  if (adjustmentRejected) calculated = { valid: true, occurrences: calculateZeroOffsetOccurrences(originalTimings, date, timeZone) };
  const effectiveTimings = { ...originalTimings };
  const occurrenceDates = {};
  const occurrenceEpochs = {};
  for (const [name, occurrence] of Object.entries(calculated.occurrences)) {
    effectiveTimings[name] = occurrence.time;
    occurrenceDates[name] = occurrence.date;
    occurrenceEpochs[name] = occurrence.at;
  }
  return {
    ...source,
    date,
    timeZone,
    location: source.location || null,
    originalTimings,
    offsetsMinutes: adjustmentRejected ? Object.fromEntries(ADJUSTABLE_TIMING_NAMES.map((name) => [name, 0])) : normalized.offsetsMinutes,
    invalidOffsets: normalized.invalidOffsets,
    adjustmentStatus: adjustmentRejected ? "invalid-chronology" : normalized.invalidOffsets.length ? "invalid-offsets-zeroed" : "applied",
    effectiveTimings,
    // Keep the legacy property as the shared effective value for existing callers.
    timings: effectiveTimings,
    occurrences: calculated.occurrences,
    occurrenceDates,
    occurrenceEpochs,
  };
}

function locationIdentity(location) {
  return {
    id: location?.id || "",
    source: location?.source || "",
    latitude: Number(location?.latitude).toFixed(6),
    longitude: Number(location?.longitude).toFixed(6),
    timeZone: location?.timeZone || "",
    countryCode: location?.countryCode || "",
    state: location?.state || "",
    stateCode: location?.stateCode || "",
    district: location?.district || "",
    locality: location?.locality || "",
    districtAmbiguous: location?.districtAmbiguous === true,
  };
}

export function prayerRequestKey(location, date, method = "auto", school = "0") {
  return JSON.stringify({ location: locationIdentity(location), date, method, school });
}

export function prayerCacheKey(location, date, method = "auto", school = "0") {
  return `${LEGACY_CACHE_PREFIX}:${Number(location.latitude).toFixed(4)},${Number(location.longitude).toFixed(4)}:${date}:method=${method}:school=${school}`;
}

export function sourcePrayerCacheKey(location, date, method = "auto", school = "0", source = "aladhan") {
  const identity = { source, location: locationIdentity(location), date, method, school };
  return `${CACHE_PREFIX}${encodeURIComponent(JSON.stringify(identity))}`;
}

function parseCached(value, source, date, timeZone, location) {
  if (!value?.timings || typeof value.timings !== "object") return null;
  try {
    for (const name of orderedNames(value.timings)) parsePrayerClock(value.timings[name]);
    calculateZeroOffsetOccurrences(value.timings, date, value.timeZone || timeZone);
  } catch { return null; }
  return {
    ...value,
    source: value.source || source,
    sourceKey: source,
    date,
    timeZone: value.timeZone || timeZone,
    location: value.location || { id: location?.id || "", latitude: location?.latitude, longitude: location?.longitude, city: location?.city || "" },
    fetchedAt: Number.isFinite(value.fetchedAt) ? value.fetchedAt : Date.now(),
    cacheEntry: true,
  };
}

function readEntry(location, date, method, school, source) {
  const storage = localStorage();
  if (!storage) return null;
  try {
    const serialized = storage.getItem(sourcePrayerCacheKey(location, date, method, school, source));
    if (serialized) {
      const cached = parseCached(JSON.parse(serialized), source, date, location.timeZone, location);
      if (cached && Date.now() - cached.fetchedAt <= TIMING_CACHE_MAX_AGE_MS) return cached;
    }
    // Read the old coordinate/date/method cache as AlAdhan only. It did not
    // include a source field, timezone, or location ID.
    if (source === "aladhan") {
      const legacy = storage.getItem(prayerCacheKey(location, date, method, school));
      if (legacy) {
        const cached = parseCached(JSON.parse(legacy), "aladhan", date, location.timeZone, location);
        if (cached) {
          const migrated = { ...cached, legacy: true };
          writeEntry(location, date, method, school, source, migrated);
          try { storage.removeItem(prayerCacheKey(location, date, method, school)); } catch { /* Migration remains usable for this read. */ }
          return migrated;
        }
      }
    }
  } catch { /* A malformed or unavailable cache is a miss. */ }
  return null;
}

export function readCachedPrayerTimes(location, date, method = "auto", school = "0") {
  const sources = ["manual", ...(regionalPrayerTimeZone(location) ? ["regional"] : []), "aladhan"];
  for (const source of sources) {
    const value = readEntry(location, date, method, school, source);
    if (value) return value;
  }
  return null;
}

function trimCache(storage, now) {
  if (typeof storage.length !== "number" || typeof storage.key !== "function") return;
  const entries = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(CACHE_PREFIX)) continue;
    try {
      const value = JSON.parse(storage.getItem(key));
      entries.push({ key, fetchedAt: Number(value?.fetchedAt) || 0 });
    } catch { entries.push({ key, fetchedAt: 0 }); }
  }
  entries.sort((a, b) => b.fetchedAt - a.fetchedAt);
  for (const [index, entry] of entries.entries()) {
    if (now - entry.fetchedAt > TIMING_CACHE_MAX_AGE_MS || index >= TIMING_CACHE_MAX_ENTRIES) {
      try { storage.removeItem(entry.key); } catch { return; }
    }
  }
}

function writeEntry(location, date, method, school, source, value) {
  const storage = localStorage();
  if (!storage) return;
  const now = Date.now();
  const payload = {
    ...value,
    sourceKey: source,
    date,
    timeZone: value.timeZone || location.timeZone,
    location: { id: location.id || "", latitude: location.latitude, longitude: location.longitude, city: location.city || "" },
    fetchedAt: now,
  };
  try {
    storage.setItem(sourcePrayerCacheKey(location, date, method, school, source), JSON.stringify(payload));
    trimCache(storage, now);
  } catch { /* The resolved network value remains usable without persistent storage. */ }
}

function aladhanTimeZone(location) {
  return regionalPrayerTimeZone(location) || location.timeZone;
}

async function fetchAladhan({ location, date, method, school, signal }) {
  const regionalZone = regionalPrayerTimeZone(location);
  const fallbackZone = regionalZone || location.timeZone;
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal && typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeout]) : timeout;
  const data = await requestAladhanTimings({ location, date, method, school, signal: requestSignal });
  return {
    source: "aladhan", timings: data.timings,
    date, timeZone: location.source === "device" && !regionalZone ? data.meta?.timezone || fallbackZone : fallbackZone,
    fetchedAt: Date.now(),
  };
}

function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

async function resolveOnline(params, signal, cached) {
  const { location, date, method, school } = params;
  const sources = [
    { key: "manual", fetch: () => fetchManualPrayerTimes({ location, date, school, signal }) },
    ...(regionalPrayerTimeZone(location) ? [{ key: "regional", fetch: () => fetchRegionalPrayerTimes({ location, date, signal }) }] : []),
    { key: "aladhan", fetch: () => fetchAladhan({ location, date, method, school, signal }) },
  ];
  let lastError = null;
  for (const source of sources) {
    let value;
    try { value = await source.fetch(); }
    catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
      // If the source whose refresh failed owns this cache (or a more
      // authoritative source does), keep that value instead of downgrading.
      if (cached && SOURCE_RANK.get(cached.sourceKey) <= SOURCE_RANK.get(source.key)) return { value: cached, error };
      continue;
    }
    if (!value) {
      // A successful empty response confirms that this source has no entry.
      if (cached?.sourceKey === source.key) cached = null;
      continue;
    }
    const normalized = { ...value, sourceKey: source.key, date, timeZone: value.timeZone || aladhanTimeZone(location), fetchedAt: Date.now() };
    try {
      const valid = applyPrayerOffsets(normalized, {}).originalTimings;
      if (!Object.keys(valid).length) throw new Error("Prayer timing source returned no clock values.");
    } catch (error) {
      lastError = error;
      if (cached && SOURCE_RANK.get(cached.sourceKey) <= SOURCE_RANK.get(source.key)) return { value: cached, error };
      continue;
    }
    writeEntry(location, date, method, school, source.key, normalized);
    return { value: normalized, error: null };
  }
  if (cached) return { value: cached, error: lastError };
  if (lastError) throw lastError;
  throw new Error("Prayer times were unavailable for this location.");
}

function effectiveValue(value, params, offsets) {
  const effective = applyPrayerOffsets({
    ...value,
    date: params.date,
    timeZone: value.timeZone || params.location.timeZone,
    location: value.location || params.location,
  }, offsets);
  const age = Math.max(0, Date.now() - Number(value.fetchedAt || 0));
  effective.cache = value.cacheEntry ? {
    cached: true,
    freshness: age <= TIMING_CACHE_FRESH_MS ? "fresh" : "stale",
    ageMs: age,
  } : { cached: false, freshness: "live", ageMs: 0 };
  return effective;
}

export async function fetchEffectivePrayerTimes(location, date, method = "auto", school = "0", offsets = {}) {
  const params = { location, date, method, school };
  const cached = readCachedPrayerTimes(location, date, method, school);
  if (isOffline() && cached) return effectiveValue(cached, params, offsets);
  try {
    const result = await resolveOnline(params, new AbortController().signal, cached);
    return effectiveValue(result.value, params, offsets);
  } catch (error) {
    if (cached) return effectiveValue(cached, params, offsets);
    throw error;
  }
}

export function watchEffectivePrayerTimes(location, date, method, school, offsets, onValue, onError = () => {}) {
  const params = { location, date, method, school };
  const controller = new AbortController();
  let active = true;
  let activeOffsets = offsets || {};
  let latestSourceValue = null;
  let revalidation = Promise.resolve();
  const emit = (value) => {
    if (!active) return;
    latestSourceValue = value;
    onValue(effectiveValue(value, params, activeOffsets));
  };
  const refresh = async () => {
    if (!active || isOffline()) return;
    const cached = await Promise.resolve(readCachedPrayerTimes(location, date, method, school));
    try {
      const result = await resolveOnline(params, controller.signal, cached);
      if (result.value && result.value !== cached) emit(result.value);
    } catch (error) {
      if (!active || controller.signal.aborted) return;
      if (!cached) onError(error);
    }
  };
  const ready = Promise.resolve().then(() => {
    const cached = readCachedPrayerTimes(location, date, method, school);
    if (cached) emit(cached);
    if (isOffline()) {
      if (!cached) onError(new Error("Prayer times are not cached for this date and location."));
      return cached;
    }
    revalidation = refresh();
    return cached;
  });
  const onOnline = () => { revalidation = refresh(); };
  if (typeof window !== "undefined") window.addEventListener?.("online", onOnline);
  return {
    ready,
    setOffsets(nextOffsets) {
      activeOffsets = nextOffsets || {};
      if (latestSourceValue) emit(latestSourceValue);
    },
    refresh: () => { revalidation = refresh(); return revalidation; },
    get revalidation() { return revalidation; },
    cancel() {
      active = false;
      controller.abort();
      if (typeof window !== "undefined") window.removeEventListener?.("online", onOnline);
    },
  };
}

// Compatibility API for existing callers. It resolves online in source order,
// falls back to exact-date cached data on failure, and returns effective times.
export function fetchPrayerTimes(location, date, method = "auto", school = "0", offsets = {}) {
  return fetchEffectivePrayerTimes(location, date, method, school, offsets);
}
