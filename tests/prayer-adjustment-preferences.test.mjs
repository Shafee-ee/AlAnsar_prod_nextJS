import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import {
  defaultPrayerAdjustmentPreferences, defaultPrayerOffsets, mergePrayerAdjustmentPreferences,
  prayerAdjustmentMessage, prayerAdjustmentPreferencesEqual, prayerLocationPreferenceKey,
  readPrayerAdjustmentPreferences, resetPrayerLocationAdjustments, setPrayerAdjustmentOffset, setPrayerAdjustmentOffsets,
  validatePrayerAdjustmentPreferences, validatePrayerOffsets, writePrayerAdjustmentPreferences,
} from "../src/lib/prayerAdjustmentPreferences.js";
import { PrayerAdjustmentSession } from "../src/app/app/features/prayer/prayerAdjustmentSession.js";
import { applyPrayerOffsets, sourcePrayerCacheKey, watchEffectivePrayerTimes } from "../src/app/app/features/prayer/prayerTimingEngine.js";

const location = { id: "geonames-1263780", city: "Mangaluru", countryCode: "IN", timeZone: "Asia/Kolkata", latitude: 12.91, longitude: 74.85 };
const locationKey = prayerLocationPreferenceKey(location);
const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:30", Asr: "15:45", Maghrib: "18:35", Isha: "20:00" };

function memoryStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key), values };
}

test("defaults, strict six-prayer validation, offset bounds, and per-location reset", () => {
  assert.deepEqual(defaultPrayerOffsets(), { Fajr: 0, Sunrise: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 });
  assert.equal(validatePrayerOffsets(defaultPrayerOffsets()).Isha, 0);
  assert.equal(validatePrayerOffsets({ Fajr: 0 }), null);
  assert.equal(validatePrayerOffsets({ ...defaultPrayerOffsets(), Fajr: 15.5 }), null);
  let value = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Fajr", -15, 100);
  value = setPrayerAdjustmentOffset(value, locationKey, "Sunrise", 15, 101);
  assert.deepEqual(value.locations[locationKey].offsetsMinutes, { Fajr: -15, Sunrise: 15, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 });
  assert.throws(() => setPrayerAdjustmentOffset(value, locationKey, "Dhuhr", 16), RangeError);
  const other = prayerLocationPreferenceKey({ ...location, id: "geonames-1" });
  const reset = resetPrayerLocationAdjustments(value, locationKey, 102);
  assert.deepEqual(reset.locations[locationKey].offsetsMinutes, defaultPrayerOffsets());
  assert.equal(reset.locations[other], undefined);
  assert(validatePrayerAdjustmentPreferences(reset));
});

test("complete offset drafts save atomically as one location entry", () => {
  const prefs = setPrayerAdjustmentOffsets(defaultPrayerAdjustmentPreferences(), locationKey,
    { Fajr: 1, Sunrise: 2, Dhuhr: 3, Asr: 4, Maghrib: 5, Isha: 6 }, 900);
  assert.equal(Object.keys(prefs.locations).length, 1);
  assert.deepEqual(prefs.locations[locationKey].offsetsMinutes,
    { Fajr: 1, Sunrise: 2, Dhuhr: 3, Asr: 4, Maghrib: 5, Isha: 6 });
  assert.equal(prefs.locations[locationKey].updatedAt, 900);
  assert.throws(() => setPrayerAdjustmentOffsets(prefs, locationKey, { ...defaultPrayerOffsets(), Sunrise: 16 }), RangeError);
});

test("selected-location identity ignores GPS drift and isolates distinct places", () => {
  assert.equal(prayerLocationPreferenceKey({ ...location, id: "current-location", latitude: 12.9101 }),
    prayerLocationPreferenceKey({ ...location, id: "current-location", latitude: 12.9188, longitude: 74.8599 }));
  assert.notEqual(prayerLocationPreferenceKey(location), prayerLocationPreferenceKey({ ...location, id: "geonames-888" }));
});

