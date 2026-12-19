import test from "node:test";
import assert from "node:assert/strict";
import {
  PRAYER_REMINDER_PRAYERS,
  PRAYER_REMINDER_STORAGE_KEY,
  buildPrayerReminderRequests,
  defaultPrayerReminderPreferences,
  normalizePrayerReminderPreferences,
  readPrayerReminderPreferences,
  setPrayerReminderMode,
} from "../src/app/app/features/prayer/prayerReminderPreferences.js";
import { cancelOwnedPrayerReminders, replacePrayerReminderSchedules } from "../src/app/app/features/prayer/prayerReminderScheduler.js";

const day = (offset) => new Date(Date.UTC(2027, 2, 12 + offset)).toISOString().slice(0, 10);
function makeRecords(now) {
  return Object.fromEntries(Array.from({ length: 7 }, (_, dayIndex) => {
    const date = day(dayIndex);
    const occurrenceEpochs = Object.fromEntries(PRAYER_REMINDER_PRAYERS.map((prayer, index) => [prayer, now + (dayIndex * 24 + index + 1) * 60 * 60 * 1000]));
    const occurrenceDates = Object.fromEntries(PRAYER_REMINDER_PRAYERS.map((prayer) => [prayer, date]));
    return [date, { date, timeZone: "Asia/Kolkata", occurrenceEpochs, occurrenceDates }];
  }));
}

test("reminder preferences default to off, remain local, and validate modes independently", () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.deepEqual(defaultPrayerReminderPreferences().prayers, Object.fromEntries(PRAYER_REMINDER_PRAYERS.map((prayer) => [prayer, "off"])));
  setPrayerReminderMode("Fajr", "chime", storage);
  setPrayerReminderMode("Isha", "silent", storage);
  assert.equal(map.has(PRAYER_REMINDER_STORAGE_KEY), true);
  assert.equal(readPrayerReminderPreferences(storage).prayers.Fajr, "chime");
  assert.equal(readPrayerReminderPreferences(storage).prayers.Isha, "silent");
  assert.equal(readPrayerReminderPreferences(storage).prayers.Dhuhr, "off");
  assert.equal(normalizePrayerReminderPreferences({ version: 99, prayers: { Fajr: "system" } }).prayers.Fajr, "off");
  assert.throws(() => setPrayerReminderMode("Sunrise", "chime", storage));
  assert.throws(() => setPrayerReminderMode("Asr", "azaan1", storage));
});

test("effective occurrences produce independent reminders across the bounded seven-day horizon", () => {
  const now = Date.UTC(2027, 2, 11, 0);
  const preferences = { version: 1, prayers: { Fajr: "chime", Dhuhr: "system", Asr: "silent", Maghrib: "off", Isha: "off" } };
  const result = buildPrayerReminderRequests({ records: makeRecords(now), preferences, now, language: "en" });
  assert.equal(result.length, 21);
  assert.deepEqual(new Set(result.map((entry) => entry.extra.prayer)), new Set(["Fajr", "Dhuhr", "Asr"]));
  assert.equal(result[0].channelId, "alansar-prayer-chime-v1");
  assert.equal(result[1].channelId, "default");
  assert.equal(result[2].channelId, "alansar-prayer-silent-v1");
  assert.equal(new Set(result.map((entry) => entry.id)).size, result.length);
  assert.ok(result.every((entry) => entry.schedule.at.getTime() > now && entry.extra.alansarKind === "prayer-reminder"));
});

