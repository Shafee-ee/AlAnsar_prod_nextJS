export const NAMAZ_COLLECTION = "namaz_timetables";
export const LOCATION_ID = /^geonames-[1-9]\d{0,11}$/;
export const MAX_RADIUS_KM = 20000;
export const MAX_RAMADAN_ADHAN_OFFSET = 120;

export function isRamadanAdhanOffset(value) {
  return Number.isInteger(value) && value !== 0 && Math.abs(value) <= MAX_RAMADAN_ADHAN_OFFSET;
}

export function readRamadanFajrRule(form) {
  const mode = form.get("ramadanFajrMode");
  const offset = form.get("ramadanFajrOffset");
  if (mode === null && offset === null) return {};
  if (mode === "none" && !offset) return { ramadanFajr: null };
  if (mode === "included" && !offset) return { ramadanFajr: { mode } };
  if (mode === "adhan-offset" && typeof offset === "string" && /^-?\d+$/.test(offset) && isRamadanAdhanOffset(Number(offset))) {
    return { ramadanFajr: { mode, offsetMinutes: Number(offset) } };
  }
  return { error: `Select a valid Ramadan rule. An Adhan offset must be a nonzero whole number between -${MAX_RAMADAN_ADHAN_OFFSET} and ${MAX_RAMADAN_ADHAN_OFFSET} minutes.` };
}

export function parseTimetableSelection(type, year) {
  if ((type == null || type === "recurring") && (year == null || year === "")) {
    return { type: "recurring", year: null };
  }
  if (type === "year-specific" && typeof year === "string" && /^(?!0000)\d{4}$/.test(year)) {
    return { type, year: Number(year) };
  }
  return null;
}

export function timetableDocumentId(locationId, year) {
  return year == null ? locationId : `${locationId}-${String(year).padStart(4, "0")}`;
}

export function timetableMonthLengths(year) {
  const leap = year == null || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
}

export function isValidPrayerDate(date) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  return year > 0 && day <= timetableMonthLengths(year)[month - 1];
}

export function readTimetableSource(form) {
  const fields = ["sourceName", "sourceUrl", "sourcePublicationDate", "sourceFileReferences"];
  if (fields.every((field) => !form.has(field))) return {};
  const values = fields.map((field) => form.get(field) ?? "");
  if (values.some((value) => typeof value !== "string")) return { error: "Invalid timetable source metadata." };
  const [name, url, publicationDate, references] = values.map((value) => value.trim());
  if (name.length > 120 || url.length > 2048 || references.length > 8000) {
    return { error: "Timetable source metadata is too long." };
  }
  if (url) {
    const parsed = URL.canParse(url) ? new URL(url) : null;
    if (!parsed || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      return { error: "Enter a valid HTTP or HTTPS source URL." };
    }
  }
  if (publicationDate && !isValidPrayerDate(publicationDate)) {
    return { error: "Enter a valid source publication date." };
  }
  const fileReferences = references.split(/\r?\n/).map((reference) => reference.trim()).filter(Boolean);
  if (fileReferences.length > 50 || fileReferences.some((reference) => reference.length > 300)) {
    return { error: "Enter up to 50 source file references, each at most 300 characters." };
  }
  return { sourceMetadata: {
    ...(name && { name }),
    ...(url && { url }),
    ...(publicationDate && { publicationDate }),
    ...(fileReferences.length > 0 && { fileReferences }),
  } };
}

export function appliesToYear(timetable, year) {
  return timetable?.status === "published" && (
    timetable.type === "year-specific" ? timetable.year === year :
      timetable.type == null || timetable.type === "recurring"
  );
}

export function validCoordinates(latitude, longitude) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
    Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const haversine = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) *
    Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

export function matchingTimetable(candidates, point) {
  const matches = candidates
    .filter((item) => item.status === "published" && item.coverage?.radiusKm > 0)
    .map((item) => ({ item, distance: distanceKm(item.location, point) }))
    .filter(({ item, distance }) => distance <= item.coverage.radiusKm)
    .sort((a, b) => a.distance - b.distance || a.item.location.id.localeCompare(b.item.location.id));
  return matches[0]?.item ?? null;
}

export function manualPrayerTimes(timetable, date, school) {
  const [year, month, day] = date.split("-").map(Number);
  if (!appliesToYear(timetable, year)) return null;
  const row = timetable.ranges.find((entry) => entry.month === month && entry.fromDay <= day && entry.toDay >= day);
  if (!row) return null;
  const { Fajr, Sunrise, Dhuhr, AsrShafi, AsrHanafi, Maghrib, IshaShafi, IshaHanafi } = row.timings;
  return {
    date,
    timeZone: timetable.location.timeZone,
    source: "manual",
    ...(timetable.sourceMetadata?.name && { sourceName: timetable.sourceMetadata.name }),
    timings: {
      Fajr, Sunrise, Dhuhr, Maghrib,
      Asr: school === "1" ? AsrHanafi || AsrShafi : AsrShafi,
      Isha: school === "1" ? IshaHanafi || IshaShafi : IshaShafi,
    },
  };
}
