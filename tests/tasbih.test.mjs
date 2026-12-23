import test from "node:test";
import assert from "node:assert/strict";
import {
  TASBIH_STORAGE_KEY,
  TASBIH_TARGET_PRESETS,
  createDefaultTasbihState,
  createTasbih,
  deleteTasbih,
  getActiveCounter,
  incrementTasbih,
  normalizeTasbihState,
  readTasbihState,
  renameTasbih,
  resetTasbih,
  setActiveTasbih,
  setTasbihPace,
  setTasbihTarget,
  undoTasbih,
  updateTasbihSetting,
  writeTasbihState,
} from "../src/app/app/features/tasbih/tasbihStore.js";
import { cancelCalibration, createPaceTimer, recordCalibrationTap } from "../src/app/app/features/tasbih/tasbihPace.js";

function memoryStorage(initial = null) {
  let value = initial;
  return {
    getItem(key) { assert.equal(key, TASBIH_STORAGE_KEY); return value; },
    setItem(key, next) { assert.equal(key, TASBIH_STORAGE_KEY); value = next; },
    value() { return value; },
  };
}

function fakeClock() {
  let time = 0;
  let nextId = 1;
  const tasks = new Map();
  return {
    now: () => time,
    schedule(callback, delay) { const id = nextId++; tasks.set(id, { at: time + delay, callback }); return id; },
    cancel(id) { tasks.delete(id); },
    advance(milliseconds) {
      const end = time + milliseconds;
      while (true) {
        const due = [...tasks.entries()].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, task] = due;
        tasks.delete(id);
        time = task.at;
        task.callback();
      }
      time = end;
    },
    pending: () => tasks.size,
  };
}

test("default state has an active target counter and haptics on, sound off", () => {
  const state = createDefaultTasbihState();
  assert.equal(getActiveCounter(state).count, 0);
  assert.equal(getActiveCounter(state).target, 33);
  assert.deepEqual(state.settings, { haptics: true, sound: false });
});

test("all approved preset targets are available", () => {
  assert.deepEqual(TASBIH_TARGET_PRESETS, [33, 34, 99, 100, 1000]);
});

test("rapid increments are not lost and undo reverts only the latest increment", () => {
  let state = createDefaultTasbihState();
  for (let index = 0; index < 40; index += 1) state = incrementTasbih(state);
  assert.equal(getActiveCounter(state).count, 40);
  state = undoTasbih(state);
  assert.equal(getActiveCounter(state).count, 39);
  assert.equal(undoTasbih(state), state);
});

test("targets validate positive safe integers and no-limit mode", () => {
  let state = createDefaultTasbihState();
  state = setTasbihTarget(state, 1000);
  assert.equal(getActiveCounter(state).target, 1000);
  state = setTasbihTarget(state, null);
  assert.equal(getActiveCounter(state).target, null);
  assert.equal(setTasbihTarget(state, 0), state);
  assert.equal(setTasbihTarget(state, -3), state);
  assert.equal(setTasbihTarget(state, 1.5), state);
});

test("target completion does not reset the count and counting can continue", () => {
  let state = setTasbihTarget(createDefaultTasbihState(), 1);
  state = incrementTasbih(state);
  assert.equal(getActiveCounter(state).count, 1);
  state = incrementTasbih(state);
  assert.equal(getActiveCounter(state).count, 2);
});

test("saved counters can be created, selected, renamed, reset and deleted independently", () => {
  let state = createDefaultTasbihState();
  state = createTasbih(state, "Morning", "morning");
  state = setTasbihTarget(state, 99);
  state = incrementTasbih(state);
  state = setActiveTasbih(state, "default-tasbih");
  state = incrementTasbih(state);
  assert.equal(state.counters.find((counter) => counter.id === "morning").count, 1);
  assert.equal(state.counters.find((counter) => counter.id === "morning").target, 99);
  state = renameTasbih(state, "morning", "Evening");
  assert.equal(state.counters.find((counter) => counter.id === "morning").name, "Evening");
  state = resetTasbih(state, "morning");
  assert.equal(state.counters.find((counter) => counter.id === "morning").count, 0);
  state = deleteTasbih(state, "morning");
  assert.equal(state.counters.length, 1);
  assert.equal(state.activeCounterId, "default-tasbih");
  assert.equal(deleteTasbih(state, "default-tasbih"), state);
});

