import assert from "node:assert/strict";
import test from "node:test";
import { applyPrayerOffsets } from "../src/app/app/features/prayer/prayerTimingEngine.js";
import { calculateRecommendedSehriCutoff } from "../src/app/app/features/prayer/sehriCutoff.js";

test("calculates the cutoff exactly 20 minutes before effective Fajr", () => {
  const fajrAt = Date.parse("2026-12-22T00:10:00Z");
  const cutoff = calculateRecommendedSehriCutoff(fajrAt, "Asia/Kolkata");
  assert.deepEqual(cutoff, {
    at: fajrAt - 20 * 60_000,
    date: "2026-12-22",
    time: "05:20",
  });
});

test("keeps cutoff date and clock in the selected timezone, independent of host timezone", () => {
  const fajrAt = Date.parse("2026-12-22T00:10:00Z");
  assert.deepEqual(calculateRecommendedSehriCutoff(fajrAt, "UTC"), {
    at: fajrAt - 20 * 60_000,
    date: "2026-12-21",
    time: "23:50",
  });
  assert.deepEqual(calculateRecommendedSehriCutoff(fajrAt, "Asia/Kolkata"), {
    at: fajrAt - 20 * 60_000,
    date: "2026-12-22",
    time: "05:20",
  });
});

test("reports a previous local date when subtracting 20 minutes crosses midnight", () => {
  const cutoff = calculateRecommendedSehriCutoff(Date.parse("2026-12-22T00:10:00Z"), "UTC");
  assert.equal(cutoff.date, "2026-12-21");
  assert.equal(cutoff.time, "23:50");
});

test("subtracts elapsed time across a daylight-saving boundary in the selected timezone", () => {
  const fajrAt = Date.parse("2026-03-08T07:10:00Z"); // 03:10 after New York's spring clock change.
  assert.deepEqual(calculateRecommendedSehriCutoff(fajrAt, "America/New_York"), {
    at: fajrAt - 20 * 60_000,
    date: "2026-03-08",
    time: "01:50",
  });
});

test("uses the resolved effective Fajr instant for negative, zero and positive adjustments", () => {
  const source = {
    date: "2026-12-22",
    timeZone: "Asia/Kolkata",
    timings: { Fajr: "05:00", Sunrise: "06:15", Dhuhr: "12:20", Asr: "15:40", Maghrib: "18:30", Isha: "20:00" },
  };
  for (const [offset, expectedFajr, expectedCutoff] of [[-5, "04:55", "04:35"], [0, "05:00", "04:40"], [5, "05:05", "04:45"]]) {
    const effective = applyPrayerOffsets(source, { Fajr: offset });
    const cutoff = calculateRecommendedSehriCutoff(effective.occurrenceEpochs.Fajr, effective.timeZone);
    assert.equal(effective.timings.Fajr, expectedFajr);
    assert.equal(cutoff.time, expectedCutoff);
    assert.equal(cutoff.at, effective.occurrenceEpochs.Fajr - 20 * 60_000);
  }
});

test("returns no cutoff when Fajr instant or selected timezone is invalid", () => {
  assert.equal(calculateRecommendedSehriCutoff(null, "Asia/Kolkata"), null);
  assert.equal(calculateRecommendedSehriCutoff(Number.NaN, "Asia/Kolkata"), null);
  assert.equal(calculateRecommendedSehriCutoff(Date.now(), "Not/A_Timezone"), null);
});
