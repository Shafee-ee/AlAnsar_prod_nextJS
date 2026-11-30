import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { dateInTimeZone, fetchPrayerTimes, getUpcomingPrayer, prayerCacheKey } from "../src/app/app/features/prayer/prayerLogic.js";
import { muis } from "../src/lib/regionalPrayer/muis.js";
import { createRegionalPrayerResolver } from "../src/lib/regionalPrayer/resolver.js";
import { searchPlaces } from "../src/lib/placeSearch.js";

const resource_id = "d_a6a206cba471fe04b62dd886ef5eaf22";
const first = {
  Date: "2026-01-01", Subuh: "05:44", Syuruk: "07:08", Zohor: "13:10",
  Asar: "16:34", Maghrib: "19:11", Isyak: "20:25",
};
const expected = { Fajr: "05:44", Sunrise: "07:08", Dhuhr: "13:10", Asr: "16:34", Maghrib: "19:11", Isha: "20:25" };

function dataset(records) {
  return Response.json({ success: true, result: { resource_id, records, total: records.length } });
}

function memoryCache() {
  const entries = new Map();
  return {
    entries,
    async read(key) { return entries.get(key); },
    async merge(key, changes) {
      const existing = entries.get(key);
      entries.set(key, { ...existing, ...changes, days: { ...existing?.days, ...changes.days } });
    },
  };
}

test("MUIS preserves all published fields and rejects malformed, duplicate and cross-year rows", async (t) => {
  let records = [first];
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(new URL(url).searchParams.get("q"), '{"Date":"2026"}');
    return dataset(records);
  });
  assert.deepEqual(await muis.fetchYear(2026), { "2026-01-01": expected });
  for (records of [
    [first, first], [{ ...first, Date: "2027-01-01" }], [{ ...first, Date: "2026-02-29" }], [{ ...first, Isyak: "8:25" }],
  ]) await assert.rejects(muis.fetchYear(2026));
});

test("regional cache deduplicates refresh, serves exact-date stale data and learns newly published years", async (t) => {
  const cache = memoryCache();
  let now = Date.parse("2026-12-31T14:00:00Z");
  let failure = false;
  let nextYear = [];
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    calls++;
    const year = JSON.parse(new URL(url).searchParams.get("q")).Date;
    return failure ? new Response(null, { status: 503 }) : dataset(year === "2026" ? [first] : nextYear);
  });
  const resolve = createRegionalPrayerResolver({ cache, now: () => now, onError() {} });
  const [hit, unavailable] = await Promise.all([
    resolve("SG", "2026-01-01"), resolve("SG", "2026-12-31"),
  ]);
  assert.equal(hit.source, "muis");
  assert.equal(hit.timeZone, "Asia/Singapore");
  assert.deepEqual(hit.timings, expected);
  assert.equal(unavailable, null);
  assert.equal(await resolve("SG", "2025-01-01"), null);
  assert.equal(await resolve("MY", "2026-01-01"), null);
  assert.equal(await resolve("ID", "2026-01-01"), null);
  assert.equal(calls, 1);

  // A new function instance can use the persisted cache.
  const fromAnotherInstance = createRegionalPrayerResolver({ cache, now: () => now, onError() {} });
  assert.deepEqual(await fromAnotherInstance("SG", "2026-01-01"), hit);
  assert.equal(calls, 1);
  assert.equal(await resolve("SG", "2027-01-01"), null);
  assert.equal(await resolve("SG", "2027-01-01"), null);
  assert.equal(calls, 2);

  now += 25 * 60 * 60 * 1000;
  failure = true;
  assert.deepEqual(await resolve("SG", "2026-01-01"), hit);
  assert.equal(await resolve("SG", "2026-01-02"), null);
  assert.equal(calls, 3);

  failure = false;
  nextYear = [{ ...first, Date: "2027-01-01", Subuh: "05:45" }];
  const newDay = await resolve("SG", "2027-01-01");
  assert.equal(newDay.date, "2027-01-01");
  assert.equal(newDay.timings.Fajr, "05:45");
  assert.equal(cache.entries.size, 2);
  assert.equal(calls, 4);
  now += 16 * 60 * 1000;
  await resolve("SG", "2026-01-01");
  assert.equal(calls, 5);
});

