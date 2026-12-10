import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { createAladhanHijriConverter } from "../src/lib/aladhanHijri.js";
import { writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { listPublicHijriDates } from "../src/lib/publicHijriCalendar.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const indiaId = "geonames-1263780";
const bengaluru = "geonames-1277333";
const delhi = "geonames-1273294";
const dubai = "geonames-292223";
const write = (db, input, iso) => writeHijriCalendar(db, input, "private-admin-id", () => Date.parse(iso));
const list = (db, iso, options) => listPublicHijriDates(db, Date.parse(iso), { convert: async () => null, ...options });
const mapCity = (cityId, cityName, authorityId, revision = 0) => ({
  action: "map-city", cityId, cityName, calendarId: authorityId, revision, reason: "Private mapping reason",
});

function aladhanResponse(date, hijri = {}) {
  return Response.json({ code: 200, data: {
    gregorian: { date }, hijri: { day: date.startsWith("04") ? "24" : "25", month: { number: 6 }, year: "1448", method: "UAQ", ...hijri },
  } });
}

async function seedMangaluru(db) {
  await write(db, {
    ...configuration, timeZone: "Asia/Kolkata",
    anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2026-11-11", source: "Private reference" },
  }, "2026-12-04T12:00Z");
  await write(db, mapCity(indiaId, "Mangaluru", calendarId), "2026-12-04T12:00Z");
}

test("publishes only current date fields for mapped cities and applies a committed sighting and withdrawal", async () => {
  const db = fixtureStore();
  await seedMangaluru(db);
  await write(db, mapCity("shared-city", "Shared City", calendarId), "2026-12-04T12:00Z");
  const now = "2026-12-04T12:00Z";
  const date = { hijriYear: 1448, hijriMonth: 6, hijriDay: 24, nextRolloverAt: Date.parse("2026-12-04T18:30Z") };
  const response = await list(db, now);
  assert.equal(response.asOf, Date.parse(now));
  assert.deepEqual(response.cities.filter(({ source }) => source === "authority"), [
    { id: indiaId, name: "Mangaluru", source: "authority", date },
    { id: "shared-city", name: "Shared City", source: "authority", date },
  ]);

  const current = async (iso) => (await list(db, iso)).cities.find(({ id }) => id === indiaId).date;
  const boundary = "2026-12-09T18:30Z";
  assert.equal((await current("2026-12-09T18:29:59.999Z")).hijriDay, 29);
  assert.equal((await current(boundary)).hijriDay, 30);
  assert.equal((await current("2026-12-10T18:30Z")).hijriMonth, 7);

  const sighting = { calendarId, month: "1448-06" };
  await write(db, { ...sighting, action: "confirm", revision: 1 }, "2026-12-09T12:00Z");
  assert.deepEqual((await current(boundary)), {
    hijriYear: 1448, hijriMonth: 7, hijriDay: 1, nextRolloverAt: Date.parse("2026-12-10T18:30Z"),
  });
  await write(db, { ...sighting, action: "correct", revision: 2, reason: "Private correction reason" }, "2026-12-10T12:00Z");
  assert.equal((await current("2026-12-10T12:00Z")).hijriDay, 30);
  await write(db, mapCity("shared-city", "Shared City", null, 1), "2026-12-10T12:00Z");
  assert.equal((await list(db, "2026-12-10T12:00Z")).cities.some(({ id }) => id === "shared-city"), false);
});

test("applies a separate authority's supplied boundaries and isolates missing coverage", async () => {
  const db = fixtureStore();
  await seedMangaluru(db);
  await write(db, {
    ...configuration, calendarId: "dubai-authority", timeZone: "Asia/Dubai",
    anchor: { ...configuration.anchor, civilDate: "2026-12-03" },
    rollover: { kind: "supplied", source: "Private schedule", boundaries: {
      "2026-12-03": "2026-12-03T13:30Z", "2026-12-04": "2026-12-04T13:31Z", "2026-12-05": "2026-12-05T13:32Z",
    } },
  }, "2026-12-04T12:00Z");
  await write(db, mapCity(dubai, "Dubai", "dubai-authority"), "2026-12-04T12:00Z");
  assert.deepEqual((await list(db, "2026-12-04T13:31Z")).cities.find(({ id }) => id === dubai).date, {
    hijriYear: 1448, hijriMonth: 12, hijriDay: 2, nextRolloverAt: Date.parse("2026-12-05T13:32Z"),
  });
  const { cities } = await list(db, "2026-12-05T13:32Z", { convert: async () => ({ hijriYear: 1448, hijriMonth: 6, hijriDay: 25 }) });
  assert.deepEqual(cities.find(({ id }) => id === dubai), { id: dubai, name: "Dubai", source: "authority", date: null });
  assert.equal(cities.find(({ id }) => id === indiaId).date.hijriDay, 25);
});

test("fallback uses each city's local date and midnight and deduplicates conversions across cities and requests", async () => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const requested = [];
  const convert = createAladhanHijriConverter(async (url) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, "https://api.aladhan.com");
    assert.equal(endpoint.searchParams.get("calendarMethod"), "UAQ");
    const date = endpoint.pathname.split("/").at(-1);
    requested.push(date);
    return aladhanResponse(date);
  });
  const at = async (iso) => new Map((await list(db, iso, { convert })).cities.map((city) => [city.id, city]));
  const before = await at("2026-12-04T18:29:59.999Z");
  assert.deepEqual(before.get(indiaId), { id: indiaId, name: "Mangaluru", source: "authority", date: {
    hijriYear: 1448, hijriMonth: 6, hijriDay: 24, nextRolloverAt: Date.parse("2026-12-04T18:30Z"),
  } });
  assert.deepEqual(before.get(bengaluru), { id: bengaluru, name: "Bengaluru", source: "estimated", method: "UAQ", date: before.get(indiaId).date });
  assert.deepEqual(before.get(delhi).date, before.get(bengaluru).date);
  assert.equal(before.get(dubai).date.nextRolloverAt, Date.parse("2026-12-04T20:00Z"));

  const indiaMidnight = await at("2026-12-04T18:30Z");
  assert.equal(indiaMidnight.get(bengaluru).date.hijriDay, 25);
  assert.equal(indiaMidnight.get(delhi).date.hijriDay, 25);
  assert.equal(indiaMidnight.get(dubai).date.hijriDay, 24);
  const dubaiMidnight = await at("2026-12-04T20:00Z");
  assert.equal(dubaiMidnight.get(dubai).date.hijriDay, 25);
  assert.equal(dubaiMidnight.get(dubai).date.nextRolloverAt, Date.parse("2026-12-05T20:00Z"));
  assert.deepEqual(requested, ["04-12-2026", "05-12-2026"]);
});

