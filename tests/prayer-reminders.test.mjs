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
  setPrayerReminderSound,
} from "../src/app/app/features/prayer/prayerReminderPreferences.js";
import { cancelObsoletePrayerReminders, cancelOwnedPrayerReminders, createPrayerReminderMutationQueue, replacePrayerReminderSchedules } from "../src/app/app/features/prayer/prayerReminderScheduler.js";
import { refreshPrayerReminderSchedules, resolvePrayerReminderTimingRecords } from "../src/app/app/features/prayer/prayerReminderRefresh.js";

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

test("sound selection migrates old preferences without enabling prayers and accepts an explicit Azaan choice", () => {
  const map = new Map([[PRAYER_REMINDER_STORAGE_KEY, JSON.stringify({ version: 1, prayers: { Fajr: "chime", Dhuhr: "off", Asr: "silent", Maghrib: "system", Isha: "off" } })]]);
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  const migrated = readPrayerReminderPreferences(storage);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.selectedSound, "gentle");
  assert.deepEqual(migrated.prayers, { Fajr: "chime", Dhuhr: "off", Asr: "silent", Maghrib: "system", Isha: "off" });
  setPrayerReminderSound("traditional", storage);
  assert.equal(readPrayerReminderPreferences(storage).selectedSound, "traditional");
  assert.equal(readPrayerReminderPreferences(storage).prayers.Dhuhr, "off");
  setPrayerReminderSound("azaan", storage);
  assert.equal(readPrayerReminderPreferences(storage).selectedSound, "azaan");
  assert.equal(readPrayerReminderPreferences(storage).prayers.Fajr, "chime", "selecting Azaan preserves individual prayer modes");
});

test("effective occurrences produce independent reminders across the bounded seven-day horizon", () => {
  const now = Date.UTC(2027, 2, 11, 0);
  const preferences = { version: 1, prayers: { Fajr: "chime", Dhuhr: "system", Asr: "silent", Maghrib: "off", Isha: "off" } };
  const result = buildPrayerReminderRequests({ records: makeRecords(now), preferences, now, language: "en" });
  assert.equal(result.length, 21);
  assert.deepEqual(new Set(result.map((entry) => entry.extra.prayer)), new Set(["Fajr", "Dhuhr", "Asr"]));
  assert.equal(result[0].channelId, "alansar-prayer-gentle-v2");
  assert.equal(result[1].channelId, "default");
  assert.equal(result[2].channelId, "alansar-prayer-silent-v2");
  assert.equal(new Set(result.map((entry) => entry.id)).size, result.length);
  assert.ok(result.every((entry) => entry.schedule.at.getTime() > now && entry.extra.alansarKind === "prayer-reminder"));
});

test("selected sounds map to immutable Android channels and supported iOS bundle sounds", () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const gentle = buildPrayerReminderRequests({ records, preferences, now, platform: "android" })[0];
  assert.equal(gentle.channelId, "alansar-prayer-gentle-v2");
  preferences.selectedSound = "traditional";
  const traditional = buildPrayerReminderRequests({ records, preferences, now, platform: "android" })[0];
  assert.equal(traditional.channelId, "alansar-prayer-traditional-v1");
  assert.equal(traditional.id, gentle.id, "sound changes reuse stable prayer/date ids");
  preferences.selectedSound = "azaan";
  const azaan = buildPrayerReminderRequests({ records, preferences, now, platform: "android" })[0];
  assert.equal(azaan.channelId, "alansar-prayer-azaan-v1", "Azaan gets a fresh immutable channel ID");
  assert.equal(azaan.id, gentle.id, "Azaan changes preserve stable prayer/date IDs");
  assert.equal(buildPrayerReminderRequests({ records, preferences, now, platform: "ios" })[0].sound, "prayer-azaan.caf");
  preferences.selectedSound = "silent";
  assert.equal(buildPrayerReminderRequests({ records, preferences, now, platform: "android" })[0].channelId, "alansar-prayer-silent-v2");
  preferences.selectedSound = "gentle";
  assert.equal(buildPrayerReminderRequests({ records, preferences, now, platform: "ios" })[0].sound, "prayer-gentle-chime.wav");
  preferences.selectedSound = "traditional";
  assert.equal(buildPrayerReminderRequests({ records, preferences, now, platform: "ios" })[0].sound, "prayer-traditional-chime.wav");
  preferences.selectedSound = "silent";
  assert.equal("sound" in buildPrayerReminderRequests({ records, preferences, now, platform: "ios" })[0], false, "omitting sound produces a silent iOS notification");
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
  assert.equal(plugin.state.scheduleBatches[0].length, 7);
  assert.equal(plugin.state.cancelCalls, 1, "only the unrelated stale prayer id is canceled");

  records[day(0)].occurrenceEpochs.Fajr += 5 * 60_000;
  result = await replacePrayerReminderSchedules(plugin, { records, preferences, now, language: "en" });
  assert.equal(result.scheduled, 7);
  assert.deepEqual(plugin.state.pending.filter(({ extra }) => extra?.alansarKind === "prayer-reminder").map(({ id }) => id), firstIds);
  assert.equal(new Set(plugin.state.pending.map(({ id }) => id)).size, plugin.state.pending.length);
  assert.equal(plugin.state.pending.find((item) => item.extra?.date === day(0)).schedule.at.getTime(), records[day(0)].occurrenceEpochs.Fajr);
  assert.equal(plugin.state.channels.filter(({ id }) => id === "alansar-prayer-gentle-v2").length, 2);
  assert.equal(plugin.state.scheduleBatches[1].length, 1, "only the changed stable ID is rescheduled");
  assert.equal(plugin.state.cancelCalls, 1, "unchanged reminders are not canceled");
});