test("past and unavailable occurrences are skipped and midnight occurrences retain their effective date", () => {
  const now = Date.UTC(2027, 2, 12, 12);
  const records = {
    [day(0)]: {
      date: day(0), timeZone: "Asia/Kolkata",
      occurrenceEpochs: { Fajr: now - 60_000, Dhuhr: now + 60_000, Asr: NaN },
      occurrenceDates: { Fajr: day(0), Dhuhr: day(0), Asr: day(0) },
    },
    [day(1)]: {
      date: day(1), timeZone: "America/New_York",
      occurrenceEpochs: { Isha: Date.UTC(2027, 2, 14, 7, 30) },
      occurrenceDates: { Isha: "2027-03-14" },
    },
  };
  const preferences = { version: 1, prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "system", Dhuhr: "system", Asr: "system", Isha: "system" } };
  const result = buildPrayerReminderRequests({ records, preferences, now, language: "kn" });
  assert.deepEqual(result.map((entry) => entry.extra.prayer), ["Dhuhr", "Isha"]);
  assert.equal(result[1].schedule.at.toISOString(), "2027-03-14T07:30:00.000Z");
  assert.equal(result[1].extra.date, "2027-03-14");
  assert.match(result[1].body, /3:30 AM/, "DST occurrence is formatted in the selected timezone");
  assert.match(result[0].title, /ದುಹರ್/);
});

test("reconcile replaces only owned reminders and applies effective offset changes without duplicate ids", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { version: 1, prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin([{ id: 1, extra: { alansarKind: "prayer-reminder" } }, { id: 9, extra: { kind: "editorial-push" } }]);
  let result = await replacePrayerReminderSchedules(plugin, { records, preferences, now, language: "en" });
  assert.equal(result.scheduled, 7);
  assert.equal(result.warning, "inexact");
  assert.equal(plugin.state.pending.some((item) => item.id === 9), true);
  const firstIds = plugin.state.scheduled.map(({ id }) => id);

  records[day(0)].occurrenceEpochs.Fajr += 5 * 60_000;
  result = await replacePrayerReminderSchedules(plugin, { records, preferences, now, language: "en" });
  assert.equal(result.scheduled, 7);
  assert.deepEqual(plugin.state.scheduled.map(({ id }) => id), firstIds);
  assert.equal(new Set(plugin.state.pending.map(({ id }) => id)).size, plugin.state.pending.length);
  assert.equal(plugin.state.scheduled.find((item) => item.extra.date === day(0)).schedule.at.getTime(), records[day(0)].occurrenceEpochs.Fajr);
  assert.equal(plugin.state.channels.filter(({ id }) => id === "alansar-prayer-chime-v1").length, 2);
});

test("permission denial cancels stale reminders without requesting or scheduling", async () => {
  const plugin = fakePlugin([{ id: 5, extra: { alansarKind: "prayer-reminder" } }, { id: 6, extra: { kind: "editorial-push" } }], "denied");
  const result = await replacePrayerReminderSchedules(plugin, { records: {}, preferences: defaultPrayerReminderPreferences(), now: Date.now() });
  assert.deepEqual(result, { scheduled: 0, warning: "permission-denied" });
  assert.equal(plugin.state.pending.length, 1);
  assert.equal(plugin.state.pending[0].id, 6);
  assert.equal(plugin.state.scheduleCalls, 0);
});

test("cancellation leaves editorial and account push notifications untouched", async () => {
  const plugin = fakePlugin([{ id: 4, extra: { alansarKind: "prayer-reminder" } }, { id: 7, extra: { deliveryId: "event-1" } }]);
  assert.equal(await cancelOwnedPrayerReminders(plugin), 1);
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), [7]);
});

function fakePlugin(pending = [], permission = "granted") {
  const state = { pending: [...pending], scheduled: [], channels: [], scheduleCalls: 0 };
  return {
    state,
    async checkPermissions() { return { display: permission }; },
    async checkExactNotificationSetting() { return { exact_alarm: "denied" }; },
    async getPending() { return { notifications: [...state.pending] }; },
    async cancel({ notifications }) { const ids = new Set(notifications.map(({ id }) => id)); state.pending = state.pending.filter(({ id }) => !ids.has(id)); },
    async createChannel(channel) { state.channels.push(channel); },
    async schedule({ notifications }) {
      state.scheduleCalls += 1;
      state.scheduled = notifications;
      state.pending.push(...notifications);
      return { notifications: notifications.map(({ id }) => ({ id })) };
    },
  };
}
