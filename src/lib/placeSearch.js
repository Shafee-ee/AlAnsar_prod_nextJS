import { LOCATION_ID, validCoordinates } from "./namazTimetable.js";

function placeFromResult(result) {
  const { id, name, admin1, admin2, admin3, country, country_code, latitude, longitude, timezone } = result;
  if (!LOCATION_ID.test(`geonames-${id}`) || !name || !country ||
      !validCoordinates(latitude, longitude) || !timezone) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); }
  catch { return null; }
  return {
    id: `geonames-${id}`, city: name, state: admin1 || "", country,
    ...(country_code ? { countryCode: country_code } : {}),
    ...(country_code === "MY" ? { district: (admin1 === "Sarawak" ? admin3 || admin2 : admin2) || "", locality: name } : {}),
    latitude, longitude, timeZone: timezone, source: "manual",
  };
}

async function geocode(path, params, signal) {
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/${path}?${new URLSearchParams(params)}`, {
    cache: "no-store", signal,
  });
  if (response.status === 404 && path === "get") return null;
  if (!response.ok) throw new Error("Location search is temporarily unavailable.");
  return response.json();
}

export async function searchPlaces(query, signal) {
  const result = await geocode("search", { name: query, count: 12, language: "en" }, signal);
  return (result.results || []).map(placeFromResult).filter(Boolean);
}

export async function getPlace(id) {
  if (!LOCATION_ID.test(id)) return null;
  const result = await geocode("get", { id: id.slice("geonames-".length), language: "en" }, AbortSignal.timeout(5000));
  return result && placeFromResult(result);
}

export function placeLabel(location) {
  return [...new Set([location.city, location.state, location.country].filter(Boolean))].join(", ");
}
