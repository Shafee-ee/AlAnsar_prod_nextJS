import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { resolvePublicHijriRange } from "../src/lib/publicHijriCalendar.js";
import { writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const indiaId = "geonames-1263780";
const bengaluru = "geonames-1277333";
const write = (db, input, iso) => writeHijriCalendar(db, input, "private-admin-id", () => Date.parse(iso));
const mapCity = (cityId, cityName, authorityId, revision = 0) => ({
  action: "map-city", cityId, cityName, calendarId: authorityId, revision, reason: "Private mapping reason",
});

async function seedMangaluru(db) {
  await write(db, {
    ...configuration, timeZone: "Asia/Kolkata",
    anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2026-11-11", source: "Private reference" },
  }, "2026-12-04T12:00Z");
  await write(db, mapCity(indiaId, "Mangaluru", calendarId), "2026-12-04T12:00Z");
}

test("authoritative range reads mapping and sightings in one read-only snapshot", async () => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const original = db.runTransaction;
  let reads = 0;
  db.runTransaction = (operation, options) => original(({ get, ...transaction }) => operation({
    ...transaction,
    get(ref) {
      reads += 1;
      assert.doesNotMatch(ref.path, /history/);
      return get(ref);
    },
  }), { ...options, readOnly: true });

  const result = await resolvePublicHijriRange(db, {
    cityId: indiaId, mode: "gregorian", year: 2026, month: 12,
    asOf: Date.parse("2026-12-04T12:00Z"), today: Date.parse("2026-12-04T12:00Z"),
  });
  assert.equal(reads, 3);
  assert.equal(result.source.kind, "authority");
  assert.equal(result.source.cityId, indiaId);
  assert.deepEqual(result.days.find(({ isToday }) => isToday).hijri, { year: 1448, month: 6, day: 24 });
});

test("a new authority confirmation is visible on the next request", async () => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const before = await resolvePublicHijriRange(db, {
    cityId: indiaId, mode: "hijri", year: 1448, month: 6,
    asOf: Date.parse("2026-12-09T18:29:59.999Z"),
  });
  assert.equal(before.days.length, 30);
  await write(db, { action: "confirm", calendarId, month: "1448-06", revision: 1 }, "2026-12-09T18:30Z");
  const after = await resolvePublicHijriRange(db, {
    cityId: indiaId, mode: "hijri", year: 1448, month: 6,
    asOf: Date.parse("2026-12-10T12:00Z"),
  });
  assert.equal(after.days.length, 29);
  assert.equal(after.days.at(-1).hijri.day, 29);
});

test("estimated ranges reuse the bounded month result and do not repeat conversions", async () => {
  const db = fixtureStore();
  let calls = 0;
  const convert = async (date) => {
    calls += 1;
    const day = Number(date.slice(-2));
    return day <= 30
      ? { hijriYear: 1448, hijriMonth: 6, hijriDay: day }
      : { hijriYear: 1448, hijriMonth: 7, hijriDay: 1 };
  };
  const request = {
    cityId: bengaluru, mode: "hijri", year: 1448, month: 6,
    asOf: Date.parse("2026-12-04T12:00Z"), today: Date.parse("2026-12-04T12:00Z"), convert,
  };
  const first = await resolvePublicHijriRange(db, request);
  const firstCalls = calls;
  const second = await resolvePublicHijriRange(db, request);
  assert.equal(firstCalls, 45);
  assert.equal(first.days.length, 30);
  assert.deepEqual(second.days, first.days);
  assert.equal(calls, firstCalls);
  assert.equal(first.source.kind, "estimated");
  assert.equal(first.days.every(({ classification }) => classification === "estimated"), true);
});

test("range route validates input and returns the public response contract", async (t) => {
  const db = fixtureStore();
  await seedMangaluru(db);
  const key = Symbol.for("public-hijri-range-fixture");
  globalThis[key] = db;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") {
        const source = 'export const adminDB = globalThis[Symbol.for("public-hijri-range-fixture")]';
        return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
      }
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis[key]; });
  t.mock.method(Date, "now", () => Date.parse("2026-12-04T12:00Z"));
  const route = await import("../src/app/api/calendar/hijri/range/route.js");
  const response = await route.GET(new Request(`http://fixture.invalid/api/calendar/hijri/range?cityId=${indiaId}&mode=gregorian&year=2026&month=12`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const body = await response.json();
  assert.equal(body.source.cityId, indiaId);
  assert.equal(body.mode, "gregorian");
  assert.equal(body.days.length, 31);

  const invalid = await route.GET(new Request("http://fixture.invalid/api/calendar/hijri/range?cityId=bad&mode=gregorian&year=2026&month=12"));
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: "A valid cityId is required.", code: "INVALID_CITY" });
});
