"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { dateInTimeZone, fetchEffectivePrayerTimes, shiftDate } from "./prayerLogic";
import { usePrayerCalculationSettings } from "./PrayerCalculationSettings.jsx";
import { prayerLocationPreferenceKey } from "../../../../lib/prayerAdjustmentPreferences.js";
import { usePrayerAdjustmentPreferences } from "./usePrayerAdjustmentPreferences.js";
import { readPrayerReminderPreferences } from "./prayerReminderPreferences.js";
import { cancelPrayerReminderSchedules, prayerReminderNativeAvailable, prunePrayerReminderSchedules, reconcilePrayerReminderSchedules } from "./prayerReminderNative.js";
import { prayerTimingConfigurationKey, refreshPrayerReminderSchedules } from "./prayerReminderRefresh.js";

const TIMING_CONFIG_STORAGE_KEY = "alansar-prayer-reminder-timing-config-v1";

function readLastSuccessfulTimingConfigKey() {
  try { return window.localStorage.getItem(TIMING_CONFIG_STORAGE_KEY); }
  catch { return null; }
}

function scheduleStatus(status) {
  window.dispatchEvent(new CustomEvent("alansar:prayer-reminder-schedule-status", { detail: status }));
}

export default function PrayerReminderCoordinator() {
  const { language, ready: languageReady } = useAppLanguage();
  const { location, ready: locationReady, selectLocation } = useAppLocation();
  const calculation = usePrayerCalculationSettings();
  const adjustment = usePrayerAdjustmentPreferences({ locationKey: prayerLocationPreferenceKey(location), language });
  const [preferences, setPreferences] = useState(() => readPrayerReminderPreferences());
  const [revision, setRevision] = useState(0);
  const refreshInFlight = useRef(false);
  const refreshQueued = useRef(false);
  const lastSuccessfulTimingConfigKey = useRef(null);
  const restoredTimingConfigKey = useRef(false);
  const dates = useMemo(() => {
    const startDate = dateInTimeZone(new Date(), location.timeZone);
    return Array.from({ length: 7 }, (_, index) => shiftDate(startDate, index));
  }, [location.timeZone, revision]);
  const offsetsKey = JSON.stringify(adjustment.offsetsMinutes);
  const timingConfigKey = prayerTimingConfigurationKey({ location, method: calculation.method, school: calculation.school, offsets: adjustment.offsetsMinutes });
  const enabled = Object.values(preferences.prayers).some((mode) => mode !== "off");

  useEffect(() => {
    const update = () => setPreferences(readPrayerReminderPreferences());
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("alansar:prayer-reminders-changed", update);
    window.addEventListener("storage", update);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("alansar:prayer-reminders-changed", update);
      window.removeEventListener("storage", update);
      window.removeEventListener("online", refresh);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let active = true;
    let appState;
    void App.addListener("appStateChange", ({ isActive }) => {
      if (!active || !isActive) return;
      if (location.source === "device") {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (timeZone && timeZone !== location.timeZone) {
          selectLocation({ ...location, timeZone });
          return;
        }
      }
      setRevision((value) => value + 1);
    }).then((handle) => {
      if (active) appState = handle;
      else void handle.remove();
    });
    return () => { active = false; void appState?.remove(); };
  }, [location, selectLocation]);

  useEffect(() => {
    if (!locationReady || location.source !== "device") return;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timeZone && timeZone !== location.timeZone) selectLocation({ ...location, timeZone });
  }, [locationReady, location, selectLocation]);

  useEffect(() => {
    if (!prayerReminderNativeAvailable()) return undefined;
    if (!locationReady || !languageReady || !adjustment.ready) return undefined;
    if (!restoredTimingConfigKey.current) {
      lastSuccessfulTimingConfigKey.current = readLastSuccessfulTimingConfigKey();
      restoredTimingConfigKey.current = true;
    }
    if (refreshInFlight.current) {
      refreshQueued.current = true;
      return undefined;
    }

    let active = true;
    const replenish = window.setInterval(() => setRevision((value) => value + 1), 6 * 60 * 60 * 1000);
    refreshInFlight.current = true;
    const run = async () => {
      const result = await refreshPrayerReminderSchedules({
        dates,
        preferences,
        fetchTiming: (date) => fetchEffectivePrayerTimes(location, date, calculation.method, calculation.school, adjustment.offsetsMinutes),
        timingConfigKey,
        lastSuccessfulTimingConfigKey: lastSuccessfulTimingConfigKey.current,
        now: Date.now(),
        language,
        cancelAll: cancelPrayerReminderSchedules,
        prune: prunePrayerReminderSchedules,
        reconcile: (request) => reconcilePrayerReminderSchedules({ ...request, language }),
      });
      if (!active) return;
      if (result.warning === null || result.warning === "inexact") {
        lastSuccessfulTimingConfigKey.current = timingConfigKey;
        try { window.localStorage.setItem(TIMING_CONFIG_STORAGE_KEY, timingConfigKey); } catch {}
      }
      scheduleStatus(result.warning || "scheduled");
    };

    void run().catch(() => {
      if (active) scheduleStatus("schedule-failed-preserved");
    }).finally(() => {
      refreshInFlight.current = false;
      if (refreshQueued.current) {
        refreshQueued.current = false;
        setRevision((value) => value + 1);
      }
    });
    return () => {
      active = false;
      window.clearInterval(replenish);
      if (refreshInFlight.current) refreshQueued.current = true;
    };
  }, [locationReady, languageReady, adjustment.ready, enabled, preferences, dates, location, calculation.method, calculation.school, offsetsKey, timingConfigKey, language, revision]);

  return null;
}