test("local preferences survive reload and remain language independent", () => {
  const storage = memoryStorage();
  const prefs = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Maghrib", -4, 200);
  assert(writePrayerAdjustmentPreferences(prefs, null, storage));
  assert.deepEqual(readPrayerAdjustmentPreferences(null, storage), prefs);
  assert.equal(prayerAdjustmentMessage("invalidChronology", "en").includes("out of order"), true);
  assert.equal(prayerAdjustmentMessage("invalidChronology", "kn").includes("ಉಳಿಸಿಲ್ಲ"), true);
  assert.deepEqual(readPrayerAdjustmentPreferences(null, storage).locations[locationKey].offsetsMinutes, prefs.locations[locationKey].offsetsMinutes);
});

test("per-location conflict merge chooses newer edit and remote wins timestamp ties", () => {
  const local = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Fajr", 4, 500);
  const remote = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Fajr", -2, 499);
  assert.equal(mergePrayerAdjustmentPreferences(remote, local).locations[locationKey].offsetsMinutes.Fajr, 4);
  const tied = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Fajr", 7, 500);
  assert.equal(mergePrayerAdjustmentPreferences(tied, local).locations[locationKey].offsetsMinutes.Fajr, 7);
  assert(prayerAdjustmentPreferencesEqual(mergePrayerAdjustmentPreferences(tied, local), tied));
});

test("anonymous adoption, offline edits, sync retry, sign-out, and account switching stay isolated", async () => {
  const storage = memoryStorage();
  const sent = [];
  let online = false;
  const session = new PrayerAdjustmentSession({ storage, syncRemote: async (uid, prefs) => {
    sent.push(uid);
    if (!online) throw new Error("offline");
    return prefs;
  } });
  session.activate(null);
  assert(session.setOffset(locationKey, "Asr", 3).ok);
  session.activate("account-a", defaultPrayerAdjustmentPreferences());
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(readPrayerAdjustmentPreferences("account-a", storage).locations[locationKey].offsetsMinutes.Asr, 3);
  assert.equal(session.snapshot().syncStatus, "pending");
  online = true;
  session.retrySync();
  await new Promise((resolve) => setImmediate(resolve));
  assert(sent.every((uid) => uid === "account-a"));
  session.deactivate();
  session.activate("account-b", null);
  assert.equal(session.snapshot().preferences.locations[locationKey], undefined);
  session.deactivate();
  session.activate(null);
  assert.equal(session.snapshot().preferences.locations[locationKey], undefined);
});

test("chronology conflicts are rejected before save and language changes preserve the preference", () => {
  const storage = memoryStorage();
  const session = new PrayerAdjustmentSession({ storage, language: "en", validateOffsets: (_key, offsets) => offsets.Fajr < 10 });
  session.activate(null);
  assert.equal(session.setOffset(locationKey, "Fajr", 10).code, "invalidChronology");
  session.setLanguage("kn");
  assert.match(session.setOffset(locationKey, "Dhuhr", 2).message, /ಸಾಧನದಲ್ಲಿ/);
  assert.equal(session.snapshot().preferences.locations[locationKey].offsetsMinutes.Dhuhr, 2);
});

test("the shared effective engine rejects an adjustment that crosses the next prayer", () => {
  const source = { date: "2026-01-01", timeZone: "Asia/Kolkata", timings: {
    Fajr: "05:00", Sunrise: "05:10", Dhuhr: "12:30", Asr: "15:45", Maghrib: "18:35", Isha: "20:00",
  } };
  const session = new PrayerAdjustmentSession({ validateOffsets: (_key, offsets) =>
    applyPrayerOffsets(source, offsets).adjustmentStatus === "applied" });
  session.activate(null);
  assert.equal(session.setOffset(locationKey, "Fajr", 15).code, "invalidChronology");
  assert.equal(session.snapshot().preferences.locations[locationKey], undefined);
});

