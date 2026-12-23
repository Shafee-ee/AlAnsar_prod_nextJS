"use client";

import { useEffect, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Bell, BellOff, Check, ExternalLink, Play, Volume2, VolumeX } from "lucide-react";
import { useAppLanguage } from "../../AppLanguageContext";
import { PRAYER_NOTIFICATION_SOUNDS, PRAYER_REMINDER_MODES, PRAYER_REMINDER_PRAYERS, readPrayerReminderPreferences, setPrayerReminderMode, setPrayerReminderSound } from "./prayerReminderPreferences.js";
import { getPrayerReminderPermission, openPrayerExactAlarmSettings, prayerReminderNativeAvailable, requestPrayerReminderPermission } from "./prayerReminderNative.js";

const labels = {
  en: {
    title: "Prayer reminders", description: "Choose a reminder sound for each obligatory prayer. Sunrise is informational and has no reminder.",
    local: "These preferences are saved on this device and work offline.", browser: "Native delivery is available in the installed Android app.",
    permission: "Allow notifications to receive prayer reminders.", allow: "Allow notifications", denied: "Notifications are blocked in Android settings. Enable them there to receive reminders.",
    exact: "Allow alarms and reminders access for delivery close to the prayer time.", exactAction: "Open alarm settings", inexact: "Exact alarm access is off. Android may deliver reminders later than the prayer time.",
    chime: "Selected sound", system: "System sound", silent: "Silent", off: "Off", soundTitle: "Prayer notification sound", soundDescription: "Choose the sound used for reminders set to Selected sound.", gentle: "Gentle Chime", traditional: "Traditional Chime", azaan: "Azaan", preview: "Preview", previewing: "Stop preview", previewSilent: "Preview silent", silentPreview: "Silent preview: no audio will play.", azaanPending: "Azaan preview and selection are waiting for recording and license approval.", azaanSource: "Review proposed recording and license", status: "Reminder preference saved.", unavailable: "Notification permission is unavailable.",
    scheduleStatus: { scheduled: "Prayer reminders scheduled.", disabled: "Prayer reminders are off.", inexact: "Reminders are scheduled, but Android may deliver them late without exact-alarm access.", "permission-denied": "Reminders are saved but cannot be scheduled until notification permission is granted.", "timing-unavailable": "Prayer timing refresh failed. Existing valid reminders were kept where possible; check your connection and try again.", "schedule-failed-preserved": "Could not refresh reminder schedules. Existing reminders were restored where possible.", "schedule-failed-preserved-inexact": "Could not refresh reminders. Existing reminders were restored as inexact alarms where possible.", "schedule-recovery-failed": "Reminder refresh failed and the schedule could not be fully confirmed. Reopen this screen when you can.", failed: "Unable to schedule reminders. Reopen this screen or try again." },
    prayers: { Fajr: "Fajr", Dhuhr: "Dhuhr", Asr: "Asr", Maghrib: "Maghrib", Isha: "Isha" },
  },
  kn: {
    title: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು", description: "ಪ್ರತಿ ಕಡ್ಡಾಯ ನಮಾಝ್‌ಗೆ ಜ್ಞಾಪನೆ ಧ್ವನಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಸೂರ್ಯೋದಯ ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ; ಅದಕ್ಕೆ ಜ್ಞಾಪನೆ ಇಲ್ಲ.",
    local: "ಈ ಆದ್ಯತೆಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುತ್ತವೆ ಮತ್ತು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿಯೂ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತವೆ.", browser: "ಸ್ಥಾಪಿತ Android ಆ್ಯಪ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯ ಅಧಿಸೂಚನೆಗಳು ಲಭ್ಯ.",
    permission: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ಪಡೆಯಲು ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ.", allow: "ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ", denied: "Android ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಜ್ಞಾಪನೆಗಳಿಗಾಗಿ ಅಲ್ಲಿ ಅನುಮತಿಸಿ.",
    exact: "ನಮಾಝ್ ಸಮಯಕ್ಕೆ ಸಮೀಪವಾಗಿ ತಲುಪಿಸಲು ಅಲಾರಂ ಮತ್ತು ಜ್ಞಾಪನೆ ಪ್ರವೇಶವನ್ನು ಅನುಮತಿಸಿ.", exactAction: "ಅಲಾರಂ ಸೆಟ್ಟಿಂಗ್ ತೆರೆಯಿರಿ", inexact: "ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶ ಆಫ್ ಆಗಿದೆ. Android ಜ್ಞಾಪನೆಯನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.",
    chime: "ಆಯ್ದ ಧ್ವನಿ", system: "ಸಿಸ್ಟಮ್ ಧ್ವನಿ", silent: "ಧ್ವನಿಯಿಲ್ಲದೆ", off: "ಆಫ್", soundTitle: "ನಮಾಝ್ ಅಧಿಸೂಚನೆ ಧ್ವನಿ", soundDescription: "‘ಆಯ್ದ ಧ್ವನಿ’ ಎಂದು ಹೊಂದಿಸಿದ ಜ್ಞಾಪನೆಗಳಿಗೆ ಬಳಸುವ ಧ್ವನಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.", gentle: "ಮೃದುವಾದ ಗಂಟೆ", traditional: "ಸಾಂಪ್ರದಾಯಿಕ ಗಂಟೆ", azaan: "ಅಝಾನ್", preview: "ಮಾದರಿ ಕೇಳಿ", previewing: "ಮಾದರಿ ನಿಲ್ಲಿಸಿ", previewSilent: "ಮೌನ ಮಾದರಿ", silentPreview: "ಮೌನ ಮಾದರಿ: ಯಾವುದೇ ಧ್ವನಿ ಕೇಳಿಸುವುದಿಲ್ಲ.", azaanPending: "ಧ್ವನಿಮುದ್ರಣ ಮತ್ತು ಪರವಾನಗಿ ಅನುಮೋದನೆಯವರೆಗೆ ಅಝಾನ್ ಮಾದರಿ ಮತ್ತು ಆಯ್ಕೆ ಲಭ್ಯವಿಲ್ಲ.", azaanSource: "ಪ್ರಸ್ತಾವಿತ ಧ್ವನಿ ಮತ್ತು ಪರವಾನಗಿ ಪರಿಶೀಲಿಸಿ", status: "ಜ್ಞಾಪನೆ ಆದ್ಯತೆ ಉಳಿಸಲಾಗಿದೆ.", unavailable: "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ಲಭ್ಯವಿಲ್ಲ.",
    scheduleStatus: { scheduled: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.", disabled: "ನಮಾಝ್ ಜ್ಞಾಪನೆಗಳು ಆಫ್ ಆಗಿವೆ.", inexact: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ; ನಿಖರ ಅಲಾರಂ ಪ್ರವೇಶವಿಲ್ಲದೆ Android ಅವುಗಳನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.", "permission-denied": "ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡುವವರೆಗೆ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗುವುದಿಲ್ಲ.", "timing-unavailable": "ನಮಾಝ್ ಸಮಯಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಪ್ರಸ್ತುತ ಸರಿಯಾದ ಜ್ಞಾಪನೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ; ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", "schedule-failed-preserved": "ಜ್ಞಾಪನೆಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಹಿಂದಿನ ಜ್ಞಾಪನೆಗಳನ್ನು ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.", "schedule-failed-preserved-inexact": "ಜ್ಞಾಪನೆಗಳನ್ನು ನವೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಷ್ಟು ಹಿಂದಿನ ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಖರವಲ್ಲದ ಅಲಾರಂಗಳಾಗಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.", "schedule-recovery-failed": "ಜ್ಞಾಪನೆ ನವೀಕರಣ ವಿಫಲವಾಯಿತು; ವೇಳಾಪಟ್ಟಿಯನ್ನು ಸಂಪೂರ್ಣವಾಗಿ ದೃಢೀಕರಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧ್ಯವಾದಾಗ ಈ ಪರದೆಯನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ.", failed: "ಜ್ಞಾಪನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ಈ ಪರದೆಯನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ ಅಥವಾ ಪ್ರಯತ್ನಿಸಿ." },
    prayers: { Fajr: "ಫಜ್ರ್", Dhuhr: "ದುಹರ್", Asr: "ಅಸರ್", Maghrib: "ಮಗ್ರಿಬ್", Isha: "ಇಶಾ" },
  },
};

