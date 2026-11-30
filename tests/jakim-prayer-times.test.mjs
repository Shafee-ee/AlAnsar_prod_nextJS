import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { dateInTimeZone, fetchPrayerTimes, getUpcomingPrayer, prayerCacheKey, shiftDate } from "../src/app/app/features/prayer/prayerLogic.js";
import { searchPlaces } from "../src/lib/placeSearch.js";
import { jakim } from "../src/lib/regionalPrayer/jakim.js";
import { jakimZone } from "../src/lib/regionalPrayer/jakimZones.js";
import { createRegionalPrayerResolver } from "../src/lib/regionalPrayer/resolver.js";

const date = "2026-01-01";
const kualaLumpur = { countryCode: "MY", state: "Kuala Lumpur", timeZone: "Asia/Kuala_Lumpur" };
const row = { date: "01-Jan-2026", imsak: "05:56:00", fajr: "06:06:00", syuruk: "07:18:00",
  dhuhr: "13:19:00", asr: "16:42:00", maghrib: "19:17:00", isha: "20:31:00" };
const timings = { Fajr: "06:06", Sunrise: "07:18", Dhuhr: "13:19", Asr: "16:42", Maghrib: "19:17", Isha: "20:31" };

function response(zone, prayerTime, periodType = "year") {
  return Response.json({ status: "OK!", zone, periodType, prayerTime });
}

function createCache() {
  const entries = new Map();
  return {
    entries,
    async read(key) { return entries.get(key); },
    async merge(key, changes) {
      const previous = entries.get(key);
      entries.set(key, { ...previous, ...changes, days: { ...previous?.days, ...changes.days } });
    },
  };
}

test("official zone rules resolve the nine requested locations and keep ambiguous locations on fallback", () => {
  for (const [state, district, locality, zone] of [
    ["Kuala Lumpur", "WP. Kuala Lumpur", "Kuala Lumpur", "WLY01"],
    ["Putrajaya", "W.P. Putrajaya", "Putrajaya", "WLY01"],
    ["Labuan", "W.P. Labuan", "Labuan", "WLY02"],
    ["Johor", "Daerah Johor Baharu", "Johor Bahru", "JHR02"],
    ["Selangor", "Petaling", "Shah Alam", "SGR01"],
    ["Penang", "Daerah Timur Laut", "George Town", "PNG01"],
    ["Sabah", "Kota Kinabalu", "Kota Kinabalu", "SBH07"],
    ["Sarawak", "Bahagian Kuching", "Kuching", "SWK08"],
    ["Kedah", "", "Langkawi Islands", "KDH06"],
  ]) assert.equal(jakimZone({ state, district, locality }, date), zone, locality);

  assert.equal(jakimZone({ state: "Johor", district: "Mersing", locality: "Pulau Aur" }, date), "JHR01");
  assert.equal(jakimZone({ state: "Johor", district: "Mersing" }, date), null);
  assert.equal(jakimZone({ state: "Sabah", district: "Ranau" }, date), null);
  assert.equal(jakimZone({ state: "Sarawak", district: "Bahagian Kuching" }, date), null);
  assert.equal(jakimZone({ locality: "Kuala Lumpur" }, date), null);
  assert.equal(jakimZone({ state: "Penang", districtAmbiguous: true }, date), null);
  assert.equal(jakimZone({ state: "Johor", stateCode: "MY-12" }, date), null);
  assert.equal(jakimZone({ state: "Selangor", district: "Petaling", locality: "Shah Alam" }, "2027-01-01"), null);
});

test("JAKIM maps Gregorian dates and preserves nonzero seconds without using imsak", async (t) => {
  let rows = [row, { ...row, date: "31-Dis-2026", fajr: "06:06:17" }];
  let zone = "WLY01";
  t.mock.method(globalThis, "fetch", async (url) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.hostname, "www.e-solat.gov.my");
    assert.equal(endpoint.searchParams.get("zone"), "WLY01");
    assert.equal(endpoint.searchParams.get("period"), "year");
    return response(zone, rows);
  });
  assert.deepEqual(await jakim.fetchYear(2026, "WLY01"), {
    [date]: timings, "2026-12-31": { ...timings, Fajr: "06:06:17" },
  });
  for (rows of [[row, row], [{ ...row, date: "29-Feb-2026" }], [{ ...row, fajr: "25:00:00" }]]) {
    await assert.rejects(jakim.fetchYear(2026, "WLY01"));
  }
  rows = [row];
  zone = "WLY02";
  await assert.rejects(jakim.fetchYear(2026, "WLY01"), /Unexpected JAKIM/);
});

