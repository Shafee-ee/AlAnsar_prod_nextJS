import { Capacitor } from "@capacitor/core";
import { mobileAccountPaths, mobileReturnTo } from "../auth/mobileAuthNavigation.js";

const storageKey = "alansar-native-push";

export function nativePushSettings() {
  try { return JSON.parse(localStorage.getItem(storageKey) || "{}") || {}; }
  catch { return {}; }
}

export function saveNativePushSettings(update) {
  const settings = { ...nativePushSettings(), ...update };
  localStorage.setItem(storageKey, JSON.stringify(settings));
  return settings;
}

export async function syncNativePush(input, user) {
  const settings = nativePushSettings();
  const secret = settings.secret ?? Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const serial = (settings.serial ?? 0) + 1;
  saveNativePushSettings({ secret, serial });
  const headers = { "Content-Type": "application/json", "X-Push-Installation": secret };
  if (user) headers.Authorization = "Bearer " + await user.getIdToken();
  if (nativePushSettings().serial !== serial) return;
  const response = await fetch("/api/notifications/devices", {
    method: "POST", headers, body: JSON.stringify({ ...input, serial }),
    signal: AbortSignal.timeout(5000), cache: "no-store",
  });
  if (!response.ok && nativePushSettings().serial === serial) throw new Error("Push registration unavailable");
}

export async function detachNativePush() {
  if (!Capacitor.isNativePlatform() || !nativePushSettings().secret) return;
  await syncNativePush({ action: "remove" });
}

export async function clearNativePushTray() {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications")) return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.removeAllDeliveredNotifications();
}

export function nativePushDestination(data) {
  if (!/^[a-f0-9]{64}$/.test(data?.deliveryId ?? "")) return null;
  if (typeof data.destination === "string" && mobileReturnTo(data.destination) === data.destination) return data.destination;
  const route = data.kind === "calendar" ? "/app/calendar"
    : data.kind === "inbox" ? mobileAccountPaths.notifications : null;
  return route && mobileReturnTo(route) === route ? route : null;
}
