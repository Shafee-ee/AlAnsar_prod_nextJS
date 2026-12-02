import { isGregorianDate } from "./regionalPrayer/gregorianDate.js";

const DAY_MS = 86_400_000;
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const CALENDAR_ID = /^[a-z0-9][a-z0-9_-]*$/;

function dayOrdinal(date) {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

function civilDate(ordinal) {
  return new Date(ordinal * DAY_MS).toISOString().split("T")[0];
}

function monthId(calendarId, year, month) {
  return `${calendarId}:${year}-${String(month).padStart(2, "0")}`;
}

function isInstant(value) {
  return Number.isSafeInteger(value) && Number.isFinite(new Date(value).getTime());
}

function validHijriMonth(year, month) {
  return Number.isSafeInteger(year) && year > 0 && Number.isInteger(month) && month >= 1 && month <= 12;
}

function localParts(formatter, instant) {
  return Object.fromEntries(formatter.formatToParts(instant).map(({ type, value }) => [type, value]));
}

function wallClockEpoch(formatter, instant) {
  const { year, month, day, hour, minute, second } = localParts(formatter, instant);
  return Date.parse(`${year.padStart(4, "0")}-${month}-${day}T${hour}:${minute}:${second}Z`);
}

function fixedBoundary(formatter, date, time) {
  const target = Date.parse(`${date}T${time}:00Z`);
  // Surround the boundary with offset samples to handle clock changes.
  const offsets = new Set([-DAY_MS, 0, DAY_MS].map((delta) => {
    const sample = target + delta;
    return wallClockEpoch(formatter, sample) - sample;
  }));
  const candidates = [...offsets].map((offset) => {
    const instant = target - offset;
    return { instant, wall: wallClockEpoch(formatter, instant) };
  });
  // Prefer the earlier repeat. For a skipped wall time, move forward by the gap.
  return candidates.filter(({ wall }) => wall >= target)
    .sort((a, b) => a.wall - b.wall || a.instant - b.instant)[0]?.instant;
}

function makeBoundaries(timeZone, rollover, boundaryForDate) {
  if (typeof timeZone !== "string" || !timeZone || /^[+-]/.test(timeZone)) {
    throw new RangeError("An IANA calendar timezone is required.");
  }
  const formatter = new Intl.DateTimeFormat("en-CA", {
    calendar: "gregory", numberingSystem: "latn", timeZone, year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    second: "2-digit", hourCycle: "h23",
  });
  const fixed = rollover?.kind === "fixed" && typeof rollover.time === "string" && CLOCK.test(rollover.time);
  const supplied = rollover?.kind === "supplied" && typeof boundaryForDate === "function";
  if (!fixed && !supplied) throw new RangeError("A valid calendar rollover policy is required.");

  function dateAt(instant) {
    const { year, month, day } = localParts(formatter, instant);
    return `${year.padStart(4, "0")}-${month}-${day}`;
  }

  const boundaries = new Map();
  function at(ordinal) {
    if (!boundaries.has(ordinal)) {
      const date = civilDate(ordinal);
      const instant = fixed ? fixedBoundary(formatter, date, rollover.time) : boundaryForDate(date);
      if (!isInstant(instant) || dateAt(instant) !== date) {
        throw new RangeError(`No valid rollover boundary for ${date}.`);
      }
      boundaries.set(ordinal, instant);
    }
    return boundaries.get(ordinal);
  }

  return { at, dateAt };
}

function indexSightings(sightings, calendarId, anchor) {
  if (!Array.isArray(sightings)) throw new TypeError("Sightings must be an array.");
  const decisions = new Map();
  for (const decision of sightings) {
    const { hijriYear, hijriMonth, day29Date, confirmedAt } = decision ?? {};
    if (decision?.calendarId !== calendarId || !validHijriMonth(hijriYear, hijriMonth)
      || hijriYear < anchor.hijriYear || (hijriYear === anchor.hijriYear && hijriMonth < anchor.hijriMonth)
      || !isGregorianDate(day29Date) || !isInstant(confirmedAt)) {
      throw new RangeError("Invalid moon-sighting record for this calendar.");
    }
    const key = monthId(calendarId, hijriYear, hijriMonth);
    const existing = decisions.get(key);
    if (existing && (existing.day29Date !== day29Date || existing.confirmedAt !== confirmedAt)) {
      throw new RangeError(`Conflicting moon-sighting records for ${key}.`);
    }
    decisions.set(key, { day29Date, confirmedAt });
  }
  return decisions;
}

/**
 * Resolve a Hijri date as of an epoch-millisecond instant.
 * A civil date names the local day on which its rollover begins.
 * Supplied policies return an epoch-millisecond boundary for the requested date.
 */
export function resolveHijriDate({ calendar, sightings = [], asOf = Date.now(), boundaryForDate } = {}) {
  const { id, timeZone, rollover, anchor } = calendar ?? {};
  if (typeof id !== "string" || !CALENDAR_ID.test(id) || !anchor
    || !validHijriMonth(anchor.hijriYear, anchor.hijriMonth) || !isGregorianDate(anchor.civilDate)) {
    throw new RangeError("A calendar ID and valid verified Hijri anchor are required.");
  }
  if (!isInstant(asOf)) throw new RangeError("Invalid calendar reference instant.");

  const boundaries = makeBoundaries(timeZone, rollover, boundaryForDate);
  const decisions = indexSightings(sightings, id, anchor);
  let start = dayOrdinal(anchor.civilDate);
  let day = dayOrdinal(boundaries.dateAt(asOf));
  if (asOf < boundaries.at(day)) day -= 1;
  if (day < start) throw new RangeError("The requested date precedes the calendar anchor.");

  let { hijriYear, hijriMonth } = anchor;
  let monthStartSource = "verified-anchor";
  let startConfirmation = null;
  let key, confirmation, monthLength, decisionStatus;
  for (;;) {
    key = monthId(id, hijriYear, hijriMonth);
    const decision = decisions.get(key);
    confirmation = null;
    if (decision && decision.confirmedAt <= asOf) {
      if (decision.day29Date !== civilDate(start + 28)
        || decision.confirmedAt < boundaries.at(start + 28)
        || decision.confirmedAt > boundaries.at(start + 29)) {
        throw new RangeError(`Moon sighting for ${key} falls outside day 29.`);
      }
      confirmation = decision;
    }
    monthLength = confirmation ? 29 : 30;
    if (day < start + monthLength) {
      decisionStatus = confirmation ? "confirmed" : day >= start + 29 ? "defaulted" : "pending";
      break;
    }

    start += monthLength;
    monthStartSource = confirmation ? "confirmed-sighting" : "automatic-30-day";
    startConfirmation = confirmation && { key: `${key}:confirmed`, confirmedAt: confirmation.confirmedAt };
    if (hijriMonth === 12) {
      hijriMonth = 1;
      hijriYear += 1;
    } else {
      hijriMonth += 1;
    }
  }

  const hijriDay = day - start + 1;
  return {
    calendarId: id,
    timeZone,
    asOf,
    civilDate: civilDate(day),
    nextRolloverAt: boundaries.at(day + 1),
    hijriYear,
    hijriMonth,
    hijriDay,
    dateStatus: hijriDay === 1 && monthStartSource !== "automatic-30-day" ? "confirmed" : "derived",
    month: {
      id: key,
      startDate: civilDate(start),
      startSource: monthStartSource,
      startConfirmation,
      expectedLength: monthLength,
      decisionStatus,
      confirmation,
    },
    reminders: {
      day28: { key: `${key}:day-28`, civilDate: civilDate(start + 27), due: hijriDay === 28 },
      day29: { key: `${key}:day-29`, civilDate: civilDate(start + 28), due: hijriDay === 29 && !confirmation },
      confirmed: { key: `${key}:confirmed`, confirmedAt: confirmation?.confirmedAt ?? null },
    },
  };
}
