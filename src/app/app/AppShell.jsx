"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  BookOpen,
  Globe,
  MessageCircleQuestion,
  Send,
  Star,
} from "lucide-react";
import { useAppLanguage } from "./AppLanguageContext";
import { useAuth } from "@/components/AuthProvider";
import PrayerAndQiblaCard from "./features/prayer/PrayerAndQiblaCard";
import FeaturedCarousel from "./features/articles/FeaturedCarousel";
import LatestDigiPaperCard from "./features/digipaper/LatestDigiPaperCard";
import HijriDatesCard from "./features/HijriDatesCard";
import MobileSelect from "./components/MobileSelect";
import { QUESTION_OF_DAY_INITIAL_STATE, questionOfDayFailure, questionOfDaySuccess } from "@/lib/questionOfDayClientState";

const copy = {
  en: {
    brand: "AL ANSAR WEEKLY",
    tagline: "Knowledge for everyday life",
    language: "Language",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "Home",
    askTitle: "Ask a Question",
    askIntro: "Search trusted answers before submitting a new question.",
    questionPlaceholder: "Search questions and answers…",
    askButton: "Search",
    questionOfDay: "Question of the Day",
    dailyQuestionLoading: "Loading today’s question…",
    dailyQuestionUnavailable: "Today’s question is unavailable.",
    dailyQuestionError: "Could not load today’s question.",
    dailyQuestionRetry: "Retry",
    featured: "TODAY’S FEATURE",
    library: "Islamic Library",
    libraryIntro: "Quran, duas, adkar and more",
  },
  kn: {
    brand: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ",
    tagline: "ದೈನಂದಿನ ಜೀವನಕ್ಕೆ ಜ್ಞಾನ",
    language: "ಭಾಷೆ",
    english: "English",
    kannada: "ಕನ್ನಡ",
    home: "ಮುಖಪುಟ",
    askTitle: "ಪ್ರಶ್ನೆ ಕೇಳಿ",
    askIntro: "ಹೊಸ ಪ್ರಶ್ನೆ ಸಲ್ಲಿಸುವ ಮೊದಲು ವಿಶ್ವಾಸಾರ್ಹ ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ.",
    questionPlaceholder: "ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ಉತ್ತರಗಳನ್ನು ಹುಡುಕಿ…",
    askButton: "ಹುಡುಕಿ",
    questionOfDay: "ದಿನದ ಪ್ರಶ್ನೆ",
    dailyQuestionLoading: "ಇಂದಿನ ಪ್ರಶ್ನೆ ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
    dailyQuestionUnavailable: "ಇಂದಿನ ಪ್ರಶ್ನೆ ಲಭ್ಯವಿಲ್ಲ.",
    dailyQuestionError: "ಇಂದಿನ ಪ್ರಶ್ನೆಯನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    dailyQuestionRetry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    featured: "ಇಂದಿನ ವಿಶೇಷ",
    library: "ಇಸ್ಲಾಮಿಕ್ ಗ್ರಂಥಾಲಯ",
    libraryIntro: "ಕುರ್‌ಆನ್, ದುಆ, ಅದ್ಕಾರ್ ಮತ್ತು ಇನ್ನಷ್ಟು",
  },
};

export function AppHeader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, ready, setLanguage } = useAppLanguage();
  const session = useAuth();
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
    <header className="app-masthead relative isolate w-full overflow-hidden text-white">
      <svg
        viewBox="0 0 430 205"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="masthead-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#06366C" />
            <stop offset="0.55" stopColor="#0B4E8B" />
            <stop offset="1" stopColor="#06366C" />
          </linearGradient>
          <pattern
            id="masthead-geometry"
            width="38"
            height="38"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M19 1 28 10 37 19 28 28 19 37 10 28 1 19 10 10Z M19 1V37 M1 19H37 M10 10 28 28 M28 10 10 28"
              fill="none"
              stroke="#4CA3CE"
              strokeWidth="1"
              opacity=".48"
            />
          </pattern>
          <clipPath id="masthead-arch-clip">
            <path d="M0 205V171C4 151 13 141 28 135 26 112 40 97 61 91 61 67 77 52 101 47 106 19 126 3 157 2H273C304 3 324 19 329 47 353 52 369 67 369 91 390 97 404 112 402 135 417 141 426 151 430 171V205Z" />
          </clipPath>
        </defs>
        <rect width="430" height="205" fill="#073768" />
        <rect
          width="430"
          height="205"
          fill="url(#masthead-geometry)"
          opacity=".78"
        />
        <path
          d="M0 205V171C4 151 13 141 28 135 26 112 40 97 61 91 61 67 77 52 101 47 106 19 126 3 157 2H273C304 3 324 19 329 47 353 52 369 67 369 91 390 97 404 112 402 135 417 141 426 151 430 171V205Z"
          fill="url(#masthead-blue)"
          stroke="#E8C77D"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <g clipPath="url(#masthead-arch-clip)" opacity=".13">
          <path d="M0 0H1051V212H0Z" fill="url(#masthead-geometry)" />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-start pt-[22px] text-center">
        <Link
          href="/app"
          aria-label={t.home}
          className="flex flex-col items-center"
        >
          <Image
            src="/favicon-32x32.png"
            alt=""
            width={46}
            height={46}
            className="h-[40px] w-[40px] rounded-md border border-white/70 object-contain p-1"
            aria-hidden="true"
          />
          <span className="mt-2 font-serif text-[23px] font-semibold leading-7 tracking-[0.025em] text-white">
            {t.brand}
          </span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white/90">
            {t.tagline}
          </span>
        </Link>
      </div>
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1">
        <Globe size={12} aria-hidden="true" />
        <MobileSelect label={t.language} value={language}
          onChange={setLanguage} compact className="w-[76px]"
          options={[{ value: "en", label: t.english }, { value: "kn", label: t.kannada }]} />
      </div>
    </header>
  );
}

