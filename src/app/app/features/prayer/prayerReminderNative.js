import { Capacitor } from "@capacitor/core";
import { createPrayerReminderMutationQueue } from "./prayerReminderScheduler.js";

let mutationQueuePromise;

function getQueue() {
  mutationQueuePromise ||= import("@capacitor/local-notifications").then(({ LocalNotifications }) => createPrayerReminderMutationQueue(LocalNotifications));
  return mutationQueuePromise;
}

export function prayerReminderNativeAvailable() {
  return Capacitor.getPlatform() === "android" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");
}

export async function getPrayerReminderPermission() {
  if (!prayerReminderNativeAvailable()) return { available: false, permission: "unavailable", exact: "unavailable" };
  const plugin = (await import("@capacitor/local-notifications")).LocalNotifications;
  const [{ display }, exactResult] = await Promise.all([
    plugin.checkPermissions(),
    Capacitor.getPlatform() === "android" ? plugin.checkExactNotificationSetting().catch(() => ({ exact_alarm: "unavailable" })) : Promise.resolve({ exact_alarm: "not-required" }),
  ]);
  return { available: true, permission: display, exact: exactResult.exact_alarm };
}

export async function requestPrayerReminderPermission() {
  if (!prayerReminderNativeAvailable()) return getPrayerReminderPermission();
  const plugin = (await import("@capacitor/local-notifications")).LocalNotifications;
  let { display } = await plugin.checkPermissions();
  if (display !== "granted" && display !== "denied") ({ display } = await plugin.requestPermissions());
  let exact = "not-required";
  if (Capacitor.getPlatform() === "android") {
    exact = (await plugin.checkExactNotificationSetting()).exact_alarm;
  }
  return { available: true, permission: display, exact };
}

export async function openPrayerExactAlarmSettings() {
  if (!prayerReminderNativeAvailable() || Capacitor.getPlatform() !== "android") return { exact_alarm: "unavailable" };
  const plugin = (await import("@capacitor/local-notifications")).LocalNotifications;
  return plugin.changeExactNotificationSetting();
}

export async function reconcilePrayerReminderSchedules({ records, preferences, now, language, timingConfigKey }) {
  if (!prayerReminderNativeAvailable()) return { scheduled: 0, warning: "unavailable" };
  const queue = await getQueue();
  return queue.reconcile({ records, preferences, now, language, platform: Capacitor.getPlatform(), timingConfigKey });
}

export async function cancelPrayerReminderSchedules() {
  if (!prayerReminderNativeAvailable()) return 0;
  const queue = await getQueue();
  return queue.cancel();
}

export async function prunePrayerReminderSchedules(preferences, options) {
  if (!prayerReminderNativeAvailable()) return 0;
  const queue = await getQueue();
  return queue.prune(preferences, options);
}
