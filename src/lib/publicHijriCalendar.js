import { CALENDARS, CITIES, readHijriAuthority, resolveStoredHijriDate } from "./hijriCalendarStore.js";
import { ALADHAN_HIJRI_METHOD, aladhanHijriMonthProvider, convertAladhanHijriDate, estimateHijriDate } from "./aladhanHijri.js";
import { HijriCalendarRangeError, resolveCalendarRange } from "./hijriCalendarRange.js";
import { MANUAL_CITIES } from "./manualCities.js";
import { LOCATION_ID } from "./namazTimetable.js";
import { getPlace } from "./placeSearch.js";

const RANGE_CACHE_TTL = 24 * 60 * 60 * 1000;
const RANGE_CACHE_LIMIT = 64;
const estimatedRangeCache = new Map();
const converterIds = new WeakMap();
const monthProviderIds = new WeakMap();
let nextConverterId = 1;
let nextMonthProviderId = 1;

export class PublicHijriRangeError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "PublicHijriRangeError";
    this.code = code;
    this.status = status;
  }
}

function rangeFail(code, message, status = 400) {
  throw new PublicHijriRangeError(code, message, status);
}

function validPeriod(mode, value) {
  if (mode === "gregorian") return Number.isInteger(value) && value >= 1 && value <= 9999;
  return Number.isInteger(value) && value >= 1 && value <= 9999;
}

function parseRangeRequest({ cityId, mode, year, month }) {
  if (typeof cityId !== "string" || !LOCATION_ID.test(cityId)) {
    rangeFail("INVALID_CITY", "A valid cityId is required.");
  }
  if (mode !== "gregorian" && mode !== "hijri") {
    rangeFail("INVALID_MODE", "mode must be gregorian or hijri.");
  }
  if (!validPeriod(mode, year) || !Number.isInteger(month) || month < 1 || month > 12) {
    rangeFail("INVALID_PERIOD", "year and month must identify a valid calendar period.");
  }
}

function localDateKey(timeZone, instant) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

function cacheKey(source, mode, year, month, asOf, today, convert, monthProvider) {
  if (!converterIds.has(convert)) converterIds.set(convert, nextConverterId++);
  if (monthProvider && !monthProviderIds.has(monthProvider)) monthProviderIds.set(monthProvider, nextMonthProviderId++);
  return [source.cityId, source.timeZone, mode, year, month,
    localDateKey(source.timeZone, asOf), localDateKey(source.timeZone, today), converterIds.get(convert), monthProvider ? monthProviderIds.get(monthProvider) : 0].join("|");
}

function readCachedRange(key, asOf) {
  const entry = estimatedRangeCache.get(key);
  if (!entry || entry.expiresAt <= asOf) {
    if (entry) estimatedRangeCache.delete(key);
    return null;
  }
  estimatedRangeCache.delete(key);
  estimatedRangeCache.set(key, entry);
  return { ...structuredClone(entry.result), asOf, knowledgeCutoff: asOf };
}

function writeCachedRange(key, result, asOf) {
  estimatedRangeCache.delete(key);
  estimatedRangeCache.set(key, { expiresAt: asOf + RANGE_CACHE_TTL, result: structuredClone(result) });
  while (estimatedRangeCache.size > RANGE_CACHE_LIMIT) estimatedRangeCache.delete(estimatedRangeCache.keys().next().value);
}

async function readPublicDate(transaction, ref, asOf) {
  try {
    const authority = await readHijriAuthority(transaction, ref);
    if (!authority) return null;
    const { hijriYear, hijriMonth, hijriDay, nextRolloverAt } = resolveStoredHijriDate(
      authority.calendar, authority.sightings, asOf,
    );
    return { hijriYear, hijriMonth, hijriDay, nextRolloverAt };
  } catch (error) {
    if (!(error instanceof RangeError)) console.error("Public Hijri authority lookup failed", error);
    return null;
  }
}

export async function listPublicHijriDates(db, asOf = Date.now(), {
  cityId, convert = convertAladhanHijriDate, lookupPlace = getPlace,
} = {}) {
  // Keep city mappings, authority policy and sightings on the same snapshot.
  const authorities = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(db.collection(CITIES));
    const mappings = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }))
      .filter(({ calendarId }) => calendarId);
    const calendars = db.collection(CALENDARS);
    const ids = [...new Set(mappings.map(({ calendarId }) => calendarId))];
    const dates = new Map(await Promise.all(ids.map(async (id) => [
      id, await readPublicDate(transaction, calendars.doc(id), asOf),
    ])));

    return mappings.map(({ id, name, calendarId }) => ({ id, name, source: "authority", date: dates.get(calendarId) }));
  }, { readOnly: true });

  const cities = new Map(authorities.map((city) => [city.id, city]));
  const places = MANUAL_CITIES.filter(({ id }) => !cities.has(id));
  if (cityId && !cities.has(cityId) && !places.some(({ id }) => id === cityId)) {
    const place = await lookupPlace(cityId).catch(() => null);
    if (place) places.push(place);
  }

  const estimates = await Promise.all(places.map(async ({ id, city, timeZone }) => {
    const date = await estimateHijriDate(timeZone, asOf, convert);
    return { id, name: city, source: date ? "estimated" : null, ...(date && { method: ALADHAN_HIJRI_METHOD }), date };
  }));
  return { asOf, cities: [...authorities, ...estimates].sort((a, b) => a.name.localeCompare(b.name, "en")) };
}

