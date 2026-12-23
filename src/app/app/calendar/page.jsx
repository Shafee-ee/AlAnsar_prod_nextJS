"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppLanguage } from "../AppLanguageContext";
import { useHijriCalendarRange } from "@/hooks/useHijriCalendarRange";
import CalendarRangeView from "../features/calendar/CalendarRangeView";
import { canNavigateNext, canNavigatePrevious, currentPeriod, referencePeriodForModeSwitch, stepCalendarPeriod } from "../features/calendar/calendarNavigation";
import { useAppLocation } from "../features/location/LocationContext";
import { LOCATION_FALLBACK, MANUAL_CITIES } from "../features/location/locationService";
import { LOCATION_ID } from "@/lib/namazTimetable";
import { fetchEffectivePrayerTimes } from "../features/prayer/prayerLogic.js";
import { calculateRecommendedSehriCutoff } from "../features/prayer/sehriCutoff.js";
import { usePrayerCalculationSettings } from "../features/prayer/PrayerCalculationSettings.jsx";
import { usePrayerAdjustmentPreferences } from "../features/prayer/usePrayerAdjustmentPreferences.js";
import { prayerLocationPreferenceKey } from "@/lib/prayerAdjustmentPreferences.js";

function initialPeriod(params) {
  const now = new Date();
  const requestedMode = params.get("mode");
  const mode = requestedMode === "hijri" ? "hijri" : "gregorian";
  const requestedYear = Number(params.get("year"));
  const requestedMonth = Number(params.get("month"));
  if (Number.isInteger(requestedYear) && requestedYear >= 1 && requestedMonth >= 1 && requestedMonth <= 12) {
    return { mode, year: requestedYear, month: requestedMonth };
  }
  return { mode: "gregorian", year: now.getFullYear(), month: now.getMonth() + 1 };
}

export default function CalendarFeaturePage() {
  const { language } = useAppLanguage();
  const { location, calendarCity, ready } = useAppLocation();
  const calculation = usePrayerCalculationSettings();
  const router = useRouter();
  const params = useSearchParams();
  const initial = useMemo(() => initialPeriod(params), [params]);
  const [period, setPeriod] = useState(initial);
  const [boundaryNotice, setBoundaryNotice] = useState(null);
  const lastGood = useRef(null);
  const requestedCityId = params.get("cityId");
  const hasExplicitCity = params.has("cityId");
  const explicitCityId = LOCATION_ID.test(requestedCityId || "") ? requestedCityId : "";
  const cityId = ready ? (hasExplicitCity ? explicitCityId : LOCATION_ID.test(calendarCity) ? calendarCity : LOCATION_ID.test(location.id) ? location.id : LOCATION_FALLBACK.id) : "";
  const city = MANUAL_CITIES.find(({ id }) => id === cityId);
  const prayerLocation = city || LOCATION_FALLBACK;
  const locationKey = useMemo(() => prayerLocationPreferenceKey(prayerLocation), [prayerLocation]);
  const adjustment = usePrayerAdjustmentPreferences({ locationKey, language, enabled: ready });
  const cityName = city?.city ?? (cityId === location.id ? location.city : hasExplicitCity ? (requestedCityId || "Calendar") : cityId);
  const range = useHijriCalendarRange({ cityId, ...period });
  const resolveFastingTiming = useCallback(async (day) => {
    const resolved = await fetchEffectivePrayerTimes(prayerLocation, day.gregorianDate, calculation.method, calculation.school, adjustment.offsetsMinutes);
    const timeZone = resolved.timeZone || prayerLocation.timeZone;
    return {
      cutoff: calculateRecommendedSehriCutoff(resolved.occurrenceEpochs?.Fajr, timeZone),
      location: { id: prayerLocation.id, name: prayerLocation.city, timeZone },
    };
  }, [prayerLocation, calculation.method, calculation.school, adjustment.offsetsMinutes]);
  const periodKey = `${period.mode}:${period.year}-${period.month}`;
  useEffect(() => {
    if (range.data) {
      lastGood.current = { key: periodKey, period, data: range.data };
      setBoundaryNotice(null);
    }
  }, [period, periodKey, range.data]);
  useEffect(() => {
    const code = range.error?.code;
    const previous = lastGood.current;
    if (!previous || !["BEFORE_VERIFIED_ANCHOR", "FUTURE_RANGE_LIMIT", "INVALID_PERIOD"].includes(code) || previous.key === periodKey) return;
    setBoundaryNotice(range.error);
    setPeriod(previous.period);
  }, [periodKey, range.error]);

  const displayData = range.data ?? (range.loading && lastGood.current?.key === periodKey ? lastGood.current.data : null);
  const displayCurrent = range.current ?? displayData?.current ?? null;
  const displayError = boundaryNotice ?? range.error;
  const displayRefreshing = range.refreshing || (range.loading && Boolean(displayData));
  const onNavigate = (delta) => setPeriod((current) => stepCalendarPeriod(current, delta));
  const onModeChange = (nextMode) => {
    const next = referencePeriodForModeSwitch(displayData, period, nextMode);
    if (next) setPeriod(next);
  };
  const onToday = () => {
    const today = currentPeriod(displayData, period.mode);
    if (today) setPeriod(today);
  };
  return <CalendarRangeView data={displayData} current={displayCurrent} city={prayerLocation} resolveFastingTiming={resolveFastingTiming} cityName={displayData?.source?.cityName ?? cityName} mode={period.mode} language={language} onBack={() => router.back()} loading={!ready || range.loading} refreshing={displayRefreshing} error={displayError} retry={range.retry} onPrevious={() => onNavigate(-1)} onNext={() => onNavigate(1)} onModeChange={onModeChange} onToday={onToday} canPrevious={canNavigatePrevious(displayData, period)} canNext={canNavigateNext(displayData, period)} />;
}
