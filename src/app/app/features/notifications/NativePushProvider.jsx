"use client";

import { Capacitor, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { PushNotifications } from "@capacitor/push-notifications";
import Link from "next/link";
import toast from "react-hot-toast";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { clearNativePushTray, detachNativePush, nativePushDestination, nativePushSettings, saveNativePushSettings, syncNativePush } from "./nativePushClient";
import { shouldRequestNativePushPermission } from "./nativePushPermission";

const PushContext = createContext(null);
const NotificationSettings = registerPlugin("NotificationSettings");

export const useNativePush = () => useContext(PushContext);

export default function NativePushProvider({ children }) {
  const { user, profile, authReady } = useAuth();
  const { language, ready: languageReady } = useAppLanguage();
  const { location, calendarCity, ready: locationReady } = useAppLocation();
  const [settings, setSettings] = useState({});
  const [permission, setPermission] = useState("unavailable");
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [destination, setDestination] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const link = useRef(null);
  const lastTap = useRef(null);
  const boundUser = useRef(undefined);
  const platform = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PushNotifications");

  // Missing is the pre-existing-installation state. Only `false` is an
  // explicit opt-out; this keeps old installations eligible for migration.
  const pushEnabled = settings.enabled !== false;

  function reportFailure(phase, error) {
    // Keep diagnostics useful without ever logging the FCM token, auth header,
    // installation secret, or the provider error payload.
    console.error("Native push lifecycle failed", {
      phase,
      code: typeof error?.code === "string" ? error.code : error?.name || "unknown",
    });
    setFailed(true);
  }

  useEffect(() => {
    if (!platform) return;
    let active = true;
    const handles = [];
    const listen = async (registration) => {
      const handle = await registration;
      if (active) handles.push(handle);
      else await handle.remove();
    };
    async function check() {
      const status = (await PushNotifications.checkPermissions()).receive;
      if (!active) return;
      const stored = nativePushSettings();
      // Preserve the established startup request for installations that have
      // not explicitly disabled push. Rationale prompts remain requestable
      // from the in-app Allow notifications action.
      if (status === "prompt" && stored.enabled !== false) {
        saveNativePushSettings({ asked: true });
        status = (await PushNotifications.requestPermissions()).receive;
        if (!active) return;
      }
      setPermission(status);
      setSettings(stored);
      if (status === "granted" && stored.enabled !== false) await PushNotifications.register();
      else if (stored.secret && (stored.enabled === false || status === "denied")) await detachNativePush();
    }
    const onError = (error) => { if (active) reportFailure("native-registration", error); };
    void (async () => {
      await Promise.all([
        listen(PushNotifications.addListener("registration", ({ value }) => { if (active) setToken(value); })),
        listen(PushNotifications.addListener("registrationError", onError)),
        listen(PushNotifications.addListener("pushNotificationReceived", ({ data }) => {
          if (!active) return;
          const path = nativePushDestination(data);
          if (!path) return;
          window.dispatchEvent(new Event("alansar:inbox-changed"));
          toast((notice) => <Link href={path} onClick={() => toast.dismiss(notice.id)}>
            {document.documentElement.lang === "kn" ? "ಅಧಿಸೂಚನೆಯನ್ನು ತೆರೆಯಿರಿ" : "Open notification"}
          </Link>, { id: data.deliveryId });
        })),
        listen(PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
          const path = nativePushDestination(notification.data);
          if (!active || !path || lastTap.current === notification.data.deliveryId) return;
          lastTap.current = notification.data.deliveryId;
          setDestination(path);
        })),
        listen(App.addListener("appStateChange", ({ isActive }) => {
          if (!isActive || !active) return;
          window.dispatchEvent(new Event("alansar:inbox-changed"));
          void check().then(() => { if (active) setRefresh((value) => value + 1); }).catch(onError);
        })),
      ]);
      if (!active) return;
      setReady(true);
      await check();
    })().catch((error) => { if (active) reportFailure("native-startup", error); });
    return () => { active = false; handles.forEach((handle) => void handle.remove()); };
  }, [platform]);

  useEffect(() => {
    if (destination && authReady && link.current) {
      link.current.click();
      setDestination(null);
    }
  }, [destination, authReady]);

  const cityId = calendarCity || (location.id === "current-location" ? null : location.id);
  const role = profile?.role;
  useEffect(() => {
    if (!ready) return;
    if (!authReady || (user && !role)) {
      if (boundUser.current) {
        boundUser.current = undefined;
        void detachNativePush().catch(() => setFailed(true));
        void clearNativePushTray().catch(() => {});
      }
      return;
    }
    if (!languageReady || !locationReady || !pushEnabled || permission !== "granted" || !token) return;
    if (!user && !settings.publicOptIn) {
      if (boundUser.current || nativePushSettings().secret) void detachNativePush().catch(() => setFailed(true));
      boundUser.current = null;
      return;
    }
    if (boundUser.current && boundUser.current !== user?.uid) void clearNativePushTray().catch(() => {});
    let active = true;
    boundUser.current = user?.uid ?? null;
    void syncNativePush({ action: "register", token, language, cityId, publicOptIn: settings.publicOptIn === true }, user)
      .then(() => { if (active) setFailed(false); })
      .catch((error) => { if (active) reportFailure("server-registration", error); });
    return () => { active = false; };
  }, [ready, authReady, user, role, token, permission, language, languageReady, cityId, locationReady,
    pushEnabled, settings.publicOptIn, refresh]);

  async function enable() {
    setFailed(false);
    try {
      let status = (await PushNotifications.checkPermissions()).receive;
      if (shouldRequestNativePushPermission(status)) {
        saveNativePushSettings({ asked: true });
        status = (await PushNotifications.requestPermissions()).receive;
      }
      setPermission(status);
      if (status !== "granted") return;
      setSettings(saveNativePushSettings({ enabled: true }));
      setRefresh((value) => value + 1);
      await PushNotifications.register();
    } catch (error) { reportFailure("enable", error); }
  }

  async function openSettings() {
    setFailed(false);
    try { await NotificationSettings.openAppSettings(); }
    catch (error) { reportFailure("open-settings", error); }
  }

  async function disable() {
    setSettings(saveNativePushSettings({ enabled: false }));
    setToken("");
    try {
      await detachNativePush();
      await PushNotifications.unregister();
      await clearNativePushTray();
      setFailed(false);
    } catch (error) { reportFailure("disable", error); }
  }

  return <PushContext.Provider value={{
    platform, android: Capacitor.getPlatform() === "android",
    androidSettingsAvailable: Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("NotificationSettings"),
    permission, failed, enabled: pushEnabled, publicOptIn: settings.publicOptIn === true,
    enable, disable, openSettings,
    setPublicOptIn: (publicOptIn) => setSettings(saveNativePushSettings({ publicOptIn })),
  }}>
    {destination && <Link ref={link} href={destination} hidden />}
    {children}
  </PushContext.Provider>;
}
