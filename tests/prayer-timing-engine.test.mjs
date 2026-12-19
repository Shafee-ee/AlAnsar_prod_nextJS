import assert from "node:assert/strict";
import test from "node:test";
import {
  ADJUSTABLE_TIMING_NAMES, applyPrayerOffsets, fetchEffectivePrayerTimes, normalizePrayerOffsets,
  prayerCacheKey, readCachedPrayerTimes, sourcePrayerCacheKey, TIMING_CACHE_FRESH_MS, TIMING_CACHE_MAX_AGE_MS, watchEffectivePrayerTimes,
} from "../src/app/app/features/prayer/prayerTimingEngine.js";
import { getUpcomingPrayer } from "../src/app/app/features/prayer/prayerLogic.js";

const date = "2026-01-01";
const location = {
  id: "geonames-1880252", city: "Singapore", latitude: 1.29, longitude: 103.85,
  countryCode: "SG", timeZone: "Asia/Singapore", source: "manual",
};
const baseTimings = {
  Fajr: "05:44", Sunrise: "07:08", Dhuhr: "13:10", Asr: "16:34", Maghrib: "19:11", Isha: "20:25",
};

function testEnvironment(t, { offline = false, fetch: fetchImpl = async () => Response.json(null) } = {}) {
  const entries = new Map();
  const storage = {
    get length() { return entries.size; },
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, String(value)); },
    removeItem(key) { entries.delete(key); },
    key(index) { return [...entries.keys()][index] ?? null; },
  };
  const priorWindow = globalThis.window;
  const priorFetch = globalThis.fetch;
  const priorNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  globalThis.window = { localStorage: storage, addEventListener() {}, removeEventListener() {} };
  globalThis.fetch = fetchImpl;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: !offline } });
  t.after(() => {
    globalThis.window = priorWindow;
    globalThis.fetch = priorFetch;
    if (priorNavigator) Object.defineProperty(globalThis, "navigator", priorNavigator);
    else delete globalThis.navigator;
  });
  return { entries, storage };
}

function sourceResult(source, timings = baseTimings, sourceDate = date) {
  return { source, sourceKey: source === "muis" || source === "jakim" ? "regional" : source, date: sourceDate,
    timeZone: location.timeZone, timings: { ...timings }, fetchedAt: Date.now() };
}

function seedCache(storage, source, timings = baseTimings, sourceDate = date, method = "auto", school = "0") {
  const key = source === "regional" ? "regional" : source;
  storage.setItem(sourcePrayerCacheKey(location, sourceDate, method, school, key), JSON.stringify(sourceResult(source, timings, sourceDate)));
}

test("zero offsets preserve all source timing strings and source metadata", () => {
  const source = sourceResult("muis");
  const effective = applyPrayerOffsets(source);
  assert.deepEqual(effective.originalTimings, baseTimings);
  assert.deepEqual(effective.effectiveTimings, baseTimings);
  assert.deepEqual(effective.timings, baseTimings);
  assert.equal(effective.source, "muis");
  assert.equal(effective.timeZone, "Asia/Singapore");
  assert.equal(effective.date, date);
});

test("positive and negative offsets apply independently to all six timing entries", () => {
  assert.deepEqual(ADJUSTABLE_TIMING_NAMES, ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]);
  const effective = applyPrayerOffsets(sourceResult("manual"), {
    Fajr: 5, Sunrise: -3, Dhuhr: 10, Asr: -10, Maghrib: 1, Isha: -15,
  });
  assert.deepEqual(effective.effectiveTimings, {
    Fajr: "05:49", Sunrise: "07:05", Dhuhr: "13:20", Asr: "16:24", Maghrib: "19:12", Isha: "20:10",
  });
  assert.deepEqual(effective.originalTimings, baseTimings);
  assert.deepEqual(effective.offsetsMinutes, { Fajr: 5, Sunrise: -3, Dhuhr: 10, Asr: -10, Maghrib: 1, Isha: -15 });
});

test("invalid offset fields default to zero and chronology conflicts reject the whole adjustment", () => {
  const normalized = normalizePrayerOffsets({ Fajr: 16, Sunrise: 2.5, Foo: -1, Dhuhr: -15 });
  assert.equal(normalized.offsetsMinutes.Fajr, 0);
  assert.equal(normalized.offsetsMinutes.Sunrise, 0);
  assert.equal(normalized.offsetsMinutes.Dhuhr, -15);
  assert.deepEqual(normalized.invalidOffsets.sort(), ["Fajr", "Foo", "Sunrise"]);

  const conflicting = applyPrayerOffsets(sourceResult("aladhan", {
    Fajr: "06:00", Sunrise: "06:10", Dhuhr: "13:10", Asr: "16:34", Maghrib: "19:11", Isha: "20:25",
  }), { Fajr: 15, Sunrise: -15 });
  assert.equal(conflicting.adjustmentStatus, "invalid-chronology");
  assert.deepEqual(conflicting.effectiveTimings, conflicting.originalTimings);
  assert(Object.values(conflicting.offsetsMinutes).every((value) => value === 0));
});

