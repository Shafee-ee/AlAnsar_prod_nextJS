import { Capacitor } from "@capacitor/core";
import { sortMosquesByDistance } from "@/lib/mosqueDiscovery.js";

export async function readPhysicalMosqueSearchLocation() {
  if (Capacitor.isNativePlatform()) {
    const { Geolocation } = await import("@capacitor/geolocation");
    let permission = await Geolocation.checkPermissions();
    if (permission.location !== "granted" && permission.coarseLocation !== "granted") permission = await Geolocation.requestPermissions();
    if (permission.location !== "granted" && permission.coarseLocation !== "granted") {
      const error = new Error("permission_denied"); error.kind = "permission"; throw error;
    }
    const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 30_000 });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  }
  if (!navigator.geolocation) throw new Error("location_unavailable");
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
    (error) => {
      const failure = new Error(error.message || "location_unavailable");
      failure.kind = error.code === error.PERMISSION_DENIED ? "permission" : "location";
      reject(failure);
    },
    { enableHighAccuracy: false, timeout: 15_000, maximumAge: 30_000 },
  ));
}

export async function searchNearbyMosques(language) {
  const location = await readPhysicalMosqueSearchLocation();
  const response = await fetch("/api/mosques/nearby", {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...location, language: language === "kn" ? "kn" : "en" }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "provider_unavailable");
    error.kind = "provider";
    throw error;
  }
  return sortMosquesByDistance(Array.isArray(payload.mosques) ? payload.mosques : [], location);
}

export function googleMapsMosqueSearchUrl() {
  return "https://www.google.com/maps/search/?api=1&query=mosque";
}

export function formatMosqueDistance(meters, language) {
  if (meters < 1000) return language === "kn"
    ? `${Math.max(50, Math.round(meters / 50) * 50)} ಮೀ.`
    : `${Math.max(50, Math.round(meters / 50) * 50)} m`;
  return language === "kn" ? `${(meters / 1000).toFixed(1)} ಕಿ.ಮೀ.` : `${(meters / 1000).toFixed(1)} km`;
}
