"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { LOCATION_ID } from "@/lib/namazTimetable";

const REFRESH_INTERVAL = 5 * 60 * 1000;

function validRequest({ cityId, mode, year, month }) {
  return typeof cityId === "string" && LOCATION_ID.test(cityId)
    && (mode === "gregorian" || mode === "hijri")
    && Number.isInteger(year) && year >= 1 && year <= 9999
    && Number.isInteger(month) && month >= 1 && month <= 12;
}

export function buildHijriCalendarRangeUrl({ cityId, mode, year, month }) {
  if (!validRequest({ cityId, mode, year, month })) return null;
  const params = new URLSearchParams({ cityId, mode, year: String(year), month: String(month) });
  return `/api/calendar/hijri/range?${params}`;
}

export async function readHijriCalendarRangeResponse(response) {
  let body = null;
  try { body = await response.json(); } catch { /* Use the HTTP status below. */ }
  if (!response.ok) {
    const error = new Error(body?.error || "The Hijri calendar range is unavailable.");
    error.status = response.status;
    error.code = body?.code || "RANGE_UNAVAILABLE";
    throw error;
  }
  return body;
}

function requestError(message, code = "INVALID_REQUEST") {
  return { message, code, status: null };
}

function networkError(error) {
  return {
    message: error?.message || "The Hijri calendar range is unavailable.",
    code: error?.code || "NETWORK_ERROR",
    status: error?.status ?? null,
  };
}

function requestKey(url) {
  return url;
}

/**
 * Fetch the server-resolved calendar range for one independently selected city.
 * This hook does not read or write the saved prayer location preference.
 */
export function useHijriCalendarRange({ cityId, mode, year, month, refreshOnFocus = true } = {}) {
  const request = useMemo(() => ({ cityId, mode, year, month }), [cityId, mode, year, month]);
  const url = useMemo(() => buildHijriCalendarRangeUrl(request), [request]);
  const key = requestKey(url);
  const [refreshToken, refresh] = useReducer((count) => count + 1, 0);
  const [state, setState] = useState({ key: null, data: null, error: null, loading: false, refreshing: false });
  const requestRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const retry = useCallback(() => {
    if (!key || requestRef.current?.key === key && requestRef.current.inFlight) return;
    refresh();
  }, [key]);

  useEffect(() => {
    if (!key) {
      requestRef.current = null;
      setState({ key: null, data: null, error: requestError("Select a valid calendar city and period."), loading: false, refreshing: false });
      return undefined;
    }

    const controller = new AbortController();
    const requestState = { key, controller, inFlight: true };
    requestRef.current = requestState;
    const previous = stateRef.current;
    const sameRequest = previous.key === key;
    setState({
      key,
      data: sameRequest ? previous.data : null,
      error: null,
      loading: !sameRequest || !previous.data,
      refreshing: sameRequest && Boolean(previous.data),
    });
    let timer;
    let active = true;

    const isCurrent = () => active && requestRef.current === requestState && !controller.signal.aborted;
    const scheduleRefresh = (data) => {
      const nextRolloverAt = data?.current?.nextRolloverAt;
      const rolloverDelay = Number.isFinite(nextRolloverAt) ? Math.max(1000, nextRolloverAt - Date.now()) : REFRESH_INTERVAL;
      const delay = Math.min(REFRESH_INTERVAL, rolloverDelay);
      timer = window.setTimeout(() => {
        if (!document.hidden) retry();
      }, delay);
    };

    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal });
        const data = await readHijriCalendarRangeResponse(response);
        if (!isCurrent()) return;
        setState({ key, data, error: null, loading: false, refreshing: false });
        scheduleRefresh(data);
      } catch (error) {
        if (!isCurrent()) return;
        setState((current) => ({
          ...current,
          key,
          error: networkError(error),
          loading: false,
          refreshing: false,
        }));
      } finally {
        if (requestRef.current === requestState) requestState.inFlight = false;
      }
    }

    const refreshOnVisible = () => { if (!document.hidden) retry(); };
    const refreshOnWindowFocus = () => retry();
    document.addEventListener("visibilitychange", refreshOnVisible);
    if (refreshOnFocus) window.addEventListener("focus", refreshOnWindowFocus);
    void load();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshOnVisible);
      if (refreshOnFocus) window.removeEventListener("focus", refreshOnWindowFocus);
      if (requestRef.current === requestState) requestRef.current = null;
    };
  }, [key, refreshToken, refreshOnFocus, retry, url]);

  const current = state.key === key ? state : { key, data: null, error: null, loading: Boolean(key), refreshing: false };
  return {
    data: current.data,
    current: current.data?.current ?? null,
    loading: current.loading,
    refreshing: current.refreshing,
    error: current.error,
    retry,
    refresh: retry,
  };
}