test("minute offsets preserve seconds and normalize midnight crossings in the selected timezone", () => {
  const source = sourceResult("aladhan", {
    Fajr: "00:05:17", Sunrise: "00:30", Dhuhr: "12:00", Asr: "15:00", Maghrib: "19:00", Isha: "23:58",
  });
  const effective = applyPrayerOffsets(source, { Fajr: -15, Isha: 5 });
  assert.equal(effective.timings.Fajr, "23:50:17");
  assert.equal(effective.occurrenceDates.Fajr, "2025-12-31");
  assert.equal(effective.occurrenceDates.Isha, "2026-01-02");
  assert.equal(effective.timings.Isha, "00:03");
  const next = getUpcomingPrayer(effective, date, "Asia/Singapore", Date.parse("2025-12-31T15:40:00Z"));
  assert.equal(next.name, "Fajr");
  assert.equal(next.effectiveDate, "2025-12-31");
  assert.equal(next.at, Date.parse("2025-12-31T15:50:17Z"));
});

test("cache identity isolates location, date, method, school and source", () => {
  const key = sourcePrayerCacheKey(location, date, "5", "1", "regional");
  assert.notEqual(key, sourcePrayerCacheKey({ ...location, id: "other-city" }, date, "5", "1", "regional"));
  assert.notEqual(key, sourcePrayerCacheKey(location, "2026-01-02", "5", "1", "regional"));
  assert.notEqual(key, sourcePrayerCacheKey(location, date, "4", "1", "regional"));
  assert.notEqual(key, sourcePrayerCacheKey(location, date, "5", "0", "regional"));
  assert.notEqual(key, sourcePrayerCacheKey(location, date, "5", "1", "aladhan"));
  assert.equal(prayerCacheKey(location, date, "5", "1").startsWith("alansar-prayer-times-v1:"), true);
});

test("source priority is manual, regional, then AlAdhan", async (t) => {
  const requests = [];
  testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    requests.push(endpoint.pathname);
    if (endpoint.pathname === "/api/prayer/manual") return Response.json({ source: "manual", date, timeZone: location.timeZone, timings: baseTimings });
    if (endpoint.pathname === "/api/prayer/regional") return Response.json({ date, source: "muis", timeZone: location.timeZone, timings: baseTimings });
    throw new Error("AlAdhan must not be requested when manual timings exist.");
  } });
  const result = await fetchEffectivePrayerTimes(location, date);
  assert.equal(result.source, "manual");
  assert.deepEqual(requests, ["/api/prayer/manual"]);
});

test("regional timings remain ahead of the AlAdhan fallback", async (t) => {
  const requests = [];
  testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    requests.push(endpoint.pathname);
    if (endpoint.pathname === "/api/prayer/manual") return Response.json(null);
    if (endpoint.pathname === "/api/prayer/regional") return Response.json({ date, source: "muis", timeZone: location.timeZone, timings: baseTimings });
    throw new Error("AlAdhan must not be requested when regional timings exist.");
  } });
  const result = await fetchEffectivePrayerTimes(location, date);
  assert.equal(result.source, "muis");
  assert.deepEqual(requests, ["/api/prayer/manual", "/api/prayer/regional"]);
});

test("invalid chronological source data is rejected and the next source is tried", async (t) => {
  testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    if (endpoint.pathname === "/api/prayer/manual") return Response.json({ source: "manual", date, timeZone: location.timeZone,
      timings: { ...baseTimings, Fajr: "07:20", Sunrise: "07:08" } });
    if (endpoint.pathname === "/api/prayer/regional") return Response.json({ date, source: "muis", timeZone: location.timeZone, timings: baseTimings });
    throw new Error("AlAdhan must not be requested after valid regional timings");
  } });
  assert.equal((await fetchEffectivePrayerTimes(location, date)).source, "muis");
});

test("regional and AlAdhan results are written to source-specific cache entries", async (t) => {
  const regionalEnvironment = testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    if (endpoint.pathname === "/api/prayer/manual") return Response.json(null);
    if (endpoint.pathname === "/api/prayer/regional") return Response.json({ date, source: "muis", timeZone: location.timeZone, timings: baseTimings });
    throw new Error("Unexpected AlAdhan fallback");
  } });
  const regional = await fetchEffectivePrayerTimes(location, date);
  assert.equal(regional.source, "muis");
  assert.ok(regionalEnvironment.storage.getItem(sourcePrayerCacheKey(location, date, "auto", "0", "regional")));
});

