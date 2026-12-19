import { prayerCountryCode, regionalPrayerTimeZone } from "../../../../lib/prayerLocation.js";

export async function resolvePrayerTimes(request, sources) {
  for (const source of sources) {
    const value = await source(request);
    if (value) return value;
  }
  throw new Error("Prayer times were unavailable for this location.");
}

function withTimeout(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!signal) return timeout;
  if (typeof AbortSignal.any === "function") return AbortSignal.any([signal, timeout]);
  if (signal.aborted) return signal;
  const combined = new AbortController();
  signal.addEventListener("abort", () => combined.abort(signal.reason), { once: true });
  timeout.addEventListener("abort", () => combined.abort(timeout.reason), { once: true });
  return combined.signal;
}

export async function fetchManualPrayerTimes({ location, date, school, signal }) {
  const regionalZone = regionalPrayerTimeZone(location);
  const params = new URLSearchParams({
    id: location.id, latitude: location.latitude, longitude: location.longitude, date, school,
    ...((location.source !== "device" || regionalZone) ? { timeZone: regionalZone || location.timeZone } : {}),
  });
  try {
    const response = await fetch(`/api/prayer/manual?${params}`, {
      cache: "no-store", signal: withTimeout(signal, 5000),
    });
    if (response.status >= 500) throw new Error("Manual prayer times are temporarily unavailable.");
    return response.ok ? await response.json() : null;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error?.name !== "AbortError" && error?.name !== "TimeoutError") throw error;
    if (signal?.aborted) throw error;
    // A timeout is a source failure, not proof that no timetable applies.
    throw new Error("Manual prayer times request timed out.");
  }
}

export async function fetchRegionalPrayerTimes({ location, date, signal }) {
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
      cache: "no-store", signal: withTimeout(signal, 6500),
    });
    if (response.status >= 500) throw new Error("Regional prayer times are temporarily unavailable.");
    const value = response.ok ? await response.json() : null;
    return value?.date === date ? value : null;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error?.name !== "AbortError" && error?.name !== "TimeoutError") throw error;
    if (signal?.aborted) throw error;
    throw new Error("Regional prayer times request timed out.");
  }
}
