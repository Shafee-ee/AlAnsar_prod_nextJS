import test from "node:test";
import assert from "node:assert/strict";
import {
  CALENDAR_REMINDER_ID_BASE,
  allocateCalendarNotificationIds,
  buildCalendarReminderRequests,
  deleteCalendarReminder,
  localNotificationEpoch,
  normalizeCalendarReminder,
  personalReminderTimeStatus,
  reconcileCalendarReminderSchedules,
  readCalendarReminders,
  remindersForDate,
  replaceCalendarReminderSchedules,
  upsertCalendarReminder,
  withCalendarReminderScheduleResult,
  writeCalendarReminders,
} from "../src/app/app/features/calendar/calendarReminders.js";
import { calculateRecommendedSehriCutoff } from "../src/app/app/features/prayer/sehriCutoff.js";

const memoryStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
};

test("personal reminders create, edit, coexist on one date, persist and delete locally", () => {
  const storage = memoryStorage();
  let state = { version: 1, reminders: [] };
  const first = { id: "one", type: "personal", date: "2027-01-02", title: "Nikah", time: "12:00", notes: "Bring documents", timeZone: "Asia/Kolkata", notificationIds: [CALENDAR_REMINDER_ID_BASE], createdAt: 1 };
  const second = { ...first, id: "two", title: "Quran recitation", notificationIds: [CALENDAR_REMINDER_ID_BASE + 1] };
  state = upsertCalendarReminder(state, first);
  state = upsertCalendarReminder(state, second);
  state = upsertCalendarReminder(state, { ...first, title: "Family nikah", notes: "Updated", createdAt: 1 });
  assert.equal(remindersForDate(state, "2027-01-02").length, 2);
  assert.equal(remindersForDate(state, "2027-01-02")[0].title, "Family nikah");
  assert.equal(readCalendarReminders(storage).reminders.length, 0);
  assert.equal(writeCalendarReminders(state, storage).reminders.length, 2);
  assert.equal(readCalendarReminders(storage).reminders.length, 2);
  const failedState = withCalendarReminderScheduleResult(state, "one", { warning: "failed", scheduledIds: [] });
  assert.equal(failedState.reminders.find((item) => item.id === "one").title, "Family nikah");
  assert.equal(failedState.reminders.find((item) => item.id === "one").scheduleStatus, "failed");
  assert.equal(deleteCalendarReminder(state, "one").reminders.length, 1);
  assert.equal(normalizeCalendarReminder({ ...first, date: "2027-02-30" }), null);
  const longFreeTitle = "Any reminder title ".repeat(12);
  assert.equal(normalizeCalendarReminder({ ...first, title: longFreeTitle }).title, longFreeTitle.trim());
});

test("effective Fajr minus 20 minutes produces the selected date's Sehri cutoff", () => {
  const fajr = localNotificationEpoch("2027-01-02", "05:27", "Asia/Kolkata");
  const cutoff = calculateRecommendedSehriCutoff(fajr, "Asia/Kolkata");
  assert.deepEqual(cutoff, { at: fajr - 20 * 60_000, date: "2027-01-02", time: "05:07" });
});

test("fasting options generate previous-evening, before-Sehri and both requests with date rollover", () => {
  const date = "2027-01-02";
  const eveningAt = localNotificationEpoch("2027-01-01", "20:00", "Asia/Kolkata");
  const cutoffAt = localNotificationEpoch(date, "05:07", "Asia/Kolkata");
  const base = { id: "fast", type: "fasting", date, hijri: { year: 1448, month: 7, day: 15, label: "15 Rajab" }, location: { id: "mng", name: "Mangaluru", timeZone: "Asia/Kolkata" }, cutoff: { at: cutoffAt, date, time: "05:07" }, notificationIds: [CALENDAR_REMINDER_ID_BASE + 10, CALENDAR_REMINDER_ID_BASE + 11] };
  const evening = buildCalendarReminderRequests({ ...base, notificationOption: "evening" }, eveningAt - 60_000);
  const before = buildCalendarReminderRequests({ ...base, notificationOption: "before" }, eveningAt - 60_000);
  const both = buildCalendarReminderRequests({ ...base, notificationOption: "both" }, eveningAt - 60_000);
  assert.equal(evening.length, 1);
  assert.equal(evening[0].schedule.at.getTime(), eveningAt);
  assert.match(evening[0].body, /tomorrow, 15 Rajab/);
  assert.equal(before.length, 1);
  assert.equal(before[0].schedule.at.getTime(), cutoffAt - 30 * 60_000);
  assert.equal(both.length, 2);
  assert.deepEqual(both.map((item) => item.id), base.notificationIds);
  assert.equal(buildCalendarReminderRequests({ ...base, notificationOption: "both", cutoff: null }, eveningAt - 60_000).length, 1);
});

