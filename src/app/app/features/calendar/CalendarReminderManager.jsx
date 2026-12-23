"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, CalendarDays, Pencil, Plus, Trash2, X } from "lucide-react";
import { hijriDateLabel } from "@/lib/hijriDateLabel";
import { formatGregorianDate } from "./calendarPresentation";
import { allocateCalendarNotificationIds, buildCalendarReminderRequests, deleteCalendarReminder, personalReminderTimeStatus, readCalendarReminders, upsertCalendarReminder, writeCalendarReminders } from "./calendarReminders.js";
import { cancelCalendarReminderNotifications, replaceCalendarReminderNotifications, requestCalendarReminderPermission } from "./calendarReminderNative.js";

const copy = {
  en: {
    selectedDate: "Selected date", reminders: "Reminders", add: "Add reminder", personal: "Personal reminder", fasting: "Fasting reminder", title: "Reminder title", titlePlaceholder: "e.g. Fasting, Nikah, Quran recitation", time: "Notification time", notes: "Notes (optional)", notesPlaceholder: "Add a note", cancel: "Cancel", save: "Save reminder", update: "Update reminder", close: "Close", edit: "Edit", delete: "Delete", confirmDelete: "Delete this reminder?", noReminders: "No reminders for this date.", fastingDate: "Fasting date", location: "Prayer timing location", cutoff: "Recommended Sehri cutoff", cutoffLoading: "Resolving prayer timings…", cutoffUnavailable: "The Sehri cutoff is unavailable because prayer timings could not be resolved. You can still schedule the previous-evening reminder.", previousEvening: "Previous evening at 8:00 PM", beforeSehri: "30 minutes before Sehri cutoff", both: "Both reminders", allow: "Allow notifications", retry: "Retry notification", statusScheduled: "Notifications scheduled.", statusInexact: "Scheduled; your device may deliver the notification later than set.", statusPermission: "Saved on this device. Allow notifications, then retry.", statusFailed: "Saved on this device, but scheduling failed. Retry when notifications are available.", statusPartial: "Some notifications are scheduled. Retry to schedule the remaining future notification.", statusUnavailable: "Saved on this device. Notification scheduling is unavailable on this device.", statusExpired: "Saved on this device. Its notification time has passed.", noNotification: "Reminder saved on this device, but notifications are unavailable here.", permission: "Reminder saved. Allow notification permission to schedule it.", failed: "Reminder saved, but notification scheduling failed. Retry the reminder.", inexact: "Reminder saved; your device may deliver it later than scheduled.", past: "Choose a future notification time.", required: "Enter a reminder title and notification time.", saved: "Reminder saved and scheduled.", deleted: "Reminder deleted.", cancelFailed: "The reminder is still saved because its scheduled notifications could not be cancelled. Try deleting it again.", partialEvening: "Only the previous-evening notification is still in the future and can be scheduled.", partialBefore: "Only the 30-minute-before-Sehri notification is still in the future and can be scheduled.", timeZone: "Time zone",
  },
  kn: {
    selectedDate: "ಆಯ್ಕೆ ಮಾಡಿದ ದಿನಾಂಕ", reminders: "ಜ್ಞಾಪನೆಗಳು", add: "ಜ್ಞಾಪನೆ ಸೇರಿಸಿ", personal: "ವೈಯಕ್ತಿಕ ಜ್ಞಾಪನೆ", fasting: "ಉಪವಾಸದ ಜ್ಞಾಪನೆ", title: "ಜ್ಞಾಪನೆಯ ಶೀರ್ಷಿಕೆ", titlePlaceholder: "ಉದಾ. ಉಪವಾಸ, ನಿಕಾಹ್, ಕುರ್‌ಆನ್ ಪಠಣ", time: "ಅಧಿಸೂಚನೆ ಸಮಯ", notes: "ಟಿಪ್ಪಣಿಗಳು (ಐಚ್ಛಿಕ)", notesPlaceholder: "ಟಿಪ್ಪಣಿ ಸೇರಿಸಿ", cancel: "ರದ್ದುಮಾಡಿ", save: "ಜ್ಞಾಪನೆ ಉಳಿಸಿ", update: "ಜ್ಞಾಪನೆ ನವೀಕರಿಸಿ", close: "ಮುಚ್ಚಿ", edit: "ತಿದ್ದುಪಡಿ", delete: "ಅಳಿಸಿ", confirmDelete: "ಈ ಜ್ಞಾಪನೆಯನ್ನು ಅಳಿಸಬೇಕೆ?", noReminders: "ಈ ದಿನಾಂಕಕ್ಕೆ ಜ್ಞಾಪನೆಗಳಿಲ್ಲ.", fastingDate: "ಉಪವಾಸದ ದಿನಾಂಕ", location: "ನಮಾಝ್ ಸಮಯದ ಸ್ಥಳ", cutoff: "ಶಿಫಾರಸು ಮಾಡಿದ ಸಹರಿ ಮುಕ್ತಾಯ ಸಮಯ", cutoffLoading: "ನಮಾಝ್ ಸಮಯಗಳನ್ನು ನಿರ್ಧರಿಸಲಾಗುತ್ತಿದೆ…", cutoffUnavailable: "ನಮಾಝ್ ಸಮಯಗಳನ್ನು ನಿರ್ಧರಿಸಲಾಗದ ಕಾರಣ ಸಹರಿ ಮುಕ್ತಾಯ ಸಮಯ ಲಭ್ಯವಿಲ್ಲ. ಹಿಂದಿನ ಸಂಜೆ ಜ್ಞಾಪನೆಯನ್ನು ಮಾತ್ರ ನಿಗದಿಪಡಿಸಬಹುದು.", previousEvening: "ಹಿಂದಿನ ಸಂಜೆ ರಾತ್ರಿ 8:00ಕ್ಕೆ", beforeSehri: "ಸಹರಿ ಮುಕ್ತಾಯಕ್ಕೆ 30 ನಿಮಿಷ ಮೊದಲು", both: "ಎರಡೂ ಜ್ಞಾಪನೆಗಳು", allow: "ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ", retry: "ಅಧಿಸೂಚನೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", statusScheduled: "ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.", statusInexact: "ನಿಗದಿಪಡಿಸಲಾಗಿದೆ; ಸಾಧನವು ಅಧಿಸೂಚನೆಯನ್ನು ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.", statusPermission: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", statusFailed: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ, ಆದರೆ ನಿಗದಿಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ಅಧಿಸೂಚನೆ ಲಭ್ಯವಾದಾಗ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", statusPartial: "ಕೆಲವು ಅಧಿಸೂಚನೆಗಳನ್ನು ನಿಗದಿಪಡಿಸಲಾಗಿದೆ. ಉಳಿದ ಭವಿಷ್ಯದ ಅಧಿಸೂಚನೆಗೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", statusUnavailable: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಇಲ್ಲಿ ಅಧಿಸೂಚನೆ ನಿಗದಿಪಡಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.", statusExpired: "ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಅಧಿಸೂಚನೆ ಸಮಯ ಕಳೆದಿದೆ.", noNotification: "ಜ್ಞಾಪನೆ ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ; ಇಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ.", permission: "ಜ್ಞಾಪನೆ ಉಳಿಸಲಾಗಿದೆ. ನಿಗದಿಪಡಿಸಲು ಅಧಿಸೂಚನೆ ಅನುಮತಿ ನೀಡಿ.", failed: "ಜ್ಞಾಪನೆ ಉಳಿಸಲಾಗಿದೆ, ಆದರೆ ಅಧಿಸೂಚನೆ ನಿಗದಿಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ಜ್ಞಾಪನೆಗೆ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", inexact: "ಜ್ಞಾಪನೆ ಉಳಿಸಲಾಗಿದೆ; ಸಾಧನವು ನಿಗದಿತ ಸಮಯಕ್ಕಿಂತ ತಡವಾಗಿ ತಲುಪಿಸಬಹುದು.", past: "ಭವಿಷ್ಯದ ಅಧಿಸೂಚನೆ ಸಮಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ.", required: "ಜ್ಞಾಪನೆಯ ಶೀರ್ಷಿಕೆ ಮತ್ತು ಸಮಯವನ್ನು ನಮೂದಿಸಿ.", saved: "ಜ್ಞಾಪನೆ ಉಳಿಸಿ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ.", deleted: "ಜ್ಞಾಪನೆ ಅಳಿಸಲಾಗಿದೆ.", cancelFailed: "ನಿಗದಿಪಡಿಸಿದ ಅಧಿಸೂಚನೆಗಳನ್ನು ರದ್ದುಮಾಡಲಾಗದ ಕಾರಣ ಜ್ಞಾಪನೆ ಇನ್ನೂ ಉಳಿದಿದೆ. ಅಳಿಸಲು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", partialEvening: "ಹಿಂದಿನ ಸಂಜೆ ಅಧಿಸೂಚನೆ ಮಾತ್ರ ಇನ್ನೂ ಭವಿಷ್ಯದಲ್ಲಿದೆ ಮತ್ತು ನಿಗದಿಪಡಿಸಬಹುದು.", partialBefore: "ಸಹರಿಗೆ 30 ನಿಮಿಷ ಮೊದಲು ನೀಡುವ ಅಧಿಸೂಚನೆ ಮಾತ್ರ ಇನ್ನೂ ಭವಿಷ್ಯದಲ್ಲಿದೆ ಮತ್ತು ನಿಗದಿಪಡಿಸಬಹುದು.", timeZone: "ಸಮಯ ವಲಯ",
  },
};