test("AlAdhan fallback is cached independently after manual and regional misses", async (t) => {
  const requests = [];
  const environment = testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    requests.push(endpoint.pathname);
    if (endpoint.pathname === "/api/prayer/manual" || endpoint.pathname === "/api/prayer/regional") return Response.json(null);
    return Response.json({ code: 200, data: { timings: baseTimings, meta: { timezone: location.timeZone } } });
  } });
  const result = await fetchEffectivePrayerTimes(location, date, "5", "1");
  assert.equal(result.source, "aladhan");
  assert.deepEqual(requests, ["/api/prayer/manual", "/api/prayer/regional", "/v1/timings/01-01-2026"]);
  assert.ok(environment.storage.getItem(sourcePrayerCacheKey(location, date, "5", "1", "aladhan")));
});

test("offline cache returns immediately for the exact location/date and applies offsets once", async (t) => {
  const { storage } = testEnvironment(t, { offline: true, fetch: async () => { throw new Error("offline fetch must not run"); } });
  seedCache(storage, "manual");
  const cached = readCachedPrayerTimes(location, date);
  assert.equal(cached.source, "manual");
  const first = await fetchEffectivePrayerTimes(location, date, "auto", "0", { Fajr: 5 });
  const second = await fetchEffectivePrayerTimes(location, date, "auto", "0", { Fajr: 5 });
  assert.equal(first.timings.Fajr, "05:49");
  assert.equal(second.timings.Fajr, "05:49");
  assert.equal(first.cache.freshness, "fresh");
  assert.deepEqual(JSON.parse(storage.getItem(sourcePrayerCacheKey(location, date, "auto", "0", "manual"))).timings, baseTimings);
  assert.equal(readCachedPrayerTimes({ ...location, id: "other" }, date), null);
  assert.equal(readCachedPrayerTimes(location, "2026-01-02"), null);
});

test("cache freshness distinguishes background-revalidated data from data beyond its retention window", (t) => {
  const { storage } = testEnvironment(t, { offline: true });
  const key = sourcePrayerCacheKey(location, date, "auto", "0", "manual");
  storage.setItem(key, JSON.stringify({ ...sourceResult("manual"), fetchedAt: Date.now() - TIMING_CACHE_FRESH_MS - 1 }));
  assert.equal(readCachedPrayerTimes(location, date).source, "manual");
  assert.ok(Date.now() - readCachedPrayerTimes(location, date).fetchedAt > TIMING_CACHE_FRESH_MS);
  storage.setItem(key, JSON.stringify({ ...sourceResult("manual"), fetchedAt: Date.now() - TIMING_CACHE_MAX_AGE_MS - 1 }));
  assert.equal(readCachedPrayerTimes(location, date), null);
});

test("cached values are emitted before background revalidation then replaced with fresh source data", async (t) => {
  const { storage } = testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    if (endpoint.pathname === "/api/prayer/manual") return Response.json({
      source: "manual", date, timeZone: location.timeZone, timings: { ...baseTimings, Fajr: "05:50" },
    });
    throw new Error("Unexpected fallback request");
  } });
  seedCache(storage, "manual");
  const seen = [];
  const watcher = watchEffectivePrayerTimes(location, date, "auto", "0", {}, (value) => seen.push(value.timings.Fajr), (error) => { throw error; });
  await watcher.ready;
  assert.equal(seen[0], "05:44");
  await watcher.revalidation;
  assert.deepEqual(seen, ["05:44", "05:50"]);
  watcher.cancel();
});

test("temporary failure of a cached authoritative source does not downgrade to AlAdhan", async (t) => {
  const { storage } = testEnvironment(t, { fetch: async (url) => {
    const endpoint = new URL(url, "https://local.test");
    if (endpoint.pathname === "/api/prayer/manual") return new Response(null, { status: 503 });
    throw new Error("A lower-priority source must not replace cached manual timings");
  } });
  seedCache(storage, "manual");
  const seen = [];
  const watcher = watchEffectivePrayerTimes(location, date, "auto", "0", {}, (value) => seen.push(value), (error) => { throw error; });
  await watcher.ready;
  await watcher.revalidation;
  assert.equal(seen.at(-1).source, "manual");
  assert.equal(seen.at(-1).timings.Fajr, "05:44");
  watcher.cancel();
});

test("effective countdown uses adjusted timing epochs", () => {
  const effective = applyPrayerOffsets(sourceResult("manual"), { Dhuhr: 5 });
  const dhuhrAt = effective.occurrenceEpochs.Dhuhr;
  const next = getUpcomingPrayer(effective, date, location.timeZone, dhuhrAt - 60_000);
  assert.equal(next.name, "Dhuhr");
  assert.equal(next.at, dhuhrAt);
  assert.equal(next.at - (dhuhrAt - 60_000), 60_000);
});
