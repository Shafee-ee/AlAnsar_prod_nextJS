"use client";

import { useEffect, useState } from "react";

const refreshInterval = 5 * 60 * 1000;

export function usePublicHijriDates(cityId) {
  const [state, setState] = useState({ cities: [], status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let loading = false;

    async function refresh() {
      if (loading || document.hidden) return;
      clearTimeout(timer);
      loading = true;
      let delay = 30_000;
      try {
        const startedAt = performance.now();
        const query = cityId ? `?${new URLSearchParams({ cityId })}` : "";
        const response = await fetch(`/api/calendar/hijri${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Hijri dates unavailable");
        const { asOf, cities } = await response.json();
        if (controller.signal.aborted) return;
        setState({ cities, status: "ready" });
        const nextRollover = Math.min(...cities.flatMap(({ date }) => date ? [date.nextRolloverAt] : []));
        delay = Math.min(refreshInterval, Math.max(1000, nextRollover - asOf - (performance.now() - startedAt)));
      } catch {
        if (!controller.signal.aborted) setState((current) => ({
          cities: current.cities.map((city) => ({ ...city, date: null })), status: "error",
        }));
      } finally {
        loading = false;
        if (!controller.signal.aborted) timer = setTimeout(refresh, delay);
      }
    }

    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [cityId]);

  return state;
}
