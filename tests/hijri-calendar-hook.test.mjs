import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { buildHijriCalendarRangeUrl, readHijriCalendarRangeResponse } = await import("../src/hooks/useHijriCalendarRange.js");
hooks.deregister();

test("builds a bounded range request without touching saved location state", () => {
  const url = buildHijriCalendarRangeUrl({
    cityId: "geonames-1263780", mode: "hijri", year: 1448, month: 6,
  });
  assert.equal(url, "/api/calendar/hijri/range?cityId=geonames-1263780&mode=hijri&year=1448&month=6");
  assert.equal(buildHijriCalendarRangeUrl({ cityId: "mangaluru", mode: "hijri", year: 1448, month: 6 }), null);
  assert.equal(buildHijriCalendarRangeUrl({ cityId: "geonames-1263780", mode: "gregorian", year: 0, month: 1 }), null);
});

test("preserves structured API errors for retry and UI handling", async () => {
  const body = { error: "The requested period precedes the verified anchor.", code: "BEFORE_VERIFIED_ANCHOR" };
  await assert.rejects(() => readHijriCalendarRangeResponse(Response.json(body, { status: 422 })), (error) => {
    assert.equal(error.status, 422);
    assert.equal(error.code, "BEFORE_VERIFIED_ANCHOR");
    assert.equal(error.message, body.error);
    return true;
  });
});

test("returns the server range unchanged so the client performs no Hijri calculations", async () => {
  const range = {
    mode: "gregorian", requested: { year: 2026, month: 12 },
    current: { hijriYear: 1448, hijriMonth: 6, hijriDay: 24 },
    days: [{ gregorianDate: "2026-12-04", hijri: { year: 1448, month: 6, day: 24 }, classification: "confirmed" }],
  };
  assert.deepEqual(await readHijriCalendarRangeResponse(Response.json(range)), range);
});