test("changing sound replaces pending prayer reminders without duplicate ids", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin();
  await replacePrayerReminderSchedules(plugin, { records, preferences, now, language: "en" });
  const idsBefore = plugin.state.pending.map(({ id }) => id);
  preferences.selectedSound = "azaan";
  await replacePrayerReminderSchedules(plugin, { records, preferences, now, language: "en" });
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), idsBefore);
  assert.equal(new Set(plugin.state.pending.map(({ id }) => id)).size, idsBefore.length);
  assert.ok(plugin.state.pending.every(({ channelId }) => channelId === "alansar-prayer-azaan-v1"));
  assert.ok(plugin.state.channels.some(({ id, sound }) => id === "alansar-prayer-azaan-v1" && sound === "azaan_29s"));
});

test("notification permission denial preserves current and unrelated schedules", async () => {
  const plugin = fakePlugin([{ id: 5, extra: { alansarKind: "prayer-reminder" } }, { id: 6, extra: { kind: "editorial-push" } }], "denied");
  const result = await replacePrayerReminderSchedules(plugin, { records: {}, preferences: defaultPrayerReminderPreferences(), now: Date.now() });
  assert.deepEqual(result, { scheduled: 0, warning: "permission-denied" });
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), [5, 6]);
  assert.equal(plugin.state.scheduleCalls, 0);
});

test("timing refresh errors and missing cache preserve the existing valid schedule", async () => {
  const now = Date.UTC(2027, 2, 11);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const records = makeRecords(now);
  const plugin = fakePlugin();
  await replacePrayerReminderSchedules(plugin, { records, preferences, now, timingConfigKey: "config-a" });
  const prior = plugin.state.pending.map((notification) => ({ ...notification }));
  let reconcileCalls = 0;
  const failed = await refreshPrayerReminderSchedules({
    dates: Object.keys(records), preferences, timingConfigKey: "config-a", now, language: "en",
    fetchTiming: async (date) => { if (date === day(2)) throw new Error("No cache and source offline"); return records[date]; },
    cancelAll: () => cancelOwnedPrayerReminders(plugin),
    prune: (next, options) => cancelObsoletePrayerReminders(plugin, next, options),
    reconcile: async () => { reconcileCalls += 1; throw new Error("Must not replace on incomplete timing data"); },
  });
  assert.equal(failed.warning, "timing-unavailable");
  assert.equal(failed.failures[0].date, day(2));
  assert.equal(reconcileCalls, 0);
  assert.deepEqual(plugin.state.pending, prior);
  assert.equal(plugin.state.cancelCalls, 0);
});

