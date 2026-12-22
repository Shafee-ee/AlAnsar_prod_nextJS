"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, ChevronDown, CloudSun, Compass, MapPin, Moon, MoonStar, Settings2, SlidersHorizontal, Sun, SunDim, Sunrise, Sunset } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import LocationPicker, { locationName } from "../location/LocationPicker";
import { applyPrayerOffsets, dateInTimeZone, formatCountdown, getUpcomingPrayer, PRAYER_NAMES, shiftDate, watchEffectivePrayerTimes } from "./prayerLogic";
import { prayerLocationPreferenceKey, defaultPrayerOffsets } from "../../../../lib/prayerAdjustmentPreferences.js";
import { usePrayerAdjustmentPreferences } from "./usePrayerAdjustmentPreferences.js";
import PrayerCalculationSettings, { usePrayerCalculationSettings } from "./PrayerCalculationSettings.jsx";
import { MobileSectionHeading, MobileSurface } from "../../components/MobilePrimitives";
import { buildNamazTimingRows, prayerProgressBetween } from "./namazDashboard.js";
import { calculateRecommendedSehriCutoff } from "./sehriCutoff.js";
import { ConfirmationDialog } from "@/components/hijri-admin/controls";

const PRAYER_ICONS = {
  Fajr: CloudSun,
  Sunrise,
  Dhuhr: Sun,
  Asr: SunDim,
  Maghrib: Sunset,
  Isha: MoonStar,
};

const COPY = {
  en: {
    back: "Back to home", title: "Namaz", location: "Prayer location", settings: "Prayer calculation settings", qibla: "Open Qibla compass", reminders: "Prayer reminders", reminderFor: (name) => `Set ${name} reminder`,
    nextPrayer: "Next prayer", loading: "Loading prayer times…", unavailable: "Prayer times are unavailable for this date and location.", nextUnavailable: "Next prayer unavailable", retry: "Try again",
    today: "Today's prayer times", source: "Timing source", cached: "Saved timings · updating", adjust: "Adjust prayer times", information: "Informational",
    sehriCutoff: "Best time to end Sehri",
    progress: "Progress between prayers", until: "Time remaining", previous: "Previous day", nextDay: "Next day", close: "Close",
    localizedPrayer: { Fajr: "Fajr", Sunrise: "Sunrise", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
    arabic: { Fajr: "الفجر", Sunrise: "الشروق", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" },
    sync: { local: "Saved on this device.", syncing: "Syncing prayer adjustments to your account…", synced: "Prayer adjustments synced to your account.", pending: "Saved on this device. Account sync will retry when online." },
  },
  kn: {
    back: "ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ", title: "ನಮಾಝ್", location: "ನಮಾಝ್ ಸ್ಥಳ", settings: "ನಮಾಝ್ ಲೆಕ್ಕಾಚಾರದ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", qibla: "ಕಿಬ್ಲಾ ದಿಕ್ಸೂಚಿ ತೆರೆಯಿರಿ", reminders: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು", reminderFor: (name) => `${name} ಜ್ಞಾಪನೆ ಹೊಂದಿಸಿ`,
    nextPrayer: "ಮುಂದಿನ ನಮಾಝ್", loading: "ನಮಾಝ್ ಸಮಯ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", unavailable: "ಈ ದಿನಾಂಕ ಮತ್ತು ಸ್ಥಳಕ್ಕೆ ನಮಾಝ್ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ.", nextUnavailable: "ಮುಂದಿನ ನಮಾಝ್ ಲಭ್ಯವಿಲ್ಲ", retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    today: "ಇಂದಿನ ನಮಾಝ್ ಸಮಯಗಳು", source: "ಸಮಯದ ಮೂಲ", cached: "ಉಳಿಸಿದ ಸಮಯಗಳು · ನವೀಕರಿಸಲಾಗುತ್ತಿದೆ", adjust: "ನಮಾಝ್ ಸಮಯ ಹೊಂದಿಸಿ", information: "ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ",
    sehriCutoff: "ಸಹರಿ ಮುಗಿಸಲು ಉತ್ತಮ ಸಮಯ",
    progress: "ನಮಾಝ್‌ಗಳ ನಡುವಿನ ಪ್ರಗತಿ", until: "ಉಳಿದ ಸಮಯ", previous: "ಹಿಂದಿನ ದಿನ", nextDay: "ಮುಂದಿನ ದಿನ", close: "ಮುಚ್ಚಿ",
    localizedPrayer: { Fajr: "ಫಜ್ರ್", Sunrise: "ಸೂರ್ಯೋದಯ", Dhuhr: "ದುಹರ್", Asr: "ಅಸರ್", Maghrib: "ಮಗ್ರಿಬ್", Isha: "ಇಶಾ" },
    arabic: { Fajr: "الفجر", Sunrise: "الشروق", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" },
    sync: { local: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ.", syncing: "ನಮಾಝ್ ಹೊಂದಾಣಿಕೆಗಳನ್ನು ನಿಮ್ಮ ಖಾತೆಯೊಂದಿಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗುತ್ತಿದೆ…", synced: "ನಮಾಝ್ ಹೊಂದಾಣಿಕೆಗಳನ್ನು ನಿಮ್ಮ ಖಾತೆಯೊಂದಿಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗಿದೆ.", pending: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಆನ್‌ಲೈನ್ ಆದಾಗ ಖಾತೆ ಸಿಂಕ್ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲಾಗುತ್ತದೆ." },
  },
};

function formatPrayerTime(value, language) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return "—";
  const instant = new Date(Date.UTC(2020, 0, 1, Number(match[1]), Number(match[2]), Number(match[3] || 0)));
  return new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-US", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC",
  }).format(instant);
}

