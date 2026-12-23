"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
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
import { useHomeSnapshotStore, useHomeStoreRevision } from "./features/home/HomeSnapshotProvider";
import { currentHomeDateKey } from "./features/home/homeSnapshotStore";
import { useAppLocation } from "./features/location/LocationContext";
import { LOCATION_ID } from "@/lib/namazTimetable";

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
  const snapshots = useHomeSnapshotStore();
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
  if (pathname === "/app/tasbih" || pathname.startsWith("/app/tasbih/")) return null;
  if (pathname === "/app/qibla") return null;

  return (
    <header className="app-compact-header flex min-h-14 items-center justify-between gap-1.5 bg-[var(--mobile-header)] px-3 pb-1 text-[var(--mobile-on-header)]">
      <Link href="/app" aria-label={t.home} onClick={() => {
        snapshots.setUiState(`home:scroll:${language}`, 0);
        try { sessionStorage.setItem(`alansar-home-scroll:${language}`, "0"); } catch {}
        const homeScroller = document.querySelector(".app-home");
        if (homeScroller) homeScroller.scrollTop = 0;
      }} className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" className="relative size-[34px] shrink-0 overflow-hidden rounded-md bg-[#013783]">
          <Image src="/al-ansar-logo.png" alt="" width={1312} height={1199} priority
            className="absolute left-1/2 top-1/2 h-auto w-[45px] max-w-none -translate-x-1/2 -translate-y-1/2" />
        </span>
        <span className="min-w-0 truncate whitespace-nowrap text-[15px] font-semibold leading-5 tracking-tight">{t.brand}</span>
      </Link>
      <div className="shrink-0">
        <MobileSelect label={t.language} value={language}
          onChange={setLanguage} compact leadingIcon={Globe} className="w-[100px]"
          options={[{ value: "en", label: t.english }, { value: "kn", label: t.kannada }]} />
      </div>
    </header>
  );
}

export function AppHomeScreen() {
  const { language } = useAppLanguage();
  const { location } = useAppLocation();
  const snapshots = useHomeSnapshotStore();
  const revision = useHomeStoreRevision();
  const interacted = useRef(false);
  const restored = useRef(false);
  const restoring = useRef(false);
  const navigatingAway = useRef(false);
  const homeRef = useRef(null);
  const cityId = LOCATION_ID.test(location.id) ? location.id : "all";
  const scrollKey = `home:scroll:${language}`;

  useLayoutEffect(() => {
    const readyKeys = [
      `question-of-day:${language}:${currentHomeDateKey()}`,
      `articles:scope=hadees&lang=${language}`,
      `articles:scope=home-featured&lang=${language}`,
      "digipaper:latest:public:v1",
      `hijri-dates:${cityId}`,
    ];
    if (restored.current || readyKeys.some((key) => {
      const snapshot = snapshots.getSnapshot(key);
      return !snapshot.hasData && !snapshot.error;
    })) return;
    const home = document.querySelector(".app-home");
    let sessionTarget = null;
    try { sessionTarget = sessionStorage.getItem(`alansar-home-scroll:${language}`); } catch {}
    const target = Number(sessionTarget ?? snapshots.getUiState(scrollKey, 0)) || 0;
    if (!home || target <= 0) { restored.current = true; return; }
    if (!interacted.current) {
      restoring.current = true;
      home.scrollTop = target;
    }
    restored.current = true;
    const reconcile = window.requestAnimationFrame(() => {
      if (!interacted.current) home.scrollTop = target;
    });
    const unlock = window.setTimeout(() => { restoring.current = false; }, 100);
    return () => { window.cancelAnimationFrame(reconcile); window.clearTimeout(unlock); };
  }, [cityId, language, revision, scrollKey, snapshots]);

  useLayoutEffect(() => {
    const home = homeRef.current;
    return () => {
      if (!home || navigatingAway.current) return;
      snapshots.setUiState(scrollKey, home.scrollTop);
      try { sessionStorage.setItem(`alansar-home-scroll:${language}`, String(home.scrollTop)); } catch {}
    };
  }, [language, scrollKey, snapshots]);

  return (
    <main ref={homeRef} className="app-home min-h-[calc(100dvh-68px)] w-full min-w-0 bg-[var(--mobile-page)] px-3 pb-4 pt-2 text-[var(--mobile-text)]"
      onScroll={(event) => {
        if (!restored.current || restoring.current || navigatingAway.current) return;
        const position = event.currentTarget.scrollTop;
        snapshots.setUiState(scrollKey, position);
        try { sessionStorage.setItem(`alansar-home-scroll:${language}`, String(position)); } catch {}
      }}
      onClickCapture={(event) => {
        const anchor = event.target.closest?.("a[href]");
        if (anchor && new URL(anchor.href, window.location.href).pathname !== "/app") {
          navigatingAway.current = true;
          snapshots.setUiState(scrollKey, event.currentTarget.scrollTop);
          try { sessionStorage.setItem(`alansar-home-scroll:${language}`, String(event.currentTarget.scrollTop)); } catch {}
        }
      }}
      onWheel={() => { interacted.current = true; }} onTouchStart={() => { interacted.current = true; }}>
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
