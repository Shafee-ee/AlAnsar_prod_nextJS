"use client";

import { useEffect, useReducer, useState } from "react";
import { authenticatedFetch } from "@/lib/authenticatedFetch";

export function usePersonalContent(user, url) {
  const [result, setResult] = useState(null);
  const [revision, refresh] = useReducer((count) => count + 1, 0);

  useEffect(() => {
    setResult(null);
  }, [user]);

  useEffect(() => {
    if (!user || !url) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authenticatedFetch(url, { signal: controller.signal }, user);
        if (!response.ok) {
          if (!controller.signal.aborted) setResult({ user, url, revision, error: response.status });
          return;
        }
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ user, url, revision, data });
      } catch {
        if (!controller.signal.aborted) setResult({ user, url, revision, error: true });
      }
    }
    void load();
    const onVisible = () => { if (!document.hidden) refresh(); };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [revision, url, user]);

  const current = result && result.user === user && result.url === url && result.revision === revision ? result : null;
  return { data: current?.data, error: current?.error, loading: !current, refresh };
}
