"use client";

import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { PushNotifications } from "@capacitor/push-notifications";
import Link from "next/link";
import toast from "react-hot-toast";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useAppLanguage } from "../../AppLanguageContext";
import { useAppLocation } from "../location/LocationContext";
import { clearNativePushTray, detachNativePush, nativePushDestination, nativePushSettings, saveNativePushSettings, syncNativePush } from "./nativePushClient";

const PushContext = createContext(null);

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
      setPermission(status.startsWith("prompt") && stored.asked ? "denied" : status);
      setSettings(stored);
      if (status === "granted" && stored.enabled) await PushNotifications.register();
      else if (stored.secret) await detachNativePush();
    }
    const onError = () => { if (active) setFailed(true); };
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
    })().catch(onError);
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
    if (!languageReady || !locationReady || !settings.enabled || permission !== "granted" || !token) return;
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
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [ready, authReady, user, role, token, permission, language, languageReady, cityId, locationReady,
    settings.enabled, settings.publicOptIn, refresh]);

  async function enable() {
    setFailed(false);
    try {
      let status = (await PushNotifications.checkPermissions()).receive;
      if (status.startsWith("prompt") && !nativePushSettings().asked) {
        saveNativePushSettings({ asked: true });
        status = (await PushNotifications.requestPermissions()).receive;
      }
      setPermission(status.startsWith("prompt") ? "denied" : status);
      if (status !== "granted") return;
      setSettings(saveNativePushSettings({ enabled: true }));
      setRefresh((value) => value + 1);
      await PushNotifications.register();
    } catch { setFailed(true); }
  }

  async function disable() {
    setSettings(saveNativePushSettings({ enabled: false }));
    setToken("");
    try {
      await detachNativePush();
      await PushNotifications.unregister();
      await clearNativePushTray();
      setFailed(false);
    } catch { setFailed(true); }
  }

  return <PushContext.Provider value={{
    platform, permission, failed, enabled: settings.enabled === true, publicOptIn: settings.publicOptIn === true,
    enable, disable, setPublicOptIn: (publicOptIn) => setSettings(saveNativePushSettings({ publicOptIn })),
  }}>
    {destination && <Link ref={link} href={destination} hidden />}
    {children}
  </PushContext.Provider>;
}