test("a timing configuration change removes obsolete legacy prayer schedules after fetch failure", async () => {
  const now = Date.UTC(2027, 2, 11);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin([
    { id: 31, extra: { alansarKind: "prayer-reminder", prayer: "Fajr", mode: "chime", date: day(0), timingConfigKey: "config-a" } },
    { id: 32, extra: { alansarKind: "prayer-reminder", prayer: "Fajr", mode: "chime", date: day(1) } },
    { id: 33, extra: { kind: "calendar-reminder" } },
  ]);
  const result = await refreshPrayerReminderSchedules({
    dates: [day(0)], preferences, timingConfigKey: "config-b", lastSuccessfulTimingConfigKey: "config-a", now, language: "en",
    fetchTiming: async () => { throw new Error("Timing unavailable"); },
    cancelAll: () => cancelOwnedPrayerReminders(plugin),
    prune: (next, options) => cancelObsoletePrayerReminders(plugin, next, options),
    reconcile: async () => { throw new Error("Must not schedule without timings"); },
  });
  assert.equal(result.warning, "timing-unavailable");
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), [33]);
});

test("cached records are accepted; invalid or missing timing records block replacement", async () => {
  const now = Date.UTC(2027, 2, 11);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const dates = Array.from({ length: 7 }, (_, index) => day(index));
  const records = makeRecords(now);
  const cached = await resolvePrayerReminderTimingRecords({ dates, preferences, fetchTiming: async (date) => records[date] });
  assert.equal(cached.ok, true);
  const missing = await resolvePrayerReminderTimingRecords({ dates, preferences, fetchTiming: async (date) => { if (date === day(0)) return null; return records[date]; } });
  assert.equal(missing.ok, false);
  assert.equal(missing.failures[0].reason, "invalid-timing-record");
  const malformed = { ...records[day(1)], timeZone: "Not/A_Timezone" };
  const invalid = await resolvePrayerReminderTimingRecords({ dates, preferences, fetchTiming: async (date) => date === day(1) ? malformed : records[date] });
  assert.equal(invalid.ok, false);
});

test("channel creation failure leaves existing notifications untouched", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin([{ id: 77, extra: { alansarKind: "prayer-reminder", prayer: "Fajr", mode: "chime", selectedSound: "gentle", date: day(0), timeZone: "Asia/Kolkata" }, title: "Existing", body: "Old", schedule: { at: new Date(now + 60_000) } }]);
  const before = [...plugin.state.pending];
  plugin.state.failChannelOnce = true;
  const result = await replacePrayerReminderSchedules(plugin, { records, preferences, now, timingConfigKey: "config-a" });
  assert.equal(result.warning, "schedule-failed-preserved");
  assert.deepEqual(plugin.state.pending, before);
  assert.equal(plugin.state.scheduleCalls, 0);
  assert.equal(plugin.state.cancelCalls, 0);
});

test("partial scheduling failure restores the previous set and cancels newly created app reminders", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin();
  await replacePrayerReminderSchedules(plugin, { records, preferences, now, timingConfigKey: "config-a" });
  const prior = plugin.state.pending.map((notification) => ({ ...notification }));
  records[day(0)].occurrenceEpochs.Fajr += 60_000;
  plugin.state.failScheduleOnce = { after: 1, throw: true };
  const result = await replacePrayerReminderSchedules(plugin, { records, preferences, now, timingConfigKey: "config-a" });
  assert.equal(result.warning, "schedule-failed-preserved-inexact");
  assert.deepEqual(plugin.state.pending, prior);
  assert.equal(new Set(plugin.state.pending.map(({ id }) => id)).size, prior.length);
  assert.equal(plugin.state.pending.some(({ extra }) => extra?.kind === "calendar-reminder"), false);
});

test("explicitly disabling all prayer reminders cancels only prayer-owned notifications", async () => {
  const plugin = fakePlugin([
    { id: 5, extra: { alansarKind: "prayer-reminder", prayer: "Fajr", mode: "chime", selectedSound: "gentle" } },
    { id: 6, extra: { alansarKind: "calendar-reminder" } },
    { id: 7, extra: { deliveryId: "push-1" } },
  ]);
  const result = await refreshPrayerReminderSchedules({
    dates: [], preferences: defaultPrayerReminderPreferences(), now: Date.now(), language: "en", timingConfigKey: "config-a",
    fetchTiming: async () => { throw new Error("not called while disabled"); },
    cancelAll: () => cancelOwnedPrayerReminders(plugin),
    prune: (next, options) => cancelObsoletePrayerReminders(plugin, next, options),
    reconcile: async () => { throw new Error("not called while disabled"); },
  });
  assert.equal(result.warning, "disabled");
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), [6, 7]);
});