test("offset-only watcher updates effective values without another source request", async (t) => {
  const values = new Map();
  const priorWindow = globalThis.window;
  const priorFetch = globalThis.fetch;
  const priorNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  let requestCount = 0;
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key), get length() { return values.size; }, key: (index) => [...values.keys()][index] };
  globalThis.window = { localStorage: storage, addEventListener() {}, removeEventListener() {} };
  globalThis.fetch = async () => { requestCount += 1; return Response.json(null); };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: false } });
  t.after(() => {
    globalThis.window = priorWindow;
    globalThis.fetch = priorFetch;
    if (priorNavigator) Object.defineProperty(globalThis, "navigator", priorNavigator);
    else delete globalThis.navigator;
  });
  values.set(sourcePrayerCacheKey(location, "2026-01-01", "auto", "0", "manual"), JSON.stringify({ source: "manual", timings, date: "2026-01-01", timeZone: location.timeZone, fetchedAt: Date.now() }));
  const emissions = [];
  const watcher = watchEffectivePrayerTimes(location, "2026-01-01", "auto", "0", defaultPrayerOffsets(), (result) => emissions.push(result));
  await watcher.ready;
  watcher.setOffsets({ ...defaultPrayerOffsets(), Fajr: 5 });
  assert.equal(emissions.length, 2);
  assert.equal(emissions[0].originalTimings.Fajr, "05:00");
  assert.equal(emissions[1].timings.Fajr, "05:05");
  assert.equal(requestCount, 0);
  assert.equal(emissions[1].originalTimings.Fajr, "05:00");
  assert.equal(applyPrayerOffsets({ ...emissions[1], timings: emissions[1].originalTimings }, { Fajr: 5 }).timings.Fajr, "05:05");
  watcher.cancel();
});

test("authorized profile sync validates narrowly, merges by location, and isolates users", async (t) => {
  const profiles = new Map([
    ["account-a", { uid: "account-a", role: "user", status: "active" }],
    ["account-b", { uid: "account-b", role: "user", status: "active" }],
  ]);
  const snap = (value) => ({ exists: Boolean(value), data: () => value });
  const db = {
    collection(name) { return { doc: (uid) => ({ get: async () => snap(name === "users" ? profiles.get(uid) : undefined), id: uid }) }; },
    async runTransaction(callback) {
      return callback({
        get: (ref) => ref.get(),
        update: (ref, patch) => profiles.set(ref.id, { ...profiles.get(ref.id), ...patch }),
        create: (ref, data) => profiles.set(ref.id, data),
      });
    },
  };
  globalThis[Symbol.for("prayer-adjustment-profile-test")] = db;
  const moduleUrl = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") return { url: moduleUrl('export const adminDB = globalThis[Symbol.for("prayer-adjustment-profile-test")];'), shortCircuit: true };
      if (specifier === "firebase-admin/auth") return { url: moduleUrl('export const getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, auth_time: 1, email_verified: false }) });'), shortCircuit: true };
      if (specifier === "firebase-admin/firestore") return { url: moduleUrl('export const FieldValue = { serverTimestamp: () => "server-time" };'), shortCircuit: true };
      if (specifier.startsWith("@/lib/")) return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      return next(specifier, context);
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis[Symbol.for("prayer-adjustment-profile-test")]; });
  const route = await import("../src/app/api/auth/profile/route.js?prayer-adjustment-test");
  const request = (uid, body) => new Request("https://example.test/api/auth/profile", {
    method: "PATCH", headers: { Authorization: `Bearer ${uid}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const a = setPrayerAdjustmentOffset(defaultPrayerAdjustmentPreferences(), locationKey, "Isha", -6, 700);
  const response = await route.PATCH(request("account-a", { prayerAdjustmentPreferences: a }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).prayerAdjustmentPreferences.locations[locationKey].offsetsMinutes.Isha, -6);
  assert.equal(profiles.get("account-b").prayerAdjustmentPreferences, undefined);
  const invalidResponse = await route.PATCH(request("account-a", {
    prayerAdjustmentPreferences: { schemaVersion: 1, locations: { [locationKey]: { offsetsMinutes: { Fajr: 90 }, updatedAt: 1 } } },
  }));
  assert.equal(invalidResponse.status, 400);
  assert.equal(profiles.get("account-a").prayerAdjustmentPreferences.locations[locationKey].offsetsMinutes.Isha, -6);
});
