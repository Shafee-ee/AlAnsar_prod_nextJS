"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Compass, Landmark, MapPin, Settings2 } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker from "../location/LocationPicker";
import { applyPrayerOffsets, bearingToKaaba, dateInTimeZone, formatCountdown, getUpcomingPrayer, PRAYER_NAMES, prayerRequestKey, shiftDate, watchEffectivePrayerTimes } from "./prayerLogic";
import { prayerLocationPreferenceKey } from "../../../../lib/prayerAdjustmentPreferences.js";
import { usePrayerAdjustmentPreferences } from "./usePrayerAdjustmentPreferences.js";
import PrayerCalculationSettings, { usePrayerCalculationSettings } from "./PrayerCalculationSettings.jsx";
import { prayerProgressBetween } from "./namazDashboard.js";
import { resolveCelestialPrayerSky } from "./celestialPrayerSky.js";

const CELESTIAL_SKY_STATES = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

function CelestialDecor({ state }) {
  return <svg viewBox="0 0 200 64" preserveAspectRatio="xMidYMid meet" className="celestial-prayer-decor" data-sky={state} aria-hidden="true">
    <g className="celestial-prayer-stars" fill="white">
      <circle cx="14" cy="18" r="1.1"/><circle cx="35" cy="44" r="1.2"/><circle cx="57" cy="12" r=".9"/><circle cx="76" cy="52" r="1"/><circle cx="124" cy="13" r="1.1"/><circle cx="146" cy="47" r=".9"/><circle cx="168" cy="20" r="1.2"/><circle cx="188" cy="42" r=".8"/>
    </g>
    <path className="celestial-prayer-moon" d="M96 8a22 22 0 1 0 20 34 18 18 0 0 1-20-34Z" fill="#F8E7BC" />
    <circle className="celestial-prayer-sun celestial-sun-sunrise" cx="100" cy="32" r="20" fill="#FFE0A0" />
    <circle className="celestial-prayer-sun celestial-sun-dhuhr" cx="100" cy="32" r="21" fill="#FFE39F" />
    <circle className="celestial-prayer-sun celestial-sun-asr" cx="100" cy="32" r="20" fill="#F8D393" />
    <circle className="celestial-prayer-sun celestial-sun-maghrib" cx="100" cy="32" r="19" fill="#FFC17A" />
  </svg>;
}

