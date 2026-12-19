"use client";

import { useEffect, useMemo, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { dateInTimeZone, shiftDate, watchEffectivePrayerTimes } from "./prayerLogic";
import { usePrayerCalculationSettings } from "./PrayerCalculationSettings.jsx";
import { prayerLocationPreferenceKey } from "../../../../lib/prayerAdjustmentPreferences.js";
import { usePrayerAdjustmentPreferences } from "./usePrayerAdjustmentPreferences.js";
import { readPrayerReminderPreferences } from "./prayerReminderPreferences.js";
import { cancelPrayerReminderSchedules, prayerReminderNativeAvailable, reconcilePrayerReminderSchedules } from "./prayerReminderNative.js";

export default function PrayerReminderCoordinator() {
  const { language, ready: languageReady } = useAppLanguage();
  const { location, ready: locationReady, selectLocation } = useAppLocation();
  const calculation = usePrayerCalculationSettings();
  const adjustment = usePrayerAdjustmentPreferences({ locationKey: prayerLocationPreferenceKey(location), language });
  const [preferences, setPreferences] = useState(() => readPrayerReminderPreferences());
  const [revision, setRevision] = useState(0);
  const [records, setRecords] = useState({});
  const [readyToSchedule, setReadyToSchedule] = useState(false);
  const enabled = Object.values(preferences.prayers).some((mode) => mode !== "off");
  const startDate = dateInTimeZone(new Date(), location.timeZone);
  const dates = useMemo(() => Array.from({ length: 7 }, (_, index) => shiftDate(startDate, index)), [startDate]);
  const offsetsKey = JSON.stringify(adjustment.offsetsMinutes);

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
    if (!locationReady || !languageReady || !adjustment.ready || !enabled) {
      setReadyToSchedule(false);
      setRecords({});
      void cancelPrayerReminderSchedules().catch(() => {});
      return undefined;
    }
    let active = true;
    setReadyToSchedule(false);
    setRecords({});
    void cancelPrayerReminderSchedules().catch(() => {});
    const watchers = dates.map((date) => watchEffectivePrayerTimes(
      location, date, calculation.method, calculation.school, adjustment.offsetsMinutes,
      (value) => {
        if (!active) return;
        if (date === dates[0] && location.source === "device" && value.timeZone && value.timeZone !== location.timeZone) {
          selectLocation({ ...location, timeZone: value.timeZone });
          return;
        }
        setRecords((current) => ({ ...current, [date]: value }));
      },
      () => {},
    ));
    Promise.all(watchers.map((watcher) => watcher.ready)).then(() => {
      if (active) setReadyToSchedule(true);
    });
    const replenish = window.setInterval(() => setRevision((value) => value + 1), 6 * 60 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(replenish);
      watchers.forEach((watcher) => watcher.cancel());
    };
  }, [locationReady, languageReady, adjustment.ready, enabled, location, calculation.method, calculation.school, offsetsKey, dates, revision, selectLocation]);

  useEffect(() => {
    if (!prayerReminderNativeAvailable() || !enabled || !readyToSchedule || !Object.keys(records).length) return undefined;
    const timer = window.setTimeout(() => {
      void reconcilePrayerReminderSchedules({ records, preferences, now: Date.now(), language })
        .then((result) => window.dispatchEvent(new CustomEvent("alansar:prayer-reminder-schedule-status", { detail: result.warning || "scheduled" })))
        .catch(() => window.dispatchEvent(new CustomEvent("alansar:prayer-reminder-schedule-status", { detail: "failed" })));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [enabled, readyToSchedule, records, preferences, language, location, calculation.method, calculation.school, offsetsKey]);

  return null;
}
