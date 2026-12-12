import { gregorianClock } from "./regionalPrayer/gregorianClock.js";

export const ALADHAN_HIJRI_METHOD = "UAQ";
const MONTH_CACHE_TTL = 86_400_000;
const FAILURE_COOLDOWN = 30_000;
const MONTH_CACHE_LIMIT = 32;

function parseProviderDate(value) {
  if (typeof value !== "string" || !/^\d{2}-\d{2}-\d{4}$/.test(value)) return null;
  const [day, month, year] = value.split("-").map(Number);
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsed = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === iso ? iso : null;
}

function nextDate(date) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function parseCalendarRow(row) {
  const { hijri, gregorian } = row ?? {};
  if (hijri?.method !== ALADHAN_HIJRI_METHOD || typeof hijri.day !== "string" || !/^\d{1,2}$/.test(hijri.day)
    || typeof hijri.year !== "string" || !/^\d{1,4}$/.test(hijri.year)
    || !Number.isInteger(hijri.month?.number) || hijri.month.number < 1 || hijri.month.number > 12
    || !Number.isInteger(hijri.month?.days) || ![29, 30].includes(hijri.month.days)) return null;
  const gregorianDate = parseProviderDate(gregorian?.date);
  const hijriDay = Number(hijri.day);
  const hijriYear = Number(hijri.year);
  if (!gregorianDate || hijriYear < 1 || hijriDay < 1 || hijriDay > 30 || (hijriDay === 30 && hijri.month.days === 29)) return null;
  return { gregorianDate, hijriYear, hijriMonth: hijri.month.number, hijriDay, hijriMonthDays: hijri.month.days };
}

function validateRows(payload, kind, year, month) {
  if (payload?.code !== 200 || !Array.isArray(payload.data) || !payload.data.length) return null;
  const rows = payload.data.map(parseCalendarRow);
  if (rows.some((row) => !row)) return null;
  if (kind === "gregorian") {
    const expectedLength = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const start = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
    if (rows.length !== expectedLength) return null;
    for (let index = 0; index < rows.length; index += 1) {
      if (rows[index].gregorianDate !== (index ? nextDate(rows[index - 1].gregorianDate) : start)) return null;
    }
  } else {
    const expectedMonth = rows[0].hijriMonth;
    const expectedDays = rows[0].hijriMonthDays;
    if (rows.length !== expectedDays || rows.some((row) => row.hijriYear !== year || row.hijriMonth !== month
      || row.hijriMonthDays !== expectedDays)) return null;
    for (let index = 0; index < rows.length; index += 1) {
      if (rows[index].hijriDay !== index + 1
        || (index && rows[index].gregorianDate !== nextDate(rows[index - 1].gregorianDate))) return null;
    }
    if (expectedMonth !== month) return null;
  }
  return rows.map(({ gregorianDate, hijriYear, hijriMonth, hijriDay }) => ({ gregorianDate, hijriYear, hijriMonth, hijriDay }));
}

export function parseAladhanGregorianMonth(payload, year, month) {
  return validateRows(payload, "gregorian", year, month);
}

export function parseAladhanHijriMonth(payload, year, month) {
  return validateRows(payload, "hijri", year, month);
}

export function createAladhanHijriMonthProvider(fetchCalendar = (...args) => fetch(...args), now = Date.now) {
  const entries = new Map();

  function get(kind, year, month) {
    const key = `${kind}:${year}-${String(month).padStart(2, "0")}`;
    const cached = entries.get(key);
    if (cached && cached.expiresAt > now()) return cached.result;
    if (cached) entries.delete(key);
    const path = kind === "gregorian" ? `gToHCalendar/${month}/${year}` : `hToGCalendar/${month}/${year}`;
    const parser = kind === "gregorian" ? parseAladhanGregorianMonth : parseAladhanHijriMonth;
    const entry = { expiresAt: Infinity, result: null };
    entry.result = fetchCalendar(`https://api.aladhan.com/v1/${path}?calendarMethod=${ALADHAN_HIJRI_METHOD}`, {
      cache: "no-store", signal: AbortSignal.timeout(4000),
    }).then(async (response) => {
      if (!response.ok) return null;
      try { return parser(await response.json(), year, month); } catch { return null; }
    }).catch(() => null).then((result) => {
      entry.expiresAt = now() + (result ? MONTH_CACHE_TTL : FAILURE_COOLDOWN);
      return result;
    });
    entries.set(key, entry);
    while (entries.size > MONTH_CACHE_LIMIT) entries.delete(entries.keys().next().value);
    return entry.result;
  }

  return {
    getGregorianMonth: (year, month) => get("gregorian", year, month),
    getHijriMonth: (year, month) => get("hijri", year, month),
  };
}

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
export const aladhanHijriMonthProvider = createAladhanHijriMonthProvider();

export async function estimateHijriDate(timeZone, asOf, convert) {
  const clock = gregorianClock(timeZone);
  const localDate = clock.dateAt(asOf);
  const tomorrow = new Date(Date.parse(`${localDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const nextRolloverAt = clock.fixedBoundary(tomorrow, "00:00");
  if (!Number.isFinite(nextRolloverAt) || nextRolloverAt <= asOf) return null;
  const date = await convert(localDate);
  return date && { ...date, nextRolloverAt };
}
