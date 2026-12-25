import { Capacitor } from "@capacitor/core";
import { reconcileDevotionalReminderSchedules } from "./devotionalReminders.js";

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

export function devotionalReminderNativeAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");
}

export async function requestDevotionalReminderPermission() {
  if (!devotionalReminderNativeAvailable()) return { available: false, permission: "unavailable" };
  const plugin = await loadPlugin();
  let { display } = await plugin.checkPermissions();
  if (display !== "granted" && display !== "denied") ({ display } = await plugin.requestPermissions());
  return { available: true, permission: display };
}

export async function reconcileDevotionalReminderNotifications(requests, preserveReminderIds = []) {
  if (!devotionalReminderNativeAvailable()) return { available: false, permission: "unavailable", scheduledIds: [], warning: "unavailable" };
  const plugin = await loadPlugin();
  return runExclusive(async () => ({ available: true, ...await reconcileDevotionalReminderSchedules(plugin, requests, preserveReminderIds, Capacitor.getPlatform()) }));
}

export async function addDevotionalReminderActionListener(onContent) {
  if (!devotionalReminderNativeAvailable()) return null;
  const plugin = await loadPlugin();
  return plugin.addListener("localNotificationActionPerformed", ({ notification }) => {
    const contentId = notification?.extra?.alansarKind === "devotional-reminder" ? notification.extra.contentId : null;
    if (typeof contentId === "string" && contentId) onContent(contentId);
  });
}
