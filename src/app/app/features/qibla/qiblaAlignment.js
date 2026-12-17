export const ALIGNMENT_THRESHOLDS = Object.freeze({
  approach: 15,
  confirm: 3,
  release: 18,
  stableMs: 500,
});

export function createAlignmentState() {
  return { phase: "searching", approachVibrated: false, confirmed: false, insideSince: null };
}

export function advanceAlignment(previous, signedAngle, now, thresholds = ALIGNMENT_THRESHOLDS) {
  const state = previous || createAlignmentState();
  if (!Number.isFinite(signedAngle)) return { state, phase: "searching", events: [] };
  const absolute = Math.abs(signedAngle);
  if (absolute > thresholds.release) {
    return { state: createAlignmentState(), phase: "searching", events: [] };
  }

  const next = { ...state };
  const events = [];
  if (absolute <= thresholds.approach && !next.approachVibrated) {
    next.approachVibrated = true;
    events.push("approach");
  }
  if (absolute <= thresholds.confirm) {
    if (next.insideSince == null) next.insideSince = now;
    if (!next.confirmed && now - next.insideSince >= thresholds.stableMs) {
      next.confirmed = true;
      events.push("confirm");
    }
  } else {
    next.insideSince = null;
  }
  next.phase = next.confirmed ? "aligned" : absolute <= thresholds.approach ? "approaching" : "searching";
  return { state: next, phase: next.phase, events };
}
