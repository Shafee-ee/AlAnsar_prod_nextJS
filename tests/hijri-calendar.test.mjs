import assert from "node:assert/strict";
import test from "node:test";
import { resolveHijriDate } from "../src/lib/hijriCalendar.js";

const calendar = {
  id: "test-authority",
  timeZone: "Etc/UTC",
  rollover: { kind: "fixed", time: "00:00" },
  anchor: { hijriYear: 1448, hijriMonth: 12, civilDate: "2024-02-01" },
};
const sighting = {
  calendarId: calendar.id,
  hijriYear: 1448,
  hijriMonth: 12,
  day29Date: "2024-02-29",
  confirmedAt: Date.parse("2024-02-29T19:00Z"),
};
const resolve = (iso, options) => resolveHijriDate({ calendar, asOf: Date.parse(iso), ...options });
const date = ({ hijriYear, hijriMonth, hijriDay }) => [hijriYear, hijriMonth, hijriDay];

test("counts civil days and exposes day 28/29 reminder keys scoped to the authority and month", () => {
  assert.deepEqual(date(resolve("2024-02-01T00:00Z")), [1448, 12, 1]);
  assert.equal(resolve("2024-02-01").dateStatus, "confirmed");
  assert.deepEqual(date(resolve("2024-02-02")), [1448, 12, 2]);
  assert.equal(resolve("2024-02-02").dateStatus, "derived");
  const day28 = resolve("2024-02-28T11:00Z");
  assert.deepEqual(day28.reminders.day28, { key: "test-authority:1448-12:day-28", civilDate: "2024-02-28", due: true });
  const day29 = resolve("2024-02-29T18:00Z", { sightings: [sighting] });
  assert.equal(day29.reminders.day28.due, false);
  assert.equal(day29.month.decisionStatus, "pending");
  assert.deepEqual(day29.reminders.day29, { key: "test-authority:1448-12:day-29", civilDate: "2024-02-29", due: true });
});

test("a confirmed 29-day month rolls over the Hijri year at its boundary", () => {
  const options = { sightings: [sighting, { ...sighting }] };
  const before = resolve("2024-02-29T23:59:59.999Z", options);
  assert.deepEqual(date(before), [1448, 12, 29]);
  assert.equal(before.month.expectedLength, 29);
  assert.equal(before.month.decisionStatus, "confirmed");
  assert.equal(before.reminders.day29.due, false);
  assert.deepEqual(before.reminders.confirmed, { key: "test-authority:1448-12:confirmed", confirmedAt: sighting.confirmedAt });
  const after = resolve("2024-03-01", options);
  assert.deepEqual(date(after), [1449, 1, 1]);
  assert.equal(after.dateStatus, "confirmed");
  assert.equal(after.month.startSource, "confirmed-sighting");
  assert.deepEqual(after.month.startConfirmation, before.reminders.confirmed);
  const atBoundary = { ...sighting, confirmedAt: Date.parse("2024-03-01T00:00Z") };
  assert.deepEqual(date(resolve("2024-03-01", { sightings: [atBoundary] })), [1449, 1, 1]);
  assert.deepEqual(date(resolve("2024-04-01", options)), [1449, 2, 2]);
});

test("day 30 completes automatically and multiple offline months remain marked as derived", () => {
  const day30 = resolve("2024-03-01T23:59:59.999Z");
  assert.deepEqual(date(day30), [1448, 12, 30]);
  assert.equal(day30.month.decisionStatus, "defaulted");
  assert.equal(day30.month.expectedLength, 30);
  const next = resolve("2024-03-02");
  assert.deepEqual(date(next), [1449, 1, 1]);
  assert.equal(next.dateStatus, "derived");
  assert.equal(next.month.startSource, "automatic-30-day");
  const offline = resolve("2024-07-05");
  assert.deepEqual(date(offline), [1449, 5, 6]);
  assert.equal(offline.dateStatus, "derived");
  assert.equal(offline.month.startSource, "automatic-30-day");
  assert.equal(offline.month.decisionStatus, "pending");
  assert.deepEqual(date(resolve("2025-02-25")), [1450, 1, 1]);
});

test("uses Gregorian year boundaries and handles February in common and leap years", () => {
  const startOn = (civilDate) => ({ calendar: { ...calendar, anchor: { ...calendar.anchor, civilDate } } });
  assert.deepEqual(date(resolve("2025-01-02", startOn("2024-12-31"))), [1448, 12, 3]);
  assert.deepEqual(date(resolve("2024-03-01", startOn("2024-02-28"))), [1448, 12, 3]);
  assert.deepEqual(date(resolve("2025-03-01", startOn("2025-02-28"))), [1448, 12, 2]);
});

