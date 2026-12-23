export const MOSQUE_FIELD_MASK = "places.id,places.displayName,places.formattedAddress,places.location";
export const MOSQUE_SEARCH_RADIUS_METERS = 10_000;
export const MOSQUE_MAX_RESULTS = 20;
export const MOSQUE_MONTHLY_LIMIT = 30_000;
export const MOSQUE_CLIENT_INTERVAL_MS = 10_000;

export function mosqueRefreshAllowed({ now, lastStartedAt, busy, intervalMs = MOSQUE_CLIENT_INTERVAL_MS }) {
  if (busy) return { allowed: false, reason: "busy" };
  if (Number.isFinite(lastStartedAt) && now - lastStartedAt < intervalMs) return { allowed: false, reason: "rate_limited" };
  return { allowed: true };
}

export function mosqueLocationErrorKind(error) {
  const message = typeof error?.message === "string" ? error.message.toLowerCase() : "";
  if (error?.kind === "permission" || error?.code === 1 || /permission|denied/.test(message)) return "permission";
  if (error?.kind === "location" || error?.code === 2 || error?.code === 3 || /timeout|unavailable/.test(message)) return "location";
  return "provider";
}

export function validateMosqueSearchInput(value) {
  const coordinate = (raw) => {
    if (typeof raw !== "number" && !(typeof raw === "string" && raw.trim())) return NaN;
    return Number(raw);
  };
  const latitude = coordinate(value?.latitude);
  const longitude = coordinate(value?.longitude);
  const language = value?.language || "en";
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
    || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    || !["en", "kn"].includes(language)) return null;
  return { latitude, longitude, language };
}

export function buildMosqueProviderRequest({ latitude, longitude, language }) {
  return {
    includedTypes: ["mosque"],
    maxResultCount: MOSQUE_MAX_RESULTS,
    rankPreference: "DISTANCE",
    languageCode: language,
    locationRestriction: { circle: { center: { latitude, longitude }, radius: MOSQUE_SEARCH_RADIUS_METERS } },
  };
}

export async function searchMosquesWithProvider({ input, apiKey, fetchImpl = fetch }) {
  if (!apiKey) return { ok: false, error: "provider_unavailable" };
  try {
    const response = await fetchImpl("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": MOSQUE_FIELD_MASK,
      },
      body: JSON.stringify(buildMosqueProviderRequest(input)),
    });
    if (!response.ok) return { ok: false, error: "provider_unavailable" };
    const payload = await response.json();
    return { ok: true, mosques: sortMosquesByDistance(normalizeMosqueResponse(payload), input).slice(0, MOSQUE_MAX_RESULTS) };
  } catch {
    return { ok: false, error: "provider_unavailable" };
  }
}

export function normalizeMosqueResponse(payload) {
  if (!Array.isArray(payload?.places)) return [];
  return payload.places.flatMap((place) => {
    const id = typeof place?.id === "string" ? place.id : "";
    const name = typeof place?.displayName?.text === "string" ? place.displayName.text.trim() : "";
    const latitude = Number(place?.location?.latitude);
    const longitude = Number(place?.location?.longitude);
    if (!id || !name || !Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return [];
    const address = typeof place.formattedAddress === "string" && place.formattedAddress.trim()
      ? place.formattedAddress.trim() : null;
    return [{ id, name, address, latitude, longitude }];
  });
}

export function distanceMeters(from, to) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(to.latitude - from.latitude);
  const dLon = radians(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function sortMosquesByDistance(places, origin) {
  return places.map((place) => ({ ...place, distanceMeters: distanceMeters(origin, place) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

let recentMosqueResults = null;
const MOSQUE_RESULT_REUSE_MS = 120_000;

// SPA handoff only. Google Places content is never written to persistent storage.
export function rememberRecentMosqueResults({ mosques, language, now = Date.now() }) {
  recentMosqueResults = { mosques, language, savedAt: now };
}

export function takeRecentMosqueResults({ language, now = Date.now() }) {
  const result = recentMosqueResults;
  recentMosqueResults = null;
  if (!result || result.language !== language || now - result.savedAt > MOSQUE_RESULT_REUSE_MS) return null;
  return result.mosques;
}

export function googleMapsDirectionsUrl(place) {
  const params = new URLSearchParams({ api: "1", destination: place.name });
  if (place.id) params.set("destination_place_id", place.id);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function pacificBillingMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

export async function reserveMosqueRequest({ db, clientKey, now = Date.now(), limit = MOSQUE_MONTHLY_LIMIT, intervalMs = MOSQUE_CLIENT_INTERVAL_MS }) {
  const monthKey = pacificBillingMonth(new Date(now));
  const quotaRef = db.collection("_systemUsage").doc("googlePlacesNearby").collection("months").doc(monthKey);
  const rateRef = db.collection("_systemUsage").doc("googlePlacesNearby").collection("clients").doc(clientKey);
  return db.runTransaction(async (transaction) => {
    const [quotaSnapshot, rateSnapshot] = await Promise.all([transaction.get(quotaRef), transaction.get(rateRef)]);
    const used = Number(quotaSnapshot.exists ? quotaSnapshot.data()?.reserved : 0) || 0;
    const nextAllowedAt = Number(rateSnapshot.exists ? rateSnapshot.data()?.nextAllowedAt : 0) || 0;
    if (used >= limit) return { allowed: false, reason: "monthly_limit", used, monthKey };
    if (now < nextAllowedAt) return { allowed: false, reason: "rate_limited", retryAfterMs: nextAllowedAt - now, used, monthKey };
    transaction.set(quotaRef, { reserved: used + 1, monthKey, updatedAt: now });
    transaction.set(rateRef, { nextAllowedAt: now + intervalMs, updatedAt: now });
    return { allowed: true, used: used + 1, monthKey };
  });
}
