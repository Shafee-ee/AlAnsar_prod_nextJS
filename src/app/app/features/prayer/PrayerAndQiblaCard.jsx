"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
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

function CelestialDecor({ state }) {
  const ivory = "#FFF1D2";
  const crescentMaskId = useId().replace(/:/g, "");
  const star = (x, y, size) => <path d={`M${x} ${y - size}L${x + size * 0.22} ${y - size * 0.22}L${x + size} ${y}L${x + size * 0.22} ${y + size * 0.22}L${x} ${y + size}L${x - size * 0.22} ${y + size * 0.22}L${x - size} ${y}L${x - size * 0.22} ${y - size * 0.22}Z`} fill={ivory}/>;
  const artwork = {
    fajr: <><path d="M2 108Q78 82 158 107" fill="none" stroke={ivory} strokeWidth="2" strokeLinecap="round"/>{star(92, 37, 10)}{star(117, 28, 10)}{star(143, 52, 10)}</>,
    sunrise: <><path d="M1 99Q82 89 179 99Q82 94 1 99Z" fill={ivory}/><path d="M89 99A34 34 0 0 1 157 99Z" fill={ivory}/><path d="M123 47L125 62L121 62ZM91 59L103 70L100 73ZM155 59L146 73L143 70ZM74 79L96 86L95 90ZM172 79L151 90L150 86Z" fill={ivory}/></>,
    dhuhr: <><circle cx="116" cy="51" r="30" fill={ivory}/><path d="M116 2V12M116 90V100M67 51H77M155 51H165M82 17L89 24M143 78L150 85M150 17L143 24M89 78L82 85" fill="none" stroke={ivory} strokeWidth="4" strokeLinecap="round"/></>,
    asr: <><path d="M3 103Q78 76 158 100" fill="none" stroke={ivory} strokeWidth="2" strokeLinecap="round"/><circle cx="126" cy="68" r="30" fill={ivory}/></>,
    maghrib: <><g fill={ivory} opacity=".9"><circle cx="42" cy="27" r="1.5"/><circle cx="68" cy="45" r="1.1"/><circle cx="148" cy="34" r="1.5"/><circle cx="155" cy="61" r="1"/><circle cx="93" cy="19" r="1.2"/><circle cx="25" cy="57" r="1"/><circle cx="127" cy="17" r="1"/></g><path d="M22 76H151" fill="none" stroke={ivory} strokeWidth="2" strokeLinecap="round"/><path d="M81 76A35 35 0 0 1 151 76Z" fill={ivory}/><path d="M79 84Q116 84 153 84L145 88H87Z M92 93Q116 93 140 93L134 97H98Z M104 102Q116 102 128 102L123 106H109Z" fill={ivory}/></>,
    isha: <><defs><mask id={crescentMaskId} maskUnits="userSpaceOnUse" x="70" y="10" width="100" height="100"><rect width="180" height="120" fill="white"/><circle cx="102" cy="51" r="33" fill="black"/></mask></defs><circle cx="122" cy="60" r="38" fill={ivory} mask={`url(#${crescentMaskId})`}/>{star(40, 46, 8)}{star(75, 25, 7)}{star(168, 70, 5)}</>,
  };
  return <svg viewBox="0 0 180 120" preserveAspectRatio="xMidYMid meet" className="celestial-prayer-decor" aria-hidden="true">{artwork[state]}</svg>;
}

