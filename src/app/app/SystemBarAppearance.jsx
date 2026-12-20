"use client";

import { useEffect, useRef } from "react";
import { Capacitor, SystemBarType, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { usePathname } from "next/navigation";
import { useAudioPlayer } from "./features/audio/AudioPlayerContext";
import { useAppearance } from "./AppearanceContext";

function surfaceLuminanceAt(x, y, fallbackDark) {
  let element = document.elementFromPoint(x, y);
  while (element && element !== document.documentElement) {
    const value = getComputedStyle(element).backgroundColor;
    const match = value.match(/^rgba?\(([^)]+)\)$/i);
    if (match) {
      const channels = match[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
      const alpha = channels.length > 3 ? channels[3] : 1;
      if (channels.length >= 3 && alpha > 0.02) {
        const linear = channels.slice(0, 3).map((channel) => {
          const normalized = Math.max(0, Math.min(255, channel)) / 255;
          return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
        });
        return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
      }
    }
    element = element.parentElement;
  }
  return fallbackDark ? 0 : 1;
}

function styleForSurface(luminance) {
  return luminance >= 0.48 ? "LIGHT" : "DARK";
}

export default function SystemBarAppearance() {
  const pathname = usePathname();
  const { theme } = useAppearance();
  const { expanded } = useAudioPlayer();
  const previousStyles = useRef("");

  useEffect(() => {
    if (Capacitor.getPlatform() !== "android") return undefined;
    let frame = 0;
    const sync = () => {
      const rootStyle = getComputedStyle(document.documentElement);
      const topInset = Number.parseFloat(rootStyle.getPropertyValue("--safe-area-inset-top")) || 0;
      const bottomInset = Number.parseFloat(rootStyle.getPropertyValue("--safe-area-inset-bottom")) || 0;
      const topY = Math.max(1, Math.min(window.innerHeight - 1, topInset / 2));
      const bottomY = Math.max(0, window.innerHeight - Math.max(1, bottomInset / 2));
      const fallbackDark = theme === "dark";
      const status = styleForSurface(surfaceLuminanceAt(window.innerWidth / 2, topY, fallbackDark));
      const navigation = styleForSurface(surfaceLuminanceAt(window.innerWidth / 2, bottomY, fallbackDark));
      const key = status + ":" + navigation;
      if (key === previousStyles.current) return;
      previousStyles.current = key;
      void Promise.all([
        SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: status === "LIGHT" ? SystemBarsStyle.Light : SystemBarsStyle.Dark }),
        SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: navigation === "LIGHT" ? SystemBarsStyle.Light : SystemBarsStyle.Dark }),
      ]).catch(() => {});
    };
    frame = window.requestAnimationFrame(sync);
    return () => window.cancelAnimationFrame(frame);
  }, [expanded, pathname, theme]);

  return null;
}