export function AppHomeScreen() {
  const { language } = useAppLanguage();
  const t = copy[language];
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [questionOfDayState, setQuestionOfDayState] = useState(QUESTION_OF_DAY_INITIAL_STATE);
  const [questionRetry, setQuestionRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setQuestionOfDayState(QUESTION_OF_DAY_INITIAL_STATE);
    fetch(`/api/question-of-day?lang=${language}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Question of the Day unavailable")))
      .then((data) => { if (!controller.signal.aborted) setQuestionOfDayState(questionOfDaySuccess(data)); })
      .catch(() => { if (!controller.signal.aborted) setQuestionOfDayState(questionOfDayFailure()); });
    return () => controller.abort();
  }, [language, questionRetry]);

  const questionOfDay = questionOfDayState.question;

  function openQuestion(event) {
    event.preventDefault();
    const value = question.trim();
    if (value) router.push(`/app/qna?query=${encodeURIComponent(value)}`);
  }

  return (
    <main className="app-home min-h-[calc(100dvh-190px)] w-full min-w-0 bg-[linear-gradient(180deg,#0B477F_0%,#1C649D_48%,#8CB1CA_100%)] px-[14px] pt-1 text-[#27364A]">
      <div className="space-y-[10px]">
        <PrayerAndQiblaCard />

        <HijriDatesCard language={language} />

        <section
          aria-labelledby="ask-heading"
          className="relative overflow-hidden rounded-[23px] border border-[#DCE4ED] bg-[#FCFCFD] shadow-[0_9px_24px_rgba(20,44,84,0.12)]"
        >
          <span
            className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-45"
            aria-hidden="true"
          />
          <div className="relative z-10 p-[12px]">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#15558C] text-[#15558C]">
                <MessageCircleQuestion
                  size={27}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </span>
              <span>
                <h2
                  id="ask-heading"
                  className="font-serif text-[30px] font-semibold leading-9 tracking-[-.025em] text-[#104B84]"
                >
                  {t.askTitle}
                </h2>
                <p className="mt-0.5 text-[12px] leading-[18px] text-[#344B63]">
                  {t.askIntro}
                </p>
              </span>
            </div>
            <form
              onSubmit={openQuestion}
              className="relative z-10 mt-2.5 flex h-[50px] items-center gap-2 rounded-full border border-[#D3D9E1] bg-white p-1.5 shadow-[0_3px_8px_rgba(20,44,84,0.14)] focus-within:border-[#9DB1CA]"
            >
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                aria-label={t.questionPlaceholder}
                placeholder={t.questionPlaceholder}
                className="min-w-0 flex-1 bg-transparent px-2.5 text-[14px] text-[#26384F] outline-none placeholder:text-[#8996A5]"
              />
              <button
                type="submit"
                disabled={!question.trim()}
                className="inline-flex h-[39px] shrink-0 items-center gap-2 rounded-full bg-[#0C5598] px-4 text-[13px] font-semibold text-white shadow-sm transition active:bg-[#1D3D6A] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send size={15} aria-hidden="true" />
                {t.askButton}
              </button>
            </form>
          </div>
          <div className="flex min-h-[54px] items-center gap-3 border-t border-[#C9CED4] bg-transparent px-[12px] py-1.5">
            <Star
              size={22}
              className="shrink-0 text-[#15558C]"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-[15px] font-bold text-[#104B84]">
                {t.questionOfDay}
              </span>
              {questionOfDayState.status === "error" ? <span className="mt-0.5 flex items-center gap-2 font-serif text-[14px] font-semibold leading-[18px] text-[#142C54]"><span>{t.dailyQuestionError}</span><button type="button" onClick={() => setQuestionRetry((value) => value + 1)} className="shrink-0 rounded-full bg-[#15558C] px-2.5 py-1 text-[11px] font-sans text-white">{t.dailyQuestionRetry}</button></span> : <Link href={questionOfDay?.id ? `/app/qna?answer=${encodeURIComponent(questionOfDay.id)}` : "/app/qna"} className="mt-0.5 block font-serif text-[14px] font-semibold leading-[18px] text-[#142C54]">{questionOfDayState.status === "loading" ? t.dailyQuestionLoading : questionOfDayState.status === "unavailable" ? t.dailyQuestionUnavailable : questionOfDay.question}</Link>}
            </span>
            {questionOfDayState.status !== "error" && <ChevronRight
              size={22}
              className="shrink-0 text-[#104B84]"
              aria-hidden="true"
            />}
          </div>
        </section>

        <Link href="/app/library" className="flex min-h-[68px] items-center gap-3 rounded-[23px] border border-[#E8C77D] bg-[#FCFCFD] px-4 shadow-[0_9px_24px_rgba(20,44,84,0.12)] active:bg-[#F0F4F8]">
          <span className="grid size-11 shrink-0 place-items-center rounded-full border-[3px] border-[#15558C] text-[#15558C]"><BookOpen size={25} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block font-serif text-xl font-bold text-[#104B84]">{t.library}</span><span className="block text-xs text-[#42566E]">{t.libraryIntro}</span></span>
          <ChevronRight size={21} className="shrink-0 text-[#104B84]" aria-hidden="true" />
        </Link>

        <div className="grid grid-cols-2 gap-[10px]">
          <FeaturedCarousel language={language} hadees />
          <FeaturedCarousel language={language} />
          <LatestDigiPaperCard language={language} />
        </div>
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
