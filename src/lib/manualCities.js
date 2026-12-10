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
