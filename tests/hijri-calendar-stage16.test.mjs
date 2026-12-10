import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";
import { runHijriOccasionScheduler } from "../src/lib/hijriOccasionScheduler.js";
import { ISLAMIC_OCCASIONS, LOCAL_ARAFAH_POLICY } from "../src/lib/islamicOccasions.js";
import { NAMAZ_COLLECTION } from "../src/lib/namazTimetable.js";
import { NOTIFICATION_EVENTS } from "../src/lib/notificationEvents.js";
import { resolveManualPrayerTimes } from "../src/lib/resolveManualPrayerTimes.js";
import { listPublicHijriDates } from "../src/lib/publicHijriCalendar.js";
import { getUpcomingPrayer } from "../src/app/app/features/prayer/prayerLogic.js";
import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const projectId = "demo-stage16";
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
if (emulatorHost && !/^127\.0\.0\.1:\d+$/.test(emulatorHost)) throw new Error("Use a loopback Firestore emulator.");
const app = emulatorHost && initializeApp({ projectId }, projectId);
let db;
beforeEach(async () => {
  if (!app) {
    db = fixtureStore();
    return;
  }
  const response = await fetch(`http://${emulatorHost}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
  assert.ok(response.ok);
  db = getFirestore(app);
});
after(async () => { if (app) await deleteApp(app); });

const time = Date.parse;
const anchorDate = "2024-02-01";
const city = { id: "geonames-1273294", timeZone: "Etc/UTC", latitude: 28.61, longitude: 77.20 };
const sharedCity = { ...city, id: "geonames-1277333" };
const independentCity = { ...city, id: "geonames-292223" };
const offset = { mode: "adhan-offset", offsetMinutes: -3 };
const write = (input, at = "2024-02-02T12:00Z") => writeHijriCalendar(db, input, "fixture-superadmin", () => time(at));
const map = (place, authority = calendarId) => write({
  action: "map-city", cityId: place.id, cityName: place.id, calendarId: authority, revision: 0, reason: "Fixture mapping",
});
const schedule = (at) => runHijriOccasionScheduler(db, { clock: () => time(at) });
const eventId = (id, year = 1448, authority = calendarId) => `hijri-occasion:${authority}:${year}:${id}`;
const enable = (occasionId, revision, options = {}, authority = calendarId) => write({
  action: "configure-occasion", calendarId: authority, revision, occasionId, reason: "Approved fixture",
  settings: { enabled: true, schedule: { kind: "rollover" }, approvalReference: "Fixture approval", ...options },
});
const sightings = (month, revision, date, authority = calendarId) =>
  write({ action: "confirm", calendarId: authority, revision, month }, date);

function configure(month, overrides = {}, date = "2024-02-02T12:00Z") {
  return write({
    ...configuration, ...overrides,
    anchor: { hijriYear: 1448, hijriMonth: month, civilDate: anchorDate, source: "Fixture anchor", ...overrides.anchor },
  }, date);
}

async function timetable(location, { ramadanFajr = offset, Fajr = "05:00", year = null, coverage = null } = {}) {
  const ranges = [2, 3, 4].map((month) => ({
    month, fromDay: 1, toDay: 31, timings: { Fajr, Dhuhr: "12:00", Maghrib: "18:00", IshaShafi: "20:00" },
  }));
  const ref = db.collection(NAMAZ_COLLECTION).doc(year === null ? location.id : `${location.id}-${year}`);
  await db.runTransaction(async (tx) => {
    tx.set(ref, { location, status: "published", ranges, coverage, ramadanFajr,
      ...(year === null ? { type: "recurring" } : { type: "year-specific", year }) });
  });
}

const prayer = (date, location = city) => resolveManualPrayerTimes(db, { ...location, date, school: "0" });
const event = async (id) => (await db.collection(NOTIFICATION_EVENTS).doc(id).get()).data();

test("a confirmed Sha'ban starts Ramadan for next-day Fajr, and confirmed Shawwal ends the offset", async () => {
  await configure(8);
  await map(city);
  await timetable(city);
  await enable("ramadan", 1);
  await enable("eid-al-fitr", 2);
  await sightings("1448-08", 3, "2024-02-29T18:00Z");
  const today = await prayer("2024-02-29");
  const tomorrow = await prayer("2024-03-01");
  assert.equal(today.adhanTimings, undefined);
  assert.equal(tomorrow.timings.Fajr, "05:00");
  assert.deepEqual(tomorrow.adhanTimings.Fajr, {
    date: "2024-03-01", time: "04:57", at: time("2024-03-01T04:57Z"), offsetMinutes: -3,
  });
  const upcoming = getUpcomingPrayer({
    ...today.timings, tomorrowFajr: tomorrow.timings.Fajr, tomorrowTimeZone: tomorrow.timeZone,
  }, today.date, today.timeZone, time("2024-02-29T21:00Z"));
  assert.equal(upcoming.date, tomorrow.date);
  assert.equal(upcoming.at, time("2024-03-01T05:00Z"));
  assert.deepEqual(await schedule("2024-02-29T23:59:59Z"), { created: [], failures: [] });
  assert.deepEqual(await schedule("2024-03-01T00:00Z"), { created: [eventId("ramadan")], failures: [] });

  await sightings("1448-09", 4, "2024-03-29T18:00Z");
  assert.equal((await prayer("2024-03-29")).adhanTimings.Fajr.time, "04:57");
  assert.equal((await prayer("2024-03-30")).adhanTimings, undefined);
  assert.deepEqual(await schedule("2024-03-30T00:00Z"), { created: [eventId("eid-al-fitr")], failures: [] });
  const saved = await event(eventId("eid-al-fitr"));
  assert.deepEqual(saved.audience, { kind: "public-calendar", calendarId });
  assert.equal(saved.payload.hijriMonth, 10);
  assert.equal(saved.payload.hijriDay, 1);
  assert.equal(saved.payload.content.en.title, "Eid al-Fitr");
  assert.ok(saved.payload.content.kn.message);
  assert.equal((await event(`${calendarId}:1448-09:confirmed`)).type, "hijri.sighting.confirmed");
});

test("automatic 30-day completion starts Ramadan at the authority boundary and respects independent calendars", async () => {
  const second = "independent-authority";
  await configure(8, { timeZone: "Asia/Kolkata", rollover: { kind: "fixed", time: "04:59" } });
  await configure(8, { calendarId: second, anchor: { civilDate: "2024-02-02" } });
  const localCity = { ...city, timeZone: "Asia/Kolkata" };
  const localShared = { ...sharedCity, timeZone: "Asia/Kolkata" };
  await map(localCity);
  await map(localShared);
  await map(independentCity, second);
  await timetable(localCity, { coverage: { radiusKm: 5 } });
  await timetable(independentCity);
  assert.equal((await prayer("2024-03-01", localCity)).adhanTimings, undefined);
  assert.equal((await prayer("2024-03-02", independentCity)).adhanTimings, undefined);
  assert.equal((await prayer("2024-03-03", independentCity)).adhanTimings.Fajr.time, "04:57");

  for (const place of [localCity, localShared]) {
    const result = await prayer("2024-03-02", place);
    assert.equal(result.timings.Fajr, "05:00");
    assert.equal(result.adhanTimings.Fajr.at, time("2024-03-01T23:27Z"));
  }
  await timetable(localCity, { Fajr: "04:58", coverage: { radiusKm: 5 } });
  assert.equal((await prayer("2024-03-02", localCity)).adhanTimings, undefined);

  await enable("ramadan", 1);
  await enable("ramadan", 1, {}, second);
  assert.deepEqual(await schedule("2024-03-01T23:28:59Z"), { created: [], failures: [] });
  assert.deepEqual(await schedule("2024-03-01T23:29Z"), { created: [eventId("ramadan")], failures: [] });
  assert.deepEqual(await schedule("2024-03-03T00:00Z"), { created: [eventId("ramadan", 1448, second)], failures: [] });
});

test("a published Ramadan-aware year-specific source skips the recurring offset and preserves its clock time", async () => {
  await configure(9);
  await map(city);
  await timetable(city);
  assert.equal((await prayer("2024-02-10")).adhanTimings.Fajr.time, "04:57");
  await timetable(city, { year: 2024, ramadanFajr: { mode: "included" }, Fajr: "04:57" });
  const published = await prayer("2024-02-10");
  assert.equal(published.timings.Fajr, "04:57");
  assert.equal(published.adhanTimings, undefined);
});

test("an estimated Ramadan date and a covered city without an authority cannot generate adjustments or events", async () => {
  await timetable(city, { coverage: { radiusKm: 5 } });
  const estimates = await listPublicHijriDates(db, time("2024-03-01T05:00Z"), {
    convert: async () => ({ hijriYear: 1448, hijriMonth: 9, hijriDay: 1 }),
  });
  assert.equal(estimates.cities.find(({ id }) => id === city.id).source, "estimated");
  assert.equal((await prayer("2024-03-01")).adhanTimings, undefined);
  assert.deepEqual(await schedule("2024-03-01T05:00Z"), { created: [], failures: [] });
  await configure(9);
  await map(city);
  assert.equal((await prayer("2024-02-10")).adhanTimings.Fajr.time, "04:57");
  assert.equal((await prayer("2024-02-10", sharedCity)).adhanTimings, undefined);
  assert.equal((await prayer("2024-02-10", { ...city, id: "current-location" })).adhanTimings, undefined);
});

test("New Year rolls over by authority, uses its configured local time, and deduplicates concurrent runs", async () => {
  const rollover = { kind: "fixed", time: "18:00" };
  await configure(12, { timeZone: "Asia/Kolkata", rollover });
  await map(city);
  await map(sharedCity);
  assert.deepEqual(await schedule("2024-03-02T12:30Z"), { created: [], failures: [] });
  const content = {
    en: { title: "Approved fixture New Year", message: "English fixture message" },
    kn: { title: "ಹಿಜ್ರಿ ಹೊಸ ವರ್ಷ", message: "ಕನ್ನಡದ ಸಂದೇಶ" },
  };
  await enable("islamic-new-year", 1, { schedule: { kind: "local-time", time: "09:00" }, content });
  await configure(12, { timeZone: "Asia/Kolkata", rollover, revision: 2 });
  assert.deepEqual(await schedule("2024-03-03T03:29:59Z"), { created: [], failures: [] });
  const results = await Promise.all(Array.from({ length: 4 }, () => schedule("2024-03-03T03:30Z")));
  const id = eventId("islamic-new-year", 1449);
  assert.deepEqual(results.flatMap(({ created }) => created), [id]);
  assert.deepEqual(results.flatMap(({ failures }) => failures), []);
  const saved = await event(id);
  assert.equal(saved.payload.hijriYear, 1449);
  assert.equal(saved.payload.civilDate, "2024-03-02");
  assert.equal(saved.scheduledAt, time("2024-03-03T03:30Z"));
  assert.equal(saved.expiresAt, time("2024-03-03T12:30Z"));
  assert.deepEqual(saved.payload.content, content);
  assert.deepEqual(await schedule("2024-03-11T12:30Z"), { created: [], failures: [] });
});

test("Arafah is gated by policy and Eid al-Adha follows the supplied local rollover", async () => {
  const times = {
    "2024-02-01": "2024-02-01T18:08Z", "2024-02-02": "2024-02-02T18:09Z", "2024-02-03": "2024-02-03T18:10Z",
    "2024-02-09": "2024-02-09T18:11Z", "2024-02-10": "2024-02-10T18:12Z", "2024-02-11": "2024-02-11T18:13Z",
  };
  await configure(12, { rollover: { kind: "supplied", source: "Fixture schedule", boundaries: times } });
  await assert.rejects(enable("eid-al-adha", 1, { approvalReference: "" }), { status: 400 });
  await assert.rejects(enable("arafah", 1), { status: 400 });
  await enable("arafah", 1, { datePolicy: LOCAL_ARAFAH_POLICY });
  await write({
    action: "configure-occasion", calendarId, revision: 2, occasionId: "arafah",
    reason: "Disable Arafah fixture", settings: { enabled: false },
  });
  await enable("eid-al-adha", 3);
  assert.deepEqual(await schedule("2024-02-09T18:11Z"), { created: [], failures: [] });
  assert.deepEqual(await schedule("2024-02-10T18:11:59Z"), { created: [], failures: [] });
  assert.deepEqual(await schedule("2024-02-10T18:12Z"), { created: [eventId("eid-al-adha")], failures: [] });
  assert.equal((await event(eventId("eid-al-adha"))).payload.hijriDay, 10);
  assert.equal(await event(eventId("arafah")), undefined);
  assert.equal(ISLAMIC_OCCASIONS.length, 6);
  assert.ok(ISLAMIC_OCCASIONS.every(({ content }) => content.en.title && content.en.message && content.kn.title && content.kn.message));
});
