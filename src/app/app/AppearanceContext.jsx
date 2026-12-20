"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { readMobilePreference, writeMobilePreference } from "./mobilePreferences";

const AppearanceContext = createContext(null);
const choices = new Set(["light", "dark", "system"]);

function applyTheme(preference, systemDark) {
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  document.documentElement.dataset.mobileTheme = theme;
  return theme;
}

export function AppearanceProvider({ children }) {
  const [preference, setPreferenceState] = useState("system");
  const [theme, setTheme] = useState("light");
  const preferenceRef = useRef("system");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const saved = readMobilePreference("appearance");
    const initial = choices.has(saved) ? saved : "system";
    preferenceRef.current = initial;
    setPreferenceState(initial);
    setTheme(applyTheme(initial, media.matches));

    const handleSystemChange = (event) => {
      if (preferenceRef.current === "system") setTheme(applyTheme("system", event.matches));
    };
    media.addEventListener?.("change", handleSystemChange);
    return () => media.removeEventListener?.("change", handleSystemChange);
  }, []);

  const setPreference = useCallback((next) => {
    if (!choices.has(next)) return;
    preferenceRef.current = next;
    setPreferenceState(next);
    writeMobilePreference("appearance", next);
    setTheme(applyTheme(next, window.matchMedia("(prefers-color-scheme: dark)").matches));
  }, []);

  const value = useMemo(() => ({ preference, theme, setPreference }), [preference, theme, setPreference]);
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error("useAppearance must be used inside AppearanceProvider");
  return value;
}
