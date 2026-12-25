"use client";

import { useAppLanguage } from "./AppLanguageContext";
import AppNavigation from "./AppNavigation";
import { AppHeader } from "./AppShell";
import { AppLocationProvider, useAppLocation } from "./features/location/LocationContext";
import NativePushProvider from "./features/notifications/NativePushProvider";
import ProfileSetupPrompt from "@/components/ProfileSetupPrompt";
import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { usePathname } from "next/navigation";
import { AudioPlayerHost, AudioProvider } from "./features/audio/AudioPlayerContext";
import { usePrayerAdjustmentPreferences } from "./features/prayer/usePrayerAdjustmentPreferences.js";
import { prayerLocationPreferenceKey } from "../../lib/prayerAdjustmentPreferences.js";
import PrayerReminderCoordinator from "./features/prayer/PrayerReminderCoordinator.jsx";
import CalendarReminderCoordinator from "./features/calendar/CalendarReminderCoordinator.jsx";
import DevotionalReminderCoordinator from "./features/devotionals/DevotionalReminderCoordinator.jsx";
import { useAppearance } from "./AppearanceContext";
import SystemBarAppearance from "./SystemBarAppearance";
import { HomeSnapshotProvider } from "./features/home/HomeSnapshotProvider";

function PrayerAdjustmentInitializer() {
  const { language } = useAppLanguage();
  const { location } = useAppLocation();
  usePrayerAdjustmentPreferences({ locationKey: prayerLocationPreferenceKey(location), language });
  return null;
}

function NativeBackHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let active = true;
    const listener = App.addListener("backButton", ({ canGoBack }) => {
      if (!active) return;
      const nativeSheet = document.querySelector("[data-mobile-sheet=\"true\"]");
      if (nativeSheet) {
        window.dispatchEvent(new CustomEvent("alansar:mobile-sheet-back"));
        return;
      }
      if (document.querySelector("[data-expanded-audio-player=\"true\"]")) {
        window.dispatchEvent(new CustomEvent("alansar:mobile-sheet-back"));
        return;
      }
      const dialog = document.querySelector("dialog[open]");
      if (dialog) {
        dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
        return;
      }
      const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
      if (currentPath === "/app") {
        void App.minimizeApp().catch(() => App.exitApp());
      } else if (canGoBack && window.history.length > 1) {
        window.history.back();
      } else {
        window.location.assign("/app");
      }
    });
    return () => { active = false; listener.then((handle) => handle.remove()); };
  }, []);
  return null;
}

export default function AppLanguageContent({ children }) {
  const { language } = useAppLanguage();
  const { theme, colourTheme } = useAppearance();
  const pathname = usePathname();
  const prayerPreviewOnly = pathname === "/app/dev/prayer-card-preview";
  return <AppLocationProvider>
    {prayerPreviewOnly ? <div className="app-container min-h-screen" data-mobile-theme={theme} data-mobile-color-theme={colourTheme}>{children}</div> : <>
      <PrayerAdjustmentInitializer />
      <PrayerReminderCoordinator />
      <CalendarReminderCoordinator />
      <DevotionalReminderCoordinator />
      <NativeBackHandler />
      <NativePushProvider>
        <AudioProvider><HomeSnapshotProvider><SystemBarAppearance /><div className="app-container min-h-screen" data-mobile-theme={theme} data-mobile-color-theme={colourTheme}>
          <ProfileSetupPrompt language={language} mobileAppearance />
          <AppHeader />
          <AppNavigation>{children}</AppNavigation>
          <AudioPlayerHost />
        </div></HomeSnapshotProvider></AudioProvider>
      </NativePushProvider>
    </>}
  </AppLocationProvider>;
}
