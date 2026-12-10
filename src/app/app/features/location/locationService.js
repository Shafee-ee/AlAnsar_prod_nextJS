import { Capacitor } from "@capacitor/core";
import { lookupMalaysiaDistrict } from "@/lib/malaysiaDistrict";
import { LOCATION_FALLBACK, MANUAL_CITIES } from "@/lib/manualCities";
import { validCoordinates } from "@/lib/namazTimetable";
import { prayerCountryCode, regionalPrayerTimeZone } from "@/lib/prayerLocation";

export { LOCATION_FALLBACK, MANUAL_CITIES };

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
