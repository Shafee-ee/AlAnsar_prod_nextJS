export function guidanceInterval(angle) {
  if (!Number.isFinite(angle)) return null;
  const absolute = Math.abs(angle);
  if (absolute > 45) return null;
  if (absolute > 20) return 1200;
  if (absolute > 10) return 800;
  if (absolute > 5) return 400;
  return 250;
}

export function createQiblaHaptics({
  readSnapshot,
  impact,
  schedule = (callback, delay) => globalThis.setTimeout(callback, delay),
  cancel = (timer) => globalThis.clearTimeout(timer),
}) {
  let timer = null;
  let enabled = false;
  let interval = null;
  let inFlight = null;
  let generation = 0;
  let confirmationPending = false;

  const clearTimer = () => {
    if (timer != null) cancel(timer);
    timer = null;
  };

  const eligibleInterval = (snapshot) => (
    snapshot?.reliable && snapshot?.fresh && snapshot?.flat && !snapshot?.aligned
      ? guidanceInterval(snapshot.angle)
      : null
  );

  const scheduleNext = (delay) => {
    clearTimer();
    if (!enabled || delay == null) return;
    timer = schedule(async () => {
      timer = null;
      const currentInterval = eligibleInterval(readSnapshot());
      if (!enabled || currentInterval == null) {
        stop();
        return;
      }
      if (currentInterval !== interval) {
        interval = currentInterval;
        scheduleNext(interval);
        return;
      }
      if (inFlight) {
        scheduleNext(interval);
        return;
      }
      const pulseGeneration = generation;
      inFlight = Promise.resolve().then(() => {
        if (!enabled || pulseGeneration !== generation) return undefined;
        return impact("Light");
      }).catch(() => {}).finally(() => {
        inFlight = null;
        const nextInterval = eligibleInterval(readSnapshot());
        if (!enabled || nextInterval == null) {
          if (enabled) stop();
          return;
        }
        interval = nextInterval;
        scheduleNext(interval);
      });
    }, delay);
  };

  const update = (snapshot) => {
    const nextInterval = eligibleInterval(snapshot);
    if (nextInterval == null) {
      stop();
      return;
    }
    enabled = true;
    if (interval !== nextInterval) {
      interval = nextInterval;
      scheduleNext(interval);
    } else if (timer == null && !inFlight) {
      scheduleNext(interval);
    }
  };

  const stop = () => {
    const wasActive = enabled || interval != null || timer != null || confirmationPending;
    enabled = false;
    interval = null;
    clearTimer();
    confirmationPending = false;
    if (wasActive) generation += 1;
  };

  const confirm = async () => {
    stop();
    const ticket = ++generation;
    confirmationPending = true;
    if (inFlight) await inFlight;
    if (!confirmationPending || ticket !== generation) return;
    confirmationPending = false;
    try { await impact("Heavy"); } catch {}
  };

  return { update, stop, confirm, dispose: stop };
}
