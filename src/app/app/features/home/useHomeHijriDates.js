"use client";

import { useEffect } from "react";
import { useHomeSnapshot } from "./HomeSnapshotProvider";

const FIVE_MINUTES = 5 * 60 * 1000;

function freshnessFor(snapshot) {
  const rollovers = snapshot.data?.cities?.map((city) => Number(city.date?.nextRolloverAt))
    .filter((value) => Number.isFinite(value) && value > Date.now()) || [];
  return Math.min(FIVE_MINUTES, rollovers.length ? Math.min(...rollovers) - Date.now() : FIVE_MINUTES);
}

export function useHomeHijriDates(cityId) {
  const key = `hijri-dates:${cityId || "all"}`;
  const snapshot = useHomeSnapshot(key, async () => {
    const query = cityId ? `?${new URLSearchParams({ cityId })}` : "";
    const response = await fetch(`/api/calendar/hijri${query}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Hijri dates unavailable");
    return response.json();
  }, { freshForMs: freshnessFor, refreshInterval: FIVE_MINUTES, refreshOnVisible: true });

  const rollovers = snapshot.data?.cities?.map((city) => Number(city.date?.nextRolloverAt))
    .filter((value) => Number.isFinite(value) && value > Date.now()) || [];
  const nextRolloverAt = rollovers.length ? Math.min(...rollovers) : 0;
  const refresh = snapshot.refresh;
  useEffect(() => {
    if (!nextRolloverAt) return undefined;
    const timer = window.setTimeout(() => { void refresh(true); }, Math.max(1_000, nextRolloverAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextRolloverAt, refresh]);

  return {
    cities: snapshot.data?.cities || [],
    status: snapshot.hasData ? "ready" : snapshot.error ? "error" : "loading",
  };
}
