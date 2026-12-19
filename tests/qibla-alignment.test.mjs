import test from "node:test";
import assert from "node:assert/strict";
import { ALIGNMENT_THRESHOLDS, createAlignmentController, createAlignmentState } from "../src/app/app/features/qibla/qiblaAlignment.js";
import { createQiblaHaptics, guidanceInterval } from "../src/app/app/features/qibla/qiblaHaptics.js";
import { bindQiblaLifecycle } from "../src/app/app/features/qibla/qiblaLifecycle.js";
import { QIBLA_ORBIT, qiblaOrbitPoint } from "../src/app/app/features/qibla/qiblaVisuals.js";

class FakeClock {
  time = 0;
  nextId = 0;
  jobs = new Map();

  setTimeout = (callback, delay) => {
    const id = ++this.nextId;
    this.jobs.set(id, { callback, due: this.time + delay });
    return id;
  };

  clearTimeout = (id) => this.jobs.delete(id);
  now = () => this.time;

  async advance(ms) {
    const target = this.time + ms;
    while (true) {
      const next = [...this.jobs.entries()].sort((a, b) => a[1].due - b[1].due)[0];
      if (!next || next[1].due > target) break;
      this.jobs.delete(next[0]);
      this.time = next[1].due;
      next[1].callback();
      await Promise.resolve();
      await Promise.resolve();
    }
    this.time = target;
    await Promise.resolve();
    await Promise.resolve();
  }
}

const good = (angle = 0) => ({ angle, reliable: true, fresh: true, flat: true, aligned: false });

test("alignment uses three degree entry, four degree release, and the retained 500 ms dwell", () => {
  assert.deepEqual(ALIGNMENT_THRESHOLDS, { confirm: 3, release: 4, stableMs: 500 });
  assert.deepEqual(createAlignmentState(), { phase: "searching" });
});

test("Kaaba orbit follows all cardinal bearings and shortest-angle wraparound", () => {
  const { center, radius } = QIBLA_ORBIT;
  assert.deepEqual(qiblaOrbitPoint(0, 0), { x: center, y: center - radius, relative: 0 });
  assert.ok(Math.abs(qiblaOrbitPoint(0, 90).x - (center + radius)) < 1e-10);
  assert.ok(Math.abs(qiblaOrbitPoint(0, 90).y - center) < 1e-10);
  assert.ok(Math.abs(qiblaOrbitPoint(0, 180).y - (center + radius)) < 1e-10);
  assert.ok(Math.abs(qiblaOrbitPoint(0, 270).x - (center - radius)) < 1e-10);
  assert.equal(qiblaOrbitPoint(359, 1).relative, 2);
  assert.equal(qiblaOrbitPoint(1, 359).relative, -2);
});

test("confirms after 500 ms while the phone and heading remain stationary", async () => {
  const clock = new FakeClock();
  const snapshot = good(2.8);
  const confirmations = [];
  const controller = createAlignmentController({
    readSnapshot: () => snapshot,
    onConfirm: () => confirmations.push(clock.now()),
    schedule: clock.setTimeout,
    cancel: clock.clearTimeout,
    now: clock.now,
  });
  controller.update(snapshot);
  await clock.advance(500);
  assert.deepEqual(confirmations, [500]);
  assert.equal(controller.getPhase(), "aligned");
});

test("confirmation dwell cancels outside three degrees and alignment releases only above four", async () => {
  const clock = new FakeClock();
  let snapshot = good(3);
  const confirmations = [];
  const controller = createAlignmentController({ readSnapshot: () => snapshot, onConfirm: () => confirmations.push(clock.now()), schedule: clock.setTimeout, cancel: clock.clearTimeout, now: clock.now });
  controller.update(snapshot);
  await clock.advance(300);
  snapshot = good(3.01);
  controller.update(snapshot);
  await clock.advance(300);
  assert.deepEqual(confirmations, []);
  snapshot = good(3);
  controller.update(snapshot);
  await clock.advance(500);
  assert.deepEqual(confirmations, [1100]);
  snapshot = good(4);
  controller.update(snapshot);
  assert.equal(controller.getPhase(), "aligned");
  snapshot = good(4.01);
  controller.update(snapshot);
  assert.equal(controller.getPhase(), "searching");
});

