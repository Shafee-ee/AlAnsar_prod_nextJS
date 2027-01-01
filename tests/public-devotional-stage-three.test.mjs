import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("reader exposes localized reminder management and the recitation counter in the shared toolbar", async () => {
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  assert.match(reader, /Reminder/);
  assert.match(reader, /ಜ್ಞಾಪನೆ/);
  assert.match(reader, /value="once"/);
  assert.match(reader, /value="daily"/);
  assert.match(reader, /value="weekly"/);
  assert.match(reader, /value="prayer"/);
  assert.match(reader, /setDevotionalReminderEnabled/);
  assert.match(reader, /deleteDevotionalReminder/);
  assert.match(reader, /requestDevotionalReminderPermission/);
  assert.match(reader, /Recitations of this dua/);
  assert.match(reader, /Tap after each recitation/);
  assert.match(reader, /Personal target \(optional\)/);
  assert.match(reader, /setDevotionalCounterHaptics/);
  assert.match(reader, /incrementDevotionalCounter/);
  assert.match(reader, /entryReminders.length > 0/);
  assert.match(reader, /Copy dua/);
  assert.match(reader, /Share dua/);
  assert.match(reader, /Auto-scroll/);
  assert.match(reader, /Reading background/);
  assert.match(reader, /setActivePanel\(\(current\) => current === panel \? null : panel\)/);
  assert.doesNotMatch(reader, /counterSettingsOpen|counterVisible|Counter settings/);
});

test("global reminder coordinator reconciles on app resume, visibility, online and notification action", async () => {
  const coordinator = await readFile(new URL("../src/app/app/features/devotionals/DevotionalReminderCoordinator.jsx", import.meta.url), "utf8");
  assert.match(coordinator, /appStateChange/);
  assert.match(coordinator, /visibilitychange/);
  assert.match(coordinator, /addEventListener\("online"/);
  assert.match(coordinator, /fetchEffectivePrayerTimes/);
  assert.match(coordinator, /localDevotionalDateKey/);
  const native = await readFile(new URL("../src/app/app/features/devotionals/devotionalReminderNative.js", import.meta.url), "utf8");
  assert.match(native, /localNotificationActionPerformed/);
  assert.match(native, /extra\.contentId/);
});

test("My Routine uses Stage 2 daily count buckets and stores daily targets separately", async () => {
  const library = await readFile(new URL("../src/app/app/features/devotionals/DevotionalLibrary.jsx", import.meta.url), "utf8");
  const model = await readFile(new URL("../src/app/app/features/devotionals/devotionalReminders.js", import.meta.url), "utf8");
  assert.match(library, /My Routine/);
  assert.match(model, /dailyCounts\?\.\[todayKey\]/);
  assert.match(library, /buildDevotionalRoutineEntries/);
  assert.match(library, /devotionalRoutinePreferences/);
  assert.match(library, /setDevotionalDailyTarget/);
  assert.match(library, /localDevotionalDateKey/);
});
