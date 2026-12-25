"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { prayerLocationPreferenceKey } from "../../../../lib/prayerAdjustmentPreferences.js";
import { usePrayerCalculationSettings } from "../prayer/PrayerCalculationSettings.jsx";
import { usePrayerAdjustmentPreferences } from "../prayer/usePrayerAdjustmentPreferences.js";
import { dateInTimeZone, fetchEffectivePrayerTimes, shiftDate } from "../prayer/prayerLogic.js";
import { addDevotionalReminderActionListener, devotionalReminderNativeAvailable, reconcileDevotionalReminderNotifications } from "./devotionalReminderNative.js";
import { buildDevotionalReminderRequests, localDevotionalDateKey, readDevotionalReminders } from "./devotionalReminders.js";

export default function DevotionalReminderCoordinator() {
  const { language } = useAppLanguage();
  const { location, ready: locationReady } = useAppLocation();
  const calculation = usePrayerCalculationSettings();
  const adjustment = usePrayerAdjustmentPreferences({ locationKey: prayerLocationPreferenceKey(location), language });

  useEffect(() => {
    if (!devotionalReminderNativeAvailable()) return undefined;
    let active = true;
    let appStateHandle;
    let actionHandle;
    let inFlight = false;
    let queued = false;

    const reconcile = async () => {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const { reminders } = readDevotionalReminders();
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const prayerTimeZone = location.timeZone || timeZone;
        const today = localDevotionalDateKey(new Date(), prayerTimeZone);
        const needsPrayer = reminders.some((reminder) => reminder.enabled && reminder.kind === "prayer");
        const prayerReminders = reminders.filter((reminder) => reminder.enabled && reminder.kind === "prayer");
        let prayerRecords = {};
        const preserveIds = [];
        if (needsPrayer && locationReady && adjustment.ready) {
          const dates = [...new Set([
            ...Array.from({ length: 7 }, (_, index) => shiftDate(today, index)),
            ...prayerReminders.filter((reminder) => reminder.frequency === "once" && reminder.date >= today).map((reminder) => reminder.date),
          ])].sort();
          const results = await Promise.allSettled(dates.map((date) => fetchEffectivePrayerTimes(location, date, calculation.method, calculation.school, adjustment.offsetsMinutes)));
          results.forEach((result, index) => {
            if (result.status === "fulfilled" && result.value?.occurrenceEpochs) prayerRecords[dates[index]] = result.value;
            else preserveIds.push(...prayerReminders.map((reminder) => reminder.id));
          });
        } else if (needsPrayer) preserveIds.push(...prayerReminders.map((reminder) => reminder.id));

        const requests = buildDevotionalReminderRequests({ reminders, now: Date.now(), timeZone, prayerTimeZone, language, prayerRecords, horizonDays: 7 });
        const result = await reconcileDevotionalReminderNotifications(requests, preserveIds);
        if (result.warning) window.dispatchEvent(new CustomEvent("alansar:devotional-reminder-status", { detail: result }));
      } catch {
        if (active) window.dispatchEvent(new CustomEvent("alansar:devotional-reminder-status", { detail: { warning: "failed" } }));
      } finally {
        inFlight = false;
        if (active && queued) { queued = false; void reconcile(); }
      }
    };

    const changed = () => { void reconcile(); };
    const onAction = (contentId) => { window.location.href = `/app/library/${encodeURIComponent(contentId)}`; };
    void reconcile();
    void addDevotionalReminderActionListener(onAction).then((handle) => {
      if (active) actionHandle = handle;
      else void handle?.remove();
    }).catch(() => {});
    const visibility = () => { if (document.visibilityState === "visible") void reconcile(); };
    const online = () => { void reconcile(); };
    const horizon = window.setInterval(() => void reconcile(), 6 * 60 * 60 * 1000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", online);
    window.addEventListener("alansar:devotional-reminders-changed", changed);
    window.addEventListener("alansar:devotional-reminder-permission-changed", changed);
    if (Capacitor.isNativePlatform()) void App.addListener("appStateChange", ({ isActive }) => { if (isActive) void reconcile(); }).then((handle) => {
      if (active) appStateHandle = handle;
      else void handle.remove();
    }).catch(() => {});
    return () => {
      active = false;
      window.clearInterval(horizon);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", online);
      window.removeEventListener("alansar:devotional-reminders-changed", changed);
      window.removeEventListener("alansar:devotional-reminder-permission-changed", changed);
      void actionHandle?.remove();
      void appStateHandle?.remove();
    };
  }, [language, locationReady, location, calculation.method, calculation.school, adjustment.ready, adjustment.offsetsMinutes]);

  return null;
}
