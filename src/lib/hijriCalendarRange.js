import { resolveHijriDate } from "./hijriCalendar.js";
import { gregorianClock } from "./regionalPrayer/gregorianClock.js";
import { isGregorianDate } from "./regionalPrayer/gregorianDate.js";
import { MAX_FUTURE_MONTHS } from "./hijriCalendarConfig.js";

const DAY_MS = 86_400_000;
const MODES = new Set(["gregorian", "hijri"]);
const KINDS = new Set(["authority", "estimated"]);
const MAX_MONTH = 12;

export const DEFAULT_MAX_FUTURE_MONTHS = MAX_FUTURE_MONTHS;

export class HijriCalendarRangeError extends RangeError {
  constructor(code, message) {
    super(message);
    this.name = "HijriCalendarRangeError";
    this.code = code;
  }
}

function fail(code, message) {
  throw new HijriCalendarRangeError(code, message);
}

function ordinal(date) {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

function dateAt(value) {
  return new Date(value * DAY_MS).toISOString().slice(0, 10);
}

function addDays(date, days) {
  return dateAt(ordinal(date) + days);
}

function monthDays(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function validMonth(year, month) {
  return Number.isInteger(year) && year >= 1 && Number.isInteger(month)
    && month >= 1 && month <= MAX_MONTH;
}

function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function nextHijri(year, month) {
  return month === MAX_MONTH ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

function previousHijri(year, month) {
  return month === 1 ? { year: year - 1, month: MAX_MONTH } : { year, month: month - 1 };
}

function hijriDistance(from, to) {
  return (to.year - from.year) * MAX_MONTH + to.month - from.month;
}

function gregorianDistance(fromDate, year, month) {
  const from = fromDate.slice(0, 7).split("-").map(Number);
  return (year - from[0]) * 12 + month - from[1];
}

function validateInstant(value, label) {
  if (!Number.isSafeInteger(value) || !Number.isFinite(new Date(value).getTime())) {
    fail("INVALID_INPUT", `${label} must be an epoch-millisecond instant.`);
  }
}

function validateSource(source) {
  if (!source || !KINDS.has(source.kind)) fail("INVALID_SOURCE", "A calendar source is required.");
  if (source.kind === "authority") {
    if (!source.calendar || !Array.isArray(source.sightings)) {
      fail("INVALID_SOURCE", "An authority source requires calendar and sightings.");
    }
    if (typeof source.calendar.id !== "string" || typeof source.calendar.timeZone !== "string") {
      fail("INVALID_SOURCE", "An authority source requires a calendar ID and timezone.");
    }
  } else if (typeof source.timeZone !== "string" || typeof source.resolveDate !== "function") {
    fail("INVALID_SOURCE", "An estimated source requires a timezone and resolveDate function.");
  }
}

function validateRequest({ mode, year, month, maxFutureMonths }) {
  if (!MODES.has(mode)) fail("INVALID_MODE", "Calendar mode must be gregorian or hijri.");
  if (!Number.isInteger(year) || year < 1 || !Number.isInteger(month) || month < 1 || month > MAX_MONTH) {
    fail("INVALID_PERIOD", "A valid calendar year and month are required.");
  }
  if (!Number.isInteger(maxFutureMonths) || maxFutureMonths < 0) {
    fail("INVALID_LIMIT", "maxFutureMonths must be a non-negative integer.");
  }
}

function availableSightings(sightings, knowledgeCutoff) {
  return sightings.filter(({ confirmedAt }) => confirmedAt <= knowledgeCutoff);
}

function makeAuthorityResolver(source, knowledgeCutoff, boundaryForDate) {
  const sightings = availableSightings(source.sightings, knowledgeCutoff);
  const calendar = source.calendar;
  return (asOf) => resolveHijriDate({
    calendar,
    sightings,
    asOf,
    boundaryForDate,
  });
}

function makeBoundaryLookup(source, boundaryForDate) {
  const clock = gregorianClock(source.calendar?.timeZone ?? source.timeZone);
  const cache = new Map();
  return (date) => {
    if (!cache.has(date)) {
      const value = source.kind === "authority" && source.calendar.rollover?.kind === "supplied"
        ? boundaryForDate?.(date)
        : clock.fixedBoundary(date, source.kind === "authority"
          ? source.calendar.rollover?.time
          : "00:00");
      validateInstant(value, `Rollover boundary for ${date}`);
      if (clock.dateAt(value) !== date) fail("INVALID_BOUNDARY", `Rollover boundary for ${date} is not on that civil date.`);
      cache.set(date, value);
    }
    return cache.get(date);
  };
}

function canonicalStatus({ sourceKind, temporalStatus, month }) {
  const confirmation = sourceKind === "estimated"
    ? "provisional"
    : ["verified-anchor", "confirmed-sighting"].includes(month.startSource) ? "confirmed" : "provisional";
  const provenance = sourceKind === "estimated" ? "estimated" : "authority";
  const classification = sourceKind === "estimated"
    ? "estimated"
    : temporalStatus === "historical" ? "historical"
      : confirmation === "confirmed" ? "confirmed" : "provisional";
  return { classification, temporalStatus, confirmation, provenance };
}

function authorityCell(resolve, boundary, civilDate, todayDate, currentDate) {
  const at = boundary(civilDate);
  const resolved = resolve(at);
  const temporalStatus = civilDate < currentDate ? "historical" : civilDate === currentDate ? "current" : "upcoming";
  const status = canonicalStatus({ sourceKind: "authority", temporalStatus, month: resolved.month });
  return {
    gregorianDate: civilDate,
    rolloverAt: at,
    hijri: { year: resolved.hijriYear, month: resolved.hijriMonth, day: resolved.hijriDay },
    nextRolloverAt: resolved.nextRolloverAt,
    status,
    classification: status.classification,
    month: {
      id: resolved.month.id,
      length: resolved.month.expectedLength,
      startDate: resolved.month.startDate,
      startSource: resolved.month.startSource,
      startConfirmed: ["verified-anchor", "confirmed-sighting"].includes(resolved.month.startSource),
      decisionStatus: resolved.month.decisionStatus,
      lengthStatus: resolved.month.decisionStatus === "confirmed" ? "confirmed" : "provisional",
    },
    isToday: civilDate === todayDate,
    unavailableReason: null,
  };
}

function unavailableCell(civilDate, todayDate) {
  return {
    gregorianDate: civilDate,
    rolloverAt: null,
    hijri: null,
    nextRolloverAt: null,
    status: { classification: "historical", temporalStatus: "historical", confirmation: "provisional", provenance: "unavailable" },
    classification: "historical",
    month: { id: null, length: null, startDate: null, startSource: null, startConfirmed: false },
    isToday: civilDate === todayDate,
    unavailableReason: "before-verified-anchor",
  };
}

async function estimatedDate(source, date, cache) {
  if (!cache.has(date)) cache.set(date, Promise.resolve(source.resolveDate(date)));
  const result = await cache.get(date);
  if (result == null) return null;
  if (!validMonth(result.hijriYear, result.hijriMonth)
    || !Number.isInteger(result.hijriDay) || result.hijriDay < 1 || result.hijriDay > 30) {
    fail("INVALID_ESTIMATE", `Estimated Hijri date for ${date} is invalid.`);
  }
  return { hijriYear: result.hijriYear, hijriMonth: result.hijriMonth, hijriDay: result.hijriDay };
}

async function estimatedCell(source, date, todayDate, currentDate, cache, boundary) {
  const hijri = await estimatedDate(source, date, cache);
  const temporalStatus = date < currentDate ? "historical" : date === currentDate ? "current" : "upcoming";
  const status = canonicalStatus({ sourceKind: "estimated", temporalStatus, month: { startSource: "estimated" } });
  const canonicalHijri = hijri && { year: hijri.hijriYear, month: hijri.hijriMonth, day: hijri.hijriDay };
  return {
    gregorianDate: date,
    rolloverAt: boundary(date),
    hijri: canonicalHijri,
    nextRolloverAt: boundary(addDays(date, 1)),
    status,
    classification: status.classification,
    month: {
      id: canonicalHijri ? `estimated:${canonicalHijri.year}-${String(canonicalHijri.month).padStart(2, "0")}` : null,
      length: null,
      startDate: null,
      startSource: "estimated",
      startConfirmed: false,
    },
    isToday: date === todayDate,
    unavailableReason: canonicalHijri ? null : "estimate-unavailable",
  };
}

function estimatedMappedCell(source, mapping, todayDate, currentDate, boundary, monthLength = null, startDate = null) {
  const temporalStatus = mapping.gregorianDate < currentDate ? "historical" : mapping.gregorianDate === currentDate ? "current" : "upcoming";
  const status = canonicalStatus({ sourceKind: "estimated", temporalStatus, month: { startSource: "estimated" } });
  const hijri = { year: mapping.hijriYear, month: mapping.hijriMonth, day: mapping.hijriDay };
  return {
    gregorianDate: mapping.gregorianDate,
    rolloverAt: boundary(mapping.gregorianDate),
    hijri,
    nextRolloverAt: boundary(addDays(mapping.gregorianDate, 1)),
    status,
    classification: status.classification,
    month: {
      id: `estimated:${mapping.hijriYear}-${String(mapping.hijriMonth).padStart(2, "0")}`,
      length: monthLength,
      startDate,
      startSource: "estimated",
      startConfirmed: false,
    },
    isToday: mapping.gregorianDate === todayDate,
    unavailableReason: null,
  };
}

async function estimatedMonthRange(source, mode, year, month, asOf, todayDate, currentDate, maxFutureMonths, boundary) {
  const cache = new Map();
  const current = await estimatedDate(source, currentDate, cache);
  if (!current) fail("ESTIMATE_UNAVAILABLE", "The estimated current date is unavailable.");
  if (mode === "gregorian" && gregorianDistance(currentDate, year, month) > maxFutureMonths) {
    fail("FUTURE_RANGE_LIMIT", `Future navigation is limited to ${maxFutureMonths} Gregorian months.`);
  }
  if (mode === "hijri" && hijriDistance({ year: current.hijriYear, month: current.hijriMonth }, { year, month }) > maxFutureMonths) {
    fail("FUTURE_RANGE_LIMIT", `Future navigation is limited to ${maxFutureMonths} Hijri months.`);
  }
  const rows = await source.resolveMonth({ mode, year, month });
  if (!Array.isArray(rows) || rows.length < 28 || rows.length > 31 || rows.some((row) => !row?.gregorianDate)) {
    fail("ESTIMATE_UNAVAILABLE", "The estimated calendar month is incomplete or invalid.");
  }
  const days = rows.map((row) => estimatedMappedCell(source, row, todayDate, currentDate, boundary,
    mode === "hijri" ? rows.length : null, mode === "hijri" ? rows[0].gregorianDate : null));
  const period = mode === "gregorian"
    ? periodForGregorian(year, month)
    : periodForHijri(year, month, rows[0].gregorianDate, rows.length);
  const highlighted = mode === "gregorian" ? { year: current.hijriYear, month: current.hijriMonth } : { year, month };
  return baseResult(source, mode, year, month, asOf, {
    civilDate: currentDate, ...current, nextRolloverAt: boundary(addDays(currentDate, 1)),
  }, period, days.map((day) => ({ ...day, isInSelectedHijriMonth: Boolean(day.hijri
    && day.hijri.year === highlighted.year && day.hijri.month === highlighted.month) })), highlighted);
}

function grid(days, firstWeekday) {
  const cells = [...Array(firstWeekday).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

function periodForGregorian(year, month) {
  const start = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  const end = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(monthDays(year, month)).padStart(2, "0")}`;
  return { start, end, dayCount: monthDays(year, month) };
}

function periodForHijri(year, month, startDate, length) {
  return { start: startDate, end: addDays(startDate, length - 1), dayCount: length, year, month };
}

function baseResult(source, mode, year, month, asOf, current, period, days, highlighted) {
  return {
    source: {
      kind: source.kind,
      calendarId: source.kind === "authority" ? source.calendar.id : null,
      cityId: source.cityId ?? null,
      cityName: source.cityName ?? null,
      method: source.kind === "authority" ? "authority" : source.method ?? "UAQ",
      revision: source.kind === "authority" ? source.calendar.revision ?? null : null,
    },
    mode,
    requested: { year, month },
    current: current ? {
      gregorianDate: current.civilDate,
      hijriYear: current.hijriYear,
      hijriMonth: current.hijriMonth,
      hijriDay: current.hijriDay,
      nextRolloverAt: current.nextRolloverAt,
    } : null,
    period: {
      gregorianYear: mode === "gregorian" ? year : null,
      gregorianMonth: mode === "gregorian" ? month : null,
      hijriYear: mode === "hijri" ? year : highlighted?.year ?? null,
      hijriMonth: mode === "hijri" ? month : highlighted?.month ?? null,
      startGregorianDate: period.start,
      endGregorianDate: period.end,
      dayCount: period.dayCount,
    },
    highlightedHijriMonth: highlighted ? { year: highlighted.year, month: highlighted.month } : null,
    days,
    weeks: grid(days, new Date(`${period.start}T00:00:00Z`).getUTCDay()),
    asOf,
    knowledgeCutoff: asOf,
  };
}

async function estimatedHijriRange(source, year, month, asOf, todayDate, maxFutureMonths, cache, boundary) {
  const clock = gregorianClock(source.timeZone);
  const localToday = clock.dateAt(asOf);
  const today = await estimatedDate(source, localToday, cache);
  if (!today) fail("ESTIMATE_UNAVAILABLE", "The estimated current date is unavailable.");
  const distance = hijriDistance({ year: today.hijriYear, month: today.hijriMonth }, { year, month });
  if (distance > maxFutureMonths) fail("FUTURE_RANGE_LIMIT", `Future navigation is limited to ${maxFutureMonths} Hijri months.`);
  const approximate = ordinal(localToday) + Math.round(distance * 29.5) - today.hijriDay + 1;
  let start = null;
  for (let offset = -14; offset <= 14 && !start; offset += 1) {
    const candidate = dateAt(approximate + offset);
    const result = await estimatedDate(source, candidate, cache);
    if (result?.hijriYear === year && result.hijriMonth === month && result.hijriDay === 1) start = candidate;
  }
  if (!start) fail("ESTIMATE_RANGE_UNAVAILABLE", "The estimated Hijri month could not be located within the bounded search window.");
  const days = [];
  for (let offset = 0; offset < 31; offset += 1) {
    const date = addDays(start, offset);
    const cell = await estimatedCell(source, date, todayDate, localToday, cache, boundary);
    if (!cell.hijri || cell.hijri.year !== year || cell.hijri.month !== month) break;
    days.push(cell);
  }
  if (days.length !== 29 && days.length !== 30) fail("INVALID_ESTIMATE", "Estimated Hijri month must contain 29 or 30 days.");
  return { start, days };
}

/**
 * Resolve one canonical Gregorian/Hijri calendar range from an authority snapshot
 * or an injected estimated-date source. `asOf` is the knowledge cutoff: future
 * projections cannot use sightings confirmed after it.
 */
export async function resolveCalendarRange({
  source,
  mode,
  year,
  month,
  asOf = Date.now(),
  today = asOf,
  boundaryForDate,
  maxFutureMonths = DEFAULT_MAX_FUTURE_MONTHS,
} = {}) {
  validateSource(source);
  validateRequest({ mode, year, month, maxFutureMonths });
  validateInstant(asOf, "asOf");
  validateInstant(today, "today");
  const clock = gregorianClock(source.kind === "authority" ? source.calendar.timeZone : source.timeZone);
  const todayDate = clock.dateAt(today);
  const currentDate = clock.dateAt(asOf);
  if (mode === "gregorian" && gregorianDistance(currentDate, year, month) > maxFutureMonths) {
    fail("FUTURE_RANGE_LIMIT", `Future navigation is limited to ${maxFutureMonths} Gregorian months.`);
  }
  const boundary = makeBoundaryLookup(source, boundaryForDate);
  const cache = new Map();

  if (source.kind === "estimated") {
    if (typeof source.resolveMonth === "function") {
      return estimatedMonthRange(source, mode, year, month, asOf, todayDate, currentDate, maxFutureMonths, boundary);
    }
    const current = await estimatedDate(source, currentDate, cache);
    if (mode === "gregorian") {
      const period = periodForGregorian(year, month);
      const days = [];
      for (let date = period.start; date <= period.end; date = addDays(date, 1)) {
        days.push(await estimatedCell(source, date, todayDate, currentDate, cache, boundary));
      }
      const highlighted = current && { year: current.hijriYear, month: current.hijriMonth };
      return baseResult(source, mode, year, month, asOf, current && {
        civilDate: currentDate, ...current, nextRolloverAt: boundary(addDays(currentDate, 1)),
      }, period, days.map((day) => ({ ...day, isInSelectedHijriMonth: Boolean(highlighted && day.hijri
        && day.hijri.year === highlighted.year && day.hijri.month === highlighted.month) })), highlighted);
    }
    const found = await estimatedHijriRange(source, year, month, asOf, todayDate, maxFutureMonths, cache, boundary);
    return baseResult(source, mode, year, month, asOf, current && {
      civilDate: currentDate, ...current, nextRolloverAt: boundary(addDays(currentDate, 1)),
    }, periodForHijri(year, month, found.start, found.days.length), found.days.map((day) => ({ ...day, isInSelectedHijriMonth: true })), { year, month });
  }

  const resolve = makeAuthorityResolver(source, asOf, boundaryForDate);
  const current = resolve(asOf);
  const anchor = source.calendar.anchor;
  const anchorMonth = { year: anchor.hijriYear, month: anchor.hijriMonth };
  const target = { year, month };
  if ((mode === "hijri" && hijriDistance(anchorMonth, target) < 0)
    || (mode === "gregorian" && periodForGregorian(year, month).end < anchor.civilDate)) {
    fail("BEFORE_VERIFIED_ANCHOR", "The requested historical calendar range precedes the verified anchor.");
  }
  if (mode === "gregorian") {
    const period = periodForGregorian(year, month);
    const days = [];
    for (let date = period.start; date <= period.end; date = addDays(date, 1)) {
      days.push(date < anchor.civilDate ? unavailableCell(date, todayDate) : authorityCell(resolve, boundary, date, todayDate, current.civilDate));
    }
    const highlighted = { year: current.hijriYear, month: current.hijriMonth };
    return baseResult(source, mode, year, month, asOf, current, period, days.map((day) => ({ ...day, isInSelectedHijriMonth: Boolean(day.hijri
      && day.hijri.year === highlighted.year && day.hijri.month === highlighted.month) })), highlighted);
  }

  let cursor = anchorMonth;
  let start = anchor.civilDate;
  const monthAt = (monthStart) => {
    const startInfo = resolve(boundary(monthStart)).month;
    const monthId = `${source.calendar.id}:${cursor.year}-${String(cursor.month).padStart(2, "0")}`;
    const closing = boundary(addDays(monthStart, 29));
    const closingInfo = resolve(closing).month;
    const length = closingInfo.id === monthId ? 30 : 29;
    return {
      ...startInfo,
      expectedLength: length,
      decisionStatus: length === 29 ? "confirmed" : asOf >= closing ? "defaulted" : "pending",
    };
  };
  let monthInfo = monthAt(start);
  const targetDistance = hijriDistance(cursor, target);
  if (hijriDistance({ year: current.hijriYear, month: current.hijriMonth }, target) > maxFutureMonths) {
    fail("FUTURE_RANGE_LIMIT", `Future navigation is limited to ${maxFutureMonths} Hijri months.`);
  }
  for (let index = 0; index < targetDistance; index += 1) {
    start = addDays(start, monthInfo.expectedLength);
    cursor = nextHijri(cursor.year, cursor.month);
    monthInfo = monthAt(start);
  }
  const days = [];
  for (let offset = 0; offset < monthInfo.expectedLength; offset += 1) {
    days.push(authorityCell(resolve, boundary, addDays(start, offset), todayDate, current.civilDate));
  }
  return baseResult(source, mode, year, month, asOf, current, periodForHijri(year, month, start, monthInfo.expectedLength), days.map((day) => ({ ...day, isInSelectedHijriMonth: true })), target);
}

