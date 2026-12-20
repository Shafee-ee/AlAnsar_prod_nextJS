"use client";

import { useEffect, useState } from "react";
import { useHomeSnapshot } from "../home/HomeSnapshotProvider";

export function useHomeArticles(query) {
  const snapshot = useHomeSnapshot(`articles:${query}`, async () => {
    const response = await fetch(`/api/articles/mobile?${query}`, { cache: "no-store" });
    if (response.status === 404) return {};
    if (!response.ok) throw new Error("Articles unavailable");
    return response.json();
  }, { freshForMs: 60_000, refreshInterval: 60_000, refreshOnFocus: true });
  return {
    data: snapshot.hasData ? snapshot.data : null,
    loading: !snapshot.hasData && snapshot.loading,
    error: !snapshot.hasData && Boolean(snapshot.error),
    retry: () => snapshot.refresh(true),
  };
}

export function useArticles(query, refresh = false) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!query) return;
    let controller;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch(`/api/articles/mobile?${query}`, { signal });
        if (response.status === 404) {
          if (!signal.aborted) setState({ query, attempt, data: {}, missing: true });
          return;
        }
        if (!response.ok) throw new Error("Articles unavailable");
        const data = await response.json();
        if (!signal.aborted) setState({ query, attempt, data });
      } catch {
        if (!signal.aborted) setState((previous) => previous?.query === query && previous.data ? previous : { query, attempt, error: true });
      }
    }
    load();
    if (refresh) window.addEventListener("focus", load);
    const timer = refresh ? window.setInterval(() => { if (!document.hidden) load(); }, 60_000) : null;
    return () => {
      controller?.abort();
      window.removeEventListener("focus", load);
      window.clearInterval(timer);
    };
  }, [query, attempt, refresh]);
  return {
    ...(query && state?.query === query && state?.attempt === attempt ? state : { loading: Boolean(query) }),
    retry: () => setAttempt((previous) => previous + 1),
  };
}
