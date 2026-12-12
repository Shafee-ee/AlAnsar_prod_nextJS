import assert from "node:assert/strict";
import test from "node:test";
import {
  createAladhanHijriMonthProvider,
  parseAladhanGregorianMonth,
  parseAladhanHijriMonth,
} from "../src/lib/aladhanHijri.js";
import { resolvePublicHijriRange } from "../src/lib/publicHijriCalendar.js";
import { fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

function row(gregorianDate, hijriYear, hijriMonth, hijriDay, length) {
  const [year, month, day] = gregorianDate.split("-");
  return {
    gregorian: { date: `${day}-${month}-${year}` },
    hijri: { method: "UAQ", date: `${String(hijriDay).padStart(2, "0")}-${String(hijriMonth).padStart(2, "0")}-${hijriYear}`, day: String(hijriDay), year: String(hijriYear), month: { number: hijriMonth, days: length } },
  };
}

function monthRows(start, length, hijriYear = 1448, hijriMonth = 6) {
  return Array.from({ length }, (_, index) => row(
    new Date(Date.parse(`${start}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10),
    hijriYear, hijriMonth, index + 1, length,
  ));
}

test("validates complete Gregorian and Hijri month payloads", () => {
  const gregorianPayload = { code: 200, data: monthRows("2024-02-01", 29) };
  const gregorian = parseAladhanGregorianMonth(gregorianPayload, 2024, 2);
  assert.equal(gregorian.length, 29);
  assert.equal(gregorian.at(-1).gregorianDate, "2024-02-29");

  const hijriPayload = { code: 200, data: monthRows("2024-03-11", 30, 1445, 9) };
  const hijri = parseAladhanHijriMonth(hijriPayload, 1445, 9);
  assert.equal(hijri.length, 30);
  assert.equal(hijri[0].hijriDay, 1);
  assert.equal(hijri.at(-1).gregorianDate, "2024-04-09");

  const malformed = { code: 200, data: monthRows("2024-02-01", 29).slice(1) };
  assert.equal(parseAladhanGregorianMonth(malformed, 2024, 2), null);
  const malformedHijri = monthRows("2024-03-11", 30, 1445, 9);
  malformedHijri[1] = malformedHijri[0];
  assert.equal(parseAladhanHijriMonth({ code: 200, data: malformedHijri }, 1445, 9), null);
});

test("deduplicates concurrent month requests, caches successes and cools down failures", async () => {
  let now = 0;
  let calls = 0;
  const provider = createAladhanHijriMonthProvider(async (url) => {
    calls += 1;
    assert.match(url, /calendarMethod=UAQ/);
    if (url.includes("/4/2024")) return Response.json({ code: 200, data: monthRows("2024-04-01", 30) });
    return Response.json({ code: 503, data: null }, { status: 503 });
  }, () => now);

  const [first, second] = await Promise.all([
    provider.getGregorianMonth(2024, 4), provider.getGregorianMonth(2024, 4),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(second, first);
  await provider.getGregorianMonth(2024, 4);
  assert.equal(calls, 1);
  await provider.getGregorianMonth(2024, 5);
  await provider.getGregorianMonth(2024, 5);
  assert.equal(calls, 2);
  now = 30_001;
  await provider.getGregorianMonth(2024, 5);
  assert.equal(calls, 3);
});

test("month-backed estimated ranges preserve the canonical response and use one or two months", async () => {
  const calls = [];
  const currentMonth = Array.from({ length: 31 }, (_, index) => ({
    gregorianDate: `2026-12-${String(index + 1).padStart(2, "0")}`,
    hijriYear: 1448, hijriMonth: index < 10 ? 6 : 7, hijriDay: index < 10 ? 21 + index : index - 9,
  }));
  const hijriMonth = Array.from({ length: 30 }, (_, index) => ({
    gregorianDate: `2026-12-${String(index + 1).padStart(2, "0")}`,
    hijriYear: 1448, hijriMonth: 6, hijriDay: index + 1,
  }));
  const cache = new Map();
  const monthProvider = {
    getGregorianMonth: async (year, month) => {
      const key = `g:${year}-${month}`;
      if (!cache.has(key)) { calls.push(key); cache.set(key, currentMonth); }
      return cache.get(key);
    },
    getHijriMonth: async (year, month) => {
      const key = `h:${year}-${month}`;
      if (!cache.has(key)) { calls.push(key); cache.set(key, hijriMonth); }
      return cache.get(key);
    },
  };
  const db = fixtureStore();
  const convert = async () => { throw new Error("per-day converter must not be used"); };
  const gregorian = await resolvePublicHijriRange(db, {
    cityId: "geonames-1277333", mode: "gregorian", year: 2026, month: 12,
    asOf: Date.parse("2026-12-04T12:00Z"), today: Date.parse("2026-12-04T12:00Z"), convert, monthProvider,
  });
  assert.equal(gregorian.days.length, 31);
  assert.equal(gregorian.source.kind, "estimated");
  assert.equal(gregorian.days[0].classification, "estimated");
  const hijri = await resolvePublicHijriRange(db, {
    cityId: "geonames-1277333", mode: "hijri", year: 1448, month: 6,
    asOf: Date.parse("2026-12-04T12:00Z"), today: Date.parse("2026-12-04T12:00Z"), convert, monthProvider,
  });
  assert.equal(hijri.days.length, 30);
  assert.deepEqual(calls, ["g:2026-12", "h:1448-6"]);
});