test("notification IDs stay stable on edit and unique across reminders", () => {
  const first = { id: "a", type: "personal", date: "2027-01-02", title: "A", time: "09:00", timeZone: "Asia/Kolkata", notificationIds: [CALENDAR_REMINDER_ID_BASE + 40] };
  const second = { ...first, id: "b", notificationIds: [CALENDAR_REMINDER_ID_BASE + 41] };
  const state = { reminders: [first, second] };
  assert.deepEqual(allocateCalendarNotificationIds(state, "a", 1), first.notificationIds);
  const thirdIds = allocateCalendarNotificationIds(state, "c", 2);
  assert.equal(new Set([...first.notificationIds, ...second.notificationIds, ...thirdIds]).size, 4);
  assert.ok(thirdIds.every((id) => id >= CALENDAR_REMINDER_ID_BASE));
  assert.ok(CALENDAR_REMINDER_ID_BASE > 1_500_000_000 + 100_000 * 6);
});

test("timezone mapping and personal reminders reject elapsed local times", () => {
  const at = localNotificationEpoch("2027-01-02", "00:15", "Asia/Kolkata");
  assert.equal(new Date(at).toISOString(), "2027-01-01T18:45:00.000Z");
  assert.deepEqual(personalReminderTimeStatus("2027-01-02", "00:15", "Asia/Kolkata", at), { valid: false, at });
  assert.equal(buildCalendarReminderRequests({ id: "p", type: "personal", date: "2027-01-02", time: "00:15", title: "Read", timeZone: "Asia/Kolkata", notificationIds: [CALENDAR_REMINDER_ID_BASE + 80] }, at).length, 0);
});

function notificationPlugin(initial = [], permission = "granted") {
  const state = { pending: [...initial], permission, calls: [], limitNextBatch: null, throwNext: false };
  return {
    state,
    checkPermissions: async () => ({ display: state.permission }),
    checkExactNotificationSetting: async () => ({ exact_alarm: "granted" }),
    getPending: async () => ({ notifications: [...state.pending] }),
    cancel: async ({ notifications }) => {
      state.calls.push(["cancel", notifications.map(({ id }) => id)]);
      const ids = new Set(notifications.map(({ id }) => Number(id)));
      state.pending = state.pending.filter(({ id }) => !ids.has(Number(id)));
    },
    schedule: async ({ notifications }) => {
      state.calls.push(["schedule", notifications.map(({ id }) => id)]);
      if (state.throwNext) { state.throwNext = false; throw new Error("native schedule failure"); }
      const scheduled = state.limitNextBatch == null ? notifications : notifications.slice(0, state.limitNextBatch);
      state.limitNextBatch = null;
      for (const notification of scheduled) {
        const index = state.pending.findIndex(({ id }) => Number(id) === Number(notification.id));
        if (index < 0) state.pending.push(notification);
        else state.pending[index] = notification;
      }
      return { notifications: scheduled };
    },
  };
}

test("scheduling failure reports failure and clears an obsolete edited notification ID", async () => {
  const now = Date.UTC(2027, 0, 1);
  const id = CALENDAR_REMINDER_ID_BASE + 100;
  const previous = { id, title: "Old title", body: "Old", schedule: { at: new Date(now + 60_000) }, extra: { alansarKind: "calendar-reminder", reminderId: "p" } };
  const plugin = notificationPlugin([previous]);
  plugin.state.throwNext = true;
  const next = { ...previous, title: "New title", body: "New", schedule: { at: new Date(now + 120_000) } };
  const result = await replaceCalendarReminderSchedules(plugin, { previousIds: [id], notifications: [next], now });
  assert.equal(result.warning, "failed");
  assert.deepEqual(plugin.state.pending, []);
  assert.deepEqual(plugin.state.calls, [["schedule", [id]], ["cancel", [id]]]);
});