test("zone/year cache refreshes across Malaysian midnight and uses only exact cached dates on failures", async (t) => {
  let now = Date.parse("2026-12-31T15:58:00Z");
  const cache = createCache();
  const resolve = createRegionalPrayerResolver({ cache, now: () => now, onError() {} });
  let publishedYear = 2026;
  let januaryAvailable = false;
  let throttled = false;
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    requests++;
    const params = new URL(url).searchParams;
    const zone = params.get("zone");
    if (throttled) return new Response(null, { status: 429 });
    if (params.get("period") === "date") {
      assert.equal(params.get("date"), "2027-01-01");
      return januaryAvailable
        ? response(zone, [{ ...row, date: "01-Jan-2027" }], "date")
        : new Response(null, { status: 500 });
    }
    return response(zone, [{ ...row, date: publishedYear === 2026 ? "31-Dis-2026" : "01-Jan-2027" }]);
  });
  const lastDay = "2026-12-31";
  const firstDay = shiftDate(lastDay, 1);
  assert.equal(firstDay, "2027-01-01");
  const [today, tomorrow] = await Promise.all([
    resolve("MY", lastDay, kualaLumpur), resolve("MY", firstDay, kualaLumpur),
  ]);
  assert.equal(today.zone, "WLY01");
  assert.equal(tomorrow, null);
  assert.equal(requests, 3);
  assert.equal(await resolve("MY", firstDay, kualaLumpur), null);
  assert.equal(requests, 3);

  januaryAvailable = true;
  assert.deepEqual(await jakim.fetchYear(2027, "WLY01"), { [firstDay]: timings });

  now = Date.parse("2026-12-31T16:00:01Z");
  publishedYear = 2027;
  assert.equal((await resolve("MY", firstDay, kualaLumpur)).date, firstDay);
  assert.equal((await resolve("MY", firstDay, { state: "Labuan" })).zone, "WLY02");
  assert.equal(cache.entries.size, 3);
  assert(cache.entries.has("jakim-WLY01-2026"));
  assert(cache.entries.has("jakim-WLY01-2027"));
  assert(cache.entries.has("jakim-WLY02-2027"));

  now += 25 * 60 * 60 * 1000;
  throttled = true;
  const beforeThrottle = requests;
  assert.deepEqual((await resolve("MY", firstDay, kualaLumpur)).timings, timings);
  assert.equal(await resolve("MY", "2027-01-02", kualaLumpur), null);
  assert.equal(requests, beforeThrottle + 1);
  assert.equal(await resolve("ID", firstDay, kualaLumpur), null);
  assert.equal(await resolve("MY", firstDay, { state: "Selangor", district: "Petaling" }), null);
  assert.equal(requests, beforeThrottle + 1);
});

test("Malaysia search and GPS prefer JAKIM over a cached Aladhan result and defer to manual timings", async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  t.after(() => hooks.deregister());
  const { detectLocation } = await import("../src/app/app/features/location/locationService.js");
  const regional = createRegionalPrayerResolver({ cache: createCache(), now: () => Date.parse(date), onError() {} });
  let ambiguous = false;
  let manual = true;
  let regionCalls = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    const endpoint = new URL(url, "https://example.com");
    if (endpoint.hostname === "geocoding-api.open-meteo.com") return Response.json({ results: [{
      id: 1732903, name: "Shah Alam", admin1: "Selangor", admin2: "Petaling", country: "Malaysia",
      country_code: "MY", timezone: "Asia/Kuala_Lumpur", latitude: 3.085, longitude: 101.533,
    }] });
    if (endpoint.hostname === "api.bigdatacloud.net") return Response.json({
      locality: "Shah Alam", principalSubdivision: "Selangor", principalSubdivisionCode: "MY-10",
      countryCode: "MY", countryName: "Malaysia",
    });
    if (endpoint.hostname === "mygos.mygeoportal.gov.my") {
      assert(endpoint.pathname.endsWith("/7/query"));
      assert.equal(endpoint.searchParams.get("geometry"), "101.533,3.085");
      return Response.json({ features: [
        { attributes: { NAM: "PETALING" } },
        ...(ambiguous ? [{ attributes: { NAM: "KLANG" } }] : []),
      ] });
    }
    if (endpoint.pathname === "/api/prayer/manual") return Response.json(manual ? { source: "manual", timings } : null);
    if (endpoint.pathname === "/api/prayer/regional") {
      regionCalls++;
      const params = Object.fromEntries(endpoint.searchParams);
      return Response.json(await regional(params.countryCode, params.date, params));
    }
    if (endpoint.hostname === "www.e-solat.gov.my") return response("SGR01", [row]);
    assert.equal(endpoint.hostname, "api.aladhan.com");
    return Response.json({ code: 200, data: { timings: { Fajr: "05:50" } } });
  });

  const storage = new Map();
  globalThis.window = { localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  t.after(() => { delete globalThis.window; });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { geolocation: { getCurrentPosition: (success) => success({ coords: { latitude: 3.085, longitude: 101.533 } }) } },
  });
  t.after(() => Object.defineProperty(globalThis, "navigator", descriptor));

  const [selected] = await searchPlaces("Shah Alam");
  storage.set(prayerCacheKey(selected, date, "5", "1"), JSON.stringify({ timings: { Fajr: "04:59" } }));
  assert.equal((await fetchPrayerTimes(selected, date, "5", "1")).source, "manual");
  assert.equal(regionCalls, 0);
  manual = false;
  const gps = await detectLocation("en");
  assert.equal(gps.district, "petaling");
  assert.equal(gps.timeZone, "Asia/Kuala_Lumpur");
  for (const location of [selected, gps]) {
    const result = await fetchPrayerTimes(location, date, "5", "1");
    assert.equal(result.source, "jakim");
    assert.equal(result.zone, "SGR01");
    assert.deepEqual(result.timings, timings);
  }
  assert.equal((await fetchPrayerTimes(gps, "2026-01-02")).source, "aladhan");
  ambiguous = true;
  assert.equal((await fetchPrayerTimes(await detectLocation("en"), date, "5", "1")).source, "aladhan");
});

test("Malaysian local time and next-day highlighting preserve seconds at year rollover", () => {
  const now = Date.parse("2026-12-31T15:55:00Z");
  const localDate = dateInTimeZone(new Date(now), "Asia/Kuala_Lumpur");
  assert.equal(localDate, "2026-12-31");
  const next = getUpcomingPrayer({ ...timings, tomorrowFajr: "06:06:17" }, localDate, "Asia/Kuala_Lumpur", now);
  assert.equal(next.name, "Fajr");
  assert.equal(next.date, "2027-01-01");
  assert.equal(next.at, Date.parse("2026-12-31T22:06:17Z"));
});
