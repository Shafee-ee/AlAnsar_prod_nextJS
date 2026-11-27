"use client";

import { createContext, useContext, useEffect, useState } from "react";

const AppLanguageContext = createContext(null);

export function AppLanguageProvider({ children }) {
  const [language, setLanguage] = useState("en");

  useEffect(() => {
    const previousDocumentLanguage = document.documentElement.lang;
    document.documentElement.lang = language;

    const savedLanguage = window.localStorage.getItem("alansar-app-language");
    if (savedLanguage === "en" || savedLanguage === "kn") {
      setLanguage(savedLanguage);
    }

    return () => {
      document.documentElement.lang = previousDocumentLanguage;
    };
  }, [language]);

  function changeLanguage(nextLanguage) {
    if (nextLanguage !== "en" && nextLanguage !== "kn") return;
    setLanguage(nextLanguage);
    window.localStorage.setItem("alansar-app-language", nextLanguage);
  }

  return (
    <AppLanguageContext.Provider value={{ language, setLanguage: changeLanguage }}>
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
