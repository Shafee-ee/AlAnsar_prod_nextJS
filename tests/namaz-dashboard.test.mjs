import assert from "node:assert/strict";
import test from "node:test";
import { applyPrayerOffsets, getUpcomingPrayer } from "../src/app/app/features/prayer/prayerLogic.js";
import { buildNamazTimingRows, prayerProgressBetween } from "../src/app/app/features/prayer/namazDashboard.js";

const timeZone = "Asia/Kolkata";
const timings = { Fajr: "05:00", Sunrise: "06:15", Dhuhr: "12:20", Asr: "15:40", Maghrib: "18:30", Isha: "20:00" };
const source = (date, values = timings, offsets = {}) => applyPrayerOffsets({ date, timeZone, timings: values, source: "manual" }, offsets);

test("dashboard rows contain all six timings in effective chronological order with Sunrise informational", () => {
  const data = source("2026-04-10", timings, { Fajr: 2, Asr: -1, Sunrise: 1 });
  const rows = buildNamazTimingRows(data, "2026-04-10");
  assert.deepEqual(rows.map(({ name }) => name), ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]);
  assert.equal(rows.length, 6);
  assert.equal(rows.find((row) => row.name === "Sunrise").obligatory, false);
  assert.equal(rows.find((row) => row.name === "Fajr").originalTime, "05:00");
  assert.equal(rows.find((row) => row.name === "Fajr").effectiveTime, "05:02");
});

test("effective Isha crossing midnight remains chronologically ordered and shows its occurrence date", () => {
  const late = { Fajr: "05:00", Sunrise: "06:15", Dhuhr: "12:20", Asr: "15:40", Maghrib: "23:40", Isha: "23:55" };
  const data = source("2026-04-10", late, { Isha: 15 });
  const rows = buildNamazTimingRows(data, "2026-04-10");
  assert.equal(data.occurrenceDates.Isha, "2026-04-11");
  assert.ok(rows.findIndex(({ name }) => name === "Isha") > rows.findIndex(({ name }) => name === "Maghrib"));
  assert.equal(rows.find(({ name }) => name === "Isha").effectiveTime, "00:10");
});

test("next-prayer selection moves from Isha to tomorrow Fajr and progress uses the previous occurrence", () => {
  const date = "2026-04-10";
  const today = source(date);
  const tomorrow = source("2026-04-11", { ...timings, Fajr: "05:10" });
  const ishaAt = today.occurrenceEpochs.Isha;
  const now = ishaAt + 5 * 60_000;
  const next = getUpcomingPrayer({
    ...today.timings,
    occurrenceDates: today.occurrenceDates,
    occurrenceEpochs: today.occurrenceEpochs,
    tomorrowFajr: tomorrow.timings.Fajr,
    tomorrowTimeZone: timeZone,
    tomorrowFajrDate: tomorrow.occurrenceDates.Fajr,
    tomorrowFajrAt: tomorrow.occurrenceEpochs.Fajr,
  }, date, timeZone, now);
  assert.equal(next.name, "Fajr");
  assert.equal(next.at, tomorrow.occurrenceEpochs.Fajr);
  const progress = prayerProgressBetween([today], next, now);
  assert.equal(progress.previous.name, "Isha");
  assert.equal(progress.next.name, "Fajr");
  assert.ok(progress.fraction > 0 && progress.fraction < 1);
});

test("before today's Fajr, the previous day's Isha anchors prayer progress", () => {
  const yesterday = source("2026-04-09");
  const today = source("2026-04-10");
  const now = today.occurrenceEpochs.Fajr - 2 * 60 * 60_000;
  const progress = prayerProgressBetween([yesterday, today], {
    name: "Fajr", at: today.occurrenceEpochs.Fajr,
  }, now);
  assert.equal(progress.previous.name, "Isha");
  assert.equal(progress.next.name, "Fajr");
  assert.ok(progress.fraction > 0 && progress.fraction < 1);
});

test("yesterday Isha keeps the interval continuous at and after midnight", () => {
  const yesterday = source("2026-04-10");
  const today = source("2026-04-11");
  const next = { name: "Fajr", at: today.occurrenceEpochs.Fajr };

  const atMidnight = prayerProgressBetween([yesterday, today], next, today.occurrenceEpochs.Fajr - 5 * 60 * 60_000);
  const halfPastMidnight = prayerProgressBetween([yesterday, today], next, today.occurrenceEpochs.Fajr - 4.5 * 60 * 60_000);
  assert.equal(atMidnight.previous.name, "Isha");
  assert.ok(atMidnight.fraction > 0);
  assert.equal(halfPastMidnight.previous.name, "Isha");
  assert.ok(halfPastMidnight.fraction > atMidnight.fraction);

  const atFajr = prayerProgressBetween([yesterday, today], next, today.occurrenceEpochs.Fajr);
  assert.equal(atFajr.previous.name, "Fajr");
  assert.equal(atFajr.fraction, 0);
});

test("missing yesterday timing keeps the truthful no-previous fallback", () => {
  const today = source("2026-04-11");
  const progress = prayerProgressBetween([null, today], {
    name: "Fajr", at: today.occurrenceEpochs.Fajr,
  }, today.occurrenceEpochs.Fajr - 4 * 60 * 60_000);
  assert.equal(progress.previous, null);
  assert.equal(progress.fraction, 0);
});

test("adjusted Isha crossing midnight anchors the next Fajr interval at its effective instant", () => {
  const late = { ...timings, Maghrib: "23:40", Isha: "23:55" };
  const yesterday = source("2026-04-10", late, { Isha: 15 });
  const today = source("2026-04-11");
  assert.equal(yesterday.occurrenceDates.Isha, "2026-04-11");
  const now = yesterday.occurrenceEpochs.Isha + 20 * 60_000;
  const progress = prayerProgressBetween([yesterday, today], {
    name: "Fajr", at: today.occurrenceEpochs.Fajr,
  }, now);
  assert.equal(progress.previous.name, "Isha");
  assert.equal(progress.previous.at, yesterday.occurrenceEpochs.Isha);
  assert.ok(progress.fraction > 0 && progress.fraction < 1);
});
