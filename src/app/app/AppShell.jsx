"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Globe,
  MapPin,
  MessageCircleQuestion,
  Send,
  Layers3,
  Star,
  UserRound,
} from "lucide-react";
import { useAppLanguage } from "./AppLanguageContext";
import PrayerAndQiblaCard from "./features/prayer/PrayerAndQiblaCard";

const copy = {
  en: {
    brand: "AL ANSAR WEEKLY", tagline: "Knowledge for everyday life", language: "Language", english: "English", kannada: "ಕನ್ನಡ", home: "Home",
    hijriToday: "18 Jumada II 1448 AH",
    hijriDates: "Hijri Dates", selectCity: "My Location", cities: ["Mangaluru", "Bengaluru", "Delhi", "Dubai"], hijriDatesFull: ["1 Sha’ban 1448", "1 Sha’ban 1448", "30 Rajab 1448", "1 Sha’ban 1448"],
    askTitle: "Ask a Question", askIntro: "Get answers from authentic Islamic sources.", questionPlaceholder: "Type your question…", askButton: "Ask", questionOfDay: "Question of the Day", dailyQuestion: "What is the best way to show gratitude in daily life?", featured: "TODAY’S FEATURE",
    articleOfDay: "Article of the Day", readArticle: "Read article", articleFallback: "Thoughtful reading from Al Ansar Weekly", hadithOfDay: "Hadith of the Day", hadithText: "Actions are judged by intentions.", hadithSource: "Sahih al-Bukhari 1", readHadith: "Read hadith", sample: "A daily reflection",
    profile: "Profile", submitted: "Submitted", saved: "Saved",
  },
  kn: {
    brand: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ", tagline: "ದೈನಂದಿನ ಜೀವನಕ್ಕೆ ಜ್ಞಾನ", language: "ಭಾಷೆ", english: "English", kannada: "ಕನ್ನಡ", home: "ಮುಖಪುಟ",
    hijriToday: "18 ಜುಮಾದಾ II 1448 ಹಿ.",
    hijriDates: "ಹಿಜ್ರಿ ದಿನಾಂಕಗಳು", selectCity: "ನಗರ ಆಯ್ಕೆಮಾಡಿ", cities: ["ಮಂಗಳೂರು", "ಬೆಂಗಳೂರು", "ದೆಹಲಿ", "ದುಬೈ"], hijriDatesFull: ["1 ಶಅಬಾನ್ 1448 ಹಿ.", "1 ಶಅಬಾನ್ 1448 ಹಿ.", "30 ರಜಬ್ 1448 ಹಿ.", "1 ಶಅಬಾನ್ 1448 ಹಿ."],
    askTitle: "ಪ್ರಶ್ನೆ ಕೇಳಿ", askIntro: "ವಿಶ್ವಾಸಾರ್ಹ ಇಸ್ಲಾಮಿಕ್ ಮೂಲಗಳಿಂದ ಉತ್ತರಗಳನ್ನು ಪಡೆಯಿರಿ.", questionPlaceholder: "ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ…", askButton: "ಕೇಳಿ", questionOfDay: "ದಿನದ ಪ್ರಶ್ನೆ", dailyQuestion: "ದೈನಂದಿನ ಜೀವನದಲ್ಲಿ ಕೃತಜ್ಞತೆಯನ್ನು ಹೇಗೆ ತೋರಿಸಬಹುದು?", featured: "ಇಂದಿನ ವಿಶೇಷ",
    articleOfDay: "ದಿನದ ಲೇಖನ", readArticle: "ಲೇಖನ ಓದಿ", articleFallback: "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆಯ ಚಿಂತನಪೂರ್ಣ ಓದು", hadithOfDay: "ದಿನದ ಹದೀಸ್", hadithText: "ಕರ್ಮಗಳು ನಿಯ್ಯತ್‌ಗಳ ಆಧಾರದ ಮೇಲೆ ನಿರ್ಧರಿಸಲ್ಪಡುತ್ತವೆ.", hadithSource: "ಸಹೀಹ್ ಅಲ್ ಬುಖಾರಿ 1", readHadith: "ಹದೀಸ್ ಓದಿ", sample: "ದಿನದ ಚಿಂತನೆ",
    profile: "ಪ್ರೊಫೈಲ್", submitted: "ಸಲ್ಲಿಸಿದವು", saved: "ಉಳಿಸಿದವು",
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
    <header className="app-masthead relative isolate w-full overflow-hidden text-white">
      <svg viewBox="0 0 430 205" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="masthead-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#06366C" />
            <stop offset="0.55" stopColor="#0B4E8B" />
            <stop offset="1" stopColor="#06366C" />
          </linearGradient>
          <pattern id="masthead-geometry" width="38" height="38" patternUnits="userSpaceOnUse">
            <path d="M19 1 28 10 37 19 28 28 19 37 10 28 1 19 10 10Z M19 1V37 M1 19H37 M10 10 28 28 M28 10 10 28" fill="none" stroke="#4CA3CE" strokeWidth="1" opacity=".48" />
          </pattern>
          <clipPath id="masthead-arch-clip">
            <path d="M0 205V171C4 151 13 141 28 135 26 112 40 97 61 91 61 67 77 52 101 47 106 19 126 3 157 2H273C304 3 324 19 329 47 353 52 369 67 369 91 390 97 404 112 402 135 417 141 426 151 430 171V205Z" />
          </clipPath>
        </defs>
        <rect width="430" height="205" fill="#073768" />
        <rect width="430" height="205" fill="url(#masthead-geometry)" opacity=".78" />
        <path d="M0 205V171C4 151 13 141 28 135 26 112 40 97 61 91 61 67 77 52 101 47 106 19 126 3 157 2H273C304 3 324 19 329 47 353 52 369 67 369 91 390 97 404 112 402 135 417 141 426 151 430 171V205Z" fill="url(#masthead-blue)" stroke="#E8C77D" strokeWidth="1.6" strokeLinejoin="round" />
        <g clipPath="url(#masthead-arch-clip)" opacity=".13">
          <path d="M0 0H1051V212H0Z" fill="url(#masthead-geometry)" />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-start pt-[22px] text-center">
        <Link href="/app" aria-label={t.home} className="flex flex-col items-center">
          <Image src="/favicon-32x32.png" alt="" width={46} height={46} className="h-[40px] w-[40px] rounded-md border border-white/70 object-contain p-1" aria-hidden="true" />
          <span className="mt-2 font-serif text-[23px] font-semibold leading-7 tracking-[0.025em] text-white">{t.brand}</span>
          <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-white/90">{t.tagline}</span>
        </Link>
      </div>
      <label className="absolute right-3 top-3 z-10 flex h-6 items-center gap-1 rounded-full border border-white/50 bg-[#0A477F]/55 px-2">
        <span className="sr-only">{t.language}</span>
        <Globe size={12} aria-hidden="true" />
        <select aria-label={t.language} value={language} onChange={(event) => setLanguage(event.target.value)} className="appearance-none bg-transparent pr-0.5 text-[10px] font-medium leading-none text-white outline-none">
          <option value="en" className="text-[#142C54]">{t.english}</option><option value="kn" className="text-[#142C54]">{t.kannada}</option>
        </select>
        <ChevronDown size={10} aria-hidden="true" />
      </label>
    </header>
  );
}

