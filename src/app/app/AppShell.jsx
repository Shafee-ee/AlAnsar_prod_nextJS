"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Globe } from "lucide-react";
import { useAppLanguage } from "./AppLanguageContext";
import PrayerAndQiblaCard from "./features/prayer/PrayerAndQiblaCard";
import LatestDigiPaperCard from "./features/digipaper/LatestDigiPaperCard";
import MobileSelect from "./components/MobileSelect";
import HomeHijriLocationRow from "./features/home/HomeHijriLocationRow";
import HomeQuestionSearch from "./features/home/HomeQuestionSearch";
import HomeQuickAccess from "./features/home/HomeQuickAccess";
import HomeLibraryGrid from "./features/home/HomeLibraryGrid";
import { HomeHadithSection, HomeLatestArticlesSection } from "./features/home/HomeEditorialSections";

const copy = {
  en: {
    brand: "Al Ansar Weekly",
    language: "Language",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "Home",
  },
  kn: {
    brand: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ",
    language: "ಭಾಷೆ",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "ಮುಖಪುಟ",
  },
};

export function AppHeader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, ready, setLanguage } = useAppLanguage();
  const t = copy[language];

  useEffect(() => {
    if (!ready || window.location.pathname !== pathname) return;
    window.localStorage.setItem("lang", language);
    const url = new URL(window.location.href);
    if (url.searchParams.get("lang") === language) return;
    url.searchParams.set("lang", language);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [language, pathname, ready, searchParams]);

  if (pathname.startsWith("/app/digipaper/")) return null;
  if (pathname === "/app/library" || pathname.startsWith("/app/library/category/")) return null;
  if (pathname === "/app/namaz" || pathname.startsWith("/app/namaz/")) return null;

  return (
    <header className="app-compact-header flex min-h-14 items-center justify-between gap-3 bg-[var(--mobile-header)] px-3 pb-2 text-[var(--mobile-on-header)]">
      <Link href="/app" aria-label={t.home} className="min-w-0 truncate text-[17px] font-semibold leading-6">{t.brand}</Link>
      <div className="shrink-0">
        <MobileSelect label={t.language} value={language}
          onChange={setLanguage} compact leadingIcon={Globe} className="w-[118px]"
          options={[{ value: "en", label: t.english }, { value: "kn", label: t.kannada }]} />
      </div>
    </header>
  );
}

export function AppHomeScreen() {
  return (
    <main className="app-home min-h-[calc(100dvh-68px)] w-full min-w-0 bg-[var(--mobile-page)] px-3 pb-4 pt-2 text-[var(--mobile-text)]">
      <div className="space-y-3">
        <HomeHijriLocationRow />
        <PrayerAndQiblaCard compact />
        <HomeQuestionSearch />
        <HomeQuickAccess />
        <HomeHadithSection />
        <div className="grid grid-cols-2 items-start gap-2">
          <HomeLatestArticlesSection />
          <LatestDigiPaperCard />
        </div>
        <HomeLibraryGrid />
      </div>
    </main>
  );
}

export function FeaturePlaceholder({ featureKey }) {
  const { language } = useAppLanguage();
  const names = {
    en: {
      articles: "Articles",
      digipaper: "DigiPaper",
      calendar: "Calendar",
      qibla: "Qibla",
    },
    kn: {
      articles: "ಲೇಖನಗಳು",
      digipaper: "ಡಿಜಿಪೇಪರ್",
      calendar: "ಕ್ಯಾಲೆಂಡರ್",
      qibla: "ಕಿಬ್ಲಾ",
    },
  };
  const descriptions = {
    en: {
      articles: "Read articles and reflections.",
      digipaper: "Browse weekly digital editions.",
      calendar: "View dates and observances.",
      qibla: "A direction finder is coming later.",
    },
    kn: {
      articles: "ಲೇಖನಗಳು ಮತ್ತು ಚಿಂತನಗಳನ್ನು ಓದಿ.",
      digipaper: "ವಾರಪತ್ರಿಕೆಯ ಡಿಜಿಟಲ್ ಸಂಚಿಕೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ.",
      calendar: "ದಿನಾಂಕಗಳು ಮತ್ತು ಆಚರಣೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ.",
      qibla: "ದಿಕ್ಕು ತೋರಿಸುವ ವೈಶಿಷ್ಟ್ಯವನ್ನು ಮುಂದೆ ಸೇರಿಸಲಾಗುತ್ತದೆ.",
    },
  };
  return (
    <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-5 pb-10 pt-8 sm:px-7">
      <h1 className="font-serif text-2xl font-semibold text-[#142C54]">
        {names[language][featureKey]}
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {descriptions[language][featureKey]}
      </p>
    </main>
  );
}