const modeIcons = { chime: Volume2, system: Bell, silent: VolumeX, off: BellOff };
const SOUND_PREVIEWS = { gentle: "/audio/gentle-chime.wav", traditional: "/audio/traditional-chime.wav" };
const AZAAN_CANDIDATE_URL = "https://commons.wikimedia.org/wiki/File:Adhan_During_the_Lebanese_Protests_in_Tripoli_2019.webm";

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
    if (sound === "azaan") return;
    stopPreview();
    setPreviewMessage("");
    try {
      const next = setPrayerReminderSound(sound);
      setPreferences(next);
      window.dispatchEvent(new Event("alansar:prayer-reminders-changed"));
      setMessage(t.status);
    } catch { setMessage(t.unavailable); }
  }

  return <section aria-labelledby="prayer-reminder-heading" className={`${compact ? "" : "mt-4"} rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-4`}>
    <header className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]"><Bell size={19} aria-hidden="true"/></span>
      <span className="min-w-0 flex-1"><h2 id="prayer-reminder-heading" className="text-[17px] font-semibold leading-6 text-[var(--mobile-text)]">{t.title}</h2><p className="mt-1 text-sm leading-5 text-[var(--mobile-text-secondary)]">{t.description}</p></span>
    </header>
    <p className="mt-3 text-xs leading-5 text-[var(--mobile-text-muted)]">{native ? t.local : t.browser}</p>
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
      <div role="radiogroup" aria-label={t.soundTitle} className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {PRAYER_NOTIFICATION_SOUNDS.map((sound) => {
          const available = sound !== "azaan";
          const checked = preferences.selectedSound === sound;
          return <div key={sound} className={`min-w-0 rounded-xl border p-2.5 ${checked ? "border-[var(--mobile-brand)] bg-[var(--mobile-brand-tint)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface)]"} ${available ? "" : "opacity-75"}`}>
            <button type="button" role="radio" aria-checked={checked} aria-disabled={!available} disabled={!available} onClick={() => changeSound(sound)} className={`flex min-h-9 w-full min-w-0 items-center gap-2 text-left text-sm font-semibold ${available ? "text-[var(--mobile-text)]" : "cursor-not-allowed text-[var(--mobile-text-muted)]"}`}>
              {sound === "silent" ? <VolumeX size={17} className="shrink-0" aria-hidden="true" /> : <Volume2 size={17} className="shrink-0" aria-hidden="true" />}
              <span className="min-w-0 flex-1">{t[sound]}</span>{checked && <Check size={17} className="shrink-0 text-[var(--mobile-brand)]" aria-hidden="true" />}
            </button>
            {available ? <button type="button" onClick={() => previewing === sound ? stopPreview() : previewSound(sound)} className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[var(--mobile-brand)] hover:bg-[var(--mobile-surface-secondary)]" aria-label={`${previewing === sound ? t.previewing : sound === "silent" ? t.previewSilent : t.preview}: ${t[sound]}`}>
              <Play size={14} aria-hidden="true" />{previewing === sound ? t.previewing : sound === "silent" ? t.previewSilent : t.preview}
            </button> : <div className="mt-1">
              <p className="text-xs leading-5 text-[var(--mobile-text-muted)]">{t.azaanPending}</p>
              <a href={AZAAN_CANDIDATE_URL} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--mobile-brand)] underline">{t.azaanSource}<ExternalLink size={13} aria-hidden="true" /></a>
            </div>}
          </div>;
        })}
      </div>
      {previewMessage && <p role="status" className="mt-2 text-xs text-[var(--mobile-text-muted)]">{previewMessage}</p>}
    </fieldset>
    <div className="mt-4 space-y-3">
      {PRAYER_REMINDER_PRAYERS.map((prayer) => <fieldset key={prayer} className="min-w-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold leading-5 text-[var(--mobile-text)]">{t.prayers[prayer]}</legend>
        <div role="radiogroup" aria-label={t.prayers[prayer]} className="grid grid-cols-2 gap-2">
          {PRAYER_REMINDER_MODES.map((mode) => {
            const Icon = modeIcons[mode];
            const checked = preferences.prayers[prayer] === mode;
              return <button key={mode} type="button" role="radio" aria-checked={checked} onClick={() => void changeMode(prayer, mode)} className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-medium leading-5 transition-colors active:scale-[.99] motion-reduce:transition-none ${checked ? "border-[var(--mobile-brand)] bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface)] text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface-secondary)]"}`}>
              <Icon size={16} className="shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1">{t[mode]}</span>{checked && <span className="size-2 shrink-0 rounded-full bg-[var(--mobile-brand)]" aria-hidden="true"/>}
            </button>;
          })}
        </div>
      </fieldset>)}
    </div>
    {(message || scheduleStatus) && <p role="status" className={`mt-2 text-sm leading-5 ${["failed", "permission-denied", "timing-unavailable", "schedule-failed-preserved", "schedule-failed-preserved-inexact", "schedule-recovery-failed"].includes(scheduleStatus) ? "text-[var(--mobile-error)]" : "text-[var(--mobile-success)]"}`}>{message || t.scheduleStatus[scheduleStatus] || ""}</p>}
  </section>;
}
