export const ALIGNMENT_THRESHOLDS = Object.freeze({
  confirm: 5,
  release: 8,
  stableMs: 500,
});

export function createAlignmentState() {
  return { phase: "searching" };
}

function isEligible(snapshot, confirmTolerance) {
  return Boolean(
    snapshot?.reliable
      && snapshot?.fresh
      && snapshot?.flat
      && Number.isFinite(snapshot?.angle)
      && Math.abs(snapshot.angle) <= confirmTolerance,
  );
}

export function createAlignmentController({
  readSnapshot,
  onChange = () => {},
  onConfirm = () => {},
  schedule = (callback, delay) => globalThis.setTimeout(callback, delay),
  cancel = (timer) => globalThis.clearTimeout(timer),
  now = () => Date.now(),
  thresholds = ALIGNMENT_THRESHOLDS,
}) {
  let phase = "searching";
  let timer = null;
  let generation = 0;

  const cancelConfirmation = () => {
    generation += 1;
    if (timer != null) cancel(timer);
    timer = null;
  };

  const setPhase = (next) => {
    if (phase === next) return;
    phase = next;
    onChange(phase);
  };

  const reset = () => {
    cancelConfirmation();
    setPhase("searching");
  };

  const update = (snapshot) => {
    if (!snapshot?.reliable || !snapshot?.fresh || !snapshot?.flat || !Number.isFinite(snapshot?.angle)) {
      reset();
      return phase;
    }

    const absolute = Math.abs(snapshot.angle);
    if (phase === "aligned") {
      if (absolute > thresholds.release) reset();
      return phase;
    }

    if (absolute > thresholds.release) {
      reset();
      return phase;
    }

    if (absolute > thresholds.confirm) {
      cancelConfirmation();
      setPhase("searching");
      return phase;
    }

    if (timer == null) {
      const startedAt = now();
      const ticket = ++generation;
      setPhase("approaching");
      timer = schedule(() => {
        if (ticket !== generation) return;
        timer = null;
        const latest = readSnapshot();
        if (now() - startedAt < thresholds.stableMs || !isEligible(latest, thresholds.confirm)) {
          reset();
          return;
        }
        setPhase("aligned");
        onConfirm();
      }, thresholds.stableMs);
    }
    return phase;
  };

  return {
    update,
    reset,
    getPhase: () => phase,
    dispose: reset,
  };
}
