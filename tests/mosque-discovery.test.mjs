import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMosqueProviderRequest,
  googleMapsDirectionsUrl,
  mosqueLocationErrorKind,
  mosqueRefreshAllowed,
  rememberRecentMosqueResults,
  takeRecentMosqueResults,
  MOSQUE_FIELD_MASK,
  normalizeMosqueResponse,
  pacificBillingMonth,
  reserveMosqueRequest,
  searchMosquesWithProvider,
  sortMosquesByDistance,
  validateMosqueSearchInput,
} from "../src/lib/mosqueDiscovery.js";

function fakeFirestore(initial = {}) {
  const values = new Map(Object.entries(initial));
  let tail = Promise.resolve();
  const reference = (path) => ({ path });
  const collection = (path) => ({
    doc(id) {
      const next = `${path}/${id}`;
      return { ...reference(next), collection: (name) => collection(`${next}/${name}`) };
    },
  });
  return {
    values,
    collection,
    async runTransaction(callback) {
      let release;
      const previous = tail;
      tail = new Promise((resolve) => { release = resolve; });
      await previous;
      try {
        const writes = [];
        const transaction = {
          async get(ref) {
            const data = values.get(ref.path);
            return { exists: data !== undefined, data: () => data };
          },
          set(ref, value) { writes.push([ref.path, value]); },
        };
        const result = await callback(transaction);
        for (const [path, value] of writes) values.set(path, value);
        return result;
      } finally { release(); }
    },
  };
}

test("builds the Nearby Search Pro request with only the supported mosque type and bounded results", () => {
  assert.equal(MOSQUE_FIELD_MASK, "places.id,places.displayName,places.formattedAddress,places.location");
  const input = validateMosqueSearchInput({ latitude: 12.9, longitude: 74.8, language: "kn" });
  assert.deepEqual(buildMosqueProviderRequest(input), {
    includedTypes: ["mosque"], maxResultCount: 20, rankPreference: "DISTANCE", languageCode: "kn",
    locationRestriction: { circle: { center: { latitude: 12.9, longitude: 74.8 }, radius: 10_000 } },
  });
  assert.equal(validateMosqueSearchInput({ latitude: 91, longitude: 74.8 }), null);
  assert.equal(validateMosqueSearchInput({ latitude: 12.9, longitude: Infinity }), null);
  assert.equal(validateMosqueSearchInput({ latitude: 12.9, longitude: 74.8, language: "fr" }), null);
});

test("normalizes only usable provider places and sorts by approximate straight-line distance", () => {
  const places = normalizeMosqueResponse({ places: [
    { id: "far", displayName: { text: "Far Mosque" }, formattedAddress: "Some road", location: { latitude: 13.0, longitude: 74.8 } },
    { id: "near", displayName: { text: "Near Mosque" }, location: { latitude: 12.901, longitude: 74.8 } },
    { id: "invalid", displayName: { text: "Bad" }, location: { latitude: 100, longitude: 0 } },
  ] });
  assert.equal(places[1].address, null);
  assert.deepEqual(sortMosquesByDistance(places, { latitude: 12.9, longitude: 74.8 }).map((place) => place.id), ["near", "far"]);
});

test("reserves the application-wide monthly quota atomically across concurrent requests", async () => {
  const db = fakeFirestore();
  const now = Date.parse("2026-12-23T12:00:00Z");
  const reservations = await Promise.all(Array.from({ length: 8 }, (_, index) => reserveMosqueRequest({ db, clientKey: `client-${index}`, now, limit: 5 })));
  assert.equal(reservations.filter((entry) => entry.allowed).length, 5);
  assert.equal(reservations.filter((entry) => entry.reason === "monthly_limit").length, 3);
  const quota = [...db.values.entries()].find(([path]) => path.includes("/months/"));
  assert.equal(quota[1].reserved, 5);
});

