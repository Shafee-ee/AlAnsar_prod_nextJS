import test from "node:test";
import assert from "node:assert/strict";
import {
  DEVOTIONAL_REMINDER_ID_BASE,
  DEVOTIONAL_REMINDER_ID_RANGE,
  buildDevotionalRoutineEntries,
  buildDevotionalReminderRequests,
  deleteDevotionalReminder,
  devotionalReminderNotificationId,
  localDevotionalDateKey,
  normalizeDevotionalReminder,
  normalizeDevotionalReminderState,
  normalizeDevotionalRoutinePreferences,
  readDevotionalReminders,
  reconcileDevotionalReminderSchedules,
  reminderOccurrenceDates,
  setDevotionalDailyTarget,
  setDevotionalReminderEnabled,
  upsertDevotionalReminder,
  writeDevotionalReminders,
} from "../src/app/app/features/devotionals/devotionalReminders.js";
import { zonedDateTimeToEpoch } from "../src/app/app/features/prayer/prayerLogic.js";

function reminder(overrides = {}) {
  return { id: "reminder-one", contentId: "dv-one", headingEn: "Morning remembrance", headingKn: "ಬೆಳಗಿನ ಸ್ಮರಣೆ", frequency: "daily", kind: "clock", enabled: true, time: "08:00", date: "2026-12-26", weekday: 6, prayer: "Fajr", offsetMinutes: 0, createdAt: 1, ...overrides };
}

function memoryStorage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) || null, setItem: (key, value) => data.set(key, value), data };
}

function notificationPlugin(initial = [], permission = "granted") {
  const pending = new Map(initial.map((item) => [Number(item.id), item]));
  const calls = { schedules: [], cancellations: [] };
  return {
    pending, calls,
    async checkPermissions() { return { display: permission }; },
    async getPending() { return { notifications: [...pending.values()] }; },
    async schedule({ notifications }) { calls.schedules.push(notifications); for (const item of notifications) pending.set(Number(item.id), item); return { notifications }; },
    async cancel({ notifications }) { calls.cancellations.push(notifications); for (const item of notifications) pending.delete(Number(item.id)); },
  };
}

test("reminder model validates one-time, daily and weekly clock and prayer reminders", () => {
  assert.ok(normalizeDevotionalReminder(reminder({ frequency: "once", date: "2026-12-27" })));
  assert.ok(normalizeDevotionalReminder(reminder({ frequency: "weekly", weekday: 2, kind: "prayer", offsetMinutes: -30 })));
  assert.equal(normalizeDevotionalReminder(reminder({ frequency: "once", date: "2026-02-30" })), null);
  assert.equal(normalizeDevotionalReminder(reminder({ kind: "prayer", prayer: "Sunrise" })), null);
  assert.equal(normalizeDevotionalReminder(reminder({ kind: "prayer", offsetMinutes: 121 })), null);
  assert.equal(normalizeDevotionalReminder(reminder({ frequency: "weekly", weekday: 7 })), null);
});

test("local reminder persistence supports add, edit, enable, disable and delete", () => {
  const storage = memoryStorage();
  let state = upsertDevotionalReminder({ reminders: [] }, reminder());
  assert.equal(writeDevotionalReminders(state, storage).reminders.length, 1);
  assert.equal(readDevotionalReminders(storage).reminders[0].id, "reminder-one");
  state = upsertDevotionalReminder(state, reminder({ time: "09:15" }));
  assert.equal(state.reminders[0].time, "09:15");
  state = setDevotionalReminderEnabled(state, "reminder-one", false);
  assert.equal(state.reminders[0].enabled, false);
  assert.equal(deleteDevotionalReminder(state, "reminder-one").reminders.length, 0);
  assert.equal(normalizeDevotionalReminderState({ reminders: [reminder(), reminder({ time: "09:00" })] }).reminders.length, 1);
});

test("recurrence dates and clock schedules use the selected local time zone", () => {
  assert.deepEqual(reminderOccurrenceDates(reminder({ frequency: "weekly", weekday: 0 }), "2026-12-26", 9), ["2026-12-27", "2027-01-03"]);
  assert.deepEqual(reminderOccurrenceDates(reminder({ frequency: "once", date: "2026-12-25" }), "2026-12-26", 7), []);
  const now = Date.parse("2026-12-26T12:00:00Z");
  const requests = buildDevotionalReminderRequests({ reminders: [reminder({ frequency: "once", date: "2026-12-27", time: "08:00" })], now, timeZone: "America/Los_Angeles", language: "kn" });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].title, "ಬೆಳಗಿನ ಸ್ಮರಣೆ");
  assert.equal(requests[0].schedule.at.getTime(), zonedDateTimeToEpoch("2026-12-27", "08:00", "America/Los_Angeles"));
  const nextZone = buildDevotionalReminderRequests({ reminders: [reminder()], now, timeZone: "Asia/Kolkata" });
  const otherZone = buildDevotionalReminderRequests({ reminders: [reminder()], now, timeZone: "Europe/London" });
  assert.deepEqual(nextZone[0].schedule.on, { hour: 8, minute: 0 });
  assert.notEqual(nextZone[0].extra.timeZone, otherZone[0].extra.timeZone);
  assert.equal(buildDevotionalReminderRequests({ reminders: [reminder({ frequency: "weekly", weekday: 1 })], now, timeZone: "UTC" })[0].schedule.on.weekday, 2);
});

