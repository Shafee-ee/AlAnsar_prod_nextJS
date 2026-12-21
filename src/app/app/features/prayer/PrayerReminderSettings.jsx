"use client";

import { useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Bell, BellOff, Play, Volume2, VolumeX } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { PRAYER_REMINDER_MODES, PRAYER_REMINDER_PRAYERS, readPrayerReminderPreferences, setPrayerReminderMode } from "./prayerReminderPreferences.js";
import { getPrayerReminderPermission, openPrayerExactAlarmSettings, prayerReminderNativeAvailable, requestPrayerReminderPermission } from "./prayerReminderNative.js";

const labels = {
  en: {
    title: "Prayer reminders", description: "Choose a reminder sound for each obligatory prayer. Sunrise is informational and has no reminder.",
    local: "These preferences are saved on this device and work offline.", browser: "Native delivery is available in the installed Android app.",
    permission: "Allow notifications to receive prayer reminders.", allow: "Allow notifications", denied: "Notifications are blocked in Android settings. Enable them there to receive reminders.",
    exact: "Allow alarms and reminders access for delivery close to the prayer time.", exactAction: "Open alarm settings", inexact: "Exact alarm access is off. Android may deliver reminders later than the prayer time.",
    chime: "Gentle chime", system: "System sound", silent: "Silent", off: "Off", preview: "Preview chime", playing: "Playing preview", status: "Reminder preference saved.", unavailable: "Notification permission is unavailable.", azaanUnavailable: "Short Azaan recordings will appear here after licensed excerpts are approved.",
    scheduleStatus: { scheduled: "Prayer reminders scheduled.", inexact: "Reminders are scheduled, but Android may deliver them late without exact-alarm access.", "permission-denied": "Reminders are saved but cannot be scheduled until notification permission is granted.", failed: "Unable to schedule reminders. Reopen this screen or try again." },
    prayers: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
  },
  kn: {
    title: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು", description: "ಪ್ರತಿ ಕಡ್ಡಾಯ ನಮಾಝ್‌ಗೆ ಜ್ಞಾಪನೆ ಧ್ವನಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಸೂರ್ಯೋದಯ ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ; ಅದಕ್ಕೆ ಜ್ಞಾಪನೆ ಇಲ್ಲ.",
    local: "ಈ ಆದ್ಯತೆಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುತ್ತವೆ ಮತ್ತು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿಯೂ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ.", browser: "ಸ್ಥಾಪಿತ Android ಆ್ಯಪ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯ ಅಧಿಸೂಚನೆಗಳು ಲಭ್ಯ.",
    permission: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ಪಡೆಯಲು ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ.", allow: "ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ", denied: "Android ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಜ್ಞಾಪನೆಗಳಿಗಾಗಿ ಅಲ್ಲಿ ಅನುಮತಿಸಿ.",
    exact: "ನಮಾಝ್ ಸಮಯಕ್ಕೆ ಸಮೀಪವಾಗಿ ತಲುಪಿಸಲು ಅಲಾರಂ ಮತ್ತು ಜ್ಞಾಪನೆ ಪ್ರವೇಶವನ್ನು ಅನುಮತಿಸಿ.", exactAction: "ಅಲಾರಂ ಸೆಟ್ಟಿಂಗ್ ತೆರೆಯಿರಿ", inexact: "ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶ ಆಫ್ ಆಗಿದೆ. Android ಜ್ಞಾಪನೆಯನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.",
    chime: "ಮೃದುವಾದ ಗಂಟೆ ಧ್ವನಿ", system: "ಸಿಸ್ಟಮ್ ಧ್ವನಿ", silent: "ಧ್ವನಿಯಿಲ್ಲದೆ", off: "ಆಫ್", preview: "ಗಂಟೆ ಧ್ವನಿ ಕೇಳಿ", playing: "ಮಾದರಿ ಧ್ವನಿ ಕೇಳಿಸಲಾಗುತ್ತಿದೆ", status: "ಜ್ಞಾಪನೆ ಆದ್ಯತೆ ಉಳಿಸಲಾಗಿದೆ.", unavailable: "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ಲಭ್ಯವಿಲ್ಲ.", azaanUnavailable: "ಪರವಾನಗಿ ಪಡೆದ ಚಿಕ್ಕ ಅಝಾನ್ ಧ್ವನಿಗಳು ಅನುಮೋದನೆಯಾದ ನಂತರ ಇಲ್ಲಿ ಲಭ್ಯವಾಗುತ್ತವೆ.",
    scheduleStatus: { scheduled: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.", inexact: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ; ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶವಿಲ್ಲದೆ Android ಅವುಗಳನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.", "permission-denied": "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡುವವರೆಗೆ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗುವುದಿಲ್ಲ.", failed: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ಈ ಪರದೆಯನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ ಅಥವಾ ಪ್ರಯತ್ನಿಸಿ." },
    prayers: { Fajr: "ಫಜ್ರ್", Dhuhr: "ದುಹರ್", Asr: "ಅಸರ್", Maghrib: "ಮಗ್ರಿಬ್", Isha: "ಇಶಾ" },
  },
};

const modeIcons = { chime: Volume2, system: Bell, silent: VolumeX, off: BellOff };

export default function PrayerReminderSettings({ compact = false }) {
  const { language } = useAppLanguage();
  const t = labels[language] || labels.en;
  const [preferences, setPreferences] = useState(() => readPrayerReminderPreferences());
  const [permission, setPermission] = useState({ available: false, permission: "unavailable", exact: "unavailable" });
  const [message, setMessage] = useState("");
  const [scheduleStatus, setScheduleStatus] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const audioRef = useRef(null);
  const native = prayerReminderNativeAvailable();

  useEffect(() => {
    const update = () => setPreferences(readPrayerReminderPreferences());
    const updateScheduleStatus = (event) => setScheduleStatus(event.detail || "");
    window.addEventListener("alansar:prayer-reminders-changed", update);
    window.addEventListener("storage", update);
    const refreshPermission = () => { void getPrayerReminderPermission().then(setPermission).catch(() => {}); };
    window.addEventListener("focus", refreshPermission);
    window.addEventListener("alansar:prayer-reminder-schedule-status", updateScheduleStatus);
    refreshPermission();
    let active = true;
    let appState;
    if (Capacitor.isNativePlatform()) {
      void App.addListener("appStateChange", ({ isActive }) => { if (isActive) refreshPermission(); }).then((handle) => {
        if (active) appState = handle;
        else void handle.remove();
      });
    }
    return () => {
      active = false;
      window.removeEventListener("alansar:prayer-reminders-changed", update);
      window.removeEventListener("storage", update);
      window.removeEventListener("focus", refreshPermission);
      window.removeEventListener("alansar:prayer-reminder-schedule-status", updateScheduleStatus);
      void appState?.remove();
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  async function changeMode(prayer, mode) {
    try {
      const next = setPrayerReminderMode(prayer, mode);
      setPreferences(next);
      window.dispatchEvent(new Event("alansar:prayer-reminders-changed"));
      setMessage(t.status);
      if (mode !== "off" && native && permission.permission !== "granted") {
        const updated = await requestPrayerReminderPermission();
        setPermission(updated);
        window.dispatchEvent(new Event("alansar:prayer-reminders-changed"));
      }
    } catch { setMessage(t.unavailable); }
  }

  async function enableNotifications() {
    const updated = await requestPrayerReminderPermission().catch(() => permission);
    setPermission(updated);
  }

  async function exactAlarmSettings() {
    const result = await openPrayerExactAlarmSettings().catch(() => ({ exact_alarm: "unavailable" }));
    setPermission((current) => ({ ...current, exact: result.exact_alarm || "unavailable" }));
    window.dispatchEvent(new Event("alansar:prayer-reminders-changed"));
  }

  function previewChime() {
    if (previewing) {
      audioRef.current?.pause();
      audioRef.current = null;
      setPreviewing(false);
      return;
    }
    const audio = new Audio("/audio/gentle-chime.wav");
    audioRef.current = audio;
    setPreviewing(true);
    audio.onended = () => { audioRef.current = null; setPreviewing(false); };
    audio.onerror = () => { audioRef.current = null; setPreviewing(false); };
    void audio.play().catch(() => { audioRef.current = null; setPreviewing(false); });
  }

  return <section aria-labelledby="prayer-reminder-heading" className={`${compact ? "" : "mt-4"} rounded-2xl border border-[#DCE4ED] bg-white p-4`}>
    <header className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]"><Bell size={19} aria-hidden="true"/></span>
      <span className="min-w-0 flex-1"><h2 id="prayer-reminder-heading" className="text-[17px] font-semibold leading-6 text-[#142C54]">{t.title}</h2><p className="mt-1 text-sm leading-5 text-[#536A7E]">{t.description}</p></span>
    </header>
    <p className="mt-3 text-xs leading-5 text-[#627789]">{native ? t.local : t.browser}</p>
    <p className="mt-1 text-xs leading-5 text-[#627789]">{t.azaanUnavailable}</p>
    {native && permission.permission !== "granted" && <div className="mt-3 rounded-xl bg-[#F5F8FA] p-3 text-sm leading-5 text-[#344B63]">
      <p role="status">{permission.permission === "denied" ? t.denied : t.permission}</p>
      {permission.permission !== "denied" && <button type="button" onClick={() => void enableNotifications()} className="mt-2 min-h-11 rounded-lg bg-[var(--mobile-interactive)] px-3 text-sm font-semibold text-[var(--mobile-on-brand)] active:bg-[#0C3D68]">{t.allow}</button>}
    </div>}
    {native && permission.permission === "granted" && permission.exact !== "granted" && permission.exact !== "not-required" && <div className="mt-3 rounded-xl bg-[#F5F8FA] p-3 text-sm leading-5 text-[#344B63]">
      <p>{permission.exact === "denied" ? t.inexact : t.exact}</p>
      <button type="button" onClick={() => void exactAlarmSettings()} className="mt-2 min-h-11 rounded-lg border border-[#B9CCDB] px-3 text-sm font-semibold text-[var(--mobile-brand)] active:bg-[var(--mobile-brand-tint)]">{t.exactAction}</button>
    </div>}
    <div className="mt-4 space-y-3">
      {PRAYER_REMINDER_PRAYERS.map((prayer) => <fieldset key={prayer} className="min-w-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold leading-5 text-[#24394D]">{t.prayers[prayer]}</legend>
        <div role="radiogroup" aria-label={t.prayers[prayer]} className="grid grid-cols-2 gap-2">
          {PRAYER_REMINDER_MODES.map((mode) => {
            const Icon = modeIcons[mode];
            const checked = preferences.prayers[prayer] === mode;
            return <button key={mode} type="button" role="radio" aria-checked={checked} onClick={() => void changeMode(prayer, mode)} className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-medium leading-5 transition-colors active:scale-[.99] motion-reduce:transition-none ${checked ? "border-[var(--mobile-brand)] bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]" : "border-[#E5E9ED] bg-white text-[#344B63] hover:bg-[#F7F9FA]"}`}>
              <Icon size={16} className="shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1">{t[mode]}</span>{checked && <span className="size-2 shrink-0 rounded-full bg-[var(--mobile-brand)]" aria-hidden="true"/>}
            </button>;
          })}
        </div>
      </fieldset>)}
    </div>
    <button type="button" onClick={previewChime} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CFDDE8] px-3 text-sm font-semibold text-[var(--mobile-brand)] active:bg-[#F5F9FC]">
      <Play size={16} aria-hidden="true"/>{previewing ? t.playing : t.preview}
    </button>
    {(message || scheduleStatus) && <p role="status" className={`mt-2 text-sm leading-5 ${scheduleStatus === "failed" || scheduleStatus === "permission-denied" ? "text-[#873C3C]" : "text-[#285B41]"}`}>{message || t.scheduleStatus[scheduleStatus]}</p>}
  </section>;
}
