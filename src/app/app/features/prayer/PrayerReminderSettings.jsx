"use client";

import { useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Bell, BellOff, Check, ChevronDown, Play, SmartphoneNfc, Square, Volume2, VolumeX } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { PRAYER_NOTIFICATION_SOUNDS, PRAYER_REMINDER_MODES, PRAYER_REMINDER_PRAYERS, readPrayerReminderPreferences, setPrayerReminderMode, setPrayerReminderSound } from "./prayerReminderPreferences.js";
import { getPrayerReminderPermission, openPrayerExactAlarmSettings, prayerReminderNativeAvailable, requestPrayerReminderPermission } from "./prayerReminderNative.js";

const labels = {
  en: {
    title: "Namaz notifications", description: "",
    local: "These preferences are saved on this device and work offline.", browser: "Native delivery is available in the installed Android app.",
    permission: "Allow notifications to receive prayer reminders.", allow: "Allow notifications", denied: "Notifications are blocked in Android settings. Enable them there to receive reminders.",
    exact: "Allow alarms and reminders access for delivery close to the prayer time.", exactAction: "Open alarm settings", inexact: "Exact alarm access is off. Android may deliver reminders later than the prayer time.",
    chime: "Selected sound", system: "System sound", silent: "Silent", off: "Off", soundTitle: "Prayer notification sound", soundDescription: "", azaan: "Azaan", gentle: "Gentle Chime", traditional: "Traditional Chime", preview: "Preview", previewing: "Stop preview", previewSilent: "Preview silent", silentPreview: "Silent preview: no audio will play.", status: "Reminder preference saved.", unavailable: "Notification permission is unavailable.",
    scheduleStatus: { scheduled: "Prayer reminders scheduled.", disabled: "Prayer reminders are off.", inexact: "Reminders are scheduled, but Android may deliver them late without exact-alarm access.", "permission-denied": "Reminders are saved but cannot be scheduled until notification permission is granted.", "timing-unavailable": "Prayer timing refresh failed. Existing valid reminders were kept where possible; check your connection and try again.", "schedule-failed-preserved": "Could not refresh reminder schedules. Existing reminders were restored where possible.", "schedule-failed-preserved-inexact": "Could not refresh reminders. Existing reminders were restored as inexact alarms where possible.", "schedule-recovery-failed": "Reminder refresh failed and the schedule could not be fully confirmed. Reopen this screen when you can.", failed: "Unable to schedule reminders. Reopen this screen or try again." },
    prayers: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
  },
  kn: {
    title: "ನಮಾಝ್ ಅಧಿಸೂಚನೆಗಳು", description: "",
    local: "ಈ ಆದ್ಯತೆಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುತ್ತವೆ ಮತ್ತು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿಯೂ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ.", browser: "ಸ್ಥಾಪಿತ Android ಆ್ಯಪ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯ ಅಧಿಸೂಚನೆಗಳು ಲಭ್ಯ.",
    permission: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ಪಡೆಯಲು ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ.", allow: "ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ", denied: "Android ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಜ್ಞಾಪನೆಗಳಿಗಾಗಿ ಅಲ್ಲಿ ಅನುಮತಿಸಿ.",
    exact: "ನಮಾಝ್ ಸಮಯಕ್ಕೆ ಸಮೀಪವಾಗಿ ತಲುಪಿಸಲು ಅಲಾರಂ ಮತ್ತು ಜ್ಞಾಪನೆ ಪ್ರವೇಶವನ್ನು ಅನುಮತಿಸಿ.", exactAction: "ಅಲಾರಂ ಸೆಟ್ಟಿಂಗ್ ತೆರೆಯಿರಿ", inexact: "ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶ ಆಫ್ ಆಗಿದೆ. Android ಜ್ಞಾಪನೆಯನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.",
    chime: "ಆಯ್ದ ಧ್ವನಿ", system: "ಸಿಸ್ಟಮ್ ಧ್ವನಿ", silent: "ಧ್ವನಿಯಿಲ್ಲದೆ", off: "ಆಫ್", soundTitle: "ನಮಾಝ್ ಅಧಿಸೂಚನೆ ಧ್ವನಿ", soundDescription: "", azaan: "ಅಝಾನ್", gentle: "ಮೃದುವಾದ ಗಂಟೆ", traditional: "ಸಾಂಪ್ರದಾಯಿಕ ಗಂಟೆ", preview: "ಮಾದರಿ ಕೇಳಿ", previewing: "ಮಾದರಿ ನಿಲ್ಲಿಸಿ", previewSilent: "ಮೌನ ಮಾದರಿ", silentPreview: "ಮೌನ ಮಾದರಿ: ಯಾವುದೇ ಧ್ವನಿ ಕೇಳಿಸುವುದಿಲ್ಲ.", status: "ಜ್ಞಾಪನೆ ಆದ್ಯತೆ ಉಳಿಸಲಾಗಿದೆ.", unavailable: "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ಲಭ್ಯವಿಲ್ಲ.",
    scheduleStatus: { scheduled: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.", disabled: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು ಆಫ್ ಆಗಿವೆ.", inexact: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ; ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶವಿಲ್ಲದೆ Android ಅವುಗಳನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.", "permission-denied": "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡುವವರೆಗೆ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗುವುದಿಲ್ಲ.", "timing-unavailable": "ನಮಾಝ್ ಸಮಯಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಪ್ರಸ್ತುತ ಸರಿಯಾದ ಜ್ಞಾಪನೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ; ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", "schedule-failed-preserved": "ಜ್ಞಾಪನೆಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಹಿಂದಿನ ಜ್ಞಾಪನೆಗಳನ್ನು ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.", "schedule-failed-preserved-inexact": "ಜ್ಞಾಪನೆಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಹಿಂದಿನ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಖರವಲ್ಲದ ಅಲಾರಂಗಳಾಗಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.", "schedule-recovery-failed": "ಜ್ಞಾಪನೆ ನವೀಕರಣ ವಿಫಲವಾಯಿತು; ವೇಳಾಪಟ್ಟಿಯನ್ನು ಸಂಪೂರ್ಣವಾಗಿ ದೃಢೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಾಗ ಈ ಪರದೆಯನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ.", failed: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ಈ ಪರದೆಯನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ ಅಥವಾ ಪ್ರಯತ್ನಿಸಿ." },
    prayers: { Fajr: "ಫಜ್ರ್", Dhuhr: "ದುಹರ್", Asr: "ಅಸರ್", Maghrib: "ಮಗ್ರಿಬ್", Isha: "ಇಶಾ" },
  },
};

