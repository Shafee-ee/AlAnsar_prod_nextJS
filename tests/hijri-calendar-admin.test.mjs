import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { listHijriCalendars, listHijriHistory, writeHijriCalendar } from "../src/lib/hijriCalendarAdmin.js";

import { calendarId, configuration, fixtureStore } from "./fixtures/hijri-calendar-admin.mjs";

const confirm = { action: "confirm", calendarId, revision: 1, month: "1448-12" };
const write = (db, input, time, uid = "fixture-superadmin") =>
  writeHijriCalendar(db, input, uid, () => Date.parse(time));
const overview = (db, time) => listHijriCalendars(db, Date.parse(time));

test("reports setup required without seeding and derives reminder, default and reset", async () => {
  const db = fixtureStore();
  assert.deepEqual(await overview(db, "2024-02-01"), { authorities: [], cities: [] });
  await write(db, configuration, "2024-02-01");
  const current = async (time) => (await overview(db, time)).authorities[0].current;
  const day28 = await current("2024-02-28");
  assert.equal(day28.hijriDay, 28);
  assert.equal(day28.reminders.day29.due, false);
  await assert.rejects(write(db, confirm, "2024-02-28"), { status: 409 });
  const day29 = await current("2024-02-29");
  assert.equal(day29.reminders.day29.key, `${calendarId}:1448-12:day-29`);
  assert.equal(day29.reminders.day29.due, true);
  await assert.rejects(write(db, confirm, "2024-03-01T00:00:00.001Z"), { status: 409 });
  assert.equal((await current("2024-03-01")).month.decisionStatus, "defaulted");
  const next = await current("2024-03-02");
  assert.equal(next.month.id, `${calendarId}:1449-01`);
  assert.equal(next.month.decisionStatus, "pending");
});

test("commits a single confirmation at the closing boundary and records a reason-required withdrawal", async () => {
  const db = fixtureStore();
  await write(db, configuration, "2024-02-01");
  const results = await Promise.allSettled([
    write(db, confirm, "2024-03-01", "fixture-admin"),
    write(db, confirm, "2024-03-01", "another-admin"),
  ]);
  const eventId = `${calendarId}:1448-12:confirmed`;
  assert.deepEqual(results[0], { status: "fulfilled", value: { success: true, eventId } });
  assert.equal(results[1].reason.status, 409);
  await assert.rejects(write(db, { ...confirm, revision: 2 }, "2024-03-01"), { status: 409 });
  let { events } = await listHijriHistory(db, calendarId, null);
  assert.equal(events[0].active, true);
  assert.equal(events[0].eventId, eventId);
  assert.equal(events[0].uid, "fixture-admin");
  const current = async (time) => (await overview(db, time)).authorities[0].current;
  assert.equal((await current("2024-03-01")).month.startConfirmation.key, eventId);
  assert.equal((await current("2024-03-01")).month.decisionStatus, "pending");
  const correction = { ...confirm, action: "correct", revision: 2 };
  await assert.rejects(write(db, { ...correction, reason: " " }, "2024-03-01T12:00Z"), { status: 400 });
  await write(db, { ...correction, reason: "Authority withdrew its declaration" }, "2024-03-01T12:00Z");
  assert.equal((await current("2024-03-01T12:00Z")).hijriDay, 30);
  ({ events } = await listHijriHistory(db, calendarId, null));
  assert.equal(events[0].type, "correction");
  assert.equal(events[0].reason, "Authority withdrew its declaration");
  assert.equal(events[0].previous.confirmedBy, "fixture-admin");
  assert.equal(events[1].active, false);
});

test("records city remapping in both histories and rejects a stale mapping revision", async () => {
  const db = fixtureStore();
  await write(db, configuration, "2024-02-01");
  await write(db, { ...configuration, calendarId: "second-authority" }, "2024-02-01");
  const mapping = { action: "map-city", cityId: "fixture-city", cityName: "Fixture City", calendarId, revision: 0, reason: "Verified mapping" };
  await write(db, mapping, "2024-02-02");
  await assert.rejects(write(db, { ...mapping, calendarId: "second-authority" }, "2024-02-03"), { status: 409 });
  await write(db, { ...mapping, calendarId: "second-authority", revision: 1 }, "2024-02-03");
  assert.deepEqual((await overview(db, "2024-02-03")).cities, [
    { id: "fixture-city", name: "Fixture City", calendarId: "second-authority", revision: 2 },
  ]);
  for (const id of [calendarId, "second-authority"]) {
    const { events } = await listHijriHistory(db, id, null);
    assert.equal(events[0].previous.calendarId, calendarId);
    assert.equal(events[0].next.calendarId, "second-authority");
  }
});