test("reliability loss cancels dwell and stale or tilted readings cannot confirm", async () => {
  const clock = new FakeClock();
  let snapshot = good(2);
  let confirmations = 0;
  const controller = createAlignmentController({ readSnapshot: () => snapshot, onConfirm: () => confirmations++, schedule: clock.setTimeout, cancel: clock.clearTimeout, now: clock.now });
  controller.update(snapshot);
  await clock.advance(250);
  snapshot = { ...good(2), reliable: false };
  controller.update(snapshot);
  await clock.advance(500);
  assert.equal(confirmations, 0);
  snapshot = { ...good(2), fresh: false };
  controller.update(snapshot);
  await clock.advance(500);
  assert.equal(confirmations, 0);
  snapshot = { ...good(2), flat: false };
  controller.update(snapshot);
  await clock.advance(500);
  assert.equal(confirmations, 0);
  assert.equal(controller.getPhase(), "searching");
});

test("a pending alignment timer is canceled on disposal", async () => {
  const clock = new FakeClock();
  let confirmations = 0;
  const controller = createAlignmentController({ readSnapshot: () => good(1), onConfirm: () => confirmations++, schedule: clock.setTimeout, cancel: clock.clearTimeout, now: clock.now });
  controller.update(good(1));
  controller.dispose();
  assert.equal(clock.jobs.size, 0);
  await clock.advance(1000);
  assert.equal(confirmations, 0);
});

test("progressive haptic bands use the requested exact boundaries", () => {
  assert.equal(guidanceInterval(45.01), null);
  assert.equal(guidanceInterval(45), 1200);
  assert.equal(guidanceInterval(20.01), 1200);
  assert.equal(guidanceInterval(20), 800);
  assert.equal(guidanceInterval(10.01), 800);
  assert.equal(guidanceInterval(10), 400);
  assert.equal(guidanceInterval(5.01), 400);
  assert.equal(guidanceInterval(5), 250);
  assert.equal(guidanceInterval(0), 250);
});

test("stationary progressive guidance pulses at its band cadence and stops when unreliable", async () => {
  const clock = new FakeClock();
  let snapshot = good(30);
  const pulses = [];
  const haptics = createQiblaHaptics({ readSnapshot: () => snapshot, impact: async (style) => pulses.push([style, clock.now()]), schedule: clock.setTimeout, cancel: clock.clearTimeout });
  haptics.update(snapshot);
  await clock.advance(1199);
  assert.deepEqual(pulses, []);
  await clock.advance(1);
  await clock.advance(1200);
  assert.deepEqual(pulses, [["Light", 1200], ["Light", 2400]]);
  snapshot = { ...good(30), reliable: false };
  haptics.update(snapshot);
  await clock.advance(5000);
  assert.equal(pulses.length, 2);
  haptics.dispose();
});

test("approaching closer increases cadence and confirmation waits for the in-flight pulse", async () => {
  const clock = new FakeClock();
  let snapshot = good(15);
  const calls = [];
  let finishPulse;
  const haptics = createQiblaHaptics({
    readSnapshot: () => snapshot,
    impact: (style) => {
      calls.push([style, clock.now()]);
      if (style === "Light") return new Promise((resolve) => { finishPulse = resolve; });
      return Promise.resolve();
    },
    schedule: clock.setTimeout,
    cancel: clock.clearTimeout,
  });
  haptics.update(snapshot);
  await clock.advance(800);
  snapshot = good(8);
  haptics.update(snapshot);
  await clock.advance(400);
  assert.deepEqual(calls, [["Light", 800]]);
  const confirming = haptics.confirm();
  await Promise.resolve();
  assert.deepEqual(calls, [["Light", 800]]);
  finishPulse();
  await confirming;
  assert.deepEqual(calls, [["Light", 800], ["Heavy", 1200]]);
  await clock.advance(2000);
  assert.equal(calls.length, 2);
});

