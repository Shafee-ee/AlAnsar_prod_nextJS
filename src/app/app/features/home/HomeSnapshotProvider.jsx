"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createHomeSnapshotStore, EMPTY_HOME_SNAPSHOT } from "./homeSnapshotStore";

const HomeSnapshotContext = createContext(null);

export function HomeSnapshotProvider({ children }) {
  const [store] = useState(createHomeSnapshotStore);
  return <HomeSnapshotContext.Provider value={store}>{children}</HomeSnapshotContext.Provider>;
}

export function useHomeSnapshotStore() {
  const store = useContext(HomeSnapshotContext);
  if (!store) throw new Error("Homepage snapshots must be used inside HomeSnapshotProvider.");
  return store;
}

export function useHomeStoreRevision() {
  const store = useHomeSnapshotStore();
  return useSyncExternalStore(store.subscribeAll, store.getRevision, () => 0);
}

export function useHomeSnapshot(key, fetcher, {
  freshForMs = 60_000,
  refreshInterval = 0,
  refreshOnFocus = false,
  refreshOnVisible = false,
} = {}) {
  const store = useHomeSnapshotStore();
  const fetcherRef = useRef(fetcher);
  const freshForRef = useRef(freshForMs);
  fetcherRef.current = fetcher;
  freshForRef.current = freshForMs;

  const subscribe = useCallback((listener) => store.subscribe(key, listener), [key, store]);
  const getSnapshot = useCallback(() => store.getSnapshot(key), [key, store]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_HOME_SNAPSHOT);

  const refresh = useCallback((force = false) => store.refresh(key, () => fetcherRef.current(), freshForRef.current, force), [key, store]);

  useEffect(() => {
    if (!key) return undefined;
    void store.refresh(key, () => fetcherRef.current(), freshForRef.current, false);
    const onFocus = () => { if (refreshOnFocus) void refresh(false); };
    const onVisible = () => { if (refreshOnVisible && !document.hidden) void refresh(false); };
    if (refreshOnFocus) window.addEventListener("focus", onFocus);
    if (refreshOnVisible) document.addEventListener("visibilitychange", onVisible);
    const timer = refreshInterval > 0
      ? window.setInterval(() => { if (!document.hidden) void refresh(false); }, refreshInterval)
      : null;
    return () => {
      if (refreshOnFocus) window.removeEventListener("focus", onFocus);
      if (refreshOnVisible) document.removeEventListener("visibilitychange", onVisible);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [key, refresh, refreshInterval, refreshOnFocus, refreshOnVisible, store]);

  return { ...snapshot, refresh };
}
