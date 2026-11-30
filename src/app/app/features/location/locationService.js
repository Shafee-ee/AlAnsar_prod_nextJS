import { Capacitor } from "@capacitor/core";
import { lookupMalaysiaDistrict } from "@/lib/malaysiaDistrict";
import { validCoordinates } from "@/lib/namazTimetable";
import { prayerCountryCode, regionalPrayerTimeZone } from "@/lib/prayerLocation";

export const LOCATION_STORAGE_KEY = "alansar-app-location-v1";
export const LOCATION_FALLBACK = Object.freeze({
  legacyId: "mangaluru", id: "geonames-1263780",
  city: "Mangaluru",
  country: "India",
  latitude: 12.9141,
  longitude: 74.856,
  timeZone: "Asia/Kolkata",
  source: "fallback",
});

export const MANUAL_CITIES = [
  LOCATION_FALLBACK,
  { legacyId: "bengaluru", id: "geonames-1277333", city: "Bengaluru", country: "India", latitude: 12.9716, longitude: 77.5946, timeZone: "Asia/Kolkata", source: "manual" },
  { legacyId: "delhi", id: "geonames-1273294", city: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209, timeZone: "Asia/Kolkata", source: "manual" },
  { legacyId: "dubai", id: "geonames-292223", city: "Dubai", country: "United Arab Emirates", latitude: 25.2048, longitude: 55.2708, timeZone: "Asia/Dubai", source: "manual" },
  { legacyId: "london", id: "geonames-2643743", city: "London", country: "United Kingdom", latitude: 51.5072, longitude: -0.1276, timeZone: "Europe/London", source: "manual" },
  { legacyId: "new-york", id: "geonames-5128581", city: "New York", country: "United States", latitude: 40.7128, longitude: -74.006, timeZone: "America/New_York", source: "manual" },
];

export function validateLocation(value) {
  if (!value || value.latitude == null || value.longitude == null ||
      !validCoordinates(Number(value.latitude), Number(value.longitude))) return LOCATION_FALLBACK;
  const preset = MANUAL_CITIES.find((city) => city.legacyId === value.id);
  if (preset) return preset;
  const countryCode = prayerCountryCode(value);
  let timeZone = regionalPrayerTimeZone(value) || value.timeZone || LOCATION_FALLBACK.timeZone;
  try { new Intl.DateTimeFormat("en", { timeZone }); }
  catch { timeZone = LOCATION_FALLBACK.timeZone; }
  return {
    ...LOCATION_FALLBACK,
    ...value,
    countryCode,
    latitude: Number(value.latitude),
    longitude: Number(value.longitude),
    timeZone,
  };
}

export async function detectLocation(language = "en") {
  let coordinates;
  if (Capacitor.isNativePlatform()) {
    const { Geolocation } = await import("@capacitor/geolocation");
    const permission = await Geolocation.requestPermissions();
    if (!Object.values(permission).some((status) => status === "granted")) {
      throw new Error("Location permission was not granted.");
    }
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 });
    coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } else {
    if (!navigator.geolocation) throw new Error("Location is not supported by this browser.");
    const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 300000 }));
    coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude };
  }

  const query = new URLSearchParams({ ...coordinates, localityLanguage: language });
  let resolved = {};
  try {
    const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`);
    if (response.ok) resolved = await response.json();
  } catch { /* Coordinates are still usable if reverse geocoding is offline. */ }
  let malaysianLocation = {};
  if (resolved.countryCode === "MY") {
    const state = resolved.principalSubdivision || "";
    const stateCode = resolved.principalSubdivisionCode || "";
    const boundary = await lookupMalaysiaDistrict({ ...coordinates, state, stateCode });
    const district = resolved.localityInfo?.administrative?.find((entry) => entry.adminLevel === 6);
    malaysianLocation = {
      state, stateCode, districtAmbiguous: boundary?.ambiguous === true,
      district: boundary?.district || district?.isoName || district?.name || "",
      locality: resolved.locality || "",
    };
  }
  const city = resolved.city || resolved.locality || resolved.principalSubdivision || (language === "kn" ? "ನನ್ನ ಸ್ಥಳ" : "My location");
  return validateLocation({
    ...coordinates,
    ...malaysianLocation,
    id: "current-location",
    city,
    country: resolved.countryName || "",
    countryCode: resolved.countryCode || "",
    // Aladhan's response supplies the coordinates' authoritative IANA zone.
    // The device zone is a usable first-request fallback while that is resolved.
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || LOCATION_FALLBACK.timeZone,
    source: "device",
  });
}