test("requires verified supplied boundaries and exposes setup required when coverage expires", async () => {
  const db = fixtureStore();
  const rollover = {
    kind: "supplied", source: "Verified fixture table",
    boundaries: { "2024-02-01": "2024-02-01T18:15Z", "2024-02-02": "2024-02-02T18:16Z" },
  };
  await assert.rejects(write(db, { ...configuration, rollover: { ...rollover, boundaries: { "2024-02-01": "2024-02-02T18:15Z" } } },
    "2024-02-01T19:00Z"), { status: 400 });
  await write(db, { ...configuration, rollover }, "2024-02-01T19:00Z");
  assert.equal((await overview(db, "2024-02-01T19:00Z")).authorities[0].current.hijriDay, 1);
  const { current, setupIssue } = (await overview(db, "2024-02-02T19:00Z")).authorities[0];
  assert.equal(current, null);
  assert.match(setupIssue, /No valid rollover boundary/);
});

test("rejects a historical change that invalidates a later sighting without altering the audit", async () => {
  const db = fixtureStore();
  await write(db, configuration, "2024-02-01");
  await write(db, confirm, "2024-02-29T18:00Z");
  await write(db, { ...confirm, month: "1449-01", revision: 2 }, "2024-03-29T18:00Z");
  await assert.rejects(write(db, { ...confirm, action: "correct", revision: 3, reason: "Change first sighting" },
    "2024-04-01"), { status: 409 });
  await assert.rejects(write(db, { ...configuration, revision: 3, anchor: { ...configuration.anchor, civilDate: "2024-02-02" } },
    "2024-04-01"), { status: 422 });
  const { events } = await listHijriHistory(db, calendarId, null);
  assert.equal(events.length, 3);
  assert.equal(events.filter((event) => event.active).length, 2);
});

test("the authenticated route enforces admin and superadmin permissions", async (t) => {
  const db = fixtureStore();
  const state = Symbol.for("hijri-admin-route-fixture");
  const collection = db.collection;
  db.collection = (name) => {
    if (name === "admins") return { doc: () => ({ get: async () => ({ exists: false }) }) };
    if (name === "users") return { doc: (uid) => ({ get: async () => ({
      exists: true,
      data: () => ({
        role: uid === "fixture-superadmin" ? "superadmin" : uid === "fixture-user" ? "user" : "admin",
        status: uid === "fixture-inactive" ? "disabled" : "active",
      }),
    }) }) };
    return collection(name);
  };
  globalThis[state] = db;
  const fixtureModule = (source) => ({
    url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true,
  });
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "@/lib/firebaseAdmin") {
        return fixtureModule('export const adminDB = globalThis[Symbol.for("hijri-admin-route-fixture")]');
      }
      if (specifier === "firebase-admin/auth") {
        return fixtureModule("export const getAuth = () => ({ verifyIdToken: async (uid) => ({ uid, auth_time: 1 }) }); // Hijri");
      }
      if (specifier === "@/lib/authorization") {
        return next(new URL("../src/lib/authorization.js?hijri-admin-fixture", import.meta.url).href, context);
      }
      if (specifier.startsWith("@/lib/")) {
        return next(new URL(`../src/${specifier.slice(2)}.js`, import.meta.url).href, context);
      }
      return next(specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    delete globalThis[state];
  });
  const route = await import("../src/app/api/admin/hijri-calendars/route.js");
  t.mock.method(Date, "now", () => Date.parse("2024-02-29T18:00Z"));
  const call = (uid, body, query = "") => route[body ? "POST" : "GET"](new Request(`http://fixture.invalid/api${query}`, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers: uid && { Authorization: `Bearer ${uid}` },
  }));
  assert.equal((await call()).status, 401);
  for (const uid of ["fixture-user", "fixture-inactive"]) {
    assert.equal((await call(uid)).status, 403);
    assert.equal((await call(uid, confirm)).status, 403);
  }
  assert.equal((await call("fixture-admin", configuration)).status, 403);
  assert.equal((await call("fixture-admin", { action: "map-city" })).status, 403);
  assert.equal((await call("fixture-superadmin", configuration)).status, 200);
  assert.equal((await (await call("fixture-admin")).json()).canConfigure, false);
  assert.equal((await (await call("fixture-superadmin")).json()).canConfigure, true);
  assert.equal((await call("fixture-admin", { ...confirm, confirmedBy: "spoofed" })).status, 200);
  const history = await (await call("fixture-admin", undefined, `?history=${calendarId}`)).json();
  assert.equal(history.events.find((event) => event.type === "confirmation").next.confirmedBy, "fixture-admin");
  assert.equal((await call("fixture-admin", { ...confirm, action: "correct" })).status, 403);
  const configureOccasion = {
    action: "configure-occasion", calendarId, revision: 2, occasionId: "ashura", reason: "Fixture approval",
    settings: { enabled: true, schedule: { kind: "rollover" }, approvalReference: "Fixture review" },
  };
  assert.equal((await call("fixture-admin", configureOccasion)).status, 403);
  assert.equal((await call("fixture-superadmin", configureOccasion)).status, 200);
  assert.equal((await call("fixture-superadmin", configureOccasion)).status, 409);
  const adminView = await (await call("fixture-superadmin")).json();
  assert.ok(adminView.occasionRegistry.some(({ id }) => id === "ashura"));
  assert.equal(adminView.authorities[0].calendar.occasions.ashura.content.en.title, "Ashura");
});

