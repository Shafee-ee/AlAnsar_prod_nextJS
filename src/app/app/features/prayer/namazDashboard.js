import { ADJUSTABLE_TIMING_NAMES } from "./prayerTimingEngine.js";
import { PRAYER_NAMES } from "./prayerLogic.js";

export function buildNamazTimingRows(source, requestedDate) {
  if (!source) return [];
  return ADJUSTABLE_TIMING_NAMES.map((name, index) => ({
    name,
    index,
    originalTime: source.originalTimings?.[name] ?? source.timings?.[name] ?? null,
    effectiveTime: source.effectiveTimings?.[name] ?? source.timings?.[name] ?? null,
    occurrenceDate: source.occurrenceDates?.[name] ?? requestedDate,
    at: source.occurrenceEpochs?.[name] ?? null,
    obligatory: name !== "Sunrise",
  })).sort((left, right) => {
    if (!Number.isFinite(left.at)) return Number.isFinite(right.at) ? 1 : left.index - right.index;
    if (!Number.isFinite(right.at)) return -1;
    return left.at - right.at || left.index - right.index;
  });
}

export function prayerProgressBetween(previousSources, nextOccurrence, now = Date.now()) {
  if (!nextOccurrence || !Number.isFinite(nextOccurrence.at)) return null;
  const previous = (previousSources || []).flatMap((source) => PRAYER_NAMES.map((name) => ({
    name,
    at: source?.occurrenceEpochs?.[name],
    date: source?.occurrenceDates?.[name],
  }))).filter((item) => Number.isFinite(item.at) && item.at <= now)
    .sort((left, right) => left.at - right.at).at(-1) || null;
  if (!previous || nextOccurrence.at <= previous.at) return { previous, next: nextOccurrence, fraction: 0 };
  return {
    previous,
    next: nextOccurrence,
    fraction: Math.max(0, Math.min(1, (now - previous.at) / (nextOccurrence.at - previous.at))),
  };
}