test("prayer-relative schedules use calculated prayer occurrences and signed offsets", () => {
  const now = Date.parse("2026-12-26T00:00:00Z");
  const prayerAt = Date.parse("2026-12-26T04:30:00Z");
  const requests = buildDevotionalReminderRequests({
    reminders: [reminder({ kind: "prayer", prayer: "Fajr", offsetMinutes: -15 })],
    now, timeZone: "Asia/Kolkata", prayerTimeZone: "Asia/Kolkata", horizonDays: 1,
    prayerRecords: { "2026-12-26": { occurrenceEpochs: { Fajr: prayerAt }, occurrenceDates: { Fajr: "2026-12-26" } } },
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].schedule.at.getTime(), prayerAt - 15 * 60_000);
  assert.equal(requests[0].extra.contentId, "dv-one");
});

test("stable bounded notification IDs are deterministic per reminder occurrence", () => {
  const id = devotionalReminderNotificationId("reminder-one", "2026-12-26");
  assert.equal(id, devotionalReminderNotificationId("reminder-one", "2026-12-26"));
  assert.notEqual(id, devotionalReminderNotificationId("reminder-one", "2026-12-27"));
  assert.ok(id >= DEVOTIONAL_REMINDER_ID_BASE && id < DEVOTIONAL_REMINDER_ID_BASE + DEVOTIONAL_REMINDER_ID_RANGE);
});

test("notification reconciliation is idempotent, replaces edits and cancels disabled reminders", async () => {
  const now = Date.parse("2026-12-26T00:00:00Z");
  const initial = buildDevotionalReminderRequests({ reminders: [reminder({ frequency: "once", date: "2026-12-27" })], now, timeZone: "UTC" });
  const plugin = notificationPlugin();
  let result = await reconcileDevotionalReminderSchedules(plugin, initial);
  assert.equal(result.warning, null);
  result = await reconcileDevotionalReminderSchedules(plugin, initial);
  assert.equal(plugin.calls.schedules.length, 1);
  const edited = buildDevotionalReminderRequests({ reminders: [reminder({ frequency: "once", date: "2026-12-27", time: "09:00" })], now, timeZone: "UTC" });
  await reconcileDevotionalReminderSchedules(plugin, edited);
  assert.equal(plugin.calls.schedules.length, 2);
  assert.equal(plugin.pending.size, 1);
  await reconcileDevotionalReminderSchedules(plugin, []);
  assert.equal(plugin.pending.size, 0);
  assert.equal(plugin.calls.cancellations.length, 1);
});

test("permission denial does not create schedules and unavailable prayer timing preserves its existing occurrences", async () => {
  const now = Date.parse("2026-12-26T00:00:00Z");
  const request = buildDevotionalReminderRequests({ reminders: [reminder({ frequency: "once", date: "2026-12-27" })], now, timeZone: "UTC" });
  const denied = notificationPlugin([], "denied");
  assert.equal((await reconcileDevotionalReminderSchedules(denied, request)).warning, "permission-denied");
  assert.equal(denied.pending.size, 0);

  const plugin = notificationPlugin(request);
  const future = buildDevotionalReminderRequests({ reminders: [], now, timeZone: "UTC" });
  await reconcileDevotionalReminderSchedules(plugin, future, ["reminder-one"]);
  assert.equal(plugin.pending.size, 1);
});

test("routine daily targets persist independently and may be cleared", () => {
  let preferences = setDevotionalDailyTarget({}, "dv-one", 8);
  preferences = setDevotionalDailyTarget(preferences, "dv-two", 3);
  assert.deepEqual(preferences.dailyTargetsById, { "dv-one": 8, "dv-two": 3 });
  preferences = setDevotionalDailyTarget(preferences, "dv-one", null);
  assert.deepEqual(normalizeDevotionalRoutinePreferences(preferences).dailyTargetsById, { "dv-two": 3 });
  assert.deepEqual(normalizeDevotionalRoutinePreferences({ dailyTargetsById: { nope: -2 } }).dailyTargetsById, {});
});

test("local date keys follow time-zone changes without deleting historical bucket data", () => {
  const at = new Date("2026-12-26T23:30:00Z");
  assert.equal(localDevotionalDateKey(at, "UTC"), "2026-12-26");
  assert.equal(localDevotionalDateKey(at, "Asia/Kolkata"), "2026-12-27");
});

test("My Routine includes enabled reminders and today's progress, then rolls to the next local day", () => {
  const entries = [{ contentId: "dv-one" }, { contentId: "dv-two" }, { contentId: "dv-three" }];
  const reminders = [reminder({ contentId: "dv-one" }), reminder({ id: "disabled", contentId: "dv-three", enabled: false })];
  const progressById = { "dv-two": { dailyCounts: { "2026-12-26": 4, "2026-12-25": 11 } } };
  const dailyTargetsById = { "dv-three": 5 };
  const today = buildDevotionalRoutineEntries({ entries, reminders, progressById, dailyTargetsById, todayKey: "2026-12-26" });
  assert.deepEqual(today.map(({ contentId }) => contentId), ["dv-one", "dv-two", "dv-three"]);
  const tomorrow = buildDevotionalRoutineEntries({ entries, reminders, progressById, dailyTargetsById, todayKey: "2026-12-27" });
  assert.deepEqual(tomorrow.map(({ contentId }) => contentId), ["dv-one", "dv-three"]);
  assert.equal(progressById["dv-two"].dailyCounts["2026-12-25"], 11);
});