test("background stop cancels a queued Heavy impact after an in-flight Light pulse", async () => {
  const clock = new FakeClock();
  const calls = [];
  let finishPulse;
  const haptics = createQiblaHaptics({
    readSnapshot: () => good(4),
    impact: (style) => {
      calls.push(style);
      return style === "Light" ? new Promise((resolve) => { finishPulse = resolve; }) : Promise.resolve();
    },
    schedule: clock.setTimeout,
    cancel: clock.clearTimeout,
  });
  haptics.update(good(4));
  await clock.advance(250);
  const confirming = haptics.confirm();
  haptics.stop();
  finishPulse();
  await confirming;
  assert.deepEqual(calls, ["Light"]);
});

test("stopping after a pulse timer fires but before its impact microtask prevents vibration", async () => {
  const clock = new FakeClock();
  const pulses = [];
  const haptics = createQiblaHaptics({ readSnapshot: () => good(4), impact: async (style) => pulses.push(style), schedule: clock.setTimeout, cancel: clock.clearTimeout });
  haptics.update(good(4));
  const [id, job] = [...clock.jobs.entries()][0];
  clock.jobs.delete(id);
  job.callback();
  haptics.stop();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(pulses, []);
  assert.equal(clock.jobs.size, 0);
});

test("realignment can confirm again and timer cleanup leaves no guidance callbacks", async () => {
  const clock = new FakeClock();
  let snapshot = good(1);
  let confirmations = 0;
  const controller = createAlignmentController({ readSnapshot: () => snapshot, onConfirm: () => confirmations++, schedule: clock.setTimeout, cancel: clock.clearTimeout, now: clock.now });
  controller.update(snapshot);
  await clock.advance(500);
  assert.equal(confirmations, 1);
  snapshot = good(4.1);
  controller.update(snapshot);
  snapshot = good(1);
  controller.update(snapshot);
  await clock.advance(500);
  assert.equal(confirmations, 2);
  controller.dispose();

  const pulses = [];
  const haptics = createQiblaHaptics({ readSnapshot: () => good(4), impact: async (style) => pulses.push(style), schedule: clock.setTimeout, cancel: clock.clearTimeout });
  haptics.update(good(4));
  haptics.dispose();
  await clock.advance(1000);
  assert.deepEqual(pulses, []);
  assert.equal(clock.jobs.size, 0);
});

test("backgrounding stops guidance, foregrounding resumes it, and lifecycle cleanup removes listeners", async () => {
  class Target {
    listeners = new Map();
    addEventListener(name, callback) {
      const callbacks = this.listeners.get(name) || new Set();
      callbacks.add(callback);
      this.listeners.set(name, callbacks);
    }
    removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
    emit(name) { for (const callback of this.listeners.get(name) || []) callback(); }
    count() { return [...this.listeners.values()].reduce((total, callbacks) => total + callbacks.size, 0); }
  }

  const documentTarget = new Target();
  const windowTarget = new Target();
  documentTarget.visibilityState = "visible";
  const calls = [];
  let appCallback;
  let removed = 0;
  const cleanup = bindQiblaLifecycle({
    documentTarget,
    windowTarget,
    addAppListener: (callback) => { appCallback = callback; return Promise.resolve({ remove: () => { removed++; } }); },
    stop: () => calls.push("stop"),
    resume: () => calls.push("resume"),
  });
  documentTarget.visibilityState = "hidden";
  documentTarget.emit("visibilitychange");
  appCallback({ isActive: false });
  windowTarget.emit("pageshow");
  appCallback({ isActive: true });
  assert.deepEqual(calls, ["stop", "stop", "resume", "resume"]);
  cleanup();
  await Promise.resolve();
  assert.equal(documentTarget.count(), 0);
  assert.equal(windowTarget.count(), 0);
  assert.equal(removed, 1);
  appCallback({ isActive: false });
  assert.deepEqual(calls, ["stop", "stop", "resume", "resume"]);
});
