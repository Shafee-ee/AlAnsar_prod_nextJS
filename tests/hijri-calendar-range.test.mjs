import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_MAX_FUTURE_MONTHS, HijriCalendarRangeError, resolveCalendarRange } from "../src/lib/hijriCalendarRange.js";

const calendar = {
  id: "range-authority", timeZone: "Etc/UTC", rollover: { kind: "fixed", time: "00:00" },
  anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2024-02-01" }, revision: 4,
};
const sighting = (year, month, day29Date, confirmedAt) => ({
  calendarId: calendar.id, hijriYear: year, hijriMonth: month, day29Date, confirmedAt,
});
const authority = (sightings = []) => ({ kind: "authority", calendar, sightings, cityId: "mangaluru", cityName: "Mangaluru" });
const at = (date) => Date.parse(`${date}T12:00:00Z`);

test("Gregorian and Hijri ranges share canonical day objects and highlight the current Islamic month", async () => {
  const result = await resolveCalendarRange({ source: authority(), mode: "gregorian", year: 2024, month: 2, asOf: at("2024-02-10") });
  assert.equal(result.days.length, 29);
  assert.equal(result.weeks.flat().filter(Boolean).length, 29);
  assert.deepEqual(result.days[0].hijri, { year: 1448, month: 6, day: 1 });
  assert.equal(result.days[9].status.temporalStatus, "current");
  assert.equal(result.days[9].status.confirmation, "confirmed");
  assert.equal(result.days[9].status.provenance, "authority");
  assert.equal(result.days[9].isInSelectedHijriMonth, true);

  const hijri = await resolveCalendarRange({ source: authority(), mode: "hijri", year: 1448, month: 6, asOf: at("2024-02-10") });
  assert.deepEqual(hijri.days.slice(0, 29).map(({ gregorianDate, hijri }) => ({ gregorianDate, hijri })), result.days.map(({ gregorianDate, hijri }) => ({ gregorianDate, hijri })));
});

test("confirmed sightings produce a 29-day month and recalculated following month", async () => {
  const sightings = [sighting(1448, 6, "2024-02-29", at("2024-02-29"))];
  const rajab = await resolveCalendarRange({ source: authority(sightings), mode: "hijri", year: 1448, month: 6, asOf: at("2024-03-02") });
  assert.equal(rajab.days.length, 29);
  assert.equal(rajab.days.at(-1).hijri.day, 29);
  const next = await resolveCalendarRange({ source: authority(sightings), mode: "hijri", year: 1448, month: 7, asOf: at("2024-03-02") });
  assert.equal(next.days[0].gregorianDate, "2024-03-01");
  assert.equal(next.days[0].hijri.day, 1);
  assert.equal(next.days[0].month.startSource, "confirmed-sighting");
});

test("unconfirmed months complete 30 days and remain provisional", async () => {
  const result = await resolveCalendarRange({ source: authority(), mode: "hijri", year: 1448, month: 6, asOf: at("2024-02-29") });
  assert.equal(result.days.length, 30);
  assert.equal(result.days.at(-1).hijri.day, 30);
  assert.equal(result.days.at(-1).status.confirmation, "confirmed");
  assert.equal(result.days.at(-1).month.lengthStatus, "provisional");
  assert.equal(result.days.at(-1).status.provenance, "authority");
});

test("future projections respect the knowledge cutoff", async () => {
  const late = sighting(1448, 6, "2024-02-29", Date.parse("2024-03-01T00:00:00Z"));
  const result = await resolveCalendarRange({ source: authority([late]), mode: "hijri", year: 1448, month: 7, asOf: at("2024-02-29") });
  assert.equal(result.days[0].gregorianDate, "2024-03-02");
  assert.equal(result.days[0].month.startSource, "automatic-30-day");
  const known = await resolveCalendarRange({ source: authority([late]), mode: "hijri", year: 1448, month: 7, asOf: at("2024-03-02") });
  assert.equal(known.days[0].gregorianDate, "2024-03-01");
});

test("Gregorian ranges expose unavailable cells before the anchor and reject unsupported historical months", async () => {
  const mixedCalendar = { ...calendar, anchor: { ...calendar.anchor, civilDate: "2024-02-15" } };
  const mixed = await resolveCalendarRange({ source: { ...authority(), calendar: mixedCalendar }, mode: "gregorian", year: 2024, month: 2, asOf: at("2024-02-20") });
  assert.equal(mixed.days[0].hijri, null);
  assert.equal(mixed.days[0].unavailableReason, "before-verified-anchor");
  await assert.rejects(() => resolveCalendarRange({ source: authority(), mode: "gregorian", year: 2023, month: 12, asOf: at("2024-02-10") }), (error) => {
    assert.ok(error instanceof HijriCalendarRangeError);
    return error.code === "BEFORE_VERIFIED_ANCHOR";
  });
});

test("estimated ranges use injected dates, retain estimated provenance and cache requests", async () => {
  let calls = 0;
  const source = {
    kind: "estimated", timeZone: "Etc/UTC", cityId: "unmapped", cityName: "Example", method: "UAQ",
    resolveDate(date) {
      calls += 1;
      const day = Number(date.slice(-2));
      return { hijriYear: 1500, hijriMonth: 1, hijriDay: day <= 30 ? day : 1 };
    },
  };
  const result = await resolveCalendarRange({ source, mode: "gregorian", year: 2024, month: 2, asOf: at("2024-02-10") });
  assert.equal(result.days.every(({ status }) => status.provenance === "estimated"), true);
  assert.equal(result.days.every(({ classification }) => classification === "estimated"), true);
  assert.equal(calls, 29);
});

test("future navigation uses the configured limit", async () => {
  await resolveCalendarRange({ source: authority(), mode: "hijri", year: 1449, month: 6, asOf: at("2024-02-10") });
  await assert.rejects(() => resolveCalendarRange({ source: authority(), mode: "hijri", year: 1449, month: 7, asOf: at("2024-02-10"), maxFutureMonths: 0 }), (error) => error.code === "FUTURE_RANGE_LIMIT");
  assert.equal(DEFAULT_MAX_FUTURE_MONTHS, 12);
});

