import { isGregorianDate } from "./gregorianDate.js";
import { SINGAPORE_TIME_ZONE } from "../prayerLocation.js";

const DATASET = "d_a6a206cba471fe04b62dd886ef5eaf22";
const FIELDS = {
  Fajr: "Subuh",
  Sunrise: "Syuruk",
  Dhuhr: "Zohor",
  Asr: "Asar",
  Maghrib: "Maghrib",
  Isha: "Isyak",
};
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const muis = {
  id: "muis",
  countryCode: "SG",
  timeZone: SINGAPORE_TIME_ZONE,
  firstYear: 2026, // The consolidated dataset switched to 24-hour times in 2026.

  async fetchYear(year) {
    const params = new URLSearchParams({
      resource_id: DATASET,
      q: JSON.stringify({ Date: String(year) }),
      limit: "1000",
    });
    const response = await fetch(`https://data.gov.sg/api/action/datastore_search?${params}`, {
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error(`MUIS dataset returned HTTP ${response.status}.`);
    const { success, result } = await response.json();
    // A Gregorian year fits in this query. Reject a truncated response so it
    // doesn't postpone retrying dates that were never fetched.
    if (success !== true || result?.resource_id !== DATASET || !Array.isArray(result.records) ||
        result.total !== result.records.length) {
      throw new Error("Unexpected MUIS dataset response.");
    }
    const days = {};
    for (const record of result.records) {
      const date = record?.Date;
      if (!isGregorianDate(date) || !date.startsWith(`${year}-`) || Object.hasOwn(days, date)) {
        throw new Error("MUIS dataset returned an invalid or duplicate date.");
      }
      const timings = Object.fromEntries(Object.entries(FIELDS).map(([prayer, field]) => [prayer, record[field]]));
      if (!Object.values(timings).every((time) => typeof time === "string" && CLOCK.test(time))) {
        throw new Error(`MUIS dataset returned an invalid prayer time on ${date}.`);
      }
      days[date] = timings;
    }
    return days;
  },
};
