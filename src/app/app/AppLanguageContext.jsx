"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { readMobilePreference, writeMobilePreference } from "./mobilePreferences";

const AppLanguageContext = createContext(null);

export function AppLanguageProvider({ children }) {
  const [language, setLanguage] = useState("en");

  const [ready, setReady] = useState(false);

  useEffect(() => {
    const linkedLanguage = new URLSearchParams(window.location.search).get("lang");
    const savedLanguage = readMobilePreference("language");
    const initial = linkedLanguage === "en" || linkedLanguage === "kn" ? linkedLanguage : savedLanguage;
    if (initial === "en" || initial === "kn") {
      setLanguage(initial);
      if (window.location.pathname !== "/app/dev/prayer-card-preview") writeMobilePreference("language", initial);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const previousDocumentLanguage = document.documentElement.lang;
    document.documentElement.lang = language;

    return () => {
      document.documentElement.lang = previousDocumentLanguage;
    };
  }, [language]);

  function changeLanguage(nextLanguage) {
    if (nextLanguage !== "en" && nextLanguage !== "kn") return;
    setLanguage(nextLanguage);
    writeMobilePreference("language", nextLanguage);
  }

  return (
    <AppLanguageContext.Provider value={{ language, ready, setLanguage: changeLanguage }}>
      {children}
    </AppLanguageContext.Provider>
  );
}

export function useAppLanguage() {
  const context = useContext(AppLanguageContext);
  if (!context) {
    throw new Error("useAppLanguage must be used inside AppLanguageProvider");
  }
  return context;
}