test("partial Both scheduling retries only the missing stable ID without duplicating success", async () => {
  const now = Date.UTC(2027, 0, 1, 12);
  const date = "2027-01-02";
  const eveningAt = localNotificationEpoch("2027-01-01", "20:00", "Asia/Kolkata");
  const cutoffAt = localNotificationEpoch(date, "05:07", "Asia/Kolkata");
  const reminder = { id: "both", type: "fasting", date, hijri: { year: 1448, month: 7, day: 15, label: "15 Rajab" }, location: { id: "mng", name: "Mangaluru", timeZone: "Asia/Kolkata" }, cutoff: { at: cutoffAt, date, time: "05:07" }, notificationOption: "both", notificationIds: [CALENDAR_REMINDER_ID_BASE + 200, CALENDAR_REMINDER_ID_BASE + 201] };
  const notifications = buildCalendarReminderRequests(reminder, now);
  const plugin = notificationPlugin();
  plugin.state.limitNextBatch = 1;
  const partial = await replaceCalendarReminderSchedules(plugin, { notifications, now });
  assert.equal(partial.warning, "partial");
  assert.deepEqual(partial.scheduledIds, [reminder.notificationIds[0]]);
  const retried = await replaceCalendarReminderSchedules(plugin, { previousIds: reminder.notificationIds, notifications, now });
  assert.equal(retried.warning, null);
  assert.deepEqual(retried.scheduledIds, reminder.notificationIds);
  assert.equal(plugin.state.pending.length, 2);
  assert.deepEqual(plugin.state.calls.map(([kind, ids]) => [kind, ids]), [["schedule", reminder.notificationIds], ["schedule", [reminder.notificationIds[1]]]]);
  assert.ok(eveningAt > now);
});

test("permission recovery reconciles saved future reminders and ignores expired times", async () => {
  const now = Date.UTC(2027, 0, 1, 12);
  const futureAt = localNotificationEpoch("2027-01-02", "09:00", "Asia/Kolkata");
  const id = CALENDAR_REMINDER_ID_BASE + 300;
  const saved = { id: "saved", type: "personal", date: "2027-01-02", title: "Visit", time: "09:00", timeZone: "Asia/Kolkata", notificationIds: [id] };
  const plugin = notificationPlugin([], "denied");
  const denied = await reconcileCalendarReminderSchedules(plugin, { reminders: [saved], now });
  assert.equal(denied[0].warning, "permission-denied");
  assert.equal(plugin.state.pending.length, 0);
  plugin.state.permission = "granted";
  const recovered = await reconcileCalendarReminderSchedules(plugin, { reminders: [saved], now });
  assert.equal(recovered[0].warning, null);
  assert.deepEqual(recovered[0].scheduledIds, [id]);
  assert.equal(plugin.state.pending[0].schedule.at.getTime(), futureAt);
  const expired = await replaceCalendarReminderSchedules(plugin, { previousIds: [id], notifications: [{ ...plugin.state.pending[0], schedule: { at: new Date(now - 1) } }], now });
  assert.equal(expired.warning, "no-future-times");
  assert.equal(plugin.state.pending.length, 0);
});

test("deletion cancels only calendar-owned IDs and leaves prayer notifications untouched", async () => {
  const now = Date.UTC(2027, 0, 1);
  const calendarId = CALENDAR_REMINDER_ID_BASE + 400;
  const prayerId = 200;
  const calendar = { id: calendarId, title: "Old", schedule: { at: new Date(now + 60_000) }, extra: { alansarKind: "calendar-reminder", reminderId: "delete-me" } };
  const prayer = { id: prayerId, title: "Fajr", schedule: { at: new Date(now + 60_000) }, extra: { alansarKind: "prayer-reminder" } };
  const plugin = notificationPlugin([calendar, prayer]);
  const result = await replaceCalendarReminderSchedules(plugin, { previousIds: [calendarId, prayerId], notifications: [], now });
  assert.equal(result.warning, "no-future-times");
  assert.deepEqual(plugin.state.pending, [prayer]);
});