test("supports shared city authorities, independent sightings and timezone differences", () => {
  const east = { ...calendar, timeZone: "Asia/Kolkata" };
  const west = { ...calendar, id: "test-west", timeZone: "America/New_York" };
  const cityCalendars = { firstCity: east, secondCity: east, thirdCity: west };
  const byCity = (city) => resolve("2024-02-29T20:00Z", {
    calendar: cityCalendars[city],
    sightings: cityCalendars[city] === east ? [{ ...sighting, confirmedAt: Date.parse("2024-02-29T18:00Z") }] : [],
  });
  assert.deepEqual(byCity("firstCity"), byCity("secondCity"));
  assert.deepEqual(date(byCity("firstCity")), [1449, 1, 1]);
  assert.deepEqual(date(byCity("thirdCity")), [1448, 12, 29]);
  assert.notEqual(byCity("firstCity").month.id, byCity("thirdCity").month.id);
});

test("supports a fixed evening boundary and a date-specific supplied boundary", () => {
  const evening = { ...calendar, rollover: { kind: "fixed", time: "21:30" } };
  assert.deepEqual(date(resolve("2024-03-01T21:29:59.999Z", { calendar: evening })), [1448, 12, 29]);
  assert.deepEqual(date(resolve("2024-03-01T21:30Z", { calendar: evening })), [1448, 12, 30]);
  const supplied = { ...calendar, rollover: { kind: "supplied" } };
  const boundaryForDate = (day) => Date.parse(`${day}T${day === "2024-02-02" ? "18:23" : "18:20"}:00Z`);
  const inputs = { calendar: supplied, boundaryForDate };
  const before = resolve("2024-02-02T18:22:59.999Z", inputs);
  assert.deepEqual(date(before), [1448, 12, 1]);
  assert.equal(before.nextRolloverAt, Date.parse("2024-02-02T18:23Z"));
  assert.deepEqual(date(resolve("2024-02-02T18:23Z", inputs)), [1448, 12, 2]);
  const eveningSighting = { ...sighting, confirmedAt: Date.parse("2024-03-01T18:18Z") };
  assert.deepEqual(date(resolve("2024-03-01T18:20Z", { ...inputs, sightings: [eveningSighting] })), [1449, 1, 1]);
});

test("fixed rollovers handle skipped and repeated wall-clock times through daylight saving", () => {
  const inputs = (civilDate) => ({ calendar: {
    ...calendar, anchor: { ...calendar.anchor, civilDate },
    timeZone: "America/New_York", rollover: { kind: "fixed", time: "02:30" },
  } });
  assert.equal(resolve("2024-03-10T07:29:59Z", inputs("2024-03-09")).hijriDay, 1);
  assert.equal(resolve("2024-03-10T07:30Z", inputs("2024-03-09")).hijriDay, 2);
  const fall = inputs("2024-11-02");
  fall.calendar.rollover.time = "01:30";
  assert.equal(resolve("2024-11-03T05:29:59Z", fall).hijriDay, 1);
  assert.equal(resolve("2024-11-03T05:30Z", fall).hijriDay, 2);
  assert.equal(resolve("2024-11-03T06:10Z", fall).hijriDay, 2);
});

test("rejects conflicting, out-of-window and cross-calendar sightings", () => {
  assert.throws(() => resolve("2024-03-01", {
    sightings: [sighting, { ...sighting, confirmedAt: sighting.confirmedAt + 1 }],
  }), /Conflicting/);
  assert.throws(() => resolve("2024-03-02", {
    sightings: [{ ...sighting, confirmedAt: Date.parse("2024-03-01T00:01Z") }],
  }), /outside day 29/);
  assert.throws(() => resolve("2024-03-02", { sightings: [{ ...sighting, day29Date: "2024-02-28" }] }), /outside day 29/);
  assert.throws(() => resolve("2024-03-02", { sightings: [{ ...sighting, calendarId: "test-west" }] }), /Invalid moon-sighting/);
});

test("requires valid starting data and a boundary policy", () => {
  const invalid = [
    undefined,
    { ...calendar, anchor: { ...calendar.anchor, hijriMonth: 13 } },
    { ...calendar, anchor: { ...calendar.anchor, civilDate: "2023-02-29" } },
    { ...calendar, timeZone: "Invalid/Timezone" },
    { ...calendar, rollover: { kind: "fixed", time: "24:00" } },
    { ...calendar, rollover: { kind: "supplied" } },
  ];
  for (const entry of invalid) assert.throws(() => resolve("2024-03-01", { calendar: entry }), RangeError);
  assert.throws(() => resolve("2024-01-31T23:59:59.999Z"), /precedes/);
  assert.throws(() => resolve("invalid"), /reference instant/);
  assert.throws(() => resolve("2024-03-01", {
    calendar: { ...calendar, rollover: { kind: "supplied" } },
    boundaryForDate: () => undefined,
  }), /No valid rollover boundary/);
});