test("initial setup generates an ID and audits the authority and city in one transaction", async () => {
  const db = fixtureStore();
  const { calendarId: unusedId, reason: unusedReason, ...initial } = configuration;
  assert.ok(unusedId && unusedReason);
  const payload = { ...initial, initialCity: { id: "geonames-1263780", name: "Mangaluru" },
    anchor: { ...initial.anchor, hijriMonth: 6 } };
  const results = await Promise.allSettled([
    write(db, payload, "2024-02-03"),
    write(db, { ...payload, authorityName: "Another authority" }, "2024-02-03"),
  ]);
  const generated = results.find((entry) => entry.status === "fulfilled").value.calendarId;
  assert.match(generated, /^[a-f0-9-]{36}$/);
  assert.equal(results.find((entry) => entry.status === "rejected").reason.status, 409);
  const data = await overview(db, "2024-02-03");
  assert.equal(data.authorities.length, 1);
  assert.equal(data.authorities[0].calendar.anchor.hijriMonth, 6);
  assert.equal(data.cities[0].calendarId, generated);
  const { events } = await listHijriHistory(db, generated, null);
  assert.deepEqual(events.map(({ type }) => type).sort(), ["city-mapping", "configuration"]);
  for (const event of events) {
    assert.equal(event.uid, "fixture-superadmin");
    assert.match(event.reason, /Initial calendar setup/);
  }
  assert.equal(events.find(({ type }) => type === "configuration").next.anchor.source, initial.anchor.source);
});

test("administrative overview reports the authority-local day-29 opening before the window", async () => {
  const db = fixtureStore();
  await write(db, {
    ...configuration, timeZone: "Asia/Kolkata", rollover: { kind: "fixed", time: "00:00" },
    anchor: { hijriYear: 1448, hijriMonth: 6, civilDate: "2026-11-11", source: "Verified test fixture" },
  }, "2026-11-11T00:00Z");
  const { authorities: [{ current }] } = await overview(db, "2026-12-06T10:30Z");
  assert.equal(current.hijriDay, 26);
  assert.equal(current.reminders.day29.due, false);
  assert.equal(current.reminders.day29.civilDate, "2026-12-09");
  assert.equal(new Date(current.reminders.day29.opensAt).toISOString(), "2026-12-08T18:30:00.000Z");
  assert.equal((await overview(db, "2026-12-10T18:30Z")).authorities[0].current.hijriDay, 1);
  await write(db, { ...confirm, month: "1448-06" }, "2026-12-09T10:30Z");
  assert.equal((await overview(db, "2026-12-09T18:30Z")).authorities[0].current.hijriDay, 1);
});
