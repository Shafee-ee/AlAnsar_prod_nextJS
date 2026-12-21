export const MOBILE_PREFERENCE_KEYS = Object.freeze({
  language: "alansar-app-language",
  location: "alansar-app-location-v1",
  calendarCity: "alansar-app-calendar-city",
  appearance: "alansar-app-appearance",
  colourTheme: "alansar-app-colour-theme",
});

export function readMobilePreference(key) {
  try { return window.localStorage.getItem(MOBILE_PREFERENCE_KEYS[key]); }
  catch { return null; }
}

export function writeMobilePreference(key, value) {
  try { window.localStorage.setItem(MOBILE_PREFERENCE_KEYS[key], value); }
  catch { /* Keep the selected value available in memory. */ }
}
