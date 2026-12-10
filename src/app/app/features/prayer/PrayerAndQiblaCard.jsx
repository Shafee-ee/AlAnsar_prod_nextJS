"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Clock3, Compass, Landmark, MapPin, Settings2 } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker from "../location/LocationPicker";
import { ASR_SCHOOLS, bearingToKaaba, dateInTimeZone, fetchPrayerTimes, formatCountdown, getUpcomingPrayer, PRAYER_METHODS, PRAYER_NAMES, shiftDate } from "./prayerLogic";

const text = {
  en: { title: "Prayer Times", next: "Next prayer", qibla: "Qibla", facing: "Direction to Kaaba", settings: "Prayer calculation settings", method: "Calculation method", asr: "Asr convention", loading: "Loading…", unavailable: "Prayer times unavailable", noNext: "Next prayer unavailable", settingsTitle: "Calculation settings", close: "Close", date: (date, zone, compact = false) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
  kn: { title: "ನಮಾಝ್ ಸಮಯಗಳು", next: "ಮುಂದಿನ ನಮಾಝ್", qibla: "ಕಿಬ್ಲಾ", facing: "ಕಅಬಾದ ದಿಕ್ಕು", settings: "ನಮಾಝ್ ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", method: "ಲೆಕ್ಕಾಚಾರದ ವಿಧಾನ", asr: "ಅಸರ್ ಪದ್ಧತಿ", loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…", unavailable: "ನಮಾಝ್ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ", noNext: "ಮುಂದಿನ ನಮಾಝ್ ಲಭ್ಯವಿಲ್ಲ", settingsTitle: "ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", close: "ಮುಚ್ಚಿ", date: (date, zone, compact = false) => new Intl.DateTimeFormat("kn-IN", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
};
const prayerLabels = { en: PRAYER_NAMES, kn: ["ಫಜ್ರ್", "ದುಹರ್", "ಅಸರ್", "ಮಗ್ರಿಬ್", "ಇಶಾ"] };
const methodLabelsKn = { auto: "ಸ್ಥಳೀಯ ಪ್ರಾಧಿಕಾರಕ್ಕೆ ಹೊಂದುವ ವಿಧಾನ", 0: "ಜಾಫರಿ", 1: "ಕರಾಚಿ", 2: "ISNA", 3: "MWL", 4: "ಉಮ್ಮುಲ್ ಕುರಾ", 5: "ಈಜಿಪ್ಟ್", 99: "ಕಸ್ಟಮ್ (ಅಲ್-ಅಧಾನ್)" };
const schoolLabelsKn = { 0: "ಸಾಮಾನ್ಯ (ಶಾಫಿ, ಮಾಲಿಕಿ, ಹಂಬಲಿ)", 1: "ಹನಫಿ" };

function timeLabel(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return "—";
  let hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour %= 12;
  return `${hour || 12}:${match[2]}${match[3] && match[3] !== "00" ? `:${match[3]}` : ""} ${suffix}`;
}

function loadSetting(key, fallback) {
  try { return window.localStorage.getItem(key) || fallback; } catch { return fallback; }
}

export default function PrayerAndQiblaCard() {
  const { language } = useAppLanguage();
  const t = text[language];
  const { location, ready, selectLocation } = useAppLocation();
  const [showLocation, setShowLocation] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [method, setMethod] = useState("auto");
  const [school, setSchool] = useState("0");
  const [now, setNow] = useState(Date.now());
  const [todayData, setTodayData] = useState(null);
  const [tomorrowData, setTomorrowData] = useState(null);
  const [error, setError] = useState(false);
  const date = useMemo(() => dateInTimeZone(new Date(now), location.timeZone), [now, location.timeZone]);

  useEffect(() => { setMethod(loadSetting("alansar-prayer-method", "auto")); setSchool(loadSetting("alansar-prayer-asr-school", "0")); }, []);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    setTodayData(null); setTomorrowData(null); setError(false);
    async function refresh() {
      const [today, tomorrow] = await Promise.allSettled([
        fetchPrayerTimes(location, date, method, school),
        fetchPrayerTimes(location, shiftDate(date, 1), method, school),
      ]);
      if (!current) return;
      if (location.source === "device" && today.status === "fulfilled" && today.value.timeZone && today.value.timeZone !== location.timeZone) {
        selectLocation({ ...location, timeZone: today.value.timeZone });
        return;
      }
      setTodayData(today.status === "fulfilled" ? today.value : null);
      setError(today.status === "rejected");
      setTomorrowData(tomorrow.status === "fulfilled" ? tomorrow.value : null);
    }
    refresh();
    const interval = window.setInterval(refresh, 5 * 60 * 1000);
    return () => { current = false; window.clearInterval(interval); };
  }, [ready, location, date, method, school, selectLocation]);

  const upcoming = todayData ? getUpcomingPrayer({
    ...todayData.timings,
    tomorrowFajr: tomorrowData?.timings.Fajr,
    tomorrowTimeZone: tomorrowData?.timeZone,
  }, date, todayData.timeZone || location.timeZone, now) : null;
  const bearing = bearingToKaaba(location.latitude, location.longitude);
  const cityName = location.city + (location.country && location.country !== "India" ? `, ${location.country}` : "");
  const prayerNames = { en: PRAYER_NAMES, kn: ["ಫಜ್ರ್", "ದುಹರ್", "ಅಸರ್", "ಮಗ್ರಿಬ್", "ಇಶಾ"] };
  const nextName = upcoming ? prayerNames[language][PRAYER_NAMES.indexOf(upcoming.name)] : "—";

  function updateMethod(value) { setMethod(value); try { window.localStorage.setItem("alansar-prayer-method", value); } catch {} }
  function updateSchool(value) { setSchool(value); try { window.localStorage.setItem("alansar-prayer-asr-school", value); } catch {} }

  return <>
    <section aria-label={t.title} className="relative overflow-hidden rounded-[1.6rem] border border-[#E4E8ED] bg-white shadow-[0_8px_24px_rgba(20,44,84,0.06)]">
      <span className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-45" aria-hidden="true" />
      <div className="prayer-qibla-grid relative z-10 grid">
        <div className="min-w-0 p-[10px]">
          <h1 className="flex items-center gap-2 font-serif text-[21px] font-bold leading-7 text-[#104B84]"><Landmark size={25} className="shrink-0 text-[#15558C]" aria-hidden="true"/>{t.title}</h1>
          <div className="mt-2 flex items-center justify-between gap-1.5 text-[12px] text-[#172E51]">
            <button type="button" onClick={() => setShowLocation(true)} className="flex min-w-0 items-center gap-1 text-left underline-offset-2 hover:underline" aria-label={`${cityName}. Change location`}><MapPin size={16} className="shrink-0 text-[#15558C]" aria-hidden="true"/><span className="truncate">{cityName}</span></button>
            <span className="shrink-0 text-[11px] text-[#172E51]" aria-label={t.date(new Date(now), todayData?.timeZone || location.timeZone)}><span className="prayer-date-full">{t.date(new Date(now), todayData?.timeZone || location.timeZone)}</span><span className="prayer-date-compact">{t.date(new Date(now), todayData?.timeZone || location.timeZone, true)}</span></span>
            <button type="button" onClick={() => setShowSettings(true)} aria-label={t.settings} title={t.settings} className="shrink-0 rounded p-1 text-[#15558C] active:bg-[#EAF3FB]"><Settings2 size={15}/></button>
          </div>
          <div className="mt-2 grid grid-cols-5 divide-x divide-[#C9CED4] border-y border-[#D4D8DC] py-1">
            {PRAYER_NAMES.map((name, index) => { const tomorrowFajr = upcoming?.name === "Fajr" && upcoming.date !== date && name === "Fajr"; return <div key={name} aria-current={upcoming?.name === name ? "time" : undefined} className={`min-w-0 px-0 py-1.5 text-center ${upcoming?.name === name ? "rounded-[4px] bg-[#DFEDF9] font-semibold text-[#104B84]" : "text-[#132C51]"}`}><span className="prayer-time-name block text-[10px] font-medium">{prayerLabels[language][index]}</span><span className="prayer-time-value mt-0.5 block whitespace-nowrap text-[9px] font-semibold tabular-nums">{todayData ? timeLabel(tomorrowFajr ? tomorrowData?.timings.Fajr : todayData.timings[name]) : "—"}</span></div>; })}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[#142C54]"><Clock3 size={16} className="shrink-0 text-[#15558C]" aria-hidden="true"/><span>{t.next}: <strong className="font-semibold text-[#142C54]">{error ? t.unavailable : upcoming ? `${nextName} · ${formatCountdown(upcoming.at - now)}` : todayData ? t.noNext : t.loading}</strong></span></div>
          {todayData?.source && (
            <p className="mt-1 text-[10px] text-[#36516C]">
              {todayData.source === "jakim" ? (
                <a href="https://www.e-solat.gov.my/index.php?pageId=50&siteId=24" className="underline">
                  JAKIM · {todayData.zone}
                </a>
              ) : todayData.source === "muis" ? (
                <>
                  <a href="https://data.gov.sg/datasets/d_a6a206cba471fe04b62dd886ef5eaf22/view" className="underline">MUIS</a>
                  {" · "}
                  <a href="https://data.gov.sg/open-data-licence" className="underline">
                    {language === "kn" ? "ಮುಕ್ತ ದತ್ತಾಂಶ ಪರವಾನಗಿ" : "Open data licence"}
                  </a>
                </>
              ) : todayData.source === "manual" ? (todayData.sourceName || (language === "kn" ? "ನಮಾಝ್ ವೇಳಾಪಟ್ಟಿ" : "Namaz timetable")) : "Aladhan"}
            </p>
          )}
          {error && <span className="sr-only" role="status">{t.unavailable}</span>}
        </div>
        <Link href="/app/qibla" aria-label={`${t.qibla}: ${t.facing}`} className="flex min-w-0 flex-col items-center border-l border-[#D9DEE6] bg-white px-2 py-2 transition active:bg-[#F2F7FB] sm:px-3 sm:py-3">
          <h2 className="self-start flex items-center gap-1.5 font-serif text-[19px] font-bold text-[#104B84]"><Compass size={23}/>{t.qibla}</h2>
          <div className="mt-2 flex aspect-square w-full max-w-[104px] items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
              <circle cx="70" cy="70" r="58" fill="#FFFFFF" stroke="#2677AE" strokeWidth="3"/><circle cx="70" cy="70" r="48" fill="#F7FAFC" stroke="#B8D0DF" strokeWidth="1"/><circle cx="70" cy="70" r="39" fill="none" stroke="#B5C9D7" strokeDasharray="2 3"/>
              <text x="70" y="21" textAnchor="middle" fontSize="9" fontWeight="700" fill="#142C54">N</text><text x="119" y="73" textAnchor="middle" fontSize="9" fontWeight="700" fill="#142C54">E</text><text x="70" y="128" textAnchor="middle" fontSize="9" fontWeight="700" fill="#142C54">S</text><text x="21" y="73" textAnchor="middle" fontSize="9" fontWeight="700" fill="#142C54">W</text>
              <g transform={`rotate(${bearing} 70 70)`}><path d="M70 31 83 74 70 68 57 74Z" fill="#1763A0"/><path d="m70 31 0 37-13 6Z" fill="#77B5D5"/></g><circle cx="70" cy="70" r="5" fill="#1763A0" stroke="#FFFFFF" strokeWidth="2"/>
            </svg>
          </div>
          <span className="mt-0.5 text-center text-[10px] font-medium text-[#142C54]">{t.facing} · {Math.round(bearing)}°</span>
        </Link>
      </div>
    </section>
    {showLocation && <LocationPicker language={language} onClose={() => setShowLocation(false)}/>}
    {showSettings && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-[#071B32]/50 p-3 sm:items-center"><section role="dialog" aria-modal="true" aria-labelledby="prayer-settings-title" className="w-full max-w-[390px] rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><h2 id="prayer-settings-title" className="font-serif text-xl font-bold text-[#104B84]">{t.settingsTitle}</h2><button type="button" onClick={() => setShowSettings(false)} className="text-sm text-[#15558C]">{text[language].close}</button></div><label className="mt-4 block text-sm font-semibold text-[#27364A]">{t.method}<select value={method} onChange={(event) => updateMethod(event.target.value)} className="mt-1 block w-full rounded-lg border border-[#D3D9E1] bg-white px-3 py-2 text-sm">{PRAYER_METHODS.map((item) => <option key={item.id} value={item.id}>{language === "kn" ? methodLabelsKn[item.id] : item.label}</option>)}</select></label><label className="mt-4 block text-sm font-semibold text-[#27364A]">{todayData?.source === "manual" ? (language === "kn" ? "ಅಸರ್ ಮತ್ತು ಇಶಾ ಪದ್ಧತಿ" : "Asr and Isha convention") : t.asr}<select value={school} onChange={(event) => updateSchool(event.target.value)} className="mt-1 block w-full rounded-lg border border-[#D3D9E1] bg-white px-3 py-2 text-sm">{ASR_SCHOOLS.map((item) => <option key={item.id} value={item.id}>{language === "kn" ? schoolLabelsKn[item.id] : item.label}</option>)}</select></label></section></div>}
  </>;
}
