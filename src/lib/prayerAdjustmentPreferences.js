export const PRAYER_ADJUSTMENT_SCHEMA_VERSION = 1;
export const PRAYER_ADJUSTMENT_STORAGE_PREFIX = "alansar-prayer-adjustments-v1";
export const PRAYER_ADJUSTMENT_NAMES = Object.freeze(["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]);
export const PRAYER_ADJUSTMENT_MAX_LOCATIONS = 100;

const EMPTY_OFFSETS = Object.freeze(Object.fromEntries(PRAYER_ADJUSTMENT_NAMES.map((name) => [name, 0])));
const STORAGE_KEY = `${PRAYER_ADJUSTMENT_STORAGE_PREFIX}:anonymous`;
const CLAIM_KEY = `${PRAYER_ADJUSTMENT_STORAGE_PREFIX}:anonymous-claimed-by`;
const LOCATION_KEY = /^loc:[a-z0-9-]{1,180}$/;

const copy = {
  en: {
    invalidOffset: "Choose a whole-minute adjustment between −15 and +15.",
    invalidPrayer: "That prayer adjustment is unavailable.",
    invalidChronology: "This adjustment would put prayer times out of order. No change was saved.",
    timingsUnavailable: "Prayer times are not ready to validate this adjustment.",
    localSaved: "Saved on this device.",
    syncing: "Syncing prayer adjustments to your account…",
    synced: "Prayer adjustments synced to your account.",
    pending: "Saved on this device. Account sync will retry when online.",
    syncFailed: "Saved on this device, but account sync failed. It will retry when online.",
  },
  kn: {
    invalidOffset: "−15 ಮತ್ತು +15 ನಡುವಿನ ಪೂರ್ಣ ನಿಮಿಷದ ಹೊಂದಾಣಿಕೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    invalidPrayer: "ಆ ನಮಾಝ್ ಹೊಂದಾಣಿಕೆ ಲಭ್ಯವಿಲ್ಲ.",
    invalidChronology: "ಈ ಹೊಂದಾಣಿಕೆಯಿಂದ ನಮಾಝ್ ಸಮಯಗಳ ಕ್ರಮ ತಪ್ಪುತ್ತದೆ. ಬದಲಾವಣೆಯನ್ನು ಉಳಿಸಿಲ್ಲ.",
    timingsUnavailable: "ಈ ಹೊಂದಾಣಿಕೆಯನ್ನು ಪರಿಶೀಲಿಸಲು ನಮಾಝ್ ಸಮಯಗಳು ಸಿದ್ಧವಾಗಿಲ್ಲ.",
    localSaved: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.",
    syncing: "ನಮಾಝ್ ಹೊಂದಾಣಿಕೆಗಳನ್ನು ನಿಮ್ಮ ಖಾತೆಯೊಂದಿಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
    synced: "ನಮಾಝ್ ಹೊಂದಾಣಿಕೆಗಳನ್ನು ನಿಮ್ಮ ಖಾತೆಯೊಂದಿಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗಿದೆ.",
    pending: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಆನ್‌ಲೈನ್ ಆದಾಗ ಖಾತೆಯೊಂದಿಗೆ ಸಿಂಕ್ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲಾಗುತ್ತದೆ.",
    syncFailed: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ, ಆದರೆ ಖಾತೆ ಸಿಂಕ್ ವಿಫಲವಾಗಿದೆ. ಆನ್‌ಲೈನ್ ಆದಾಗ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲಾಗುತ್ತದೆ.",
  },
};

export function defaultPrayerAdjustmentPreferences() {
  return { schemaVersion: PRAYER_ADJUSTMENT_SCHEMA_VERSION, locations: {} };
}

export function defaultPrayerOffsets() {
  return { ...EMPTY_OFFSETS };
}

function hasOnlyKeys(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every((key) => keys.includes(key));
}

export function validatePrayerOffsets(offsets) {
  if (!hasOnlyKeys(offsets, PRAYER_ADJUSTMENT_NAMES)
    || PRAYER_ADJUSTMENT_NAMES.some((name) => !Object.hasOwn(offsets, name)
      || !Number.isInteger(offsets[name]) || offsets[name] < -15 || offsets[name] > 15)) return null;
  return Object.fromEntries(PRAYER_ADJUSTMENT_NAMES.map((name) => [name, offsets[name]]));
}

function validTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function validatePrayerAdjustmentPreferences(value) {
  if (!hasOnlyKeys(value, ["schemaVersion", "locations"])
    || value.schemaVersion !== PRAYER_ADJUSTMENT_SCHEMA_VERSION
    || !hasOnlyKeys(value.locations, Object.keys(value.locations || {}))
    || Object.keys(value.locations).length > PRAYER_ADJUSTMENT_MAX_LOCATIONS) return null;

  const locations = {};
  for (const key of Object.keys(value.locations).sort()) {
    const entry = value.locations[key];
    if (!LOCATION_KEY.test(key) || !hasOnlyKeys(entry, ["offsetsMinutes", "updatedAt"])) return null;
    const offsetsMinutes = validatePrayerOffsets(entry.offsetsMinutes);
    if (!offsetsMinutes || !validTimestamp(entry.updatedAt)) return null;
    locations[key] = { offsetsMinutes, updatedAt: entry.updatedAt };
  }
  const retained = Object.entries(locations)
    .sort(([keyA, valueA], [keyB, valueB]) => valueB.updatedAt - valueA.updatedAt || keyA.localeCompare(keyB))
    .slice(0, PRAYER_ADJUSTMENT_MAX_LOCATIONS);
  return { schemaVersion: PRAYER_ADJUSTMENT_SCHEMA_VERSION, locations: Object.fromEntries(retained) };
}

function normalizedLocationPart(value) {
  return String(value || "").normalize("NFKC").trim().toLowerCase();
}

function stableHash(value) {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function prayerLocationPreferenceKey(location) {
  const id = String(location?.id || "").trim();
  if (id && id !== "current-location") return `loc:place-${stableHash(normalizedLocationPart(id))}`;

  const country = normalizedLocationPart(location?.countryCode || location?.country);
  const timeZone = normalizedLocationPart(location?.timeZone);
  const city = normalizedLocationPart(location?.city);
  // A current-location selection is keyed by its stable city/country/zone,
  // not raw GPS coordinates, so normal sensor drift does not create new rows.
  const place = city || `${Number(location?.latitude).toFixed(2)}-${Number(location?.longitude).toFixed(2)}`;
  return `loc:current-${stableHash(`${country}|${timeZone}|${place}`)}`;
}

export function mergePrayerAdjustmentPreferences(remoteValue, localValue) {
  const remote = validatePrayerAdjustmentPreferences(remoteValue) || defaultPrayerAdjustmentPreferences();
  const local = validatePrayerAdjustmentPreferences(localValue) || defaultPrayerAdjustmentPreferences();
  const locations = {};
  for (const key of [...new Set([...Object.keys(remote.locations), ...Object.keys(local.locations)])].sort()) {
    const remoteEntry = remote.locations[key];
    const localEntry = local.locations[key];
    if (!remoteEntry) locations[key] = localEntry;
    else if (!localEntry) locations[key] = remoteEntry;
    else {
      const sameOffsets = PRAYER_ADJUSTMENT_NAMES.every((name) => remoteEntry.offsetsMinutes[name] === localEntry.offsetsMinutes[name]);
      // Remote wins equal timestamps; identical values adopt server metadata
      // even if one device clock is ahead, preventing repeated sync loops.
      locations[key] = sameOffsets || remoteEntry.updatedAt >= localEntry.updatedAt ? remoteEntry : localEntry;
    }
  }
  return { schemaVersion: PRAYER_ADJUSTMENT_SCHEMA_VERSION, locations };
}

export function prayerAdjustmentPreferencesEqual(left, right) {
  const a = validatePrayerAdjustmentPreferences(left);
  const b = validatePrayerAdjustmentPreferences(right);
  return Boolean(a && b && JSON.stringify(a) === JSON.stringify(b));
}

function updateEntry(preferences, locationKey, offsetsMinutes, now = Date.now()) {
  if (!LOCATION_KEY.test(locationKey)) throw new TypeError("Invalid prayer location key.");
  const validOffsets = validatePrayerOffsets(offsetsMinutes);
  if (!validOffsets) throw new TypeError("Invalid prayer adjustment offsets.");
  const current = preferences.locations[locationKey];
  const updatedAt = Math.max(now, (current?.updatedAt ?? -1) + 1);
  const locations = {
    ...preferences.locations,
    [locationKey]: { offsetsMinutes: validOffsets, updatedAt },
  };
  const retained = Object.entries(locations)
    .sort(([keyA, valueA], [keyB, valueB]) => valueB.updatedAt - valueA.updatedAt || keyA.localeCompare(keyB))
    .slice(0, PRAYER_ADJUSTMENT_MAX_LOCATIONS);
  return {
    schemaVersion: PRAYER_ADJUSTMENT_SCHEMA_VERSION,
    locations: Object.fromEntries(retained),
  };
}

export function setPrayerAdjustmentOffset(preferencesValue, locationKey, prayerName, value, now = Date.now()) {
  if (!PRAYER_ADJUSTMENT_NAMES.includes(prayerName)) throw new TypeError("Invalid prayer adjustment name.");
  if (!Number.isInteger(value) || value < -15 || value > 15) throw new RangeError("Prayer adjustment must be a whole number from -15 to 15.");
  const preferences = validatePrayerAdjustmentPreferences(preferencesValue) || defaultPrayerAdjustmentPreferences();
  const offsets = { ...defaultPrayerOffsets(), ...preferences.locations[locationKey]?.offsetsMinutes, [prayerName]: value };
  return updateEntry(preferences, locationKey, offsets, now);
}

export function setPrayerAdjustmentOffsets(preferencesValue, locationKey, offsetsMinutes, now = Date.now()) {
  const validOffsets = validatePrayerOffsets(offsetsMinutes);
  if (!validOffsets) throw new RangeError("Prayer adjustments must contain all six whole-minute offsets from -15 to 15.");
  const preferences = validatePrayerAdjustmentPreferences(preferencesValue) || defaultPrayerAdjustmentPreferences();
  return updateEntry(preferences, locationKey, validOffsets, now);
}

export function resetPrayerLocationAdjustments(preferencesValue, locationKey, now = Date.now()) {
  const preferences = validatePrayerAdjustmentPreferences(preferencesValue) || defaultPrayerAdjustmentPreferences();
  return updateEntry(preferences, locationKey, defaultPrayerOffsets(), now);
}

function storage() {
  try { return typeof window === "undefined" ? null : window.localStorage; }
  catch { return null; }
}

export function prayerAdjustmentStorageKey(uid = null) {
  return uid ? `${PRAYER_ADJUSTMENT_STORAGE_PREFIX}:user:${encodeURIComponent(uid)}` : STORAGE_KEY;
}

export function readPrayerAdjustmentPreferences(uid = null, targetStorage = storage()) {
  if (!targetStorage) return defaultPrayerAdjustmentPreferences();
  try {
    const raw = targetStorage.getItem(prayerAdjustmentStorageKey(uid));
    if (!raw) return defaultPrayerAdjustmentPreferences();
    return validatePrayerAdjustmentPreferences(JSON.parse(raw)) || defaultPrayerAdjustmentPreferences();
  } catch { return defaultPrayerAdjustmentPreferences(); }
}

export function writePrayerAdjustmentPreferences(preferencesValue, uid = null, targetStorage = storage()) {
  const preferences = validatePrayerAdjustmentPreferences(preferencesValue);
  if (!preferences || !targetStorage) return false;
  try {
    targetStorage.setItem(prayerAdjustmentStorageKey(uid), JSON.stringify(preferences));
    return true;
  } catch { return false; }
}

export function readAnonymousPrayerAdjustmentClaim(targetStorage = storage()) {
  try { return targetStorage?.getItem(CLAIM_KEY) || ""; }
  catch { return ""; }
}

export function claimAnonymousPrayerAdjustments(uid, targetStorage = storage()) {
  try {
    if (!targetStorage) return;
    targetStorage.setItem(CLAIM_KEY, uid);
    writePrayerAdjustmentPreferences(defaultPrayerAdjustmentPreferences(), null, targetStorage);
  } catch { /* Account preferences remain independently scoped if storage is unavailable. */ }
}

export function prayerAdjustmentMessage(code, language = "en") {
  const messages = copy[language] || copy.en;
  return messages[code] || messages.syncFailed;
}

export function prayerAdjustmentSyncMessage(status, language = "en") {
  const key = status === "syncing" ? "syncing" : status === "synced" ? "synced"
    : status === "pending" ? "pending" : status === "error" ? "syncFailed" : "localSaved";
  return prayerAdjustmentMessage(key, language);
}
