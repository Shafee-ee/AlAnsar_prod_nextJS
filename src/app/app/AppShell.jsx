"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { BookOpen, CalendarDays, Compass, FileText, House, MessageCircleQuestion } from "lucide-react";
import { useAppLanguage } from "./AppLanguageContext";

const features = [
  { key: "qna", href: "/app/qna", icon: MessageCircleQuestion },
  { key: "articles", href: "/app/articles", icon: FileText },
  { key: "digipaper", href: "/app/digipaper", icon: BookOpen },
  { key: "calendar", href: "/app/calendar", icon: CalendarDays },
  { key: "qibla", href: "/app/qibla", icon: Compass },
];

const copy = {
  en: {
    brand: "AL ANSAR WEEKLY",
    tagline: "Knowledge for everyday life",
    language: "Language",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "Home",
    homeTitle: "Explore Al Ansar Weekly",
    homeIntro: "Choose a feature to get started.",
    features: {
      qna: ["Q&A", "Find answers in the Al Ansar Weekly archive."],
      articles: ["Articles", "Read articles and reflections."],
      digipaper: ["DigiPaper", "Browse weekly digital editions."],
      calendar: ["Calendar", "View dates and observances."],
      qibla: ["Qibla", "A direction finder is coming later."],
    },
  },
  kn: {
    brand: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ",
    tagline: "ದೈನಂದಿನ ಜೀವನಕ್ಕೆ ಜ್ಞಾನ",
    language: "ಭಾಷೆ",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "ಮುಖಪುಟ",
    homeTitle: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆಯನ್ನು ಅನ್ವೇಷಿಸಿ",
    homeIntro: "ಪ್ರಾರಂಭಿಸಲು ಒಂದು ವಿಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    features: {
      qna: ["ಪ್ರಶ್ನೋತ್ತರ", "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆಯ ಸಂಗ್ರಹದಲ್ಲಿ ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ."],
      articles: ["ಲೇಖನಗಳು", "ಲೇಖನಗಳು ಮತ್ತು ಚಿಂತನಗಳನ್ನು ಓದಿ."],
      digipaper: ["ಡಿಜಿಪೇಪರ್", "ವಾರಪತ್ರಿಕೆಯ ಡಿಜಿಟಲ್ ಸಂಚಿಕೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ."],
      calendar: ["ಕ್ಯಾಲೆಂಡರ್", "ದಿನಾಂಕಗಳು ಮತ್ತು ಆಚರಣೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ."],
      qibla: ["ಕಿಬ್ಲಾ", "ದಿಕ್ಕು ತೋರಿಸುವ ವೈಶಿಷ್ಟ್ಯವನ್ನು ಮುಂದೆ ಸೇರಿಸಲಾಗುತ್ತದೆ."],
    },
  },
};

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language, setLanguage } = useAppLanguage();
  const t = copy[language];

  useEffect(() => {
    if (searchParams.get("lang") === language) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("lang", language);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    window.localStorage.setItem("lang", language);
  }, [language, pathname, router, searchParams]);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {pathname !== "/app" && (
            <Link
              href="/app"
              aria-label={t.home}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"
            >
              <House size={19} aria-hidden="true" />
            </Link>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-wide text-[#142C54]">{t.brand}</p>
            <p className="truncate text-[11px] text-slate-500">{t.tagline}</p>
          </div>
        </div>
        <label className="shrink-0">
          <span className="sr-only">{t.language}</span>
          <select
            aria-label={t.language}
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm text-[#142C54]"
          >
            <option value="en">{t.english}</option>
            <option value="kn">{t.kannada}</option>
          </select>
        </label>
      </div>
    </header>
  );
}

export function AppHomeScreen() {
  const { language } = useAppLanguage();
  const t = copy[language];

  return (
    <main className="mx-auto min-h-[calc(100dvh-68px)] w-full max-w-lg px-5 pb-10 pt-8 text-slate-700 sm:px-7">
      <section className="mb-7">
        <h1 className="text-2xl font-semibold leading-tight text-[#142C54]">{t.homeTitle}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{t.homeIntro}</p>
      </section>

      <nav aria-label={t.home} className="grid grid-cols-1 gap-3">
        {features.map(({ key, href, icon: Icon }) => {
          const [name, description] = t.features[key];
          return (
            <Link
              key={key}
              href={href}
              className="flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition active:bg-slate-50"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#142C54]">
                <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-[#142C54]">{name}</span>
                <span className="mt-1 block text-sm leading-5 text-slate-600">{description}</span>
              </span>
            </Link>
          );
        })}
      </nav>
    </main>
  );
}

export function FeaturePlaceholder({ featureKey }) {
  const { language } = useAppLanguage();
  const t = copy[language];
  const [title, description] = t.features[featureKey];

  return (
    <main className="mx-auto min-h-[calc(100dvh-68px)] w-full max-w-lg px-5 pb-10 pt-8 sm:px-7">
      <h1 className="text-2xl font-semibold text-[#142C54]">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
    </main>
  );
}