/**
 * Resolve one public calendar range from a consistent city mapping/authority
 * snapshot, or from the existing UAQ estimate for an unmapped city.
 */
export async function resolvePublicHijriRange(db, {
  cityId, mode, year, month, asOf = Date.now(), today = asOf,
  maxFutureMonths = 12, convert = convertAladhanHijriDate, lookupPlace = getPlace,
  monthProvider = convert === convertAladhanHijriDate ? aladhanHijriMonthProvider : null,
} = {}) {
  parseRangeRequest({ cityId, mode, year, month });
  if (!Number.isSafeInteger(asOf) || !Number.isFinite(new Date(asOf).getTime())
    || !Number.isSafeInteger(today) || !Number.isFinite(new Date(today).getTime())) {
    rangeFail("INVALID_INPUT", "asOf and today must be valid epoch-millisecond instants.");
  }
  if (!Number.isInteger(maxFutureMonths) || maxFutureMonths < 0 || maxFutureMonths > 24) {
    rangeFail("INVALID_LIMIT", "maxFutureMonths must be between 0 and 24.");
  }
  if (typeof convert !== "function") rangeFail("INVALID_PROVIDER", "An estimated calendar provider is required.");

  const snapshot = await db.runTransaction(async (transaction) => {
    const mappingRecord = await transaction.get(db.collection(CITIES).doc(cityId));
    const mapping = mappingRecord.exists ? { ...mappingRecord.data(), id: cityId } : null;
    if (!mapping?.calendarId) return { mapping, authority: null };
    const authority = await readHijriAuthority(transaction, db.collection(CALENDARS).doc(mapping.calendarId));
    if (!authority) rangeFail("AUTHORITY_UNAVAILABLE", "The city's calendar authority is unavailable.", 503);
    return { mapping, authority };
  }, { readOnly: true });

  if (snapshot.authority) {
    const { mapping, authority } = snapshot;
    const source = {
      kind: "authority",
      calendar: authority.calendar,
      sightings: authority.sightings,
      cityId,
      cityName: mapping.name ?? cityId,
    };
    const boundaryForDate = authority.calendar.rollover?.kind === "supplied"
      ? (date) => Date.parse(authority.calendar.rollover.boundaries?.[date])
      : undefined;
    try {
      return await resolveCalendarRange({ source, mode, year, month, asOf, today, boundaryForDate, maxFutureMonths });
    } catch (error) {
      if (error instanceof HijriCalendarRangeError) throw error;
      throw new PublicHijriRangeError("AUTHORITY_RANGE_UNAVAILABLE", "The authoritative calendar range is unavailable.", 503);
    }
  }

  const manual = MANUAL_CITIES.find(({ id }) => id === cityId);
  let place = manual;
  if (!place) {
    try {
      place = await lookupPlace(cityId);
    } catch {
      rangeFail("CITY_PROVIDER_UNAVAILABLE", "The city lookup provider is temporarily unavailable.", 503);
    }
  }
  if (!place?.timeZone) rangeFail("CITY_UNAVAILABLE", "The requested city could not be resolved.", 404);
  const source = {
    kind: "estimated", timeZone: place.timeZone, cityId, cityName: place.city, method: ALADHAN_HIJRI_METHOD,
    resolveDate: convert,
    ...(monthProvider && {
      resolveDate: async (date) => {
        const [yearPart, monthPart] = date.split("-").map(Number);
        const rows = await monthProvider.getGregorianMonth(yearPart, monthPart);
        return rows?.find((row) => row.gregorianDate === date) ?? null;
      },
      resolveMonth: ({ mode: requestedMode, year: requestedYear, month: requestedMonth }) => requestedMode === "gregorian"
        ? monthProvider.getGregorianMonth(requestedYear, requestedMonth)
        : monthProvider.getHijriMonth(requestedYear, requestedMonth),
    }),
  };
  const key = cacheKey(source, mode, year, month, asOf, today, convert, monthProvider);
  const cached = readCachedRange(key, asOf);
  if (cached) return cached;
  try {
    const result = await resolveCalendarRange({ source, mode, year, month, asOf, today, maxFutureMonths });
    writeCachedRange(key, result, asOf);
    return result;
  } catch (error) {
    if (error instanceof HijriCalendarRangeError) throw error;
    throw new PublicHijriRangeError("ESTIMATE_UNAVAILABLE", "The estimated calendar range is unavailable.", 503);
  }
}