test("failed or mismatched conversions cool down, recover and do not replace a cached date for another day", async () => {
  let now = 0;
  let calls = 0;
  const convert = createAladhanHijriConverter(async () => {
    calls += 1;
    if (calls === 1) return aladhanResponse("04-12-2026", { method: "HJCoSA" });
    if (calls === 3) return Response.json({}, { status: 503 });
    return aladhanResponse("04-12-2026");
  }, () => now);

  assert.equal(await convert("2026-12-04"), null);
  assert.equal(await convert("2026-12-04"), null);
  assert.equal(calls, 1);
  now = 30_000;
  assert.equal((await convert("2026-12-04")).hijriDay, 24);
  assert.equal(await convert("2026-12-05"), null);
  assert.equal((await convert("2026-12-04")).hijriDay, 24);
  assert.equal(calls, 3);
});

test("a newly configured authority takes over on the next read even when a conversion is cached", async (t) => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const convert = createAladhanHijriConverter(async () => aladhanResponse("04-12-2026", { day: "23" }));
  const at = "2026-12-04T12:00Z";
  const city = async () => (await list(db, at, { convert })).cities.find(({ id }) => id === bengaluru);
  assert.equal((await city()).source, "estimated");
  assert.equal((await city()).date.hijriDay, 23);
  await write(db, mapCity(bengaluru, "Bengaluru", calendarId), at);
  assert.equal((await city()).source, "authority");
  assert.equal((await city()).date.hijriDay, 24);

  const runTransaction = db.runTransaction;
  t.mock.method(console, "error", () => {});
  t.mock.method(db, "runTransaction", (operation, options) => runTransaction(({ get }) => operation({
    get(ref) {
      if (ref.path.includes("/sightings")) throw new Error("Temporary authority read failure");
      return get(ref);
    },
  }), options));
  assert.equal((await city()).source, "authority");
  assert.equal((await city()).date, null);
  assert.equal((await list(db, at, { convert })).cities.find(({ id }) => id === delhi).source, "estimated");
});

test("the public route reads without authentication, history, writes or cache reuse", async (t) => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const runTransaction = db.runTransaction;
  t.mock.method(db, "runTransaction", (operation, options) => {
    assert.deepEqual(options, { readOnly: true });
    return runTransaction(({ get }) => operation({
      get(ref) {
        assert.doesNotMatch(ref.path, /history/);
        return get(ref);
      },
    }));
  });
  t.mock.method(Date, "now", () => Date.parse("2026-12-04T12:00Z"));
  t.mock.method(globalThis, "fetch", async (url) => {
    const endpoint = new URL(url);
    if (endpoint.hostname === "geocoding-api.open-meteo.com") {
      assert.equal(endpoint.searchParams.get("id"), "1273874");
      return Response.json({ id: 1273874, name: "Kochi", country: "India", latitude: 9.94, longitude: 76.26, timezone: "Asia/Kolkata" });
    }
    assert.equal(endpoint.hostname, "api.aladhan.com");
    return aladhanResponse(endpoint.pathname.split("/").at(-1));
  });
  const key = Symbol.for("public-hijri-fixture");
  globalThis[key] = db;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") {
        const source = 'export const adminDB = globalThis[Symbol.for("public-hijri-fixture")]';
        return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
      }
      if (specifier.startsWith("@/lib/")) {
        return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis[key]; });

  const route = await import("../src/app/api/calendar/hijri/route.js");
  assert.equal(route.POST, undefined);
  const request = new Request("http://fixture.invalid/api/calendar/hijri?asOf=2024-01-01&history=1&cityId=geonames-1273874&timeZone=Etc%2FUTC");
  const response = await route.GET(request);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const { asOf, cities } = await response.json();
  assert.equal(asOf, Date.now());
  const date = { hijriYear: 1448, hijriMonth: 6, hijriDay: 24, nextRolloverAt: Date.parse("2026-12-04T18:30Z") };
  assert.deepEqual(cities.find(({ id }) => id === indiaId), { id: indiaId, name: "Mangaluru", source: "authority", date });
  assert.deepEqual(cities.find(({ name }) => name === "Kochi"), {
    id: "geonames-1273874", name: "Kochi", source: "estimated", method: "UAQ", date,
  });

  t.mock.method(console, "error", () => {});
  t.mock.method(db, "runTransaction", async () => { throw new Error("Private Firestore diagnostic"); });
  const failed = await route.GET(request);
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await failed.json(), { error: "Hijri dates are temporarily unavailable." });
});
