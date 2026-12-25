import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("reader exposes localized reminder management while retaining Stage 2 counter controls", async () => {
  const reader = await readFile(new URL("../src/components/ArabicReader.jsx", import.meta.url), "utf8");
  assert.match(reader, /Remind me/);
  assert.match(reader, /ಜ್ಞಾಪಿಸಿ/);
  assert.match(reader, /value="once"/);
  assert.match(reader, /value="daily"/);
  assert.match(reader, /value="weekly"/);
  assert.match(reader, /value="prayer"/);
  assert.match(reader, /setDevotionalReminderEnabled/);
  assert.match(reader, /deleteDevotionalReminder/);
  assert.match(reader, /requestDevotionalReminderPermission/);
  assert.match(reader, /Counter settings/);
  assert.match(reader, /incrementDevotionalCounter/);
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
