export function createInitialAudioSessionState() {
  return { track: null, status: "idle", visible: false, expanded: false };
}

export function reduceAudioSessionState(state, action) {
  switch (action.type) {
    case "play-request":
      return {
        ...state,
        track: action.track || state.track,
        status: action.status || state.status,
        visible: true,
        expanded: action.expand === true ? true : state.expanded,
      };
    case "track":
      return { ...state, track: action.track };
    case "status":
      return { ...state, status: action.status };
    case "visibility":
      return { ...state, visible: Boolean(action.visible) };
    case "expanded":
      return { ...state, expanded: Boolean(action.expanded) };
    case "close":
    case "complete":
      return { track: null, status: "idle", visible: false, expanded: false };
    default:
      return state;
  }
}

export function shouldRenderAudioPlayer(state) {
  return Boolean(state.visible && state.track);
}