export function AppHomeScreen() {
  const { language } = useAppLanguage();
  const t = copy[language];
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [selectedCity, setSelectedCity] = useState(0);
  const [article, setArticle] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/articles?lang=${language}`)
      .then((response) => response.json())
      .then(({ articles = [] }) => {
        if (!active) return;
        const published = articles.filter((item) => item.status === "published");
        setArticle(published.find((item) => item.isFeatured) || published[0] || null);
      })
      .catch(() => { if (active) setArticle(null); });
    return () => { active = false; };
  }, [language]);

  const articleHref = article?.slug ? `/article/${encodeURIComponent(article.slug)}?lang=${language}` : "/app/articles";

  function openQuestion(event) {
    event.preventDefault();
    router.push(`/app/qna/submit?question=${encodeURIComponent(question.trim())}`);
  }

  return (
    <main className="app-home min-h-[calc(100dvh-190px)] w-full min-w-0 bg-[linear-gradient(180deg,#0B477F_0%,#1C649D_48%,#8CB1CA_100%)] px-[14px] pb-[calc(5rem+env(safe-area-inset-bottom))] pt-1 text-[#27364A]">
      <div className="space-y-[10px]">
        <PrayerAndQiblaCard />

        <section aria-labelledby="hijri-heading" className="rounded-[22px] border border-[#E4E8ED] bg-[#FCFCFD] p-[10px] shadow-[0_6px_18px_rgba(20,44,84,0.11)]">
          <div className="flex items-center justify-between gap-2"><h2 id="hijri-heading" className="flex items-center gap-2 font-serif text-[21px] font-bold text-[#104B84]"><CalendarDays size={24} className="text-[#15558C]" aria-hidden="true"/>{t.hijriDates}</h2><span className="flex items-center gap-1 text-[11px] font-medium text-[#142C54]"><MapPin size={15} aria-hidden="true"/>{t.selectCity}<ChevronDown size={14} aria-hidden="true"/></span></div>
          <div className="mt-2 grid grid-cols-4">
            {t.cities.map((city, index) => <button key={city} type="button" onClick={() => setSelectedCity(index)} aria-pressed={selectedCity === index} className="flex min-w-0 flex-col items-center border-r border-[#D8E0E8] px-1 py-1.5 text-center last:border-r-0"><span className={`block whitespace-nowrap text-[11px] font-bold ${selectedCity === index ? "text-[#0C5598]" : "text-[#104B84]"}`}>{city}</span><span className="mt-1 block whitespace-nowrap text-[9px] tabular-nums text-[#243957]">{t.hijriDatesFull[index]}</span><span className={`mt-1 h-[2px] w-6 rounded-full ${selectedCity === index ? "bg-[#0C5598]" : "bg-transparent"}`} aria-hidden="true" /></button>)}
          </div>
        </section>

        <section aria-labelledby="ask-heading" className="relative overflow-hidden rounded-[23px] border border-[#DCE4ED] bg-[#FCFCFD] shadow-[0_9px_24px_rgba(20,44,84,0.12)]">
          <span className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-45" aria-hidden="true" />
          <div className="relative z-10 p-[12px]">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border-[3px] border-[#15558C] text-[#15558C]"><MessageCircleQuestion size={27} strokeWidth={1.8} aria-hidden="true"/></span>
              <span><h2 id="ask-heading" className="font-serif text-[30px] font-semibold leading-9 tracking-[-.025em] text-[#104B84]">{t.askTitle}</h2><p className="mt-0.5 text-[12px] leading-[18px] text-[#344B63]">{t.askIntro}</p></span>
            </div>
            <form onSubmit={openQuestion} className="relative z-10 mt-2.5 flex h-[50px] items-center gap-2 rounded-full border border-[#D3D9E1] bg-white p-1.5 shadow-[0_3px_8px_rgba(20,44,84,0.14)] focus-within:border-[#9DB1CA]">
              <input value={question} onChange={(event) => setQuestion(event.target.value)} aria-label={t.questionPlaceholder} placeholder={t.questionPlaceholder} className="min-w-0 flex-1 bg-transparent px-2.5 text-[14px] text-[#26384F] outline-none placeholder:text-[#8996A5]" />
              <button type="submit" className="inline-flex h-[39px] shrink-0 items-center gap-2 rounded-full bg-[#0C5598] px-4 text-[13px] font-semibold text-white shadow-sm transition active:bg-[#1D3D6A]"><Send size={15} aria-hidden="true"/>{t.askButton}</button>
            </form>
          </div>
          <Link href="/app/qna" className="flex min-h-[54px] items-center gap-3 border-t border-[#C9CED4] bg-transparent px-[12px] py-1.5 transition active:bg-[#F0F4F8]">
            <Star size={22} className="shrink-0 text-[#15558C]" aria-hidden="true"/>
            <span className="min-w-0 flex-1"><span className="block font-serif text-[15px] font-bold text-[#104B84]">{t.questionOfDay}</span><span className="mt-0.5 block font-serif text-[14px] font-semibold leading-[18px] text-[#142C54]">{t.dailyQuestion}</span></span>
            <ChevronRight size={22} className="shrink-0 text-[#104B84]" aria-hidden="true"/>
          </Link>
        </section>

        <section aria-label={`${t.articleOfDay} and ${t.hadithOfDay}`} className="grid grid-cols-1 gap-[10px]">
          <article className="relative h-[210px] overflow-hidden rounded-[20px] border-2 border-white/90 bg-[#123A61] shadow-[0_6px_18px_rgba(20,44,84,0.2)]">
            <Link href={articleHref} className="relative flex h-full min-h-[210px] flex-col justify-between overflow-hidden p-[16px] text-white">
              {article?.coverImage && <Image src={article.coverImage} alt="" fill sizes="(max-width: 640px) 50vw, 240px" className="object-cover"/>}
              {article?.coverImage && <span className="absolute inset-0 bg-gradient-to-t from-[#061B33]/95 via-[#061B33]/60 to-[#061B33]/35" aria-hidden="true"/>}
              <span className="relative z-10 flex items-center gap-2 font-serif text-[17px] font-semibold leading-6"><BookOpen size={22} aria-hidden="true"/>{t.articleOfDay}</span>
              <span className="relative z-10 mt-auto block pt-2">
                <span className="app-article-title block font-serif text-[20px] font-semibold leading-6">{article?.title || t.articleFallback}</span>
                <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-[#123A61]">{t.readArticle}<ArrowRight size={16} aria-hidden="true"/></span>
              </span>
            </Link>
            <span className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-65" aria-hidden="true"/>
          </article>
          <article className="relative flex min-h-[230px] flex-col overflow-hidden rounded-[20px] border border-[#E4E8ED] bg-[#FCFCFD] p-[20px] shadow-[0_6px_18px_rgba(20,44,84,0.13)]">
            <span className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-50" aria-hidden="true"/>
            <h2 className="relative z-10 flex items-center gap-2 font-serif text-[17px] font-bold leading-6 text-[#104B84]"><Layers3 size={22} aria-hidden="true"/>{t.hadithOfDay}</h2>
            <p className="relative z-10 mt-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#7A6541]">{t.sample}</p>
            <p className="relative z-10 mt-7 flex-1 text-center font-serif text-[18px] leading-7 text-[#142C54]">“{t.hadithText}”</p>
            <p className="relative z-10 mt-5 border-t border-[#D9DEE6] pt-3 text-[13px] text-[#40536C]">{t.hadithSource}</p>
            <a href="https://sunnah.com/bukhari:1" target="_blank" rel="noreferrer" className="absolute bottom-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D9DEE6] bg-white text-[#15558C] shadow-sm" aria-label={t.readHadith}><ChevronRight size={20} aria-hidden="true"/></a>
          </article>
        </section>
      </div>

      <nav aria-label="Primary" className="app-bottom-nav fixed bottom-0 z-40 border-t border-white/15 bg-[#073768] px-5 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-2 text-white shadow-[0_-8px_24px_rgba(11,29,58,0.2)]">
        <div className="grid w-full grid-cols-3 gap-2">
          <Link href="/dashboard" className="flex flex-col items-center gap-1 rounded-xl py-1 text-white/95 transition active:bg-white/10"><UserRound size={27} aria-hidden="true"/><span className="font-serif text-[14px] font-semibold">{t.profile}</span></Link>
          <Link href="/dashboard?section=My%20questions" className="flex flex-col items-center gap-1 rounded-xl border-l border-white/30 py-1 text-white/95 transition active:bg-white/10"><ClipboardList size={27} aria-hidden="true"/><span className="font-serif text-[14px] font-semibold">{t.submitted}</span></Link>
          <Link href="/dashboard?section=Saved%20content" className="flex flex-col items-center gap-1 rounded-xl border-l border-white/30 py-1 text-white/95 transition active:bg-white/10"><Bookmark size={27} aria-hidden="true"/><span className="font-serif text-[14px] font-semibold">{t.saved}</span></Link>
        </div>
      </nav>
    </main>
  );
}

export function FeaturePlaceholder({ featureKey }) {
  const { language } = useAppLanguage();
  const names = { en: { articles: "Articles", digipaper: "DigiPaper", calendar: "Calendar", qibla: "Qibla" }, kn: { articles: "ಲೇಖನಗಳು", digipaper: "ಡಿಜಿಪೇಪರ್", calendar: "ಕ್ಯಾಲೆಂಡರ್", qibla: "ಕಿಬ್ಲಾ" } };
  const descriptions = { en: { articles: "Read articles and reflections.", digipaper: "Browse weekly digital editions.", calendar: "View dates and observances.", qibla: "A direction finder is coming later." }, kn: { articles: "ಲೇಖನಗಳು ಮತ್ತು ಚಿಂತನಗಳನ್ನು ಓದಿ.", digipaper: "ವಾರಪತ್ರಿಕೆಯ ಡಿಜಿಟಲ್ ಸಂಚಿಕೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ.", calendar: "ದಿನಾಂಕಗಳು ಮತ್ತು ಆಚರಣೆಗಳನ್ನು ವೀಕ್ಷಿಸಿ.", qibla: "ದಿಕ್ಕು ತೋರಿಸುವ ವೈಶಿಷ್ಟ್ಯವನ್ನು ಮುಂದೆ ಸೇರಿಸಲಾಗುತ್ತದೆ." } };
  return <main className="min-h-[calc(100dvh-68px)] w-full min-w-0 px-5 pb-10 pt-8 sm:px-7"><h1 className="font-serif text-2xl font-semibold text-[#142C54]">{names[language][featureKey]}</h1><p className="mt-3 text-sm leading-6 text-slate-600">{descriptions[language][featureKey]}</p></main>;
}
