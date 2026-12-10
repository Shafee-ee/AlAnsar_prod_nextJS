import { gregorianClock } from "./regionalPrayer/gregorianClock.js";

export const ALADHAN_HIJRI_METHOD = "UAQ";

function parseConversion(payload, gregorianDate) {
  const { hijri, gregorian } = payload?.data ?? {};
  if (payload?.code !== 200 || gregorian?.date !== gregorianDate || hijri?.method !== ALADHAN_HIJRI_METHOD
    || typeof hijri.day !== "string" || !/^\d{1,2}$/.test(hijri.day)
    || typeof hijri.year !== "string" || !/^\d{1,4}$/.test(hijri.year)) return null;

  const hijriDay = Number(hijri.day);
  const hijriYear = Number(hijri.year);
  const hijriMonth = hijri.month?.number;
  if (hijriDay < 1 || hijriDay > 30 || hijriYear < 1
    || (hijriDay === 30 && hijri.month?.days === 29)
    || !Number.isInteger(hijriMonth) || hijriMonth < 1 || hijriMonth > 12) return null;
  return { hijriYear, hijriMonth, hijriDay };
}

export function createAladhanHijriConverter(fetchConversion = (...args) => fetch(...args), now = Date.now) {
  const conversions = new Map();

  async function fetchDate(date) {
    const gregorianDate = date.split("-").reverse().join("-");
    try {
      const response = await fetchConversion(`https://api.aladhan.com/v1/gToH/${gregorianDate}?calendarMethod=${ALADHAN_HIJRI_METHOD}`, {
        cache: "no-store", signal: AbortSignal.timeout(4000),
      });
      return response.ok ? parseConversion(await response.json(), gregorianDate) : null;
    } catch {
      return null;
    }
  }

  return function convert(date) {
    const cached = conversions.get(date);
    if (cached && cached.expiresAt > now()) return cached.result;

    for (const [key, entry] of conversions) {
      if (entry.expiresAt <= now()) conversions.delete(key);
    }
    // Each conversion is shared by every city currently on the same Gregorian date.
    const entry = { expiresAt: Infinity, result: fetchDate(date).then((result) => {
      entry.expiresAt = now() + (result ? 86_400_000 : 30_000);
      return result;
    }) };
    conversions.set(date, entry);
    return entry.result;
  };
}

export const convertAladhanHijriDate = createAladhanHijriConverter();

export async function estimateHijriDate(timeZone, asOf, convert) {
  const clock = gregorianClock(timeZone);
  const localDate = clock.dateAt(asOf);
  const tomorrow = new Date(Date.parse(`${localDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const nextRolloverAt = clock.fixedBoundary(tomorrow, "00:00");
  if (!Number.isFinite(nextRolloverAt) || nextRolloverAt <= asOf) return null;
  const date = await convert(localDate);
  return date && { ...date, nextRolloverAt };
}
