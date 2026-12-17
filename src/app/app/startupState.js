export function createStartupState({ seen = false } = {}) {
  return { status: seen ? "hidden" : "visible", paused: false };
}

export function startupAction(state, action) {
  if (action === "skip" || action === "complete") return { ...state, status: "hidden", paused: false };
  if (action === "pause") return { ...state, paused: true };
  if (action === "resume") return { ...state, paused: false };
  return state;
}

export function canCompleteStartup(state, essentialReady) {
  return Boolean(essentialReady && state.status === "visible" && !state.paused);
}