test("local persistence restores active counter, progress and independent preferences", () => {
  const storage = memoryStorage();
  let state = createTasbih(createDefaultTasbihState(), "Travel", "travel");
  state = setTasbihTarget(state, null);
  state = incrementTasbih(state);
  state = updateTasbihSetting(state, "haptics", false);
  state = updateTasbihSetting(state, "sound", true);
  assert.equal(writeTasbihState(state, storage), true);
  const restored = readTasbihState(storage);
  assert.deepEqual(restored, state);
});

test("calibration averages the two recitation intervals and restarts after an invalid interval", () => {
  let result = recordCalibrationTap([], 100);
  assert.equal(result.timestamps.length, 1);
  result = recordCalibrationTap(result.timestamps, 2100);
  assert.equal(result.paceMs, null);
  result = recordCalibrationTap(result.timestamps, 5100);
  assert.equal(result.paceMs, 2500);
  result = recordCalibrationTap([], 100);
  result = recordCalibrationTap(result.timestamps, 150);
  assert.deepEqual(result.timestamps, [150]);
  assert.equal(result.paceMs, null);
});

test("cancelling calibration clears partial taps without producing a pace", () => {
  let result = recordCalibrationTap([], 1000);
  result = recordCalibrationTap(result.timestamps, 3000);
  result = cancelCalibration();
  assert.deepEqual(result, { timestamps: [], paceMs: null });
  result = recordCalibrationTap(result.timestamps, 9000);
  assert.equal(result.timestamps.length, 1);
  assert.equal(result.paceMs, null);
});

test("calibrated pace is stored per counter and survives local persistence", () => {
  const storage = memoryStorage();
  let state = createDefaultTasbihState();
  state = setTasbihPace(state, 2500);
  state = createTasbih(state, "Evening", "evening");
  state = setTasbihPace(state, 4200);
  state = setActiveTasbih(state, "default-tasbih");
  assert.equal(getActiveCounter(state).paceMs, 2500);
  assert.equal(writeTasbihState(state, storage), true);
  assert.deepEqual(readTasbihState(storage), state);
});

test("pace timer increments once per interval, preserves pause remainder, blocks duplicate start and cleans up", () => {
  const clock = fakeClock();
  let increments = 0;
  let remaining = 0;
  const timer = createPaceTimer({ intervalMs: 1000, onTick: () => { increments += 1; }, onRemaining: (value) => { remaining = value; }, now: clock.now, schedule: clock.schedule.bind(clock), cancel: clock.cancel.bind(clock), refreshMs: 100 });
  assert.equal(timer.start(), true);
  assert.equal(timer.start(), false);
  clock.advance(400);
  assert.equal(timer.pause(), true);
  assert.equal(remaining, 600);
  clock.advance(2000);
  assert.equal(increments, 0);
  assert.equal(timer.resume(), true);
  assert.equal(timer.resume(), false);
  clock.advance(599);
  assert.equal(increments, 0);
  clock.advance(1);
  assert.equal(increments, 1);
  timer.stop();
  assert.equal(clock.pending(), 0);
  clock.advance(2000);
  assert.equal(increments, 1);
});

test("invalid stored data safely falls back to valid state and count never becomes negative", () => {
  const storage = memoryStorage("{bad json");
  assert.deepEqual(readTasbihState(storage), createDefaultTasbihState());
  const restored = normalizeTasbihState({ counters: [{ id: "x", count: -5, target: 0 }] });
  assert.equal(restored.counters[0].count, 0);
  assert.equal(restored.counters[0].target, 33);
});

test("empty or duplicate counter creation and blank renames are ignored", () => {
  let state = createDefaultTasbihState();
  assert.equal(createTasbih(state, " ", "blank"), state);
  assert.equal(createTasbih(state, "Duplicate id", "default-tasbih"), state);
  assert.equal(renameTasbih(state, "default-tasbih", " "), state);
  state = createTasbih(state, "Custom", "custom");
  assert.equal(state.counters.length, 2);
});
