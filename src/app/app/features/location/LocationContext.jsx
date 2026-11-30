"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { detectLocation, LOCATION_FALLBACK, LOCATION_STORAGE_KEY, validateLocation } from "./locationService";

const LocationContext = createContext(null);

export function AppLocationProvider({ children }) {
  const [location, setLocation] = useState(LOCATION_FALLBACK);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCATION_STORAGE_KEY);
      if (stored) setLocation(validateLocation(JSON.parse(stored)));
    } catch { /* Use Mangaluru when storage is unavailable or invalid. */ }
    setReady(true);
  }, []);

  const selectLocation = useCallback((next) => {
    const validated = validateLocation(next);
    setLocation(validated);
    try { window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(validated)); } catch { /* Storage may be disabled. */ }
    return validated;
  }, []);

  const detectCurrentLocation = useCallback(async (language) => selectLocation(await detectLocation(language)), [selectLocation]);
  const value = useMemo(() => ({ location, ready, selectLocation, detectCurrentLocation }), [location, ready, selectLocation, detectCurrentLocation]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useAppLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error("useAppLocation must be used inside AppLocationProvider");
  return context;
}