test("Singapore search and GPS use MUIS ahead of Aladhan, with manual priority and India regressions", async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { detectLocation, validateLocation } = await import("../src/app/app/features/location/locationService.js");
  const cache = memoryCache();
  const regional = createRegionalPrayerResolver({ cache, now: () => Date.parse("2026-01-01"), onError() {} });
  let regionalRequests = 0;
  let manualSingapore = false;
  let regionalFailure = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    const endpoint = new URL(url, "https://example.com");
    if (endpoint.hostname === "geocoding-api.open-meteo.com") {
      return Response.json({ results: [{
        id: 1880252, name: "Singapore", country: "Singapore", country_code: "SG",
        latitude: 1.29, longitude: 103.85, timezone: "Asia/Singapore",
      }] });
    }
    if (endpoint.hostname === "api.bigdatacloud.net") {
      return Response.json({ city: "新加坡", countryName: "ಸಿಂಗಾಪುರ", countryCode: "SG" });
    }
    if (endpoint.hostname === "data.gov.sg") return regionalFailure ? new Response(null, { status: 503 }) : dataset([first]);
    if (endpoint.pathname === "/api/prayer/manual") {
      const id = endpoint.searchParams.get("id");
      const matches = ["geonames-1263780", "geonames-1253952"].includes(id) || (manualSingapore && id === "geonames-1880252");
      return Response.json(matches ? { source: "manual", timings: { Fajr: "05:50" } } : null);
    }
    if (endpoint.pathname === "/api/prayer/regional") {
      regionalRequests++;
      return Response.json(await regional(endpoint.searchParams.get("countryCode"), endpoint.searchParams.get("date")));
    }
    assert.equal(endpoint.hostname, "api.aladhan.com");
    return Response.json({ code: 200, data: { timings: { Fajr: "04:59" }, meta: { timezone: "Asia/Kuala_Lumpur" } } });
  });

  const storage = new Map();
  globalThis.window = { localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  t.after(() => { delete globalThis.window; });
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { geolocation: { getCurrentPosition: (success) => success({ coords: { latitude: 1.29, longitude: 103.85 } }) } },
  });
  t.after(() => Object.defineProperty(globalThis, "navigator", navigatorDescriptor));

  const [selected] = await searchPlaces("Singapore");
  const detected = await detectLocation("kn");
  const legacy = validateLocation({ ...selected, countryCode: undefined, timeZone: "America/New_York" });
  assert.equal(detected.countryCode, "SG");
  assert.equal(detected.timeZone, "Asia/Singapore");
  assert.equal(legacy.timeZone, "Asia/Singapore");

  storage.set(prayerCacheKey(selected, first.Date, "5", "1"), JSON.stringify({ timings: { Fajr: "03:30" } }));
  manualSingapore = true;
  assert.equal((await fetchPrayerTimes(selected, first.Date)).source, "manual");
  assert.equal(regionalRequests, 0);
  manualSingapore = false;
  for (const location of [selected, detected, legacy]) {
    const result = await fetchPrayerTimes(location, first.Date, "5", "1");
    assert.equal(result.source, "muis");
    assert.deepEqual(result.timings, expected);
  }

  const absent = await fetchPrayerTimes(detected, "2026-01-02");
  assert.equal(absent.source, "aladhan");
  assert.equal(absent.timeZone, "Asia/Singapore");
  regionalFailure = true;
  assert.equal((await fetchPrayerTimes(selected, "2027-01-01")).source, "aladhan");

  const previousRequests = regionalRequests;
  for (const [id, source, latitude, longitude] of [
    ["geonames-1263780", "manual", 12.91, 74.85], // Mangaluru
    ["geonames-1253952", "manual", 13.34, 74.75], // Udupi
    ["geonames-1275339", "aladhan", 19.07, 72.87], // Mumbai
  ]) {
    const india = { id, latitude, longitude, countryCode: "IN", source: "manual", timeZone: "Asia/Kolkata" };
    assert.equal((await fetchPrayerTimes(india, first.Date)).source, source);
  }
  assert.equal(regionalRequests, previousRequests);
});

test("Singapore local date and countdown cross UTC midnight correctly", () => {
  const now = Date.parse("2025-12-31T21:30:00Z");
  const date = dateInTimeZone(new Date(now), "Asia/Singapore");
  assert.equal(date, "2026-01-01");
  const upcoming = getUpcomingPrayer(expected, date, "Asia/Singapore", now);
  assert.equal(upcoming.name, "Fajr");
  assert.equal(upcoming.at - now, 14 * 60_000);
});
