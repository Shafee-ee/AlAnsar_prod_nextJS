"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { detectLocation, LOCATION_FALLBACK, validateLocation } from "./locationService";
import { readMobilePreference, writeMobilePreference } from "../../mobilePreferences";
import { LOCATION_ID } from "@/lib/namazTimetable";

const LocationContext = createContext(null);

export function AppLocationProvider({ children }) {
  const [location, setLocation] = useState(LOCATION_FALLBACK);
  const [calendarCity, setCalendarCity] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = readMobilePreference("location");
      if (stored) setLocation(validateLocation(JSON.parse(stored)));
    } catch { /* Use Mangaluru when storage is unavailable or invalid. */ }
    const calendar = readMobilePreference("calendarCity");
    if (LOCATION_ID.test(calendar)) setCalendarCity(calendar);
    setReady(true);
  }, []);

  const selectLocation = useCallback((next) => {
    const validated = validateLocation(next);
    setLocation(validated);
    writeMobilePreference("location", JSON.stringify(validated));
    return validated;
  }, []);

  const detectCurrentLocation = useCallback(async (language) => selectLocation(await detectLocation(language)), [selectLocation]);
  const selectCalendarCity = useCallback((id) => {
    const selected = LOCATION_ID.test(id) ? id : "";
    setCalendarCity(selected);
    writeMobilePreference("calendarCity", selected);
  }, []);
  const value = useMemo(() => ({ location, ready, selectLocation, detectCurrentLocation, calendarCity, selectCalendarCity }),
    [location, ready, selectLocation, detectCurrentLocation, calendarCity, selectCalendarCity]);
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useAppLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error("useAppLocation must be used inside AppLocationProvider");
  return context;
}
