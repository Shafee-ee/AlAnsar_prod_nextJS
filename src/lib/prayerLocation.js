export function prayerCountryCode(location) {
  const code = location.countryCode?.trim().toUpperCase();
  // Older saved places have only the English country name.
  return code || (location.country?.trim().toLowerCase() === "singapore" ? "SG" : "");
}

export const SINGAPORE_TIME_ZONE = "Asia/Singapore";
export const MALAYSIA_TIME_ZONE = "Asia/Kuala_Lumpur";

const REGIONAL_TIME_ZONES = new Map([["SG", SINGAPORE_TIME_ZONE], ["MY", MALAYSIA_TIME_ZONE]]);

export function regionalPrayerTimeZone(location) {
  return REGIONAL_TIME_ZONES.get(prayerCountryCode(location));
}
