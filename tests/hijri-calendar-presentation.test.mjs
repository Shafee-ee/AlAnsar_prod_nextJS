import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
    return next(specifier, context);
  },
});
const { WEEKDAY_LABELS, calendarCellView, calendarStatusItems, calendarTitle } = await import("../src/app/app/features/calendar/calendarPresentation.js");
const { hijriMonthLabel } = await import("../src/lib/hijriDateLabel.js");
hooks.deregister();

const day = (date, hijri, extra = {}) => ({
  gregorianDate: date,
  hijri,
  status: { provenance: "authority", confirmation: "confirmed", temporalStatus: "current" },
  month: { lengthStatus: "provisional" },
  ...extra,
});

test("renders Gregorian-primary and Hijri-primary canonical cells", () => {
  const value = day("2026-12-04", { year: 1448, month: 6, day: 24 }, { isToday: true, isInSelectedHijriMonth: true });
  assert.deepEqual(calendarCellView(value, "gregorian", "en"), {
    primary: "4", secondary: "24", monthName: "Jumadil Akhir", status: "confirmed", statusLabel: "Confirmed month beginning",
    lengthLabel: "Month length provisional", monthStartConfirmed: false, isToday: true, highlighted: true, unavailable: false,
    ariaLabel: "4, 24 Jumadil Akhir 1448, Confirmed month beginning, Month length provisional, Today",
  });
  const hijri = calendarCellView(value, "hijri", "kn");
  assert.equal(hijri.primary, "24");
  assert.match(hijri.secondary, /ಡಿಸೆಂ/);
  assert.equal(hijri.highlighted, true);
});

test("provides full localized month names for Gregorian cells while keeping year-free visuals accessible", () => {
  for (let month = 1; month <= 12; month += 1) {
    assert.match(hijriMonthLabel(month, 1448, "en"), /\s1448$/);
    assert.doesNotMatch(hijriMonthLabel(month, 1448, "kn"), /undefined/);
  }
  const cell = calendarCellView(day("2026-12-04", { year: 1448, month: 6, day: 24 }), "gregorian", "kn");
  assert.equal(cell.secondary, "24");
  assert.equal(cell.monthName, "ಜುಮಾದಿಲ್ ಆಖಿರ್");
  assert.match(cell.ariaLabel, /1448/);
  assert.equal(calendarCellView(day("2026-12-04", { year: 1448, month: 3, day: 24 }), "gregorian", "en").monthName, "Rabiul Awwal");
});

test("keeps 29-day and 30-day ranges, estimated status and unavailable cells explicit", () => {
  const days29 = Array.from({ length: 29 }, (_, index) => day(`2026-12-${String(index + 1).padStart(2, "0")}`, { year: 1448, month: 6, day: index + 1 }));
  const days30 = [...days29, day("2026-12-30", { year: 1448, month: 6, day: 30 }, { status: { provenance: "authority", confirmation: "provisional", temporalStatus: "upcoming" } })];
  assert.equal(days29.length, 29);
  assert.equal(days30.at(-1).hijri.day, 30);
  const unavailable = calendarCellView(day("2026-11-01", null, { status: { provenance: "unavailable", confirmation: "provisional", temporalStatus: "historical" } }), "gregorian", "en");
  assert.equal(unavailable.unavailable, true);
  assert.equal(unavailable.secondary, "Hijri date unavailable");
  const estimatedDay = { ...days30[0], status: { provenance: "estimated", confirmation: "provisional", temporalStatus: "upcoming" } };
  const estimated = calendarCellView(estimatedDay, "gregorian");
  assert.equal(estimated.status, "estimated");
  assert.deepEqual(calendarStatusItems({ days: [days30[0], estimatedDay] }), [
    { key: "confirmed", label: "Confirmed month beginning" },
    { key: "estimated", label: "Estimated date" },
    { key: "length-provisional", label: "Month length provisional" },
  ]);
});

test("provides bilingual headings and month titles", () => {
  assert.deepEqual(WEEKDAY_LABELS.kn, ["ಭಾನು", "ಸೋಮ", "ಮಂಗಳ", "ಬುಧ", "ಗುರು", "ಶುಕ್ರ", "ಶನಿ"]);
  const data = { period: { gregorianYear: 2026, gregorianMonth: 12, hijriYear: 1448, hijriMonth: 6 } };
  assert.equal(calendarTitle(data, "gregorian", "en"), "December 2026");
  assert.equal(calendarTitle(data, "hijri", "kn"), "ಜುಮಾದಿಲ್ ಆಖಿರ್ 1448");
});