const modeIcons = { chime: Volume2, system: SmartphoneNfc, silent: VolumeX, off: BellOff };
const SOUND_PREVIEWS = { azaan: "/audio/azaan-29s.mp3", gentle: "/audio/gentle-chime.wav", traditional: "/audio/traditional-chime.wav" };

export default function PrayerReminderSettings({ compact = false }) {
  const { language } = useAppLanguage();
  const t = labels[language] || labels.en;
  const [preferences, setPreferences] = useState(() => readPrayerReminderPreferences());
  const [permission, setPermission] = useState({ available: false, permission: "unavailable", exact: "unavailable" });
  const [message, setMessage] = useState("");
  const [scheduleStatus, setScheduleStatus] = useState("");
  const [previewing, setPreviewing] = useState("");
  const [previewMessage, setPreviewMessage] = useState("");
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

  function stopPreview() {
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    audioRef.current = null;
    setPreviewing("");
  }

  function previewSound(sound) {
    stopPreview();
    setPreviewMessage("");
    if (sound === "silent") { setPreviewMessage(t.silentPreview); return; }
    const audioPath = SOUND_PREVIEWS[sound];
    if (!audioPath) return;
    const audio = new Audio(audioPath);
    audioRef.current = audio;
    setPreviewing(sound);
    audio.onended = () => { if (audioRef.current === audio) stopPreview(); };
    audio.onerror = () => { if (audioRef.current === audio) stopPreview(); };
    void audio.play().catch(() => { if (audioRef.current === audio) stopPreview(); });
  }

  function changeSound(sound) {
    stopPreview();
    setPreviewMessage("");
    try {
      const next = setPrayerReminderSound(sound);
      setPreferences(next);
      window.dispatchEvent(new Event("alansar:prayer-reminders-changed"));
      setMessage(t.status);
    } catch { setMessage(t.unavailable); }
  }

  return <details className={`${compact ? "" : "mt-4"} group rounded-xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)]`}>
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
      <Bell size={18} aria-hidden="true" className="shrink-0 text-[var(--mobile-brand)]" />
      <span id="prayer-reminder-heading" className="min-w-0 flex-1 text-sm font-semibold text-[var(--mobile-text)]">{t.title}</span>
      <ChevronDown size={17} aria-hidden="true" className="shrink-0 text-[var(--mobile-text-secondary)] transition-transform group-open:rotate-180" />
    </summary>
    <div className="border-t border-[var(--mobile-border)] px-3 pb-3">
    {native && permission.permission !== "granted" && <div className="mt-3 rounded-xl bg-[var(--mobile-surface-secondary)] p-3 text-sm leading-5 text-[var(--mobile-text-secondary)]">
      <p role="status">{permission.permission === "denied" ? t.denied : t.permission}</p>
      {permission.permission !== "denied" && <button type="button" onClick={() => void enableNotifications()} className="mt-2 min-h-11 rounded-lg bg-[var(--mobile-interactive)] px-3 text-sm font-semibold text-[var(--mobile-on-brand)] active:bg-[#0C3D68]">{t.allow}</button>}
    </div>}
    {native && permission.permission === "granted" && permission.exact !== "granted" && permission.exact !== "not-required" && <div className="mt-3 rounded-xl bg-[var(--mobile-surface-secondary)] p-3 text-sm leading-5 text-[var(--mobile-text-secondary)]">
      <p>{permission.exact === "denied" ? t.inexact : t.exact}</p>
      <button type="button" onClick={() => void exactAlarmSettings()} className="mt-2 min-h-11 rounded-lg border border-[#B9CCDB] px-3 text-sm font-semibold text-[var(--mobile-brand)] active:bg-[var(--mobile-brand-tint)]">{t.exactAction}</button>
    </div>}
    <fieldset className="mt-4 min-w-0 border-0 p-0">
      <legend className="text-sm font-semibold leading-5 text-[var(--mobile-text)]">{t.soundTitle}</legend>
      <p className="mt-1 text-xs leading-5 text-[var(--mobile-text-muted)]">{t.soundDescription}</p>
      <div role="radiogroup" aria-label={t.soundTitle} className="mt-2 divide-y divide-[var(--mobile-border)] overflow-hidden rounded-xl border border-[var(--mobile-border)]">
        {PRAYER_NOTIFICATION_SOUNDS.map((sound) => {
          const checked = preferences.selectedSound === sound;
          return <div key={sound} className={`grid min-w-0 grid-cols-[minmax(0,1fr)_40px_24px] items-center gap-1 px-2 ${checked ? "bg-[var(--mobile-brand-tint)]" : "bg-[var(--mobile-surface)]"}`}>
            <button type="button" role="radio" aria-label={t[sound]} aria-checked={checked} onClick={() => changeSound(sound)} className="flex min-h-11 min-w-0 items-center gap-2 text-left text-sm font-semibold text-[var(--mobile-text)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]">
              {sound === "silent" ? <VolumeX size={17} className="shrink-0 text-[var(--mobile-text-muted)]" aria-hidden="true" /> : <Volume2 size={17} className="shrink-0" aria-hidden="true" />}
              <span className="min-w-0 truncate">{t[sound]}</span>
            </button>
            <span className="grid size-10 place-items-center">
              {sound !== "silent" && <button type="button" onClick={() => previewing === sound ? stopPreview() : previewSound(sound)} className="grid size-10 place-items-center rounded-lg text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--mobile-focus)]" aria-label={`${previewing === sound ? t.previewing : t.preview}: ${t[sound]}`}>
                {previewing === sound ? <Square size={15} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              </button>}
            </span>
            <span className="grid w-6 place-items-center">{checked && <Check size={17} className="text-[var(--mobile-brand)]" aria-hidden="true" />}</span>
          </div>;
        })}
      </div>
      {previewMessage && <p role="status" className="mt-2 text-xs text-[var(--mobile-text-muted)]">{previewMessage}</p>}
    </fieldset>
    <div className="mt-3 min-w-0 overflow-hidden rounded-xl border border-[var(--mobile-border)]">
      <div aria-hidden="true" className="grid min-w-0 grid-cols-[minmax(0,1fr)_repeat(4,38px)] gap-x-[2px] border-b border-[var(--mobile-border)] px-2 py-2">
        <span />
        {PRAYER_REMINDER_MODES.map((mode) => {
          const Icon = modeIcons[mode];
          return <span key={mode} className="flex min-w-0 flex-col items-center justify-start gap-0.5 text-center text-[9px] font-medium leading-[11px] text-[var(--mobile-text-secondary)]">
            <Icon size={14} className="shrink-0" aria-hidden="true" />
            <span className="w-full break-words">{t[mode]}</span>
          </span>;
        })}
      </div>
      {PRAYER_REMINDER_PRAYERS.map((prayer) => <div key={prayer} role="radiogroup" aria-label={t.prayers[prayer]} className="grid min-w-0 grid-cols-[minmax(0,1fr)_repeat(4,38px)] items-center gap-x-[2px] border-b border-[var(--mobile-border)] px-2 last:border-b-0">
        <span className="min-w-0 truncate py-2 text-[13px] font-semibold text-[var(--mobile-text)]">{t.prayers[prayer]}</span>
        {PRAYER_REMINDER_MODES.map((mode) => {
          const Icon = modeIcons[mode];
          const checked = preferences.prayers[prayer] === mode;
          return <button key={mode} type="button" role="radio" aria-label={`${t.prayers[prayer]}: ${t[mode]}`} aria-checked={checked} onClick={() => void changeMode(prayer, mode)} className={`grid min-h-10 min-w-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--mobile-focus)] ${checked ? "bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]" : "text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface-secondary)]"}`}>
            <Icon size={17} aria-hidden="true" />
          </button>;
        })}
      </div>)}
    </div>
    {(message || scheduleStatus) && <p role="status" className={`mt-2 text-sm leading-5 ${["failed", "permission-denied", "timing-unavailable", "schedule-failed-preserved", "schedule-failed-preserved-inexact", "schedule-recovery-failed"].includes(scheduleStatus) ? "text-[var(--mobile-error)]" : "text-[var(--mobile-success)]"}`}>{message || t.scheduleStatus[scheduleStatus] || ""}</p>}
    </div>
  </details>;
}
