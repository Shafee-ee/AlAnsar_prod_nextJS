import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { runHijriReminderScheduler } from "../src/lib/hijriReminderScheduler.js";
import { listHijriCalendars, listHijriHistory, writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { NOTIFICATION_EVENTS } from "../src/lib/notificationEvents.js";
import { NAMAZ_COLLECTION } from "../src/lib/namazTimetable.js";
import { createMaghribResolver } from "../src/lib/resolveMaghrib.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const projectId = "demo-stage15";
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
if (emulatorHost && !/^127\.0\.0\.1:\d+$/.test(emulatorHost)) throw new Error("Use a loopback Firestore emulator.");
const app = emulatorHost && initializeApp({ projectId }, projectId);
let db;
beforeEach(async () => {
  if (emulatorHost) {
    const response = await fetch(`http://${emulatorHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
    assert.ok(response.ok);
    db = getFirestore(app);
  } else {
    db = fixtureStore();
  }
});
after(async () => { if (app) await deleteApp(app); });

const city = "geonames-1273294";
const otherCity = "geonames-1277333";
const morning = `${calendarId}:1448-12:day-29-morning`;
const evening = `${calendarId}:1448-12:day-29-before-maghrib`;
const confirmed = `${calendarId}:1448-12:confirmed`;
const publicAnnouncement = `${confirmed}:public`;
const time = Date.parse;
const confirm = { action: "confirm", calendarId, revision: 2, month: "1448-12" };
const write = (input, at = "2024-02-02T00:00Z", uid = "fixture-superadmin") =>
  writeHijriCalendar(db, input, uid, () => time(at));
const events = async () => Object.fromEntries((await db.collection(NOTIFICATION_EVENTS).get()).docs.map((doc) => [doc.id, doc.data()]));
const put = (ref, data) => db.runTransaction(async (tx) => { tx.set(ref, data); });

async function configure(rolloverTime = "00:00", reference = true, timeZone = "Asia/Kolkata") {
  const config = { ...configuration, timeZone, rollover: { kind: "fixed", time: rolloverTime } };
  await write(config);
  for (const [cityId, name] of [[city, "Fixture City A"], [otherCity, "Fixture City B"]]) {
    await write({ action: "map-city", cityId, cityName: name, calendarId, revision: 0, reason: "Fixture mapping" });
  }
  if (reference) await write({ ...config, maghribReferenceCityId: city, revision: 1 });
}

async function resolveMaghrib(location, date) {
  assert.equal(location.id, city);
  return { maghribAt: time(`${date}T13:10Z`), source: "manual" };
}
const run = (at, options = {}) => runHijriReminderScheduler(db, { clock: () => time(at), resolveMaghrib, ...options });

test("only configured authorities trigger; shared cities use one explicit reference and two stable IDs", async () => {
  await put(db.collection("hijri_city_calendars").doc(otherCity), { calendarId: null, name: "Unmapped city", revision: 0 });
  const neverLookup = () => assert.fail("Unmapped cities must not trigger prayer or Hijri provider lookups");
  assert.deepEqual(await run("2024-02-29T13:00Z", { resolveMaghrib: neverLookup, lookupPlace: neverLookup }), { created: [], failures: [] });
  await configure();
  assert.deepEqual(await run("2024-02-28T13:00Z"), { created: [], failures: [] });
  assert.deepEqual(await run("2024-02-29T03:29:59Z"), { created: [], failures: [] });
  assert.deepEqual(await run("2024-02-29T03:30Z"), { created: [morning], failures: [] });
  assert.deepEqual(await run("2024-02-29T03:31Z"), { created: [], failures: [] });
  assert.deepEqual(await run("2024-02-29T12:39:59Z"), { created: [], failures: [] });
  assert.deepEqual(await run("2024-02-29T12:40Z"), { created: [evening], failures: [] });
  assert.deepEqual(await run("2024-02-29T12:41Z", { resolveMaghrib: neverLookup }), { created: [], failures: [] });
  const saved = await events();
  assert.deepEqual(Object.keys(saved).sort(), [morning, evening].sort());
  assert.equal(saved[morning].scheduledAt, time("2024-02-29T03:30Z"));
  assert.equal(saved[evening].scheduledAt, time("2024-02-29T12:40Z"));
  assert.equal(saved[evening].payload.referenceCityId, city);
  assert.deepEqual(saved[evening].audience, { roles: ["admin", "superadmin"], excludeUids: [] });
});

test("evening rollover uses the day-29 daylight date and local 9 AM across DST", async () => {
  const reference = "geonames-5128581";
  await write({
    ...configuration, timeZone: "America/New_York", rollover: { kind: "fixed", time: "18:00" },
    anchor: { ...configuration.anchor, civilDate: "2024-02-10" },
  }, "2024-02-11T00:00Z");
  await write({ action: "map-city", cityId: reference, cityName: "Fixture", calendarId, revision: 0, reason: "Fixture" });
  await write({
    ...configuration, timeZone: "America/New_York", rollover: { kind: "fixed", time: "18:00" },
    anchor: { ...configuration.anchor, civilDate: "2024-02-10" }, maghribReferenceCityId: reference, revision: 1,
  }, "2024-02-11T00:00Z");
  const options = {
    resolveMaghrib: async (location, date) => {
      assert.equal(location.id, reference);
      assert.equal(date, "2024-03-10");
      return { maghribAt: time("2024-03-10T22:05Z"), source: "manual" };
    },
  };
  assert.deepEqual(await run("2024-03-09T23:30Z", options), { created: [], failures: [] });
  assert.deepEqual(await run("2024-03-10T12:59:59Z", options), { created: [], failures: [] });
  assert.deepEqual(await run("2024-03-10T13:00Z", options), { created: [morning], failures: [] });
  assert.deepEqual(await run("2024-03-10T21:35Z", options), { created: [evening], failures: [] });
  assert.equal((await events())[evening].payload.day29CivilDate, "2024-03-09");
});

test("concurrent executions create each due event once and day 30 completes automatically", async () => {
  await configure();
  const results = await Promise.all(Array.from({ length: 5 }, () => run("2024-02-29T12:40Z")));
  assert.ok(results.every(({ failures }) => failures.length === 0), JSON.stringify(results));
  assert.deepEqual(results.flatMap(({ created }) => created).sort(), [morning, evening].sort());
  assert.deepEqual(await run("2024-03-01T12:00Z"), { created: [], failures: [] });
  assert.deepEqual(await run("2024-03-02T12:00Z"), { created: [], failures: [] });
  const { authorities: [{ current }] } = await listHijriCalendars(db, time("2024-03-02T12:00Z"));
  assert.equal(current.hijriDay, 1);
  assert.equal(current.month.startSource, "automatic-30-day");
  assert.deepEqual(Object.keys(await events()).sort(), [morning, evening].sort());
});

test("reports missing reference and missing Maghrib, then retries without duplicating the morning", async () => {
  await configure("00:00", false);
  const first = await run("2024-02-29T03:30Z");
  assert.deepEqual(first.created, [morning]);
  assert.match(first.failures[0].message, /reference city/);
  await assert.rejects(write({ ...configuration, revision: 1, maghribReferenceCityId: "geonames-5128581" }), { status: 400 });
  await write({ ...configuration, timeZone: "Asia/Kolkata", revision: 1, maghribReferenceCityId: city });
  await assert.rejects(write({ action: "map-city", cityId: city, cityName: "Fixture City A",
    calendarId: null, revision: 1, reason: "Unmap reference" }), { status: 409 });
  const missing = await run("2024-02-29T12:40Z", { resolveMaghrib: async () => null });
  assert.deepEqual(missing.created, []);
  assert.deepEqual(missing.failures, [{ calendarId, stage: "maghrib", message: `Maghrib unavailable for ${city} on 2024-02-29.` }]);
  assert.deepEqual(Object.keys(await events()), [morning]);
  assert.deepEqual(await run("2024-02-29T12:41Z"), { created: [evening], failures: [] });
});

test("confirmation cancels pending reminders and stops a concurrent evening lookup from writing", async () => {
  await configure();
  await run("2024-02-29T03:30Z");
  let resume;
  let started;
  const inLookup = new Promise((resolve) => { started = resolve; });
  const release = new Promise((resolve) => { resume = resolve; });
  const scheduler = run("2024-02-29T12:40Z", { resolveMaghrib: async (...args) => {
    started();
    await release;
    return resolveMaghrib(...args);
  } });
  await inLookup;
  try {
    const confirmationAttempts = await Promise.allSettled([
      write(confirm, "2024-02-29T12:40Z", "admin-a"),
      write(confirm, "2024-02-29T12:40Z", "admin-b"),
    ]);
    assert.equal(confirmationAttempts.filter(({ status }) => status === "fulfilled").length, 1);
    assert.equal(confirmationAttempts.find(({ status }) => status === "rejected").reason.status, 409);
  } finally {
    resume();
  }
  assert.deepEqual(await scheduler, { created: [], failures: [] });
  assert.deepEqual(await run("2024-02-29T12:41Z"), { created: [], failures: [] });
  const saved = await events();
  const { events: history } = await listHijriHistory(db, calendarId, null);
  const audit = history.find(({ eventId }) => eventId === confirmed);
  assert.equal(audit.active, true);
  assert.equal(saved[morning].status, "cancelled");
  assert.equal(saved[morning].cancelledByEventId, confirmed);
  assert.equal(saved[evening], undefined);
  assert.equal(saved[confirmed].actorUid, audit.uid);
  assert.equal(saved[confirmed].scheduledAt, time("2024-02-29T12:40Z"));
  assert.deepEqual(saved[confirmed].audience, { roles: ["admin", "superadmin"], excludeUids: [audit.uid] });
  assert.deepEqual(saved[publicAnnouncement].audience, { kind: "public-calendar", calendarId });
});

test("a confirmation event conflict rolls back the sighting, audit and revision", async () => {
  await configure();
  await put(db.collection(NOTIFICATION_EVENTS).doc(confirmed), { status: "pending" });
  await assert.rejects(write(confirm, "2024-02-29T12:40Z"));
  const { events: history } = await listHijriHistory(db, calendarId, null);
  assert.equal(history.some(({ eventId }) => eventId === confirmed), false);
  const { authorities: [{ calendar, current }] } = await listHijriCalendars(db, time("2024-02-29T12:40Z"));
  assert.equal(calendar.revision, 2);
  assert.equal(current.month.decisionStatus, "pending");
});

test("Maghrib uses published year-specific, recurring, official and Aladhan timings in that order", async () => {
  const location = { id: "geonames-1880252", timeZone: "Asia/Singapore", countryCode: "SG", latitude: 1.35, longitude: 103.82 };
  const date = "2024-02-29";
  const table = (type, Maghrib, status = "published") => ({
    type, ...(type === "year-specific" ? { year: 2024 } : {}), status, location,
    coverage: { radiusKm: 10 }, ranges: [{ month: 2, fromDay: 29, toDay: 29, timings: { Maghrib } }],
  });
  const annual = db.collection(NAMAZ_COLLECTION).doc(`${location.id}-2024`);
  const recurring = db.collection(NAMAZ_COLLECTION).doc(location.id);
  await put(annual, table("year-specific", "19:12"));
  await put(recurring, table("recurring", "19:18"));
  const calls = [];
  let officialTime = "19:20:45";
  let aladhanDate = "29-02-2024";
  const maghrib = createMaghribResolver(db, {
    regional: async (country, requestedDate) => {
      calls.push(country);
      return { date: requestedDate, source: "muis", timeZone: location.timeZone, timings: { Maghrib: officialTime } };
    },
    aladhan: async () => {
      calls.push("aladhan");
      return { date: { gregorian: { date: aladhanDate } }, meta: { timezone: location.timeZone }, timings: { Maghrib: "19:24 (SGT)" } };
    },
  });
  assert.deepEqual(await maghrib(location, date), { maghribAt: time("2024-02-29T11:12Z"), source: "manual" });
  await put(annual, table("year-specific", "invalid"));
  assert.deepEqual(await maghrib(location, date), { maghribAt: time("2024-02-29T11:18Z"), source: "manual" });
  assert.deepEqual(calls, []);
  await put(recurring, table("recurring", "19:18", "draft"));
  assert.deepEqual(await maghrib(location, date), { maghribAt: time("2024-02-29T11:20:45Z"), source: "muis" });
  officialTime = null;
  assert.deepEqual(await maghrib(location, date), { maghribAt: time("2024-02-29T11:24Z"), source: "aladhan" });
  assert.deepEqual(calls, ["SG", "SG", "aladhan"]);
  aladhanDate = "01-03-2024";
  assert.equal(await maghrib(location, date), null);
});

test("Firestore rules deny anonymous notification event access", { skip: !emulatorHost }, async () => {
  await put(db.collection(NOTIFICATION_EVENTS).doc(confirmed), { status: "pending" });
  const url = `http://${emulatorHost}/v1/projects/${projectId}/databases/(default)/documents/${NOTIFICATION_EVENTS}`;
  assert.equal((await fetch(`${url}/${confirmed}`)).status, 403);
  assert.equal((await fetch(`${url}?documentId=fixture`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  })).status, 403);
});
