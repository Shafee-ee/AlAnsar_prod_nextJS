import assert from "node:assert/strict";
import test from "node:test";

// Run against the deployment being verified. These requests only read timings.
const origin = process.env.NAMAZ_TEST_ORIGIN;

test("deployment serves the published Mangaluru timetable and its approved coverage", { skip: !origin }, async () => {
  const expected = {
    date: "2026-11-30",
    timeZone: "Asia/Kolkata",
    source: "manual",
    timings: { Fajr: "05:15", Sunrise: "06:35", Dhuhr: "12:22", Maghrib: "18:05", Asr: "15:39", Isha: "19:20" },
  };
  const locations = [
    { city: "Mangaluru", id: "geonames-1263780", latitude: 12.91723, longitude: 74.85603, result: expected },
    { city: "Udupi", id: "geonames-1253952", latitude: 13.33467, longitude: 74.74617, result: expected },
    { city: "Kundapura", id: "geonames-1273834", latitude: 13.63126, longitude: 74.6902, result: null },
  ];
  for (const { city, result, ...location } of locations) {
    const url = new URL("/api/prayer/manual", origin);
    url.search = new URLSearchParams({ ...location, date: expected.date, timeZone: expected.timeZone, school: "0" });
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    assert.equal(response.status, 200, `${city}: the deployment must serve GET /api/prayer/manual`);
    assert.match(response.headers.get("content-type") || "", /^application\/json/);
    assert.deepEqual(await response.json(), result, city);
  }
});
