"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useAppLanguage } from "../../AppLanguageContext";
import { readCalendarReminders, withCalendarReminderScheduleResult, writeCalendarReminders } from "./calendarReminders.js";
import { calendarReminderNativeAvailable, reconcileCalendarReminderNotifications } from "./calendarReminderNative.js";

export default function CalendarReminderCoordinator() {
  const { language } = useAppLanguage();

  useEffect(() => {
    if (!calendarReminderNativeAvailable()) return undefined;
    let active = true;
    let appStateHandle;
    let inFlight = false;
    let queued = false;

    const reconcile = async () => {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const state = readCalendarReminders();
        if (state.reminders.length) {
          const result = await reconcileCalendarReminderNotifications(state.reminders, language);
          if (active && result.available) {
            let next = state;
            for (const item of result.results) next = withCalendarReminderScheduleResult(next, item.reminderId, item);
            if (JSON.stringify(next) !== JSON.stringify(state) && writeCalendarReminders(next)) {
              window.dispatchEvent(new CustomEvent("alansar:calendar-reminders-changed", { detail: { source: "scheduler" } }));
            }
          }
        }
      } catch {
        if (active) {
          const state = readCalendarReminders();
          let next = state;
          for (const reminder of state.reminders) {
            next = withCalendarReminderScheduleResult(next, reminder.id, { warning: "failed", scheduledIds: reminder.scheduledNotificationIds || [] });
          }
          if (JSON.stringify(next) !== JSON.stringify(state) && writeCalendarReminders(next)) {
            window.dispatchEvent(new CustomEvent("alansar:calendar-reminders-changed", { detail: { source: "scheduler" } }));
          }
        }
      } finally {
        inFlight = false;
        if (active && queued) { queued = false; void reconcile(); }
      }
    };

    const visibilityChanged = () => { if (document.visibilityState === "visible") void reconcile(); };
    const permissionChanged = () => { void reconcile(); };
    void reconcile();
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("alansar:calendar-reminder-permission-changed", permissionChanged);
    if (Capacitor.isNativePlatform()) {
      void App.addListener("appStateChange", ({ isActive }) => { if (isActive) void reconcile(); }).then((handle) => {
        if (active) appStateHandle = handle;
        else void handle.remove();
      });
    }

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("alansar:calendar-reminder-permission-changed", permissionChanged);
      void appStateHandle?.remove();
    };
  }, [language]);

  return null;
}
