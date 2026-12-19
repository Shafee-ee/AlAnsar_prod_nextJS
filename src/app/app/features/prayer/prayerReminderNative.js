import { Capacitor } from "@capacitor/core";
import { cancelOwnedPrayerReminders, replacePrayerReminderSchedules } from "./prayerReminderScheduler.js";

let mutationQueue = Promise.resolve();
const runExclusive = (operation) => {
  mutationQueue = mutationQueue.then(operation, operation);
  return mutationQueue;
};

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

export async function reconcilePrayerReminderSchedules({ records, preferences, now, language }) {
  if (!prayerReminderNativeAvailable()) return { scheduled: 0, warning: "unavailable" };
  return runExclusive(async () => {
    const plugin = (await import("@capacitor/local-notifications")).LocalNotifications;
    return replacePrayerReminderSchedules(plugin, { records, preferences, now, language, platform: Capacitor.getPlatform() });
  });
}

export async function cancelPrayerReminderSchedules() {
  if (!prayerReminderNativeAvailable()) return 0;
  return runExclusive(async () => {
    const plugin = (await import("@capacitor/local-notifications")).LocalNotifications;
    return cancelOwnedPrayerReminders(plugin);
  });
}
