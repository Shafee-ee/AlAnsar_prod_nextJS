export const CALIBRATION_TAP_COUNT = 3;
export const MIN_PACE_INTERVAL_MS = 250;
export const MAX_PACE_INTERVAL_MS = 120_000;

export function cancelCalibration() {
  return { timestamps: [], paceMs: null };
}

export function recordCalibrationTap(timestamps, timestamp) {
  const previous = Array.isArray(timestamps) ? timestamps : [];
  const next = [...previous, timestamp].slice(-CALIBRATION_TAP_COUNT);
  if (next.length >= 2) {
    const latestInterval = next[next.length - 1] - next[next.length - 2];
    if (!Number.isFinite(latestInterval) || latestInterval < MIN_PACE_INTERVAL_MS || latestInterval > MAX_PACE_INTERVAL_MS) {
      return { timestamps: [timestamp], paceMs: null };
    }
  }
  if (next.length < CALIBRATION_TAP_COUNT) return { timestamps: next, paceMs: null };

  const firstInterval = next[1] - next[0];
  const secondInterval = next[2] - next[1];
  if (![firstInterval, secondInterval].every((value) => Number.isFinite(value) && value >= MIN_PACE_INTERVAL_MS && value <= MAX_PACE_INTERVAL_MS)) {
    return { timestamps: [timestamp], paceMs: null };
  }

  return { timestamps: next, paceMs: Math.round((firstInterval + secondInterval) / 2) };
}

export function createPaceTimer({ intervalMs, onTick, onRemaining, now = Date.now, schedule = setTimeout, cancel = clearTimeout, refreshMs = 200 }) {
  let timerId = null;
  let running = false;
  let paused = false;
  let dueAt = 0;
  let remainingMs = intervalMs;

  const clearScheduled = () => {
    if (timerId !== null) cancel(timerId);
    timerId = null;
  };

  const scheduleNext = () => {
    if (!running) return;
    remainingMs = Math.max(0, dueAt - now());
    onRemaining?.(remainingMs);
    timerId = schedule(() => {
      timerId = null;
      if (!running) return;
      const left = dueAt - now();
      if (left > 0) {
        scheduleNext();
        return;
      }
      onTick();
      dueAt = now() + intervalMs;
      scheduleNext();
    }, Math.min(refreshMs, Math.max(1, remainingMs)));
  };

  return {
    start() {
      if (running || paused) return false;
      remainingMs = intervalMs;
      running = true;
      dueAt = now() + remainingMs;
      scheduleNext();
      return true;
    },
    pause() {
      if (!running) return false;
      remainingMs = Math.max(0, dueAt - now());
      running = false;
      paused = true;
      clearScheduled();
      onRemaining?.(remainingMs);
      return true;
    },
    resume() {
      if (!paused || running) return false;
      paused = false;
      running = true;
      dueAt = now() + remainingMs;
      scheduleNext();
      return true;
    },
    stop() {
      running = false;
      paused = false;
      remainingMs = intervalMs;
      clearScheduled();
      onRemaining?.(remainingMs);
    },
    isRunning: () => running,
    isPaused: () => paused,
    remaining: () => running ? Math.max(0, dueAt - now()) : remainingMs,
  };
}
