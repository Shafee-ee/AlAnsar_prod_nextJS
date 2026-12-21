"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { authenticatedFetch } from "@/lib/authenticatedFetch";
import { defaultPrayerAdjustmentPreferences, defaultPrayerOffsets, prayerAdjustmentMessage, prayerAdjustmentSyncMessage } from "../../../../lib/prayerAdjustmentPreferences.js";
import { getSharedPrayerAdjustmentSession, PrayerAdjustmentSession } from "./prayerAdjustmentSession.js";

let activeAuthUser = null;
let activeValidator = null;

export function usePrayerAdjustmentPreferences({ locationKey, language = "en", validateOffsets = null, enabled = true } = {}) {
  const { user, profile, authReady } = useAuth();
  if (enabled) activeAuthUser = user;
  const validateRef = useRef(validateOffsets);
  validateRef.current = validateOffsets;
  if (enabled && validateOffsets) activeValidator = (...args) => validateRef.current?.(...args) ?? false;
  const session = getSharedPrayerAdjustmentSession(() => {
    let storage = null;
    try { storage = typeof window === "undefined" ? null : window.localStorage; } catch { /* Use in-memory defaults. */ }
    return new PrayerAdjustmentSession({
      storage,
      language,
      validateOffsets: (...args) => activeValidator?.(...args) ?? false,
      syncRemote: async (uid, preferences) => {
        const activeUser = activeAuthUser;
        if (!activeUser || activeUser.uid !== uid) throw new Error("Account changed before prayer adjustments could sync.");
        const response = await authenticatedFetch("/api/auth/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prayerAdjustmentPreferences: preferences }),
        }, activeUser);
        const data = await response.json().catch(() => null);
        if (!response.ok || data?.prayerAdjustmentPreferences == null) {
          throw new Error(data?.error || "Prayer adjustment synchronization failed.");
        }
        return data.prayerAdjustmentPreferences;
      },
    });
  });
  const [snapshot, setSnapshot] = useState(() => session.snapshot());

  useEffect(() => enabled ? session.subscribe(setSnapshot) : undefined, [enabled, session]);
  useEffect(() => { if (enabled) session.setLanguage(language); }, [enabled, language, session]);
  useEffect(() => {
    if (!enabled || !validateOffsets) return undefined;
    activeValidator = (...args) => validateRef.current?.(...args) ?? false;
    session.setValidator((...args) => activeValidator?.(...args) ?? false);
    return () => {
      if (activeValidator) {
        activeValidator = null;
        session.setValidator(() => false);
      }
    };
  }, [enabled, validateOffsets, session]);
  useEffect(() => {
    if (!enabled) return undefined;
    if (!authReady) {
      session.deactivate();
      return;
    }
    session.activate(user?.uid || null, profile?.prayerAdjustmentPreferences || null);
  }, [enabled, authReady, user?.uid, profile?.prayerAdjustmentPreferences, session]);
  useEffect(() => {
    if (!enabled || !authReady) return undefined;
    const reload = () => { session.reloadLocal(); session.retrySync(); };
    const onStorage = (event) => {
      if (!event.key || event.key.includes("alansar-prayer-adjustments-v1")) reload();
    };
    window.addEventListener("online", reload);
    window.addEventListener("focus", reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("online", reload);
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [enabled, authReady, session]);

  const setOffset = useCallback((prayerName, value) => session.setOffset(locationKey, prayerName, value), [locationKey, session]);
  const setOffsets = useCallback((offsets) => session.setOffsets(locationKey, offsets), [locationKey, session]);
  const resetLocation = useCallback(() => session.resetLocation(locationKey), [locationKey, session]);
  const preferences = snapshot.ready ? snapshot.preferences : defaultPrayerAdjustmentPreferences();
  const offsetsMinutes = useMemo(() => preferences.locations[locationKey]?.offsetsMinutes || defaultPrayerOffsets(), [preferences, locationKey]);
  return {
    preferences,
    offsetsMinutes,
    ready: snapshot.ready,
    syncStatus: snapshot.syncStatus,
    statusMessage: prayerAdjustmentSyncMessage(snapshot.syncStatus, language),
    setOffset,
    setOffsets,
    resetLocation,
    validationMessage: (code) => prayerAdjustmentMessage(code, language),
  };
}