function ReminderSheet({ title, closeLabel, onClose, children }) {
  useEffect(() => {
    const close = (event) => { if (event.key === "Escape") onClose(); };
    const nativeBack = () => onClose();
    window.addEventListener("keydown", close);
    window.addEventListener("alansar:mobile-sheet-back", nativeBack);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("alansar:mobile-sheet-back", nativeBack); };
  }, [onClose]);
  return <div className="fixed inset-0 z-[130] flex items-end justify-center bg-[var(--mobile-overlay)] p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section data-mobile-sheet="true" role="dialog" aria-modal="true" aria-label={title} className="max-h-[90dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[24px] border border-[var(--mobile-border)] bg-[var(--mobile-surface)] px-5 pb-[calc(20px+var(--mobile-safe-bottom))] pt-4 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)] sm:rounded-[24px]">
      <header className="mb-4 flex items-center justify-between gap-3"><h2 className="min-w-0 font-serif text-xl font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-10 shrink-0 place-items-center rounded-full text-[var(--mobile-text-secondary)] hover:bg-[var(--mobile-surface-secondary)]"><X size={19} aria-hidden="true" /></button></header>
      {children}
    </section>
  </div>;
}

export default function CalendarReminderManager({ selectedDay, city, language, state, setState, resolveFastingTiming, openRequest = 0 }) {
  const t = copy[language] || copy.en;
  const [sheet, setSheet] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [type, setType] = useState("personal");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("09:00");
  const [notes, setNotes] = useState("");
  const [notificationOption, setNotificationOption] = useState("evening");
  const [timing, setTiming] = useState(null);
  const [timingLoading, setTimingLoading] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const reminders = useMemo(() => state.reminders.filter((item) => item.date === selectedDay?.gregorianDate).sort((a, b) => (a.time || "").localeCompare(b.time || "")), [state.reminders, selectedDay?.gregorianDate]);
  const dateLabel = selectedDay?.hijri ? hijriDateLabel({ hijriDay: selectedDay.hijri.day, hijriMonth: selectedDay.hijri.month, hijriYear: selectedDay.hijri.year }, language) : (language === "kn" ? "ಹಿಜ್ರಿ ದಿನಾಂಕ ಲಭ್ಯವಿಲ್ಲ" : "Hijri date unavailable");

  function openNew() {
    setEditing(null); setType("personal"); setTitle(""); setTime("09:00"); setNotes(""); setNotificationOption("evening"); setTiming(null); setError(""); setMessage(""); setSheet("edit");
  }

  useEffect(() => {
    if (openRequest > 0) openNew();
  }, [openRequest]);
  function openEdit(reminder) {
    setEditing(reminder); setType(reminder.type); setTitle(reminder.title || ""); setTime(reminder.time || "09:00"); setNotes(reminder.notes || ""); setNotificationOption(reminder.notificationOption || "evening"); setTiming(reminder.type === "fasting" ? { cutoff: reminder.cutoff, location: reminder.location } : null); setError(""); setMessage(""); setSheet("edit");
  }
  useEffect(() => {
    if (sheet !== "edit" || type !== "fasting" || editing || timing || !selectedDay?.hijri) return;
    let active = true;
    setTimingLoading(true);
    void resolveFastingTiming(selectedDay).then((value) => { if (active) setTiming(value); }).catch(() => { if (active) setTiming({ cutoff: null, location: city }); }).finally(() => { if (active) setTimingLoading(false); });
    return () => { active = false; };
  }, [sheet, type, editing, timing, selectedDay, city, resolveFastingTiming]);

  function persistReminderPatch(reminderId, patch) {
    setState((current) => {
      const item = current.reminders.find((reminder) => reminder.id === reminderId);
      if (!item) return current;
      const updated = { ...item, ...patch };
      if (item.scheduleStatus === updated.scheduleStatus
        && JSON.stringify(item.scheduledNotificationIds || []) === JSON.stringify(updated.scheduledNotificationIds || [])) return current;
      const persisted = writeCalendarReminders(upsertCalendarReminder(current, updated));
      return persisted || current;
    });
  }

  function recordScheduleResult(reminderId, result) {
    const scheduleStatus = result.warning || "scheduled";
    persistReminderPatch(reminderId, { scheduleStatus, scheduledNotificationIds: result.scheduledIds || [] });
    if (scheduleStatus === "scheduled") setMessage(t.statusScheduled);
    else if (scheduleStatus === "inexact") setMessage(t.statusInexact);
    else if (scheduleStatus === "permission-denied") setMessage(t.statusPermission);
    else if (scheduleStatus === "unavailable") setMessage(t.statusUnavailable);
    else if (scheduleStatus === "no-future-times") setMessage(t.statusExpired);
    else if (scheduleStatus === "partial") setMessage(t.statusPartial);
    else setMessage(t.statusFailed);
  }

  async function save(event) {
    event.preventDefault();
    if (!selectedDay?.gregorianDate || !city?.timeZone) return;
    setError(""); setWorking(true); setMessage("");
    const now = Date.now();
    const id = editing?.id || globalThis.crypto?.randomUUID?.() || `calendar-${now}-${Math.random().toString(36).slice(2)}`;
    let draft;
    if (type === "personal") {
      if (!title.trim() || !time) { setError(t.required); setWorking(false); return; }
      const validTime = personalReminderTimeStatus(selectedDay.gregorianDate, time, city.timeZone, now);
      if (!validTime.valid) { setError(t.past); setWorking(false); return; }
      const ids = allocateCalendarNotificationIds(state, id, 1);
      draft = { id, type, date: selectedDay.gregorianDate, time, title: title.trim(), notes: notes.trim(), timeZone: city.timeZone, notificationIds: ids, createdAt: editing?.createdAt || now };
    } else {
      if (!selectedDay.hijri) { setError(t.cutoffUnavailable); setWorking(false); return; }
      const fastingTiming = editing ? timing : timing;
      const ids = allocateCalendarNotificationIds(state, id, notificationOption === "both" ? 2 : 1);
      draft = { id, type, date: selectedDay.gregorianDate, hijri: { year: selectedDay.hijri.year, month: selectedDay.hijri.month, day: selectedDay.hijri.day, label: dateLabel }, location: { id: fastingTiming?.location?.id || city.id, name: fastingTiming?.location?.name || city.city, timeZone: fastingTiming?.location?.timeZone || city.timeZone }, cutoff: fastingTiming?.cutoff || null, notificationOption: notificationOption === "both" && !fastingTiming?.cutoff ? "evening" : notificationOption, notificationIds: ids, createdAt: editing?.createdAt || now };
    }
    const requestLanguage = language;
    try {
      const requests = buildCalendarReminderRequests(draft, now, requestLanguage);
      const saved = { ...draft, scheduleStatus: "pending", scheduledNotificationIds: editing?.scheduledNotificationIds || [] };
      const next = upsertCalendarReminder(state, saved);
      const persisted = writeCalendarReminders(next);
      if (!persisted) throw new Error("Local reminder storage is unavailable.");
      setState(persisted);
      setSheet(null);
      const result = await replaceCalendarReminderNotifications(editing?.notificationIds || [], requests, now).catch(() => ({ scheduled: 0, scheduledIds: [], warning: "failed" }));
      recordScheduleResult(id, result);
    } catch {
      setError(t.failed);
    } finally { setWorking(false); }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setWorking(true);
    let cancelFailed = false;
    try { const result = await cancelCalendarReminderNotifications(deleting.notificationIds || []); cancelFailed = result.warning !== null; } catch { cancelFailed = true; }
    if (cancelFailed) {
      persistReminderPatch(deleting.id, { scheduleStatus: "cancel-failed" });
      setDeleting(null); setWorking(false); setMessage(t.cancelFailed); return;
    }
    const next = deleteCalendarReminder(state, deleting.id);
    const persisted = writeCalendarReminders(next);
    if (persisted) setState(persisted);
    setDeleting(null); setWorking(false);
    setMessage(cancelFailed ? t.cancelFailed : t.deleted);
  }

  async function allowNotifications() {
    const result = await requestCalendarReminderPermission().catch(() => ({ available: false, permission: "unavailable" }));
    if (result.permission === "granted") {
      window.dispatchEvent(new CustomEvent("alansar:calendar-reminder-permission-changed"));
      setMessage("");
    } else setMessage(result.permission === "denied" ? t.permission : t.noNotification);
  }

  async function retryReminder(reminder) {
    setWorking(true);
    const requests = buildCalendarReminderRequests(reminder, Date.now(), language);
    const result = await replaceCalendarReminderNotifications(reminder.notificationIds || [], requests).catch(() => ({ scheduled: 0, scheduledIds: [], warning: "failed" }));
    recordScheduleResult(reminder.id, result);
    setWorking(false);
  }

  function reminderStatusText(status) {
    if (status === "scheduled") return t.statusScheduled;
    if (status === "inexact") return t.statusInexact;
    if (status === "permission-denied") return t.statusPermission;
    if (status === "unavailable") return t.statusUnavailable;
    if (status === "no-future-times") return t.statusExpired;
    if (status === "partial") return t.statusPartial;
    if (status === "cancel-failed") return t.cancelFailed;
    if (status === "failed") return t.statusFailed;
    return "";
  }

  return <section className="rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-3 text-[var(--mobile-text)]">
    <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h3 className="text-sm font-semibold text-[var(--mobile-brand)]">{t.selectedDate}</h3><p className="mt-0.5 break-words text-xs text-[var(--mobile-text-secondary)]">{dateLabel} · {formatGregorianDate(selectedDay?.gregorianDate, language)}</p></div><button type="button" onClick={openNew} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--mobile-interactive)] px-3 text-xs font-semibold text-[var(--mobile-on-brand)]"><Plus size={15} aria-hidden="true" />{t.add}</button></div>
    <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--mobile-text-muted)]">{t.reminders}</h4>
    {message && <p role="status" className="mt-2 text-xs text-[var(--mobile-text-secondary)]">{message}</p>}
    {!reminders.length ? <p className="mt-2 text-sm text-[var(--mobile-text-secondary)]">{t.noReminders}</p> : <ul className="mt-2 space-y-2">{reminders.map((reminder) => <li key={reminder.id} className="flex min-w-0 items-start gap-2 rounded-xl bg-[var(--mobile-surface-secondary)] p-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]">{reminder.type === "fasting" ? <CalendarDays size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}</span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{reminder.type === "personal" ? reminder.title : t.fasting}</span><span className="mt-0.5 block break-words text-xs text-[var(--mobile-text-secondary)]">{reminder.type === "personal" ? `${reminder.time}${reminder.notes ? ` · ${reminder.notes}` : ""}` : `${reminder.location?.name || ""} · ${reminder.cutoff?.time || "—"}`}</span>{reminder.scheduleStatus && <span role="status" className="mt-1 block break-words text-[11px] leading-4 text-[var(--mobile-text-secondary)]">{reminderStatusText(reminder.scheduleStatus)}</span>}</span>{["permission-denied", "failed", "partial", "unavailable"].includes(reminder.scheduleStatus) && <button type="button" disabled={working} onClick={() => void retryReminder(reminder)} className="min-h-9 shrink-0 rounded-lg px-2 text-[11px] font-semibold text-[var(--mobile-brand)] underline underline-offset-2">{t.retry}</button>}<button type="button" onClick={() => openEdit(reminder)} aria-label={`${t.edit}: ${reminder.title || t.fasting}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-[var(--mobile-brand)]"><Pencil size={16} aria-hidden="true" /></button><button type="button" onClick={() => setDeleting(reminder)} aria-label={`${t.delete}: ${reminder.title || t.fasting}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-[var(--mobile-error)]"><Trash2 size={16} aria-hidden="true" /></button></li>)}</ul>}

    {sheet === "edit" && <ReminderSheet title={editing ? t.update : t.add} closeLabel={t.close} onClose={() => setSheet(null)}>
      <div className="grid grid-cols-2 gap-2">
        {[{ value: "personal", label: t.personal }, { value: "fasting", label: t.fasting }].map((option) => <button key={option.value} type="button" aria-pressed={type === option.value} onClick={() => { setType(option.value); setError(""); }} className={`min-h-11 rounded-xl border px-2 text-xs font-semibold ${type === option.value ? "border-[var(--mobile-brand)] bg-[var(--mobile-brand-tint)] text-[var(--mobile-brand)]" : "border-[var(--mobile-border)] bg-[var(--mobile-surface-secondary)] text-[var(--mobile-text-secondary)]"}`}>{option.label}</button>)}
      </div>
      <div className="mt-3 rounded-xl bg-[var(--mobile-surface-secondary)] px-3 py-2 text-xs leading-5 text-[var(--mobile-text-secondary)]">{dateLabel} · {formatGregorianDate(selectedDay?.gregorianDate, language)}</div>
      {type === "personal" ? <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
        <label className="block text-sm font-semibold">{t.title}<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.titlePlaceholder} className="mt-1 min-h-11 w-full min-w-0 rounded-xl border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-3 text-sm font-normal text-[var(--mobile-text)]" /></label>
        <label className="block text-sm font-semibold">{t.time}<input type="time" value={time} onChange={(event) => setTime(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-3 text-sm font-normal text-[var(--mobile-text)]" /></label>
        <label className="block text-sm font-semibold">{t.notes}<textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} rows={2} placeholder={t.notesPlaceholder} className="mt-1 w-full rounded-xl border border-[var(--mobile-border-strong)] bg-[var(--mobile-surface)] px-3 py-2 text-sm font-normal text-[var(--mobile-text)]" /></label>
        {error && <p role="alert" className="text-sm text-[var(--mobile-error)]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setSheet(null)} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[var(--mobile-text-secondary)]">{t.cancel}</button><button type="submit" disabled={working} className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50">{editing ? t.update : t.save}</button></div>
      </form> : <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
        <div className="rounded-xl border border-[var(--mobile-border)] p-3"><p className="text-xs font-semibold text-[var(--mobile-text-secondary)]">{t.location}</p><p className="mt-1 text-sm font-semibold">{(editing?.location || timing?.location || city)?.name || (editing?.location || timing?.location || city)?.city || "—"}</p><p className="mt-1 break-all text-[10px] text-[var(--mobile-text-muted)]">{(editing?.location || timing?.location || city)?.timeZone || "—"}</p><p className="mt-3 text-xs font-semibold text-[var(--mobile-text-secondary)]">{t.cutoff}</p><p className="mt-1 text-sm font-semibold text-[var(--mobile-brand)]">{timingLoading ? t.cutoffLoading : (editing?.cutoff || timing?.cutoff)?.time || t.cutoffUnavailable}</p></div>
        {[
          ["evening", t.previousEvening], ["before", t.beforeSehri], ["both", t.both],
        ].map(([value, label]) => <label key={value} className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${value !== "evening" && !(editing?.cutoff || timing?.cutoff) ? "opacity-50" : ""}`}><input type="radio" name="fasting-option" value={value} checked={notificationOption === value} disabled={value !== "evening" && !(editing?.cutoff || timing?.cutoff)} onChange={() => setNotificationOption(value)} className="accent-[var(--mobile-brand)]" />{label}</label>)}
        {error && <p role="alert" className="text-sm text-[var(--mobile-error)]">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setSheet(null)} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[var(--mobile-text-secondary)]">{t.cancel}</button><button type="submit" disabled={working || timingLoading || !selectedDay?.hijri} className="min-h-11 rounded-xl bg-[var(--mobile-brand)] px-4 text-sm font-semibold text-[var(--mobile-on-brand)] disabled:opacity-50">{editing ? t.update : t.save}</button></div>
      </form>}
      <button type="button" onClick={() => void allowNotifications()} className="mt-2 min-h-9 text-xs font-semibold text-[var(--mobile-brand)] underline underline-offset-2">{t.allow}</button>
    </ReminderSheet>}

    {deleting && <div className="fixed inset-0 z-[140] grid place-items-center bg-[var(--mobile-overlay)] p-5"><section role="alertdialog" aria-modal="true" className="w-full max-w-[380px] rounded-2xl border border-[var(--mobile-border)] bg-[var(--mobile-surface)] p-5 text-[var(--mobile-text)] shadow-[var(--mobile-shadow-overlay)]"><h3 className="font-serif text-lg font-semibold">{t.confirmDelete}</h3><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setDeleting(null)} className="min-h-10 rounded-xl px-3 text-sm font-semibold">{t.cancel}</button><button type="button" disabled={working} onClick={() => void confirmDelete()} className="min-h-10 rounded-xl bg-[var(--mobile-error)] px-4 text-sm font-semibold text-white">{t.delete}</button></div></section></div>}
  </section>;
}