function formatCountdownLocale(milliseconds, language) {
  return formatCountdown(milliseconds).split(":")
    .map((part) => new Intl.NumberFormat(language === "kn" ? "kn-IN" : "en-US", { minimumIntegerDigits: 2, useGrouping: false }).format(Number(part)))
    .join(":");
}

function sourceLabel(value, language) {
  if (!value) return "";
  if (value.source === "manual") return value.sourceName || (language === "kn" ? "ನಮಾಝ್ ವೇಳಾಪಟ್ಟಿ" : "Published timetable");
  if (value.source === "muis") return "MUIS";
  if (value.source === "jakim") return `JAKIM${value.zone ? ` · ${value.zone}` : ""}`;
  return "AlAdhan";
}

export default function NamazDashboardScreen() {
  const { language } = useAppLanguage();
  const t = COPY[language] || COPY.en;
  const { location, ready: locationReady, selectLocation } = useAppLocation();
  const calculation = usePrayerCalculationSettings();
  const [now, setNow] = useState(Date.now());
  const [records, setRecords] = useState({});
  const [error, setError] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [showCalculationSettings, setShowCalculationSettings] = useState(false);
  const [showAdjustments, setShowAdjustments] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const watchersRef = useRef([]);
  const date = useMemo(() => dateInTimeZone(new Date(now), location.timeZone), [now, location.timeZone]);
  const yesterdayDate = shiftDate(date, -1);
  const tomorrowDate = shiftDate(date, 1);
  const locationKey = useMemo(() => prayerLocationPreferenceKey(location), [location]);
  const todayData = records[date]?.key === `${date}:${locationKey}` ? records[date].value : null;
  const yesterdayData = records[yesterdayDate]?.key === `${yesterdayDate}:${locationKey}` ? records[yesterdayDate].value : null;
  const tomorrowData = records[tomorrowDate]?.key === `${tomorrowDate}:${locationKey}` ? records[tomorrowDate].value : null;
  const validateOffsets = useCallback((key, offsets) => {
    if (key !== locationKey) return false;
    const sources = [todayData, tomorrowData].filter(Boolean);
    return sources.length === 2 && sources.every((source) => applyPrayerOffsets({
      ...source, timings: source.originalTimings || source.timings,
    }, offsets).adjustmentStatus === "applied");
  }, [locationKey, todayData, tomorrowData]);
  const adjustment = usePrayerAdjustmentPreferences({ locationKey, language, validateOffsets });

  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (!locationReady) return undefined;
    let active = true;
    const startWatchers = () => {
      watchersRef.current.forEach((watcher) => watcher.cancel());
      if (!active) return;
      const requests = [yesterdayDate, date, tomorrowDate];
      watchersRef.current = requests.map((requestedDate) => watchEffectivePrayerTimes(
        location, requestedDate, calculation.method, calculation.school, adjustment.offsetsMinutes,
        (value) => {
          if (!active) return;
          if (requestedDate === date && location.source === "device" && value.timeZone && value.timeZone !== location.timeZone) {
            selectLocation({ ...location, timeZone: value.timeZone });
            return;
          }
          setRecords((current) => ({ ...current, [requestedDate]: { value, key: `${requestedDate}:${locationKey}` } }));
          if (requestedDate === date) setError(false);
        },
        () => { if (active && requestedDate === date) setError(true); },
      ));
    };
    startWatchers();
    const interval = window.setInterval(startWatchers, 5 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
      watchersRef.current.forEach((watcher) => watcher.cancel());
      watchersRef.current = [];
    };
  }, [locationReady, location, date, yesterdayDate, tomorrowDate, locationKey, calculation.method, calculation.school, selectLocation]);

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
  const timingRows = useMemo(() => buildNamazTimingRows(todayData, date), [todayData, date]);
  const sehriCutoff = useMemo(() => calculateRecommendedSehriCutoff(
    todayData?.occurrenceEpochs?.Fajr,
    todayData?.timeZone || location.timeZone,
  ), [todayData?.occurrenceEpochs?.Fajr, todayData?.timeZone, location.timeZone]);
  const draftResult = useMemo(() => todayData ? applyPrayerOffsets({
    ...todayData, timings: todayData.originalTimings || todayData.timings,
  }, adjustment.offsetsMinutes) : null, [todayData, adjustment.offsetsMinutes]);
  const displayLocation = locationName(location, language);
  const formattedDate = new Intl.DateTimeFormat(language === "kn" ? "kn-IN" : "en-GB", {
    timeZone: todayData?.timeZone || location.timeZone, weekday: "long", day: "numeric", month: "long",
  }).format(new Date(now));
  const nextName = upcoming ? t.localizedPrayer[upcoming.name] : "—";
  const nextArabic = upcoming ? t.arabic[upcoming.name] : "";
  const sourceName = sourceLabel(todayData, language);

  function retryTimings() {
    setError(false);
    watchersRef.current.forEach((watcher) => { void watcher.refresh(); });
  }

  function openAdjustmentScreen() {
    setSaveMessage("");
    setShowAdjustments(true);
  }

  function finishSave(result) {
    if (result.ok) {
      setSaveMessage(result.message);
      setShowAdjustments(false);
    }
    return result;
  }

  return <>
    <main className="min-h-[100dvh] min-w-0 bg-[var(--mobile-page)] pb-8 text-[var(--mobile-text)]">
      <header className="bg-[var(--mobile-header)] px-4 pb-5 pt-[calc(var(--mobile-safe-top)+10px)] text-white">
            <div className="flex min-h-11 items-center gap-3">
          <Link href="/app" aria-label={t.back} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/35 active:bg-[var(--mobile-surface)]/15"><ArrowLeft size={19} aria-hidden="true"/></Link>
          <div className="min-w-0 flex-1"><h1 className="truncate text-[22px] font-semibold leading-7 tracking-[-0.02em]">{t.title}</h1></div>
          <button type="button" onClick={() => setShowCalculationSettings(true)} aria-label={t.settings} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/35 active:bg-[var(--mobile-surface)]/15"><Settings2 size={19} aria-hidden="true"/></button>
          <Link href="/app/qibla" aria-label={t.qibla} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/35 active:bg-[var(--mobile-surface)]/15"><Compass size={19} aria-hidden="true"/></Link>
        </div>
        <button type="button" onClick={() => setShowLocation(true)} aria-label={`${t.location}: ${displayLocation}`} className="mt-3 inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-white/20 bg-[var(--mobile-surface)]/10 px-3 text-left text-sm font-medium text-white transition-colors active:bg-[var(--mobile-surface)]/20 motion-reduce:transition-none"><MapPin size={16} className="shrink-0" aria-hidden="true"/><span className="truncate">{displayLocation}</span><span className="shrink-0 text-white/75">· {formattedDate}</span><ChevronDown size={15} className="shrink-0 text-white/75" aria-hidden="true"/></button>
      </header>

      <div className="mx-auto max-w-[430px] space-y-3 px-3 pt-3">
        {saveMessage && <p role="status" className="rounded-xl border border-[var(--mobile-border)] bg-[#F0F8F3] px-3 py-2 text-xs leading-5 text-[#285B41]">{adjustment.syncStatus === "local" ? saveMessage : adjustment.statusMessage}</p>}
        {adjustment.syncStatus !== "local" && <p role="status" className="sr-only">{t.sync[adjustment.syncStatus] || t.sync.pending}</p>}
        <section aria-labelledby="namaz-next-heading" className="overflow-hidden rounded-[22px] bg-[var(--mobile-header)] text-white shadow-sm">
          <div className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p id="namaz-next-heading" className="text-sm font-medium leading-5 text-white/80">{t.nextPrayer}</p>
                {upcoming ? <div className="mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5"><h2 className="break-words text-[26px] font-semibold leading-8 tracking-[-0.02em]">{nextName}</h2><p lang="ar" dir="rtl" className="text-xl leading-8 text-white/90">{nextArabic}</p></div> : <h2 className="mt-2 text-lg font-semibold">{error ? t.nextUnavailable : t.loading}</h2>}
              </div>
              <div className="shrink-0 text-right"><p className="text-[11px] text-white/75">{t.until}</p><time dateTime={upcoming ? new Date(upcoming.at).toISOString() : undefined} className="mt-1 block font-mono text-[25px] font-bold tabular-nums tracking-tight sm:text-[28px]">{upcoming ? formatCountdownLocale(upcoming.at - now, language) : "--:--:--"}</time><p className="mt-1 text-sm font-semibold">{upcoming ? formatPrayerTime(upcoming.time, language) : "—"}</p></div>
            </div>
            {progress && <div className="mt-4" aria-label={t.progress}><div className="flex items-center justify-between gap-3 text-xs leading-5 text-white/85"><span className="truncate">{progress.previous ? t.localizedPrayer[progress.previous.name] : "—"}</span><span className="shrink-0">{t.localizedPrayer[progress.next.name]}</span></div><div role="progressbar" aria-label={t.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)} className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--mobile-surface)]/25"><div className="h-full rounded-full bg-[var(--mobile-prayer-progress)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.round(progress.fraction * 100)}%` }}/></div></div>}
          </div>
        </section>

        {sehriCutoff && formatPrayerTime(todayData?.timings?.Fajr, language) !== "—" && <div aria-label={t.sehriCutoff} className="mx-1 flex h-6 min-w-0 items-center justify-between gap-2 text-xs leading-4 text-[var(--mobile-text-secondary)]"><span className="flex min-w-0 items-center gap-1.5"><Moon size={14} strokeWidth={1.8} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true"/><span className="truncate">{t.sehriCutoff}</span></span><time dateTime={new Date(sehriCutoff.at).toISOString()} className="shrink-0 font-semibold tabular-nums text-[var(--mobile-text)]">{formatPrayerTime(sehriCutoff.time, language)}</time></div>}

        <MobileSurface as="section" aria-labelledby="namaz-timings-heading" className="overflow-hidden rounded-[20px]">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--mobile-divider)] px-4 py-3"><MobileSectionHeading id="namaz-timings-heading" className="min-w-0 text-[17px] leading-6 tracking-[-0.01em]">{t.today}</MobileSectionHeading>{todayData?.cache?.freshness === "stale" && <span className="shrink-0 text-right text-xs leading-4 text-[var(--mobile-text-muted)]">{t.cached}</span>}</div>
          {error && !todayData && <div role="alert" className="m-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-error-surface)] p-3 text-sm leading-5 text-[#873C3C]"><p>{t.unavailable}</p><button type="button" onClick={retryTimings} className="mt-2 min-h-10 rounded-lg bg-[var(--mobile-header)] px-3 font-semibold text-white">{t.retry}</button></div>}
          {!todayData && !error && <p role="status" className="px-4 py-6 text-center text-sm text-[#536A7E]">{t.loading}</p>}
          {todayData && <div className="divide-y divide-[var(--mobile-divider)]">
            {timingRows.map((row) => { const PrayerIcon = PRAYER_ICONS[row.name]; return <Fragment key={row.name}><div className="flex min-w-0 items-center gap-3 px-4 py-3">
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${row.name === "Sunrise" ? "bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text-muted)]" : "bg-[var(--mobile-selected)] text-[var(--mobile-brand)]"}`}><PrayerIcon size={19} strokeWidth={1.8} aria-hidden="true"/></span>
              <span className="min-w-0 flex-1"><span className="flex min-w-0 flex-wrap items-baseline gap-x-2"><span className="text-[15px] font-semibold leading-6 text-[var(--mobile-text)]">{t.localizedPrayer[row.name]}</span><span lang="ar" dir="rtl" className="text-[15px] leading-6 text-[var(--mobile-text-secondary)]">{t.arabic[row.name]}</span></span><span className="flex flex-wrap items-center gap-x-1 text-xs leading-5 text-[var(--mobile-text-secondary)]">{row.occurrenceDate !== date && <span>{row.occurrenceDate < date ? t.previous : t.nextDay}</span>}{row.originalTime !== row.effectiveTime && <span>{formatPrayerTime(row.originalTime, language)} →</span>}<span className="sr-only">{row.obligatory ? "" : t.information}</span></span></span>
              {row.obligatory && <Link href="/app/notification-preferences" aria-label={t.reminderFor(t.localizedPrayer[row.name])} className="grid size-11 shrink-0 place-items-center rounded-xl text-[var(--mobile-text-secondary)] transition-colors hover:bg-[var(--mobile-selected)] hover:text-[var(--mobile-interactive-hover)] active:bg-[var(--mobile-selected)] motion-reduce:transition-none"><Bell size={18} aria-hidden="true"/></Link>}
              <time dateTime={Number.isFinite(row.at) ? new Date(row.at).toISOString() : undefined} className="shrink-0 text-right text-[16px] font-semibold leading-6 tabular-nums text-[var(--mobile-text)]">{formatPrayerTime(row.effectiveTime, language)}</time>
            </div></Fragment>; })}
          </div>}
          {sourceName && <p className="border-t border-[var(--mobile-divider)] px-4 py-2 text-[10px] leading-4 text-[var(--mobile-text-muted)]">{t.source}: {sourceName}</p>}
        </MobileSurface>

        <button type="button" onClick={openAdjustmentScreen} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-left transition-colors active:bg-[var(--mobile-surface-secondary)] motion-reduce:transition-none"><span className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--mobile-selected)] text-[var(--mobile-brand)]"><SlidersHorizontal size={18} aria-hidden="true"/></span><span className="min-w-0 text-sm font-semibold leading-5 text-[var(--mobile-brand)]">{t.adjust}</span></span><span aria-hidden="true" className="text-xl text-[var(--mobile-text-muted)]">›</span></button>
        <Link href="/app/notification-preferences" className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-4 text-left text-sm font-semibold leading-5 text-[var(--mobile-brand)] transition-colors active:bg-[var(--mobile-surface-secondary)] motion-reduce:transition-none"><span className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--mobile-selected)] text-[var(--mobile-brand)]"><Bell size={18} aria-hidden="true"/></span>{t.reminders}</span><span aria-hidden="true" className="text-xl text-[var(--mobile-text-muted)]">›</span></Link>
      </div>
    </main>

    {showLocation && <LocationPicker language={language} onClose={() => setShowLocation(false)}/>}
    {showCalculationSettings && <PrayerCalculationSettings language={language} manual={todayData?.source === "manual"} onClose={() => setShowCalculationSettings(false)} method={calculation.method} school={calculation.school} onMethodChange={calculation.updateMethod} onSchoolChange={calculation.updateSchool}/>}
    {showAdjustments && <PrayerAdjustmentSurface language={language} t={t} location={location} offsets={adjustment.offsetsMinutes} todayData={todayData} tomorrowData={tomorrowData} save={adjustment.setOffsets} statusMessage={adjustment.statusMessage} onCancel={() => setShowAdjustments(false)} onSaved={finishSave}/>}
  </>;
}