test("applies a persistent per-client interval and aligns the month to Pacific time", async () => {
  const db = fakeFirestore();
  const first = Date.parse("2026-12-01T07:59:59Z");
  assert.equal(pacificBillingMonth(new Date(first)), "2026-11");
  assert.equal(pacificBillingMonth(new Date(first + 1000)), "2026-12");
  assert.equal((await reserveMosqueRequest({ db, clientKey: "same", now: first })).allowed, true);
  const repeated = await reserveMosqueRequest({ db, clientKey: "same", now: first + 1000 });
  assert.equal(repeated.reason, "rate_limited");
  assert.equal(repeated.retryAfterMs, 9000);
  const concurrentDb = fakeFirestore();
  const concurrent = await Promise.all([0, 1].map(() => reserveMosqueRequest({ db: concurrentDb, clientKey: "same-client", now: first })));
  assert.equal(concurrent.filter((entry) => entry.allowed).length, 1);
  assert.equal(concurrent.filter((entry) => entry.reason === "rate_limited").length, 1);
});

test("blocks duplicate/rapid refreshes and classifies location permission failures", () => {
  assert.deepEqual(mosqueRefreshAllowed({ now: 20_000, lastStartedAt: 10_000, busy: true }), { allowed: false, reason: "busy" });
  assert.deepEqual(mosqueRefreshAllowed({ now: 19_999, lastStartedAt: 10_000, busy: false }), { allowed: false, reason: "rate_limited" });
  assert.deepEqual(mosqueRefreshAllowed({ now: 20_000, lastStartedAt: 10_000, busy: false }), { allowed: true });
  assert.equal(mosqueLocationErrorKind({ code: 1 }), "permission");
  assert.equal(mosqueLocationErrorKind({ kind: "location" }), "location");
});

test("uses the API key only in the server provider header and handles missing config and provider failure", async () => {
  let called = 0;
  const input = { latitude: 12.9, longitude: 74.8, language: "en" };
  assert.deepEqual(await searchMosquesWithProvider({ input, apiKey: "", fetchImpl: async () => { called += 1; } }), { ok: false, error: "provider_unavailable" });
  assert.equal(called, 0);
  const failed = await searchMosquesWithProvider({ input, apiKey: "server-secret", fetchImpl: async (url, options) => {
    called += 1;
    assert.equal(url, "https://places.googleapis.com/v1/places:searchNearby");
    assert.equal(options.headers["X-Goog-Api-Key"], "server-secret");
    assert.equal(options.headers["X-Goog-FieldMask"], MOSQUE_FIELD_MASK);
    return { ok: false };
  } });
  assert.deepEqual(failed, { ok: false, error: "provider_unavailable" });
  assert.equal(called, 1);
});

test("creates a Maps URL with the destination name and place ID, without calling a Directions API", () => {
  const url = new URL(googleMapsDirectionsUrl({ name: "Masjid Al Ansar", id: "place-id/1" }));
  assert.equal(url.origin, "https://www.google.com");
  assert.equal(url.pathname, "/maps/dir/");
  assert.equal(url.searchParams.get("api"), "1");
  assert.equal(url.searchParams.get("destination"), "Masjid Al Ansar");
  assert.equal(url.searchParams.get("destination_place_id"), "place-id/1");
});

test("reuses recent mosque results once in memory without persisting provider content", () => {
  const mosques = [{ id: "place-1", name: "Masjid Example", address: "Example Road", distanceMeters: 120 }];
  rememberRecentMosqueResults({ mosques, language: "en", now: 1_000 });
  assert.equal(takeRecentMosqueResults({ language: "kn", now: 1_001 }), null);
  rememberRecentMosqueResults({ mosques, language: "en", now: 1_000 });
  assert.deepEqual(takeRecentMosqueResults({ language: "en", now: 2_000 }), mosques);
  assert.equal(takeRecentMosqueResults({ language: "en", now: 2_001 }), null);
  rememberRecentMosqueResults({ mosques, language: "en", now: 1_000 });
  assert.equal(takeRecentMosqueResults({ language: "en", now: 121_001 }), null);
});
