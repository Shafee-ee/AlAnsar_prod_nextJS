const SEHRI_PRECAUTION_MINUTES = 20;

/**
 * Calculate a recommended Sehri cutoff from the resolved effective Fajr instant.
 * The result uses the selected location's IANA timezone, never the device zone.
 */
export function calculateRecommendedSehriCutoff(fajrAt, timeZone) {
  if (!Number.isSafeInteger(fajrAt) || typeof timeZone !== "string" || !timeZone) return null;

  const at = fajrAt - SEHRI_PRECAUTION_MINUTES * 60_000;
  if (!Number.isSafeInteger(at) || Math.abs(at) > 8.64e15) return null;

  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      calendar: "gregory",
      numberingSystem: "latn",
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(at)).map(({ type, value }) => [type, value]));

    if (!parts.year || !parts.month || !parts.day || !parts.hour || !parts.minute) return null;
    return { at, date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  } catch {
    return null;
  }
}
