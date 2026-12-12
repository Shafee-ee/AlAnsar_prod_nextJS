import { MAX_FUTURE_MONTHS } from "../../../../lib/hijriCalendarConfig.js";

export { MAX_FUTURE_MONTHS };

export function buildCalendarRoute({ cityId, mode, year, month }) {
  const params = new URLSearchParams({ cityId });
  if (mode) params.set("mode", mode);
  if (Number.isInteger(year)) params.set("year", String(year));
  if (Number.isInteger(month)) params.set("month", String(month));
  return `/app/calendar?${params}`;
}

export function stepCalendarPeriod(period, delta) {
  const index = period.year * 12 + period.month - 1 + delta;
  return { mode: period.mode, year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function currentPeriod(data, mode) {
  if (!data?.current) return null;
  if (mode === "hijri") return { mode, year: data.current.hijriYear, month: data.current.hijriMonth };
  const [year, month] = data.current.gregorianDate.split("-").map(Number);
  return { mode, year, month };
}

export function isCurrentPeriod(data, period) {
  const current = currentPeriod(data, period.mode);
  return Boolean(current && current.year === period.year && current.month === period.month);
}

export function referencePeriodForModeSwitch(data, period, nextMode) {
  if (nextMode === period.mode) return period;
  const current = isCurrentPeriod(data, period) ? currentPeriod(data, nextMode) : null;
  if (current) return current;
  const reference = data?.days?.find((day) => day?.hijri && day.gregorianDate);
  if (!reference) return null;
  if (nextMode === "hijri") return { mode: nextMode, year: reference.hijri.year, month: reference.hijri.month };
  const [year, month] = reference.gregorianDate.split("-").map(Number);
  return { mode: nextMode, year, month };
}

function distance(from, to) {
  return (to.year - from.year) * 12 + to.month - from.month;
}

export function canNavigateNext(data, period, maxFutureMonths = MAX_FUTURE_MONTHS) {
  const current = currentPeriod(data, period.mode);
  return !current || distance(current, period) < maxFutureMonths;
}

export function canNavigatePrevious(data, period) {
  if (data?.source?.kind !== "authority") return true;
  if (period.mode === "hijri") return data.days?.[0]?.month?.startSource !== "verified-anchor";
  const hasUnavailable = data.days?.some((day) => day?.unavailableReason === "before-verified-anchor");
  const hasMapped = data.days?.some((day) => day?.hijri);
  return !(hasUnavailable && hasMapped);
}