const text = {
  en: { title: "Prayer Times", next: "Next prayer", countdown: "Time until next prayer", qibla: "Qibla", facing: "Direction to Kaaba", settings: "Prayer calculation settings", loading: "Loading…", unavailable: "Prayer times unavailable", noNext: "Next prayer unavailable", date: (date, zone, compact = false) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
  kn: { title: "ನಮಾಝ್ ಸಮಯಗಳು", next: "ಮುಂದಿನ ನಮಾಝ್", countdown: "ಮುಂದಿನ ನಮಾಝ್‌ಗೆ ಉಳಿದ ಸಮಯ", qibla: "ಕಿಬ್ಲಾ", facing: "ಕಅಬಾದ ದಿಕ್ಕು", settings: "ನಮಾಝ್ ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…", unavailable: "ನಮಾಝ್ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ", noNext: "ಮುಂದಿನ ನಮಾಝ್ ಲಭ್ಯವಿಲ್ಲ", date: (date, zone, compact = false) => new Intl.DateTimeFormat("kn-IN", { timeZone: zone, weekday: "short", day: "numeric", month: "short", ...(compact ? {} : { year: "numeric" }) }).format(date) },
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

export default function PrayerAndQiblaCard({ compact = false, preview = null }) {
  const { language } = useAppLanguage();
  const activeLanguage = preview?.language || language;
  const t = text[activeLanguage];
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
  const celestialSky = useMemo(() => preview?.sky || resolveCelestialPrayerSky({ now, yesterday: yesterdayData, today: todayData, tomorrow: tomorrowData }), [preview?.sky, now, yesterdayData, todayData, tomorrowData]);
  const locationKey = useMemo(() => prayerLocationPreferenceKey(location), [location]);
  const validateAdjustment = useCallback((key, offsets) => {
    if (key !== locationKey) return false;
    const sources = [todayData, tomorrowData].filter(Boolean);
    return sources.length === 2 && sources.every((source) => applyPrayerOffsets({
      ...source, timings: source.originalTimings || source.timings,
    }, offsets).adjustmentStatus === "applied");
  }, [locationKey, todayData, tomorrowData]);
  const adjustment = usePrayerAdjustmentPreferences({ locationKey, language, validateOffsets: validateAdjustment, enabled: !preview });

  useEffect(() => {
    if (preview) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [Boolean(preview)]);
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
    if (preview || !ready) return undefined;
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
  }, [Boolean(preview), ready, location, yesterdayDate, date, tomorrowDate, method, school, yesterdayKey, todayKey, tomorrowKey, selectLocation]);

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
  const nextName = upcoming ? prayerNames[activeLanguage][PRAYER_NAMES.indexOf(upcoming.name)] : "—";
  const displayedNextName = preview?.prayerName || nextName;
  const previousPrayerName = preview?.previousPrayerName || (progress?.previous ? prayerNames[activeLanguage][PRAYER_NAMES.indexOf(progress.previous.name)] : "—");
  const progressFraction = preview?.progressFraction ?? progress?.fraction;

  if (compact) {
    return <Link ref={celestialCardRef} href="/app/namaz" aria-label={`${t.next}: ${displayedNextName}`} className="celestial-prayer-card block overflow-hidden rounded-[18px] bg-[var(--mobile-surface)] text-[var(--mobile-text)] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mobile-focus)]">
      <span className="celestial-prayer-panel grid" data-celestial-active={celestialVisible ? "true" : "false"} data-gloss-replay={preview?.replayGloss ? "true" : "false"}>
        <svg className="celestial-prayer-flourish" viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H240C194 30 150 80 0 111Z" fill="#FFFFFF" fillOpacity=".075"/></svg>
        <span className="celestial-prayer-info min-w-0">
          <span className="celestial-prayer-next block font-medium text-white/90">{t.next}</span>
          <span className="celestial-prayer-name mt-0.5 block break-words">{preview?.prayerName || (upcoming ? nextName : error ? t.unavailable : t.loading)}</span>
          <span className="celestial-prayer-scheduled mt-1 block font-medium tabular-nums text-white/95">{preview?.scheduledTime || (upcoming ? timeLabel(upcoming.time) : "—")}</span>
        </span>
        <span className="celestial-prayer-art" aria-hidden="true">{celestialSky && <CelestialDecor state={celestialSky} />}</span>
      </span>
      <span className="celestial-prayer-details block">
        <span className="block text-xs font-medium text-[var(--mobile-text-secondary)]">{t.countdown}</span>
        <time dateTime={preview?.scheduledAt || (upcoming ? new Date(upcoming.at).toISOString() : undefined)} className="mt-0.5 block font-mono text-[26px] font-bold leading-8 tabular-nums tracking-tight text-[var(--mobile-text)]">{preview?.countdown || (upcoming ? formatCountdown(upcoming.at - now) : "--:--:--")}</time>
        {progressFraction !== undefined && <span className="mt-2 block" aria-label={t.countdown}>
          <span className="flex items-center justify-between gap-2 text-[10px] leading-4 text-[var(--mobile-text-secondary)]"><span className="truncate">{previousPrayerName}</span><span className="shrink-0">{displayedNextName}</span></span>
          <span role="progressbar" aria-label={t.countdown} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressFraction * 100)} className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--mobile-border)]"><span className="block h-full rounded-full bg-[var(--mobile-prayer-progress)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.round(progressFraction * 100)}%` }} /></span>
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
