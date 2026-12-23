import { Capacitor } from "@capacitor/core";
import { CALENDAR_REMINDER_ID_BASE, CALENDAR_REMINDER_ID_RANGE, reconcileCalendarReminderSchedules, replaceCalendarReminderSchedules } from "./calendarReminders.js";

let pluginPromise;
let mutationQueue = Promise.resolve();

function loadPlugin() {
  pluginPromise ||= import("@capacitor/local-notifications").then(({ LocalNotifications }) => LocalNotifications);
  return pluginPromise;
}

function runExclusive(operation) {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function calendarReminderNativeAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");
}

export async function requestCalendarReminderPermission() {
  if (!calendarReminderNativeAvailable()) return { available: false, permission: "unavailable" };
  const LocalNotifications = await loadPlugin();
  let { display } = await LocalNotifications.checkPermissions();
  if (display !== "granted" && display !== "denied") ({ display } = await LocalNotifications.requestPermissions());
  return { available: true, permission: display };
}

export async function cancelCalendarReminderNotifications(ids = []) {
  if (!calendarReminderNativeAvailable() || !ids.length) return { cancelled: 0, warning: calendarReminderNativeAvailable() ? null : "unavailable" };
  const LocalNotifications = await loadPlugin();
  return runExclusive(async () => {
    const pending = await LocalNotifications.getPending();
    const ownIds = new Set((pending.notifications || [])
      .filter((item) => item.extra?.alansarKind === "calendar-reminder")
      .map(({ id }) => Number(id)));
    const selected = [...new Set(ids.map(Number).filter((id) => Number.isSafeInteger(id) && id >= CALENDAR_REMINDER_ID_BASE && id < CALENDAR_REMINDER_ID_BASE + CALENDAR_REMINDER_ID_RANGE && ownIds.has(id)))];
    if (selected.length) await LocalNotifications.cancel({ notifications: selected.map((id) => ({ id })) });
    return { cancelled: selected.length, warning: null };
  });
}

export async function scheduleCalendarReminderNotifications(notifications) {
  if (!calendarReminderNativeAvailable()) return { scheduled: 0, warning: "unavailable" };
  if (!notifications.length) return { scheduled: 0, warning: "no-future-times" };
  const LocalNotifications = await loadPlugin();
  return runExclusive(() => replaceCalendarReminderSchedules(LocalNotifications, { notifications }));
}

export async function replaceCalendarReminderNotifications(previousIds, notifications, now = Date.now()) {
  if (!calendarReminderNativeAvailable()) return { scheduled: 0, scheduledIds: [], warning: "unavailable" };
  const LocalNotifications = await loadPlugin();
  return runExclusive(() => replaceCalendarReminderSchedules(LocalNotifications, { previousIds, notifications, now }));
}

export async function reconcileCalendarReminderNotifications(reminders, language = "en", now = Date.now()) {
  if (!calendarReminderNativeAvailable()) return { available: false, results: [] };
  const LocalNotifications = await loadPlugin();
  return runExclusive(async () => ({ available: true, results: await reconcileCalendarReminderSchedules(LocalNotifications, { reminders, language, now }) }));
}
