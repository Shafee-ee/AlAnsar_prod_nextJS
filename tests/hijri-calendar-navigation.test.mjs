import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCalendarRoute,
  canNavigateNext,
  canNavigatePrevious,
  currentPeriod,
  MAX_FUTURE_MONTHS,
  referencePeriodForModeSwitch,
  stepCalendarPeriod,
} from "../src/app/app/features/calendar/calendarNavigation.js";

test("builds an explicit city calendar route without changing preference state", () => {
  assert.equal(MAX_FUTURE_MONTHS, 12);
  assert.equal(buildCalendarRoute({ cityId: "geonames-1277333" }), "/app/calendar?cityId=geonames-1277333");
  assert.equal(buildCalendarRoute({ cityId: "geonames-1277333", mode: "hijri", year: 1448, month: 6 }), "/app/calendar?cityId=geonames-1277333&mode=hijri&year=1448&month=6");
});

const current = {
  source: { kind: "authority" },
  current: { gregorianDate: "2026-12-12", hijriYear: 1448, hijriMonth: 6, hijriDay: 4 },
  days: [{ gregorianDate: "2026-12-01", hijri: { year: 1448, month: 6, day: 1 }, month: { startConfirmed: true } }],
};

test("steps Gregorian and Hijri year boundaries", () => {
  assert.deepEqual(stepCalendarPeriod({ mode: "gregorian", year: 2026, month: 12 }, 1), { mode: "gregorian", year: 2027, month: 1 });
  assert.deepEqual(stepCalendarPeriod({ mode: "gregorian", year: 2027, month: 1 }, -1), { mode: "gregorian", year: 2026, month: 12 });
  assert.deepEqual(stepCalendarPeriod({ mode: "hijri", year: 1448, month: 12 }, 1), { mode: "hijri", year: 1449, month: 1 });
});

test("uses API mappings for current and non-current mode switches", () => {
  assert.deepEqual(currentPeriod(current, "gregorian"), { mode: "gregorian", year: 2026, month: 12 });
  assert.deepEqual(referencePeriodForModeSwitch(current, { mode: "gregorian", year: 2026, month: 12 }, "hijri"), { mode: "hijri", year: 1448, month: 6 });
  const historical = { ...current, current: { ...current.current, gregorianDate: "2026-12-12" }, days: [{ gregorianDate: "2026-11-30", hijri: { year: 1448, month: 5, day: 29 }, month: {} }] };
  assert.deepEqual(referencePeriodForModeSwitch(historical, { mode: "gregorian", year: 2026, month: 11 }, "hijri"), { mode: "hijri", year: 1448, month: 5 });
  assert.deepEqual(referencePeriodForModeSwitch(current, { mode: "hijri", year: 1448, month: 6 }, "gregorian"), { mode: "gregorian", year: 2026, month: 12 });
});

test("disables known anchor and future boundaries while allowing historical estimates", () => {
  assert.equal(canNavigateNext(current, { mode: "gregorian", year: 2027, month: 12 }), false);
  assert.equal(canNavigateNext(current, { mode: "gregorian", year: 2027, month: 11 }), true);
  assert.equal(canNavigatePrevious({ ...current, days: [{ ...current.days[0], unavailableReason: "before-verified-anchor" }] }, { mode: "gregorian", year: 2026, month: 12 }), false);
  assert.equal(canNavigatePrevious({ source: { kind: "estimated" }, days: [] }, { mode: "hijri", year: 1, month: 1 }), true);
});
