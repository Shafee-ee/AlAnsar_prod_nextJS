import { MALAYSIA_TIME_ZONE } from "../prayerLocation.js";
import { isGregorianDate } from "./gregorianDate.js";
import { jakimZone } from "./jakimZones.js";

const MONTHS = ["jan", "feb", "mac", "apr", "mei", "jun", "jul", "ogos", "sep", "okt", "nov", "dis"];
const ENGLISH_MONTHS = { mar: 3, may: 5, aug: 8, oct: 10, dec: 12 };
const FIELDS = { Fajr: "fajr", Sunrise: "syuruk", Dhuhr: "dhuhr", Asr: "asr", Maghrib: "maghrib", Isha: "isha" };
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;

function gregorianDate(value) {
  const match = /^(\d{2})-([a-z]+)-(\d{4})$/i.exec(value);
  if (!match) return null;
  const [, day, monthName, year] = match;
  const month = MONTHS.indexOf(monthName.toLowerCase()) + 1 || ENGLISH_MONTHS[monthName.toLowerCase()];
  const date = `${year}-${String(month).padStart(2, "0")}-${day}`;
  return isGregorianDate(date) ? date : null;
}

async function fetchTimetable(zone, period, date) {
  const params = new URLSearchParams({ period, zone, ...(date ? { date } : {}) });
  const response = await fetch(`https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&${params}`, {
    cache: "no-store", signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error(`JAKIM returned HTTP ${response.status}.`);
  const data = await response.json();
  if (data?.status !== "OK!" || data.zone !== zone || data.periodType !== period ||
      !Array.isArray(data.prayerTime) || data.prayerTime.length > 366) {
    throw new Error("Unexpected JAKIM timetable response.");
  }

  const days = {};
  for (const row of data.prayerTime) {
    const date = gregorianDate(row?.date);
    if (!date || Object.hasOwn(days, date)) throw new Error("JAKIM returned an invalid or duplicate date.");
    const timings = {};
    for (const [name, field] of Object.entries(FIELDS)) {
      const time = row[field];
      if (typeof time !== "string" || !CLOCK.test(time)) throw new Error(`Invalid JAKIM timing on ${date}.`);
      timings[name] = time.endsWith(":00") ? time.slice(0, 5) : time;
    }
    days[date] = timings;
  }
  return days;
}

export const jakim = {
  id: "jakim",
  countryCode: "MY",
  timeZone: MALAYSIA_TIME_ZONE,
  firstYear: 2026,
  resolveZone: jakimZone,
  refreshDeadline: (year) => Date.parse(`${year}-01-01T00:00:00+08:00`),

  async fetchYear(year, zone) {
    const days = await fetchTimetable(zone, "year");
    const years = new Set(Object.keys(days).map((date) => Number(date.slice(0, 4))));
    if (years.size === 0 || (years.size === 1 && years.has(year))) return days;
    // e-Solat's own countdown uses its date endpoint for the next Fajr.
    // Probe January 1 only when the annual endpoint is still on the prior year.
    if (years.size === 1 && years.has(year - 1)) {
      const date = `${year}-01-01`;
      const firstDay = await fetchTimetable(zone, "date", date);
      if (Object.keys(firstDay).length === 1 && Object.hasOwn(firstDay, date)) return firstDay;
    }
    throw new Error("JAKIM has no timetable for the requested year.");
  },
};