function PrayerAdjustmentSurface({ language, t, location, offsets, todayData, tomorrowData, save, statusMessage, onCancel, onSaved }) {
  const [draft, setDraft] = useState(() => ({ ...defaultPrayerOffsets(), ...offsets }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const adjustmentCopy = language === "kn" ? {
    title: "ಸಮಯ ಹೊಂದಾಣಿಕೆ", subtitle: "ನಿಮ್ಮ ನಮಾಝ್ ಸಮಯಗಳನ್ನು ನಿಮಿಷಗಳಷ್ಟು ಹೊಂದಿಸಿ.", reset: "ಎಲ್ಲ ಹೊಂದಾಣಿಕೆಗಳನ್ನು ಮರುಹೊಂದಿಸಿ", save: "ಹೊಂದಾಣಿಕೆ ಉಳಿಸಿ", cancel: "ರದ್ದುಮಾಡಿ", stay: "ಸಂಪಾದನೆ ಮುಂದುವರಿಸಿ", discard: "ಬದಲಾವಣೆಗಳನ್ನು ತ್ಯಜಿಸಿ", discardTitle: "ಉಳಿಸದ ಬದಲಾವಣೆಗಳನ್ನು ತ್ಯಜಿಸಬೇಕೇ?", discardMessage: "ನೀವು ಮಾಡಿದ ಸಮಯ ಹೊಂದಾಣಿಕೆಗಳು ಉಳಿಯುವುದಿಲ್ಲ.", min: "ನಿಮಿಷ", plus: "ಹೆಚ್ಚಿಸಿ", minus: "ಕಡಿಮೆಮಾಡಿ", unavailable: "ಸಮಯಗಳು ಸಿದ್ಧವಾದ ನಂತರ ಹೊಂದಾಣಿಕೆ ಉಳಿಸಬಹುದು.", invalid: "ಈ ಹೊಂದಾಣಿಕೆಗಳಿಂದ ನಮಾಝ್ ಸಮಯಗಳ ಕ್ರಮ ತಪ್ಪುತ್ತದೆ. ಕೆಲವು ನಿಮಿಷಗಳನ್ನು ಬದಲಾಯಿಸಿ.", saved: "ಹೊಂದಾಣಿಕೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.", info: "ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ",
  } : {
    title: "Adjust timings", subtitle: "Adjust your prayer times by a few minutes.", reset: "Reset all adjustments", save: "Save adjustments", cancel: "Cancel", stay: "Keep editing", discard: "Discard changes", discardTitle: "Discard unsaved changes?", discardMessage: "Your timing changes will be lost.", min: "min", plus: "Increase", minus: "Decrease", unavailable: "Adjustments can be saved when timings are ready.", invalid: "These offsets would put prayer times out of order. Change one or more minutes.", saved: "Adjustments saved.", info: "Informational",
  };
  const currentOffsets = draft;
  const candidate = todayData ? applyPrayerOffsets({ ...todayData, timings: todayData.originalTimings || todayData.timings }, currentOffsets) : null;
  const validToday = candidate?.adjustmentStatus === "applied";
  const validTomorrow = tomorrowData && applyPrayerOffsets({ ...tomorrowData, timings: tomorrowData.originalTimings || tomorrowData.timings }, currentOffsets).adjustmentStatus === "applied";
  const valid = Boolean(todayData && tomorrowData && validToday && validTomorrow);
  const localizedDigit = (number) => new Intl.NumberFormat(language === "kn" ? "kn-IN" : "en-US", { signDisplay: "always", useGrouping: false }).format(number);
  const names = t.localizedPrayer;
  const rows = useMemo(() => buildNamazTimingRows(todayData, todayData?.date), [todayData]);
  const dirty = Object.keys(defaultPrayerOffsets()).some((name) => draft[name] !== offsets[name]);

  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onCancel();
  }

  function change(name, delta) {
    setError("");
    setDraft((current) => ({ ...current, [name]: current[name] + delta }));
  }

  function resetDraft() {
    setError("");
    setDraft(defaultPrayerOffsets());
  }

  function saveDraft() {
    if (!valid) {
      setError(todayData && tomorrowData ? adjustmentCopy.invalid : adjustmentCopy.unavailable);
      return;
    }
    setSaving(true);
    const result = save(currentOffsets);
    setSaving(false);
    if (!result.ok) {
      setError(result.code === "timingsUnavailable" ? adjustmentCopy.unavailable : adjustmentCopy.invalid);
      return;
    }
    onSaved(result);
  }

  return <div className="fixed inset-0 z-[120] flex flex-col overflow-hidden bg-[var(--mobile-page)] text-[var(--mobile-text)]" role="dialog" aria-modal="true" aria-labelledby="namaz-adjustments-title">
      <header className="shrink-0 bg-[var(--mobile-header)] px-4 pb-4 pt-[calc(var(--mobile-safe-top)+10px)] text-white"><div className="mx-auto flex min-h-11 max-w-[430px] items-center gap-3"><button type="button" onClick={requestClose} aria-label={language === "kn" ? "ಹಿಂದೆ" : "Back"} className="grid size-11 shrink-0 place-items-center rounded-full transition-colors active:bg-[var(--mobile-surface)]/15 motion-reduce:transition-none"><ArrowLeft size={20} aria-hidden="true"/></button><h2 id="namaz-adjustments-title" className="min-w-0 flex-1 text-[20px] font-semibold leading-7 tracking-[-0.01em]">{adjustmentCopy.title}</h2></div><p className="mx-auto mt-2 flex max-w-[430px] items-start gap-2 pl-[56px] text-[14px] leading-6 text-white/90"><MapPin size={16} className="mt-1 shrink-0" aria-hidden="true"/><span><span className="block font-medium">{locationName(location, language)}</span><span className="block text-[13px] leading-5 text-white/80">{adjustmentCopy.subtitle}</span></span></p></header>
      <main className="mx-auto w-full max-w-[430px] min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3">
        <div className="overflow-hidden rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] divide-y divide-[var(--mobile-divider)]">
          {rows.map((row) => {
            const value = draft[row.name];
            const effective = candidate?.effectiveTimings[row.name] || row.originalTime;
            const atLimitMinus = value <= -15;
            const atLimitPlus = value >= 15;
            return <section key={row.name} className="min-w-0 px-3 py-2">
              <div className="flex min-w-0 items-center justify-between gap-2"><span className="min-w-0 flex-1"><span className="flex min-w-0 flex-wrap items-baseline gap-x-2"><span className="text-[15px] font-semibold leading-6 text-[var(--mobile-text)]">{names[row.name]}</span><span lang="ar" dir="rtl" className={`${language === "kn" ? "text-[15px]" : "text-sm"} leading-6 text-[var(--mobile-text-secondary)]`}>{t.arabic[row.name]}</span></span>{row.name === "Sunrise" && <span className={`block ${language === "kn" ? "text-[13px]" : "text-xs"} leading-5 text-[var(--mobile-text-muted)]`}>{adjustmentCopy.info}</span>}</span><span className="flex max-w-[62%] shrink-0 flex-wrap items-baseline justify-end gap-x-2 text-right"><time className="whitespace-nowrap text-[17px] font-semibold leading-6 tabular-nums text-[var(--mobile-text)]">{formatPrayerTime(effective, language)}</time>{value !== 0 && <span className="whitespace-nowrap text-xs leading-5 text-[var(--mobile-text-muted)]"><s>{formatPrayerTime(row.originalTime, language)}</s></span>}</span></div>
              <div className="mt-1 flex justify-end"><div className="grid h-11 grid-cols-[44px_minmax(70px,auto)_44px] items-center overflow-hidden rounded-xl bg-[var(--mobile-surface-secondary)]">
                <button type="button" onClick={() => change(row.name, -1)} disabled={atLimitMinus} aria-label={`${adjustmentCopy.minus} ${names[row.name]}`} className="grid size-11 place-items-center text-xl font-semibold text-[var(--mobile-brand)] transition-colors active:bg-[var(--mobile-border)] disabled:cursor-not-allowed disabled:bg-[var(--mobile-border)] disabled:text-[var(--mobile-disabled)] motion-reduce:transition-none">−</button>
                <output aria-live="polite" className="min-w-0 px-1 text-center text-sm font-semibold tabular-nums text-[var(--mobile-text)]">{localizedDigit(value)} {adjustmentCopy.min}</output>
                <button type="button" onClick={() => change(row.name, 1)} disabled={atLimitPlus} aria-label={`${adjustmentCopy.plus} ${names[row.name]}`} className="grid size-11 place-items-center text-xl font-semibold text-[var(--mobile-brand)] transition-colors active:bg-[var(--mobile-border)] disabled:cursor-not-allowed disabled:bg-[var(--mobile-border)] disabled:text-[var(--mobile-disabled)] motion-reduce:transition-none">+</button>
              </div>
              </div>
            </section>;
          })}
        </div>
        {!valid && <p role="alert" className="rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-warning-surface)] px-3 py-2 text-xs leading-5 text-[var(--mobile-warning)]">{todayData && tomorrowData ? adjustmentCopy.invalid : adjustmentCopy.unavailable}</p>}
        {error && <p role="alert" className="mt-3 rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-error-surface)] px-3 py-2 text-[14px] leading-5 text-[var(--mobile-error)]">{error}</p>}
        <p role="status" className="sr-only">{statusMessage}</p>
      </main>
      <footer className="z-10 shrink-0 border-t border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] px-3 pt-3 pb-[calc(var(--mobile-safe-bottom)+12px)]">
        <div className="mx-auto grid max-w-[430px] grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-2"><button type="button" onClick={resetDraft} className="min-h-12 whitespace-normal rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-2 text-center text-[13px] font-semibold leading-5 text-[var(--mobile-brand)] transition-colors active:bg-[var(--mobile-surface-secondary)] motion-reduce:transition-none">{adjustmentCopy.reset}</button><button type="button" onClick={saveDraft} disabled={!valid || saving || !Object.values(draft).every((value) => Number.isInteger(value) && value >= -15 && value <= 15)} className="min-h-12 whitespace-normal rounded-xl bg-[var(--mobile-header)] px-2 text-center text-[15px] font-semibold leading-5 text-white transition-colors active:bg-[#0C3B67] disabled:cursor-not-allowed disabled:bg-[var(--mobile-disabled)] disabled:text-white motion-reduce:transition-none">{saving ? (language === "kn" ? "ಉಳಿಸಲಾಗುತ್ತಿದೆ…" : "Saving…") : adjustmentCopy.save}</button></div>
      </footer>
      {confirmDiscard && <ConfirmationDialog mobile question={{ title: adjustmentCopy.discardTitle, confirmLabel: adjustmentCopy.discard, message: adjustmentCopy.discardMessage }} cancelLabel={adjustmentCopy.stay} onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); onCancel(); }}/ >}
    </div>;
}
