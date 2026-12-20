import assert from "node:assert/strict";
import test from "node:test";
import { applyPrayerOffsets } from "../src/app/app/features/prayer/prayerLogic.js";
import { resolveCelestialPrayerSky } from "../src/app/app/features/prayer/celestialPrayerSky.js";

const timeZone = "Asia/Kolkata";
const clocks = { Fajr: "05:00", Sunrise: "06:15", Dhuhr: "12:20", Asr: "15:40", Maghrib: "18:30", Isha: "20:00" };
const effective = (date, values = clocks, offsets = {}) => applyPrayerOffsets({ date, timeZone, timings: values }, offsets);
const day = (date, values, offsets) => effective(date, values, offsets);
const yesterday = day("2026-12-20");
const today = day("2026-12-21");
const tomorrow = day("2026-12-22");
const stateAt = (epoch, records = { yesterday, today, tomorrow }) => resolveCelestialPrayerSky({ now: epoch, ...records });

test("celestial sky follows each effective prayer-day interval, including midnight", () => {
  const at = (record, name) => record.occurrenceEpochs[name];
  assert.equal(stateAt(at(yesterday, "Isha") + 1), "isha");
  assert.equal(stateAt(at(today, "Fajr") - 1), "isha");
  assert.equal(stateAt(at(today, "Fajr")), "fajr");
  assert.equal(stateAt(at(today, "Sunrise")), "sunrise");
  assert.equal(stateAt(at(today, "Dhuhr")), "dhuhr");
  assert.equal(stateAt(at(today, "Asr")), "asr");
  assert.equal(stateAt(at(today, "Maghrib")), "maghrib");
  assert.equal(stateAt(at(today, "Isha")), "isha");
  assert.equal(stateAt(at(tomorrow, "Fajr")), "fajr");
});

test("adjusted effective timings drive sky transitions and midnight rollover", () => {
  const adjusted = day("2026-12-20", { ...clocks, Maghrib: "23:40", Isha: "23:55" }, { Isha: 15 });
  assert.equal(adjusted.occurrenceDates.Isha, "2026-12-21");
  assert.equal(stateAt(adjusted.occurrenceEpochs.Isha - 1, { yesterday: adjusted, today, tomorrow }), "maghrib");
  assert.equal(stateAt(adjusted.occurrenceEpochs.Isha, { yesterday: adjusted, today, tomorrow }), "isha");
});

test("night remains the truthful visual fallback when yesterday data is missing", () => {
  assert.equal(stateAt(today.occurrenceEpochs.Fajr - 1, { yesterday: null, today, tomorrow }), "isha");
  assert.equal(resolveCelestialPrayerSky({ now: Date.now(), yesterday: null, today: null, tomorrow: null }), null);
});

test("selected-location effective epochs determine local sky boundaries", () => {
  const inZone = (date, zone) => applyPrayerOffsets({ date, timeZone: zone, timings: clocks });
  const zoneRecords = (zone) => ({
    yesterday: inZone("2026-12-20", zone),
    today: inZone("2026-12-21", zone),
    tomorrow: inZone("2026-12-22", zone),
  });
  const now = Date.parse("2026-12-21T13:30:00Z");
  assert.equal(stateAt(now, zoneRecords("UTC")), "dhuhr");
  assert.equal(stateAt(now, zoneRecords("America/Los_Angeles")), "fajr");
});
