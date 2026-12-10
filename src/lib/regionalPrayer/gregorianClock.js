const DAY_MS = 86_400_000;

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

export function gregorianClock(timeZone) {
  if (typeof timeZone !== "string" || !timeZone || /^[+-]/.test(timeZone)) {
    throw new RangeError("An IANA calendar timezone is required.");
  }
  const formatter = new Intl.DateTimeFormat("en-CA", {
    calendar: "gregory", numberingSystem: "latn", timeZone, year: "numeric",
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    second: "2-digit", hourCycle: "h23",
  });

  function dateAt(instant) {
    const { year, month, day } = localParts(formatter, instant);
    return `${year.padStart(4, "0")}-${month}-${day}`;
  }

  function timeAt(instant) {
    const { hour, minute } = localParts(formatter, instant);
    return `${hour}:${minute}`;
  }

  return { dateAt, timeAt, fixedBoundary: (date, time) => fixedBoundary(formatter, date, time) };
}