test("turning one prayer Off removes only that prayer while preserving other channels", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime", Dhuhr: "system" } };
  const plugin = fakePlugin();
  await replacePrayerReminderSchedules(plugin, { records, preferences, now, timingConfigKey: "config-a" });
  preferences.prayers.Fajr = "off";
  const result = await refreshPrayerReminderSchedules({
    dates: Object.keys(records), preferences, timingConfigKey: "config-a", now, language: "en",
    fetchTiming: async (date) => records[date],
    cancelAll: () => cancelOwnedPrayerReminders(plugin),
    prune: (next, options) => cancelObsoletePrayerReminders(plugin, next, options),
    reconcile: (request) => replacePrayerReminderSchedules(plugin, request),
  });
  assert.equal(result.scheduled, 7);
  assert.equal(plugin.state.pending.filter(({ extra }) => extra?.alansarKind === "prayer-reminder" && extra.prayer === "Fajr").length, 0);
  assert.equal(plugin.state.pending.filter(({ extra }) => extra?.alansarKind === "prayer-reminder" && extra.prayer === "Dhuhr").length, 7);
});

test("repeated concurrent refreshes serialize and do not duplicate or reschedule unchanged notifications", async () => {
  const now = Date.UTC(2027, 2, 11);
  const records = makeRecords(now);
  const preferences = { ...defaultPrayerReminderPreferences(), prayers: { ...defaultPrayerReminderPreferences().prayers, Fajr: "chime" } };
  const plugin = fakePlugin();
  const queue = createPrayerReminderMutationQueue(plugin);
  const [first, second, third] = await Promise.all(Array.from({ length: 3 }, () => queue.reconcile({ records, preferences, now, language: "en", timingConfigKey: "config-a" })));
  assert.ok([first, second, third].every(({ warning }) => warning === "inexact"));
  assert.equal(plugin.state.maxConcurrentSchedules, 1);
  assert.equal(plugin.state.scheduleCalls, 1);
  assert.equal(plugin.state.pending.length, 7);
  assert.equal(new Set(plugin.state.pending.map(({ id }) => id)).size, 7);
});

test("cancellation leaves editorial and account push notifications untouched", async () => {
  const plugin = fakePlugin([{ id: 4, extra: { alansarKind: "prayer-reminder" } }, { id: 7, extra: { deliveryId: "event-1" } }]);
  assert.equal(await cancelOwnedPrayerReminders(plugin), 1);
  assert.deepEqual(plugin.state.pending.map(({ id }) => id), [7]);
});

function fakePlugin(pending = [], permission = "granted") {
  const state = { pending: [...pending], scheduled: [], scheduleBatches: [], channels: [], scheduleCalls: 0, cancelCalls: 0, activeSchedules: 0, maxConcurrentSchedules: 0, failChannelOnce: false, failScheduleOnce: null };
  return {
    state,
    async checkPermissions() { return { display: permission }; },
    async checkExactNotificationSetting() { return { exact_alarm: "denied" }; },
    async getPending() { return { notifications: [...state.pending] }; },
    async cancel({ notifications }) { state.cancelCalls += 1; const ids = new Set(notifications.map(({ id }) => Number(id))); state.pending = state.pending.filter(({ id }) => !ids.has(Number(id))); },
    async createChannel(channel) { if (state.failChannelOnce) { state.failChannelOnce = false; throw new Error("channel error"); } state.channels.push(channel); },
    async schedule({ notifications }) {
      state.scheduleCalls += 1;
      state.scheduleBatches.push([...notifications]);
      state.activeSchedules += 1;
      state.maxConcurrentSchedules = Math.max(state.maxConcurrentSchedules, state.activeSchedules);
      const failure = state.failScheduleOnce;
      state.failScheduleOnce = null;
      const applied = failure ? notifications.slice(0, failure.after) : notifications;
      const byId = new Map(state.pending.map((notification) => [Number(notification.id), notification]));
      for (const notification of applied) byId.set(Number(notification.id), notification);
      state.pending = [...byId.values()];
      state.scheduled = notifications;
      state.activeSchedules -= 1;
      if (failure?.throw) throw new Error("partial provider failure");
      return { notifications: applied.map(({ id }) => ({ id })) };
    },
  };
}