const text = {
  en: { title: "Prayer Times", next: "Next prayer", qibla: "Qibla", facing: "Direction to Kaaba", settings: "Prayer calculation settings", loading: "Loading…", unavailable: "Prayer times unavailable", noNext: "Next prayer unavailable", date: (date, zone, compact = false) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
  kn: { title: "ನಮಾಝ್ ಸಮಯಗಳು", next: "ಮುಂದಿನ ನಮಾಝ್", qibla: "ಕಿಬ್ಲಾ", facing: "ಕಅಬಾದ ದಿಕ್ಕು", settings: "ನಮಾಝ್ ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…", unavailable: "ನಮಾಝ್ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ", noNext: "ಮುಂದಿನ ನಮಾಝ್ ಲಭ್ಯವಿಲ್ಲ", date: (date, zone, compact = false) => new Intl.DateTimeFormat("kn-IN", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
};
const prayerLabels = { en: PRAYER_NAMES, kn: ["ಫಜ್ರ್", "ದುಹರ್", "ಅಸರ್", "ಮಗ್ರಿಬ್", "ಇಶಾ"] };

function timeLabel(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return "—";
  let hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour %= 12;
  return `${hour || 12}:${match[2]}${match[3] && match[3] !== "00" ? `:${match[3]}` : ""} ${suffix}`;
}

export default function PrayerAndQiblaCard({ compact = false }) {
  const { language } = useAppLanguage();
  const t = text[language];
  const { location, ready, selectLocation } = useAppLocation();
  const [showLocation, setShowLocation] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const { method, school, updateMethod, updateSchool } = usePrayerCalculationSettings();
  const [now, setNow] = useState(Date.now());
  const [yesterdayRecord, setYesterdayRecord] = useState(null);
  const [todayRecord, setTodayRecord] = useState(null);
  const [tomorrowRecord, setTomorrowRecord] = useState(null);
  const [celestialVisible, setCelestialVisible] = useState(false);
  const [error, setError] = useState(false);
  const watchersRef = useRef([]);
  const celestialCardRef = useRef(null);
  const date = useMemo(() => dateInTimeZone(new Date(now), location.timeZone), [now, location.timeZone]);
  const yesterdayDate = shiftDate(date, -1);
  const yesterdayKey = useMemo(() => prayerRequestKey(location, yesterdayDate, method, school), [location, yesterdayDate, method, school]);
  const todayKey = useMemo(() => prayerRequestKey(location, date, method, school), [location, date, method, school]);
  const tomorrowDate = shiftDate(date, 1);
  const tomorrowKey = useMemo(() => prayerRequestKey(location, tomorrowDate, method, school), [location, tomorrowDate, method, school]);
  const yesterdayData = yesterdayRecord?.key === yesterdayKey ? yesterdayRecord.value : null;
  const todayData = todayRecord?.key === todayKey ? todayRecord.value : null;
  const tomorrowData = tomorrowRecord?.key === tomorrowKey ? tomorrowRecord.value : null;
  const celestialSky = useMemo(() => resolveCelestialPrayerSky({ now, yesterday: yesterdayData, today: todayData, tomorrow: tomorrowData }), [now, yesterdayData, todayData, tomorrowData]);
  const locationKey = useMemo(() => prayerLocationPreferenceKey(location), [location]);
  const validateAdjustment = useCallback((key, offsets) => {
    if (key !== locationKey) return false;
    const sources = [todayData, tomorrowData].filter(Boolean);
    return sources.length === 2 && sources.every((source) => applyPrayerOffsets({
      ...source, timings: source.originalTimings || source.timings,
    }, offsets).adjustmentStatus === "applied");
  }, [locationKey, todayData, tomorrowData]);
  const adjustment = usePrayerAdjustmentPreferences({ locationKey, language, validateOffsets: validateAdjustment });

  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  useEffect(() => {
    if (!compact) return undefined;
    const node = celestialCardRef.current;
    let inViewport = false;
    const syncVisibility = () => setCelestialVisible(inViewport && !document.hidden);
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inViewport = Boolean(entry?.isIntersecting);
      syncVisibility();
    }, { threshold: 0.01 });
    if (observer && node) observer.observe(node);
    else inViewport = true;
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [compact]);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    async function refresh() {
      watchersRef.current.forEach((watcher) => watcher.cancel());
      if (!current) return;
      watchersRef.current = [
        watchEffectivePrayerTimes(location, yesterdayDate, method, school, adjustment.offsetsMinutes, (value) => {
          if (current) setYesterdayRecord({ key: yesterdayKey, value });
        }),
        watchEffectivePrayerTimes(location, date, method, school, adjustment.offsetsMinutes, (value) => {
          if (!current) return;
          if (location.source === "device" && value.timeZone && value.timeZone !== location.timeZone) {
            selectLocation({ ...location, timeZone: value.timeZone });
            return;
          }
          setTodayRecord({ key: todayKey, value });
          setError(false);
        }, () => { if (current) setError(true); }),
        watchEffectivePrayerTimes(location, tomorrowDate, method, school, adjustment.offsetsMinutes, (value) => {
          if (current) setTomorrowRecord({ key: tomorrowKey, value });
        }),
      ];
    }
    refresh();
    const interval = window.setInterval(refresh, 5 * 60 * 1000);
    return () => { current = false; window.clearInterval(interval); watchersRef.current.forEach((watcher) => watcher.cancel()); watchersRef.current = []; };
  }, [ready, location, yesterdayDate, date, tomorrowDate, method, school, yesterdayKey, todayKey, tomorrowKey, selectLocation]);

  useEffect(() => {
    watchersRef.current.forEach((watcher) => watcher.setOffsets(adjustment.offsetsMinutes));
  }, [adjustment.offsetsMinutes]);

  const upcoming = todayData ? getUpcomingPrayer({
    ...todayData.timings,
    occurrenceDates: todayData.occurrenceDates,
    occurrenceEpochs: todayData.occurrenceEpochs,
    tomorrowFajr: tomorrowData?.timings.Fajr,
    tomorrowTimeZone: tomorrowData?.timeZone,
    tomorrowFajrDate: tomorrowData?.occurrenceDates.Fajr,
    tomorrowFajrAt: tomorrowData?.occurrenceEpochs.Fajr,
  }, date, todayData.timeZone || location.timeZone, now) : null;
  const progress = prayerProgressBetween([yesterdayData, todayData], upcoming, now);
  const bearing = bearingToKaaba(location.latitude, location.longitude);
  const cityName = location.city + (location.country && location.country !== "India" ? `, ${location.country}` : "");
  const prayerNames = { en: PRAYER_NAMES, kn: ["ಫಜ್ರ್", "ದುಹರ್", "ಅಸರ್", "ಮಗ್ರಿಬ್", "ಇಶಾ"] };
  const nextName = upcoming ? prayerNames[language][PRAYER_NAMES.indexOf(upcoming.name)] : "—";

  if (compact) {
    return <Link ref={celestialCardRef} href="/app/namaz" aria-label={`${t.next}: ${nextName}`} data-celestial-active={celestialVisible ? "true" : "false"} className="celestial-prayer-card relative isolate block overflow-hidden rounded-[18px] px-4 py-3 text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
      {celestialSky && <span className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        {CELESTIAL_SKY_STATES.map((state) => <span key={state} className={`celestial-prayer-sky-layer celestial-prayer-sky-${state}${state === celestialSky ? " is-current" : ""}`} />)}
        <span className="celestial-prayer-scrim" />
        <CelestialDecor state={celestialSky} />
      </span>}
      <span className="relative z-10 block">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-white">{t.next}</span>
            <span className="mt-0.5 block truncate text-xl font-semibold leading-7">{upcoming ? nextName : error ? t.unavailable : t.loading}</span>
            <span className="mt-0.5 block text-sm font-medium tabular-nums text-white">{upcoming ? timeLabel(upcoming.time) : "—"}</span>
          </span>
          <time dateTime={upcoming ? new Date(upcoming.at).toISOString() : undefined} className="shrink-0 pt-1 text-right font-mono text-[22px] font-bold leading-7 tabular-nums tracking-tight sm:text-2xl">{upcoming ? formatCountdown(upcoming.at - now) : "--:--:--"}</time>
        </span>
        {progress && <span className="mt-2.5 block" aria-label={t.next}>
          <span className="flex items-center justify-between gap-2 text-[10px] leading-4 text-white"><span className="truncate">{progress.previous ? prayerNames[language][PRAYER_NAMES.indexOf(progress.previous.name)] : "—"}</span><span className="shrink-0">{nextName}</span></span>
          <span role="progressbar" aria-label={t.next} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)} className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/30"><span className="block h-full rounded-full bg-[var(--mobile-prayer-progress)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.round(progress.fraction * 100)}%` }} /></span>
        </span>}
      </span>
    </Link>;
  }

  return <>
    <section aria-label={t.title} className="relative overflow-hidden rounded-[1.6rem] border border-[#E4E8ED] bg-[var(--mobile-surface)] shadow-[0_8px_24px_rgba(20,44,84,0.06)]">
      <span className="pointer-events-none absolute right-0 top-0 z-0 h-[76px] w-[76px] bg-[url('/ornaments/top-right-corner.png')] bg-contain bg-top bg-no-repeat opacity-45" aria-hidden="true" />
      <div className="prayer-qibla-grid relative z-10 grid">
        <div className="min-w-0 p-[10px]">
          <h1 className="font-serif text-[21px] font-bold leading-7 text-[var(--mobile-brand)]"><Link href="/app/namaz" className="inline-flex items-center gap-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-brand)]"><Landmark size={25} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true"/>{t.title}</Link></h1>
          <div className="mt-2 flex items-center justify-between gap-1.5 text-[12px] text-[#172E51]">
            <button type="button" onClick={() => setShowLocation(true)} className="flex min-w-0 items-center gap-1 text-left underline-offset-2 hover:underline" aria-label={`${cityName}. Change location`}><MapPin size={16} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true"/><span className="truncate">{cityName}</span></button>
            <span className="shrink-0 text-[11px] text-[#172E51]" aria-label={t.date(new Date(now), todayData?.timeZone || location.timeZone)}><span className="prayer-date-full">{t.date(new Date(now), todayData?.timeZone || location.timeZone)}</span><span className="prayer-date-compact">{t.date(new Date(now), todayData?.timeZone || location.timeZone, true)}</span></span>
            <button type="button" onClick={() => setShowSettings(true)} aria-label={t.settings} title={t.settings} className="shrink-0 rounded p-1 text-[var(--mobile-brand)] active:bg-[var(--mobile-brand-tint)]"><Settings2 size={15}/></button>
          </div>
          <Link href="/app/namaz" aria-label={`${t.title}, ${cityName}`} className="mt-2 block rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-brand)]">
            <div className="grid grid-cols-5 divide-x divide-[#C9CED4] border-y border-[#D4D8DC] py-1">
              {PRAYER_NAMES.map((name, index) => { const tomorrowFajr = upcoming?.name === "Fajr" && upcoming.date !== date && name === "Fajr"; return <div key={name} aria-current={upcoming?.name === name ? "time" : undefined} className={`min-w-0 px-0 py-1.5 text-center ${upcoming?.name === name ? "rounded-[4px] bg-[var(--mobile-brand-tint)] font-semibold text-[var(--mobile-brand)]" : "text-[#132C51]"}`}><span className="prayer-time-name block text-[10px] font-medium">{prayerLabels[language][index]}</span><span className="prayer-time-value mt-0.5 block whitespace-nowrap text-[9px] font-semibold tabular-nums">{todayData ? timeLabel(tomorrowFajr ? tomorrowData?.timings.Fajr : todayData.timings[name]) : "—"}</span></div>; })}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-[var(--mobile-text)]"><Clock3 size={16} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true"/><span>{t.next}: <strong className="font-semibold text-[var(--mobile-text)]">{error ? t.unavailable : upcoming ? `${nextName} · ${formatCountdown(upcoming.at - now)}` : todayData ? t.noNext : t.loading}</strong></span></div>
          </Link>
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
        <Link href="/app/qibla" aria-label={`${t.qibla}: ${t.facing}`} className="flex min-w-0 flex-col items-center border-l border-[#D9DEE6] bg-[var(--mobile-surface)] px-2 py-2 transition active:bg-[#F2F7FB] sm:px-3 sm:py-3">
          <h2 className="self-start flex items-center gap-1.5 font-serif text-[19px] font-bold text-[var(--mobile-brand)]"><Compass size={23}/>{t.qibla}</h2>
          <div className="mt-2 flex aspect-square w-full max-w-[104px] items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
              <circle cx="70" cy="70" r="58" fill="var(--mobile-surface)" stroke="#2677AE" strokeWidth="3"/><circle cx="70" cy="70" r="48" fill="#F7FAFC" stroke="#B8D0DF" strokeWidth="1"/><circle cx="70" cy="70" r="39" fill="none" stroke="#B5C9D7" strokeDasharray="2 3"/>
              <text x="70" y="21" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--mobile-text)">N</text><text x="119" y="73" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--mobile-text)">E</text><text x="70" y="128" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--mobile-text)">S</text><text x="21" y="73" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--mobile-text)">W</text>
              <g transform={`rotate(${bearing} 70 70)`}><path d="M70 31 83 74 70 68 57 74Z" fill="#1763A0"/><path d="m70 31 0 37-13 6Z" fill="#77B5D5"/></g><circle cx="70" cy="70" r="5" fill="#1763A0" stroke="var(--mobile-surface)" strokeWidth="2"/>
            </svg>
          </div>
          <span className="mt-0.5 text-center text-[10px] font-medium text-[var(--mobile-text)]">{t.facing} · {Math.round(bearing)}°</span>
        </Link>
      </div>
    </section>
    {showLocation && <LocationPicker language={language} onClose={() => setShowLocation(false)}/>}
    {showSettings && <PrayerCalculationSettings language={language} manual={todayData?.source === "manual"} onClose={() => setShowSettings(false)} method={method} school={school} onMethodChange={updateMethod} onSchoolChange={updateSchool}/>}
  </>;
}
