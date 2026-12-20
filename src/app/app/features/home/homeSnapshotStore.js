export const EMPTY_HOME_SNAPSHOT = Object.freeze({ data: undefined, hasData: false, updatedAt: 0, loading: false, error: null });

export function currentHomeDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const MAX_SNAPSHOTS = 24;
const MAX_UI_STATES = 16;

export function createHomeSnapshotStore() {
  const snapshots = new Map();
  const pending = new Map();
  const listeners = new Map();
  const allListeners = new Set();
  const uiState = new Map();
  let revision = 0;

  function notify(key) {
    revision += 1;
    listeners.get(key)?.forEach((listener) => listener());
    allListeners.forEach((listener) => listener());
  }

  function touch(key) {
    if (!snapshots.has(key)) return;
    const value = snapshots.get(key);
    snapshots.delete(key);
    snapshots.set(key, value);
  }

  function setSnapshot(key, value) {
    snapshots.delete(key);
    snapshots.set(key, value);
    while (snapshots.size > MAX_SNAPSHOTS) snapshots.delete(snapshots.keys().next().value);
    notify(key);
  }

  function subscribe(key, listener) {
    const group = listeners.get(key) || new Set();
    group.add(listener);
    listeners.set(key, group);
    return () => {
      group.delete(listener);
      if (!group.size) listeners.delete(key);
    };
  }

  function subscribeAll(listener) {
    allListeners.add(listener);
    return () => allListeners.delete(listener);
  }

  function getSnapshot(key) {
    return snapshots.get(key) || EMPTY_HOME_SNAPSHOT;
  }

  async function refresh(key, fetcher, freshForMs = 0, force = false) {
    if (!key) return EMPTY_HOME_SNAPSHOT;
    const current = snapshots.get(key) || EMPTY_HOME_SNAPSHOT;
    touch(key);
    const freshness = typeof freshForMs === "function" ? freshForMs(current) : freshForMs;
    if (!force && current.hasData && Date.now() - current.updatedAt < Math.max(0, freshness || 0)) return current;
    if (pending.has(key)) return pending.get(key);

    setSnapshot(key, { ...current, loading: true, error: null });
    const promise = (async () => {
      try {
        const data = await fetcher();
        const next = { data, hasData: true, updatedAt: Date.now(), loading: false, error: null };
        setSnapshot(key, next);
        return next;
      } catch (error) {
        const previous = snapshots.get(key) || current;
        const next = { ...previous, loading: false, error };
        setSnapshot(key, next);
        return next;
      } finally {
        pending.delete(key);
      }
    })();
    pending.set(key, promise);
    return promise;
  }

  function getUiState(key, fallback = null) {
    return uiState.has(key) ? uiState.get(key) : fallback;
  }

  function setUiState(key, value) {
    uiState.delete(key);
    uiState.set(key, value);
    while (uiState.size > MAX_UI_STATES) uiState.delete(uiState.keys().next().value);
  }

  return {
    getSnapshot,
    subscribe,
    subscribeAll,
    getRevision: () => revision,
    refresh,
    getUiState,
    setUiState,
  };
}
