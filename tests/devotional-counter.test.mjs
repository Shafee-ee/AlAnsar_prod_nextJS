import test from "node:test";
import assert from "node:assert/strict";
import {
  createDevotionalCounterProgress,
  clearDevotionalCounterTarget,
  getDevotionalCounterProgress,
  getVerifiedRepetitionCounts,
  incrementDevotionalCounter,
  normalizeDevotionalCounterProgress,
  resetDevotionalCounter,
  setDevotionalCounterHaptics,
  setDevotionalCounterTarget,
  undoDevotionalCounter,
} from "../src/lib/devotionalCounter.js";

test("devotional counters are independent, unlimited and retain optional personal targets", () => {
  let progress = { first: createDevotionalCounterProgress(), second: createDevotionalCounterProgress() };
  progress = setDevotionalCounterTarget(progress, "first", 3);
  for (let index = 0; index < 101; index += 1) progress = incrementDevotionalCounter(progress, "first", "2026-12-26");
  assert.equal(getDevotionalCounterProgress(progress, "first").count, 101);
  assert.equal(getDevotionalCounterProgress(progress, "first").target, 3);
  assert.equal(getDevotionalCounterProgress(progress, "second").count, 0);
  assert.equal(getDevotionalCounterProgress(progress, "second").target, null);
});

test("undo reverses the latest increment in both total and dated progress; reset keeps target", () => {
  let progress = setDevotionalCounterTarget({}, "entry", 9);
  progress = setDevotionalCounterHaptics(progress, "entry", false);
  progress = incrementDevotionalCounter(progress, "entry", "2026-12-25");
  progress = incrementDevotionalCounter(progress, "entry", "2026-12-26");
  progress = undoDevotionalCounter(progress, "entry");
  assert.equal(getDevotionalCounterProgress(progress, "entry").count, 1);
  assert.deepEqual(getDevotionalCounterProgress(progress, "entry").dailyCounts, { "2026-12-25": 1 });
  assert.equal(undoDevotionalCounter(progress, "entry"), progress);
  progress = resetDevotionalCounter(progress, "entry");
  assert.equal(getDevotionalCounterProgress(progress, "entry").count, 0);
  assert.equal(getDevotionalCounterProgress(progress, "entry").target, 9);
  assert.deepEqual(getDevotionalCounterProgress(progress, "entry").dailyCounts, {});
  assert.equal(getDevotionalCounterProgress(progress, "entry").undoCount, null);
  assert.equal(getDevotionalCounterProgress(progress, "entry").hapticsEnabled, false);
});

test("clearing a target preserves total, daily progress, undo and haptics", () => {
  let progress = setDevotionalCounterTarget({}, "entry", 9);
  progress = setDevotionalCounterHaptics(progress, "entry", false);
  progress = incrementDevotionalCounter(progress, "entry", "2026-12-27");
  progress = clearDevotionalCounterTarget(progress, "entry");
  assert.deepEqual(getDevotionalCounterProgress(progress, "entry"), {
    count: 1, target: null, undoCount: 0, undoDate: "2026-12-27",
    dailyCounts: { "2026-12-27": 1 }, hapticsEnabled: false,
  });
  progress = undoDevotionalCounter(progress, "entry");
  assert.equal(getDevotionalCounterProgress(progress, "entry").count, 0);
});

test("targets validate safely and haptic preference is stored per devotional", () => {
  let progress = setDevotionalCounterTarget({}, "entry", 4);
  assert.equal(setDevotionalCounterTarget(progress, "entry", 0), progress);
  assert.equal(setDevotionalCounterTarget(progress, "entry", 1.5), progress);
  progress = setDevotionalCounterHaptics(progress, "entry", false);
  assert.equal(getDevotionalCounterProgress(progress, "entry").hapticsEnabled, false);
  assert.equal(getDevotionalCounterProgress(progress, "other").hapticsEnabled, true);
});

test("stored progress is normalized and verified structured repetition marks are unique", () => {
  assert.deepEqual(normalizeDevotionalCounterProgress({ count: -1, target: 0, dailyCounts: { bad: 4, "2026-12-26": 2 } }), {
    count: 0, target: null, undoCount: null, undoDate: null, dailyCounts: { "2026-12-26": 2 }, hapticsEnabled: true,
  });
  assert.deepEqual(getVerifiedRepetitionCounts({ moulidBlocks: [{ rows: [{ repeatCount: 3 }, { repeatCount: 3 }, { repeatCount: 1 }, { repeatCount: "7" }] }] }), [1, 3]);
  assert.deepEqual(getVerifiedRepetitionCounts({ moulidBlocks: [{ type: "prose", text: "repeated" }] }), []);
});
