import { prayerCountryCode, regionalPrayerTimeZone } from "../../../../lib/prayerLocation.js";

export async function resolvePrayerTimes(request, sources) {
  for (const source of sources) {
    const value = await source(request);
    if (value) return value;
  }
  throw new Error("Prayer times were unavailable for this location.");
}

export async function fetchManualPrayerTimes({ location, date, school }) {
  const regionalZone = regionalPrayerTimeZone(location);
  const params = new URLSearchParams({
    id: location.id, latitude: location.latitude, longitude: location.longitude, date, school,
    ...((location.source !== "device" || regionalZone) ? { timeZone: regionalZone || location.timeZone } : {}),
  });
  try {
    const response = await fetch(`/api/prayer/manual?${params}`, {
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function fetchRegionalPrayerTimes({ location, date }) {
  if (!regionalPrayerTimeZone(location)) return null;
  const countryCode = prayerCountryCode(location);

  const params = new URLSearchParams({ countryCode, date });
  if (countryCode === "MY") {
    for (const key of ["state", "stateCode", "district", "locality", "districtAmbiguous"]) {
      if (location[key]) params.set(key, location[key]);
    }
  }
  try {
    const response = await fetch(`/api/prayer/regional?${params}`, {
      cache: "no-store", signal: AbortSignal.timeout(6500),
    });
    const value = response.ok ? await response.json() : null;
    return value?.date === date ? value : null;
  } catch {
    return null;
  }
}
