"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { readMobilePreference, writeMobilePreference } from "./mobilePreferences";
import { DEFAULT_COLOUR_THEME, resolveAppearancePreference, resolveColourTheme } from "./appearancePalettes";

const AppearanceContext = createContext(null);

function applyTheme(preference, systemDark, colourTheme = DEFAULT_COLOUR_THEME) {
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  document.documentElement.dataset.mobileTheme = theme;
  document.documentElement.dataset.mobileColorTheme = colourTheme;
  return theme;
}

export function AppearanceProvider({ children }) {
  const [preference, setPreferenceState] = useState("system");
  const [theme, setTheme] = useState("light");
  const [colourTheme, setColourThemeState] = useState(DEFAULT_COLOUR_THEME);
  const preferenceRef = useRef("system");
  const colourThemeRef = useRef(DEFAULT_COLOUR_THEME);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const saved = readMobilePreference("appearance");
    const initial = resolveAppearancePreference(saved);
    const savedColourTheme = readMobilePreference("colourTheme");
    const initialColourTheme = resolveColourTheme(savedColourTheme);
    preferenceRef.current = initial;
    colourThemeRef.current = initialColourTheme;
    setPreferenceState(initial);
    setColourThemeState(initialColourTheme);
    setTheme(applyTheme(initial, media.matches, initialColourTheme));

    const handleSystemChange = (event) => {
      if (preferenceRef.current === "system") setTheme(applyTheme("system", event.matches, colourThemeRef.current));
    };
    media.addEventListener?.("change", handleSystemChange);
    return () => media.removeEventListener?.("change", handleSystemChange);
  }, []);

  const setPreference = useCallback((next) => {
    if (resolveAppearancePreference(next) !== next) return;
    preferenceRef.current = next;
    setPreferenceState(next);
    writeMobilePreference("appearance", next);
    setTheme(applyTheme(next, window.matchMedia("(prefers-color-scheme: dark)").matches, colourThemeRef.current));
  }, []);

  const setColourTheme = useCallback((next) => {
    if (resolveColourTheme(next) !== next) return;
    colourThemeRef.current = next;
    setColourThemeState(next);
    writeMobilePreference("colourTheme", next);
    document.documentElement.dataset.mobileColorTheme = next;
  }, []);

  const value = useMemo(() => ({ preference, theme, setPreference, colourTheme, setColourTheme }), [preference, theme, setPreference, colourTheme, setColourTheme]);
  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error("useAppearance must be used inside AppearanceProvider");
  return value;
}
