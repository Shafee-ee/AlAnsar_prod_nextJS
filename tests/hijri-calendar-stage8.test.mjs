import assert from "node:assert/strict";
import test from "node:test";
import { writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { listPublicHijriDates, resolvePublicHijriRange } from "../src/lib/publicHijriCalendar.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const targetCity = "geonames-1263780";
const sharedCity = "geonames-1277333";
const unrelatedCity = "geonames-1273294";
const estimatedCity = "geonames-292223";
const unrelatedAuthority = "stage8-unrelated-authority";
const write = (db, input, iso) => writeHijriCalendar(db, input, "stage8-admin", () => Date.parse(iso));
const mapCity = (cityId, name, authority, revision = 0) => ({
  action: "map-city", cityId, cityName: name, calendarId: authority, revision, reason: "Stage 8 isolated verification",
});
const at = (iso) => Date.parse(iso);

async function seed(db) {
  await write(db, {
    ...configuration,
    timeZone: "Asia/Kolkata",
    anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2026-11-11", source: "Stage 8 verified fixture" },
  }, "2026-12-04T12:00Z");
  await write(db, mapCity(targetCity, "Mangaluru", calendarId), "2026-12-04T12:00Z");
  await write(db, mapCity(sharedCity, "Bengaluru", calendarId), "2026-12-04T12:00Z");
  await write(db, {
    ...configuration,
    calendarId: unrelatedAuthority,
    authorityName: "Stage 8 Unrelated Authority",
    timeZone: "Asia/Kolkata",
    anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2026-11-11", source: "Stage 8 unrelated fixture" },
  }, "2026-12-04T12:00Z");
  await write(db, mapCity(unrelatedCity, "Delhi", unrelatedAuthority), "2026-12-04T12:00Z");
}

function estimatedConvert(date) {
  const day = Number(date.slice(-2));
  return Promise.resolve(day <= 30
    ? { hijriYear: 1448, hijriMonth: 6, hijriDay: day }
    : { hijriYear: 1448, hijriMonth: 7, hijriDay: 1 });
}

async function current(db, iso) {
  const response = await listPublicHijriDates(db, at(iso), { convert: estimatedConvert });
  return new Map(response.cities.map((city) => [city.id, city]));
}

async function range(db, cityId, mode, year, month, iso) {
  return resolvePublicHijriRange(db, {
    cityId, mode, year, month, asOf: at(iso), today: at(iso), convert: estimatedConvert,
  });
}

test("propagates confirmation, authority sharing, cutoff and correction across public surfaces", async () => {
  const db = fixtureStore();
  await seed(db);
  const beforeInstant = "2026-12-09T18:29:59.999Z";
  const beforeCurrent = await current(db, beforeInstant);
  assert.equal(beforeCurrent.get(targetCity).source, "authority");
  assert.equal(beforeCurrent.get(targetCity).date.hijriDay, 29);
  assert.deepEqual(beforeCurrent.get(sharedCity).date, beforeCurrent.get(targetCity).date);

  const beforeRange = await range(db, targetCity, "hijri", 1448, 6, beforeInstant);
  assert.equal(beforeRange.days.length, 30);
  assert.equal(beforeRange.days.at(-1).month.lengthStatus, "provisional");
  assert.deepEqual(beforeRange.days.find(({ isToday }) => isToday).hijri, { year: 1448, month: 6, day: 29 });

  await write(db, { action: "confirm", calendarId, month: "1448-06", revision: 1 }, "2026-12-09T12:00Z");
  const cutoff = await range(db, targetCity, "hijri", 1448, 6, "2026-12-09T11:00Z");
  assert.equal(cutoff.days.length, 30);
  assert.equal(cutoff.knowledgeCutoff, at("2026-12-09T11:00Z"));

  const afterInstant = "2026-12-09T18:30:00Z";
  const afterCurrent = await current(db, afterInstant);
  assert.deepEqual(afterCurrent.get(targetCity).date, {
    hijriYear: 1448, hijriMonth: 7, hijriDay: 1, nextRolloverAt: at("2026-12-10T18:30Z"),
  });
  assert.deepEqual(afterCurrent.get(sharedCity).date, afterCurrent.get(targetCity).date);
  assert.equal(afterCurrent.get(unrelatedCity).date.hijriMonth, 6);
  assert.equal(afterCurrent.get(unrelatedCity).date.hijriDay, 30);
  assert.equal(afterCurrent.get(estimatedCity).source, "estimated");

  const confirmedRange = await range(db, targetCity, "hijri", 1448, 6, afterInstant);
  assert.equal(confirmedRange.days.length, 29);
  assert.equal(confirmedRange.days.at(-1).status.confirmation, "confirmed");
  const followingRange = await range(db, targetCity, "hijri", 1448, 7, afterInstant);
  assert.equal(followingRange.days[0].gregorianDate, "2026-12-10");
  assert.equal(followingRange.days[0].status.provenance, "authority");

  await write(db, { action: "correct", calendarId, month: "1448-06", revision: 2, reason: "Stage 8 permitted withdrawal" }, "2026-12-10T12:00Z");
  const correctedCurrent = await current(db, afterInstant);
  assert.equal(correctedCurrent.get(targetCity).date.hijriMonth, 6);
  assert.equal(correctedCurrent.get(targetCity).date.hijriDay, 30);
  const correctedRange = await range(db, targetCity, "hijri", 1448, 6, afterInstant);
  assert.equal(correctedRange.days.length, 30);
  assert.equal(correctedRange.days.at(-1).month.lengthStatus, "provisional");
  const correctedFollowing = await range(db, targetCity, "hijri", 1448, 7, afterInstant);
  assert.equal(correctedFollowing.days[0].gregorianDate, "2026-12-11");
});
